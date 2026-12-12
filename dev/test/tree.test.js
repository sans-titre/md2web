import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { createContent, reportMissingAlts } from "../../engine/lib/content.js";
import { inLanguage, useLanguages } from "../../engine/lib/i18n.js";
import { namesFrom } from "../../engine/lib/refusal.js";
import { render } from "../../engine/lib/template.js";
import { readTree, writeTree } from "../../engine/lib/tree.js";
import { buildIn, refuses } from "./support.js";

// tree.js reads content/ from the site's folder: one of its own.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-tree-"));
// Built to be sent: a draft is left out.
const build = buildIn(work, { send: true });
namesFrom(work);
useLanguages(["en"]);
after(() => fs.rmSync(work, { recursive: true, force: true }));

const BRICKS = {
  text: { title: "text", text: "markdown" },
  gallery: { title: "text" },
  // A list with the folder's own text above its entries.
  listing: { title: "text", text: "markdown" },
  project: { title: "text", text: "markdown" },
  // Two folders linked: a work picks its people, a person is handed the works.
  work: { title: "text", people: "entries" },
  person: { title: "text", works: "inverse" },
  featuring: { title: "text", works: "entries" },
  // A page that lists a whole folder: a file, or the page of another folder.
  showcase: { title: "text", works: "folder" },
  team: { title: "text", works: "folder" },
};
const fieldsOf = (brick) => ({ fields: BRICKS[brick], label: `theme/bricks/${brick}/brick.json` });
const PAGE = (title) => `---\ntitle: ${title}\n---\n\nA text.\n`;

// theme.json's pages as readSettings writes them in full (engine/lib/theme-settings.js).
const inFull = (pages) =>
  Object.fromEntries(
    Object.entries(pages).map(([name, made]) => [
      name,
      typeof made === "string" ? { brick: made } : made,
    ]),
  );

// content/ made again from the files a test gives, the home's text among
// them (home.md, the site being in English) unless a test leaves it out
// (null); then what readTree makes of the
// home and the pages theme.json names, with the refusals told at the end of
// Read. lists: the client's "navigation" and "footerNavigation", as
// content/site.md gives them.
function tree(pages, files, home = "text", lists = {}) {
  fs.rmSync(path.join(work, "content"), { recursive: true, force: true });
  const all = { "home.md": PAGE("Home"), ...files };
  for (const [file, text] of Object.entries(all)) {
    if (text === null) continue;
    fs.mkdirSync(path.dirname(path.join(work, "content", file)), { recursive: true });
    fs.writeFileSync(path.join(work, "content", file), text);
  }
  const content = createContent({
    build,
    base: "https://example.org",
    summary: () => ({ en: "A text." }),
    fieldsOf,
  });
  const read = readTree({
    content,
    theme: { settings: { home, pages: inFull(pages) }, fields: fieldsOf },
    paths: build.paths,
    lists,
  });
  reportMissingAlts(build, "error", content.refused);
  return read;
}

const FILES = {
  "about.md": PAGE("About"),
  "projects.md": PAGE("Projects").replace("\n\nA text.\n", "\n"),
  "projects/night-lines.md": PAGE("Night Lines"),
};
const PAGES = {
  "about.md": "text",
  projects: { list: "gallery", entry: "project" },
};

describe("readTree", () => {
  test("the home first, then a file is a page, a folder a collection, in the order theme.json names them", () => {
    const read = tree(PAGES, FILES);
    assert.deepEqual(
      read.map((node) => node.name),
      ["home.md", "about.md", "projects"],
    );
    assert.equal(read[1].page.url, "/about");
    assert.equal(read[2].collection.entries[0].url, "/projects/night-lines");
  });

  test("content/home.md is the home page, made of the brick theme.json names in home", () => {
    const read = tree({}, {}, "gallery");
    assert.equal(read.length, 1);
    assert.deepEqual(
      { root: read[0].root, brick: read[0].brick, url: read[0].page.url },
      { root: true, brick: "gallery", url: "/" },
    );
  });

  test("a site with no content/home.md is told that the home has no text", () => {
    refuses(() => tree(PAGES, { ...FILES, "home.md": null }), {
      message: /content\/home\.md is missing: it is the home page's text/,
    });
  });

  test("a file of content/ that theme.json does not name makes no page, and the client is told", () => {
    refuses(() => tree(PAGES, { ...FILES, "contact.md": PAGE("Contact") }), {
      message: /content\/contact\.md: /,
    });
    refuses(() => tree(PAGES, { ...FILES, "notes/first.md": PAGE("First") }), {
      message: /content\/notes: /,
    });
  });

  test("a draft, prefixed with an underscore, is not told", () => {
    assert.doesNotThrow(() => tree(PAGES, { ...FILES, "_soon.md": PAGE("Soon") }));
  });

  test("a page theme.json names with no file behind it fails, naming the file", () => {
    const { "about.md": _, ...noAbout } = FILES;
    refuses(() => tree(PAGES, noAbout), { message: /content\/about\.md: missing/ });
  });
});

