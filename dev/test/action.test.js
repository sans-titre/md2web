import assert from "node:assert/strict";
import { after, afterEach, describe, mock, test } from "node:test";
import { build } from "../../engine/lib/action.js";
import { useLanguages } from "../../engine/lib/i18n.js";
import { tellAs } from "../../engine/lib/tell.js";
import { actionSite, capture, removeFolders } from "./support.js";

// The site's own build.js is a stand-in that notes how it was started
// (actionSite, support.js): what is under test is what the action hands it.
after(removeFolders);
afterEach(() => {
  mock.restoreAll();
  tellAs({ json: false });
});

describe("build", () => {
  test("the site is built when its build.js ends well, and it is told the build starts", () => {
    useLanguages(["en"]);
    const seen = capture();
    const site = actionSite();
    assert.equal(build(false, site.paths), true);
    assert.deepEqual(seen.stdout(), ["Building the site…"]);
    assert.deepEqual(site.started(), [[]]);
  });

  test("a build.js that stops is a site not built", () => {
    capture();
    const site = actionSite();
    site.refuse();
    assert.equal(build(false, site.paths), false);
  });

  test("a send is built to be sent, as the build is told by its first argument", () => {
    capture();
    const site = actionSite();
    build(false, site.paths, true);
    assert.deepEqual(site.started(), [["--send"]]);
  });

  test("verbose is handed over, so that a designer's error comes with its stack", () => {
    capture();
    const site = actionSite();
    build(true, site.paths);
    assert.deepEqual(site.started(), [["--verbose"]]);
  });

  test("said as data, the build is told to say its own as data too", () => {
    const seen = capture();
    tellAs({ json: true });
    const site = actionSite();
    build(true, site.paths, true);
    assert.deepEqual(site.started(), [["--send", "--json", "--verbose"]]);
    assert.deepEqual(
      seen.json().map(({ type, id }) => ({ type, id })),
      [{ type: "progress", id: "build-start" }],
    );
  });
});
