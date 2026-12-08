import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, beforeEach, describe, test } from "node:test";
import { fontAdd } from "../../engine/lib/font-add.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { speak } from "../../engine/lib/refusal.js";
import { tellAs } from "../../engine/lib/tell.js";

// What a designer meets with `md2web font add` (docs/font-add.md): each test is
// a case of the spec, checked by what lands in theme/fonts/, the line told and
// the status. No network: Fontsource and its CDN are a fetch of the test's.

// Fontsource's answer for inter, cut from the real one: two subsets (latin,
// latin-ext), the weights 400 and 700, both styles. Each test changes its own
// copy.
const FIXTURE = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "fixtures", "fontsource-inter.json"), "utf8"),
);
const inter = () => structuredClone(FIXTURE);

// inter with a 300 and a 900 as well, upright and italic.
function wide() {
  const font = inter();
  font.variants["300"] = font.variants["400"];
  font.variants["900"] = font.variants["700"];
  return font;
}

// A font of Fontsource's that is inter, under another id and name.
/** @param {string} id @param {string} family */
const another = (id, family) => ({
  ...JSON.parse(JSON.stringify(inter()).replaceAll("/inter@", `/${id}@`)),
  id,
  family,
});

const API = "https://api.fontsource.org/v1/fonts/";
const GOOGLE = "https://fonts.googleapis.com/css2?family=";
const LICENCE_TEXT = "Copyright 2016 The Inter Project Authors\nSIL Open Font License 1.1\n";

// The files of inter as it is: weight, style and subset in the name.
const NAMES = [
  "inter-400-normal-latin.woff2",
  "inter-400-normal-latin-ext.woff2",
  "inter-400-italic-latin.woff2",
  "inter-400-italic-latin-ext.woff2",
  "inter-700-normal-latin.woff2",
  "inter-700-normal-latin-ext.woff2",
  "inter-700-italic-latin.woff2",
  "inter-700-italic-latin-ext.woff2",
];
const WHOLE = [...NAMES, "inter-LICENSE.txt", "inter.css"].sort();

