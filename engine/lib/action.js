/* action.js — what every action of whoever writes the site starts with
 * (./preview.js, ./publish.js), and "build" ends with (./building.js): the
 * site built. The language they are answered in is site.json's first
 * (./config.js). */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { progress, tellsJson } from "./tell.js";

// The build of a site that has none of its own: the same four steps, which a
// site's build.js writes when it has something to add (a "computed" value).
const ENGINE_BUILD = path.join(import.meta.dirname, "..", "build.js");

// → whether the site is built. One line says it starts, since it is the
// longest wait; its progress is a developer's, shown with verbose only; its
// stderr always gets through, since that is where a refusal and a warning go.
// send: built to be sent, "--send" to build.js (./site.js): what a preview
// lists, a send refuses. With JSON, "--json" to build.js too, and its stdout
// gets through as it is: its refusals and warnings, one line each (./tell.js).
// verbose: "--verbose" too, so a designer's error comes with its stack.
// shown: what the build says of itself, its progress, shown as well, for the
// one who asked for a build alone ("build"), as `make build` shows it.
// The site's own build.js runs when it has one, the engine's own when not, by
// the Node that runs the CLI, not a `node` of the PATH: the package's bundled
// one is the only Node a machine may have.
/** @param {boolean} verbose @param {import("./paths.js").SitePaths} paths the site's (./paths.js) @param {boolean} [send] @param {boolean} [shown] */
function build(verbose, { ROOT }, send = false, shown = false) {
  progress("build-start");
  const json = tellsJson();
  const own = path.join(ROOT, "build.js");
  const built = spawnSync(
    process.execPath,
    [
      fs.existsSync(own) ? "build.js" : ENGINE_BUILD,
      ...(send ? ["--send"] : []),
      ...(json ? ["--json"] : []),
      ...(verbose ? ["--verbose"] : []),
    ],
    {
      cwd: ROOT,
      stdio: ["ignore", verbose || json || shown ? "inherit" : "ignore", "inherit"],
    },
  );
  return built.status === 0;
}

export { build };
