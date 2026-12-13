/* publish.js — the site built, then sent to its host (./send.js): what
 * whoever writes the site asks for with "send".
 *
 * What it prints is for them, as is: that the site is online and where, that
 * nothing had changed, or why it was not sent, and whether trying again can
 * help. Without go, how many files a send would send and remove, and which
 * ones it would remove: the host is read and nothing is written, so a word
 * typed out of habit never puts a site online. What protects the site online
 * is the build, which sends nothing it refused, and the manifest, which keeps
 * one site from replacing another.
 *
 * Where it goes is the site's (./host.js): what is missing is asked once, at a
 * terminal, and kept once the host has let the site in.
 *
 * → 0 online, 1 not done: the build stopped (a refusal, or the engine's own
 * error), the host is not said, or the site was not sent; 2 a tool missing. */

import { build } from "./action.js";
import { firstLanguage } from "./config.js";
import { readJson } from "./files.js";
import { askHost, isAddress, keepHost, keepKey, knownHost, serverKey } from "./host.js";
import { say, speak } from "./refusal.js";
import { send } from "./send.js";
import { notDone, done as told } from "./tell.js";
import { check } from "./tools.js";

/** @typedef {import("./host.js").Host} Host */
/** @typedef {import("./host.js").Ask} Ask */

// Whether the server is the one it should be: known already, or seen for the
// first time and accepted, at the terminal or by an interface that hands the
// fingerprint back (SEND_KEY). What stops a send is told.
/** @param {import("./paths.js").SitePaths} paths @param {Host} host @param {Ask} [ask] */
async function recognised(paths, host, ask) {
  const key = serverKey(paths, host.url);
  if (key.known) return true;
  const { name, line, fingerprint } = key;
  if (!line || !fingerprint) {
    notDone("send-failed");
    return false;
  }
  const accepted =
    process.env.SEND_KEY === fingerprint ||
    (ask && YES.test((await ask(say("send-ask-key", { host: name, fingerprint }))).trim()));
  if (!accepted) {
    notDone("send-key-unknown", { host: name, fingerprint });
    return false;
  }
  keepKey(paths, line);
  return true;
}
// Yes, in a language the engine speaks.
const YES = /^(y|yes|o|oui)$/i;

/** @param {{ paths: import("./paths.js").SitePaths, verbose: boolean, go?: boolean, ask?: Ask }} options
 * paths: the site's (./paths.js); go: send the site; without it, say what a
 * send would do, and do nothing; ask: how a question is put and answered, none
 * where nobody can answer */
async function publish({ paths, verbose, go = false, ask }) {
  speak(firstLanguage(paths));
  const { known, missing } = knownHost(paths);
  if (missing.length && !ask) {
    notDone("send-no-host", { missing: missing.join(", ") });
    return 1;
  }
  if (known.url && !isAddress(known.url)) {
    notDone("send-bad-address", { address: known.url });
    return 1;
  }
  // Built first: a text to correct is told before four questions, not after.
  if (!build(verbose, paths, true)) return 1;

  const asked = missing.length && ask ? await askHost(ask, known) : undefined;
  if (missing.length && !asked) {
    notDone("send-no-host", { missing: missing.join(", ") });
    return 1;
  }
  const host = asked?.host ?? /** @type {Host} */ ({ password: "", ...known });
  if (asked && !check("send", { paths, address: host.url })) return 2;
  if (!(await recognised(paths, host, ask))) return 1;

  // A host just given is looked at, never written to: what the folder holds is
  // shown before the first send removes it.
  const done = send(
    { ...host, verifyCertificate: true },
    { paths, verbose, dryRun: !go || asked !== undefined, progress: true },
  );
  if (asked && done.outcome === "planned") {
    keepHost(paths, asked.answers);
    told("send-kept");
  }
  if (done.outcome === "planned") {
    if (done.sent + done.removed === 0) told("send-nothing");
    else told("send-plan", { sent: done.sent, removed: done.removed });
    if (done.gone.length)
      told("send-plan-removed", { items: done.gone.map((file) => ({ shown: file, path: file })) });
    if (done.sent + done.removed) told("send-how");
    return 0;
  }
  if (done.outcome === "sent") {
    const { url } = readJson(paths.SITE);
    if (done.sent + done.removed === 0) told("send-nothing");
    else told("send-done", { url });
    return 0;
  }

  if (done.outcome === "other-site") notDone("send-other-site", { site: done.site });
  else if (done.outcome === "other-key") notDone("send-other-key");
  else if (done.outcome === "no-access") notDone("send-no-access");
  else notDone("send-failed");
  return 1;
}

export { publish };
