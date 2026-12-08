/* links.js — internal link checker, run at the end of every build.
 *
 * Checked against the URLs page() declares (./site.js), not against the disk: the
 * filesystem deliberately does not mirror the URL shape, so checking the disk
 * would reject every correct link and accept every stale .html one.
 * A dead link fails the build.
 */

import fs from "node:fs";
import path from "node:path";
import { once, refuse } from "./refusal.js";
import { fileUrl } from "./urls.js";

// Assets answer at their own path. Pages are left out on purpose: they only
// answer extensionless, which is what makes a leftover ".html" link an error.
function assetUrls(dir, prefix = "") {
  const urls = new Set();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const url = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) {
      for (const nested of assetUrls(path.join(dir, entry.name), url)) urls.add(nested);
    } else if (!entry.name.endsWith(".html") && !entry.name.endsWith(".br")) {
      // .br: a transport artefact, reached by negotiation, never linked.
      urls.add(url);
    }
  }
  return urls;
}

function htmlFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...htmlFiles(full));
    else if (entry.name.endsWith(".html")) files.push(full);
  }
  return files;
}

const LINK = /(?:href|src)="([^"]*)"/g;
const SRCSET = /srcset="([^"]*)"/g;

// The URL a page file answers at (./urls.js).
const pageUrlOf = (outputDir, file) => fileUrl(path.relative(outputDir, file));

// Throws listing every dead link, so one run shows the whole damage.
// A link's #anchor must be an id on the page it points to. drafts: the
// entries left out of a send, { file, address } (./build-context.js): a link
// to one is told as such, not as a dead one.
/** @param {string} outputDir @param {Iterable<string>} pageUrls @param {{ file: string, address: string }[]} [drafts] */
function checkLinks(outputDir, pageUrls, drafts = []) {
  const known = new Set([...pageUrls, ...assetUrls(outputDir)]);
  const files = htmlFiles(outputDir);
  const ids = new Map(
    files.map((f) => [
      pageUrlOf(outputDir, f),
      new Set([...fs.readFileSync(f, "utf8").matchAll(/ id="([^"]*)"/g)].map((m) => m[1])),
    ]),
  );
  const dead = [];
  const toDrafts = [];
  const draftOf = new Map(drafts.map(({ file, address }) => [address, file]));
  let checked = 0;

  const check = (href, file) => {
    // "//host/…" is protocol-relative, external despite the leading slash.
    if (!href.startsWith("/") || href.startsWith("//")) return;
    const [target, anchor] = href.split("?")[0].split("#");
    if (!target) return; // bare "#anchor" on the current page
    checked += 1;
    // Named by its address, as the author sees the page: /en/about.
    const from = `/${path.relative(outputDir, file).replace(/\.html$/, "")}`;
    if (!known.has(target) && draftOf.has(target)) {
      const draft = draftOf.get(target);
      toDrafts.push({ shown: `  ${from} → ${href} (${draft})`, page: from, href, draft });
    } else if (!known.has(target) || (anchor && !ids.get(target)?.has(anchor)))
      dead.push({ shown: `  ${from} → ${href}`, page: from, href });
  };

  for (const file of files) {
    const html = fs.readFileSync(file, "utf8");
    for (const [, href] of html.matchAll(LINK)) check(href, file);
    // The URL is the first token of each comma-separated candidate.
    for (const [, set] of html.matchAll(SRCSET)) {
      for (const candidate of set.split(",")) check(candidate.trim().split(/\s+/)[0], file);
    }
  }

  if (toDrafts.length) refuse("links-to-drafts", { items: once(toDrafts) });
  if (dead.length) refuse("dead-links", { items: dead });
  return checked;
}

export { checkLinks };
