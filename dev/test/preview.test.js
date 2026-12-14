import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { after, afterEach, beforeEach, describe, mock, test } from "node:test";
import { preview, status, stop } from "../../engine/lib/preview.js";
import { tellAs } from "../../engine/lib/tell.js";
import { actionSite, capture, removeFolders } from "./support.js";

// The preview of a site whose build.js builds nothing (actionSite,
// support.js), served by the real server the CLI starts (engine/lib/serve.js)
// on port 0, so that nothing a machine runs is in the way: what is under test
// is how preview starts, finds and stops it.
/** @type {ReturnType<typeof actionSite>[]} */
const sites = [];
function newSite() {
  const site = actionSite();
  sites.push(site);
  return site;
}
after(async () => {
  // A server a test left running is stopped, whatever the test did.
  capture();
  for (const { paths } of sites) await stop({ paths });
  mock.restoreAll();
  tellAs({ json: false });
  removeFolders();
});

beforeEach(() => tellAs({ json: true }));
afterEach(() => {
  mock.restoreAll();
  tellAs({ json: false });
});

const stateFile = ({ paths }) => paths.PREVIEW;
const state = (/** @type {ReturnType<typeof actionSite>} */ site) =>
  JSON.parse(fs.readFileSync(stateFile(site), "utf8"));
const told = (/** @type {ReturnType<typeof capture>} */ seen) =>
  seen.json().filter(({ type }) => type === "done");

// Whether something answers on the port.
/** @param {number} port @returns {Promise<boolean>} */
const answering = (port) =>
  new Promise((resolve) => {
    http
      .get({ host: "127.0.0.1", port, path: "/", agent: false }, (response) => {
        response.resume();
        resolve(true);
      })
      .on("error", () => resolve(false));
  });

// A port nothing listens on: asked for, then given up.
/** @returns {Promise<number>} */
const free = () =>
  new Promise((resolve) => {
    const probe = net.createServer();
    probe.listen(0, "127.0.0.1", () => {
      const { port } = /** @type {import("node:net").AddressInfo} */ (probe.address());
      probe.close(() => resolve(port));
    });
  });

describe("the preview: start, look, stop", () => {
  test("status and stop with none say so, and succeed", async () => {
    const site = newSite();
    for (const command of [status, stop]) {
      const seen = capture();
      assert.equal(await command({ paths: site.paths }), 0);
      assert.deepEqual(
        told(seen).map(({ id }) => id),
        ["preview-none"],
      );
      mock.restoreAll();
    }
  });

  test("a file of a preview that is gone is stale: removed, and none runs", async () => {
    const site = newSite();
    fs.mkdirSync(site.paths.CACHE, { recursive: true });
    const stale = [
      // A number no process has: Linux's highest pid is below it.
      JSON.stringify({ pid: 2 ** 30, port: 9 }),
      "not json",
      JSON.stringify({ pid: "12", port: 9 }),
    ];
    for (const text of stale) {
      const seen = capture();
      fs.writeFileSync(stateFile(site), text);
      assert.equal(await status({ paths: site.paths }), 0);
      assert.equal(told(seen)[0].id, "preview-none", text);
      assert.equal(fs.existsSync(stateFile(site)), false);
      mock.restoreAll();
    }
  });

  test("a pid that is another program's is not stopped", async () => {
    const seen = capture();
    const site = newSite();
    fs.mkdirSync(site.paths.CACHE, { recursive: true });
    // This test's own process lives, and is not serve.js: the file is stale.
    fs.writeFileSync(stateFile(site), JSON.stringify({ pid: process.pid, port: 9 }));
    assert.equal(await stop({ paths: site.paths }), 0);
    assert.equal(told(seen)[0].id, "preview-none");
    assert.equal(fs.existsSync(stateFile(site)), false);
    assert.doesNotThrow(() => process.kill(process.pid, 0));
  });

  test("started on port 0 it says the port it got; it answers, status and stop find it", async () => {
    const seen = capture();
    const site = newSite();
    assert.equal(await preview({ paths: site.paths, port: "0", verbose: false }), 0);
    const { port, pid } = state(site);
    assert.ok(port > 0);
    assert.equal(await answering(port), true);
    const url = `http://localhost:${port}`;

    assert.equal(await status({ paths: site.paths }), 0);
    // A second preview finds the first, and starts none.
    assert.equal(await preview({ paths: site.paths, port: "0", verbose: false }), 0);
    assert.deepEqual(state(site), { pid, port });
    assert.deepEqual(site.started(), [["--json"], ["--json"]]);

    assert.equal(await stop({ paths: site.paths }), 0);
    assert.equal(fs.existsSync(stateFile(site)), false);
    assert.equal(await answering(port), false);
    assert.equal(await status({ paths: site.paths }), 0);

    assert.deepEqual(
      told(seen).map(({ id, values }) => ({ id, url: values.url })),
      [
        { id: "preview-ready", url },
        { id: "preview-running", url },
        { id: "preview-ready", url },
        { id: "preview-stopped", url: undefined },
        { id: "preview-none", url: undefined },
      ],
    );
  });

  test("a server that is up but does not answer is none for status, and still stopped by stop", async () => {
    const seen = capture();
    const site = newSite();
    await preview({ paths: site.paths, port: "0", verbose: false });
    const { pid, port } = state(site);
    // The file names a port nobody answers on.
    const silent = await free();
    fs.writeFileSync(stateFile(site), JSON.stringify({ pid, port: silent }));
    await status({ paths: site.paths });
    assert.equal(told(seen).at(-1)?.id, "preview-none");
    assert.equal(fs.existsSync(stateFile(site)), true);
    await stop({ paths: site.paths });
    assert.equal(told(seen).at(-1)?.id, "preview-stopped");
    assert.equal(await answering(port), false);
  });

  test("a port another program holds is told, and nothing is started", async () => {
    const seen = capture();
    const site = newSite();
    const held = net.createServer();
    await new Promise((resolve) => held.listen(0, "127.0.0.1", () => resolve(undefined)));
    const { port } = /** @type {import("node:net").AddressInfo} */ (held.address());
    try {
      assert.equal(await preview({ paths: site.paths, port: String(port), verbose: false }), 1);
      assert.deepEqual(told(seen).at(-1)?.values, { port: String(port), next: String(port + 1) });
      assert.equal(told(seen).at(-1)?.id, "preview-port-busy");
      assert.equal(fs.existsSync(stateFile(site)), false);
    } finally {
      await new Promise((resolve) => held.close(() => resolve(undefined)));
    }
  });

  test("a server that cannot start is told, and nothing is left running", async () => {
    const seen = capture();
    const site = newSite();
    // Not a port: the server refuses its usage, and says no port.
    assert.equal(await preview({ paths: site.paths, port: "not-a-port", verbose: false }), 1);
    assert.equal(told(seen).at(-1)?.id, "preview-not-started");
    assert.equal(fs.existsSync(stateFile(site)), false);
  });

  test("another port asked for moves the preview, which never runs twice", async () => {
    capture();
    const site = newSite();
    await preview({ paths: site.paths, port: "0", verbose: false });
    const old = state(site);
    const next = await free();
    assert.equal(await preview({ paths: site.paths, port: String(next), verbose: false }), 0);
    assert.equal(state(site).port, next);
    assert.equal(await answering(old.port), false);
    assert.equal(await answering(next), true);
    assert.equal(await stop({ paths: site.paths }), 0);
  });

  test("a build refused starts nothing", async () => {
    capture();
    const site = newSite();
    site.refuse();
    assert.equal(await preview({ paths: site.paths, port: "0", verbose: false }), 1);
    assert.equal(fs.existsSync(stateFile(site)), false);
  });
});

