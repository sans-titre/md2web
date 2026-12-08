import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, mock, test } from "node:test";
import {
  createContent,
  homeFile,
  reportMissingAlts,
  reportUnsent,
} from "../../engine/lib/content.js";
import { useLanguages } from "../../engine/lib/i18n.js";
import { namesFrom, noting, refuse } from "../../engine/lib/refusal.js";
import { buildIn, refuses } from "./support.js";

// content.js reads content/ from the site's folder: one of its own.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-content-"));

// Built to be sent: the drafts left out, as most tests want; preview, the
// same site built for a preview.
const build = buildIn(work, { send: true });
const preview = buildIn(work);
// A refusal names its file from the site's folder, and finds its line there.
namesFrom(work);

useLanguages(["en", "de"]);

after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

// content/ made again from the files a test gives: path → text.
function content(files) {
  fs.rmSync(path.join(work, "content"), { recursive: true, force: true });
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(work, "content", file)), { recursive: true });
    fs.writeFileSync(path.join(work, "content", file), text);
  }
}

// A project, as a source file: its title in two languages, its year, its text.
const project = (title, titleDe, extra = "") =>
  `---\ntitle: ${title}\ntitle_de: ${titleDe}\nslug_de: ${titleDe.toLowerCase()}\n${extra}---\n\nA text.\n`;

const PROJECTS = {
  "projects.md": "---\ntitle: Projects\ntitle_de: Projekte\nslug_de: projekte\n---\n",
  "projects/alpine-timetable.md": project("Alpine Timetable", "Alpenfahrplan", "year: 2026\n"),
  "projects/night-lines.md": project("Night Lines", "Nachtlinien", "year: 2024-03\n"),
  "projects/bread-and-salt.md": project("Bread and Salt", "Brotsalz", "year: 2025\n"),
  "projects/_next-project.md": project("Next project", "Naechstes", "year: 2027\n"),
};
// The bricks' fields, as their brick.json would say them.
const fields = { title: "text", year: "date" };
const BRICK_FIELDS = {
  project: fields,
  gallery: { title: "text" },
  // A list that shows its folder's own text above its entries.
  listing: { title: "text", text: "markdown" },
  text: { title: "text", text: "markdown" },
};
const fieldsOf = (brick) => ({
  fields: BRICK_FIELDS[brick],
  label: `theme/bricks/${brick}/brick.json`,
});
const declaration = { dir: "projects", template: "project", list: "gallery" };
const summary = (description) => ({ en: `Summary of ${description.en}`, de: "Zusammenfassung" });
const open = (made = build) =>
  createContent({ build: made, base: "https://example.org", summary, fieldsOf });
// read(site), then the end of the Read step: what the texts name is prepared
// (settle), where the refusals are told.
function endOfRead(read) {
  const site = open();
  const result = read(site);
  site.settle();
  reportMissingAlts(build, "error", site.refused);
  return result;
}

