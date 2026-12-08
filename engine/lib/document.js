/* document.js — the page around the frame: <!doctype html>, <html lang>, the
 * whole <head> and the <body> element with its classes
 * (engine/document.html). The theme's frame brick writes what goes inside
 * <body> and nothing else: the head is the engine's alone, so a theme's
 * designer never writes a description, a canonical address or a share card
 * line, and the head cannot drift from one theme to another.
 *
 * The body's classes let a theme's CSS aim at a page with no HTML of its own:
 * its kind, then its name, then, for an entry, the folder it is in, then the
 * brick that made it (docs/bricks.md). The CSS of a theme that names its own
 * bricks (body.project) keeps working.
 */

import path from "node:path";
import { readText } from "./files.js";
import { stripHtml } from "./strip.js";
import { render } from "./template.js";

// Chromium renders a link ahead once the pointer is on it: a click is then
// nearly instant, and nothing loads that the reader has not reached for
// ("moderate" only: "immediate" is not a value the W3C validator accepts).
// Other browsers ignore the block. The same on every page.
const SPECULATION = JSON.stringify(
  {
    prerender: [{ where: { href_matches: "/*" }, eagerness: "moderate" }],
  },
  null,
  2,
);

// One preload per font the page's CSS declares, {{> preload site.fonts}}.
// crossorigin: a font is fetched anonymously whatever its origin, and a
// preload without it is fetched twice.
const PIECES = {
  preload: '<link rel="preload" href="{{href}}" as="font" type="font/woff2" crossorigin>',
};

const TEMPLATE = stripHtml(readText(path.join(import.meta.dirname, "..", "document.html")));

// The classes of the <body>, in the order a designer reads them: the kind of
// page, its name, the folder an entry is in, the theme's brick. None twice
// (a brick named after its kind adds nothing). → one string.
//   kind    "home", "page", "list", "entry" or "not-found"
//   name    the file or folder the page is made from, without ".md"; none for
//           the 404, which is no file
//   folder  the folder an entry is in, "in-<folder>"
//   brick   the theme's brick that made the page, kept so that a CSS rule
//           aimed at body.<brick> goes on working
/** @param {{ kind: string, name?: string, folder?: string, brick?: string | null }} page */
function bodyClass({ kind, name, folder, brick }) {
  const classes = [
    kind,
    ...(folder ? [`in-${folder}`] : []),
    ...(name ? [`page-${name}`] : []),
    ...(brick ? [brick] : []),
  ];
  return [...new Set(classes)].join(" ");
}

// The page, written: the head from what the engine knows of it, the body
// from the frame's HTML.
//   page    lang, title, name, description, url, type, locale, image
//           (url, type, width, height, alt), and the HTML the engine writes:
//           locales, robots, alternates, data
//   site    title, fonts (a list: href), styles, script
//   body    class (bodyClass), frame: what the theme's frame wrote
/** @param {{ page: Record<string, any>, site: Record<string, any>, body: { class: string, frame: string } }} values */
function writeDocument({ page, site, body }) {
  return render(TEMPLATE, { page, site: { ...site, speculation: SPECULATION }, body }, (name) => {
    if (!Object.hasOwn(PIECES, name)) throw new Error(`document: no piece ${name}`);
    return PIECES[name];
  });
}

export { bodyClass, writeDocument };
