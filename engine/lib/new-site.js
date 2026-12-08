/* new-site.js — a new site, made from one of md2web's examples: what whoever
 * starts a site asks for with "new" (`make new-site` today). The examples are
 * found beside the engine that runs, whatever folder the command is typed in.
 * A site that holds the engine as a copy (a git subtree) has no examples, and
 * has no history of the engine to hand on: it is refused, and a new site is
 * made with md2web's own.
 *
 * Installed, the package is the engine (docs/architecture.md, "The installed
 * engine"): the new folder holds the example's own files and nothing more,
 * its theme, its content as an example to write over, its settings with an id
 * of its own (a send refuses a host's folder that holds another site's id,
 * ./send.js). No engine, no git: the installed engine builds it.
 *
 * In md2web's checkout, where the engine is written, the new folder holds as
 * well the example's build and Makefile, is a git repository of its own, and
 * holds engine/ and reader/ as git subtrees of md2web (docs/architecture.md,
 * "How a site gets the engine"). Nothing of the example's identity goes with
 * it: not its id, not its snapshot/ or its history. Not dev/, which tests the
 * engine and stays in md2web. What git tracks in the example is what is
 * copied, so that what a build leaves there (public/, .cache/) never goes.
 *
 * The folder is made whole or not at all: a step that fails removes what was
 * made, and the branches of md2web that were made on the way. Those branches
 * are the new site's own, new-site-engine and new-site-reader, removed once
 * added: the shared *-split branches are made from main alone (`make subtree
 * split`), and a new site may be made from a chantier's branch.
 *
 * In the checkout there is nothing to do without git: it is looked for first
 * (./tools.js), then asked who commits, before anything is written. What git
 * says is shown with verbose only.
 *
 * → 0 made, 1 not done: the folder exists, the engine is a site's, git does
 * not know who commits, or a step failed. */

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { isCheckout, MD2WEB } from "./paths.js";
import { notDone, progress, done as told } from "./tell.js";

// The examples a site is made from, by the name the command takes, and the
// folder of examples/ that holds each: linden is the one a designer starts
// from (docs/designer-guide.md).
const EXAMPLES = { blank: "blank", linden: "minimal", quattro: "complete" };
const DEFAULT_EXAMPLE = "linden";

// What a site is made of, its own: what an installed engine builds.
const OWN_FILES = ["site.json", ".gitignore", "content", "theme"];
// What a site that holds its engine adds: its build, which imports the engine,
// its Makefile, which includes the engine's, and the model of its host's
// settings, which make reads.
const ENGINE_FILES = ["build.js", "Makefile", "deploy/targets.example.mk"];
// What a new site is made of in the checkout, as git tracks it in the example.
const FILES = [...OWN_FILES, ...ENGINE_FILES];
// The folders a site holds as subtrees, each from the branch of its history
// alone (`make subtree split`). Not dev/.
const SUBTREES = ["engine", "reader"];
const branchOf = (/** @type {string} */ subtree) => `new-site-${subtree}`;

// The id line of site.json, "id": "<anything>": what comes before the value is
// kept as written, so that the file keeps the example's layout.
const ID_LINE = /^([ \t]*"id":[ \t]*)"[^"]*"/m;

/** @typedef {(args: string[], cwd: string) => { ok: boolean, out: string, missing?: boolean }} Git */

// git, run in `cwd`. What it prints is read, never shown unless verbose, which
// puts it on stderr: stdout may be the JSON stream.
/** @param {boolean} verbose @returns {Git} */
const gitRunner = (verbose) => (args, cwd) => {
  const run = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", verbose ? "inherit" : "ignore"],
  });
  if (verbose && run.stdout) process.stderr.write(run.stdout);
  // missing: no git on the machine at all, which is not a git that does not
  // know who commits.
  const missing = /** @type {NodeJS.ErrnoException | undefined} */ (run.error)?.code === "ENOENT";
  return { ok: run.status === 0, out: run.stdout ?? "", missing };
};

