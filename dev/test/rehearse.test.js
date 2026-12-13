import assert from "node:assert/strict";
import { after, afterEach, beforeEach, describe, mock, test } from "node:test";
import { writeManifest } from "../../engine/lib/plan.js";
import { rehearse } from "../../engine/lib/rehearse.js";
import { tellAs } from "../../engine/lib/tell.js";
import { actionSite, capture, removeFolders, withLftp } from "./support.js";

// A rehearsal, with a build.js that builds nothing and an lftp that is played
// (support.js): what is under test is what rehearse asks of them and says.
const lftp = withLftp();
after(() => {
  removeFolders();
  lftp.restore();
});

const wrote = (/** @type {string} */ script) => /^(put|rm|rmdir|mkdir) /m.test(script);

/** @type {ReturnType<typeof actionSite>} */
let site;
beforeEach(() => {
  tellAs({ json: true });
  lftp.plays();
  site = actionSite();
  site.page("en.html", "home");
});
afterEach(() => {
  mock.restoreAll();
  tellAs({ json: false });
});

describe("rehearse", () => {
  test("the site built, then sent to the local server with its own login, whatever the environment says", () => {
    const seen = capture();
    process.env.SEND_URL = "ftp://ftp.example.org";
    try {
      assert.equal(rehearse({ paths: site.paths, verbose: false }), 0);
    } finally {
      delete process.env.SEND_URL;
    }
    assert.deepEqual(site.started(), [["--json"]]);
    const [look, ...more] = lftp.sessions();
    assert.equal(wrote(look), false);
    assert.equal(more.length, 1);
    assert.match(more[0], /^put ".*\/en\.html" -o "en\.html"$/m);
    for (const session of [look, ...more]) {
      assert.match(session, /^open -u "deploy,deploy" "ftp:\/\/localhost:2121"$/m);
      assert.match(session, /^set ssl:verify-certificate no$/m);
      assert.match(session, /^cd "\/" /m);
    }
    assert.deepEqual(
      seen.json().map(({ id, values }) => ({ id, values })),
      [
        { id: "build-start", values: {} },
        { id: "rehearsal-ready", values: { url: "http://localhost:8001" } },
      ],
    );
  });

  test("the ports are the ones asked for: the FTP server's to send, the Apache's to tell", () => {
    const seen = capture();
    assert.equal(rehearse({ paths: site.paths, port: "8080", ftpPort: "2222", verbose: false }), 0);
    assert.match(lftp.sessions()[0], /^open -u "deploy,deploy" "ftp:\/\/localhost:2222"$/m);
    assert.deepEqual(seen.json().at(-1)?.values, { url: "http://localhost:8080" });
  });

  test("the local server holds another site: told, status 1, nothing sent", () => {
    const seen = capture();
    lftp.plays({
      manifest: writeManifest({ id: "someone-else", url: "https://other.example" }, {}),
    });
    assert.equal(rehearse({ paths: site.paths, verbose: false }), 1);
    assert.equal(seen.json().at(-1)?.id, "send-other-site");
    assert.deepEqual(seen.json().at(-1)?.values, { site: "https://other.example" });
    assert.equal(lftp.sessions().some(wrote), false);
  });

  test("a local server that is not there, or that stops the send, is told: status 1", () => {
    const seen = capture();
    for (const played of [{ door: "cd: Fatal error: Connection refused" }, { halfway: true }]) {
      lftp.plays(played);
      assert.equal(rehearse({ paths: site.paths, verbose: false }), 1);
      assert.equal(seen.json().at(-1)?.id, "rehearsal-not-sent");
    }
  });

  test("a build that stops sends nothing: status 1, no server asked", () => {
    capture();
    site.refuse();
    assert.equal(rehearse({ paths: site.paths, verbose: false }), 1);
    assert.equal(lftp.sessions().length, 0);
  });
});