describe("collection", () => {
  test("its entries come newest first", () => {
    content(PROJECTS);
    const { entries } = open().collection(declaration);
    assert.deepEqual(
      entries.map((e) => e.slug),
      ["alpine-timetable", "bread-and-salt", "night-lines"],
    );
  });

  test("entries of the same date come in the order of their titles", () => {
    content({
      "projects/b.md": project("Bread and Salt", "Brotsalz", "year: 2025\n"),
      "projects/a.md": project("Alpine Timetable", "Alpenfahrplan", "year: 2025\n"),
    });
    const { entries } = open().collection(declaration);
    assert.deepEqual(
      entries.map((e) => e.slug),
      ["a", "b"],
    );
  });

  // Three entries, two of the same date, in each order theme.json may name.
  const MIXED = {
    "projects/b.md": project("Bread and Salt", "Brotsalz", "year: 2025\n"),
    "projects/n.md": project("Night Lines", "Nachtlinien", "year: 2024-03\n"),
    "projects/a.md": project("Alpine Timetable", "Alpenfahrplan", "year: 2024-03\n"),
  };
  const ordered = (order) =>
    open()
      .collection({ ...declaration, order })
      .entries.map((e) => e.slug);

  test("newest first is the order when none is named, the same date by title", () => {
    content(MIXED);
    assert.deepEqual(ordered(undefined), ["b", "a", "n"]);
    assert.deepEqual(ordered("newest"), ["b", "a", "n"]);
  });

  test("oldest first, the same date by title", () => {
    content(MIXED);
    assert.deepEqual(ordered("oldest"), ["a", "n", "b"]);
  });

  test("by title, the dates left aside", () => {
    content(MIXED);
    assert.deepEqual(ordered("title"), ["a", "b", "n"]);
  });

  test('a file whose name starts with "_" is a draft, left out of a send, unread', () => {
    content(PROJECTS);
    build.drafts.length = 0;
    const { entries } = open().collection(declaration);
    assert.equal(
      entries.some((e) => e.slug === "next-project" || e.slug === "_next-project"),
      false,
    );
    assert.deepEqual(build.drafts, [
      { file: "content/projects/_next-project.md", address: "/projects/next-project" },
    ]);
  });

  test("a draft is an entry of a preview, marked, its slug the name after the _", () => {
    content(PROJECTS);
    preview.drafts.length = 0;
    const { entries } = open(preview).collection(declaration);
    const draft = entries.find((e) => e.slug === "next-project");
    assert.equal(draft?.draft, true);
    assert.equal(entries.filter((e) => e.draft).length, 1);
    assert.equal(preview.drafts.length, 1);
  });

  test("an entry has its address, the segments of its page, and its summary", () => {
    content(PROJECTS);
    const entry = open()
      .collection(declaration)
      .entries.find((e) => e.slug === "night-lines");
    assert.equal(entry.url, "/projects/night-lines");
    assert.deepEqual(entry.path, [
      { en: "projects", de: "projekte" },
      { en: "night-lines", de: "nachtlinien" },
    ]);
    assert.equal(entry.summary.de, "Zusammenfassung");
  });

  test("two entries with the same slug in a language fail", () => {
    content({
      "projects/night-lines.md": project("Night Lines", "Nachtlinien"),
      "projects/day-lines.md": project("Day Lines", "Nachtlinien"),
    });
    refuses(() => endOfRead((site) => site.collection(declaration)));
  });

  test("every file refused is told at the end of the Read step, the others read", () => {
    content({
      ...PROJECTS,
      "projects/a.md": project("A", "A", "yeer: 2026\nyear: 2026\n"),
      "projects/b.md": project("B", "B", "year: soon\n"),
    });
    const site = open();
    assert.equal(site.collection(declaration).entries.length, 3);
    refuses(() => reportMissingAlts(build, "error", site.refused), {
      message: /projects\/a\.md, line 5: [^\n]*\n.*projects\/b\.md, line 5: /,
    });
  });
});

describe("a folder's own page, the file of its name beside it", () => {
  test("it gives the folder its title and its name in each language", () => {
    content(PROJECTS);
    const projects = open().collection(declaration);
    assert.deepEqual(projects.title, { en: "Projects", de: "Projekte" });
    assert.deepEqual(projects.segment, { en: "projects", de: "projekte" });
    assert.deepEqual(projects.entries.find((e) => e.slug === "night-lines").path, [
      { en: "projects", de: "projekte" },
      { en: "night-lines", de: "nachtlinien" },
    ]);
    assert.equal(
      projects.entries.some((e) => e.slug === "projects"),
      false,
    );
  });

  test("its own text, if it has one, is kept for a list that takes a text", () => {
    content({
      ...PROJECTS,
      "projects.md": "---\ntitle: Projects\n---\n\nWhat we made.\n",
    });
    const projects = open().collection({ ...declaration, list: "listing" });
    assert.deepEqual(projects.description.en, [{ html: "<p>What we made.</p>" }]);
    assert.equal(projects.file, "content/projects.md");
  });

  test("a folder's page may have no text: that list takes a text, which is then empty", () => {
    content(PROJECTS);
    const projects = endOfRead((site) => site.collection({ ...declaration, list: "listing" }));
    assert.deepEqual(projects.description, { en: [], de: [] });
  });

  test("an entry's text is still required, as every field a brick takes", () => {
    content({ ...PROJECTS, "projects/night-lines.md": "---\ntitle: Night Lines\n---\n" });
    const entry = { ...declaration, template: "text" };
    refuses(() => endOfRead((site) => site.collection(entry)), {
      message: /content\/projects\/night-lines\.md: no text/,
    });
  });

  test("a folder with no page beside it is refused, naming the file to create", () => {
    const { "projects.md": _, ...noPage } = PROJECTS;
    content(noPage);
    refuses(() => endOfRead((site) => site.collection(declaration)), {
      message: /content\/projects\.md is missing: it is the page of the folder content\/projects\//,
    });
  });
});

