/*
 * engine/index.js — what a site's build.js requires: prepare(), whose four
 * steps build the site as theme/theme.json and content/ say it.
 */

import { DesignerError } from "./lib/designer.js";
import { Refusal } from "./lib/refusal.js";
import { prepare } from "./lib/site.js";
import { refused } from "./lib/tell.js";

// A refusal is for whoever wrote the text: its sentence alone, no stack, or
// its data with --json (./lib/tell.js). A designer's error (the theme,
// site.json, build.js) is its sentence alone too, on stderr; Node's stack
// with --verbose, for whoever wants to see where in the engine. Any other
// error is the engine's own, and keeps Node's report, stack included.
const VERBOSE = process.argv.includes("--verbose");
process.on("uncaughtException", (error) => {
  if (error instanceof Refusal) refused(error);
  else if (error instanceof DesignerError) console.error(VERBOSE ? error : `\n${error.message}`);
  else console.error(error);
  process.exit(1);
});

export { prepare };
