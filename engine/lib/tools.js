/* tools.js — what each command of the CLI needs on the machine, looked for
 * before the command runs: a command that stops on a missing tool has done
 * nothing, so nothing is left half done, and whoever runs it is told in one
 * line which tools to install. In the build image every one is there, so the
 * check costs nothing in Docker; on a machine without Docker (NATIVE=1,
 * docs/interface.md) it is what says what is missing.
 *
 * The tools are looked for on PATH with Node's own fs, no shell: nothing is
 * run to find out. Node itself must be recent enough for the recursive
 * fs.watch of ./watch.js, which is reliable on Linux from this major. */

import fs from "node:fs";
import path from "node:path";
import { firstLanguage } from "./config.js";
import { isCheckout } from "./paths.js";
import { speak } from "./refusal.js";
import { notDone } from "./tell.js";

const NODE_MAJOR = 22;
// How Node's absence is named in the line a client reads.
const NODE_NAME = `node ${NODE_MAJOR}+`;

// What the build needs: images are resized by vips and encoded by avifenc, a
// video's preview is fetched with curl (./images.js, ./video.js).
const BUILD = ["vips", "vipsheader", "vipsthumbnail", "avifenc", "curl"];

// What a command needs besides Node. A command not named needs nothing. check
// asks the W3C's validator, vnu, which runs on Java: the build image has both
// (engine/docker/Dockerfile.build); the package carries vnu and recommends Java,
// so a machine installed without it is told java is missing.
const NEEDS = {
  build: BUILD,
  check: ["vnu", "java"],
  preview: BUILD,
  rehearse: [...BUILD, "lftp"],
  send: [...BUILD, "lftp"],
  copy: ["bsdtar"],
  restore: ["bsdtar"],
};

// The commands that need nothing, not even Node's version: they only look at
// the preview or stop it, and must answer on a machine that is not ready.
const NOTHING = ["stop", "status"];

// The commands that make a site, which does not exist yet: what they tell is
// in the language the system speaks, as help is, not in a site's first.
const NO_SITE = ["new"];

// In md2web's checkout, new makes the site's own repository and brings the
// engine in by git subtree; installed, it only copies an example (./new-site.js).
const GIT = ["git"];

// sftp is lftp delegating to ssh, which takes a password only from a terminal,
// hence sshpass (engine/docker/Dockerfile.build); the two others are the
// server's key (./host.js).
const SFTP = ["ssh", "ssh-keygen", "ssh-keyscan", "sshpass"];

// The tools `command` needs. address: where it sends, when it sends;
// checkout: whether the engine is md2web's checkout, which the machine says by
// default.
/** @param {string} command @param {{ address?: string, checkout?: boolean }} [options] @returns {string[]} */
function needs(command, { address = "", checkout = isCheckout() } = {}) {
  const sends = ["rehearse", "send"].includes(command);
  return [
    ...(NEEDS[command] ?? []),
    ...(command === "new" && checkout ? GIT : []),
    ...(sends && address.toLowerCase().startsWith("sftp://") ? SFTP : []),
  ];
}

// A file that can be run, in one of the folders of `where` (PATH).
/** @param {string} tool @param {string} where */
function onPath(tool, where) {
  return where.split(path.delimiter).some((folder) => {
    if (!folder) return false;
    try {
      const file = path.join(folder, tool);
      fs.accessSync(file, fs.constants.X_OK);
      return fs.statSync(file).isFile();
    } catch {
      return false;
    }
  });
}

// What `command` needs and the machine lacks, in the order it is told: the
// tools, then Node when it is too old. → [] when the command can run.
// where: PATH; node: Node's version; address: where a send goes; checkout: see
// needs(). The last four are the machine's by default, handed over by a test.
/** @param {string} command @param {{ where?: string, node?: string, address?: string, checkout?: boolean }} [options] @returns {string[]} */
function missing(
  command,
  { where = process.env.PATH ?? "", node = process.versions.node, address, checkout } = {},
) {
  if (NOTHING.includes(command)) return [];
  const old = Number(node.split(".")[0]) < NODE_MAJOR;
  return [
    ...needs(command, { address, checkout }).filter((tool) => !onPath(tool, where)),
    ...(old ? [NODE_NAME] : []),
  ];
}

// Whether `command` can run; if it cannot, the line that says which tools are
// missing, in the site's language (tools-missing; the system's for a command
// that has no site), and nothing else.
// paths: the site's (./paths.js); address: where a send goes (./host.js).
/** @param {string} command @param {{ paths: import("./paths.js").SitePaths, address?: string }} options */
// The commands that read no site.json: new makes one, stop and status read
// the preview's state, check the built pages (and says when there are none).
const SITELESS = ["new", "stop", "status", "check"];

// A command that reads a site, typed in a folder that is none, is told so
// before anything runs, in the system's language, there being no site to
// read one from; then the tools it needs are looked for.
function check(command, { paths, address }) {
  if (!SITELESS.includes(command) && !fs.existsSync(paths.SITE)) {
    notDone("not-a-site", { folder: paths.ROOT });
    return false;
  }
  const absent = missing(command, { address });
  if (absent.length) {
    if (!NO_SITE.includes(command)) speak(firstLanguage(paths));
    notDone("tools-missing", { tools: absent.join(", ") });
  }
  return absent.length === 0;
}

export { check, missing, needs };
