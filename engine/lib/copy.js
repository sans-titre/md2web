/* copy.js — a copy of the content alone, and the content restored from one:
 * what whoever writes the site asks for with "copy" and "restore".
 *
 * The content is what they wrote: content/, its texts and their images, and
 * content/site.md, their words for the whole site. Not the theme, the
 * site's settings, the engine or the built site, which come with the site's
 * repository and are made again from it. A copy is a .zip, which
 * every system opens with a double click, named after the site and the time,
 * put in the folder they chose. Files whose name starts with a dot are left
 * out both ways: a system's own (.DS_Store, ._name), never written by them.
 *
 * Restoring replaces content/ with the copy's, after a copy of
 * the content as it was: a restore can always be undone by restoring that
 * one. Nothing is built or sent: the site online stays as it is.
 *
 * bsdtar (libarchive) writes and reads the .zip. Under a UTF-8 locale it marks
 * a name that is not ASCII as UTF-8, so été.jpg keeps its name everywhere;
 * it never writes outside the folder it extracts into.
 *
 * → 0 done, 1 not done; the line printed says which and why. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { firstLanguage } from "./config.js";
import { readText } from "./files.js";
import { speak } from "./refusal.js";
import { done, notDone } from "./tell.js";

const KEPT = "content";
// The site's words, as a copy holds them (./content.js).
const SITE_TEXT = "content/site.md";
const SYSTEM_FILES = ["--exclude", ".*", "--exclude", "__MACOSX"];

/** @param {string[]} args @param {string} cwd @param {boolean} verbose */
function bsdtar(args, cwd, verbose) {
  const run = spawnSync("bsdtar", args, {
    cwd,
    env: { ...process.env, LC_ALL: "C.UTF-8" },
    encoding: "utf8",
    stdio: ["ignore", "pipe", verbose ? "inherit" : "pipe"],
  });
  return run.status === 0 ? run.stdout : undefined;
}

// The "title: …" line of a header, the site's name in its first language.
const TITLE_LINE = /^title:[ \t]*(.*\S)/m;

// <site>-<year>-<month>-<day>-<hhmm>.zip, the site's title in its first
// language (content/site.md), the time the machine's; -2, -3… when that
// minute already has one.
function archiveName(folder, paths) {
  const named = fs.existsSync(paths.SITE_TEXT)
    ? readText(paths.SITE_TEXT).match(TITLE_LINE)?.[1]
    : undefined;
  const site =
    String(named ?? "site")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "site";
  const now = new Date();
  const two = (n) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}-${two(now.getHours())}${two(now.getMinutes())}`;
  let name = `${site}-${stamp}.zip`;
  for (let n = 2; fs.existsSync(path.join(folder, name)); n++) name = `${site}-${stamp}-${n}.zip`;
  return name;
}

// The content as it is now, into folder. → the archive's name, or undefined.
// Written under a temporary name first: a copy that stops halfway never
// passes for a whole one.
function writeCopy(folder, paths, verbose) {
  const name = archiveName(folder, paths);
  const partial = path.join(folder, `.${name}.partial`);
  const done = bsdtar(
    ["--format", "zip", ...SYSTEM_FILES, "-cf", partial, KEPT],
    paths.ROOT,
    verbose,
  );
  if (done === undefined) {
    fs.rmSync(partial, { force: true });
    return undefined;
  }
  fs.renameSync(partial, path.join(folder, name));
  return name;
}

const isFolder = (folder) =>
  Boolean(folder) && fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory();

/** @param {{ paths: import("./paths.js").SitePaths, folder?: string, verbose: boolean }} options paths: the
 * site's (./paths.js); folder: where the copy goes */
function copy({ paths, folder, verbose }) {
  speak(firstLanguage(paths));
  if (!folder || !isFolder(folder)) {
    notDone("copy-no-folder");
    return 1;
  }
  const name = writeCopy(folder, paths, verbose);
  if (!name) {
    notDone("copy-failed");
    return 1;
  }
  done("copy-done", { file: name });
  return 0;
}

// What a copy holds: content/, its site.md with it, and nothing else once
// the system's own files are set aside.
function isCopy(listing) {
  const names = listing
    .split("\n")
    .filter(Boolean)
    .filter((n) => !n.split("/").some((part) => part.startsWith(".") || part === "__MACOSX"));
  return names.includes(SITE_TEXT) && names.every((n) => n.startsWith(`${KEPT}/`));
}

/** @param {{ paths: import("./paths.js").SitePaths, file?: string, verbose: boolean }} options paths: the
 * site's (./paths.js); file: the copy to restore */
function restore({ paths, file, verbose }) {
  const { ROOT, CACHE, CONTENT } = paths;
  speak(firstLanguage(paths));
  if (!file || !fs.existsSync(file)) {
    notDone("restore-no-file");
    return 1;
  }
  const listing = bsdtar(["-tf", file], ROOT, verbose);
  if (listing === undefined || !isCopy(listing)) {
    notDone("restore-not-a-copy", { file: path.basename(file) });
    return 1;
  }

  // The copy is read whole into a folder of its own before anything is
  // touched; only then the content in place is copied, then swapped.
  fs.mkdirSync(CACHE, { recursive: true });
  const work = fs.mkdtempSync(path.join(CACHE, "restore-"));
  try {
    const unpacked = path.join(work, "copy");
    fs.mkdirSync(unpacked);
    if (bsdtar(["-xf", file, ...SYSTEM_FILES], unpacked, verbose) === undefined) {
      notDone("restore-failed");
      return 1;
    }
    const kept = writeCopy(path.dirname(file), paths, verbose);
    if (!kept) {
      notDone("restore-failed");
      return 1;
    }
    const old = path.join(work, "old");
    fs.mkdirSync(old);
    if (fs.existsSync(CONTENT)) fs.renameSync(CONTENT, path.join(old, KEPT));
    fs.renameSync(path.join(unpacked, KEPT), CONTENT);
    done("restore-done", { file: path.basename(file), kept });
    return 0;
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

export { copy, restore };
