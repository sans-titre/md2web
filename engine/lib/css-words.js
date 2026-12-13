/* css-words.js — what a theme's CSS tells the engine. The words a client may
 * write beyond the bricks' own, and the width of its column, which sizes the
 * images (columnFit).
 *
 * The words: the
 * classes the theme's CSS names. {right} after an image and "::: hours" are
 * accepted if a selector names .right or .hours, and refused, listing the
 * words the theme names, otherwise (docs/bricks.md, "The CSS is the
 * declaration"). The reading of a stylesheet is the reader's, shared with
 * md2pdf (reader/styled.js); this file finds the stylesheets of a theme and
 * makes of the words what the reader is handed.
 */

import fs from "node:fs";
import path from "node:path";
import { classesIn } from "../../reader/index.js";
import { readText } from "./files.js";
import { stripCss } from "./strip.js";

// The classes the engine writes itself, which are no word for a client: the
// ones its bricks put in (engine/bricks/), the kinds of page it gives the
// <body> (./document.js), and the "page-<name>" and "in-<folder>" that follow.
const ENGINE_CLASSES = [
  "site-name",
  "entries",
  "languages",
  "home",
  "page",
  "list",
  "entry",
  "not-found",
];
const ENGINE_PREFIXES = /^(?:page|in)-/;

// @import "x.css", @import 'x.css', @import url(x.css), @import url("x.css"):
// the address is one of the three groups.
const IMPORT = /@import\s+(?:url\(\s*)?(?:"([^"]*)"|'([^']*)'|([^\s"')]+))/g;
// An address that leads off the theme's folder: it has a scheme or starts
// with "//".
const REMOTE = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

const isInside = (folder, file) => {
  const relative = path.relative(folder, file);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
};

// The text of a sheet of the theme, then of each file it @imports from the
// theme's folder, and theirs in turn: what the designer's CSS is made of. An
// address that leads outside the folder, or to a file that is not there, is
// left aside: the engine ships none of it, and tells nothing of it here.
// file: the sheet; folder: the theme's.
/** @param {string} file @param {string} folder @param {Set<string>} [seen] @returns {string[]} */
function sheetTexts(file, folder, seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(file)) return [];
  seen.add(file);
  const text = readText(file);
  const imported = [...stripCss(text).matchAll(IMPORT)]
    .map(([, double, single, bare]) => double ?? single ?? bare)
    .filter((address) => address && !REMOTE.test(address))
    .map((address) => path.resolve(path.dirname(file), address))
    .filter((target) => isInside(folder, target));
  return [text, ...imported.flatMap((target) => sheetTexts(target, folder, seen))];
}

// The words the sheets' selectors name, less the engine's own classes, in
// alphabetical order, so that a refusal lists them the same way each time.
/** @param {string[]} sheets @returns {string[]} */
function cssWords(sheets) {
  const named = new Set(sheets.flatMap(classesIn));
  return [...named]
    .filter((name) => !ENGINE_CLASSES.includes(name) && !ENGINE_PREFIXES.test(name))
    .sort();
}

// --width-text: 40rem; — the column a text is read in, as the designer names
// it, in px, rem or em: the one value a sizes attribute can say as it is.
const WIDTH_TEXT = /--width-text\s*:\s*(\d+(?:\.\d+)?(?:px|rem|em))\s*[;}]/;

// The place an image of a text or a list takes at most, for its sizes
// ({{image.fit}}): the column once the screen is wider, the screen below it.
// No image laid out in the column is wider: a picture floated beside the
// text or in a grid is narrower, never blurred. The first --width-text of
// the sheets, the designer's; a sheet without one, or with a value the
// engine cannot say as it is (a calc()), leaves the whole screen's width,
// never less than an image may be shown at.
/** @param {string[]} sheets @returns {string} */
function columnFit(sheets) {
  const width = sheets.map((sheet) => stripCss(sheet).match(WIDTH_TEXT)).find(Boolean)?.[1];
  return width ? `(min-width: ${width}) ${width}, 100vw` : "100vw";
}

// What the reader is given to read a text (reader/read.js): the theme's
// bricks and modifiers, and each word of its CSS beside them. A word is
// a modifier of an image ({right}), and a box of Markdown ("::: hours"). A
// brick or a modifier of the same name stays what it is: a theme's brick that
// takes lines, pairs or images is not a box, and a modifier that takes a value
// or brings its HTML keeps doing so.
/** @param {{ layouts: Record<string, any>, modifiers: Record<string, any> }} theme @param {string[]} words */
function declare({ layouts, modifiers }, words) {
  const added = (known, make) => ({
    ...known,
    ...Object.fromEntries(words.filter((word) => !Object.hasOwn(known, word)).map(make)),
  });
  return {
    layouts: added(layouts, (word) => [word, { kind: "box" }]),
    modifiers: added(modifiers, (word) => [word, { on: ["image"], layout: false }]),
  };
}

export { columnFit, cssWords, declare, sheetTexts };
