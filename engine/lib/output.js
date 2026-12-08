/* output.js — the one module that puts the pages and the site's files into
 * public/, and the table of addresses beside it: ./pages.js and ./site-files.js
 * say what to write, and write nothing themselves. Step 3, Write (./site.js).
 *
 * The images and the fonts are not here: they are converted or copied while
 * they are read, from a cache (./images.js, ./video.js, ./fonts.js). */

import fs from "node:fs";
import path from "node:path";

/** @typedef {{ file: string, bytes: string | Buffer }} OutputFile file: its
 * path under public/, e.g. "en/about.html" */

// Every file, in the order given, under folder (public/).
/** @param {string} folder @param {OutputFile[]} files */
function writeFiles(folder, files) {
  for (const { file, bytes } of files) {
    const to = path.join(folder, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, bytes);
  }
}

// The table of addresses (./routes.js), as JSON, at `file` (paths.ROUTES). The
// preview reads it at every request, possibly while a build writes it: the new
// table is made beside it, then put in its place in one step, so what is read
// is always one whole table.
/** @param {string} file @param {import("./routes.js").Routes} routes */
function writeRoutes(file, routes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = `${file}.new`;
  fs.writeFileSync(next, `${JSON.stringify(routes, null, 2)}\n`);
  fs.renameSync(next, file);
}

export { writeFiles, writeRoutes };
