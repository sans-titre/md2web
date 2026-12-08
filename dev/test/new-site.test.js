import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, beforeEach, describe, test } from "node:test";
import { EXAMPLES, newSite } from "../../engine/lib/new-site.js";
import { speak } from "../../engine/lib/refusal.js";
import { tellAs } from "../../engine/lib/tell.js";

// The id the examples have, and what a site's settings look like.
const EXAMPLE_ID = "11111111-2222-4333-8444-555555555555";
const SETTINGS = `{\n  "id": "${EXAMPLE_ID}",\n  "url": "https://example.org"\n}\n`;

const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-new-site-"));
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

let made = 0;
// A folder of its own, named so that nothing exists there yet.
const fresh = (/** @type {string} */ name) => path.join(work, `${name}-${made++}`);

/** @param {string} file @param {string} text */
function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

// An md2web in miniature: the three examples, what a build leaves in one that
// git does not track, and the folders a site takes as subtrees. A checkout
// holds git's history; installed (checkout: false) the package holds none.
/** @param {{ checkout?: boolean }} [options] */
function md2web({ checkout = true } = {}) {
  const root = fresh("md2web");
  if (checkout) fs.mkdirSync(path.join(root, ".git"), { recursive: true });
  for (const folder of Object.values(EXAMPLES)) {
    const example = path.join(root, "examples", folder);
    write(path.join(example, "site.json"), SETTINGS);
    write(path.join(example, "build.js"), "// the build\n");
    write(path.join(example, "Makefile"), "include engine/make/main.mk\n");
    write(path.join(example, ".gitignore"), "/public/\n");
    write(path.join(example, "content", "home.md"), `---\ntitle: ${folder}\n---\n`);
    write(path.join(example, "theme", "style.css"), "body {}\n");
    write(path.join(example, "deploy", "targets.example.mk"), "# where\n");
    // Not part of a new site: the example's own, or left by a build.
    write(path.join(example, "snapshot", "files.txt"), "index.html\n");
    write(path.join(example, "public", "index.html"), "<p>built</p>\n");
    write(path.join(example, "deploy", "targets.mk"), "SECRET := x\n");
  }
  write(path.join(root, "engine", "cli.js"), "// the engine\n");
  write(path.join(root, "reader", "index.js"), "// the reader\n");
  return root;
}

// The files `git ls-files` names in `folder`, for the paths asked: all but
// what the example does not track.
const UNTRACKED = ["public", "deploy/targets.mk"];
/** @param {string} folder @param {string[]} paths @returns {string[]} */
function tracked(folder, paths) {
  const all = fs
    .readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => fs.statSync(path.join(folder, name)).isFile());
  const kept = all.filter(
    (name) => !UNTRACKED.some((out) => name === out || name.startsWith(`${out}/`)),
  );
  return kept.filter((name) =>
    paths.some((asked) => name === asked || name.startsWith(`${asked}/`)),
  );
}

// A git that does nothing, and tells what it was asked: failAt, the number of
// the call that fails, from 1.
/** @param {{ failAt?: number }} [options] */
function fakeGit({ failAt } = {}) {
  /** @type {{ args: string[], cwd: string }[]} */
  const calls = [];
  const git = (/** @type {string[]} */ args, /** @type {string} */ cwd) => {
    calls.push({ args, cwd });
    if (calls.length === failAt) return { ok: false, out: "" };
    const out =
      args[0] === "ls-files"
        ? `${tracked(cwd, args.slice(args.indexOf("--") + 1)).join("\0")}\0`
        : "";
    return { ok: true, out };
  };
  return { git, calls };
}
const steps = (/** @type {{ args: string[] }[]} */ calls) =>
  calls.map(({ args }) => args.slice(0, 2).join(" "));

// What the command tells, as the JSON lines of an interface, and its status.
/** @param {() => number} action */
function told(action) {
  /** @type {any[]} */
  const lines = [];
  const was = process.stdout.write;
  process.stdout.write = /** @type {any} */ (
    (/** @type {string} */ chunk) => {
      for (const line of String(chunk).split("\n").filter(Boolean)) lines.push(JSON.parse(line));
      return true;
    }
  );
  try {
    return { status: action(), lines };
  } finally {
    process.stdout.write = was;
  }
}

beforeEach(() => {
  speak("en");
  tellAs({ json: true });
});
afterEach(() => {
  tellAs({ json: false });
});

