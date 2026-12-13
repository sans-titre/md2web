import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, test } from "node:test";
import { homeFile } from "../../../engine/lib/content.js";
import { useLanguages } from "../../../engine/lib/i18n.js";
import { carryCache } from "../support.js";

// The engine's door, run as an interface runs it: a process, its stdout read
// line by line. The site is a copy of the one the tests run in (in md2web,
// which is no site, examples/complete; a site's own in a site), its engine
// linked.
const REPO = path.join(import.meta.dirname, "..", "..", "..");
const SITE = fs.existsSync(path.join(REPO, "site.json"))
  ? REPO
  : path.join(REPO, "examples", "complete");
const CLI = path.join(REPO, "engine", "cli.js");
// env: what to change in the process's own, a PATH that lacks a tool for one.
const run = (cwd, args, env = {}) =>
  spawnSync(process.execPath, args, { cwd, encoding: "utf8", env: { ...process.env, ...env } });
// The system's language, for what the command tells at the terminal.
const ENGLISH = { LC_ALL: "en_US.UTF-8" };
const FRENCH = { LC_ALL: "fr_FR.UTF-8" };
// A PATH with nothing on it: no tool, and not even a command to look for.
const nothing = () => fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-path-"));
const lines = (stdout) =>
  stdout
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));

// A folder of links to the tools a build needs and to nothing else, for a PATH
// with no `node` on it, as a machine with only the package has.
const TOOLS = ["vips", "vipsheader", "vipsthumbnail", "avifenc", "curl"];
function toolsOnly() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-tools-only-"));
  copies.push(folder);
  for (const tool of TOOLS) {
    const found = (process.env.PATH ?? "")
      .split(path.delimiter)
      .map((where) => path.join(where, tool))
      .find((file) => fs.existsSync(file));
    if (found) fs.symlinkSync(found, path.join(folder, tool));
  }
  return folder;
}

// What the package installs, in miniature: the engine and the reader as
// copies, an example of its own files, and the file that says its version; no
// git history. The engine that runs is the copy's.
function installed() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-installed-"));
  copies.push(root);
  for (const folder of ["engine", "reader"])
    fs.cpSync(path.join(REPO, folder), path.join(root, folder), { recursive: true });
  const example = path.join(root, "examples", "blank");
  for (const kept of ["content", "theme", "site.json", ".gitignore"])
    fs.cpSync(path.join(REPO, "examples", "blank", kept), path.join(example, kept), {
      recursive: true,
    });
  fs.writeFileSync(path.join(root, "package-version"), "1.2.3+4.gabc1234\n");
  return { root, cli: path.join(root, "engine", "cli.js") };
}

const copies = [];
// The site built once, which every copy takes its .cache/ from: the build
// waits for the pictures to be encoded, once for the file and not for each
// test (see `before`, below).
/** @type {string | undefined} */
let warm;
// A copy of the site, its engine linked: one per test that changes it. Its
// .cache/ is the warm one's, unless the test is about the cache itself:
// copySite({ cold: true }).
function copySite({ cold = false } = {}) {
  const site = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-"));
  for (const kept of ["content", "theme", "site.json", "build.js"])
    fs.cpSync(path.join(SITE, kept), path.join(site, kept), { recursive: true });
  // What a build waits for is the network (the film of the home page is
  // fetched from Vimeo once, and kept in .cache/) and the encoding of the
  // pictures: these tests are about what the CLI does, so neither is asked.
  const home = path.join(site, "content", homeText());
  fs.writeFileSync(
    home,
    fs.readFileSync(home, "utf8").replace(/^!\[\]\(https:\/\/vimeo\.com\/.*\n/gm, ""),
  );
  const settings = path.join(site, "theme", "theme.json");
  fs.writeFileSync(
    settings,
    fs
      .readFileSync(settings, "utf8")
      .replace(/"imageWidths": \[[^\]]*\]/, '"imageWidths": [8, 16]'),
  );
  fs.symlinkSync(path.join(REPO, "engine"), path.join(site, "engine"));
  if (warm && !cold) carryCache(warm, site);
  copies.push(site);
  return site;
}
// The languages of the site the tests run in, in site.json's order.
const languages = () =>
  Object.keys(JSON.parse(fs.readFileSync(path.join(SITE, "site.json"), "utf8")).languages);
const several = () => languages().length > 1;
const firstLanguage = () => languages()[0];
// The home's text, named in the site's first language (home.md, accueil.md…).
const homeText = () => {
  useLanguages([firstLanguage()]);
  return homeFile();
};

let site;
before(() => {
  const first = copySite({ cold: true });
  const built = run(first, [CLI, "build"]);
  assert.equal(built.status, 0, built.stderr);
  warm = first;
  site = copySite();
});
after(() => {
  for (const copy of copies) fs.rmSync(copy, { recursive: true, force: true });
});

