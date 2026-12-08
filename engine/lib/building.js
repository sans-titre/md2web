/* building.js — the site built and nothing else, what whoever writes it asks
 * for with "build" (`make build` today): the site's build.js, or the engine's
 * when it has none (./action.js), as lenient as a preview, which lists a
 * translation missing and the drafts where a send refuses them. What the
 * build says of its own progress is shown, as `make build` shows it, since
 * this is the designer's and the developer's command.
 *
 * → 0 built, 1 not done: the build stopped (a refusal, or the engine's own
 * error). */

import { build } from "./action.js";
import { firstLanguage } from "./config.js";
import { speak } from "./refusal.js";
import { done } from "./tell.js";

/** @param {{ paths: import("./paths.js").SitePaths, verbose: boolean }} options paths: the site's (./paths.js) */
function building({ paths, verbose }) {
  speak(firstLanguage(paths));
  if (!build(verbose, paths, false, true)) return 1;
  done("build-done");
  return 0;
}

export { building };
