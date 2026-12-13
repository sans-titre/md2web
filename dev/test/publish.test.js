import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, mock, test } from "node:test";
import { inventory, writeManifest } from "../../engine/lib/plan.js";
import { publish } from "../../engine/lib/publish.js";
import { tellAs } from "../../engine/lib/tell.js";
import { actionSite, capture, removeFolders, withLftp } from "./support.js";

// A send, with a build.js that builds nothing and an lftp that is played
// (support.js): what is under test is what publish asks of them and says.
const lftp = withLftp();
after(() => {
  removeFolders();
  lftp.restore();
});

// The host, as make hands it over: only in the environment.
const HOST = {
  SEND_URL: "ftp://ftp.example.org",
  SEND_TARGET: "www",
  SEND_USER: "studio",
  SEND_PASSWORD: "secret",
};
// The site of actionSite (support.js), as a manifest names it.
const ME = { id: "0f1e2d3c-site", url: "https://example.org" };
const wrote = (/** @type {string} */ script) => /^(put|rm|rmdir|mkdir) /m.test(script);

/** @type {ReturnType<typeof actionSite>} */
let site;
beforeEach(() => {
  Object.assign(process.env, HOST);
  tellAs({ json: true });
  lftp.plays();
  site = actionSite();
  site.page("en.html", "home");
  site.page("en/about.html", "about");
});
afterEach(() => {
  mock.restoreAll();
  tellAs({ json: false });
  for (const name of Object.keys(HOST)) delete process.env[name];
});

describe("publish", () => {
  test("without go: the site built to be sent, the host looked at and nothing written", () => {
    const seen = capture();
    lftp.plays({ files: ["old.html"] });
    assert.equal(publish({ paths: site.paths, verbose: false }), 0);
    assert.deepEqual(site.started(), [["--send", "--json"]]);
    assert.deepEqual(
      seen.json().map(({ id, values }) => ({ id, values })),
      [
        { id: "build-start", values: {} },
        { id: "send-connect", values: {} },
        { id: "send-plan", values: { sent: 2, removed: 1 } },
        { id: "send-plan-removed", values: { path: "old.html" } },
      ],
    );
    assert.equal(lftp.sessions().length, 1);
    assert.equal(lftp.sessions().some(wrote), false);
  });

  test("without go, as sentences: how many files, and which would be removed", () => {
    tellAs({ json: false });
    const seen = capture();
    lftp.plays({ files: ["old.html"] });
    assert.equal(publish({ paths: site.paths, verbose: false }), 0);
    assert.deepEqual(seen.stdout().slice(-2), [
      "Files to send: 2; to remove: 1. Nothing was sent.",
      "Files that would be removed:\nold.html",
    ]);
  });

  test("with go: the second session writes, and the site is told online at its address", () => {
    const seen = capture();
    lftp.plays({ files: ["old.html"] });
    assert.equal(publish({ paths: site.paths, verbose: false, go: true }), 0);
    const [look, ...more] = lftp.sessions();
    assert.equal(wrote(look), false);
    assert.equal(more.length, 1);
    assert.match(more[0], /^put ".*\/en\.html" -o "en\.html"$/m);
    assert.match(more[0], /^rm -f "old\.html"$/m);
    assert.deepEqual(
      seen.json().map(({ id, values }) => ({ id, values })),
      [
        { id: "build-start", values: {} },
        { id: "send-connect", values: {} },
        { id: "send-start", values: { sent: 2, removed: 1 } },
        { id: "send-done", values: { url: "https://example.org" } },
      ],
    );
  });

  test("a host that already holds this very site: nothing to send, with go or without", () => {
    const seen = capture();
    lftp.plays({ manifest: writeManifest(ME, inventory(site.paths.OUTPUT)) });
    for (const go of [false, true])
      assert.equal(publish({ paths: site.paths, verbose: false, go }), 0);
    assert.deepEqual(
      seen
        .json()
        .map(({ id }) => id)
        .filter((id) => id.startsWith("send-") && id !== "send-connect"),
      ["send-nothing", "send-nothing"],
    );
    assert.equal(lftp.sessions().some(wrote), false);
  });

  test("a folder that holds another site is told, and nothing is sent", () => {
    const seen = capture();
    lftp.plays({
      manifest: writeManifest({ id: "someone-else", url: "https://other.example" }, {}),
    });
    assert.equal(publish({ paths: site.paths, verbose: false, go: true }), 1);
    assert.deepEqual(seen.json().at(-1)?.values, { site: "https://other.example" });
    assert.equal(seen.json().at(-1)?.id, "send-other-site");
    assert.equal(lftp.sessions().length, 1);
  });

  /** @type {[name: string, played: Parameters<typeof lftp.plays>[0], id: string][]} */
  const NOT_SENT = [
    [
      "a host that refuses the login is not the client's to fix",
      { door: "cd: Login failed: 530 Login incorrect." },
      "send-no-access",
    ],
    [
      "a host that cannot be reached is worth another try",
      { door: "cd: Fatal error: max-retries exceeded (Connection refused)" },
      "send-failed",
    ],
    ["a session cut while it sends", { halfway: true }, "send-failed"],
  ];
  for (const [name, played, id] of NOT_SENT)
    test(`${name}: ${id}, status 1`, () => {
      const seen = capture();
      lftp.plays(played);
      assert.equal(publish({ paths: site.paths, verbose: false, go: true }), 1);
      assert.equal(seen.json().at(-1)?.id, id);
    });

  test("a build that stops sends nothing: status 1, no host asked", () => {
    capture();
    site.refuse();
    assert.equal(publish({ paths: site.paths, verbose: false, go: true }), 1);
    assert.equal(lftp.sessions().length, 0);
  });

  test("the host is asked for before anything is built: without it, what is missing is told and nothing starts", () => {
    for (const name of ["SEND_URL", "SEND_TARGET", "SEND_USER"]) {
      const seen = capture();
      Object.assign(process.env, HOST);
      delete process.env[name];
      assert.equal(publish({ paths: site.paths, verbose: false }), 1);
      assert.deepEqual(
        seen.json().map(({ id, values }) => ({ id, values })),
        [{ id: "send-no-host", values: { missing: name } }],
      );
      mock.restoreAll();
    }
    assert.deepEqual(site.started(), []);
  });

  test("a host with no password is logged in with an empty one", () => {
    capture();
    delete process.env.SEND_PASSWORD;
    assert.equal(publish({ paths: site.paths, verbose: false }), 0);
    assert.match(lftp.sessions()[0], /^open -u studio, ftp:\/\/ftp\.example\.org$/m);
  });
});