describe("readTree, the names of the nav and the footer's links", () => {
  const SITE = (lines) => `---\ntitle: Site\n${lines}---\n`;
  const PAGES_AND_FOLDER = { ...PAGES, "contact.md": "text" };
  const FILES_AND_CONTACT = { ...FILES, "contact.md": PAGE("Contact") };

  test("a page's name is its file's without .md, a folder's its own: every one may be named", () => {
    assert.doesNotThrow(() =>
      tree(PAGES_AND_FOLDER, FILES_AND_CONTACT, "text", {
        navigation: ["projects", "about", "contact"],
        footerNavigation: ["about"],
      }),
    );
  });

  test("a name that is no page is refused at its line of site.md, with the names there are", () => {
    const files = {
      ...FILES,
      "site.md": SITE("navigation: about, contacts\n"),
    };
    refuses(() => tree(PAGES, files, "text", { navigation: ["about", "contacts"] }), {
      message:
        /content\/site\.md, line 3: "navigation" cannot lead to "contacts"[^\n]*Possible: about, projects/,
    });
  });

  test("the footer's names are checked as the nav's, at their own line", () => {
    const files = { ...FILES, "site.md": SITE("navigation: about\nfooterNavigation: legal\n") };
    refuses(
      () => tree(PAGES, files, "text", { navigation: ["about"], footerNavigation: ["legal"] }),
      { message: /content\/site\.md, line 4: "footerNavigation" cannot lead to "legal"/ },
    );
  });

  test("every wrong name is told at once", () => {
    const files = { ...FILES, "site.md": SITE("navigation: abut, projcts\n") };
    refuses(() => tree(PAGES, files, "text", { navigation: ["abut", "projcts"] }), {
      message: /"abut"[^\n]*\n[^\n]*"projcts"/,
    });
  });

  test("the home is not a name: the site's name links to it", () => {
    refuses(() => tree(PAGES, FILES, "text", { navigation: ["home"] }), {
      message: /"home"[^\n]*Possible: about, projects/,
    });
  });

  test("a draft, a folder's entry and site.md are no names either", () => {
    for (const name of ["soon", "night-lines", "site"])
      refuses(
        () => tree(PAGES, { ...FILES, "_soon.md": PAGE("Soon") }, "text", { navigation: [name] }),
        { message: new RegExp(`"${name}"`) },
      );
  });
});

