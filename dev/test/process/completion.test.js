import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { COMMANDS } from "../../../engine/lib/args.js";
import { EXAMPLES } from "../../../engine/lib/new-site.js";

// What Tab gives after md2web, held to what the engine reads. bash's is run by
// a real bash; zsh's only runs at a prompt, which the package's test opens
// (dev/deb/tab.zsh), so it is read here: an option added to the engine and
// forgotten there is told at once.
const COMPLETION = path.join(import.meta.dirname, "../../../engine/completion");
const EVERYWHERE = ["--json", "--verbose", "--help"];
const firstWords = [
  ...new Set(Object.keys(COMMANDS).map((command) => command.split(" ")[0])),
].sort();
const optionsOf = (command) => COMMANDS[command].options.map((option) => `--${option}`);

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-completion-"));
fs.mkdirSync(path.join(folder, "my sites"));
fs.writeFileSync(path.join(folder, "copy.zip"), "");
fs.writeFileSync(path.join(folder, "notes.txt"), "");
after(() => fs.rmSync(folder, { recursive: true, force: true }));

// What bash offers for the last of the words typed after md2web.
/** @param {...string} typed */
function offered(...typed) {
  const script = `source "$1"; shift
COMP_WORDS=(md2web "$@"); COMP_CWORD=$#; _md2web
((\${#COMPREPLY[@]})) && printf '%s\\n' "\${COMPREPLY[@]}"; exit 0`;
  const bash = spawnSync(
    "bash",
    ["-c", script, "bash", path.join(COMPLETION, "md2web.bash"), ...typed],
    { cwd: folder, encoding: "utf8" },
  );
  assert.equal(bash.stderr, "");
  return bash.stdout.split("\n").filter(Boolean).sort();
}

describe("Tab in bash", () => {
  test("nothing typed: every command", () => {
    assert.deepEqual(offered(""), firstWords);
    assert.deepEqual(offered("pre"), ["preview"]);
    assert.deepEqual(offered("font", ""), ["add"]);
  });

  test("a dash: the options of the command typed, and of no other", () => {
    for (const command of Object.keys(COMMANDS))
      assert.deepEqual(
        offered(...command.split(" "), "-"),
        [...EVERYWHERE, ...optionsOf(command)].sort(),
        command,
      );
  });

  test("the examples a new site starts from, after a space or an =", () => {
    assert.deepEqual(offered("new", "--from", ""), Object.keys(EXAMPLES).sort());
    assert.deepEqual(offered("new", "--from", "=", "q"), ["quattro"]);
  });

  test("a folder for new and copy, a folder or a .zip for restore, once", () => {
    assert.deepEqual(offered("new", ""), ["my sites"]);
    assert.deepEqual(offered("copy", '"my'), ["my sites"]);
    assert.deepEqual(offered("restore", ""), ["copy.zip", "my sites"]);
    assert.deepEqual(offered("copy", "my sites", ""), []);
  });

  test("an option before the command, and a value that looks like one, do not mislead", () => {
    assert.deepEqual(offered("--verbose", "send", "--g"), ["--go"]);
    assert.deepEqual(offered("preview", "--port", "8001", "--w"), ["--watch"]);
    assert.deepEqual(offered("preview", "--port", ""), []);
  });
});

describe("Tab in zsh", () => {
  const source = fs.readFileSync(path.join(COMPLETION, "_md2web"), "utf8");

  test("every command is there", () => {
    const [, list] = /local -a commands=\(([\s\S]*?)\n {4}\)/.exec(source) ?? [];
    const named = [...(list ?? "").matchAll(/^ +["']([a-z]+):/gm)].map(([, name]) => name);
    assert.deepEqual(named.sort(), firstWords);
  });

  test("each command has its options, and no other", () => {
    const [, cases] = /\n {2}case \$words\[1\] in\n([\s\S]*?)\n {2}esac/.exec(source) ?? [];
    const read = Object.fromEntries(
      (cases ?? "").split(";;").flatMap((block) => {
        const [, names] = /^ {4}(.+)\)$/m.exec(block) ?? [];
        // An option is what opens a line, after what it excludes.
        const options = [...block.matchAll(/^ +'(?:\([^)]*\))?(--[a-z-]+)/gm)].map(([, o]) => o);
        return (names ?? "").split(" | ").map((name) => [name.replaceAll("'", ""), options.sort()]);
      }),
    );
    delete read[""];
    assert.deepEqual(
      read,
      Object.fromEntries(Object.keys(COMMANDS).map((name) => [name, optionsOf(name).sort()])),
    );
    for (const option of EVERYWHERE) assert.ok(source.includes(option), option);
  });

  test("the examples a new site starts from", () => {
    assert.ok(source.includes(`:example:(${Object.keys(EXAMPLES).join(" ")})`));
  });
});
