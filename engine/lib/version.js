/* version.js — which engine this is, for `md2web --version`.
 *
 * Installed, the package says it: it writes its version in a file beside its
 * engine (./paths.js, PACKAGE_VERSION), read first, no git being on the
 * machine to ask. Otherwise git does. A site holds the engine as a subtree of
 * md2web (docs/architecture.md): the same files, so the same git tree, in
 * md2web and in every site that holds this engine, whatever each repository's
 * own history. The short hash of that tree, `git rev-parse --short HEAD:engine`,
 * is the id: two sites with the same one run the same engine. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { PACKAGE_VERSION } from "./paths.js";

// What the id is when nothing can say: no package file, no git on the
// machine, or a folder that is not a repository holding an engine/.
const DEVELOPMENT = "development";

const SHORT_HASH = /^[0-9a-f]+$/;

// The version the package wrote, or "": a file that is not there, or empty.
/** @param {string} file */
function packaged(file) {
  try {
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    return "";
  }
}

// The id of the engine that runs. folder: the site's, where git is asked;
// env: the process's by default; shipped: the package's file, by default its
// own. The last two are handed over by a test.
/** @param {string} folder @param {NodeJS.ProcessEnv} [env] @param {string} [shipped] @returns {string} */
function engineId(folder, env = process.env, shipped = PACKAGE_VERSION) {
  const version = packaged(shipped);
  if (version) return version;
  const asked = spawnSync("git", ["rev-parse", "--short", "HEAD:engine"], {
    cwd: folder,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  const id = asked.status === 0 ? asked.stdout.trim() : "";
  return SHORT_HASH.test(id) ? id : DEVELOPMENT;
}

export { engineId };
