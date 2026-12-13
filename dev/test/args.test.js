import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { COMMANDS, parseArguments } from "../../engine/lib/args.js";

// What a command is given when it is given nothing but itself.
const NOTHING = {
  json: false,
  verbose: false,
  port: undefined,
  ftpPort: undefined,
  go: false,
  watching: false,
  from: undefined,
  summary: false,
  folder: undefined,
  file: undefined,
  font: undefined,
  weights: undefined,
  italic: undefined,
};
const run = (command, given = {}) => ({ command, ...NOTHING, ...given });

describe("a command and what it is given", () => {
  /** @type {[args: string[], read: object][]} */
  const CASES = [
    [["new", "../my-site"], run("new", { folder: "../my-site" })],
    [["new", "my-site", "--from", "quattro"], run("new", { folder: "my-site", from: "quattro" })],
    [["new", "--from=blank", "my-site"], run("new", { folder: "my-site", from: "blank" })],
    [["build"], run("build")],
    [["build", "--json", "--verbose"], run("build", { json: true, verbose: true })],
    [["check"], run("check")],
    [["check", "--summary"], run("check", { summary: true })],
    [["preview"], run("preview")],
    [["preview", "--port", "8123", "--watch"], run("preview", { port: "8123", watching: true })],
    [["stop"], run("stop")],
    [["status", "--json"], run("status", { json: true })],
    [
      ["rehearse", "--port", "9001", "--ftp-port", "2222"],
      run("rehearse", { port: "9001", ftpPort: "2222" }),
    ],
    [["send"], run("send")],
    [["send", "--go"], run("send", { go: true })],
    [["send", "--go", "--json"], run("send", { go: true, json: true })],
    [["copy", "backups"], run("copy", { folder: "backups" })],
    [["restore", "copy.zip"], run("restore", { file: "copy.zip" })],
    [["preview", "--verbose", "--json"], run("preview", { verbose: true, json: true })],
    [["font", "add", "Inter"], run("font add", { font: "Inter" })],
    [["font", "add", "Source Serif 4"], run("font add", { font: "Source Serif 4" })],
    [["font", "add", "Inter", "--json"], run("font add", { font: "Inter", json: true })],
    [["--verbose", "font", "add", "Inter"], run("font add", { font: "Inter", verbose: true })],
    [["font", "--json", "add", "Inter"], run("font add", { font: "Inter", json: true })],
    [
      ["font", "add", "Inter", "--weights", "300,700"],
      run("font add", { font: "Inter", weights: [300, 700] }),
    ],
    [["font", "add", "Inter", "--weights=700"], run("font add", { font: "Inter", weights: [700] })],
    [["font", "add", "Inter", "--italic"], run("font add", { font: "Inter", italic: true })],
    [["font", "add", "Inter", "--no-italic"], run("font add", { font: "Inter", italic: false })],
    [
      ["--no-italic", "font", "add", "Inter", "--weights", "1,1000", "--json"],
      run("font add", { font: "Inter", weights: [1, 1000], italic: false, json: true }),
    ],
    [
      ["font", "add", "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap"],
      run("font add", {
        font: "https://fonts.googleapis.com/css2?family=Inter:wght@400;700&display=swap",
      }),
    ],
  ];
  for (const [args, read] of CASES) {
    test(args.join(" "), () => assert.deepEqual(parseArguments(args), read));
  }

  test("options go anywhere, before the command or after its argument", () => {
    assert.deepEqual(
      parseArguments(["--json", "--watch", "preview", "--verbose"]),
      run("preview", { json: true, watching: true, verbose: true }),
    );
    assert.deepEqual(
      parseArguments(["--verbose", "copy", "--json", "backups"]),
      run("copy", { verbose: true, json: true, folder: "backups" }),
    );
  });

  test("--name=value is --name value", () => {
    assert.deepEqual(
      parseArguments(["preview", "--port=8123"]),
      parseArguments(["preview", "--port", "8123"]),
    );
    assert.deepEqual(
      parseArguments(["rehearse", "--ftp-port=2222"]),
      run("rehearse", { ftpPort: "2222" }),
    );
  });

  test("-- ends the options: an argument after it may start with a dash", () => {
    assert.deepEqual(parseArguments(["new", "--", "-site"]), run("new", { folder: "-site" }));
    assert.deepEqual(
      parseArguments(["copy", "--", "-backups"]),
      run("copy", { folder: "-backups" }),
    );
    assert.deepEqual(
      parseArguments(["restore", "--json", "--", "--copy.zip"]),
      run("restore", { json: true, file: "--copy.zip" }),
    );
    assert.deepEqual(
      parseArguments(["font", "add", "--", "-Inter"]),
      run("font add", { font: "-Inter" }),
    );
  });
});

