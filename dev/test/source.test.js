import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import { namesFrom } from "../../engine/lib/refusal.js";
import { checkFields, localizedBody, readEntry, readWords } from "../../engine/lib/source.js";
import { buildIn, refuses } from "./support.js";

useLanguages(["en", "de"]);

let folder;
before(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-source-"));
  // A refusal names its file from the site's folder, and finds its line there.
  namesFrom(folder);
});
after(() => fs.rmSync(folder, { recursive: true, force: true }));

// A source file in a folder of its own, read as an entry of a collection.
/** @type {Record<string, any>} */
const fields = { title: "text", year: "date" };
function read(name, text, entryFields = fields, theme = {}) {
  const entry = open(name, text, entryFields, theme);
  // What the entry names is prepared at the end of Read, once every file is
  // read (engine/lib/content.js): here, at once.
  for (const { run } of entry.medias) run();
  return entry;
}

// The same, what it names left to prepare.
function open(name, text, entryFields = fields, theme = {}) {
  const dir = path.join(folder, "projects");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.md`), text);
  return readEntry(dir, `${name}.md`, { build: buildIn(folder, theme), fields: entryFields });
}

const nightLines = `---
title: Night Lines
title_de: Nachtlinien
slug_de: nachtlinien
year: 2024-03
---

Signage for a night-train platform.

+++ de

Beschilderung für einen Nachtzug-Bahnsteig.
`;

describe("readEntry", () => {
  test("the title, translated, and the slug in each language", () => {
    const entry = read("night-lines", nightLines);
    assert.deepEqual(entry.title, { en: "Night Lines", de: "Nachtlinien" });
    assert.deepEqual(entry.slugs, { en: "night-lines", de: "nachtlinien" });
  });

  test("a year gives its year, and its month orders the lists", () => {
    const entry = read("night-lines", nightLines);
    assert.equal(entry.year, 2024);
    assert.equal(entry.date, "2024-03");
  });

  test("a year with no month is only the year", () => {
    const entry = read(
      "alpine-timetable",
      nightLines.replace("2024-03", "2026").replace("night", "alpine"),
    );
    assert.equal(entry.year, 2026);
    assert.equal(entry.date, "2026");
  });

  test("the text is written in each language", () => {
    const entry = read("night-lines", nightLines);
    assert.deepEqual(entry.description.en, [
      { html: "<p>Signage for a night-train platform.</p>" },
    ]);
    assert.deepEqual(entry.description.de, [
      { html: "<p>Beschilderung für einen Nachtzug-Bahnsteig.</p>" },
    ]);
  });

  test("a title is set in its language's typography, as the text is", () => {
    const entry = read(
      "night-lines",
      nightLines.replace("Night Lines", 'The night\'s "lines"').replace("Nachtlinien", '"Nacht"'),
    );
    assert.deepEqual(entry.title, { en: "The night’s “lines”", de: "„Nacht“" });
  });

  test("a title with no translation is the same in every language", () => {
    const plain = nightLines.replace("title_de: Nachtlinien\n", "");
    assert.equal(read("night-lines", plain).title, "Night Lines");
  });

  test("a file with no frontmatter has no title and fails", () => {
    refuses(() => read("night-lines", "Signage for a night-train platform."));
  });
});

// A source the build refuses, one mistake each.
const REFUSED = [
  ["a slug with capitals", nightLines.replace("slug_de: nachtlinien", "slug_de: Nachtlinien")],
  ["a frontmatter key the collection does not know", nightLines.replace("year:", "yeer:")],
  ["a frontmatter key given twice", nightLines.replace("year: 2024-03", "year: 2024\nyear: 2025")],
  ["a frontmatter key with no value", nightLines.replace("year: 2024-03", "year:")],
  ["a frontmatter never closed", nightLines.replace("---\n\nSignage", "\nSignage")],
  ["a year that is not a year", nightLines.replace("2024-03", "2024-13")],
  [
    "a text translated into a language the site does not have",
    `${nightLines}\n+++ it\n\nSegnaletica.\n`,
  ],
];

const withCover = { title: "text", cover: "image" };
const plain =
  "---\ntitle: Night Lines\ntitle_de: Nachtlinien\nslug_de: nachtlinien\n---\n\nA text.\n";

describe("readEntry, a header's values", () => {
  test("a value is text, never YAML: a number stays one, quotes are shown", () => {
    const text = nightLines
      .replace("title: Night Lines", 'title: "2046"')
      .replace("title_de: Nachtlinien", "title_de: 2046");
    const entry = read("night-lines", text);
    assert.deepEqual(entry.title, { en: "“2046”", de: "2046" });
  });
});

describe("readEntry, its main title", () => {
  test("the first # of its text, or a line underlined with ===, is noted; one in code is not", () => {
    const heading = (text) => read("night-lines", nightLines.replace("Signage for", text)).heading;
    assert.equal(heading("# Night\n\nSignage for"), "# Night");
    assert.equal(heading("Night\n===\n\nSignage for"), "Night");
    assert.equal(heading("```\n# not a title\n```\n\nSignage for"), undefined);
    assert.equal(heading("## A part\n\nSignage for"), undefined);
  });
});

