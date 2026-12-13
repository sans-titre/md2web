import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { columnFit, cssWords, declare, sheetTexts } from "../../engine/lib/css-words.js";

// A theme's folder of its own, with sheets that import each other.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-css-words-"));
const theme = path.join(work, "theme");
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(theme, file)), { recursive: true });
  fs.writeFileSync(path.join(theme, file), text);
};

before(() => {
  write("style.css", '@import "base.css";\n@import url(parts/menu.css);\n.right { }');
  write("base.css", "/* @import 'ignored.css'; */ .base { }");
  write("parts/menu.css", "@import '../base.css'; .menu { }");
  write("ignored.css", ".ignored { }");
  write("alone.css", ".alone { }");
  write("loop-a.css", '@import "loop-b.css"; .a { }');
  write("loop-b.css", '@import "loop-a.css"; .b { }');
  write(
    "away.css",
    '@import "https://example.org/x.css"; @import url("//example.org/y.css"); @import "../outside.css"; @import "missing.css"; @import "/rooted.css"; .own { }',
  );
  fs.writeFileSync(path.join(work, "outside.css"), ".outside { }");
});
after(() => fs.rmSync(work, { recursive: true, force: true }));

describe("sheetTexts", () => {
  const classes = (file) =>
    sheetTexts(path.join(theme, file), theme).map((text) => text.match(/\.(\w+) \{/)?.[1]);

  test("a sheet is its own text, then the files it imports from the theme, and theirs", () => {
    assert.deepEqual(classes("style.css"), ["right", "base", "menu"]);
  });

  test("an import in a comment is none", () => {
    assert.equal(classes("style.css").includes("ignored"), false);
  });

  test("a file imported twice, or two files importing each other, are read once", () => {
    assert.deepEqual(classes("loop-a.css"), ["a", "b"]);
  });

  test("an address with a scheme, off the theme's folder, rooted or missing leads nowhere", () => {
    assert.deepEqual(classes("away.css"), ["own"]);
  });

  test("a sheet that is not there is no text", () => {
    assert.deepEqual(sheetTexts(path.join(theme, "none.css"), theme), []);
  });
});

describe("cssWords", () => {
  test("a word is a class a selector of any sheet names, once, in alphabetical order", () => {
    assert.deepEqual(cssWords([".right { } .hours { }", ".hours:hover, .cover { }"]), [
      "cover",
      "hours",
      "right",
    ]);
  });

  test("the classes the engine writes itself are no word", () => {
    const own = ".site-name, .entries, .languages, .home, .page, .list, .entry, .not-found { }";
    const prefixed = ".page-contact, .in-gallery, .page-, .in-x { }";
    assert.deepEqual(cssWords([`${own} ${prefixed} .hours { }`]), ["hours"]);
  });

  test("a name that only starts like the engine's is a word", () => {
    assert.deepEqual(cssWords([".pages, .entries-wide, .inner, .home2 { }"]), [
      "entries-wide",
      "home2",
      "inner",
      "pages",
    ]);
  });

  test("a theme with no sheet names no word", () => {
    assert.deepEqual(cssWords([]), []);
  });
});

describe("declare", () => {
  const layouts = {
    image: { kind: "layout" },
    wide: { kind: "layout" },
    strip: { kind: "group" },
    carte: { kind: "pairs" },
  };
  const modifiers = {
    wide: { on: ["image"], layout: true },
    ratio: { on: ["image"], value: "ratio", layout: false },
  };
  const declared = declare({ layouts, modifiers }, ["hours", "right", "wide", "ratio", "carte"]);

  test("a word is a box of Markdown and a modifier of an image", () => {
    assert.deepEqual(declared.layouts.hours, { kind: "box" });
    assert.deepEqual(declared.modifiers.right, { on: ["image"], layout: false });
  });

  test("a brick or a modifier of the same name stays what it is", () => {
    assert.deepEqual(declared.layouts.carte, { kind: "pairs" });
    assert.deepEqual(declared.layouts.wide, { kind: "layout" });
    assert.deepEqual(declared.modifiers.wide, { on: ["image"], layout: true });
    assert.deepEqual(declared.modifiers.ratio, { on: ["image"], value: "ratio", layout: false });
  });

  test("what the theme declares comes first, and is left as it was given", () => {
    assert.deepEqual(Object.keys(declared.layouts), [
      "image",
      "wide",
      "strip",
      "carte",
      "hours",
      "right",
      "ratio",
    ]);
    assert.deepEqual(Object.keys(layouts), ["image", "wide", "strip", "carte"]);
    assert.deepEqual(Object.keys(modifiers), ["wide", "ratio"]);
  });

  test("a theme whose CSS names nothing is declared as it is", () => {
    assert.deepEqual(declare({ layouts, modifiers }, []), { layouts, modifiers });
  });
});

describe("columnFit", () => {
  const column = "(min-width: 40rem) 40rem, 100vw";

  test("the column the CSS names is the place an image takes at most", () => {
    assert.equal(columnFit([":root {\n  --width-text: 40rem;\n}"]), column);
    assert.equal(columnFit([":root { --width-text:608px }"]), "(min-width: 608px) 608px, 100vw");
  });

  test("the first sheet that names it wins, a comment names nothing", () => {
    const sheets = ["/* --width-text: 10rem; */ .a { }", ":root { --width-text: 40rem; }"];
    assert.equal(columnFit([...sheets, ":root { --width-text: 50rem; }"]), column);
  });

  test("with no column, or one it cannot say as it is, the screen's whole width", () => {
    assert.equal(columnFit([".a { max-width: 40rem; }"]), "100vw");
    assert.equal(columnFit([":root { --width-text: calc(100% - 2rem); }"]), "100vw");
    assert.equal(columnFit([":root { --width-text-wide: 60rem; }"]), "100vw");
    assert.equal(columnFit([]), "100vw");
  });
});
