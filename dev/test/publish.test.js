import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, beforeEach, describe, mock, test } from "node:test";
import { inventory, writeManifest } from "../../engine/lib/plan.js";
import { publish } from "../../engine/lib/publish.js";
import { tellAs } from "../../engine/lib/tell.js";
import { actionSite, capture, removeFolders, withLftp, withTools } from "./support.js";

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
  test("without go: the site built to be sent, the host looked at and nothing written", async () => {
    const seen = capture();
    lftp.plays({ files: ["old.html"] });
    assert.equal(await publish({ paths: site.paths, verbose: false }), 0);
    assert.deepEqual(site.started(), [["--send", "--json"]]);
    assert.deepEqual(
      seen.json().map(({ id, values }) => ({ id, values })),
      [
        { id: "build-start", values: {} },
        { id: "send-connect", values: {} },
        { id: "send-plan", values: { sent: 2, removed: 1 } },
        { id: "send-plan-removed", values: { path: "old.html" } },
        { id: "send-how", values: {} },
      ],
    );
    assert.equal(lftp.sessions().length, 1);
    assert.equal(lftp.sessions().some(wrote), false);
  });

  test("without go, as sentences: how many files, and which would be removed", async () => {
    tellAs({ json: false });
    const seen = capture();
    lftp.plays({ files: ["old.html"] });
    assert.equal(await publish({ paths: site.paths, verbose: false }), 0);
    assert.deepEqual(seen.stdout().slice(-3), [
      "Files to send: 2; to remove: 1. Nothing was sent.",
      "Files that would be removed:\nold.html",
      "To send: md2web send --go",
    ]);
  });

  test("with go: the second session writes, and the site is told online at its address", async () => {
    const seen = capture();
    lftp.plays({ files: ["old.html"] });
    assert.equal(await publish({ paths: site.paths, verbose: false, go: true }), 0);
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

  test("a host that already holds this very site: nothing to send, with go or without", async () => {
    const seen = capture();
    lftp.plays({ manifest: writeManifest(ME, inventory(site.paths.OUTPUT)) });
    for (const go of [false, true])
      assert.equal(await publish({ paths: site.paths, verbose: false, go }), 0);
    assert.deepEqual(
      seen
        .json()
        .map(({ id }) => id)
        .filter((id) => id.startsWith("send-") && id !== "send-connect"),
      ["send-nothing", "send-nothing"],
    );
    assert.equal(lftp.sessions().some(wrote), false);
  });

  test("a folder that holds another site is told, and nothing is sent", async () => {
    const seen = capture();
    lftp.plays({
      manifest: writeManifest({ id: "someone-else", url: "https://other.example" }, {}),
    });
    assert.equal(await publish({ paths: site.paths, verbose: false, go: true }), 1);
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
    test(`${name}: ${id}, status 1`, async () => {
      const seen = capture();
      lftp.plays(played);
      assert.equal(await publish({ paths: site.paths, verbose: false, go: true }), 1);
      assert.equal(seen.json().at(-1)?.id, id);
    });

  test("a build that stops sends nothing: status 1, no host asked", async () => {
    capture();
    site.refuse();
    assert.equal(await publish({ paths: site.paths, verbose: false, go: true }), 1);
    assert.equal(lftp.sessions().length, 0);
  });

  test("the host is asked for before anything is built: without it, what is missing is told and nothing starts", async () => {
    for (const name of ["SEND_URL", "SEND_TARGET", "SEND_USER"]) {
      const seen = capture();
      Object.assign(process.env, HOST);
      delete process.env[name];
      assert.equal(await publish({ paths: site.paths, verbose: false }), 1);
      assert.deepEqual(
        seen.json().map(({ id, values }) => ({ id, values })),
        [{ id: "send-no-host", values: { missing: name } }],
      );
      mock.restoreAll();
    }
    assert.deepEqual(site.started(), []);
  });

  // Nothing in the environment: what a person at a terminal answers.
  describe("a host never given", () => {
    beforeEach(() => {
      for (const name of Object.keys(HOST)) delete process.env[name];
    });
    const ANSWERS = ["ftp://ftp.example.org", "www", "studio", "a#b $c"];
    const answering = (/** @type {string[]} */ answers) => {
      const left = [...answers];
      return async () => left.shift() ?? "";
    };
    const ids = (/** @type {ReturnType<typeof capture>} */ seen) => seen.json().map(({ id }) => id);

    test("is asked, looked at and kept, with go too: the first look writes nothing on it", async () => {
      const seen = capture();
      lftp.plays({ files: ["old.html"] });
      const ask = answering(ANSWERS);
      assert.equal(await publish({ paths: site.paths, verbose: false, go: true, ask }), 0);
      assert.deepEqual(ids(seen), [
        "build-start",
        "send-connect",
        "send-kept",
        "send-plan",
        "send-plan-removed",
        "send-how",
      ]);
      assert.match(lftp.sessions()[0], /^open -u "studio,a#b \$c" "ftp:/m);
      assert.equal(lftp.sessions().some(wrote), false);

      // The next one asks nothing, and sends.
      const nobody = () => assert.fail("asked again");
      assert.equal(await publish({ paths: site.paths, verbose: false, go: true, ask: nobody }), 0);
      assert.equal(lftp.sessions().some(wrote), true);
    });

    test("is not kept when it turns the login down: the next send asks again", async () => {
      const seen = capture();
      lftp.plays({ door: "cd: Login failed: 530 Login incorrect." });
      const ask = answering(ANSWERS);
      assert.equal(await publish({ paths: site.paths, verbose: false, ask }), 1);
      assert.equal(ids(seen).at(-1), "send-no-access");
      assert.equal(fs.existsSync(site.paths.HOST), false);
    });

    test("with nobody to ask, what is missing is told and nothing is built", async () => {
      const seen = capture();
      assert.equal(await publish({ paths: site.paths, verbose: false }), 1);
      assert.deepEqual(seen.json().at(-1)?.values, {
        missing: "URL_production, TARGET_production, USER_production",
      });
      assert.deepEqual(site.started(), []);
    });

    test("given up, nothing is sent nor kept", async () => {
      const seen = capture();
      assert.equal(await publish({ paths: site.paths, verbose: false, ask: answering([]) }), 1);
      assert.equal(ids(seen).at(-1), "send-no-host");
      assert.equal(fs.existsSync(site.paths.HOST), false);
    });
  });

  test("an address that is none is told, and nothing is built", async () => {
    const seen = capture();
    process.env.SEND_URL = "ftp.example.org";
    assert.equal(await publish({ paths: site.paths, verbose: false }), 1);
    assert.equal(seen.json().at(-1)?.id, "send-bad-address");
    assert.deepEqual(site.started(), []);
  });

  describe("over sftp, a server never seen", () => {
    // The lftp played for the other tests comes back after.
    /** @type {string | undefined} */
    let path;
    before(() => {
      path = process.env.PATH;
      withTools({
        lftp: "",
        "ssh-keyscan": `console.log("ftp.example.org ssh-ed25519 AAAAed");`,
        "ssh-keygen": `const fs = require("node:fs");
if (process.argv[2] === "-F") process.exit(fs.readFileSync(process.argv[5], "utf8").includes("AAAAed") ? 0 : 1);
console.log("256 SHA256:shown ftp.example.org (ED25519)");`,
      });
    });
    after(() => {
      process.env.PATH = path;
    });
    beforeEach(() => {
      process.env.SEND_URL = "sftp://ftp.example.org";
    });
    afterEach(() => {
      delete process.env.SEND_KEY;
    });

    for (const answer of ["no", ""])
      test(`answered "${answer}": nothing is sent, its key is not kept`, async () => {
        const seen = capture();
        const ask = async () => answer;
        assert.equal(await publish({ paths: site.paths, verbose: false, go: true, ask }), 1);
        assert.deepEqual(seen.json().at(-1)?.values, {
          host: "ftp.example.org",
          fingerprint: "SHA256:shown",
        });
        assert.equal(fs.existsSync(site.paths.KNOWN_HOSTS), false);
      });

    test("accepted by a yes, its key is kept", async () => {
      capture();
      await publish({ paths: site.paths, verbose: false, ask: async () => "oui" });
      assert.match(fs.readFileSync(site.paths.KNOWN_HOSTS, "utf8"), /AAAAed\n$/);
    });

    test("accepted by an interface that hands its fingerprint back, and no other", async () => {
      capture();
      process.env.SEND_KEY = "SHA256:another";
      await publish({ paths: site.paths, verbose: false });
      assert.equal(fs.existsSync(site.paths.KNOWN_HOSTS), false);
      process.env.SEND_KEY = "SHA256:shown";
      await publish({ paths: site.paths, verbose: false });
      assert.equal(fs.existsSync(site.paths.KNOWN_HOSTS), true);
    });
  });

  test("a host with no password is logged in with an empty one", async () => {
    capture();
    delete process.env.SEND_PASSWORD;
    assert.equal(await publish({ paths: site.paths, verbose: false }), 0);
    assert.match(lftp.sessions()[0], /^open -u "studio," "ftp:\/\/ftp\.example\.org"$/m);
  });
});
