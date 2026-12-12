import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

// The client's guide (docs/client-guide.md), section 2, run as written: its
// texts and the answers it shows are read from the guide itself, so that the
// guide cannot drift from the engine. The site is a copy of Linden
// (examples/minimal), the one `md2web new` makes by default, in English.
const REPO = path.join(import.meta.dirname, "..", "..", "..");
const GUIDE = path.join(REPO, "docs", "client-guide.md");
const LINDEN = path.join(REPO, "examples", "minimal");
const CLI = path.join(REPO, "engine", "cli.js");
const ENGLISH = { LC_ALL: "en_US.UTF-8" };

// The fenced blocks of one section of the guide, in order: { lang, text }.
/** @param {string} heading */
function blocksOf(heading) {
  const guide = fs.readFileSync(GUIDE, "utf8");
  const start = guide.indexOf(`\n${heading}\n`);
  assert.notEqual(start, -1, `the guide has a section "${heading}"`);
  const next = guide.indexOf("\n## ", start + 1);
  const section = guide.slice(start, next === -1 ? undefined : next);
  return [...section.matchAll(/^```(\w*)\n([\s\S]*?)^```$/gm)].map(([, lang, text]) => ({
    lang,
    text,
  }));
}

const site = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-client-guide-"));
for (const kept of ["content", "theme", "site.json"])
  fs.cpSync(path.join(LINDEN, kept), path.join(site, kept), { recursive: true });
after(() => fs.rmSync(site, { recursive: true, force: true }));

const page = path.join(site, "content", "hello.md");
/** @param {string} text */
function build(text) {
  fs.writeFileSync(page, text);
  return run();
}
function run() {
  const built = spawnSync(process.execPath, [CLI, "build"], {
    cwd: site,
    encoding: "utf8",
    env: { ...process.env, ...ENGLISH },
  });
  return { status: built.status, said: built.stdout + built.stderr };
}

// The site is one folder for the whole file, so its .cache/ is warm after the
// first build: that one, the pictures encoded, is made here, once, and not by
// whichever test comes first.
before(() => {
  const first = run();
  assert.equal(first.status, 0, first.said);
});

describe("the client's first page, as the guide writes it", () => {
  const blocks = blocksOf("## 2. A page");
  const texts = blocks.filter(({ lang }) => lang === "markdown").map(({ text }) => text);
  const answers = blocks.filter(({ lang }) => lang === "").map(({ text }) => text.trim());

  test("the guide shows two texts and two answers", () => {
    assert.equal(texts.length, 2);
    assert.equal(answers.length, 2);
  });

  test("a plain text, with no header: the first answer", () => {
    const built = build(texts[0]);
    assert.equal(built.status, 1);
    assert.ok(built.said.includes(answers[0]), built.said);
  });

  test("a header, and the title written again in the text: the second answer", () => {
    const built = build(texts[1]);
    assert.equal(built.status, 1);
    assert.ok(built.said.includes(answers[1]), built.said);
  });

  test("the # line removed, as the guide says: the page is built", () => {
    const built = build(texts[1].replace(/^# .*\n\n/m, ""));
    assert.equal(built.status, 0, built.said);
    const html = fs.readFileSync(path.join(site, "public", "hello.html"), "utf8");
    assert.match(html, /<h1>Hello<\/h1>/);
    assert.match(html, /<p>My first page\.<\/p>/);
  });
});

describe("a language added, as the guide writes it", () => {
  const blocks = blocksOf("## 5. Add a language");
  const of = (wanted) => blocks.find(({ lang }) => lang === wanted)?.text.trim() ?? "";

  test("the page is in both languages, and what is left to translate is told", () => {
    const settings = path.join(site, "site.json");
    const before = fs.readFileSync(settings, "utf8");
    const { languages } = JSON.parse(`{${of("json")}}`);
    fs.writeFileSync(settings, JSON.stringify({ ...JSON.parse(before), languages }));
    try {
      const built = build(of("markdown"));
      assert.equal(built.status, 0, built.said);
      assert.ok(built.said.includes(of("")), built.said);
      const shown = (file) => fs.readFileSync(path.join(site, "public", file), "utf8");
      assert.match(shown("en/hello.html"), /<h1>Hello<\/h1>[\s\S]*<p>My first page\.<\/p>/);
      assert.match(shown("fr/bonjour.html"), /<h1>Bonjour<\/h1>[\s\S]*<p>Ma première page\.<\/p>/);
    } finally {
      fs.writeFileSync(settings, before);
    }
  });
});

describe("a block the designer did not declare, as the guide writes it", () => {
  test("refused, with the blocks there are", () => {
    const [answer] = blocksOf("## 4. What your designer allows").map(({ text }) => text.trim());
    const readme = fs.readFileSync(path.join(REPO, "README.md"), "utf8");
    const [, text] = /^```markdown\n([\s\S]*?)^```$/m.exec(readme) ?? [];
    assert.ok(text, "the README shows the client's text");
    const built = build(`---\ntitle: Hello\n---\n\n${text}`);
    assert.equal(built.status, 1);
    assert.ok(built.said.includes(answer), built.said);
  });
});
