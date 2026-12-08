/* watch.js — the files of a site, watched: what a preview that stays up
 * (./preview.js) is told when one is saved.
 *
 * Node watches a folder and all it holds by itself on Linux (fs.watch,
 * recursive). An editor saves a file in several moves (a copy, a rename, a
 * write), so a save is told once, when the folder has been quiet for a
 * moment; a save made while the site is being built again is told once that
 * build is over, never in the middle of it. The files an editor keeps beside
 * the one it edits (Vim's .name.swp, Emacs's name~) are no change of the
 * site: a file whose name starts with a dot or ends with ~ is left out.
 *
 * A file at the top of the site (site.json) is watched through its folder:
 * an editor that saves by renaming a new copy over it would leave a watch on
 * the file itself watching nothing. */

import fs from "node:fs";
import path from "node:path";

// How long the folders stay quiet before a save is told, in milliseconds.
const QUIET = 150;

// An editor's file beside the one it edits, or a file the site hides.
const ignored = (file) => {
  const name = path.basename(file);
  return name.startsWith(".") || name.endsWith("~");
};

// root: the site's folder. names: what to watch in it, a folder and all it
// holds (content, theme) or a file (site.json). changed: what to do on a
// save, (files) => a promise or nothing, the files saved since the last time
// as root names them (theme/style.css); not called again before it is done.
// → stop(), which watches no more.
/** @param {string} root @param {string[]} names @param {(files: string[]) => unknown} changed @param {{ quiet?: number }} [options] */
function watch(root, names, changed, { quiet = QUIET } = {}) {
  /** @type {Set<string>} */
  const saved = new Set();
  /** @type {NodeJS.Timeout | undefined} */
  let timer;
  let busy = false;

  async function tell() {
    if (busy || !saved.size) return;
    busy = true;
    const files = [...saved].sort();
    saved.clear();
    try {
      await changed(files);
    } finally {
      busy = false;
    }
    // Saved while it was built again: told now.
    if (saved.size) later();
  }
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(tell, quiet);
  };

  /** @param {string} file */
  const save = (file) => {
    if (ignored(file)) return;
    saved.add(file);
    later();
  };
  const isFolder = (name) =>
    fs.statSync(path.join(root, name), { throwIfNoEntry: false })?.isDirectory();
  const folders = names.filter(isFolder);
  const files = names.filter((name) => !folders.includes(name));
  const watchers = [
    ...folders.map((folder) =>
      fs.watch(path.join(root, folder), { recursive: true }, (_event, name) => {
        if (name) save(path.join(folder, name));
      }),
    ),
    fs.watch(root, (_event, name) => {
      if (name && files.includes(name)) save(name);
    }),
  ];

  return function stop() {
    clearTimeout(timer);
    for (const watcher of watchers) watcher.close();
  };
}

export { watch };
