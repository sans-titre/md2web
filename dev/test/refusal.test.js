import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import { catalog, MESSAGES, refuse, telling } from "../../engine/lib/refusal.js";
import { refuses } from "./support.js";

const LIB = path.join(import.meta.dirname, "..", "..", "engine", "lib");
const holes = (text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(([, key]) => key).sort();
const english = catalog("en", MESSAGES);
const readers = catalog("en");
const translations = fs
  .readdirSync(MESSAGES)
  .filter((file) => file.endsWith(".json"))
  .map((file) => path.basename(file, ".json"))
  .filter((lang) => lang !== "en");

// The ids the engine refuses with or tells (./tell.js), as written in its
// code; "told" is done(), named so where "done" is already a send's outcome.
const code = fs.readdirSync(LIB).map((file) => fs.readFileSync(path.join(LIB, file), "utf8"));
const used = new Set(
  code
    .flatMap((text) => [
      ...text.matchAll(/(?:refuse|refusal|say|progress|warn|done|told|notDone)\("([\w-]+)"/g),
    ])
    .map(([, id]) => id),
);
// The ids the engine names at all, an argument as well as a call: a sentence
// the engine hands to the reader's functions by name is still its own.
const named = new Set(
  code.flatMap((text) => [...text.matchAll(/"([a-z]+(?:-[a-z]+)+)"/g)]).map(([, id]) => id),
);

describe("the messages", () => {
  test("every refusal of the engine has its English sentence, its own or the reader's", () => {
    assert.deepEqual(
      [...used].filter((id) => !(id in english) && !(id in readers)),
      [],
    );
  });

  test("every English sentence of the engine is a refusal of the engine", () => {
    assert.deepEqual(
      Object.keys(english).filter((id) => !named.has(id)),
      [],
    );
  });

  test("a sentence is in one catalog only: the reader's or the engine's", () => {
    assert.deepEqual(
      Object.keys(english).filter((id) => id in readers),
      [],
    );
  });

  for (const lang of translations) {
    test(`${lang}.json says what en.json says, with the same holes`, () => {
      const own = catalog(lang, MESSAGES);
      assert.deepEqual(Object.keys(own).sort(), Object.keys(english).sort());
      for (const [id, text] of Object.entries(own))
        assert.deepEqual(holes(text), holes(english[id]), id);
    });
  }
});

describe("refuse", () => {
  const year = () => refuse("year-format", { file: "notes/a.md", value: "mars" });
  const twice = () => refuse("field-twice", { file: "notes/a.md", field: "year" });

  /** @type {[name: string, languages: string[], message: RegExp][]} */
  const CASES = [
    ["before site.json is read, English", [], /^notes\/a\.md: the year "mars" /],
    ["in the site's first language", ["fr", "en"], /^notes\/a\.md\s:\sl'année\s«\smars\s»/],
    ["English for a language with no messages", ["xx", "en"], /^notes\/a\.md: the year /],
  ];
  for (const [name, languages, message] of CASES) {
    test(name, () => {
      useLanguages(languages);
      refuses(year, { message });
    });
  }

  test("the reader's sentences are said in the site's language too", () => {
    useLanguages(["fr", "en"]);
    refuses(twice, { message: /^notes\/a\.md\s:\sle\schamp\s«\syear\s»/ });
  });

  test("an id with no sentence is the engine's mistake", () => {
    useLanguages(["en"]);
    assert.throws(
      () => refuse("no-such-id"),
      /no message "no-such-id" in reader\/messages\/en\.json, engine\/messages\/en\.json/,
    );
  });

  test("a list's sentence is the engine's, its items told one by one", () => {
    useLanguages(["en"]);
    const { text, told } = telling("drafts-preview", {
      items: [
        { shown: "  content/a.md", file: "content/a.md" },
        { shown: "  content/b.md", file: "content/b.md" },
      ],
    });
    assert.match(text, /:\n {2}content\/a\.md\n {2}content\/b\.md$/);
    assert.deepEqual(
      told.map(({ file }) => file),
      ["content/a.md", "content/b.md"],
    );
  });
});
