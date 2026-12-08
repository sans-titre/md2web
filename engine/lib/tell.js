/* tell.js — what whoever writes the site is told, the one place it is
 * written: as sentences, for a person, or as JSON lines, for an interface
 * (docs/interface-output.md).
 *
 * As sentences, what it prints is what it always printed: a progress or an
 * end on stdout, an end that says the action was not done on stderr, a
 * warning on stderr after "⚠", a refusal on stderr after a blank line.
 *
 * As JSON (--json, on the CLI and on build.js), one object per line on
 * stdout, as it happens:
 *
 *   { "format": 0, "type": "refusal", "id": "year-format",
 *     "file": "content/projects/night-lines.md", "line": 5,
 *     "values": { "value": "soon" }, "text": "…" }
 *
 * type: progress, warning, refusal, done; id: the message's id in
 * engine/messages/; file and line when there is a where; values: the holes
 * of the sentence; text: the sentence, in the site's first language. A list
 * is one line per item. format 0 promises nothing yet. The developer's
 * progress (note) is left out, and what breaks (a theme, site.json) stays a
 * plain Error on stderr, in both. */

import { telling } from "./refusal.js";

const FORMAT = 0;

let JSON_LINES = false;
/** @param {{ json: boolean }} as */
function tellAs({ json }) {
  JSON_LINES = json;
}
const tellsJson = () => JSON_LINES;

/** @param {string} type @param {import("./refusal.js").Told[]} told */
function lines(type, told) {
  for (const one of told)
    process.stdout.write(`${JSON.stringify({ format: FORMAT, type, ...one })}\n`);
}

/** @param {string} type @param {(text: string) => void} print @param {string} id @param {Record<string, unknown>} values */
function tell(type, print, id, values) {
  const { text, told } = telling(id, values);
  if (JSON_LINES) lines(type, told);
  else print(text);
}

// Something starts, that one waits for: the build, the connection.
/** @param {string} id @param {Record<string, unknown>} [values] */
const progress = (id, values = {}) => tell("progress", console.log, id, values);

// The build goes on, and says what it will not do as it is: a draft, a
// translation missing.
/** @param {string} id @param {Record<string, unknown>} [values] */
const warn = (id, values = {}) =>
  tell("warning", (text) => console.warn(`  ⚠ ${text}`), id, values);

// What the action ends with, when it was done; notDone, when it was not. In
// JSON both are "done": the exit status says which (docs/interface.md).
/** @param {string} id @param {Record<string, unknown>} [values] */
const done = (id, values = {}) => tell("done", console.log, id, values);
/** @param {string} id @param {Record<string, unknown>} [values] */
const notDone = (id, values = {}) => tell("done", console.error, id, values);

// The refusal that stopped the build, every thing it tells.
/** @param {import("./refusal.js").Refusal} refusal */
function refused(refusal) {
  if (JSON_LINES) lines("refusal", refusal.told);
  else console.error(`\n${refusal.message}`);
}

// A line of the developer's progress ("✓ llms.txt"): never in JSON.
/** @param {string} text */
function note(text) {
  if (!JSON_LINES) console.log(text);
}

// Where a tool's stdout goes: nowhere, or with verbose the terminal; stderr
// when stdout is the JSON stream, which it would break.
/** @param {boolean} verbose @returns {"ignore" | "inherit" | 2} */
const toolOutput = (verbose) => (!verbose ? "ignore" : JSON_LINES ? 2 : "inherit");

export { done, notDone, note, progress, refused, tellAs, tellsJson, toolOutput, warn };