describe("a new site, with git told what to do (md2web's checkout)", () => {
  test("the example's files, its id changed, then the repository and the two subtrees", () => {
    const root = md2web();
    const site = fresh("site");
    const { git, calls } = fakeGit();
    const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root, git }));

    assert.equal(done.status, 0);
    assert.deepEqual(
      done.lines.map(({ type, id }) => [type, id]),
      [
        ["progress", "new-start"],
        ["done", "new-done"],
      ],
    );
    assert.equal(done.lines[1].values.folder, site);

    // What git tracks in the example, and nothing a build or a clone left.
    const files = fs
      .readdirSync(site, { recursive: true, encoding: "utf8" })
      .filter((name) => fs.statSync(path.join(site, name)).isFile())
      .sort();
    assert.deepEqual(files, [
      ".gitignore",
      "Makefile",
      "build.js",
      "content/home.md",
      "deploy/targets.example.mk",
      "site.json",
      "theme/style.css",
    ]);

    // An id of its own, the settings otherwise as they were.
    const settings = fs.readFileSync(path.join(site, "site.json"), "utf8");
    assert.match(
      settings,
      /^\{\n {2}"id": "[0-9a-f-]{36}",\n {2}"url": "https:\/\/example\.org"\n\}\n$/,
    );
    assert.equal(settings.includes(EXAMPLE_ID), false);
    assert.equal(
      fs.readFileSync(path.join(root, "examples", "blank", "site.json"), "utf8"),
      SETTINGS,
    );

    assert.deepEqual(steps(calls), [
      "var GIT_COMMITTER_IDENT",
      "ls-files -z",
      "init --quiet",
      "add --all",
      "commit --quiet",
      "branch -D",
      "subtree split",
      "subtree add",
      "branch -D",
      "branch -D",
      "subtree split",
      "subtree add",
      "branch -D",
    ]);
    assert.equal(calls[0].cwd, path.parse(site).root);
    assert.equal(calls[1].cwd, path.join(root, "examples", "blank"));
    assert.deepEqual(
      calls.slice(2, 5).map(({ cwd }) => cwd),
      [site, site, site],
    );
    assert.match(calls[4].args.at(-1) ?? "", /md2web's example blank$/);
    // The engine's, then the reader's: from the history of md2web, added to the site.
    assert.deepEqual(calls[6], {
      args: ["subtree", "split", "--prefix=engine", "-b", "new-site-engine"],
      cwd: root,
    });
    assert.deepEqual(calls[7], {
      args: ["subtree", "add", "--prefix=engine", root, "new-site-engine", "--squash"],
      cwd: site,
    });
    assert.deepEqual(calls[8], { args: ["branch", "-D", "new-site-engine"], cwd: root });
    assert.deepEqual(calls[10].args, [
      "subtree",
      "split",
      "--prefix=reader",
      "-b",
      "new-site-reader",
    ]);
  });

  test("each name is an example: linden is Linden's, quattro Quattro's; linden by default", () => {
    assert.deepEqual(Object.keys(EXAMPLES), ["blank", "linden", "quattro"]);
    for (const [name, folder] of Object.entries(EXAMPLES)) {
      const root = md2web();
      const { git, calls } = fakeGit();
      told(() => newSite({ folder: fresh(name), from: name, verbose: false, root, git }));
      assert.equal(calls[1].cwd, path.join(root, "examples", folder), name);
    }
    const root = md2web();
    const { git, calls } = fakeGit();
    told(() => newSite({ folder: fresh("default"), verbose: false, root, git }));
    assert.equal(calls[1].cwd, path.join(root, "examples", "minimal"));
    assert.match(calls[4].args.at(-1) ?? "", /md2web's example linden$/);
  });

  test("a folder made inside folders that are not there yet", () => {
    const site = path.join(fresh("deep"), "a", "b", "site");
    const done = told(() =>
      newSite({ folder: site, from: "blank", verbose: false, root: md2web(), git: fakeGit().git }),
    );
    assert.equal(done.status, 0);
    assert.ok(fs.existsSync(path.join(site, "site.json")));
  });

  test("settings with no id line are copied as they are", () => {
    const root = md2web();
    write(path.join(root, "examples", "blank", "site.json"), '{ "url": "https://example.org" }\n');
    const site = fresh("site");
    assert.equal(
      told(() => newSite({ folder: site, from: "blank", verbose: false, root, git: fakeGit().git }))
        .status,
      0,
    );
    assert.equal(
      fs.readFileSync(path.join(site, "site.json"), "utf8"),
      '{ "url": "https://example.org" }\n',
    );
  });

  test("a folder that exists is refused, and nothing is run", () => {
    const root = md2web();
    const site = fresh("exists");
    write(path.join(site, "mine.txt"), "mine");
    const { git, calls } = fakeGit();
    const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root, git }));
    assert.equal(done.status, 1);
    assert.deepEqual(
      done.lines.map(({ id, values }) => [id, values.folder]),
      [["new-exists", site]],
    );
    assert.deepEqual(calls, []);
    assert.deepEqual(fs.readdirSync(site), ["mine.txt"]);
  });

  test("an engine with no examples beside it is a site's: refused, nothing is run", () => {
    const root = fresh("a-site");
    write(path.join(root, "engine", "cli.js"), "// a copy\n");
    const site = fresh("site");
    const { git, calls } = fakeGit();
    const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root, git }));
    assert.equal(done.status, 1);
    assert.deepEqual(
      done.lines.map(({ id }) => id),
      ["new-in-site"],
    );
    assert.deepEqual(calls, []);
    assert.equal(fs.existsSync(site), false);
  });
});

