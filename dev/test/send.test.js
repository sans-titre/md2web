import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, test } from "node:test";
import { sitePaths } from "../../engine/lib/paths.js";
import { readManifest, writeManifest } from "../../engine/lib/plan.js";
import { reply, send } from "../../engine/lib/send.js";

// send.js reads site.json and public/ from the site's folder: one of its own.
const site = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-send-site-"));

const paths = sitePaths(site);

const URL = "https://example.org";
const ID = "0f1e2d3c-site";
const ME = { id: ID, url: URL };
const PAGES = { "en.html": "home", "en/about.html": "about" };
const HASHES = {
  "en.html": "4ea140588150773ce3aace786aeef7f4049ce100fa649c94fbbddb960f1da942",
  "en/about.html": "a4262e1c9bcbc1721eb3fe13558154460a2b2a2d307daa32532478526ce6ccb1",
};
fs.writeFileSync(path.join(site, "site.json"), JSON.stringify({ id: ID, url: URL }));
for (const [file, text] of Object.entries(PAGES)) {
  fs.mkdirSync(path.dirname(path.join(site, "public", file)), { recursive: true });
  fs.writeFileSync(path.join(site, "public", file), text);
}
const built = (file) => path.join(fs.realpathSync(site), "public", file);

// The working folder of one send, with what the host said.
const works = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-send-work-"));
let work;
beforeEach(() => {
  work = fs.mkdtempSync(path.join(works, "send-"));
});
const hostSaid = (name, text) => fs.writeFileSync(path.join(work, name), text);
const left = (name) => readManifest(fs.readFileSync(path.join(work, name), "utf8"));
const between = (steps) => [
  `put "${work}/before.json" -o .ht-site-manifest.json`,
  ...steps,
  `put "${work}/after.json" -o .ht-site-manifest.json`,
];

after(() => {
  fs.rmSync(site, { recursive: true, force: true });
  fs.rmSync(works, { recursive: true, force: true });
});

describe("reply", () => {
  const whole = () => ({
    todo: between([
      'mkdir -f "en"',
      `put "${built("en.html")}" -o "en.html"`,
      `put "${built("en/about.html")}" -o "en/about.html"`,
    ]),
    result: { outcome: "sent", sent: 2, removed: 0 },
    gone: [],
  });

  test("an empty folder gets the whole site", () => {
    hostSaid("listing.txt", "./\n");
    assert.deepEqual(reply(work, paths), whole());
  });

  test("a folder with no manifest is mirrored: its files replaced, the ones the site lacks removed", () => {
    hostSaid("listing.txt", "./\n./en.html\n./old-page.php\n./old/\n./old/a.txt\n");
    assert.deepEqual(reply(work, paths), {
      todo: between([
        'mkdir -f "en"',
        `put "${built("en/about.html")}" -o "en/about.html"`,
        `put "${built("en.html")}" -o "en.html"`,
        'rm -f "old-page.php"',
        'rm -f "old/a.txt"',
        'rmdir -f "old"',
      ]),
      result: { outcome: "sent", sent: 2, removed: 2 },
      gone: ["old-page.php", "old/a.txt"],
    });
  });

  test("a manifest that cannot be read is replaced by the listing", () => {
    hostSaid("remote.json", '{ "format": 1, "site": "https://exa');
    hostSaid("listing.txt", "./\n");
    assert.deepEqual(reply(work, paths), whole());
  });

  test("while it runs, the manifest says unknown for what is sent; at its end, the site", () => {
    hostSaid("listing.txt", "./\n");
    reply(work, paths);
    assert.deepEqual(left("before.json"), {
      ...ME,
      files: { "en.html": null, "en/about.html": null },
    });
    assert.deepEqual(left("after.json"), { ...ME, files: HASHES });
  });

  test("a host that holds this very site is sent nothing, the manifest included", () => {
    hostSaid("remote.json", writeManifest(ME, HASHES));
    assert.deepEqual(reply(work, paths), {
      result: { outcome: "sent", sent: 0, removed: 0 },
      gone: [],
    });
  });

  test("a page that changed is the only file sent; a page the site lost is removed", () => {
    hostSaid(
      "remote.json",
      writeManifest(ME, { ...HASHES, "en/about.html": "older", "en/old.html": "p5" }),
    );
    assert.deepEqual(reply(work, paths), {
      todo: between([`put "${built("en/about.html")}" -o "en/about.html"`, 'rm -f "en/old.html"']),
      result: { outcome: "sent", sent: 1, removed: 1 },
      gone: ["en/old.html"],
    });
    assert.deepEqual(left("before.json")?.files, {
      ...HASHES,
      "en/about.html": null,
      "en/old.html": null,
    });
  });

  test("a folder that holds another site is left as it is", () => {
    hostSaid("remote.json", writeManifest({ id: "another", url: "https://other.example" }, HASHES));
    assert.deepEqual(reply(work, paths), {
      result: { outcome: "other-site", site: "https://other.example" },
    });
  });

  test("a site whose address changed is still itself", () => {
    hostSaid("remote.json", writeManifest({ id: ID, url: "https://old.example" }, HASHES));
    assert.deepEqual(reply(work, paths), {
      result: { outcome: "sent", sent: 0, removed: 0 },
      gone: [],
    });
  });
});