describe("readEntry, thumbnail and title", () => {
  test("every field the brick declares is required, its text too", () => {
    refuses(() => read("night-lines", plain, withCover), {
      message: /projects\/night-lines\.md: no "cover"/,
    });
    const noText = plain.replace("A text.\n", "");
    refuses(() => read("night-lines", noText, { title: "text", text: "markdown" }), {
      message: /projects\/night-lines\.md: no text/,
    });
    assert.doesNotThrow(() => read("night-lines", plain, { title: "text", text: "markdown" }));
  });

  test("a text left empty is no refusal when the file may have none, as a folder's page", () => {
    const noText = plain.replace("A text.\n", "");
    const dir = path.join(folder, "projects");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "night-lines.md"), noText);
    const entry = readEntry(dir, "night-lines.md", {
      build: buildIn(folder),
      fields: { title: "text", text: "markdown" },
      textOptional: true,
    });
    assert.deepEqual(entry.description, { en: [], de: [] });
  });

  // A theme with a class, a padding and a layout for one image, and a photo
  // of 16 by 8 pixels beside the text.
  const theme = {
    layouts: { wide: { kind: "layout" } },
    modifiers: {
      invert: { on: ["image"], layout: false },
      padding: { on: ["image"], value: "percent", layout: false },
      wide: { on: ["image"], layout: true },
    },
  };
  const covered = (cover) => plain.replace("---\n\nA text", `cover: ${cover}\n---\n\nA text`);
  const photo = () => {
    fs.mkdirSync(path.join(folder, "projects"), { recursive: true });
    execFileSync("vips", ["black", path.join(folder, "projects", "bread.png"), "16", "8"]);
  };

  test("a thumbnail takes an image's modifiers, as class and style; its file stays whole", () => {
    photo();
    const { image } = read("night-lines", covered("bread.png {invert 8%}"), withCover, theme);
    assert.equal(image.class, "invert padding");
    assert.equal(image.style, "--padding: 8%");
    assert.deepEqual(image.modifiers, ["invert", "padding"]);
    assert.doesNotMatch(image.src, /padded/);
  });

  test("a thumbnail's file is prepared at the end of Read: listed with the entry until then", () => {
    photo();
    const { image, medias } = open("night-lines", covered("bread.png"), withCover, theme);
    assert.equal(image.src, undefined);
    assert.deepEqual(
      medias.map(({ file }) => file),
      ["projects/night-lines.md"],
    );
    medias[0].run();
    assert.match(image.src, /^\/medias\/.*night-lines\/bread-4w\./);
    assert.equal(image.share.type, "image/jpeg");
  });

  test("a thumbnail whose file is missing is refused when its turn comes, naming its line", () => {
    const { medias } = open("night-lines", covered("missing.png"), withCover, theme);
    refuses(() => medias[0].run(), {
      message: /projects\/night-lines\.md, line 5: .*missing\.png/,
    });
  });

  test("the images of the text follow the thumbnail in the entry's list, once per language", () => {
    photo();
    const text = covered("bread.png").replace("A text.", "![Un pain](bread.png)\n\nA text.");
    const { medias } = open("night-lines", text, withCover, {
      ...theme,
      layouts: { image: { kind: "layout" } },
    });
    // The thumbnail, then the text's image, the text having no translation.
    assert.equal(medias.length, 3);
  });

  test("a thumbnail with no modifier has no class", () => {
    photo();
    assert.equal(read("night-lines", covered("bread.png"), withCover, theme).image.class, null);
  });

  test("a layout, or a value no modifier takes, is refused", () => {
    for (const word of ["wide", "4:5"])
      refuses(() => read("night-lines", covered(`bread.png {${word}}`), withCover, theme), {
        message: new RegExp(`projects/night-lines\\.md, line 5: .*\\{${word}\\}`),
      });
  });

  test("a word the theme does not have is refused, naming its modifiers", () => {
    refuses(() => read("night-lines", covered("bread.png {inverted}"), withCover, theme), {
      message: /projects\/night-lines\.md, line 5: .*\{inverted\}.*\{invert\}, \{8%\}\./,
    });
  });

  test("an entry with no title fails, naming the file", () => {
    const text = "---\nslug_de: nachtlinien\n---\n\nA text.\n";
    refuses(() => read("night-lines", text, { title: "text" }), {
      message: /projects\/night-lines\.md: /,
    });
  });
});

