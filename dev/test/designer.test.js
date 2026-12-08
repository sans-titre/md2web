import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import { DESIGNER, DesignerError, fail } from "../../engine/lib/designer.js";
import { catalog } from "../../engine/lib/refusal.js";

const LIB = path.join(import.meta.dirname, "..", "..", "engine", "lib");
const holes = (text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(([, key]) => key).sort();
const english = catalog("en", DESIGNER);
const translations = fs
  .readdirSync(DESIGNER)
  .filter((file) => file.endsWith(".json"))
  .map((file) => path.basename(file, ".json"))
  .filter((lang) => lang !== "en");

// The ids the engine fails with, as written in its code.
const used = new Set(
  fs
    .readdirSync(LIB)
    .flatMap((file) => [
      ...fs.readFileSync(path.join(LIB, file), "utf8").matchAll(/fail\("([\w-]+)"/g),
    ])
    .map(([, id]) => id),
);

describe("the designer's messages", () => {
  test("every error of the engine for the designer has its English sentence", () => {
    assert.deepEqual(
      [...used].filter((id) => !(id in english)),
      [],
    );
  });

  test("every English sentence is an error of the engine", () => {
    assert.deepEqual(
      Object.keys(english).filter((id) => !used.has(id)),
      [],
    );
  });

  test("every sentence names the file to fix, first", () => {
    assert.deepEqual(
      Object.entries(english)
        .filter(([, text]) => !/^(\S+: |Invalid JSON in )/.test(text))
        .map(([id]) => id),
      [],
    );
  });

  for (const lang of translations) {
    test(`designer/${lang}.json says what en.json says, with the same holes`, () => {
      const own = catalog(lang, DESIGNER);
      assert.deepEqual(Object.keys(own).sort(), Object.keys(english).sort());
      for (const [id, text] of Object.entries(own))
        assert.deepEqual(holes(text), holes(english[id]), id);
    });
  }
});

describe("fail", () => {
  test("throws the designer's error, its sentence filled", () => {
    assert.throws(
      () => fail("theme-pages-nav", { name: "about.md" }),
      (error) => {
        assert.ok(error instanceof DesignerError);
        assert.equal(error.name, "Error");
        assert.match(
          error.message,
          /^theme\/theme\.json: "pages": "about\.md": "nav" is not the theme's/,
        );
        return true;
      },
    );
  });

  test("an id with no sentence is the engine's mistake", () => {
    assert.throws(() => fail("no-such-id"), /no message "no-such-id" in .*designer\/en\.json/);
  });
});