describe("readTree, the pages linked", () => {
  const HEADER = (title, more = "") => `---\ntitle: ${title}\n${more}---\n`;
  const LINKED_PAGES = {
    works: { list: "gallery", entry: "work" },
    people: { list: "gallery", entry: "person" },
  };
  const LINKED_FILES = {
    "home.md": HEADER("Home", "works: signs\n"),
    "works.md": HEADER("Works"),
    "works/posters.md": HEADER("Posters", "people: luca, anna\n"),
    "works/signs.md": HEADER("Signs", "people: anna\n"),
    "people.md": HEADER("People"),
    "people/anna.md": HEADER("Anna"),
    "people/luca.md": HEADER("Luca"),
    "people/mia.md": HEADER("Mia"),
  };
  const slugs = (entries) => entries.map((entry) => entry.slug);
  const entryOf = (read, folder, slug) =>
    read
      .find((node) => node.name === folder)
      .collection.entries.find((entry) => entry.slug === slug);

  test("a page is linked to the entries its header names, in the order written", () => {
    const read = tree(LINKED_PAGES, LINKED_FILES, "featuring");
    assert.deepEqual(slugs(entryOf(read, "works", "posters").linked.people), ["luca", "anna"]);
    assert.deepEqual(slugs(read[0].page.linked.works), ["signs"]);
  });

  test("an entry is handed the entries that named it, in their folder's order, or none", () => {
    const read = tree(LINKED_PAGES, LINKED_FILES, "featuring");
    assert.deepEqual(slugs(entryOf(read, "people", "anna").linked.works), ["posters", "signs"]);
    assert.deepEqual(slugs(entryOf(read, "people", "luca").linked.works), ["posters"]);
    assert.deepEqual(entryOf(read, "people", "mia").linked.works, []);
  });

  test("a name that is no file of the folder is refused, at its line, with the ones there are", () => {
    const files = { ...LINKED_FILES, "works/signs.md": HEADER("Signs", "people: ana\n") };
    refuses(() => tree(LINKED_PAGES, files, "featuring"), {
      message:
        /content\/works\/signs\.md, line 3: "ana"[^\n]*content\/people\/[^\n]*anna, luca, mia/,
    });
  });

  test("a draft is not an entry to pick", () => {
    const { "people/luca.md": luca, ...files } = LINKED_FILES;
    refuses(() => tree(LINKED_PAGES, { ...files, "people/_luca.md": luca }, "featuring"), {
      message: /content\/works\/posters\.md, line 3: "luca"/,
    });
  });

  test("every wrong name is told at once, one per file", () => {
    const files = {
      ...LINKED_FILES,
      "home.md": HEADER("Home", "works: sings\n"),
      "works/signs.md": HEADER("Signs", "people: ana\n"),
    };
    refuses(() => tree(LINKED_PAGES, files, "featuring"), {
      message: /"sings"[^\n]*\n[^\n]*"ana"/,
    });
  });

  test("a page may list every entry of another folder, in that folder's order", () => {
    const read = tree(
      { ...LINKED_PAGES, people: { list: "team", entry: "person" } },
      { ...LINKED_FILES, "home.md": HEADER("Home") },
      "showcase",
    );
    assert.deepEqual(slugs(read[0].page.linked.works), ["posters", "signs"]);
    assert.deepEqual(slugs(read[2].collection.linked.works), ["posters", "signs"]);
  });

  test("while a file is refused, no name is: it may be that file's", () => {
    const files = { ...LINKED_FILES, "people/anna.md": "---\ntitel: Anna\n---\n" };
    refuses(() => tree(LINKED_PAGES, files, "featuring"), { message: /^(?![\s\S]*is not a file)/ });
  });
});

// What writeTree asks of the pages it writes, noted rather than written.
// engine: the bricks that are the engine's own, not the theme's.
/** @param {any} node @param {{ notFound?: string, computed?: any, engine?: string[], lists?: any }} [options] */
function written(node, { notFound, computed, engine = [], lists } = {}) {
  /** @type {any[]} */
  const calls = [];
  const bricks = {
    landing: "<main>{{text}}</main>",
    text: "<h1>{{title}}</h1>{{text}}",
    gallery: "<h1>{{title}}</h1>\n{{> item entries}}",
    item: "<i>{{slug}}</i>",
    shown: "<h1>{{title}}</h1>\n{{> named entries}}",
    named: "<b>{{title}}</b>",
    placed: "<i>{{slug}}:{{at}}</i>",
    showcase: "{{> placed works}}",
    index: "{{> full entries}}",
    full: "<h2>{{title}}</h2>\n{{text}}",
    texts: "{{> full works}}",
    quote: "<q>{{line}}</q>",
    project: "<h1>{{title}}</h1>{{year}}{{text}}",
    work: "<h1>{{title}}</h1>\n{{> item people}}",
    404: "<p>No</p>",
    gone: "<p>No{{why}}</p>",
    skeleton: "",
    listing: "<h1>{{title}}</h1>\n{{text}}\n{{> item entries}}",
  };
  const fields = {
    landing: { text: "markdown" },
    text: { title: "text", text: "markdown" },
    gallery: { title: "text" },
    shown: { title: "text" },
    listing: { title: "text", text: "markdown" },
    project: { title: "text", year: "date", text: "markdown" },
    work: { title: "text", people: "entries" },
    showcase: { works: "folder" },
    index: {},
    texts: { works: "folder" },
    404: {},
    gone: {},
  };
  const theme = {
    settings: { notFound, frame: "skeleton" },
    fields: (brick) => ({ fields: fields[brick] }),
    isEngine: (brick) => engine.includes(brick),
    brick: (name) => bricks[name],
    render: (name, values) => render(bricks[name], values, (piece) => bricks[piece]),
  };
  const titles = (sections) => sections.map((section) => section.title);
  const pages = {
    nav: (sections, footer) => calls.push({ nav: titles(sections), footer: titles(footer) }),
    page: (segments, options) => calls.push({ segments, ...options }),
  };
  const config = { site: { llmsIntro: { en: "For machines." } } };
  const schema = { website: () => "website" };
  const pieces = {
    listItem: (entry, index) => ({ slug: entry.slug, title: entry.title, at: index ?? "none" }),
    llmsLink: (entry) => ({ title: entry.title }),
  };
  const markdownOf = (page) => `markdown:${page.title}`;
  const llms = writeTree(node, {
    pages,
    theme,
    config,
    schema,
    pieces,
    markdownOf,
    ...(computed && { computed }),
    ...(lists && { lists }),
  });
  return { calls, llms };
}