// Fontsource and its CDN, as a fetch: `fonts`, what each id answers (any other
// is a 404), `by`, the answer to give for an address instead. `asked` is every
// address that was fetched.
/** @param {Record<string, any>} fonts @param {Record<string, () => Response | Promise<Response>>} [by] */
function fontsource(fonts = { inter: inter() }, by = {}) {
  /** @type {string[]} */
  const asked = [];
  /** @type {any} */
  const fetcher = async (/** @type {string} */ url) => {
    asked.push(url);
    if (url in by) return by[url]();
    if (url.startsWith(API)) {
      const font = fonts[url.slice(API.length)];
      return font
        ? Response.json(font)
        : Response.json({ status: 404, error: "Not Found. Font does not exist." }, { status: 404 });
    }
    if (url.endsWith("/LICENSE")) return new Response(LICENCE_TEXT);
    if (url.endsWith(".woff2")) return new Response(Buffer.from(`wOF2 ${url}`));
    return new Response("", { status: 404 });
  };
  return { fetcher, asked };
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-font-add-"));
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

let made = 0;
// A site of its own: its settings and a style sheet, no fonts yet.
/** @param {string} [languages] */
function site(languages = '{ "en": "en_GB" }') {
  const root = path.join(work, `site-${made++}`);
  fs.mkdirSync(path.join(root, "theme"), { recursive: true });
  fs.writeFileSync(path.join(root, "site.json"), `{ "languages": ${languages} }`);
  fs.writeFileSync(path.join(root, "theme", "style.css"), "body { margin: 0; }\n");
  return root;
}

/** @param {string} folder */
const filesIn = (folder) => (fs.existsSync(folder) ? fs.readdirSync(folder).sort() : []);
/** @param {string} root */
const fontsOf = (root) => filesIn(path.join(root, "theme", "fonts"));
/** @param {string} root @param {string} name */
const readFont = (root, name) => fs.readFileSync(path.join(root, "theme", "fonts", name), "utf8");

// Every file under `folder`, by its path from it.
/** @param {string} folder @param {string} [below] @returns {string[]} */
function everyFile(folder, below = "") {
  return fs
    .readdirSync(path.join(folder, below), { withFileTypes: true })
    .flatMap((one) => {
      const name = path.join(below, one.name);
      return one.isDirectory() ? everyFile(folder, name) : [name];
    })
    .sort();
}

// What a command wrote in a site: every file but the two `site` made.
/** @param {string} root */
const written = (root) =>
  everyFile(root).filter((name) => !["site.json", path.join("theme", "style.css")].includes(name));

// What the command tells, as the JSON lines of an interface, and its status.
/** @param {() => Promise<number>} action */
async function told(action) {
  /** @type {any[]} */
  const lines = [];
  const was = process.stdout.write;
  process.stdout.write = /** @type {any} */ (
    (/** @type {string} */ chunk) => {
      for (const line of String(chunk).split("\n").filter(Boolean)) lines.push(JSON.parse(line));
      return true;
    }
  );
  try {
    return { status: await action(), lines };
  } finally {
    process.stdout.write = was;
  }
}

// `md2web font add <font>` in `root`, with the network `fetcher` is, and what
// else it is given: weights, italic, ask, verbose.
/** @param {string} root @param {string} font @param {any} fetcher @param {object} [more] */
const add = (root, font, fetcher, more = {}) =>
  told(() => fontAdd({ font, paths: sitePaths(root), verbose: false, fetch: fetcher, ...more }));

beforeEach(() => {
  speak("en");
  tellAs({ json: true });
});
afterEach(() => {
  tellAs({ json: false });
});

describe("font add: a font by its name", () => {
  test("Inter is fetched once: its files, its licence and its rules land in theme/fonts, and the line says so", async () => {
    const root = site();
    const { status, lines } = await add(root, "Inter", fontsource().fetcher);

    assert.equal(status, 0);
    const end = lines.at(-1);
    assert.equal(end.id, "font-added");
    assert.equal(end.file, "theme/fonts/inter.css");
    assert.deepEqual(end.values, {
      family: "Inter",
      variants: "400, 700, 400 italic, 700 italic",
      folder: "theme/fonts",
      version: "5.3.0",
    });
    assert.deepEqual(fontsOf(root), WHOLE);
    // The files are the ones the answer gives, at its pinned version; the
    // licence is kept beside them.
    assert.equal(
      readFont(root, "inter-700-italic-latin-ext.woff2"),
      "wOF2 https://cdn.jsdelivr.net/fontsource/fonts/inter@5.3.0/latin-ext-700-italic.woff2",
    );
    assert.equal(readFont(root, "inter-LICENSE.txt"), LICENCE_TEXT);
    // Nothing else is changed, and no folder of work is left.
    assert.equal(
      fs.readFileSync(path.join(root, "theme", "style.css"), "utf8"),
      "body { margin: 0; }\n",
    );
    assert.deepEqual(filesIn(path.join(root, "theme")), ["fonts", "style.css"]);
    assert.deepEqual(filesIn(path.join(root, ".cache")), []);
  });

  test("the rules to paste: a @font-face per file, with its unicode-range, swap, and its src at /fonts/", async () => {
    const root = site();
    await add(root, "Inter", fontsource().fetcher);
    const css = readFont(root, "inter.css");

    const faces = css.match(/@font-face \{[^}]*\}/g) ?? [];
    assert.equal(faces.length, NAMES.length);
    for (const name of NAMES) {
      const face = faces.find((own) => own.includes(`url('/fonts/${name}')`));
      assert.ok(face, name);
      const [, weight, style, subset] = name.match(/^inter-(\d+)-(\w+)-([\w-]+)\.woff2$/) ?? [];
      assert.match(face, /font-family: 'Inter';/);
      assert.match(face, new RegExp(`font-weight: ${weight};`));
      assert.match(face, new RegExp(`font-style: ${style};`));
      assert.match(face, /font-display: swap;/);
      assert.ok(face.includes(`unicode-range: ${FIXTURE.unicodeRange[subset]};`), name);
    }
    // They open on where they come from and what to do with them.
    assert.match(css, /^\/\* Inter 5\.3\.0, from Fontsource \(OFL-1\.1\); its licence is inter-/);
    assert.match(css, /Paste these rules where your CSS declares its fonts/);
  });

  test("a name of several words, quoted, is looked up by its id: Source Serif 4", async () => {
    const { fetcher, asked } = fontsource({
      "source-serif-4": another("source-serif-4", "Source Serif 4"),
    });
    const root = site();
    const { status, lines } = await add(root, "Source Serif 4", fetcher);
    assert.equal(status, 0);
    assert.equal(asked[0], `${API}source-serif-4`);
    assert.equal(lines.at(-1).values.family, "Source Serif 4");
    assert.equal(lines.at(-1).file, "theme/fonts/source-serif-4.css");
    assert.ok(fontsOf(root).includes("source-serif-4-400-normal-latin.woff2"));
  });

  test("a font with no regular and no bold takes the weight nearest to them, once", async () => {
    const font = inter();
    font.variants["500"] = font.variants["400"];
    delete font.variants["400"];
    delete font.variants["700"];
    const root = site();
    const { status, lines } = await add(root, "Inter", fontsource({ inter: font }).fetcher);
    assert.equal(status, 0);
    assert.equal(lines.at(-1).values.variants, "500, 500 italic");
    assert.equal(fontsOf(root).filter((name) => name.endsWith(".woff2")).length, 4);
  });

  test("a font with no italic gives the upright ones alone", async () => {
    const font = inter();
    for (const weight of ["400", "700"]) delete font.variants[weight].italic;
    const root = site();
    const { status, lines } = await add(root, "Inter", fontsource({ inter: font }).fetcher);
    assert.equal(status, 0);
    assert.equal(lines.at(-1).values.variants, "400, 700");
    assert.equal(fontsOf(root).filter((name) => name.includes("italic")).length, 0);
  });

  test("a site in French is told in French", async () => {
    const root = site('{ "fr": "fr_FR", "en": "en_GB" }');
    const { lines } = await add(root, "Inter", fontsource().fetcher);
    assert.match(lines.at(-1).text, /Inter est ajoutée à theme\/fonts/);
  });
});

