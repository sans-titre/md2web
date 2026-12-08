import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { readJson, readText } from "../../engine/lib/files.js";
import { refuses } from "./support.js";

let folder;
before(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-files-"));
  fs.writeFileSync(path.join(folder, "about.md"), "Studio Quattro, à Zurich.\n");
  fs.writeFileSync(path.join(folder, "site.json"), '{ "title": "Studio Quattro" }');
  fs.writeFileSync(path.join(folder, "broken.json"), '{ "title": ');
});
after(() => fs.rmSync(folder, { recursive: true, force: true }));

describe("readText", () => {
  test("a file is read as UTF-8 text", () => {
    assert.equal(readText(path.join(folder, "about.md")), "Studio Quattro, à Zurich.\n");
  });
});

describe("readJson", () => {
  test("a JSON file is read as data", () => {
    assert.deepEqual(readJson(path.join(folder, "site.json")), { title: "Studio Quattro" });
  });

  test("a JSON file that is not valid fails, naming the file", () => {
    refuses(() => readJson(path.join(folder, "broken.json")), {
      message: /broken\.json/,
    });
  });
});
