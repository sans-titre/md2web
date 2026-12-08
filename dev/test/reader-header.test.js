import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { header, noting, speak } from "../../reader/index.js";
import { refuses } from "./refuses.js";

speak("en");

const KEYS = new Set(["title", "title_de", "year"]);
const read = (text, keys = KEYS) => {
  const noted = [];
  const result = header(text, "notes/a.md", keys, noted);
  return { ...result, noted };
};

describe("header", () => {
  test("the lines between the --- lines are the meta, the rest is the body", () => {
    const { meta, body, written, noted } = read(
      "---\ntitle: Night Lines\nyear: 2024\n---\n\nText.\n",
    );
    assert.deepEqual(meta, { title: "Night Lines", year: "2024" });
    assert.equal(body, "\nText.\n");
    assert.deepEqual([...written], ["title", "year"]);
    assert.deepEqual(noted, []);
  });

  test("a value is text as written: a number stays one, quotes and colons stay", () => {
    const { meta } = read('---\ntitle: "2046: a film"\nyear: 2046\n---\n');
    assert.deepEqual(meta, { title: '"2046: a film"', year: "2046" });
  });

  test("a text with no header is all body", () => {
    const { meta, body, written } = read("Just a text.\n");
    assert.deepEqual(meta, {});
    assert.equal(body, "Just a text.\n");
    assert.equal(written.size, 0);
  });

  test("a line break of Windows ends a header too", () => {
    const { meta, body } = read("---\r\ntitle: A\r\n---\r\nText.");
    assert.deepEqual(meta, { title: "A" });
    assert.equal(body, "Text.");
  });

  test("a header that never closes is refused, naming the file", () => {
    refuses(() => read("---\ntitle: A\n\nText."), {
      message: /^notes\/a\.md: the header opens with a "---" line and never closes/,
    });
  });

  test("blank lines inside it are no field", () => {
    const { meta, noted } = read("---\ntitle: A\n\nyear: 2024\n---\n");
    assert.deepEqual(meta, { title: "A", year: "2024" });
    assert.deepEqual(noted, []);
  });
});

describe("header, every line checked on its own", () => {
  const messages = (text, keys) => read(text, keys).noted.map((refusal) => refusal.message);

  test("a key the engine does not know is refused, listing those it knows, at its line", () => {
    const [refused] = read("---\ntitle: A\nyeer: 2024\n---\n").noted;
    assert.match(refused.message, /"yeer: 2024"[^\n]*Fields it can have: title, title_de, year\./);
    assert.equal(refused.told[0].file, "notes/a.md");
  });

  test("a line with no colon is no field", () => {
    assert.equal(messages("---\ntitle: A\njust words\n---\n").length, 1);
  });

  test("a key written twice, or with no value, is refused; the others are still read", () => {
    const { meta, noted, written } = read(
      "---\ntitle: A\nyear: 2024\nyear: 2025\ntitle_de:\n---\n",
    );
    assert.deepEqual(meta, { title: "A", year: "2024" });
    assert.equal(noted.length, 2);
    assert.match(noted[0].message, /"year" is written twice/);
    assert.match(noted[1].message, /"title_de" is empty/);
    // Told once as refused: the caller does not call it missing as well.
    assert.ok(written.has("title_de"));
  });

  test("every refusal is told, and the caller throws them together", () => {
    const noted = [];
    header("---\nyeer: 1\nyear: 1\nyear: 2\n---\n", "a.md", KEYS, noted);
    assert.equal(noted.length, 2);
    assert.equal(
      noting(noted.slice(), () => 1),
      1,
    );
  });
});