describe("font add: what it refuses", () => {
  test("a name that is not a font's is told as typed, asked at Fontsource only if it could be one", async () => {
    /** @type {[name: string, fetched: string[]][]} */
    const names = [
      ["Not A Font", [`${API}not-a-font`]],
      ["../site", []],
      ["inter?x=1", []],
      ["Ünter", []],
    ];
    for (const [name, fetched] of names) {
      const root = site();
      const { fetcher, asked } = fontsource();
      const { status, lines } = await add(root, name, fetcher);
      assert.equal(status, 1, name);
      assert.equal(lines.at(-1).id, "font-unknown", name);
      assert.equal(lines.at(-1).values.name, name);
      assert.deepEqual(asked, fetched, name);
      assert.deepEqual(written(root), [], name);
    }
  });

  test("a licence that does not let a font be shared is refused, named, and the files are never fetched", async () => {
    const font = inter();
    font.license = "GPL-3.0";
    const root = site();
    const { fetcher, asked } = fontsource({ inter: font });
    const { status, lines } = await add(root, "Inter", fetcher);
    assert.equal(status, 1);
    const end = lines.at(-1);
    assert.equal(end.id, "font-licence");
    assert.equal(end.values.license, "GPL-3.0");
    assert.match(end.text, /GPL-3\.0/);
    assert.match(end.text, /OFL-1\.1, Apache-2\.0, MIT/);
    assert.deepEqual(asked, [`${API}inter`]);
    assert.deepEqual(written(root), []);
  });

  test("a laptop offline is told, and nothing is written", async () => {
    const root = site();
    const offline = { [`${API}inter`]: () => Promise.reject(new TypeError("fetch failed")) };

    const { status, lines } = await add(
      root,
      "Inter",
      fontsource({ inter: inter() }, offline).fetcher,
    );

    assert.equal(status, 1);
    assert.equal(lines.at(-1).id, "font-unreachable");
    assert.deepEqual(written(root), []);
  });

  test("a network that fails halfway is told, and nothing is half written: what was in fonts/ stays as it was", async () => {
    const root = site();
    fs.mkdirSync(path.join(root, "theme", "fonts"), { recursive: true });
    fs.writeFileSync(path.join(root, "theme", "fonts", "inter-400-normal-latin.woff2"), "mine");
    fs.writeFileSync(path.join(root, "theme", "fonts", "Atkinson-Regular.woff2"), "theirs");
    const failing = {
      "https://cdn.jsdelivr.net/fontsource/fonts/inter@5.3.0/latin-ext-700-italic.woff2": () =>
        Promise.reject(new TypeError("fetch failed")),
    };

    const { status, lines } = await add(
      root,
      "Inter",
      fontsource({ inter: inter() }, failing).fetcher,
    );

    assert.equal(status, 1);
    const end = lines.at(-1);
    assert.equal(end.id, "font-unreachable");
    assert.equal(end.values.host, "cdn.jsdelivr.net");
    assert.match(end.text, /cdn\.jsdelivr\.net/);
    assert.deepEqual(fontsOf(root), ["Atkinson-Regular.woff2", "inter-400-normal-latin.woff2"]);
    assert.equal(readFont(root, "inter-400-normal-latin.woff2"), "mine");
    assert.deepEqual(filesIn(path.join(root, ".cache")), []);
  });

  test("a folder that cannot be written is told, nothing is left behind, and --verbose says why", async () => {
    const root = site();
    // theme/fonts is a file: the folder cannot be made.
    fs.writeFileSync(path.join(root, "theme", "fonts"), "not a folder");

    const { status, lines } = await add(root, "Inter", fontsource().fetcher);
    assert.equal(status, 1);
    assert.equal(lines.at(-1).id, "font-failed");
    assert.equal(lines.at(-1).values.folder, "theme/fonts");
    assert.deepEqual(filesIn(path.join(root, ".cache")), []);

    // Run again with --verbose: the cause is shown on stderr, not in the line.
    /** @type {unknown[]} */
    const shown = [];
    const was = console.error;
    console.error = (/** @type {unknown} */ error) => shown.push(error);
    try {
      const again = await add(root, "Inter", fontsource().fetcher, { verbose: true });
      assert.equal(again.lines.at(-1).id, "font-failed");
    } finally {
      console.error = was;
    }
    assert.equal(shown.length, 1);
    assert.match(String(shown[0]), /EEXIST|ENOTDIR/);
  });
});