describe("asked how it is used, or which it is", () => {
  /** @type {[args: string[], asked: object][]} */
  const CASES = [
    [["--help"], { asked: "help", command: undefined }],
    [["-h"], { asked: "help", command: undefined }],
    [["preview", "--help"], { asked: "help", command: "preview" }],
    [["--help", "preview"], { asked: "help", command: "preview" }],
    [["send", "-h"], { asked: "help", command: "send" }],
    [["copy", "-h", "backups"], { asked: "help", command: "copy" }],
    [["new", "--help"], { asked: "help", command: "new" }],
    [["check", "--summary", "-h"], { asked: "help", command: "check" }],
    [["font", "add", "--help"], { asked: "help", command: "font add" }],
    [["font", "add", "Inter", "-h"], { asked: "help", command: "font add" }],
    [["--help", "font", "add"], { asked: "help", command: "font add" }],
    [["font", "--help"], { asked: "help", command: undefined }],
    [["not-a-command", "--help"], { asked: "help", command: undefined }],
    [["--version"], { asked: "version" }],
    [["preview", "--version"], { asked: "version" }],
  ];
  for (const [args, asked] of CASES) {
    test(args.join(" "), () => assert.deepEqual(parseArguments(args), asked));
  }

  test("wherever it is, over every wrong use", () => {
    for (const args of [
      ["preview", "--nope", "--help"],
      ["--help", "--port"],
      ["copy", "a", "b", "-h"],
      ["stop", "--watch", "--version"],
      ["builds", "--json=yes", "-h"],
    ]) {
      assert.ok("asked" in parseArguments(args), args.join(" "));
    }
  });

  test("help over the version", () => {
    assert.deepEqual(parseArguments(["--version", "--help"]), {
      asked: "help",
      command: undefined,
    });
  });

  test("after --, they are arguments like any other", () => {
    assert.deepEqual(parseArguments(["copy", "--", "--help"]), run("copy", { folder: "--help" }));
  });
});

