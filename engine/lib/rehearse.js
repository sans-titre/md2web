/* rehearse.js — the site built, then sent to the local Apache the way a host
 * gets it (./send.js), to prove a send before a real one: what is rehearsed
 * here is what goes out, address aside. It is the developer's, not the
 * client's preview (./preview.js, served by the CLI itself). engine/make/
 * deploy.mk starts that Apache (`make deploy local`): a container cannot
 * start another.
 *
 * What it prints is for whoever writes the site, as is: the address once the
 * site is up, the refusals of the build, its warnings. The build's progress and
 * lftp's transcript are the developer's: shown with verbose only.
 *
 * → 0 shown, 1 not done: the build stopped (a refusal, or the engine's own
 * error), or the local server did not take the site. */

import { build } from "./action.js";
import { firstLanguage } from "./config.js";
import { speak } from "./refusal.js";
import { send } from "./send.js";
import { notDone, done as told } from "./tell.js";

// The local server's own login, the one engine/docker/apache sets up, and its
// web root. Its certificate is self-signed, so it is not verified.
const localServer = (ftpPort) => ({
  url: `ftp://localhost:${ftpPort}`,
  user: "deploy",
  password: "deploy",
  target: "/",
  verifyCertificate: false,
});

/** @param {{ paths: import("./paths.js").SitePaths, port?: string, ftpPort?: string, verbose: boolean }} options
 * port: where the local Apache answers; ftpPort: where its FTP server does */
function rehearse({ paths, port = "8001", ftpPort = "2121", verbose }) {
  speak(firstLanguage(paths));
  if (!build(verbose, paths)) return 1;

  const done = send(localServer(ftpPort), { paths, verbose });
  if (done.outcome === "other-site") {
    notDone("send-other-site", { site: done.site });
    return 1;
  }
  if (done.outcome !== "sent") {
    notDone("rehearsal-not-sent");
    return 1;
  }

  told("rehearsal-ready", { url: `http://localhost:${port}` });
  return 0;
}

export { rehearse };
