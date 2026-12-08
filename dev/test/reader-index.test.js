import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import * as reader from "../../reader/index.js";

const READER = path.join(import.meta.dirname, "..", "..", "reader");
const files = fs.readdirSync(READER).filter((file) => file.endsWith(".js"));
const importsOf = (file) =>
  [
    ...fs
      .readFileSync(path.join(READER, file), "utf8")
      .matchAll(/(?:from|import)\s*\(?\s*"([^"]+)"/g),
  ].map(([, from]) => from);

describe("the reader's boundary", () => {
  test("it imports nothing but its own files, its catalogs included, and Node's fs and path", () => {
    for (const file of files)
      for (const from of importsOf(file))
        assert.match(from, /^(\.\/|node:(fs|path)$)/, `${file} imports ${from}`);
  });

  test("it touches the file system only for an engine's catalogs and a refusal's line", () => {
    assert.deepEqual(
      files.filter((file) => importsOf(file).includes("node:fs")),
      ["refusal.js"],
    );
  });

  // So that a bundler carries them: an engine compiled into one file has no
  // folder of catalogs beside it.
  test("each of its own catalogs is imported as a JSON module", () => {
    const source = fs.readFileSync(path.join(READER, "refusal.js"), "utf8");
    const catalogs = fs.readdirSync(path.join(READER, "messages"));
    assert.ok(catalogs.length > 0);
    for (const catalog of catalogs)
      assert.match(
        source,
        new RegExp(String.raw`import \w+ from "\./messages/${catalog}" with \{ type: "json" \}`),
        catalog,
      );
  });

  test("its door gives the reading, the header, the modifiers and the refusals", () => {
    for (const name of [
      "read",
      "inline",
      "plain",
      "modifiers",
      "modifierWords",
      "header",
      "refuse",
      "together",
      "noting",
      "telling",
      "Refusal",
      "speak",
      "namesFrom",
      "useMessages",
      "codeLines",
    ])
      assert.ok(name in reader, name);
  });
});