// Ctrl+C, sent to preview alone: the runner's own handlers of the signal would
// end the run, so they are set aside while it is sent.
const SIGNALS = /** @type {const} */ (["SIGINT", "SIGTERM"]);
async function ctrlC(/** @type {() => Promise<void>} */ whileWatching) {
  const runner = SIGNALS.map((name) => process.rawListeners(name));
  for (const name of SIGNALS) process.removeAllListeners(name);
  try {
    await whileWatching();
  } finally {
    for (const [i, name] of SIGNALS.entries()) {
      process.removeAllListeners(name);
      for (const listener of runner[i]) process.on(name, /** @type {() => void} */ (listener));
    }
  }
}

// The lines so far, until `done` says it is so, or the time is up.
/** @param {() => boolean} done @param {number} [ms] */
async function until(done, ms = 20_000) {
  for (let waited = 0; waited < ms; waited += 25) {
    if (done()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`not so after ${ms} ms`);
}

describe("the preview that watches", () => {
  test("builds again at every save, and leaves the server when Ctrl+C stops it", async () => {
    const seen = capture();
    const site = newSite();
    fs.mkdirSync(path.join(site.root, "content"));
    fs.mkdirSync(path.join(site.root, "theme"));
    const ready = () => told(seen).filter(({ id }) => id === "preview-ready").length;

    await ctrlC(async () => {
      const watching = preview({ paths: site.paths, port: "0", verbose: false, watching: true });
      await until(() => seen.json().some(({ id }) => id === "preview-watching"));
      assert.equal(ready(), 1);
      const { port } = state(site);
      assert.equal(await answering(port), true);

      fs.writeFileSync(path.join(site.root, "content", "home.md"), "saved");
      await until(() => ready() === 2);
      assert.equal(site.started().length, 2);

      process.emit("SIGINT");
      assert.equal(await watching, 0);
      assert.equal(told(seen).at(-1)?.id, "preview-watch-stopped");
      // The server stays: a client reloads the page after the CLI ends.
      assert.equal(await answering(port), true);
    });
    assert.equal(await stop({ paths: site.paths }), 0);
  });

  test("a build that stops waits for the next save: nothing is told ready, the server stays", async () => {
    const seen = capture();
    const site = newSite();
    fs.mkdirSync(path.join(site.root, "content"));
    fs.mkdirSync(path.join(site.root, "theme"));
    site.refuse();
    await ctrlC(async () => {
      const watching = preview({ paths: site.paths, port: "0", verbose: false, watching: true });
      await until(() => seen.json().some(({ id }) => id === "preview-watching"));
      assert.equal(
        told(seen).some(({ id }) => id === "preview-ready"),
        false,
      );
      // The save that fixes it.
      site.refuse(false);
      fs.writeFileSync(path.join(site.root, "content", "home.md"), "fixed");
      await until(() => told(seen).some(({ id }) => id === "preview-ready"));
      process.emit("SIGTERM");
      assert.equal(await watching, 0);
    });
    await stop({ paths: site.paths });
  });

  test("a server that cannot start ends the watch before it begins", async () => {
    const seen = capture();
    const site = newSite();
    assert.equal(
      await preview({ paths: site.paths, port: "not-a-port", verbose: false, watching: true }),
      1,
    );
    assert.equal(told(seen).at(-1)?.id, "preview-not-started");
    assert.deepEqual(site.started(), []);
  });
});
