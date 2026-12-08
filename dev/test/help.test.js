import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { COMMANDS, parseArguments } from "../../engine/lib/args.js";
import { helpOutcome, wrongUseOutcome } from "../../engine/lib/help.js";
import { speak } from "../../engine/lib/refusal.js";

const text = ({ out, err }) => [...out, ...err].join("\n");
// What `md2web <args>` is told as a wrong use.
const wrongUse = (...args) => wrongUseOutcome(/** @type {any} */ (parseArguments(args)));
const COMMAND_NAMES = Object.keys(COMMANDS);

beforeEach(() => speak("en"));

describe("md2web --help", () => {
  test("the usage, each command on a line, the options, where to read more; on stdout", () => {
    const help = helpOutcome();
    assert.deepEqual([help.err, help.status], [[], 0]);
    const shown = text(help);
    assert.match(shown, /^Usage: md2web <command> \[options\]\n/);
    for (const name of COMMAND_NAMES)
      assert.match(shown, new RegExp(`^  ${name} {2,}\\S`, "m"), name);
    for (const option of ["--json", "--verbose", "-h, --help", "--version", "--  "])
      assert.ok(shown.includes(`  ${option}`), option);
    assert.match(shown, /\nMore: md2web <command> --help$/);
  });

  test("a name that is no command is the same help", () => {
    assert.deepEqual(helpOutcome("builds"), helpOutcome());
  });

  test("in French, as the system speaks it", () => {
    speak("fr");
    const shown = text(helpOutcome());
    assert.match(shown, /^Usage : md2web <commande> \[options\]\n/);
    assert.match(shown, /\nCommandes :\n/);
    assert.match(shown, /\nPlus : md2web <commande> --help$/);
  });

  test("in English for a language no catalog has", () => {
    const english = helpOutcome();
    speak("xx");
    assert.deepEqual(helpOutcome(), english);
  });
});

