/* args.js — what the command line of `md2web` says, read as md2pdf reads its
 * own: node:util's parseArgs, loose (strict: false, tokens: true), so that
 * each wrong use is told in the engine's words, not Node's, and -h or
 * --version answer wherever they are. Options go anywhere, --name=value is
 * --name value, and -- ends the options: what follows is an argument, even
 * one that starts with a dash.
 *
 * → { asked }, the help or the version, which touch nothing; { wrong }, a
 * wrong use named by the id of its sentence (./help.js says it); or the
 * command to run with what it was given. Nothing is read from the disk and
 * nothing printed here. */

import { parseArgs } from "node:util";
import { EXAMPLES } from "./new-site.js";

const OPTIONS = /** @type {const} */ ({
  help: { type: "boolean", short: "h" },
  version: { type: "boolean" },
  json: { type: "boolean" },
  verbose: { type: "boolean" },
  port: { type: "string" },
  "ftp-port": { type: "string" },
  watch: { type: "boolean" },
  go: { type: "boolean" },
  from: { type: "string" },
  summary: { type: "boolean" },
  weights: { type: "string" },
  italic: { type: "boolean" },
  "no-italic": { type: "boolean" },
});

// The options that take one of a few values, and which: any other is a wrong
// use, told with the possible ones.
/** @type {Record<string, string[]>} */
const CHOICES = { from: Object.keys(EXAMPLES) };

// The options that take a port.
const PORTS = ["port", "ftp-port"];

// The options every command takes. --help and --version are asked, not given.
const EVERY_COMMAND = ["json", "verbose"];

// The commands, and what each takes besides: its own options, and an argument
// (the folder a copy or a new site goes in, the copy to restore, the font to
// add) with the id of the sentence that says it is missing. A command is one
// word, or two ("font add"). usage and help: the ids of its texts (./help.js).
// `unquoted`: for an argument that is a name, the id of the sentence for the
// words that follow it, which say to put the whole name in quotes.
/** @typedef {{ options: string[], usage: string, help: string, argument?: "folder" | "file" | "font", missing?: string, unquoted?: string }} Command */
/** @type {Record<string, Command>} */
const COMMANDS = {
  new: {
    options: ["from"],
    argument: "folder",
    missing: "no-site-folder",
    usage: "usage-new",
    help: "help-new",
  },
  build: { options: [], usage: "usage-build", help: "help-build" },
  check: { options: ["summary"], usage: "usage-check", help: "help-check" },
  preview: { options: ["port", "watch"], usage: "usage-preview", help: "help-preview" },
  stop: { options: [], usage: "usage-stop", help: "help-stop" },
  status: { options: [], usage: "usage-status", help: "help-status" },
  rehearse: { options: ["port", "ftp-port"], usage: "usage-rehearse", help: "help-rehearse" },
  send: { options: ["go"], usage: "usage-send", help: "help-send" },
  copy: {
    options: [],
    argument: "folder",
    missing: "no-folder",
    usage: "usage-copy",
    help: "help-copy",
  },
  restore: {
    options: [],
    argument: "file",
    missing: "no-file",
    usage: "usage-restore",
    help: "help-restore",
  },
  "font add": {
    options: ["weights", "italic", "no-italic"],
    argument: "font",
    missing: "no-font",
    unquoted: "font-unquoted",
    usage: "usage-font-add",
    help: "help-font-add",
  },
};

/** @typedef {{ asked: "help", command?: string } | { asked: "version" }} Asked */
/** @typedef {{ wrong: string, argument?: string, value?: string, known?: string, command?: string }} Wrong */
/** @typedef {{ command: string, json: boolean, verbose: boolean, port?: string, ftpPort?: string, go: boolean, watching: boolean, from?: string, summary: boolean, folder?: string, file?: string, font?: string, weights?: number[], italic?: boolean }} Run */

// What an option is, "boolean" or "string": undefined for a name that is none.
/** @param {string} name */
const typeOf = (name) => (Object.hasOwn(OPTIONS, name) ? OPTIONS[name].type : undefined);

// An option that takes a value and has none: the next argument is another
// option, or there is none, or it is --port=.
/** @param {string | undefined} value */
const hasNoValue = (value) => value === undefined || value === "" || value.startsWith("-");