describe("--json", () => {
  test("a command's end is one line, in the site's first language", () => {
    const done = run(site, [CLI, "status", "--json"]);
    assert.equal(done.status, 0);
    const [line] = lines(done.stdout);
    assert.deepEqual(
      { ...line, text: undefined },
      { format: 0, type: "done", id: "preview-none", values: {}, text: undefined },
    );
    const catalog = path.join(REPO, "engine", "messages", `${firstLanguage()}.json`);
    assert.equal(line.text, JSON.parse(fs.readFileSync(catalog, "utf8"))["preview-none"]);
  });

  test("a build refused: its refusals alone on stdout, at their line", () => {
    // Any site has a home page, and no theme a field named so.
    const home = path.join(site, "content", homeText());
    fs.writeFileSync(
      home,
      fs.readFileSync(home, "utf8").replace(/^---\n/, "---\nnot-a-field: x\n"),
    );
    const built = run(site, ["build.js", "--json"]);
    assert.equal(built.status, 1);
    assert.deepEqual(
      lines(built.stdout).map(({ type, id, file, line, values }) => ({
        type,
        id,
        file,
        line,
        written: values.line,
      })),
      [
        {
          type: "refusal",
          id: "unknown-field",
          file: `content/${homeText()}`,
          line: 2,
          written: "not-a-field: x",
        },
      ],
    );
  });

  test("a theme's error: its sentence alone, naming its file; its stack with --verbose", () => {
    const own = copySite();
    const { frame } = JSON.parse(fs.readFileSync(path.join(own, "theme", "theme.json"), "utf8"));
    const file = path.join(own, "theme", "bricks", frame, `${frame}.html`);
    fs.appendFileSync(file, "{{notAValue}}\n");
    const plain = run(own, ["build.js"]);
    assert.equal(plain.status, 1);
    assert.match(
      plain.stderr,
      new RegExp(`theme/bricks/${frame}/${frame}\\.html: \\{\\{notAValue\\}\\} has no value`),
    );
    assert.doesNotMatch(plain.stderr, /\n {4}at /);
    assert.match(run(own, ["build.js", "--verbose"]).stderr, /\n {4}at /);
  });
});

describe("asked how it is used, or which engine it is", () => {
  // Neither a site nor a tool: it answers, and touches nothing.
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-nothing-"));
  const bare = nothing();
  after(() => {
    fs.rmSync(empty, { recursive: true, force: true });
    fs.rmSync(bare, { recursive: true, force: true });
  });

  /** @type {[args: string[], usage: string][]} */
  const HELP = [
    [["--help"], "Usage: md2web <command> [options]\n"],
    [["preview", "--help"], "Usage: md2web preview [options]\n"],
  ];
  for (const [args, usage] of HELP) {
    test(`${args.join(" ")}: the help, on stdout, status 0`, () => {
      const asked = run(empty, [CLI, ...args], { ...ENGLISH, PATH: bare });
      assert.equal(asked.status, 0, asked.stderr);
      assert.equal(asked.stderr, "");
      assert.ok(asked.stdout.startsWith(usage), asked.stdout);
      assert.deepEqual(fs.readdirSync(empty), []);
    });
  }

  test("a command's help names its own options", () => {
    const asked = run(empty, [CLI, "rehearse", "--help"], ENGLISH);
    assert.match(asked.stdout, /^ {2}--ftp-port <port> /m);
    assert.doesNotMatch(asked.stdout, /--watch/);
  });

  test("in the system's language, French or English, English for any other", () => {
    assert.match(
      run(empty, [CLI, "--help"], FRENCH).stdout,
      /^Usage : md2web <commande> \[options\]\n/,
    );
    assert.match(
      run(empty, [CLI, "stop", "-h"], FRENCH).stdout,
      /^Usage : md2web stop \[options\]\n/,
    );
    const other = run(empty, [CLI, "--help"], { LC_ALL: "xx_XX.UTF-8" });
    assert.match(other.stdout, /^Usage: md2web <command> \[options\]\n/);
    // LANG alone speaks as well, and LC_ALL, set, wins over it.
    const lang = { LC_ALL: "", LC_MESSAGES: "", LANG: "fr_CH.UTF-8" };
    assert.match(run(empty, [CLI, "--help"], lang).stdout, /^Usage : /);
    assert.match(run(empty, [CLI, "--help"], { ...lang, LC_ALL: "en_GB" }).stdout, /^Usage: /);
  });

  test("--version: md2web and the id of the engine's tree, as git says it", () => {
    const git = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-git-"));
    fs.writeFileSync(
      path.join(git, "git"),
      '#!/bin/sh\n[ "$*" = "rev-parse --short HEAD:engine" ] && echo abc1234 || exit 128\n',
      { mode: 0o755 },
    );
    try {
      for (const args of [["--version"], ["preview", "--version"], ["--version", "--json"]]) {
        const asked = run(empty, [CLI, ...args], { PATH: git });
        assert.equal(asked.status, 0, args.join(" "));
        assert.equal(asked.stdout, "md2web abc1234\n");
        assert.equal(asked.stderr, "");
      }
    } finally {
      fs.rmSync(git, { recursive: true, force: true });
    }
  });

  test("--version installed: the package's version, git not asked", () => {
    const { cli } = installed();
    const asked = run(empty, [cli, "--version"], { PATH: bare });
    assert.equal(asked.status, 0, asked.stderr);
    assert.equal(asked.stdout, "md2web 1.2.3+4.gabc1234\n");
  });

  test("--version without git, or outside a repository: development", () => {
    const asked = run(empty, [CLI, "--version"], { PATH: bare });
    assert.equal(asked.status, 0);
    assert.equal(asked.stdout, "md2web development\n");
  });
});

