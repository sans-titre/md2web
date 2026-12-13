/* cli.js — the engine's one door: an interface calls it, make too.
 *
 *   node engine/cli.js new <folder> [--from blank|linden|quattro]
 *   node engine/cli.js build                             the site, as make build does
 *   node engine/cli.js check [--summary]                 the built pages, W3C's validator
 *   node engine/cli.js preview [--port 8000] [--watch]
 *   node engine/cli.js stop
 *   node engine/cli.js status
 *   node engine/cli.js rehearse [--port 8001] [--ftp-port 2121]
 *   node engine/cli.js send [--go]                       without --go, says what it would send
 *   node engine/cli.js copy <folder>                     the content, as a .zip
 *   node engine/cli.js restore <file.zip>                the content, from one
 *   node engine/cli.js font add <name|address> [--weights 300,700] [--italic|--no-italic]
 *                                                        a free font, once, into theme/fonts/
 *
 * On any command: --json, --verbose. Options go anywhere, --name=value is
 * --name value, -- ends them (lib/args.js). -h or --help says how it is used
 * and --version which engine it is, wherever they are, and touch nothing; a
 * wrong use is one sentence then the usage, on stderr, exit status 2 (as
 * md2pdf), in the language the system speaks (lib/help.js).
 *
 * What it prints is for whoever writes the site; --verbose adds what the tools
 * print, for a developer (docs/interface.md). --json, on any command, prints
 * the same as JSON lines, for an interface (docs/interface-output.md). Before
 * a command runs, the tools it needs are looked for (lib/tools.js): one
 * missing stops it with a line that names them. Exit status: 0 done, 1 not
 * done, 2 wrong use or a tool missing. */

import { parseArguments } from "./lib/args.js";
import { terminalAsk } from "./lib/ask.js";
import { building } from "./lib/building.js";
import { copy, restore } from "./lib/copy.js";
import { fontAdd } from "./lib/font-add.js";
import { helpOutcome, wrongUseOutcome } from "./lib/help.js";
import { knownHost } from "./lib/host.js";
import { systemLanguage } from "./lib/language.js";
import { newSite } from "./lib/new-site.js";
import { sitePaths } from "./lib/paths.js";
import { preview, status, stop } from "./lib/preview.js";
import { publish } from "./lib/publish.js";
import { speak } from "./lib/refusal.js";
import { rehearse } from "./lib/rehearse.js";
import { tellAs } from "./lib/tell.js";
import { check } from "./lib/tools.js";
import { validate } from "./lib/validate.js";
import { engineId } from "./lib/version.js";

// What each command does; the commands themselves are named in lib/args.js.
const ACTIONS = {
  new: newSite,
  build: building,
  check: validate,
  preview,
  stop,
  status,
  rehearse,
  send: publish,
  copy,
  restore,
  "font add": fontAdd,
};

// What a help, a version or a wrong use says: on stdout, or on stderr.
/** @param {{ out: string[], err: string[], status: number }} outcome */
function write({ out, err, status }) {
  if (out.length) process.stdout.write(`${out.join("\n")}\n`);
  if (err.length) process.stderr.write(`${err.join("\n")}\n`);
  return status;
}

// Help, the version and a wrong use are said in the system's language; an
// action says what it tells in the site's first (each speaks it itself).
speak(systemLanguage());
const parsed = parseArguments(process.argv.slice(2));
// The site is the folder the CLI is run from: read here, once.
const cwd = process.cwd();
if ("asked" in parsed) {
  process.exit(
    parsed.asked === "version"
      ? write({ out: [`md2web ${engineId(cwd)}`], err: [], status: 0 })
      : write(helpOutcome(parsed.command)),
  );
}
if ("wrong" in parsed) process.exit(write(wrongUseOutcome(parsed)));

const {
  command: name,
  json,
  verbose,
  port,
  ftpPort,
  go,
  watching,
  from,
  summary,
  folder,
  file,
  font,
  weights,
  italic,
} = parsed;
tellAs({ json });
// A question is put to a person at a terminal only: an interface reads the
// lines and gives its answers as options (docs/interface.md).
const ask = process.stdin.isTTY && !json ? terminalAsk : undefined;
const paths = sitePaths(cwd);

// Where a send goes decides the tools it needs; when it is still to be asked,
// the send looks for them itself (lib/publish.js). The rehearsal's is the
// local server, which asks for nothing more.
const address = name === "send" ? knownHost(paths).known.url : undefined;
if (!check(name, { paths, address })) process.exit(2);

// A preview that watches answers once it stops: the rest, at once.
process.exit(
  await ACTIONS[/** @type {keyof typeof ACTIONS} */ (name)]({
    paths,
    port,
    ftpPort,
    verbose,
    go,
    watching,
    from,
    summary,
    folder,
    file,
    font,
    weights,
    italic,
    ask,
  }),
);