describe("standalone", () => {
  const about =
    "---\ntitle: About\ntitle_de: Über uns\nslug_de: ueber-uns\n---\n\nStudio Quattro, à Zurich.\n\n+++ de\n\nStudio Quattro, in Zürich.\n";

  test("a page with a text of its own is shaped like an entry, named in its header", () => {
    content({ "about.md": about });
    const page = open().standalone("about.md", "text");
    assert.equal(page.url, "/about");
    assert.deepEqual(page.title, { en: "About", de: "Über uns" });
    assert.deepEqual(page.path, [{ en: "about", de: "ueber-uns" }]);
    assert.deepEqual(page.description.en, [{ html: "<p>Studio Quattro, à Zurich.</p>" }]);
    assert.deepEqual(page.description.de, [{ html: "<p>Studio Quattro, in Zürich.</p>" }]);
    assert.equal(page.summary.de, "Zusammenfassung");
  });

  test("the home's text, home.md for a site first in English, is the root: no address of its own, no slug to give", () => {
    content({ "home.md": "---\ntitle: Home\n---\n\nWelcome.\n" });
    const home = open().standalone("home.md", "text");
    assert.deepEqual(home.path, []);
    assert.equal(home.url, "/");
    content({ "home.md": "---\ntitle: Home\nslug_de: start\n---\n\nWelcome.\n" });
    refuses(() => endOfRead((site) => site.standalone("home.md", "text")));
  });

  test("the home's text is named in the site's first language", () => {
    for (const [first, name] of [
      ["fr", "accueil.md"],
      ["de", "startseite.md"],
      ["it", "home.md"],
      ["pt", "home.md"],
    ]) {
      useLanguages([first]);
      assert.equal(homeFile(), name);
    }
    useLanguages(["en", "de"]);
  });

  test("a page alone with no title is refused", () => {
    content({ "about.md": "Studio Quattro.\n" });
    refuses(() => endOfRead((site) => site.standalone("about.md", "text")));
  });

  test("a page with no name in a language takes the first language's there", () => {
    content({ "about.md": about.replace("slug_de: ueber-uns\n", "") });
    const page = endOfRead((site) => site.standalone("about.md", "text"));
    assert.deepEqual(page.slugs, { en: "about", de: "about" });
  });
});

describe("reportMissingAlts, in a draft", () => {
  test("an image without alt in a draft is a warning, whatever the mode", () => {
    const made = buildIn(work);
    made.drafts.push({ file: "content/projects/_next.md", address: "/projects/next" });
    made.missingAlts.push({
      file: "content/projects/_next.md",
      at: "a.jpg",
      block: "en",
      src: "a.jpg",
    });
    const warn = mock.method(console, "warn", () => {});
    assert.doesNotThrow(() => reportMissingAlts(made, "error"));
    assert.match(String(warn.mock.calls[0].arguments[0]), /_next\.md → a\.jpg/);
    made.missingAlts.push({
      file: "content/projects/night.md",
      at: "b.jpg",
      block: "en",
      src: "b.jpg",
    });
    refuses(() => reportMissingAlts(made, "error"), { message: /night\.md → b\.jpg/ });
  });
});

