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
 * → 0 online, 1 not done: the build stopped (a refusal, or the engine's own
 * error), the host is not said, or the site was not sent. */

import { build } from "./action.js";
import { firstLanguage } from "./config.js";
import { readJson } from "./files.js";
import { speak } from "./refusal.js";
import { send } from "./send.js";
import { notDone, done as told } from "./tell.js";

// Where the site goes. Whoever calls hands it over in the environment (make
// reads it from deploy/), so that no credential is ever on a command line.
// The host's certificate is always checked: only the local server's is not
// (./preview.js). → the host, or null once what is missing is told.
function host() {
  const { SEND_URL, SEND_TARGET, SEND_USER, SEND_PASSWORD } = process.env;
  if (!SEND_URL || !SEND_TARGET || !SEND_USER) {
    const missing = Object.entries({ SEND_URL, SEND_TARGET, SEND_USER })
      .filter(([, given]) => !given)
      .map(([name]) => name);
    notDone("send-no-host", { missing: missing.join(", ") });
    return null;
  }
  return {
    url: SEND_URL,
    target: SEND_TARGET,
    user: SEND_USER,
    password: SEND_PASSWORD ?? "",
    verifyCertificate: true,
  };
}

/** @param {{ paths: import("./paths.js").SitePaths, verbose: boolean, go?: boolean }} options
 * paths: the site's (./paths.js); go: send the site; without it, say what a
 * send would do, and do nothing */
function publish({ paths, verbose, go = false }) {
  speak(firstLanguage(paths));
  const to = host();
  if (!to) return 1;
  if (!build(verbose, paths, true)) return 1;

  const done = send(to, { paths, verbose, dryRun: !go, progress: true });
  if (done.outcome === "planned") {
    if (done.sent + done.removed === 0) told("send-nothing");
    else told("send-plan", { sent: done.sent, removed: done.removed });
    if (done.gone.length)
      told("send-plan-removed", { items: done.gone.map((file) => ({ shown: file, path: file })) });
    return 0;
  }
  if (done.outcome === "sent") {
    const { url } = readJson(paths.SITE);
    if (done.sent + done.removed === 0) told("send-nothing");
    else told("send-done", { url });
    return 0;
  }

  if (done.outcome === "other-site") notDone("send-other-site", { site: done.site });
  else if (done.outcome === "no-access") notDone("send-no-access");
  else notDone("send-failed");
  return 1;
}

export { publish };