describe("a new site, installed: the example's own files, no git", () => {
  test("its settings, theme and content, its id its own; no build, Makefile, engine or snapshot", () => {
    const root = md2web({ checkout: false });
    const site = fresh("site");
    const { git, calls } = fakeGit();
    const done = told(() => newSite({ folder: site, from: "linden", verbose: false, root, git }));

    assert.equal(done.status, 0);
    assert.deepEqual(
      done.lines.map(({ type, id }) => [type, id]),
      [
        ["progress", "new-start"],
        ["done", "new-done"],
      ],
    );
    assert.deepEqual(calls, []);
    const files = fs
      .readdirSync(site, { recursive: true, encoding: "utf8" })
      .filter((name) => fs.statSync(path.join(site, name)).isFile())
      .sort();
    assert.deepEqual(files, [".gitignore", "content/home.md", "site.json", "theme/style.css"]);
    assert.equal(fs.existsSync(path.join(site, ".git")), false);
    const settings = fs.readFileSync(path.join(site, "site.json"), "utf8");
    assert.match(settings, /^\{\n {2}"id": "[0-9a-f-]{36}",/);
    assert.equal(settings.includes(EXAMPLE_ID), false);
    assert.equal(
      fs.readFileSync(path.join(root, "examples", "minimal", "site.json"), "utf8"),
      SETTINGS,
    );
  });

  test("two new sites do not share an id", () => {
    const root = md2web({ checkout: false });
    const [one, two] = [fresh("site"), fresh("site")];
    for (const site of [one, two]) told(() => newSite({ folder: site, verbose: false, root }));
    const id = (/** @type {string} */ site) =>
      JSON.parse(fs.readFileSync(path.join(site, "site.json"), "utf8")).id;
    assert.notEqual(id(one), id(two));
  });

  test("a shipped example that lacks a file of a site's is copied without it", () => {
    const root = md2web({ checkout: false });
    fs.rmSync(path.join(root, "examples", "blank", ".gitignore"));
    const site = fresh("site");
    assert.equal(
      told(() => newSite({ folder: site, from: "blank", verbose: false, root })).status,
      0,
    );
    assert.equal(fs.existsSync(path.join(site, ".gitignore")), false);
    assert.ok(fs.existsSync(path.join(site, "site.json")));
  });

  test("a step that fails leaves no folder", () => {
    const root = md2web({ checkout: false });
    // The settings cannot be read: a folder where the file should be.
    const example = path.join(root, "examples", "blank");
    fs.rmSync(path.join(example, "site.json"));
    write(path.join(example, "site.json", "x"), "");
    const site = fresh("site");
    const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root }));
    assert.equal(done.status, 1);
    assert.deepEqual(
      done.lines.map(({ id }) => id),
      ["new-start", "new-failed"],
    );
    assert.equal(fs.existsSync(site), false);
  });

  test("a folder that exists is refused here too", () => {
    const root = md2web({ checkout: false });
    const site = fresh("exists");
    write(path.join(site, "mine.txt"), "mine");
    const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root }));
    assert.deepEqual(
      done.lines.map(({ id }) => id),
      ["new-exists"],
    );
    assert.deepEqual(fs.readdirSync(site), ["mine.txt"]);
  });
});