describe("reportMissingAlts", () => {
  beforeEach(() => {
    build.missingAlts.length = 0;
    mock.restoreAll();
  });

  test("with no image missing its alt, nothing happens", () => {
    assert.doesNotThrow(() => reportMissingAlts(build, "error"));
  });

  test('in mode "error", the build stops, every image listed once', () => {
    build.missingAlts.push(
      { file: "projects/night-lines", at: "a.jpg", block: "en", src: "a.jpg" },
      { file: "projects/night-lines", at: "a.jpg", block: "en", src: "a.jpg" },
      { file: "home", at: "b.jpg", block: "en", src: "b.jpg" },
    );
    refuses(() => reportMissingAlts(build, "error"), {
      message: /:\n {2}projects\/night-lines → a\.jpg\n {2}home → b\.jpg$/,
    });
  });

  test("with files refused, they are told alone, the images left for later", () => {
    build.missingAlts.push({ file: "home", at: "b.jpg", block: "en", src: "b.jpg" });
    const refused = [];
    noting(refused, () => refuse("no-title", { file: "projects/a.md" }));
    refuses(() => reportMissingAlts(build, "error", refused), {
      message: /^projects\/a\.md: [^\n]*$/,
    });
  });

  test('in mode "warning", the build goes on', () => {
    const warn = mock.method(console, "warn", () => {});
    build.missingAlts.push({ file: "home", at: "b.jpg", block: "en", src: "b.jpg" });
    assert.doesNotThrow(() => reportMissingAlts(build, "warning"));
    assert.equal(warn.mock.callCount(), 1);
  });
});

describe("reportUnsent, what a preview lists and a send refuses", () => {
  beforeEach(() => mock.method(console, "warn", () => {}));

  // A project with no German title and no German text.
  const UNTRANSLATED = {
    ...PROJECTS,
    "projects/lone.md": "---\ntitle: Lone\nslug_de: lone\nyear: 2020\n---\n\nA text.\n",
  };

  test("a field or a text with no version in a language is a translation missing", () => {
    content(UNTRANSLATED);
    build.missingTranslations.length = 0;
    open().collection(declaration);
    const lone = build.missingTranslations.filter((m) => m.file === "content/projects/lone.md");
    assert.deepEqual(lone, [
      { file: "content/projects/lone.md", lang: "de", field: "title" },
      { file: "content/projects/lone.md", lang: "de", field: "text" },
    ]);
  });

  test("a send refuses them all at once, by file then by language", () => {
    content(UNTRANSLATED);
    build.missingTranslations.length = 0;
    open().collection(declaration);
    refuses(() => reportUnsent(build), {
      message: /content\/projects\/lone\.md → de: title, text/,
    });
  });

  test("a preview lists them and the drafts, and goes on", () => {
    content(UNTRANSLATED);
    preview.missingTranslations.length = 0;
    preview.drafts.length = 0;
    open(preview).collection(declaration);
    const warn = mock.method(console, "warn", () => {});
    assert.doesNotThrow(() => reportUnsent(preview));
    const said = warn.mock.calls.map((call) => String(call.arguments[0])).join("\n");
    assert.match(said, /content\/projects\/lone\.md → de: title, text/);
    assert.match(said, /content\/projects\/_next-project\.md/);
  });

  test("a draft a preview refuses is left out of it, its refusal told, the rest built", () => {
    content({
      ...PROJECTS,
      "projects/_half.md": "---\ntitle: Half\n---\n\nA text.\n",
    });
    preview.draftsRefused.length = 0;
    const { entries } = open(preview).collection(declaration);
    assert.equal(
      entries.some((e) => e.slug === "half"),
      false,
    );
    assert.deepEqual(
      preview.draftsRefused.map(({ file }) => file),
      ["content/projects/_half.md"],
    );
    const warn = mock.method(console, "warn", () => {});
    reportUnsent(preview);
    const said = warn.mock.calls.map((call) => String(call.arguments[0])).join("\n");
    assert.match(said, /content\/projects\/_half\.md: /);
  });

  test("a site of one language has nothing to translate", () => {
    useLanguages(["en"]);
    try {
      content({
        "projects.md": "---\ntitle: Projects\n---\n",
        "projects/lone.md": "---\ntitle: Lone\nyear: 2020\n---\n\nA text.\n",
      });
      build.missingTranslations.length = 0;
      open().collection(declaration);
      assert.deepEqual(build.missingTranslations, []);
    } finally {
      useLanguages(["en", "de"]);
    }
  });
});

