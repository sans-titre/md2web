/* help.js — what `md2web` answers when it is asked how it is used, and when it
 * is used wrongly: help on stdout, a wrong use as one sentence then the usage
 * on stderr, as md2pdf does. Said in the language the system speaks
 * (./language.js), the catalog's English where it has no file: whoever reads
 * it is at the terminal. The caller sets that language (speak()); what an
 * action tells the client is the site's (docs/interface.md).
 *
 * → what to print and the exit status: { out, err, status }, lines. */

import { COMMANDS } from "./args.js";
import { say } from "./refusal.js";

/** @typedef {{ out: string[], err: string[], status: 0 | 2 }} Outcome */

// The usage of the whole command: the line, the commands, where to read more.
const generalUsage = () => [say("usage-general"), "", say("commands-list"), "", say("help-more")];

// `md2web --help`, or `md2web <command> --help` for a command that is one.
/** @param {string} [command] @returns {Outcome} */
function helpOutcome(command) {
  if (command === undefined || !Object.hasOwn(COMMANDS, command)) {
    const lines = [
      say("usage-general"),
      "",
      say("commands-list"),
      "",
      say("options-general"),
      "",
      say("help-more"),
    ];
    return { out: lines, err: [], status: 0 };
  }
  const { usage, help } = COMMANDS[command];
  return {
    out: [say(usage), "", say(help, { common: say("options-common") })],
    err: [],
    status: 0,
  };
}

// A wrong use: its sentence (none for a command alone, which only needs
// telling how it is used), then the usage of the command, or of the whole.
/** @param {{ wrong: string, argument?: string, value?: string, known?: string, command?: string }} use @returns {Outcome} */
function wrongUseOutcome({ wrong, argument, value, known, command }) {
  const sentence = wrong === "no-command" ? [] : [say(wrong, { argument, value, known, command })];
  const usage = command === undefined ? generalUsage() : [say(COMMANDS[command].usage)];
  return { out: [], err: [...sentence, ...usage], status: 2 };
}

export { helpOutcome, wrongUseOutcome };
