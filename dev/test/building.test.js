import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, afterEach, describe, mock, test } from "node:test";
import { building } from "../../engine/lib/building.js";
import { tellAs } from "../../engine/lib/tell.js";
import { actionSite, capture, removeFolders } from "./support.js";

after(removeFolders);
afterEach(() => {
  mock.restoreAll();
  tellAs({ json: false });
});

describe("building", () => {
  test("the site built: its start, then one line to end it, status 0", () => {
    const seen = capture();
    const site = actionSite();
    assert.equal(building({ paths: site.paths, verbose: false }), 0);
    assert.deepEqual(seen.stdout(), ["Building the site…", "Site built in public/."]);
    assert.deepEqual(site.started(), [[]]);
  });

  test("a build that stops ends nothing: status 1, and no line says it is done", () => {
    const seen = capture();
    const site = actionSite();
    site.refuse();
    assert.equal(building({ paths: site.paths, verbose: false }), 1);
    assert.deepEqual(seen.stdout(), ["Building the site…"]);
  });

  test("said in the site's first language", () => {
    const seen = capture();
    const site = actionSite({ languages: { fr: "fr_FR", en: "en_GB" } });
    assert.equal(building({ paths: site.paths, verbose: false }), 0);
    const catalog = JSON.parse(
      fs.readFileSync(path.join(import.meta.dirname, "../../engine/messages/fr.json"), "utf8"),
    );
    assert.deepEqual(seen.stdout(), [catalog["build-start"], catalog["build-done"]]);
  });
});
