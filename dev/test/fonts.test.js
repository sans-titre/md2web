import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { copyFonts, declaredFonts, rewrite } from "../../engine/lib/fonts.js";
import { refuses } from "./support.js";

let work;
before(() => {
  work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-fonts-"));
  fs.mkdirSync(path.join(work, "fonts"));
  fs.writeFileSync(path.join(work, "fonts", "text.woff2"), "the bytes of a font");
  fs.writeFileSync(path.join(work, "fonts", "old.woff"), "an older font");
  fs.writeFileSync(path.join(work, "fonts", "LICENSE.txt"), "a licence");
});
after(() => fs.rmSync(work, { recursive: true, force: true }));

describe("copyFonts", () => {
  test("a font is copied under a name that holds a hash of its bytes", () => {
    const urls = copyFonts(path.join(work, "fonts"), path.join(work, "public"));
    assert.match(urls.get("/fonts/text.woff2") ?? "", /^\/fonts\/text\.[0-9a-f]{8}\.woff2$/);
    assert.equal(
      fs.existsSync(path.join(work, "public", urls.get("/fonts/text.woff2") ?? "")),
      true,
    );
  });

  test("only what a browser loads is copied: woff2 and woff, not a licence", () => {
    const urls = copyFonts(path.join(work, "fonts"), path.join(work, "public"));
    assert.deepEqual([...urls.keys()].sort(), ["/fonts/old.woff", "/fonts/text.woff2"]);
  });

  test("the same bytes give the same name", () => {
    const first = copyFonts(path.join(work, "fonts"), path.join(work, "public"));
    const second = copyFonts(path.join(work, "fonts"), path.join(work, "public"));
    assert.deepEqual([...second], [...first]);
  });

  test("a theme with no font, no fonts/ or none in it, is told to ship its own", () => {
    for (const dir of ["no-fonts", "empty-fonts"]) {
      if (dir === "empty-fonts") fs.mkdirSync(path.join(work, dir), { recursive: true });
      refuses(() => copyFonts(path.join(work, dir), path.join(work, "public")), {
        message: /theme\/fonts\/: no font/,
      });
    }
  });
});

describe("rewrite", () => {
  test("the URLs written in a text become the URLs that ship", () => {
    const urls = new Map([["/fonts/text.woff2", "/fonts/text.1a2b3c4d.woff2"]]);
    assert.equal(
      rewrite("src: url(/fonts/text.woff2); preload /fonts/text.woff2", urls),
      "src: url(/fonts/text.1a2b3c4d.woff2); preload /fonts/text.1a2b3c4d.woff2",
    );
  });
});

describe("declaredFonts: the fonts a page preloads", () => {
  // A @font-face for a file, with the declarations given besides its src.
  const face = (file, ...more) =>
    `@font-face { font-family: 'Inter'; src: url('/fonts/${file}') format('woff2'); ${more.join(" ")} }`;

  test("a @font-face with no unicode-range is preloaded, in the order of the sheet, each once", () => {
    const css = [face("b.woff2"), face("a.woff2"), face("b.woff2")].join("\n");
    assert.deepEqual(declaredFonts(css), ["/fonts/b.woff2", "/fonts/a.woff2"]);
  });

  /** @type {[what: string, range: string, preloaded: boolean][]} */
  const RANGES = [
    ["a range that holds U+0041", "U+0000-00FF", true],
    ["Inter's latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+2000-206F,U+20AC", true],
    ["Inter's latin-ext, which starts after it", "U+0100-02BA,U+02BD-02C5,U+1E00-1E9F", false],
    ["a cyrillic one", "U+0301,U+0400-045F,U+0490-0491", false],
    ["a range that holds it among others", "U+0020-007E, U+2000-206F", true],
    ["a range whose end is U+0041", "U+0030-0041", true],
    ["a range whose start is U+0041", "U+0041-005A", true],
    ["a range just before it", "U+0000-0040", false],
    ["a range just after it", "U+0042-00FF", false],
    ["the code point alone", "U+41", true],
    ["another code point alone", "U+0131", false],
    ["a wildcard that holds it", "U+00??", true],
    ["a wildcard that does not", "U+01??", false],
    ["lower case", "u+0000-00ff", true],
    ["a range that is none", "everything", false],
  ];
  for (const [what, range, preloaded] of RANGES) {
    test(`${what} (${range}): ${preloaded ? "preloaded" : "not preloaded"}`, () => {
      const css = face("x.woff2", `unicode-range: ${range};`);
      assert.deepEqual(declaredFonts(css), preloaded ? ["/fonts/x.woff2"] : []);
    });
  }

  test("a unicode-range last in its rule, with no semicolon, is read as well", () => {
    assert.deepEqual(declaredFonts(face("x.woff2", "unicode-range: U+0000-00FF")), [
      "/fonts/x.woff2",
    ]);
    assert.deepEqual(declaredFonts(face("x.woff2", "unicode-range: U+0100-02BA")), []);
  });

  test("a font cut in subsets: the latin file of each variant, not every subset", () => {
    const latin = "U+0000-00FF,U+0131,U+2000-206F";
    const ext = "U+0100-02BA,U+1E00-1E9F";
    const css = [
      face("inter-400-normal-latin-ext.woff2", `unicode-range: ${ext};`),
      face("inter-400-normal-latin.woff2", `unicode-range: ${latin};`),
      face("inter-700-normal-latin-ext.woff2", `unicode-range: ${ext};`),
      face("inter-700-normal-latin.woff2", `unicode-range: ${latin};`),
    ].join("\n");
    assert.deepEqual(declaredFonts(css), [
      "/fonts/inter-400-normal-latin.woff2",
      "/fonts/inter-700-normal-latin.woff2",
    ]);
  });

  test("a rule outside any @font-face is not one", () => {
    assert.deepEqual(declaredFonts("body { unicode-range: U+0100-02BA; }"), []);
  });
});