describe("a step that fails", () => {
  test("a git that does not know who commits: nothing is made, and it says how to tell it", () => {
    const root = md2web();
    const site = fresh("site");
    const { git, calls } = fakeGit({ failAt: 1 });
    const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root, git }));
    assert.equal(done.status, 1);
    assert.deepEqual(
      done.lines.map(({ id }) => id),
      ["new-no-identity"],
    );
    assert.equal(fs.existsSync(site), false);
    assert.deepEqual(steps(calls), ["var GIT_COMMITTER_IDENT"]);
  });

  // The calls of a whole new site after git said who commits: any of them may
  // be the one that fails.
  const ALL = 13;
  for (let failAt = 2; failAt <= ALL; failAt++) {
    // The first `branch -D` of each subtree, which is not a step that must work.
    const optional = [6, 10].includes(failAt);
    test(`call ${failAt}: ${optional ? "a branch that was not there is no failure" : "nothing is kept, and it says so"}`, () => {
      const root = md2web();
      const site = fresh("site");
      const { git, calls } = fakeGit({ failAt });
      const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root, git }));
      if (optional) {
        assert.equal(done.status, 0);
        return;
      }
      assert.equal(done.status, 1);
      assert.deepEqual(
        done.lines.map(({ id }) => id),
        ["new-start", "new-failed"],
      );
      assert.equal(fs.existsSync(site), false);
      // The branches of md2web that were made on the way are taken away.
      const last = calls.slice(-2);
      assert.deepEqual(
        last.map(({ args }) => args.join(" ")),
        ["branch -D new-site-engine", "branch -D new-site-reader"],
      );
      assert.deepEqual(
        last.map(({ cwd }) => cwd),
        [root, root],
      );
    });
  }

  test("a git that is not on the machine is a step that failed", () => {
    const root = md2web();
    const site = fresh("site");
    const path_ = process.env.PATH;
    process.env.PATH = fresh("no-tools");
    try {
      const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root }));
      assert.equal(done.status, 1);
      assert.equal(done.lines.at(-1).id, "new-failed");
      assert.equal(fs.existsSync(site), false);
    } finally {
      process.env.PATH = path_;
    }
  });
});

// With the real git, when the machine has it, and its subtree: the unit tests
// run in the build image, which has none. md2web in miniature is a repository
// of its own, so that nothing of the real one is touched.
const git = (/** @type {string[]} */ args, /** @type {string} */ cwd) =>
  spawnSync("git", args, { cwd, encoding: "utf8" });
const HAS_SUBTREE = git(["subtree"], work).status === 129;

describe("a new site, with git", {
  skip: !HAS_SUBTREE && "git subtree is not on this machine",
}, () => {
  const IDENTITY = {
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.org",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.org",
  };
  const was = { ...process.env };
  beforeEach(() => {
    Object.assign(process.env, IDENTITY);
  });
  afterEach(() => {
    for (const name of Object.keys(IDENTITY)) {
      if (was[name] === undefined) delete process.env[name];
      else process.env[name] = was[name];
    }
  });

  test("a repository of its own, the engine and the reader as subtrees, md2web's branches as they were", () => {
    const root = md2web();
    for (const args of [
      ["init", "--quiet"],
      ["add", "--all"],
      ["commit", "--quiet", "-m", "md2web"],
    ])
      assert.equal(git(args, root).status, 0, args.join(" "));
    const branches = git(["branch", "--list"], root).stdout;
    const site = fresh("site");
    const done = told(() => newSite({ folder: site, from: "quattro", verbose: false, root }));

    assert.equal(done.status, 0);
    assert.ok(fs.existsSync(path.join(site, "engine", "cli.js")));
    assert.ok(fs.existsSync(path.join(site, "reader", "index.js")));
    assert.equal(fs.existsSync(path.join(site, "dev")), false);
    for (const subtree of ["engine", "reader"]) {
      const pulled = git(
        ["log", "-1", "--format=%h", `--grep=^git-subtree-dir: ${subtree}$`],
        site,
      );
      assert.match(pulled.stdout, /\S/, subtree);
    }
    assert.equal(git(["status", "--porcelain"], site).stdout, "");
    assert.match(
      git(["log", "--format=%s"], site).stdout,
      /feat: a new site, made from md2web's example quattro/,
    );
    assert.equal(git(["branch", "--list"], root).stdout, branches);
    assert.notEqual(
      JSON.parse(fs.readFileSync(path.join(site, "site.json"), "utf8")).id,
      EXAMPLE_ID,
    );
  });

  test("a failure in the middle leaves no folder, no branch", () => {
    const root = md2web();
    // No commit in md2web: nothing to split.
    assert.equal(git(["init", "--quiet"], root).status, 0);
    const site = fresh("site");
    const done = told(() => newSite({ folder: site, from: "blank", verbose: false, root }));
    assert.equal(done.status, 1);
    assert.equal(fs.existsSync(site), false);
    assert.equal(git(["branch", "--list", "new-site-*"], root).stdout, "");
  });
});