describe("a wrong use", () => {
  /** @type {[args: string[], wrong: object][]} */
  const CASES = [
    [[], { wrong: "no-command" }],
    [["--json"], { wrong: "no-command" }],
    [["builds"], { wrong: "unknown-command", argument: "builds" }],
    [["Preview"], { wrong: "unknown-command", argument: "Preview" }],
    [["--nope"], { wrong: "unknown-option", argument: "--nope", command: undefined }],
    [["preview", "--nope"], { wrong: "unknown-option", argument: "--nope", command: "preview" }],
    [["preview", "-x"], { wrong: "unknown-option", argument: "-x", command: "preview" }],
    [["preview", "-p", "8000"], { wrong: "unknown-option", argument: "-p", command: "preview" }],
    [
      ["preview", "--no-json"],
      { wrong: "unknown-option", argument: "--no-json", command: "preview" },
    ],
    [
      ["preview", "--json=yes"],
      { wrong: "unknown-option", argument: "--json=yes", command: "preview" },
    ],
    [["send", "--watch=1"], { wrong: "unknown-option", argument: "--watch=1", command: "send" }],
    [
      ["send", "--port", "8000"],
      { wrong: "option-not-of-command", argument: "--port", command: "send" },
    ],
    [["stop", "--watch"], { wrong: "option-not-of-command", argument: "--watch", command: "stop" }],
    [
      ["status", "--port=1"],
      { wrong: "option-not-of-command", argument: "--port", command: "status" },
    ],
    [["preview", "--go"], { wrong: "option-not-of-command", argument: "--go", command: "preview" }],
    [
      ["rehearse", "--go"],
      { wrong: "option-not-of-command", argument: "--go", command: "rehearse" },
    ],
    // send alone is the dry run: the option that said so is gone.
    [["send", "--dry-run"], { wrong: "unknown-option", argument: "--dry-run", command: "send" }],
    [["send", "--go=yes"], { wrong: "unknown-option", argument: "--go=yes", command: "send" }],
    [
      ["preview", "--ftp-port", "1"],
      { wrong: "option-not-of-command", argument: "--ftp-port", command: "preview" },
    ],
    [
      ["copy", "--watch", "backups"],
      { wrong: "option-not-of-command", argument: "--watch", command: "copy" },
    ],
    [["preview", "--port"], { wrong: "option-no-value", argument: "--port", command: "preview" }],
    [["preview", "--port="], { wrong: "option-no-value", argument: "--port", command: "preview" }],
    [
      ["preview", "--port", "--watch"],
      { wrong: "option-no-value", argument: "--port", command: "preview" },
    ],
    [
      ["rehearse", "--ftp-port", "-1"],
      { wrong: "option-no-value", argument: "--ftp-port", command: "rehearse" },
    ],
    [
      ["preview", "--port", "1", "--port=2"],
      { wrong: "option-twice", argument: "--port", command: "preview" },
    ],
    [["preview", "here"], { wrong: "unexpected-argument", argument: "here", command: "preview" }],
    [["stop", "now"], { wrong: "unexpected-argument", argument: "now", command: "stop" }],
    [["send", "--go", "host"], { wrong: "unexpected-argument", argument: "host", command: "send" }],
    [["copy"], { wrong: "no-folder", command: "copy" }],
    [["copy", "a", "b"], { wrong: "unexpected-argument", argument: "b", command: "copy" }],
    [["restore", "--json"], { wrong: "no-file", command: "restore" }],
    [
      ["restore", "a.zip", "b.zip"],
      { wrong: "unexpected-argument", argument: "b.zip", command: "restore" },
    ],
    [["copy", "--"], { wrong: "no-folder", command: "copy" }],
    [["font"], { wrong: "unknown-command", argument: "font" }],
    [["font", "Inter"], { wrong: "unknown-command", argument: "font" }],
    [["font", "remove", "Inter"], { wrong: "unknown-command", argument: "font" }],
    [["font", "add"], { wrong: "no-font", command: "font add" }],
    [["font", "add", "--json"], { wrong: "no-font", command: "font add" }],
    [
      ["font", "add", "Source", "Serif", "4"],
      { wrong: "font-unquoted", argument: "Source Serif 4", command: "font add" },
    ],
    [
      ["font", "add", "Inter", "--port", "1"],
      { wrong: "option-not-of-command", argument: "--port", command: "font add" },
    ],
    [
      ["font", "add", "Inter", "--nope"],
      { wrong: "unknown-option", argument: "--nope", command: "font add" },
    ],
    [
      ["preview", "--port", "abc"],
      { wrong: "option-bad-port", argument: "--port", value: "abc", command: "preview" },
    ],
    [
      ["rehearse", "--ftp-port=70000"],
      { wrong: "option-bad-port", argument: "--ftp-port", value: "70000", command: "rehearse" },
    ],
    [
      ["font", "add", "Inter", "--weights"],
      { wrong: "option-no-value", argument: "--weights", command: "font add" },
    ],
    [
      ["font", "add", "Inter", "--weights", "300", "--weights=700"],
      { wrong: "option-twice", argument: "--weights", command: "font add" },
    ],
    [
      ["font", "add", "Inter", "--italic", "--no-italic"],
      { wrong: "options-italic-both", command: "font add" },
    ],
    [
      ["build", "--italic"],
      { wrong: "option-not-of-command", argument: "--italic", command: "build" },
    ],
    [
      ["build", "--weights", "400"],
      { wrong: "option-not-of-command", argument: "--weights", command: "build" },
    ],
    [["new"], { wrong: "no-site-folder", command: "new" }],
    [["new", "--from", "blank"], { wrong: "no-site-folder", command: "new" }],
    [["new", "a", "b"], { wrong: "unexpected-argument", argument: "b", command: "new" }],
    [
      ["new", "my-site", "--from", "pink"],
      {
        wrong: "option-bad-value",
        argument: "--from",
        value: "pink",
        known: "blank, linden, quattro",
        command: "new",
      },
    ],
    [
      ["new", "my-site", "--from=minimal"],
      {
        wrong: "option-bad-value",
        argument: "--from",
        value: "minimal",
        known: "blank, linden, quattro",
        command: "new",
      },
    ],
    [
      ["new", "my-site", "--from"],
      { wrong: "option-no-value", argument: "--from", command: "new" },
    ],
    [
      ["new", "my-site", "--from", "blank", "--from", "linden"],
      { wrong: "option-twice", argument: "--from", command: "new" },
    ],
    [["build", "now"], { wrong: "unexpected-argument", argument: "now", command: "build" }],
    [
      ["build", "--summary"],
      { wrong: "option-not-of-command", argument: "--summary", command: "build" },
    ],
    [
      ["check", "--from", "blank"],
      { wrong: "option-not-of-command", argument: "--from", command: "check" },
    ],
    [
      ["preview", "--summary"],
      { wrong: "option-not-of-command", argument: "--summary", command: "preview" },
    ],
    [
      ["check", "--summary=1"],
      { wrong: "unknown-option", argument: "--summary=1", command: "check" },
    ],
  ];
  for (const [args, wrong] of CASES) {
    test(args.join(" ") || "nothing at all", () => assert.deepEqual(parseArguments(args), wrong));
  }

  test("a switch twice is not wrong", () => {
    assert.deepEqual(parseArguments(["status", "--json", "--json"]), run("status", { json: true }));
  });

  test("--weights is whole numbers from 1 to 1000 separated by commas", () => {
    for (const value of [
      "abc",
      "300,abc",
      "0",
      "1001",
      "300,,700",
      "300, 700",
      "300,",
      "4.5",
      "1e3",
    ]) {
      assert.deepEqual(
        parseArguments(["font", "add", "Inter", "--weights", value]),
        { wrong: "option-bad-weights", argument: "--weights", value, command: "font add" },
        value,
      );
    }
  });
});

describe("the commands", () => {
  // The options that take a value, and one it takes.
  const VALUED = { port: "1", "ftp-port": "1", from: "blank", weights: "300,700" };

  test("each takes the options it says, and its argument", () => {
    for (const [name, { options, argument }] of Object.entries(COMMANDS)) {
      for (const option of options) {
        const args = [name, `--${option}`, ...(option in VALUED ? [VALUED[option]] : [])];
        const read = parseArguments([...args, ...(argument ? ["x"] : [])]);
        assert.ok(!("wrong" in read) && !("asked" in read), args.join(" "));
      }
    }
  });
});