const entry = (slug) => ({
  slug,
  title: slug,
  path: ["projects", slug],
  description: { en: [{ html: `<p>${slug}.</p>` }] },
  summary: { en: `${slug}.` },
  year: 2024,
  image: { share: "share.jpg" },
});
const TREE = [
  {
    name: "home.md",
    root: true,
    brick: "landing",
    page: { path: [], description: { en: [{ html: "<p>Home.</p>" }] }, summary: { en: "Home." } },
  },
  {
    name: "projects",
    list: "gallery",
    entry: "project",
    collection: { title: "Projects", segment: "projects", entries: [entry("a"), entry("b")] },
  },
  {
    name: "about.md",
    brick: "text",
    page: {
      title: "About",
      segment: "about",
      path: ["about"],
      description: { en: [{ html: "<p>Us.</p>" }] },
      summary: { en: "Us." },
    },
  },
];

describe("writeTree", () => {
  const render = (call, uses = new Set()) =>
    inLanguage("en", () => ({ html: call.content("en", uses), uses }));

  test("without navigation, the nav names every page but the home, by the names of their files", () => {
    assert.deepEqual(written(TREE).calls[0], { nav: ["About", "Projects"], footer: [] });
  });

  test("the nav is what site.md's navigation names, in the order written", () => {
    const { calls } = written(TREE, { lists: { navigation: ["projects", "about"] } });
    assert.deepEqual(calls[0].nav, ["Projects", "About"]);
  });

  test("a page the navigation leaves out is out of the nav, and still a page and in llms.txt", () => {
    const { calls, llms } = written(TREE, { lists: { navigation: ["projects"] } });
    assert.deepEqual(calls[0].nav, ["Projects"]);
    assert.deepEqual(calls.at(-1).segments, ["about"]);
    assert.equal(inLanguage("en", () => llms()).sections.length, 2);
  });

  test("the footer's links are what footerNavigation names, in order, none without it", () => {
    const { calls } = written(TREE, { lists: { footerNavigation: ["about", "projects"] } });
    assert.deepEqual(calls[0], { nav: ["About", "Projects"], footer: ["About", "Projects"] });
    assert.deepEqual(written(TREE, { lists: {} }).calls[0].footer, []);
  });

  test("a brick is handed what build.js computes for it, given its values, its page and the language", () => {
    /** @type {any[]} */
    const seen = [];
    const computed = (brick, values, page, lang) => {
      seen.push({ brick, values, page, lang });
      return brick === "project" ? { ...values, year: "computed" } : values;
    };
    const { calls } = written(TREE, { computed, notFound: "404" });
    assert.equal(render(calls[3]).html, "<h1>a</h1>computed<p>a.</p>");
    const project = seen.find((call) => call.brick === "project");
    assert.equal(project.page.slug, "a");
    assert.equal(project.lang, "en");
    assert.equal(project.values.title, "a");
  });

  test("a title that holds < or & is text, on its page and in a list; build.js reads it as written", () => {
    const named = { ...entry("a"), title: "Salt & <pepper>" };
    const folder = { ...TREE[1].collection, title: "A < B", entries: [named] };
    /** @type {string[]} */
    const read = [];
    const computed = (_brick, values) => {
      read.push(values.title);
      return values;
    };
    const { calls } = written([{ ...TREE[1], list: "shown", collection: folder }], { computed });
    const [list, page] = calls.slice(1).map((call) => render(call).html);
    assert.equal(list, "<h1>A &lt; B</h1>\n<b>Salt &amp; &lt;pepper></b>");
    assert.match(page, /^<h1>Salt &amp; &lt;pepper><\/h1>/);
    assert.deepEqual(read, ["A < B", "Salt & <pepper>"]);
  });

  test("the frame of a page is handed what build.js computes for it, given the page", () => {
    /** @type {any[]} */
    const seen = [];
    const computed = (brick, values, page) => {
      seen.push({ brick, page });
      return values;
    };
    const { calls } = written(TREE, { computed, notFound: "404" });
    assert.deepEqual(calls[3].frame({ page: {} }, "en"), { page: {} });
    assert.deepEqual(seen, [{ brick: "skeleton", page: entry("a") }]);
    calls.at(-1).frame({}, "en");
    assert.equal(seen.at(-1)?.page, null);
  });

  test("the 404 is handed what build.js computes for it, from nothing", () => {
    const computed = (brick, values) => (brick === "gone" ? { why: "!" } : values);
    const { calls } = written(TREE, { computed, notFound: "gone" });
    assert.equal(render(calls.at(-1)).html, "<p>No!</p>");
  });

  test("the home is the website, with the summary of its text and no title", () => {
    const home = written(TREE).calls[1];
    assert.deepEqual(home.segments, []);
    assert.equal(home.structuredData, "website");
    assert.deepEqual(home.description, { en: "Home." });
    assert.equal(home.title, undefined);
    assert.equal(render(home).html, "<main><p>Home.</p></main>");
  });

  test("a folder is a list page with a piece per entry, and a page per entry", () => {
    const { calls } = written(TREE);
    const list = calls[2];
    assert.deepEqual(list.segments, ["projects"]);
    assert.equal(list.section, "projects");
    assert.equal(list.markdown, undefined);
    assert.equal(render(list).html, "<h1>Projects</h1>\n<i>a</i>\n<i>b</i>");
    const [first] = [calls[3], calls[4]];
    assert.deepEqual(first.segments, ["projects", "a"]);
    assert.equal(first.structuredData, undefined);
    assert.equal(first.share, "share.jpg");
    assert.equal(first.markdown, "markdown:a");
    assert.deepEqual(first.description, { en: "a." });
  });

  test("an entry page is made of its fields: its title, its year, its text written by the bricks", () => {
    const { calls } = written(TREE);
    assert.equal(render(calls[3]).html, "<h1>a</h1>2024<p>a.</p>");
  });

  test("a folder's entries on a page have their place in the list, those it names have none", () => {
    const works = [entry("a"), entry("b")];
    const showcase = {
      name: "showcase.md",
      brick: "showcase",
      page: { title: "Home", path: ["home"], linked: { works } },
    };
    const posters = { ...entry("posters"), linked: { people: works } };
    const { calls } = written([
      showcase,
      {
        name: "works",
        list: "gallery",
        entry: "work",
        collection: { title: "Works", segment: "works", entries: [posters] },
      },
    ]);
    assert.equal(render(calls[1]).html, "<i>a:0</i>\n<i>b:1</i>");
    assert.match(render(calls[3]).html, /<i>a<\/i>\n<i>b<\/i>/);
  });

  test("a page is handed the entries it is linked to, each as an item of a list", () => {
    const linkedTo = { ...entry("posters"), linked: { people: [entry("luca"), entry("anna")] } };
    const { calls } = written([
      {
        name: "works",
        list: "gallery",
        entry: "work",
        collection: { title: "Works", segment: "works", entries: [linkedTo] },
      },
    ]);
    assert.equal(render(calls[2]).html, "<h1>posters</h1>\n<i>luca</i>\n<i>anna</i>");
  });

  // A folder whose entries' text has a brick in it, listed by its own page.
  const quoted = (slug) => ({
    ...entry(slug),
    description: { en: [{ html: `<p>${slug}.</p>` }, { brick: "quote", values: { line: slug } }] },
  });
  const folderOf = (list, entries) => ({
    name: "projects",
    list,
    entry: "project",
    collection: { title: "Projects", segment: "projects", entries },
  });

  test("an item carries its entry's text, written by the bricks, and the page carries them", () => {
    const { calls } = written([folderOf("index", [quoted("a"), quoted("b")])]);
    const { html, uses } = render(calls[1]);
    assert.equal(html, "<h2>a</h2>\n<p>a.</p>\n<q>a</q>\n<h2>b</h2>\n<p>b.</p>\n<q>b</q>");
    assert.deepEqual([...uses], ["index", "quote"]);
  });

  test("a list that puts no text in writes none, and carries none of its bricks", () => {
    const copied = (_brick, values) => structuredClone(values) && values;
    const { calls } = written([folderOf("gallery", [quoted("a")])], { computed: copied });
    assert.deepEqual([...render(calls[1]).uses], ["gallery"]);
  });

  test("a folder another page lists brings its entries' text, a folder whose brick has none brings none", () => {
    const listing = (works, entryBrick) =>
      written([
        {
          name: "texts.md",
          brick: "texts",
          page: { title: "Home", path: ["home"], linked: { works } },
        },
        {
          name: "works",
          list: "gallery",
          entry: entryBrick,
          collection: { title: "Works", segment: "works", entries: works },
        },
      ]).calls[1];
    assert.equal(render(listing([quoted("a")], "project")).html, "<h2>a</h2>\n<p>a.</p>\n<q>a</q>");
    assert.throws(() => render(listing([entry("a")], "work")), /no value for \{\{text\}\}/);
  });

  test("a page says which brick it is made of, for the CSS and JavaScript it carries", () => {
    const { calls } = written(TREE);
    assert.deepEqual([...render(calls[3]).uses], ["project"]);
    assert.deepEqual([...render(calls[5]).uses], ["text"]);
  });

  test("a page says what it is, for the classes of its <body>", () => {
    const { calls } = written(TREE, { notFound: "404" });
    const says = (/** @type {any} */ { brick, kind, name, folder }) => ({
      brick,
      kind,
      name,
      folder,
    });
    assert.deepEqual(calls.slice(1).map(says), [
      { brick: "landing", kind: "home", name: "home", folder: undefined },
      { brick: "gallery", kind: "list", name: "projects", folder: undefined },
      { brick: "project", kind: "entry", name: "a", folder: "projects" },
      { brick: "project", kind: "entry", name: "b", folder: "projects" },
      { brick: "text", kind: "page", name: "about", folder: undefined },
      { brick: "404", kind: "not-found", name: undefined, folder: undefined },
    ]);
  });

  test("the engine's own bricks are no class of the <body>, so that .page stays the pages'", () => {
    const { calls } = written(TREE, {
      notFound: "404",
      engine: ["landing", "gallery", "project", "text", "404"],
    });
    assert.deepEqual(
      calls.slice(1).map(({ brick, kind }) => [brick, kind]),
      [
        [null, "home"],
        [null, "list"],
        [null, "entry"],
        [null, "entry"],
        [null, "page"],
        [null, "not-found"],
      ],
    );
  });

  test("a folder's own text is written above its entries, by the list that takes one", () => {
    const own = {
      ...TREE[1],
      list: "listing",
      collection: {
        ...TREE[1].collection,
        file: "content/projects.md",
        heading: "# Projects",
        description: { en: [{ html: "<p>What we made.</p>" }] },
      },
    };
    const { calls } = written([TREE[0], own]);
    const list = calls.find((call) => call.kind === "list");
    assert.equal(render(list).html, "<h1>Projects</h1>\n<p>What we made.</p>\n<i>a</i>\n<i>b</i>");
    // Its file is told by a second main title in it.
    assert.deepEqual(list.source, { file: "content/projects.md", heading: "# Projects" });
  });

  test("the 404, if the theme has one, is a page that is no file's", () => {
    const { calls } = written(TREE, { notFound: "404" });
    const last = calls.at(-1);
    assert.deepEqual(last.segments, ["404"]);
    assert.deepEqual([...render(last).uses], ["404"]);
    assert.equal(render(last).html, "<p>No</p>");
    assert.equal(
      written(TREE).calls.some((call) => call.title === "404"),
      false,
    );
  });

  test("llms.txt has a section per page of the nav that has a text, in the language it is read in", () => {
    const { llms } = written(TREE);
    assert.deepEqual(
      inLanguage("en", () => llms()),
      {
        intro: "For machines.",
        sections: [
          { title: "Projects", links: [{ title: "a" }, { title: "b" }] },
          { title: "About", links: [{ title: "About" }] },
        ],
      },
    );
  });
});
