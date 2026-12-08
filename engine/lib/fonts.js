/* fonts.js — fonts, content-addressed like the images.
 *
 * .htaccess serves woff2 immutable for a year, so a font at a fixed URL can
 * never reach a visitor who already has it. The hash in the name moves only
 * when the bytes do, which is what makes that cache safe.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fail } from "./designer.js";

// What a browser loads from theme/fonts/: the rest (a licence, the theme's
// own data about its fonts) stays out of public/.
const FONT_FILES = [".woff2", ".woff"];

// Copies every font into public/fonts/<name>.<hash>.woff2. Returns the map from
// the URL written in the sources to the one that ships.
function copyFonts(fontsDir, outputDir) {
  const urls = new Map();
  // A theme ships the fonts it is set in: none would leave the browser's own,
  // a font no one chose.
  const files = fs.existsSync(fontsDir)
    ? fs.readdirSync(fontsDir).filter((f) => FONT_FILES.includes(path.extname(f)))
    : [];
  if (!files.length) fail("theme-fonts-missing");
  const dest = path.join(outputDir, "fonts");
  fs.mkdirSync(dest, { recursive: true });
  for (const file of files) {
    const bytes = fs.readFileSync(path.join(fontsDir, file));
    const hash = crypto.createHash("sha1").update(bytes).digest("hex").slice(0, 8);
    const ext = path.extname(file);
    const hashed = `${path.basename(file, ext)}.${hash}${ext}`;
    fs.writeFileSync(path.join(dest, hashed), bytes);
    urls.set(`/fonts/${file}`, `/fonts/${hashed}`);
  }
  return urls;
}

// Split/join rather than a regex: a file name is not a pattern.
const rewrite = (text, urls) => [...urls].reduce((s, [from, to]) => s.split(from).join(to), text);

// A @font-face, and an address of theme/fonts/ in its src.
const FONT_FACE = /@font-face\s*\{[^}]*\}/g;
const FONT_URL = /url\(\s*['"]?(\/fonts\/[^'")\s]+)['"]?\s*\)/g;

// The unicode-range of a @font-face: a font cut in subsets has one per subset,
// each file serving only the characters it holds.
const UNICODE_RANGE = /unicode-range\s*:\s*([^;}]+)/i;
// One of its ranges: U+0041, U+0000-00FF, or U+00?? (every code point from
// U+0000 to U+00FF).
const RANGE_ITEM = /^u\+([0-9a-f?]{1,6})(?:-([0-9a-f]{1,6}))?$/i;

// Whether a unicode-range holds the code point.
function holds(range, point) {
  return range.split(",").some((item) => {
    const bounds = item.trim().match(RANGE_ITEM);
    if (!bounds) return false;
    const [, from, to] = bounds;
    const low = Number.parseInt(from.replace(/\?/g, "0"), 16);
    const high = Number.parseInt(to ?? from.replace(/\?/g, "f"), 16);
    return low <= point && point <= high;
  });
}

// What a face must hold to be preloaded: U+0041, the letter A, which a font's
// latin subset has and its other subsets have not.
const A = 0x41;

// The fonts a sheet declares, one per @font-face: its first woff2, the one a
// page preloads (as="font" type="font/woff2"). Only a face with no
// unicode-range, or one that holds "A", is preloaded: a font cut in subsets
// (Inter's latin, latin-ext, cyrillic…) preloads the file every page uses,
// the others are fetched when a page's text needs them. In the order of the
// sheet, each once.
function declaredFonts(css) {
  const found = (css.match(FONT_FACE) ?? []).flatMap((face) => {
    const range = face.match(UNICODE_RANGE)?.[1];
    if (range !== undefined && !holds(range, A)) return [];
    const woff2 = [...face.matchAll(FONT_URL)].map((m) => m[1]).find((u) => u.endsWith(".woff2"));
    return woff2 ? [woff2] : [];
  });
  return [...new Set(found)];
}

// A sheet of the theme, its fonts at their hashed addresses. A @font-face
// that names a file theme/fonts/ does not have stops the build, naming the
// sheet. file: the sheet, as the designer reads it (theme/style.css).
function rewriteSheet(css, urls, file) {
  for (const face of css.match(FONT_FACE) ?? [])
    for (const [, url] of face.matchAll(FONT_URL))
      if (!urls.has(url)) fail("theme-font-missing", { file, font: url.slice("/fonts/".length) });
  return rewrite(css, urls);
}

export { copyFonts, declaredFonts, rewrite, rewriteSheet };