describe("readEntry, the entries a page picks", () => {
  const withPeople = { title: "text", people: "entries" };
  const picking = (line) => plain.replace("---\n\nA text", `${line}\n---\n\nA text`);

  test("the file names of a folder's entries, as written and in their order", () => {
    const entry = read("night-lines", picking("people: luca,  anna"), withPeople);
    assert.deepEqual(entry.named, { people: ["luca", "anna"] });
  });

  test("a name written twice is refused, at the line of the field", () => {
    refuses(() => read("night-lines", picking("people: anna, luca, anna"), withPeople), {
      message: /projects\/night-lines\.md, line 5: "anna"/,
    });
  });

  test("a line with no name is an empty field", () => {
    refuses(() => read("night-lines", picking("people: ,"), withPeople), {
      message: /projects\/night-lines\.md, line 5: /,
    });
  });

  test("the field is required, as every other", () => {
    refuses(() => read("night-lines", plain, withPeople), { message: /no "people"/ });
  });

  test("the other end is written nowhere: no line asked, and none taken", () => {
    const listed = { title: "text", people: "inverse" };
    assert.deepEqual(read("night-lines", plain, listed).named, {});
    refuses(() => read("night-lines", picking("people: anna"), listed), {
      message: /projects\/night-lines\.md, line 5: /,
    });
  });

  test("a whole folder, or a value build.js computes, is written nowhere either", () => {
    for (const type of ["folder", "computed"]) {
      const fields = { title: "text", people: type };
      assert.deepEqual(read("night-lines", plain, fields).named, {});
      refuses(() => read("night-lines", picking("people: anna"), fields), {
        message: /projects\/night-lines\.md, line 5: /,
      });
    }
  });
});

describe("readEntry, a source it refuses", () => {
  for (const [name, text] of REFUSED) {
    test(name, () => {
      refuses(() => read("night-lines", text));
    });
  }

  test("every refusal of a frontmatter is told at once, each with its line", () => {
    const text = nightLines.replace("year: 2024-03", "yeer: 2024\nyear: soon");
    refuses(() => read("night-lines", text), {
      message: /night-lines\.md, line 5: [^\n]*"yeer: 2024"[^\n]*\n[^\n]*line 6: [^\n]*"soon"/,
    });
  });

  test("a title written but refused is not told missing as well", () => {
    const text = nightLines.replace("title: Night Lines", "title:");
    refuses(() => read("night-lines", text), { message: /^(?![\s\S]*no title)/ });
  });
});

