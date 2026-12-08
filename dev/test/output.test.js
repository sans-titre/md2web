import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { writeFiles, writeRoutes } from "../../engine/lib/output.js";
import { sitePaths } from "../../engine/lib/paths.js";

const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-output-"));
after(() => fs.rmSync(work, { recursive: true, force: true }));

describe("writeFiles", () => {
  test("every file is written under the folder, its folders made", () => {
    const folder = path.join(work, "public");
    writeFiles(folder, [
      { file: "index.html", bytes: "<p>Home</p>" },
      { file: "de/projekte/nachtlinien.html", bytes: "<p>Nachtlinien</p>" },
      { file: "de/projekte/nachtlinien.html.br", bytes: Buffer.from([1, 2, 3]) },
    ]);
    assert.equal(fs.readFileSync(path.join(folder, "index.html"), "utf8"), "<p>Home</p>");
    assert.equal(
      fs.readFileSync(path.join(folder, "de/projekte/nachtlinien.html"), "utf8"),
      "<p>Nachtlinien</p>",
    );
    assert.deepEqual(
      [...fs.readFileSync(path.join(folder, "de/projekte/nachtlinien.html.br"))],
      [1, 2, 3],
    );
  });

  test("a file given twice is the last one given", () => {
    const folder = path.join(work, "twice");
    writeFiles(folder, [
      { file: "a.txt", bytes: "first" },
      { file: "a.txt", bytes: "second" },
    ]);
    assert.equal(fs.readFileSync(path.join(folder, "a.txt"), "utf8"), "second");
  });

  test("nothing to write leaves the folder as it is", () => {
    const folder = path.join(work, "none");
    writeFiles(folder, []);
    assert.equal(fs.existsSync(folder), false);
  });
});

describe("writeRoutes", () => {
  const routes = {
    hostname: "studio.example.org",
    prefixed: false,
    languages: ["en"],
    defaultLanguage: "en",
    oldAddresses: [],
    notFound: null,
  };

  test("the table is JSON where the site's paths say, its folder made, nothing left beside it", () => {
    const { ROUTES, CACHE, OUTPUT } = sitePaths(path.join(work, "site"));
    writeRoutes(ROUTES, routes);
    assert.deepEqual(JSON.parse(fs.readFileSync(ROUTES, "utf8")), routes);
    assert.deepEqual(fs.readdirSync(CACHE), ["routes.json"]);
    // Not in public/: a send would put it online.
    assert.equal(fs.existsSync(OUTPUT), false);
  });

  test("a table written again replaces the one before", () => {
    const { ROUTES } = sitePaths(path.join(work, "again"));
    writeRoutes(ROUTES, routes);
    writeRoutes(ROUTES, { ...routes, defaultLanguage: "de" });
    assert.equal(JSON.parse(fs.readFileSync(ROUTES, "utf8")).defaultLanguage, "de");
  });
});
