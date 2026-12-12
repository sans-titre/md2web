/* running.js — whether a process the site's .cache/ names still runs. The file
 * alone is not trusted: a machine restarted, or a process killed, leaves it
 * behind, and the number may now be another program's. */

import fs from "node:fs";

// A process of this user that lives: signal 0 sends nothing, it only asks. A
// number held by another user's process is not ours.
/** @param {number} pid */
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// Whether the process runs `script`: Linux says what each process runs. Where
// there is no /proc nothing can be told, and it is taken for it.
/** @param {number} pid @param {string} script a file's name */
function runs(pid, script) {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(script);
  } catch {
    return !fs.existsSync("/proc");
  }
}

export { alive, runs };