// The new site's settings, its id its own.
/** @param {string} site */
function giveOwnId(site) {
  const settings = path.join(site, "site.json");
  const own = fs
    .readFileSync(settings, "utf8")
    .replace(ID_LINE, (_line, before) => `${before}"${crypto.randomUUID()}"`);
  fs.writeFileSync(settings, own);
}

// The new site's files, copied from the example as git tracks them.
/** @param {Git} git @param {string} example @param {string} site */
function copyExample(git, example, site) {
  const listed = git(["ls-files", "-z", "--", ...FILES], example);
  const files = listed.out.split("\0").filter(Boolean);
  if (!listed.ok || !files.includes("site.json")) throw new Error("the example's files");
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(site, file)), { recursive: true });
    fs.cpSync(path.join(example, file), path.join(site, file), { verbatimSymlinks: true });
  }
  giveOwnId(site);
}

// The new site's own files, copied from the example the package ships: what it
// holds is what the package put there, so no git is asked.
/** @param {string} example @param {string} site */
function copyShipped(example, site) {
  fs.mkdirSync(site, { recursive: true });
  for (const file of OWN_FILES.filter((own) => fs.existsSync(path.join(example, own))))
    fs.cpSync(path.join(example, file), path.join(site, file), { recursive: true });
  giveOwnId(site);
}

// A step of git that must work.
/** @param {Git} git @param {string[]} args @param {string} cwd */
function must(git, args, cwd) {
  if (!git(args, cwd).ok) throw new Error(`git ${args.join(" ")}`);
}

// The site's folder a git repository of its own, with the engine and the
// reader brought in as subtrees of md2web's folder `root`.
/** @param {Git} git @param {string} root @param {string} site @param {string} from */
function addSubtrees(git, root, site, from) {
  must(git, ["init", "--quiet"], site);
  must(git, ["add", "--all"], site);
  must(
    git,
    ["commit", "--quiet", "-m", `feat: a new site, made from md2web's example ${from}`],
    site,
  );
  for (const subtree of SUBTREES) {
    const branch = branchOf(subtree);
    // One left by a new site that failed is removed first.
    git(["branch", "-D", branch], root);
    must(git, ["subtree", "split", `--prefix=${subtree}`, "-b", branch], root);
    must(git, ["subtree", "add", `--prefix=${subtree}`, root, branch, "--squash"], site);
    must(git, ["branch", "-D", branch], root);
  }
}

/** @param {{ folder?: string, from?: string, verbose: boolean, root?: string, git?: Git }} options
 * folder: where the new site goes; from: the example's name; root: the folder that
 * holds the engine and its examples, and git: how git is run, which a test hands over */
function newSite({ folder = "", from = DEFAULT_EXAMPLE, verbose, root = MD2WEB, git }) {
  const run = git ?? gitRunner(verbose);
  const example = path.join(
    root,
    "examples",
    EXAMPLES[/** @type {keyof typeof EXAMPLES} */ (from)],
  );
  if (!fs.existsSync(path.join(example, "site.json"))) {
    notDone("new-in-site");
    return 1;
  }
  const site = path.resolve(folder);
  if (fs.existsSync(site)) {
    notDone("new-exists", { folder });
    return 1;
  }

  const checkout = isCheckout(root);
  // The new site's history starts with a commit, which git signs with a name
  // and an address: asked of it before anything is written, as the commit
  // would fail halfway. Asked outside any repository, as the new one only
  // gets what the machine's settings say (md2web's own may name someone).
  if (checkout) {
    const who = run(["var", "GIT_COMMITTER_IDENT"], path.parse(site).root);
    if (!who.ok && !who.missing) {
      notDone("new-no-identity");
      return 1;
    }
  }

  progress("new-start");
  try {
    if (checkout) {
      copyExample(run, example, site);
      addSubtrees(run, root, site, from);
    } else copyShipped(example, site);
  } catch {
    fs.rmSync(site, { recursive: true, force: true });
    if (checkout) for (const subtree of SUBTREES) run(["branch", "-D", branchOf(subtree)], root);
    notDone("new-failed");
    return 1;
  }
  told("new-done", { folder });
  return 0;
}

export { EXAMPLES, newSite, OWN_FILES };