// What Fontsource answers goes into file names, an address, a comment and CSS:
// it must never write outside theme/fonts/, nor break the stylesheet the
// designer pastes into their theme.
describe("font add: what Fontsource answers cannot do harm", () => {
  test("a subset named as a path is left out: nothing is written outside theme/fonts/", async () => {
    const font = inter();
    font.subsets.push("../evil");
    for (const weight of ["400", "700"])
      for (const style of ["italic", "normal"])
        font.variants[weight][style]["../evil"] = {
          url: { woff2: "https://cdn.jsdelivr.net/fontsource/fonts/inter@5.3.0/evil.woff2" },
        };
    const root = site();
    const { status } = await add(root, "Inter", fontsource({ inter: font }).fetcher);

    assert.equal(status, 0);
    assert.deepEqual(
      written(root),
      WHOLE.map((name) => path.join("theme", "fonts", name)),
    );
  });

  test("a unicode-range or a version that would break the CSS is no answer: nothing is written", async () => {
    const hostile = [
      { unicodeRange: { latin: "U+0000-00FF; } body {" } },
      { npmVersion: "5.3.0 */ body {" },
    ];
    for (const patch of hostile) {
      const root = site();
      const { fetcher, asked } = fontsource({ inter: Object.assign(inter(), patch) });
      const { status, lines } = await add(root, "Inter", fetcher);
      const what = JSON.stringify(patch);
      assert.equal(status, 1, what);
      assert.equal(lines.at(-1).id, "font-unreachable", what);
      assert.deepEqual(asked, [`${API}inter`], what);
      assert.deepEqual(written(root), [], what);
    }
  });
});