describe("a wrong use", () => {
  // Said before anything runs: no tool is looked for, nothing is built.
  const bare = nothing();
  after(() => {
    fs.rmSync(bare, { recursive: true, force: true });
  });
  const wrong = (args, env = ENGLISH) => run(site, [CLI, ...args], { ...env, PATH: bare });

  /** @type {[args: string[], first: string, usage: string][]} */
  const CASES = [
    [["builds"], '"builds" is not a command of md2web.', "Usage: md2web <command> [options]"],
    [["--nope"], '"--nope" is not an option of md2web.', "Usage: md2web <command> [options]"],
    [["preview", "-x"], '"-x" is not an option of md2web.', "Usage: md2web preview [options]"],
  ];
  for (const [args, first, usage] of CASES) {
    test(`${args.join(" ")}: one sentence, then the usage, on stderr, status 2`, () => {
      const refused = wrong(args);
      assert.equal(refused.status, 2);
      assert.equal(refused.stdout, "");
      const [sentence, usageLine] = refused.stderr.split("\n");
      assert.equal(sentence, first);
      assert.equal(usageLine, usage);
    });
  }

  test("nothing but the command: the usage and the commands, status 2", () => {
    const refused = wrong([]);
    assert.equal(refused.status, 2);
    assert.equal(refused.stdout, "");
    assert.match(refused.stderr, /^Usage: md2web <command> \[options\]\n\nCommands:\n {2}new /);
    assert.match(refused.stderr, /\nMore: md2web <command> --help\n$/);
  });

  test("in the system's language", () => {
    const refused = wrong(["send", "--port", "8000"], FRENCH);
    assert.equal(refused.status, 2);
    assert.equal(
      refused.stderr,
      "« --port » n'est pas une option de md2web send.\nUsage : md2web send [options]\n",
    );
  });

  test("said as sentences, not as lines of data, with --json too", () => {
    const refused = wrong(["--json", "stop", "--watch"]);
    assert.equal(refused.status, 2);
    assert.equal(refused.stdout, "");
    assert.match(refused.stderr, /^"--watch" is not an option of md2web stop\./);
  });

  test("the site's folder is left as it was", () => {
    const own = copySite();
    const before = fs.readdirSync(own).sort();
    run(own, [CLI, "preview", "--nope"], { PATH: bare });
    assert.deepEqual(fs.readdirSync(own).sort(), before);
  });
});

describe("how a command is read", () => {
  // A command that is read right goes on to look for its tools: with none on
  // the PATH it ends on tools-missing, before anything runs.
  const bare = nothing();
  after(() => {
    fs.rmSync(bare, { recursive: true, force: true });
  });
  const read = (args) => run(site, [CLI, ...args], { PATH: bare, ...ENGLISH });
  const endsOnTools = (done) => lines(done.stdout)[0]?.id === "tools-missing";

  test("options go anywhere, --name=value is --name value, -- ends the options", () => {
    for (const args of [
      ["--json", "preview", "--port=8123"],
      ["preview", "--port", "8123", "--json"],
      ["--port=8123", "--json", "preview"],
      ["copy", "--json", "--", "-folder"],
      ["--json", "restore", "--", "--copy.zip"],
    ]) {
      const done = read(args);
      assert.equal(done.status, 2, args.join(" "));
      assert.equal(endsOnTools(done), true, `${args.join(" ")}: ${done.stderr}`);
    }
  });

  test("without --, an argument that starts with a dash is an option", () => {
    const refused = read(["copy", "--folder", "--json"]);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /^"--folder" is not an option of md2web\./);
    assert.equal(refused.stdout, "");
  });
});