describe("md2web <command> --help", () => {
  for (const [name, { options, argument }] of Object.entries(COMMANDS)) {
    test(`${name}: its usage, what it does, its options and the common ones`, () => {
      const help = helpOutcome(name);
      assert.deepEqual([help.err, help.status], [[], 0]);
      const shown = text(help);
      assert.match(shown, new RegExp(`^Usage: md2web ${name} \\[options\\]`));
      if (argument) assert.match(shown.split("\n")[0], /<\w+(\.zip)?>$/);
      for (const option of [...options, "json", "verbose"])
        assert.match(shown, new RegExp(`^ {2}--${option}\\b`, "m"), option);
      assert.match(shown, /^ {2}-h, --help /m);
      // No option it does not take, and no hole left unfilled.
      for (const other of ["port", "ftp-port", "watch", "go", "from", "summary"])
        if (!options.includes(other))
          assert.doesNotMatch(shown, new RegExp(`^ {2}--${other}\\b`, "m"), other);
      assert.doesNotMatch(shown, /\{\{/);
    });

    test(`${name}: in French`, () => {
      speak("fr");
      const shown = text(helpOutcome(name));
      assert.match(shown, new RegExp(`^Usage : md2web ${name} \\[options\\]`));
      assert.match(shown, /\nOptions :\n/);
      assert.doesNotMatch(shown, /\{\{/);
    });
  }
});

describe("md2web font add --help", () => {
  test("what it fetches and keeps, and how a name of several words is written", () => {
    const shown = text(helpOutcome("font add"));
    assert.match(shown, /^Usage: md2web font add \[options\] <name>\n/);
    assert.match(shown, /Fontsource/);
    assert.match(shown, /theme\/fonts\//);
    assert.match(shown, /"Source Serif 4"/);
  });

  test("the address, the list at a terminal and the options that answer it", () => {
    const shown = text(helpOutcome("font add"));
    assert.match(shown, /address\nfonts\.google\.com gives, in quotes/);
    assert.match(shown, /a name alone lists the variants/);
    assert.match(shown, /^ {2}--weights <list> {4}the weights to keep, such as 300,700/m);
    assert.match(shown, /^ {2}--italic /m);
    assert.match(shown, /^ {2}--no-italic /m);
  });

  test("in French", () => {
    speak("fr");
    const shown = text(helpOutcome("font add"));
    assert.match(shown, /^Usage : md2web font add \[options\] <nom>\n/);
    assert.match(shown, /"Source Serif 4"/);
  });
});

describe("md2web send --help", () => {
  // The safe send is the one with no option: the help says so, plainly.
  test("without --go, nothing is sent; --dry-run is no option", () => {
    const shown = text(helpOutcome("send"));
    assert.match(shown, /Nothing is\s+sent unless --go is given\./);
    assert.match(shown, /^ {2}--go {2,}really sends the site; without it, nothing is sent$/m);
    assert.doesNotMatch(shown, /dry-run/);
  });

  test("in French", () => {
    speak("fr");
    const shown = text(helpOutcome("send"));
    assert.match(shown, /Rien n'est envoyé tant que --go n'est pas donné\./);
    assert.match(shown, /^ {2}--go {2,}envoie vraiment le site ; sans lui, rien n'est envoyé$/m);
  });
});

describe("a wrong use", () => {
  test("one sentence, then the usage, on stderr, exit status 2", () => {
    const wrong = wrongUse("send", "--port", "8000");
    assert.deepEqual(wrong.out, []);
    assert.equal(wrong.status, 2);
    assert.deepEqual(wrong.err, [
      '"--port" is not an option of md2web send.',
      "Usage: md2web send [options]",
    ]);
  });

  /** @type {[args: string[], sentence: RegExp, usage: RegExp][]} */
  const CASES = [
    [["builds"], /^"builds" is not a command of md2web\.$/, /^Usage: md2web <command> /],
    [["--nope"], /^"--nope" is not an option of md2web\.$/, /^Usage: md2web <command> /],
    [["stop", "--nope"], /^"--nope" is not an option of md2web\.$/, /^Usage: md2web stop /],
    [
      ["preview", "--watch=1"],
      /^"--watch=1" is not an option of md2web\.$/,
      /^Usage: md2web preview /,
    ],
    [["stop", "--watch"], /^"--watch" is not an option of md2web stop\.$/, /^Usage: md2web stop /],
    [["preview", "--port"], /^"--port" needs a value after it\.$/, /^Usage: md2web preview /],
    [["preview", "--port=1", "--port=2"], /^"--port" is given twice\.$/, /^Usage: md2web preview /],
    [["status", "now"], /^md2web status does not take "now"\.$/, /^Usage: md2web status /],
    [["copy"], /^No folder given: /, /^Usage: md2web copy \[options\] <folder>$/],
    [
      ["new"],
      /^No folder given: md2web new makes the site in a folder\.$/,
      /^Usage: md2web new \[options\] <folder>$/,
    ],
    [
      ["new", "site", "--from", "pink"],
      /^"pink" is not a value of --from\. Possible: blank, linden, quattro\.$/,
      /^Usage: md2web new /,
    ],
    [
      ["build", "--summary"],
      /^"--summary" is not an option of md2web build\.$/,
      /^Usage: md2web build /,
    ],
    [["restore"], /^No file given: /, /^Usage: md2web restore \[options\] <file\.zip>$/],
    [
      ["font", "add"],
      /^No font given: md2web font add fetches a font by its name\.$/,
      /^Usage: md2web font add \[options\] <name>$/,
    ],
    [
      ["font", "add", "Source", "Serif"],
      /^A name of several words goes in quotes: md2web font add "Source Serif"\.$/,
      /^Usage: md2web font add /,
    ],
    [["font"], /^"font" is not a command of md2web\.$/, /^Usage: md2web <command> /],
    [
      ["font", "add", "Inter", "--weights", "heavy"],
      /^"heavy" is not a list of weights for --weights: write whole numbers from 1 to 1000/,
      /^Usage: md2web font add /,
    ],
    [
      ["font", "add", "Inter", "--italic", "--no-italic"],
      /^--italic and --no-italic cannot be given together: choose one\.$/,
      /^Usage: md2web font add /,
    ],
  ];
  for (const [args, sentence, usage] of CASES) {
    test(args.join(" "), () => {
      const [first, second] = wrongUse(...args).err;
      assert.match(first, sentence);
      assert.match(second, usage);
    });
  }

  test("a command alone: the usage and the commands, no sentence", () => {
    const wrong = wrongUse();
    assert.equal(wrong.status, 2);
    assert.deepEqual(wrong.out, []);
    const shown = text(wrong);
    assert.match(shown, /^Usage: md2web <command> \[options\]\n\nCommands:\n/);
    for (const name of COMMAND_NAMES) assert.match(shown, new RegExp(`^  ${name} `, "m"), name);
    assert.match(shown, /\nMore: md2web <command> --help$/);
  });

  test("in French, as the system speaks it", () => {
    speak("fr");
    assert.deepEqual(wrongUse("send", "--port", "8000").err, [
      "« --port » n'est pas une option de md2web send.",
      "Usage : md2web send [options]",
    ]);
    assert.deepEqual(wrongUse("copy").err, [
      "Aucun dossier donné : md2web copy garde la copie dans un dossier.",
      "Usage : md2web copy [options] <dossier>",
    ]);
    assert.deepEqual(wrongUse("new", "site", "--from", "pink").err, [
      "« pink » n'est pas une valeur de --from. Possibles : blank, linden, quattro.",
      "Usage : md2web new [options] <dossier>",
    ]);
    assert.match(wrongUse("new").err[0], /^Aucun dossier donné : md2web new /);
    assert.deepEqual(wrongUse("font", "add").err, [
      "Aucune police donnée : md2web font add récupère une police par son nom.",
      "Usage : md2web font add [options] <nom>",
    ]);
    assert.equal(
      wrongUse("font", "add", "Source", "Serif").err[0],
      'Un nom de plusieurs mots s\'écrit entre guillemets : md2web font add "Source Serif".',
    );
    assert.match(wrongUse("builds").err[0], /^« builds » n'est pas une commande de md2web\.$/);
  });

  test("every sentence a wrong use can be is in both catalogs", () => {
    const uses = [
      ["builds"],
      ["--nope"],
      ["stop", "--watch"],
      ["preview", "--port"],
      ["preview", "--port=1", "--port=2"],
      ["stop", "now"],
      ["copy"],
      ["restore"],
      ["new"],
      ["new", "site", "--from", "pink"],
      ["font", "add"],
      ["font", "add", "Source", "Serif"],
      ["font", "add", "Inter", "--weights", "heavy"],
      ["font", "add", "Inter", "--italic", "--no-italic"],
      ["font"],
    ];
    for (const lang of ["en", "fr"]) {
      speak(lang);
      for (const args of uses) assert.doesNotMatch(text(wrongUse(...args)), /\{\{/, args.join(" "));
    }
  });
});
