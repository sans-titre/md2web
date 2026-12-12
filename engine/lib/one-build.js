/* one-build.js — one build of a site at a time: two would empty and fill the
 * same public/ together, "build" typed while a preview that watches
 * (./preview.js) builds a save. The second waits for the first and says so, as
 * Cargo does: nothing is lost, neither what was asked nor the save.
 *
 * The build that runs is .cache/building, its pid, removed when its process
 * ends; a build that was killed leaves it, and the next one takes its place
 * (./running.js). */

import fs from "node:fs";
import { alive, runs } from "./running.js";
import { warn } from "./tell.js";

// Every build is a process running a build.js, the site's own or the
// engine's (./action.js).
const SCRIPT = "build.js";

// How often the build that waits looks again, and how long a file may stay
// empty, its pid not written yet, in milliseconds.
const POLL = 100;
const WRITING = 1000;

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Whether the build `file` names is another one, and still runs.
/** @param {string} file */
function held(file) {
  try {
    const pid = Number(fs.readFileSync(file, "utf8"));
    if (!pid) return Date.now() - fs.statSync(file).mtimeMs < WRITING;
    return pid !== process.pid && alive(pid) && runs(pid, SCRIPT);
  } catch {
    return false; // gone since
  }
}

// → once no other build of the site runs, this one being the one that does.
/** @param {import("./paths.js").SitePaths} paths */
function oneBuild({ CACHE, BUILDING }) {
  fs.mkdirSync(CACHE, { recursive: true });
  let told = false;
  for (;;) {
    try {
      fs.writeFileSync(BUILDING, String(process.pid), { flag: "wx" });
      break;
    } catch (error) {
      if (/** @type {NodeJS.ErrnoException} */ (error).code !== "EEXIST") throw error;
    }
    if (!held(BUILDING)) {
      fs.rmSync(BUILDING, { force: true });
      continue;
    }
    if (!told) warn("build-waiting");
    told = true;
    pause(POLL);
  }
  process.once("exit", () => fs.rmSync(BUILDING, { force: true }));
}

export { oneBuild };