describe("how a command ends", () => {
  test("not done is status 1, said in a line; 2 is for a wrong use and a tool missing", () => {
    const copyNowhere = run(site, [
      CLI,
      "copy",
      path.join(os.tmpdir(), "md2web-no-such"),
      "--json",
    ]);
    assert.equal(copyNowhere.status, 1, copyNowhere.stderr);
    assert.equal(lines(copyNowhere.stdout).at(-1).id, "copy-no-folder");
    const restoreNothing = run(site, [
      CLI,
      "restore",
      path.join(os.tmpdir(), "no-such.zip"),
      "--json",
    ]);
    assert.equal(restoreNothing.status, 1, restoreNothing.stderr);
    assert.equal(lines(restoreNothing.stdout).at(-1).id, "restore-no-file");
  });

  test("the language of what an action says is the site's, not the system's", () => {
    const own = copySite();
    const empty = nothing();
    // French first, the system English; then English first, the system French.
    const settings = path.join(own, "site.json");
    const config = JSON.parse(fs.readFileSync(settings, "utf8"));
    const { fr = "fr_FR", ...others } = config.languages;
    try {
      fs.writeFileSync(settings, JSON.stringify({ ...config, languages: { fr, ...others } }));
      const french = run(own, [CLI, "copy", os.tmpdir()], { PATH: empty, ...ENGLISH });
      assert.match(french.stderr, /^Rien n'a été fait : /);
      const { en = "en_GB", ...rest } = others;
      fs.writeFileSync(settings, JSON.stringify({ ...config, languages: { en, fr, ...rest } }));
      const english = run(own, [CLI, "copy", os.tmpdir()], { PATH: empty, ...FRENCH });
      assert.match(english.stderr, /^Nothing was done: /);
      // The usage of a wrong use stays the system's.
      const wrong = run(own, [CLI, "copy"], { PATH: empty, ...FRENCH });
      assert.match(wrong.stderr, /^Aucun dossier donné/);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe("the tools a command needs", () => {
  test("one missing stops the command before anything runs, one line naming them", () => {
    const own = copySite();
    const empty = nothing();
    try {
      for (const command of ["preview", "rehearse", "copy"]) {
        const argument = command === "copy" ? [os.tmpdir()] : [];
        const stopped = run(own, [CLI, command, ...argument, "--json"], { PATH: empty });
        assert.equal(stopped.status, 2, command);
        const [line, ...more] = lines(stopped.stdout);
        assert.equal(line.id, "tools-missing", command);
        assert.equal(more.length, 0, command);
      }
      const [preview] = lines(run(own, [CLI, "preview", "--json"], { PATH: empty }).stdout);
      assert.equal(preview.values.tools, "vips, vipsheader, vipsthumbnail, avifenc, curl");
      assert.match(preview.text, /vips, vipsheader, vipsthumbnail, avifenc, curl/);
      // Nothing was built, nothing started.
      assert.equal(fs.existsSync(path.join(own, "public")), false);
      assert.equal(fs.existsSync(path.join(own, ".cache", "preview.json")), false);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });

  test("said in the site's first language, as the sentences are", () => {
    const own = copySite();
    const empty = nothing();
    // French first: the same site, its languages in another order.
    const settings = path.join(own, "site.json");
    const site = JSON.parse(fs.readFileSync(settings, "utf8"));
    // A site without French gets it, first: the line is said before any build.
    const { fr = "fr_FR", ...others } = site.languages;
    fs.writeFileSync(settings, JSON.stringify({ ...site, languages: { fr, ...others } }));
    try {
      const stopped = run(own, [CLI, "copy", os.tmpdir()], { PATH: empty });
      assert.equal(stopped.status, 2);
      assert.match(stopped.stderr, /^Rien n'a été fait : .* : bsdtar\.$/m);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });

  test("status and stop need nothing", () => {
    const own = copySite();
    const empty = nothing();
    try {
      for (const command of ["status", "stop"])
        assert.equal(run(own, [CLI, command], { PATH: empty }).status, 0, command);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe("build", () => {
  test("the site built, its own progress shown, one line to end it", () => {
    const own = copySite();
    const built = run(own, [CLI, "build"], ENGLISH);
    assert.equal(built.status, 0, built.stderr);
    assert.match(built.stdout, /^Building the site…\n/);
    assert.match(built.stdout, /\n {2}✓ \//);
    assert.match(built.stdout, /\nDone: \d+ files/);
    assert.match(built.stdout, /\nSite built in public\/\.\n$/);
    assert.ok(fs.existsSync(path.join(own, "public", "sitemap.xml")));
  });

  test("two builds at once: both end well", async () => {
    const own = copySite();
    const build = () =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, [CLI, "build"], { cwd: own });
        let said = "";
        child.stdout.resume();
        child.stderr.on("data", (chunk) => {
          said += chunk;
        });
        child.on("close", (status) => resolve({ status, said }));
      });
    for (const { status, said } of await Promise.all([build(), build()]))
      assert.equal(status, 0, said);
    assert.ok(fs.existsSync(path.join(own, "public", "sitemap.xml")));
  });

  test("a site first in French is told everything in French", () => {
    const own = copySite();
    const settings = path.join(own, "site.json");
    const site = JSON.parse(fs.readFileSync(settings, "utf8"));
    fs.writeFileSync(settings, JSON.stringify({ ...site, languages: { fr: "fr_FR" } }));
    // Its texts are in other languages, so it stops on them: what is told
    // before is enough to read.
    const built = run(own, [CLI, "build"], ENGLISH);
    assert.match(built.stdout, /^Construction du site…\n {2}✓ fonts\/ \(\d+ fichiers/);
    assert.doesNotMatch(built.stdout, /Building|files/);
  });

  test("with --json: the lines of the build, then done, none of its progress", () => {
    const own = copySite();
    const built = run(own, [CLI, "build", "--json"]);
    assert.equal(built.status, 0, built.stderr);
    const told = lines(built.stdout);
    // As lenient as a preview: what a send would refuse is a warning here.
    assert.deepEqual([told[0].type, told[0].id], ["progress", "build-start"]);
    assert.deepEqual([told.at(-1).type, told.at(-1).id], ["done", "build-done"]);
    assert.ok(told.slice(1, -1).every(({ type }) => type === "warning"));
    const catalog = path.join(REPO, "engine", "messages", `${firstLanguage()}.json`);
    assert.equal(told.at(-1).text, JSON.parse(fs.readFileSync(catalog, "utf8"))["build-done"]);
  });

  test("the site's own build.js runs when there is one, the engine's when there is none", () => {
    const own = copySite();
    // A build.js that does what the site's does, and leaves a mark.
    fs.writeFileSync(
      path.join(own, "build.js"),
      `import fs from "node:fs";
import * as engine from "./engine/index.js";
fs.writeFileSync("own-build-ran", "");
const site = engine.prepare();
site.read();
site.write();
site.verify();
`,
    );
    assert.equal(run(own, [CLI, "build"]).status, 0);
    assert.ok(fs.existsSync(path.join(own, "own-build-ran")));

    fs.rmSync(path.join(own, "build.js"));
    fs.rmSync(path.join(own, "own-build-ran"));
    fs.rmSync(path.join(own, "public"), { recursive: true });
    const engines = run(own, [CLI, "build"]);
    assert.equal(engines.status, 0, engines.stderr);
    assert.equal(fs.existsSync(path.join(own, "own-build-ran")), false);
    assert.ok(fs.existsSync(path.join(own, "public", "sitemap.xml")));
  });

  test("a theme's computed.js gives its bricks the values they declare computed, with no build.js", () => {
    const own = copySite();
    fs.rmSync(path.join(own, "build.js"), { force: true });
    const brick = path.join(own, "theme", "bricks", "project");
    const fields = path.join(brick, "brick.json");
    const declared = JSON.parse(fs.readFileSync(fields, "utf8"));
    fs.writeFileSync(fields, JSON.stringify({ ...declared, letters: "computed" }));
    fs.appendFileSync(path.join(brick, "project.html"), "<p>{{letters}} letters</p>\n");
    const computed = path.join(own, "theme", "computed.js");

    const missing = run(own, [CLI, "build"]);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /^theme\/computed\.js: .* declares "letters" computed/m);

    fs.writeFileSync(
      computed,
      "export default { project: (values) => ({ letters: values.title.length }) };\n",
    );
    const built = run(own, [CLI, "build"]);
    assert.equal(built.status, 0, built.stderr);
    const pages = fs.globSync("public/**/*.html", { cwd: own });
    const texts = pages.map((page) => fs.readFileSync(path.join(own, page), "utf8"));
    assert.ok(texts.some((text) => /<p>\d+ letters<\/p>/.test(text)));
  });

  test("a build.js of the site that breaks is status 1, its error on stderr", () => {
    const own = copySite();
    fs.writeFileSync(path.join(own, "build.js"), 'throw new Error("this site does not build");\n');
    const broken = run(own, [CLI, "build"]);
    assert.equal(broken.status, 1);
    assert.match(broken.stderr, /this site does not build/);
    assert.doesNotMatch(broken.stdout, /Site built/);
  });

  test("runs the build by the Node that runs the CLI, whatever `node` the PATH has: none", () => {
    const own = copySite();
    const built = run(own, [CLI, "build"], { PATH: toolsOnly() });
    assert.equal(built.status, 0, built.stderr);
    assert.ok(fs.existsSync(path.join(own, "public", "sitemap.xml")));
  });

  test("needs what builds: vips, avifenc, curl", () => {
    const empty = nothing();
    try {
      const stopped = run(site, [CLI, "build", "--json"], { PATH: empty });
      assert.equal(stopped.status, 2);
      assert.equal(lines(stopped.stdout)[0].id, "tools-missing");
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });
});

// A folder of tools for a PATH: each one a script, by name.
const toolsFolders = [];
/** @param {Record<string, string>} scripts */
function machineWith(scripts) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-tools-"));
  toolsFolders.push(folder);
  for (const [name, body] of Object.entries(scripts))
    fs.writeFileSync(path.join(folder, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  return folder;
}
after(() => {
  for (const folder of toolsFolders) fs.rmSync(folder, { recursive: true, force: true });
});

describe("check", () => {
  // The validator, as the machine has it: it says on stderr what VNU_SAYS
  // holds, as the real one does its JSON, ends on VNU_STATUS, and leaves its
  // arguments, one per line, in VNU_ARGS. Only the shell's own commands, since
  // the PATH holds nothing else. Java is there for it, doing nothing.
  const VNU =
    'printf \'%s\\n\' "$@" > "$VNU_ARGS"\nprintf \'%s\' "$VNU_SAYS" >&2\nexit "$VNU_STATUS"';
  const where = machineWith({ vnu: VNU, java: "exit 0" });
  const REAL = (/** @type {object[]} */ messages) => JSON.stringify({ version: "x", messages });

  // A built site: public/ with the pages named, and its sitemap.
  const BUILT = ["index.html", "about/index.html"];
  function built(pages = BUILT) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-built-"));
    copies.push(folder);
    fs.mkdirSync(path.join(folder, "public"));
    fs.writeFileSync(path.join(folder, "public", "sitemap.xml"), "<urlset/>");
    fs.writeFileSync(path.join(folder, "public", "robots.txt"), "");
    for (const page of pages) {
      fs.mkdirSync(path.join(folder, "public", path.dirname(page)), { recursive: true });
      fs.writeFileSync(
        path.join(folder, "public", page),
        `<!DOCTYPE html><html><head><meta name="description" content="${page} says it."></head><body><main><p>${page} says it. And more.</p></main></body></html>`,
      );
    }
    return folder;
  }
  // `md2web check` in `folder`, the validator saying `says` and ending on `status`.
  function checking(folder, args, says, status, env = {}) {
    const given = path.join(folder, "vnu-args");
    const done = run(folder, [CLI, "check", ...args], {
      PATH: where,
      VNU_SAYS: says,
      VNU_STATUS: String(status),
      VNU_ARGS: given,
      ...ENGLISH,
      ...env,
    });
    return {
      ...done,
      given: fs.existsSync(given)
        ? fs.readFileSync(given, "utf8").split("\n").filter(Boolean)
        : undefined,
    };
  }

  test("every page of public/ given to the validator, errors only: one line says there is none", () => {
    const folder = built();
    // Java may say a line of its own before the validator's JSON.
    const done = checking(folder, [], `Picked up JAVA_TOOL_OPTIONS: \n${REAL([])}\n`, 0);
    assert.equal(done.status, 0, done.stderr);
    assert.equal(done.stdout, "Checking the pages…\nPages checked: 2, no error.\n");
    assert.deepEqual(done.given, [
      "--errors-only",
      "--format",
      "json",
      "public/about/index.html",
      "public/index.html",
    ]);
  });

  test("needs vnu and java: missing, they stop it before anything runs", () => {
    const folder = built();
    const empty = nothing();
    try {
      const stopped = run(folder, [CLI, "check", "--json"], { PATH: empty });
      assert.equal(stopped.status, 2);
      const [line, ...more] = lines(stopped.stdout);
      assert.equal(line.id, "tools-missing");
      assert.equal(line.values.tools, "vnu, java");
      assert.equal(more.length, 0);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe("new", () => {
  const where = machineWith({ git: "exit 0" });

  test("needs git: one missing stops it, said in the system's language, since no site is there yet", () => {
    const empty = nothing();
    try {
      const stopped = run(site, [CLI, "new", path.join(os.tmpdir(), "md2web-no-site")], {
        PATH: empty,
        ...FRENCH,
      });
      assert.equal(stopped.status, 2);
      assert.match(stopped.stderr, /^Rien n'a été fait : .* : git\.$/m);
      const json = run(site, [CLI, "new", "x", "--json"], { PATH: empty, ...ENGLISH });
      assert.equal(lines(json.stdout)[0].id, "tools-missing");
      assert.equal(lines(json.stdout)[0].values.tools, "git");
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });

  test("a folder that exists is refused, and left as it is", () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-new-"));
    copies.push(folder);
    fs.writeFileSync(path.join(folder, "mine.txt"), "mine");
    const refused = run(site, [CLI, "new", folder, "--json"], { PATH: where });
    assert.equal(refused.status, 1, refused.stderr);
    const [line] = lines(refused.stdout);
    assert.deepEqual([line.type, line.id, line.values.folder], ["done", "new-exists", folder]);
    assert.deepEqual(fs.readdirSync(folder), ["mine.txt"]);
  });

  test("a git that does not know who commits: nothing is made, and it says so", () => {
    const target = path.join(os.tmpdir(), `md2web-cli-new-who-${process.pid}`);
    const nobody = machineWith({ git: "exit 128" });
    const refused = run(site, [CLI, "new", target, "--json"], { PATH: nobody });
    assert.equal(refused.status, 1, refused.stderr);
    assert.deepEqual(
      lines(refused.stdout).map(({ id }) => id),
      ["new-no-identity"],
    );
    assert.equal(fs.existsSync(target), false);
  });

  test("a step that fails leaves nothing: no folder, and it says so", () => {
    const target = path.join(os.tmpdir(), `md2web-cli-new-${process.pid}`);
    // git knows who commits, then fails at the first step that writes.
    const failing = machineWith({ git: '[ "$1" = var ] && exit 0\nexit 1' });
    const failed = run(site, [CLI, "new", target, "--json"], { PATH: failing });
    assert.equal(failed.status, 1, failed.stderr);
    assert.deepEqual(
      lines(failed.stdout).map(({ id }) => id),
      ["new-start", "new-failed"],
    );
    assert.equal(fs.existsSync(target), false);
  });

  test("installed, a new site is its example's own files, on a machine with no git", () => {
    const { cli } = installed();
    const target = path.join(os.tmpdir(), `md2web-cli-new-installed-${process.pid}`);
    copies.push(target);
    const made = run(site, [cli, "new", target, "--from", "blank", "--json"], { PATH: nothing() });
    assert.equal(made.status, 0, made.stderr);
    assert.deepEqual(
      lines(made.stdout).map(({ id }) => id),
      ["new-start", "new-done"],
    );
    assert.deepEqual(fs.readdirSync(target).sort(), [
      ".gitignore",
      "content",
      "site.json",
      "theme",
    ]);
  });

  test("a copy of the engine that a site holds has no examples: refused, nothing done", () => {
    const own = copySite();
    fs.rmSync(path.join(own, "engine"));
    fs.cpSync(path.join(REPO, "engine"), path.join(own, "engine"), { recursive: true });
    fs.cpSync(path.join(REPO, "reader"), path.join(own, "reader"), { recursive: true });
    const target = path.join(os.tmpdir(), `md2web-cli-new-in-site-${process.pid}`);
    const refused = run(own, [path.join(own, "engine", "cli.js"), "new", target, "--json"], {
      PATH: where,
    });
    assert.equal(refused.status, 1, refused.stderr);
    assert.deepEqual(
      lines(refused.stdout).map(({ type, id }) => [type, id]),
      [["done", "new-in-site"]],
    );
    assert.equal(fs.existsSync(target), false);
  });
});

describe("the rehearsal", () => {});

// A send and a rehearsal, with an lftp that is played: each session it is
// given is logged, and the host's folder it finds holds a file the site does
// not have. What is asked is what the two commands send, and when.
describe("what sends, and what does not", () => {
  const log = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-cli-lftp-"));
  const SESSIONS = path.join(log, "sessions.jsonl");
  const bin = path.join(log, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(
    path.join(bin, "lftp"),
    `#!${process.execPath}
const fs = require("node:fs");
const script = fs.readFileSync(0, "utf8");
fs.appendFileSync(${JSON.stringify(SESSIONS)}, \`\${JSON.stringify(script)}\\n\`);
const listing = script.match(/find \\. > "(.*)"$/m);
if (listing) fs.writeFileSync(listing[1], "./\\n./old.html\\n");
`,
    { mode: 0o755 },
  );
  after(() => fs.rmSync(log, { recursive: true, force: true }));

  // The host, as make hands it over: only in the environment.
  const HOST = {
    SEND_URL: "ftp://ftp.example.org",
    SEND_TARGET: "www",
    SEND_USER: "studio",
    SEND_PASSWORD: "secret",
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
  };
  // What lftp was asked, one script per session, since the last call.
  const sessions = () =>
    fs.existsSync(SESSIONS)
      ? fs
          .readFileSync(SESSIONS, "utf8")
          .split("\n")
          .filter(Boolean)
          .map((line) => JSON.parse(line))
      : [];
  const writes = (script) => /^(put|rm|rmdir|mkdir) /m.test(script);
  beforeEach(() => fs.rmSync(SESSIONS, { force: true }));

  test("send --go sends: the second session writes, and removes what the site has not", () => {
    const own = copySite();
    const sent = run(own, [CLI, "send", "--go", "--json"], HOST);
    assert.equal(sent.status, 0, sent.stderr);
    assert.equal(lines(sent.stdout).at(-1).id, "send-done");
    const [look, ...more] = sessions();
    assert.equal(writes(look), false);
    assert.equal(more.length, 1);
    assert.match(more[0], /^put ".*\/sitemap\.xml" -o "sitemap\.xml"$/m);
    assert.match(more[0], /^rm -f "old\.html"$/m);
  });

  test("rehearse takes no --go: the rehearsal is a send, always", () => {
    const refused = run(site, [CLI, "rehearse", "--go"], ENGLISH);
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /^"--go" is not an option of md2web rehearse\./);
  });
});

// What a server answers to GET path, on 127.0.0.1:port.
/** @param {number} port @param {string} target @returns {Promise<{ status: number | undefined, text: string }>} */
function get(port, target) {
  return new Promise((resolve, reject) => {
    http
      .get({ host: "127.0.0.1", port, path: target, agent: false }, (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk) => {
          text += chunk;
        });
        response.on("end", () => resolve({ status: response.statusCode, text }));
      })
      .on("error", reject);
  });
}

const answering = (port) =>
  get(port, "/robots.txt").then(
    ({ status }) => status === 200,
    () => false,
  );

// The preview of a site of its own, on port 0 so that nothing a machine runs
// is in the way; the build runs here, so these tests need the build's tools.
describe("the preview: start, look, stop", () => {
  let own;
  before(() => {
    own = copySite();
  });
  after(() => {
    run(own, [CLI, "stop"]);
  });
  const preview = () => run(own, [CLI, "preview", "--port", "0", "--json"]);
  const ended = (done) => lines(done.stdout).find(({ type }) => type === "done");
  const state = () => JSON.parse(fs.readFileSync(path.join(own, ".cache", "preview.json"), "utf8"));

  test("started on port 0 it says the port it got; it answers, status and stop find it", async () => {
    const started = preview();
    assert.equal(started.status, 0, started.stderr);
    const ready = ended(started);
    assert.equal(ready.id, "preview-ready");
    const { port, pid } = state();
    assert.ok(port > 0);
    assert.equal(ready.values.url, `http://localhost:${port}`);
    assert.equal(await answering(port), true);

    const there = run(own, [CLI, "status", "--json"]);
    assert.equal(there.status, 0);
    assert.deepEqual(
      { id: ended(there).id, url: ended(there).values.url },
      { id: "preview-running", url: `http://localhost:${port}` },
    );

    // A second preview finds the first, and starts none.
    const again = preview();
    assert.equal(again.status, 0, again.stderr);
    assert.equal(ended(again).values.url, ready.values.url);
    assert.deepEqual(state(), { pid, port });

    const stopped = run(own, [CLI, "stop", "--json"]);
    assert.equal(stopped.status, 0);
    assert.equal(ended(stopped).id, "preview-stopped");
    assert.equal(fs.existsSync(path.join(own, ".cache", "preview.json")), false);
    assert.equal(await answering(port), false);
    assert.equal(ended(run(own, [CLI, "status", "--json"])).id, "preview-none");
  });

  test("a page of the site is answered as the host answers it", async () => {
    const { values } = ended(preview());
    const port = Number(new URL(values.url).port);
    try {
      // "/" sends a reader to their language on a site of several; on a site
      // of one it is the home page.
      const root = await get(port, "/");
      assert.equal(root.status, several() ? 302 : 200);
      const missing = await get(port, "/no-such-page");
      assert.equal(missing.status, 404);
      assert.match(missing.text, /<html/);
    } finally {
      run(own, [CLI, "stop"]);
    }
  });
});

// Reads the lines of a CLI that stays up, as an interface reads them.
/** @param {string} cwd @param {string[]} args */
function staying(cwd, args) {
  const child = spawn(process.execPath, [CLI, ...args, "--json"], {
    cwd,
    stdio: ["ignore", "pipe", "inherit"],
  });
  let text = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    text += chunk;
  });
  const ended = new Promise((resolve) => child.on("close", resolve));
  const seen = () =>
    text
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  // The lines so far named id, until `count` of them, or the time is up.
  const until = async (id, count = 1, ms = 60_000) => {
    for (let waited = 0; waited < ms; waited += 50) {
      if (seen().filter((line) => line.id === id).length >= count) return;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw new Error(`no ${id} x${count} in ${ms} ms: ${text}`);
  };
  return { child, ended, seen, until };
}

describe("the preview that watches", () => {
  test("builds again at every save, sends nothing, and leaves the server when it stops", async () => {
    const own = copySite();
    const watcher = staying(own, ["preview", "--port", "0", "--watch"]);
    try {
      await watcher.until("preview-watching");
      assert.equal(watcher.seen().filter((line) => line.id === "preview-ready").length, 1);
      const { port } = JSON.parse(
        fs.readFileSync(path.join(own, ".cache", "preview.json"), "utf8"),
      );
      assert.equal(await answering(port), true);

      // The site's words, which every site has: its title, in its first
      // language, is on its home page.
      const words = path.join(own, "content", "site.md");
      fs.writeFileSync(
        words,
        fs.readFileSync(words, "utf8").replace(/^title: .*$/m, "$& Saved While Watched"),
      );
      await watcher.until("preview-ready", 2);
      const page = await get(port, several() ? `/${firstLanguage()}` : "/");
      assert.match(page.text, /Saved While Watched/);
    } finally {
      watcher.child.kill("SIGINT");
    }
    assert.equal(await watcher.ended, 0);
    assert.equal(watcher.seen().at(-1).id, "preview-watch-stopped");
    const { port } = JSON.parse(fs.readFileSync(path.join(own, ".cache", "preview.json"), "utf8"));
    try {
      assert.equal(await answering(port), true);
      assert.equal(lines(run(own, [CLI, "status", "--json"]).stdout)[0].id, "preview-running");
    } finally {
      run(own, [CLI, "stop"]);
    }
    assert.equal(await answering(port), false);
  });
});

describe("a command typed where there is no site", () => {
  const empty = nothing();
  after(() => {
    fs.rmSync(empty, { recursive: true, force: true });
  });

  test("is told in plain words, before anything runs, exit status 2", () => {
    for (const command of ["build", "preview", "send", "rehearse"]) {
      const done = run(empty, [CLI, command, "--json"], ENGLISH);
      assert.equal(done.status, 2, command);
      const [line] = lines(done.stdout);
      assert.equal(line.id, "not-a-site", command);
      assert.equal(line.values.folder, empty);
    }
    assert.deepEqual(fs.readdirSync(empty), []);
  });

  test("font add is told so as well, before anything is fetched or written", () => {
    const done = run(empty, [CLI, "font", "add", "Inter", "--json"], ENGLISH);
    assert.equal(done.status, 2);
    const [line] = lines(done.stdout);
    assert.equal(line.id, "not-a-site");
    assert.equal(line.values.folder, empty);
    assert.deepEqual(fs.readdirSync(empty), []);
  });

  test("stop and status need none", () => {
    for (const command of ["stop", "status"]) {
      const done = run(empty, [CLI, command, "--json"], ENGLISH);
      assert.notEqual(lines(done.stdout)[0]?.id, "not-a-site", command);
    }
  });
});
