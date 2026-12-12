/* verify.js — public/ checked as a whole, once everything is on disk: every
 * page under the site's weight limit if it sets one, every internal link
 * alive; then the build's summary. Step 4, Verify (./site.js).
 */

import fs from "node:fs";
import path from "node:path";
import { fail } from "./designer.js";
import { checkLinks } from "./links.js";
import { once, place, refuse, say } from "./refusal.js";
import { note } from "./tell.js";

// A size in bytes, as the summary shows it.
const inKb = (bytes) => (bytes / 1024).toFixed(1);

// Every file under folder: how many, how many bytes.
function measure(folder) {
  let files = 0;
  let bytes = 0;
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const entryPath = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      const inside = measure(entryPath);
      files += inside.files;
      bytes += inside.bytes;
    } else {
      files += 1;
      bytes += fs.statSync(entryPath).size;
    }
  }
  return { files, bytes };
}

// accounts: what ./pages.js kept while writing. weightLimit: in bytes, or null.
// paths: the site's (./paths.js). drafts: the build's (./build-context.js),
// which a link of a sent page may not lead to.
/**
 * @param {{ emittedUrls: Set<string>, overLimit: { page: string, weight: number }[], titles?: { url: string, titles: number, file?: string, heading?: string }[], compressed: { files: number, raw: number, br: number } }} accounts
 * @param {number | null} weightLimit
 * @param {{ OUTPUT: string }} paths
 * @param {{ file: string, address: string }[]} [drafts]
 */
function verify(
  { emittedUrls, overLimit, titles = [], compressed },
  weightLimit,
  { OUTPUT },
  drafts = [],
) {
  // A page has one main title at most. A second one the text wrote (a "#")
  // is the client's, told at that line, every page at once; with no "#" in
  // the text, both are the theme's.
  const written = titles.filter(({ heading }) => heading);
  if (written.length)
    refuse("titles-twice", {
      items: once(
        written.map(({ file, heading }) => ({
          shown: `  ${place({ file, at: heading })}`,
          file,
          at: heading,
        })),
      ),
    });
  const theme = titles.find(({ heading }) => !heading);
  if (theme) fail("theme-titles-twice", { url: theme.url, titles: theme.titles });
  // Every page over the limit is listed at once.
  if (weightLimit) {
    const kb = weightLimit / 1024;
    if (overLimit.length)
      refuse("pages-too-heavy", {
        kb,
        items: overLimit.map(({ page, weight }) => ({
          shown: `  ${say("page-weight", { page, weight })}`,
          page,
          weight,
        })),
      });
    note(`  ✓ ${say("built-weight", { kb })}`);
  }

  const checked = checkLinks(OUTPUT, emittedUrls, drafts);
  note(`  ✓ ${say("built-links", { count: checked })}`);

  // Written with each page (./pages.js); said here, with the rest of the summary.
  note(
    `  ✓ ${say("built-brotli", {
      count: compressed.files,
      raw: inKb(compressed.raw),
      compressed: inKb(compressed.br),
    })}`,
  );

  const total = measure(OUTPUT);
  note(`\n${say("built-total", { count: total.files, size: inKb(total.bytes) })}`);
}

export { verify };