// What the texts name, their images and videos, is prepared in one pass once
// every file is read (settle), not as each is.
describe("settle, what the texts name", () => {
  // A theme that lays an image out, and a photo of 16 by 8 pixels.
  const layouts = { image: { kind: "layout" } };
  const photo = () =>
    execFileSync("vips", ["black", path.join(work, "content", "projects", "bread.png"), "16", "8"]);
  const entry = (title, body, extra = "") =>
    `---\ntitle: ${title}\ntitle_de: ${title}\nslug_de: ${title.toLowerCase()}\n${extra}---\n\n${body}\n`;
  const withImages = (send = true) => buildIn(work, { layouts, send });
  /** @param {{ message?: string, text?: string }} said */
  const imageMessage = ({ message, text }) => (message ?? text)?.match(/[a-e]\.png/)?.[0];

  test("an image is prepared once every text is read, and its block filled then", () => {
    content({
      ...PROJECTS,
      "projects/bread.md": entry("Bread", "![Un pain](bread.png)", "year: 2023\n"),
    });
    photo();
    const site = open(withImages());
    const bread = site.collection(declaration).entries.find((e) => e.slug === "bread");
    assert.deepEqual(bread.description.en, [{}]);
    site.settle();
    assert.equal(bread.description.en[0].brick, "image");
    assert.match(
      bread.description.en[0].values.image.src,
      /^\/medias\/projects\/bread\/bread-4w\./,
    );
    assert.deepEqual(site.refused, []);
  });

  test("every image that cannot be prepared is told, across the texts, together", () => {
    content({
      ...PROJECTS,
      "projects/bread.md": entry("Bread", "![a](a.png)\n\nText.\n\n![b](b.png)", "year: 2023\n"),
      "projects/salt.md": entry("Salt", "![c](c.png)", "year: 2022\n"),
    });
    const made = withImages();
    const site = open(made);
    site.collection(declaration);
    site.settle();
    assert.deepEqual(site.refused.map(imageMessage), ["a.png", "b.png", "c.png"]);
    refuses(() => reportMissingAlts(made, "error", site.refused), {
      message: /projects\/bread\.md[^\n]*a\.png[\s\S]*b\.png[\s\S]*projects\/salt\.md[^\n]*c\.png/,
    });
  });

  test("a folder's own page and a page alone have theirs prepared in the same pass", () => {
    content({
      ...PROJECTS,
      "projects.md": entry("Projects", "![d](d.png)"),
      "about.md": entry("About", "![e](e.png)"),
    });
    const site = open(withImages());
    site.collection(declaration);
    site.standalone("about.md", "text");
    site.settle();
    assert.deepEqual(site.refused.map(imageMessage), ["d.png", "e.png"]);
  });

  test("a thumbnail's file is prepared in the pass too", () => {
    content({
      ...PROJECTS,
      "projects/bread.md": entry("Bread", "A text.", "year: 2023\nthumbnail: bread.png\n"),
    });
    photo();
    const site = createContent({
      build: withImages(),
      base: "https://example.org",
      summary,
      fieldsOf: (brick) =>
        brick === "project"
          ? { fields: { ...fields, thumbnail: "image" }, label: "theme/bricks/project/brick.json" }
          : fieldsOf(brick),
    });
    const bread = site.collection(declaration).entries.find((e) => e.slug === "bread");
    assert.equal(bread.image.src, undefined);
    site.settle();
    assert.match(bread.image.src, /^\/medias\/projects\/bread\/bread-4w\./);
  });

  test("a draft that cannot be prepared is left out of a preview, its refusals told as a warning", () => {
    content({
      ...PROJECTS,
      "projects/_half.md": entry("Half", "![a](a.png)\n\n![b](b.png)", "year: 2028\n"),
    });
    const made = withImages(false);
    const site = open(made);
    const folder = site.collection(declaration);
    assert.equal(
      folder.entries.some((e) => e.slug === "half"),
      true,
    );
    site.settle();
    assert.equal(
      folder.entries.some((e) => e.slug === "half"),
      false,
    );
    // The three entries and the draft the folder already had.
    assert.equal(folder.entries.length, 4);
    // The preview goes on: no refusal of the files, the draft's told as a warning.
    assert.deepEqual(site.refused, []);
    assert.deepEqual(
      made.draftsRefused.map(({ file }) => file),
      ["content/projects/_half.md"],
    );
    // Both of its images in one refusal.
    assert.deepEqual(made.draftsRefused[0].error.told.map(imageMessage), ["a.png", "b.png"]);
    const warn = mock.method(console, "warn", () => {});
    reportUnsent(made);
    const said = warn.mock.calls.map((call) => String(call.arguments[0])).join("\n");
    assert.match(said, /_half\.md[^\n]*a\.png[\s\S]*b\.png/);
  });

  test("a draft whose images can be prepared stays in the preview", () => {
    content({
      ...PROJECTS,
      "projects/_half.md": entry("Half", "![a](bread.png)", "year: 2028\n"),
    });
    photo();
    const made = withImages(false);
    const site = open(made);
    const folder = site.collection(declaration);
    site.settle();
    assert.equal(
      folder.entries.some((e) => e.slug === "half" && e.draft),
      true,
    );
    assert.deepEqual(made.draftsRefused, []);
  });

  test("a draft left out is no slug clash; one that stays is", () => {
    const clashing = (image) => ({
      ...PROJECTS,
      "projects/half.md": entry("Half", "A text.", "year: 2028\n"),
      "projects/_half.md": entry("Half", `![a](${image})`, "year: 2028\n"),
    });
    content(clashing("a.png"));
    const gone = open(withImages(false));
    gone.collection(declaration);
    gone.settle();
    assert.deepEqual(gone.refused, []);
    content(clashing("bread.png"));
    photo();
    const kept = open(withImages(false));
    kept.collection(declaration);
    kept.settle();
    assert.equal(kept.refused.length, 1);
    assert.match(kept.refused[0].message, /same address/);
  });
});

