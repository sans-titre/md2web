/* plan.js — what a send has to do: the built site set against what the host
 * holds.
 *
 * The host is not asked file by file. The last send left a manifest at the
 * root of the target, every file with the sha256 of its bytes: reading that
 * one file says what is there, whatever the size of the site. A host with
 * none has its folder listed once instead (./send.js), every file of unknown
 * content.
 *
 * A file of unknown content (null) is sent again if the site has it, removed
 * if not: one a send was about to write or remove when the manifest was left
 * (unsettled(), below), or one found in a folder with no manifest.
 *
 * Nothing here talks to a host: the lists below are what any of them is asked
 * to do, in this order, which keeps the site whole while it is sent and after
 * a send that stops halfway:
 *
 *   folders  the folders the host lacks, a parent before its children
 *   add      the files it lacks: what pages point to (images, fonts) first,
 *            then the pages. Nothing online points to them yet
 *   replace  the files that changed; .htaccess last, the one file that makes
 *            new addresses live, once every page it names is there
 *   remove   what the site no longer has, once nothing points to it
 *   emptied  the folders left with nothing, a child before its parent
 *
 * The manifest frames the rest (./send.js): left first with what is about to
 * change marked unknown, and last as the site is. It never says more than
 * what is there, and never forgets a file the engine put there. */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// A name Apache refuses to serve, as it does .htaccess. What it holds is no
// secret all the same: the files of a public site.
const MANIFEST = ".ht-site-manifest.json";
// 2: the site named by its id, no longer by its address. A manifest of
// another format counts for none: the folder is listed and mirrored.
const FORMAT = 2;

// The file that turns addresses into pages: sent after every page.
const SWITCH = ".htaccess";
const isPage = (file) => /\.html(\.br)?$/.test(file);

// Every file under dir → { "en/about.html": sha256 of its bytes }, sorted,
// named as the host names them.
/** @param {string} dir @returns {Record<string, string>} */
function inventory(dir) {
  const names = /** @type {string[]} */ (fs.readdirSync(dir, { recursive: true }));
  const files = names
    .filter((name) => fs.statSync(path.join(dir, name)).isFile())
    .map((name) => [
      name.split(path.sep).join("/"),
      crypto
        .createHash("sha256")
        .update(fs.readFileSync(path.join(dir, name)))
        .digest("hex"),
    ]);
  return Object.fromEntries(files.sort(([a], [b]) => (a < b ? -1 : 1)));
}

// The folders that hold these files, every level: a/b/c.html → a, a/b.
function foldersOf(files) {
  const folders = new Set();
  for (const file of files) {
    const levels = file.split("/").slice(0, -1);
    for (let depth = 1; depth <= levels.length; depth++)
      folders.add(levels.slice(0, depth).join("/"));
  }
  return folders;
}

/**
 * @param {Record<string, string>} local what the site is made of
 * @param {Record<string, string | null>} remote what the host holds
 */
function plan(local, remote) {
  const files = Object.keys(local);
  const lacking = files.filter((file) => !(file in remote));
  const changed = files.filter((file) => file in remote && remote[file] !== local[file]);
  const here = foldersOf(files);
  const there = foldersOf(Object.keys(remote));
  return {
    folders: [...here].filter((folder) => !there.has(folder)).sort(),
    add: [...lacking.filter((file) => !isPage(file) && file !== SWITCH), ...lacking.filter(isPage)],
    replace: [
      ...changed.filter((file) => file !== SWITCH),
      ...[...lacking, ...changed].filter((file) => file === SWITCH),
    ],
    remove: Object.keys(remote).filter((file) => !(file in local)),
    emptied: [...there]
      .filter((folder) => !here.has(folder))
      .sort()
      .reverse(),
  };
}

// What the manifest says while a send runs: every file about to be written
// or removed is of unknown content until the send ends. A send cut short
// leaves that behind, and the next one settles those files.
/**
 * @param {Record<string, string | null>} remote what the host holds
 * @param {{ add: string[], replace: string[], remove: string[] }} steps
 * @returns {Record<string, string | null>}
 */
function unsettled(remote, steps) {
  const files = { ...remote };
  for (const file of [...steps.add, ...steps.replace, ...steps.remove]) files[file] = null;
  return files;
}

// The manifest a send leaves behind: whose site it is (its id, and its
// address to name it by), and its files.
/** @param {{ id: string, url: string }} site @param {Record<string, string | null>} files */
function writeManifest({ id, url }, files) {
  return `${JSON.stringify({ format: FORMAT, id, url, files }, null, 1)}\n`;
}

// What a manifest says → { id, url, files }; undefined for one that cannot be
// read (cut, not JSON, of another format): it counts for none.
/** @param {string} text @returns {{ id: string, url: string, files: Record<string, string | null> } | undefined} */
function readManifest(text) {
  try {
    const { format, id, url, files } = JSON.parse(text);
    if (format !== FORMAT || typeof id !== "string" || typeof files !== "object" || !files)
      return undefined;
    return { id, url: String(url), files };
  } catch {
    return undefined;
  }
}

export { inventory, MANIFEST, plan, readManifest, unsettled, writeManifest };