describe("send", () => {
  // lftp, played: the first session finds an empty folder, the second runs
  // none of its commands; or either stops where a real one would, saying what
  // a real one says.
  const fake = `#!/usr/bin/env node
const script = require("node:fs").readFileSync(0, "utf8");
const [stops, says] = (process.env.PLAYED ?? "").split("|");
if (stops === "at the door") {
  console.error(says);
  process.exit(3);
}
const listing = script.match(/find \\. > "(.*)"$/m);
if (listing) {
  require("node:fs").writeFileSync(listing[1], "./\\n");
  process.exit(0);
}
process.exit(stops === "halfway" ? 1 : 0);
`;
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-send-bin-"));
  fs.writeFileSync(path.join(bin, "lftp"), fake, { mode: 0o755 });
  const PATH = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${PATH}`;
  after(() => {
    process.env.PATH = PATH;
    delete process.env.PLAYED;
    fs.rmSync(bin, { recursive: true, force: true });
  });

  const host = {
    url: "sftp://host.example",
    user: "studio",
    password: "secret",
    target: "www",
    verifyCertificate: true,
  };

  /** @type {[name: string, played: string, outcome: { outcome: string, sent?: number, removed?: number }][]} */
  const CASES = [
    ["a session that goes to its end", "", { outcome: "sent", sent: 2, removed: 0 }],
    ["a session cut while it sends", "halfway", { outcome: "failed" }],
    [
      "a host that cannot be reached",
      "at the door|cd: Fatal error: max-retries exceeded (Connection refused)",
      { outcome: "failed" },
    ],
    [
      "a login the host refuses, over ftp",
      "at the door|cd: Login failed: 530 Login incorrect.",
      { outcome: "no-access" },
    ],
    [
      "a login the host refuses, over sftp",
      "at the door|cd: Fatal error: max-retries exceeded (Permission denied, please try again.)",
      { outcome: "no-access" },
    ],
    [
      "a folder that is not there",
      "at the door|cd: Access failed: No such file (/home/studio/www)",
      { outcome: "no-access" },
    ],
    [
      "a host whose key is not the one pinned",
      "at the door|cd: Fatal error: Host key verification failed.",
      { outcome: "no-access" },
    ],
  ];

  for (const [name, played, outcome] of CASES) {
    test(`${name}: ${outcome.outcome}`, () => {
      process.env.PLAYED = played;
      assert.deepEqual(send(host, { paths, verbose: false }), outcome);
    });
  }

  test("a dry run says what a send would do, and runs no second session", () => {
    // A second session would stop halfway: a dry run never gets there.
    process.env.PLAYED = "halfway";
    assert.deepEqual(send(host, { paths, verbose: false, dryRun: true }), {
      outcome: "planned",
      sent: 2,
      removed: 0,
      gone: [],
    });
  });
});