// The weights of --weights: whole numbers from 1 to 1000, the range CSS reads,
// separated by commas (300,700). Undefined for anything else.
const WEIGHT_LIST = /^\d+(?:,\d+)*$/;
/** @param {string} value @returns {number[] | undefined} */
function weightsOf(value) {
  if (!WEIGHT_LIST.test(value)) return undefined;
  const weights = value.split(",").map(Number);
  return weights.every((weight) => weight >= 1 && weight <= 1000) ? weights : undefined;
}

// A port: a whole number a machine has, 0 being any free one.
/** @param {string} value */
const isPort = (value) => /^\d{1,5}$/.test(value) && Number(value) <= 65535;

/** @param {string[]} args the command line, without node and the script @returns {Asked | Wrong | Run} */
function parseArguments(args) {
  const { tokens } = parseArgs({
    args,
    options: OPTIONS,
    allowPositionals: true,
    strict: false,
    tokens: true,
  });
  const given = tokens.filter((token) => token.kind === "option");
  const words = tokens.flatMap((token) => (token.kind === "positional" ? [token.value] : []));
  const [first, second] = words;
  // A command is one word or two ("font add"), the two tried first; what
  // follows it is its argument.
  const both = second === undefined ? undefined : `${first} ${second}`;
  const isCommand = (/** @type {string | undefined} */ name) =>
    name !== undefined && Object.hasOwn(COMMANDS, name);
  const command = [both, first].find(isCommand);
  const more = words.slice(command !== undefined && command === both ? 2 : 1);

  if (given.some(({ name }) => name === "help")) return { asked: "help", command };
  if (given.some(({ name }) => name === "version")) return { asked: "version" };

  // An option that is no one's, or a switch given a value (--json=yes).
  for (const { name, rawName, value, inlineValue } of given) {
    const type = typeOf(name);
    if (!type || (type === "boolean" && inlineValue)) {
      const argument = inlineValue ? `${rawName}=${value}` : rawName;
      return { wrong: "unknown-option", argument, command };
    }
  }
  if (first === undefined) return { wrong: "no-command" };
  if (command === undefined) return { wrong: "unknown-command", argument: first };

  const { options, argument, missing, unquoted } = COMMANDS[command];
  /** @type {Record<string, string | true>} */
  const asked = {};
  for (const { name, rawName, value } of given) {
    if (!EVERY_COMMAND.includes(name) && !options.includes(name))
      return { wrong: "option-not-of-command", argument: rawName, command };
    if (typeOf(name) === "boolean") {
      asked[name] = true;
      continue;
    }
    if (value === undefined || hasNoValue(value))
      return { wrong: "option-no-value", argument: rawName, command };
    if (asked[name] !== undefined) return { wrong: "option-twice", argument: rawName, command };
    const known = CHOICES[name];
    if (known && !known.includes(value))
      return {
        wrong: "option-bad-value",
        argument: rawName,
        value,
        known: known.join(", "),
        command,
      };
    if (PORTS.includes(name) && !isPort(value))
      return { wrong: "option-bad-port", argument: rawName, value, command };
    asked[name] = value;
  }

  if (asked.italic && asked["no-italic"]) return { wrong: "options-italic-both", command };
  const weights = typeof asked.weights === "string" ? weightsOf(asked.weights) : undefined;
  if (typeof asked.weights === "string" && !weights)
    return { wrong: "option-bad-weights", argument: "--weights", value: asked.weights, command };

  // The argument a command works on, and nothing more.
  if (argument && more.length === 0) return { wrong: String(missing), command };
  const unexpected = more[argument ? 1 : 0];
  if (unexpected !== undefined && unquoted)
    return { wrong: unquoted, argument: more.join(" "), command };
  if (unexpected !== undefined)
    return { wrong: "unexpected-argument", argument: unexpected, command };
  return {
    command,
    json: asked.json === true,
    verbose: asked.verbose === true,
    port: typeof asked.port === "string" ? asked.port : undefined,
    ftpPort: typeof asked["ftp-port"] === "string" ? asked["ftp-port"] : undefined,
    go: asked.go === true,
    watching: asked.watch === true,
    from: typeof asked.from === "string" ? asked.from : undefined,
    summary: asked.summary === true,
    folder: argument === "folder" ? more[0] : undefined,
    file: argument === "file" ? more[0] : undefined,
    font: argument === "font" ? more[0] : undefined,
    weights,
    italic: asked.italic ? true : asked["no-italic"] ? false : undefined,
  };
}

export { COMMANDS, parseArguments };