describe("checkFields", () => {
  test("a page does not take what a text gives between fences", () => {
    refuses(() => checkFields({ title: "text", images: "images" }, "projects"));
    refuses(() => checkFields({ title: "text", lines: "lines" }, "projects"));
  });

  test("an entry has a title", () => {
    refuses(() => checkFields({ year: "date" }, "projects"));
    assert.doesNotThrow(() => checkFields(fields, "projects"));
  });

  test("a collection has one date and one image at most", () => {
    refuses(() => checkFields({ title: "text", year: "date", made: "date" }, "projects"));
    refuses(() => checkFields({ title: "text", cover: "image", thumb: "image" }, "projects"));
  });
});

describe("localizedBody", () => {
  test("a text with no translation is the same in every language", () => {
    assert.deepEqual(localizedBody("Studio Quattro, à Zurich.", {}, "about.md"), {
      en: [{ html: "<p>Studio Quattro, à Zurich.</p>" }],
      de: [{ html: "<p>Studio Quattro, à Zurich.</p>" }],
    });
  });

  test("a language with no block shows the first language's text", () => {
    const texts = localizedBody("Hello\n\n+++ de\n\n", {}, "about.md");
    assert.deepEqual(texts.de, [{ html: "<p>Hello</p>" }]);
  });
});

// content/site.md, the site's words, written in a site of its own.
function words(text) {
  const file = path.join(folder, "content", "site.md");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  const build = buildIn(folder);
  const read = readWords(file, {
    words: ["title", "footer"],
    lists: ["navigation", "footerNavigation"],
    required: ["title"],
    build,
  });
  return { read, missing: build.missingTranslations };
}

describe("readWords", () => {
  test("a word in each language, a variant missing a translation missing", () => {
    const { read, missing } = words(
      "---\ntitle: Studio Quattro\ntitle_de: Studio Quattro\nfooter: Made in Zurich\n---\n",
    );
    assert.deepEqual(read, {
      title: { en: "Studio Quattro", de: "Studio Quattro" },
      footer: "Made in Zurich",
    });
    assert.deepEqual(missing, [{ file: "content/site.md", lang: "de", field: "footer" }]);
  });

  test("a word it may leave out is left out", () => {
    assert.deepEqual(words("---\ntitle: A\ntitle_de: A\n---\n").read, {
      title: { en: "A", de: "A" },
    });
  });

  test("a list is the names written, in order, whatever the spaces, and is no translation", () => {
    const { read, missing } = words(
      "---\ntitle: A\ntitle_de: A\nnavigation: gallery,  about-us , contact\nfooterNavigation: legal\n---\n",
    );
    assert.deepEqual(read.navigation, ["gallery", "about-us", "contact"]);
    assert.deepEqual(read.footerNavigation, ["legal"]);
    assert.deepEqual(missing, []);
  });

  for (const [name, text, message] of [
    ["a list in another language", "---\ntitle: A\nnavigation_de: a\n---\n", /navigation_de/],
    ["a list with no name in it", "---\ntitle: A\nnavigation: ,\n---\n", /"navigation"/],
    [
      "a list with a name twice",
      "---\ntitle: A\nnavigation: a, b, a\n---\n",
      /"a" is written twice/,
    ],
    ["a word it does not take", "---\ntitle: A\ncolour: red\n---\n", /colour/],
    ["no word it must give", "---\nfooter: B\n---\n", /"title"/],
    ["a text under the header", "---\ntitle: A\n---\n\nWelcome.\n", /shown nowhere/],
    ["a translation of a word it does not give", "---\ntitle: A\nfooter_de: B\n---\n", /"footer"/],
  ])
    test(`refused: ${name}`, () => {
      refuses(() => words(text), { message });
    });
});