describe("siteWords", () => {
  const SITE =
    "---\ntitle: Studio\ntitle_de: Studio\nauthor: Anna\nauthor_de: Anna\ntagline: Design\ntagline_de: Gestaltung\ncity: Zurich\ncity_de: Zürich\n---\n";

  test("content/site.md gives the site's words", () => {
    content({ "site.md": SITE });
    const site = open();
    assert.deepEqual(site.siteWords(), {
      site: {
        title: { en: "Studio", de: "Studio" },
        author: { en: "Anna", de: "Anna" },
        tagline: { en: "Design", de: "Gestaltung" },
        city: { en: "Zurich", de: "Zürich" },
      },
      theme: {},
      navigation: {},
    });
    assert.deepEqual(site.refused, []);
  });

  test("a word of the theme it replaces comes apart from the site's", () => {
    content({ "site.md": SITE.replace(/---\n$/, "projects: Work\nprojects_de: Arbeit\n---\n") });
    const site = createContent({
      build,
      base: "https://example.org",
      summary,
      fieldsOf,
      themeWords: ["projects"],
    });
    assert.deepEqual(site.siteWords().theme, { projects: { en: "Work", de: "Arbeit" } });
  });

  test("the nav and the footer's links are lists of page names, apart from the words", () => {
    content({
      "site.md": SITE.replace(
        /---\n$/,
        "navigation: gallery, about-us,contact\nfooterNavigation: legal\n---\n",
      ),
    });
    const { site, navigation } = open().siteWords();
    assert.deepEqual(navigation, {
      navigation: ["gallery", "about-us", "contact"],
      footerNavigation: ["legal"],
    });
    assert.equal("navigation" in site, false);
  });

  test("with no content/site.md, the site is refused with the other files", () => {
    content({});
    const site = open();
    assert.deepEqual(site.siteWords(), { site: {}, theme: {}, navigation: {} });
    assert.match(site.refused[0].message, /^content\/site\.md is missing/);
  });
});