describe("font add: a family name that would break the CSS", () => {
  test("is written in letters and digits alone: one block per file, nothing more", async () => {
    const root = site();
    const family = "Inter'; } body { color: red; } x { a: '";
    const { fetcher } = fontsource({ inter: Object.assign(inter(), { family }) });

    assert.equal((await add(root, "Inter", fetcher)).status, 0);
    const rules = fs.readFileSync(path.join(root, "theme", "fonts", "inter.css"), "utf8");
    const faces = (rules.match(/@font-face/g) ?? []).length;
    assert.ok(faces > 0);
    assert.equal((rules.match(/\{/g) ?? []).length, faces);
    assert.equal((rules.match(/\}/g) ?? []).length, faces);
  });
});

describe("font add: files of that font already there", () => {
  test("they are replaced, the line says so, and the designer's own files are left alone", async () => {
    const root = site();
    assert.equal((await add(root, "Inter", fontsource().fetcher)).lines.at(-1).id, "font-added");
    const own = ["Atkinson-Regular.woff2", "OFL.txt", "inter-notes.txt"];
    for (const name of own) fs.writeFileSync(path.join(root, "theme", "fonts", name), name);
    fs.writeFileSync(path.join(root, "theme", "fonts", "inter-400-normal-latin.woff2"), "changed");

    // The same version.
    const { status, lines } = await add(root, "Inter", fontsource().fetcher);
    assert.equal(status, 0);
    assert.equal(lines.at(-1).id, "font-replaced");
    assert.equal(lines.at(-1).values.version, "5.3.0");
    assert.match(readFont(root, "inter-400-normal-latin.woff2"), /^wOF2 /);
    for (const name of own) assert.equal(readFont(root, name), name);

    // Rules that say no version (written by hand): replaced all the same.
    fs.writeFileSync(path.join(root, "theme", "fonts", "inter.css"), "/* mine */\n");
    const byHand = await add(root, "Inter", fontsource().fetcher);
    assert.equal(byHand.lines.at(-1).id, "font-replaced");
  });

  test("a newer version of it is told with both versions, and the files are the new ones", async () => {
    const root = site();
    await add(root, "Inter", fontsource().fetcher);
    const newer = JSON.parse(JSON.stringify(inter()).replaceAll("5.3.0", "5.4.0"));

    const { status, lines } = await add(root, "Inter", fontsource({ inter: newer }).fetcher);

    assert.equal(status, 0);
    const end = lines.at(-1);
    assert.equal(end.id, "font-updated");
    assert.equal(end.values.was, "5.3.0");
    assert.equal(end.values.version, "5.4.0");
    assert.match(end.text, /5\.3\.0.*5\.4\.0/);
    assert.match(readFont(root, "inter.css"), /^\/\* Inter 5\.4\.0, from Fontsource/);
    assert.match(readFont(root, "inter-700-italic-latin.woff2"), /inter@5\.4\.0\//);
  });
});

describe("font add: from an address", () => {
  // What `add` told, for a run that must have gone through: its variants.
  /** @param {{ status: number, lines: any[] }} run */
  function variantsOf({ status, lines }) {
    assert.equal(status, 0, JSON.stringify(lines));
    return lines.at(-1).values.variants;
  }

  test("the address fonts.google.com gives: the variants it names are taken, and the address is kept nowhere", async () => {
    const root = site();
    const run = await add(
      root,
      `${GOOGLE}Inter:ital,wght@0,400;0,700;1,400&display=swap`,
      fontsource().fetcher,
    );

    assert.equal(variantsOf(run), "400, 700, 400 italic");
    assert.ok(!fontsOf(root).includes("inter-700-italic-latin.woff2"));
    for (const name of written(root))
      assert.doesNotMatch(
        fs.readFileSync(path.join(root, name), "utf8"),
        /googleapis|display=swap/,
      );
  });

  test("the address of a variable font, a range of weights and an optical size: the weights the font has, the size left out", async () => {
    const root = site();
    const run = await add(
      root,
      `${GOOGLE}Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap`,
      fontsource().fetcher,
    );
    assert.equal(variantsOf(run), "400, 700, 400 italic, 700 italic");
  });

  test("ital alone takes the regular and the bold, in italic", async () => {
    const root = site();
    const run = await add(root, `${GOOGLE}Inter:ital@1`, fontsource().fetcher);
    assert.equal(variantsOf(run), "400 italic, 700 italic");
  });

  test("several families are several fonts, each added or refused by itself: the status says if one was refused", async () => {
    const root = site();
    const { fetcher } = fontsource({
      inter: inter(),
      "source-serif-4": another("source-serif-4", "Source Serif 4"),
    });
    const query = "Inter:wght@700&family=Nope&family=Source+Serif+4:ital,wght@0,400;1,400";
    const { status, lines } = await add(root, GOOGLE + query, fetcher);

    assert.equal(status, 1);
    assert.deepEqual(
      lines
        .filter(({ type }) => type !== "progress")
        .map(({ id, values }) => [id, values.variants ?? values.name]),
      [
        ["font-added", "700"],
        ["font-unknown", "Nope"],
        ["font-added", "400, 400 italic"],
      ],
    );
    assert.deepEqual(
      fontsOf(root).filter((name) => name.endsWith(".css")),
      ["inter.css", "source-serif-4.css"],
    );
  });

  test("the address of a font's page on another site is refused, naming it, before anything is fetched", async () => {
    const root = site();
    const { fetcher, asked } = fontsource();
    const { status, lines } = await add(root, "https://fonts.google.com/specimen/Inter", fetcher);
    assert.equal(status, 1);
    assert.equal(lines.at(-1).id, "font-address-host");
    assert.equal(lines.at(-1).values.host, "fonts.google.com");
    assert.deepEqual(asked, []);
    assert.deepEqual(written(root), []);
  });

  test("an address of Google Fonts that names no font it can read is refused, before anything is fetched", async () => {
    const root = site();
    const { fetcher, asked } = fontsource();
    const { status, lines } = await add(
      root,
      "https://fonts.googleapis.com/css?family=Inter:400,700",
      fetcher,
    );
    assert.equal(status, 1);
    assert.equal(lines.at(-1).id, "font-address-unreadable");
    assert.deepEqual(asked, []);
    assert.deepEqual(written(root), []);
  });

  test("variants the font has none of are told, with those it has, and nothing is written", async () => {
    const font = inter();
    for (const weight of ["400", "700"]) delete font.variants[weight].italic;
    const root = site();
    const { status, lines } = await add(
      root,
      `${GOOGLE}Inter:ital@1`,
      fontsource({ inter: font }).fetcher,
    );
    assert.equal(status, 1);
    assert.equal(lines.at(-1).id, "font-no-variant");
    assert.deepEqual(lines.at(-1).values, { family: "Inter", has: "400, 700" });
    assert.deepEqual(written(root), []);
  });
});

describe("font add: the variants chosen", () => {
  // Whoever answers at the terminal: the answers in turn, the questions kept.
  /** @param {string[]} answers */
  function typing(answers) {
    /** @type {string[]} */
    const questions = [];
    const ask = async (/** @type {string} */ question) => {
      questions.push(question);
      const answer = answers.shift();
      if (answer === undefined) throw new Error("asked once too often");
      return answer;
    };
    return { ask, questions };
  }

  test("a name alone at a terminal lists the variants, upright then italic, and keeps the numbers typed", async () => {
    const { ask, questions } = typing(["2,3 6"]);
    const root = site();
    const { status, lines } = await add(root, "Inter", fontsource({ inter: wide() }).fetcher, {
      ask,
    });

    assert.equal(status, 0);
    assert.equal(questions.length, 1);
    const listed = (questions[0].match(/^ *\d+\. .+$/gm) ?? []).map((line) => line.trim());
    assert.deepEqual(listed, [
      "1. 300",
      "2. 400",
      "3. 700",
      "4. 900",
      "5. 300 italic",
      "6. 400 italic",
      "7. 700 italic",
      "8. 900 italic",
    ]);
    // It says what Enter alone keeps.
    assert.ok(questions[0].includes("400, 700, 400 italic, 700 italic"));
    assert.equal(lines.at(-1).values.variants, "400, 700, 400 italic");
    assert.equal(fontsOf(root).filter((name) => name.endsWith(".woff2")).length, 6);
  });

  test("nothing typed keeps the regular and the bold", async () => {
    const { ask, questions } = typing([""]);
    const { status, lines } = await add(site(), "Inter", fontsource({ inter: wide() }).fetcher, {
      ask,
    });
    assert.equal(status, 0);
    assert.equal(questions.length, 1);
    assert.equal(lines.at(-1).values.variants, "400, 700, 400 italic, 700 italic");
  });

  test("an answer that is not numbers of the list is told and asked again, and nothing is written meanwhile", async () => {
    const root = site();
    const { ask, questions } = typing(["9", "two", "2"]);
    /** @type {string[]} */
    const writtenWhileAsking = [];
    const watching = (/** @type {string} */ question) => {
      writtenWhileAsking.push(...written(root));
      return ask(question);
    };

    const { status, lines } = await add(root, "Inter", fontsource().fetcher, { ask: watching });

    assert.equal(status, 0);
    assert.equal(questions.length, 3);
    assert.ok(questions[1].includes('"9"'));
    assert.ok(questions[2].includes('"two"'));
    assert.equal(lines.at(-1).values.variants, "700");
    assert.deepEqual(writtenWhileAsking, []);
  });

  test("--weights 300,700 gives those weights instead, upright and italic", async () => {
    const { status, lines } = await add(site(), "Inter", fontsource({ inter: wide() }).fetcher, {
      weights: [300, 700],
    });
    assert.equal(status, 0);
    assert.equal(lines.at(-1).values.variants, "300, 700, 300 italic, 700 italic");
  });

  test("--no-italic keeps the upright ones alone", async () => {
    const { status, lines } = await add(site(), "Inter", fontsource().fetcher, { italic: false });
    assert.equal(status, 0);
    assert.equal(lines.at(-1).values.variants, "400, 700");
  });

  test("the options win over an address, and an address over the list: nothing is asked", async () => {
    const address = `${GOOGLE}Inter:wght@700`;
    /** @type {[font: string, more: object, variants: string][]} */
    const cases = [
      [address, {}, "700"],
      [address, { weights: [400], italic: false }, "400"],
      ["Inter", { weights: [700] }, "700, 700 italic"],
    ];
    for (const [font, more, variants] of cases) {
      const { ask, questions } = typing([]);
      const { status, lines } = await add(site(), font, fontsource().fetcher, { ask, ...more });
      assert.equal(status, 0, font);
      assert.equal(lines.at(-1).values.variants, variants, font);
      assert.deepEqual(questions, [], font);
    }
  });
});
