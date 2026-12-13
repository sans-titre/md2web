/* send.js — the built site, sent to a host: only what changed since the last
 * send, in an order that keeps the site whole (./plan.js).
 *
 * Two sessions (./lftp.js), the engine between them:
 *   look      fetches the manifest the last send left; with none, lists the
 *             folder once;
 *   reply()   compares, and writes the plan in lftp's words;
 *   run       does it.
 * A second login costs about a second on a shared host; in return each
 * session is a plain script, and what to do is decided here, not inside one.
 *
 * A folder with no manifest is treated as a mirror would: every file there
 * that the site does not have is removed, the rest replaced. A manifest that
 * names another site stops everything: two sites given the same folder would
 * erase each other. A site is named by the id in its site.json
 * (./config.js), not by its address: a site that changes its domain is
 * still itself.
 *
 * What a send comes to, for whoever called it to phrase:
 *   sent        the host holds the site (nothing may have had to be sent);
 *   planned     a dry run: what a send would send and remove, nothing done;
 *   other-site  the folder is another site's, nothing was sent; site is
 *               that site's address;
 *   no-access   the host turned the session down: the login or the folder is
 *               not what it expects;
 *   other-key   the server's key is not the one kept in deploy/known_hosts:
 *               a host that changed it, or another server in its place;
 *   failed      anything else, the connection first: worth another try. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readJson, readText } from "./files.js";
import { commands, LISTING, listed, look, REMOTE, run } from "./lftp.js";
import { inventory, plan, readManifest, unsettled, writeManifest } from "./plan.js";
import { progress, toolOutput } from "./tell.js";

/**
 * @typedef {{ outcome: "sent", sent: number, removed: number }
 *   | { outcome: "planned", sent: number, removed: number, gone: string[] }
 *   | { outcome: "other-site", site: string }
 *   | { outcome: "no-access" }
 *   | { outcome: "other-key" }
 *   | { outcome: "failed" }} Outcome
 */

// The manifests a send leaves on the host: while it runs, and at its end.
const BEFORE = "before.json";
const AFTER = "after.json";

// What lftp says when it cannot enter the target folder, in its own words:
// the login is refused (ftp, then ssh), the folder is not there; apart, the
// server's key is not the one kept.
const NO_ACCESS = /^cd: .*(Login failed|Permission denied|Access failed)/m;
const OTHER_KEY = /^cd: .*Host key verification failed/m;

// One session; → whether it went to its end, and what lftp said of a failure.
function lftp(script, host, verbose) {
  const done = spawnSync("lftp", [], {
    input: script,
    stdio: ["pipe", toolOutput(verbose), "pipe"],
    encoding: "utf8",
    // Over sftp the password is ssh's to ask for, not lftp's (./lftp.js).
    env: { ...process.env, SSHPASS: host.password },
  });
  if (verbose) process.stderr.write(done.stderr);
  return done;
}

/** @returns {Outcome} */
const turnedDown = (session) => ({
  outcome: OTHER_KEY.test(session.stderr)
    ? "other-key"
    : NO_ACCESS.test(session.stderr)
      ? "no-access"
      : "failed",
});

/**
 * @param {{ url: string, user: string, password: string, target: string, verifyCertificate: boolean }} host
 * @param {{ paths: import("./paths.js").SitePaths, verbose: boolean, dryRun?: boolean, progress?: boolean }} options
 *   paths: the site's (./paths.js);
 *   dryRun: the first session only, which writes nothing; progress: a line
 *   before each session, for a host far enough to make one wait
 * @returns {Outcome}
 */
function send(host, { paths, verbose, dryRun = false, progress: waits = false }) {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-send-"));
  try {
    if (waits) progress("send-connect");
    const looked = lftp(look(host, work), host, verbose);
    if (looked.status !== 0) return turnedDown(looked);
    // A manifest there that cannot be read: the folder is listed after all.
    if (held(work) === undefined) {
      const relisted = lftp(look(host, work, { list: true }), host, verbose);
      if (relisted.status !== 0) return turnedDown(relisted);
    }

    const { todo, result, gone } = reply(work, paths);
    if (dryRun && result.outcome === "sent")
      return { ...result, outcome: "planned", gone: gone ?? [] };
    if (!todo) return result;
    if (verbose) console.error(todo.join("\n"));
    if (waits && result.outcome === "sent")
      progress("send-start", { sent: result.sent, removed: result.removed });
    const ran = lftp(run(host, todo), host, verbose);
    return ran.status === 0 ? result : { outcome: "failed" };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

// What the first session found → { id, url, files } the host holds, a file
// of unknown content being null; undefined when its manifest cannot be read
// and the folder was not listed.
function held(work) {
  const remote = path.join(work, REMOTE);
  if (fs.existsSync(remote)) {
    const manifest = readManifest(readText(remote));
    if (manifest) return manifest;
  }
  const listing = path.join(work, LISTING);
  if (!fs.existsSync(listing)) return undefined;
  return {
    id: undefined,
    url: undefined,
    files: Object.fromEntries(listed(readText(listing)).map((file) => [file, null])),
  };
}

/**
 * What to do, once the first session is over.
 * @param {string} work the send's working folder
 * @param {import("./paths.js").SitePaths} paths the site's (./paths.js)
 * @returns {{ todo?: string[], result: Outcome, gone?: string[] }} the second
 *   session's commands, none when there is nothing to do, what the send comes
 *   to if they all succeed, and the files it removes
 */
function reply(work, paths) {
  const { OUTPUT, SITE } = paths;
  const { id, url } = readJson(SITE);
  const site = { id, url };
  const there = held(work) ?? { id: undefined, url: undefined, files: {} };
  if (there.id !== undefined && there.id !== site.id)
    return { result: { outcome: "other-site", site: there.url } };

  const local = inventory(OUTPUT);
  const steps = plan(local, there.files);
  /** @type {Outcome} */
  const result = {
    outcome: "sent",
    sent: steps.add.length + steps.replace.length,
    removed: steps.remove.length,
  };
  // The host already holds this very site: nothing to write, the manifest
  // included.
  if (result.sent + result.removed === 0) return { result, gone: [] };

  const before = path.join(work, BEFORE);
  const after = path.join(work, AFTER);
  fs.writeFileSync(before, writeManifest(site, unsettled(there.files, steps)));
  fs.writeFileSync(after, writeManifest(site, local));
  return { todo: commands(steps, OUTPUT, { before, after }), result, gone: steps.remove };
}

export { reply, send };
