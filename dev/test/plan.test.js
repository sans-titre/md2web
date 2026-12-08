import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { inventory, plan, readManifest, unsettled, writeManifest } from "../../engine/lib/plan.js";

const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-plan-"));
after(() => fs.rmSync(work, { recursive: true, force: true }));

describe("inventory", () => {
  test("every file of the folder, by its path from it, with the sha256 of its bytes", () => {
    fs.mkdirSync(path.join(work, "en", "projects"), { recursive: true });
    fs.writeFileSync(path.join(work, "en", "projects", "bread.html"), "bread");
    fs.writeFileSync(path.join(work, "en.html"), "home");
    fs.writeFileSync(path.join(work, ".htaccess"), "");
    assert.deepEqual(inventory(work), {
      ".htaccess": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "en.html": "4ea140588150773ce3aace786aeef7f4049ce100fa649c94fbbddb960f1da942",
      "en/projects/bread.html": "985604c2b60243122c24d4e18363e6434c535923be05f760204a1aef023aae9b",
    });
  });
});

describe("plan", () => {
  const nothing = { folders: [], add: [], replace: [], remove: [], emptied: [] };
  const site = {
    ".htaccess": "h1",
    "en.html": "p1",
    "en/about.html": "p2",
    "en/about.html.br": "p3",
    "fonts/text.0a1b.woff2": "f1",
    "medias/home/sea-800w.9f8e.avif": "i1",
  };

  /** @type {[name: string, local: Record<string, string>, remote: Record<string, string | null>, expected: object][]} */
  const CASES = [
    ["the host holds the site as it is: nothing to do", site, site, {}],
    [
      "an empty host: its folders, what pages point to, the pages, then .htaccess",
      site,
      {},
      {
        folders: ["en", "fonts", "medias", "medias/home"],
        add: [
          "fonts/text.0a1b.woff2",
          "medias/home/sea-800w.9f8e.avif",
          "en.html",
          "en/about.html",
          "en/about.html.br",
        ],
        replace: [".htaccess"],
      },
    ],
    [
      "a page whose bytes changed is replaced, and nothing else is sent",
      { ...site, "en/about.html": "p2 changed", "en/about.html.br": "p3 changed" },
      site,
      { replace: ["en/about.html", "en/about.html.br"] },
    ],
    [
      ".htaccess goes after the pages that changed",
      { ...site, ".htaccess": "h2", "en.html": "p1 changed" },
      site,
      { replace: ["en.html", ".htaccess"] },
    ],
    [
      "a new page goes with its image, the image first",
      { ...site, "de.html": "p4", "medias/home/hill-800w.7c6d.avif": "i2" },
      site,
      { add: ["medias/home/hill-800w.7c6d.avif", "de.html"] },
    ],
    [
      "what the site no longer has is removed, and its folder once empty",
      { ".htaccess": "h1", "en.html": "p1", "en/about.html": "p2", "en/about.html.br": "p3" },
      site,
      {
        remove: ["fonts/text.0a1b.woff2", "medias/home/sea-800w.9f8e.avif"],
        emptied: ["medias/home", "medias", "fonts"],
      },
    ],
    [
      "a file of unknown content is sent again if the site has it, removed if not",
      site,
      { ...site, "en.html": null, "en/old.html": null, "old/sea-800w.1a2b.avif": null },
      {
        replace: ["en.html"],
        remove: ["en/old.html", "old/sea-800w.1a2b.avif"],
        emptied: ["old"],
      },
    ],
  ];

  for (const [name, local, remote, expected] of CASES) {
    test(name, () => assert.deepEqual(plan(local, remote), { ...nothing, ...expected }));
  }
});

describe("the manifest", () => {
  const files = { "en.html": "p1", "fonts/text.0a1b.woff2": "f1" };
  const site = { id: "0f1e2d3c", url: "https://example.org" };

  test("what a send writes is what the next one reads, unknown contents included", () => {
    const left = { ...files, "en/about.html": null };
    assert.deepEqual(readManifest(writeManifest(site, left)), { ...site, files: left });
  });

  /** @type {[name: string, text: string][]} */
  const UNREADABLE = [
    ["cut before its end", writeManifest(site, files).slice(0, 40)],
    ["empty", ""],
    ["not a manifest", '"en.html"'],
    ["of the format before ids", JSON.stringify({ format: 1, site: site.url, files })],
    ["without its id", JSON.stringify({ format: 2, url: site.url, files })],
    ["without its files", JSON.stringify({ format: 2, ...site })],
  ];

  for (const [name, text] of UNREADABLE) {
    test(`a manifest ${name} is not read`, () => assert.equal(readManifest(text), undefined));
  }
});

describe("unsettled", () => {
  test("what a send is about to write or remove is of unknown content, the rest as it was", () => {
    const remote = { "en.html": "p1", "en/about.html": "p2", "en/old.html": "p5" };
    const steps = { add: ["de.html"], replace: ["en/about.html"], remove: ["en/old.html"] };
    assert.deepEqual(unsettled(remote, steps), {
      "en.html": "p1",
      "en/about.html": null,
      "en/old.html": null,
      "de.html": null,
    });
  });

  test("a send cut short then taken up again does what was left, whatever the site became", () => {
    const remote = { "en.html": "p1", "en/about.html": "p2", "en/old.html": "p5" };
    const first = plan({ "en.html": "p1", "en/about.html": "p2 changed", "de.html": "p4" }, remote);
    // The site went back to what it was before the send that was cut.
    const back = { "en.html": "p1", "en/about.html": "p2" };
    assert.deepEqual(plan(back, unsettled(remote, first)), {
      folders: [],
      add: [],
      replace: ["en/about.html"],
      remove: ["en/old.html", "de.html"],
      emptied: [],
    });
  });
});
