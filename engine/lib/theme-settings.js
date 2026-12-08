/* theme-settings.js — theme/theme.json, read and checked: what holds for the
 * whole theme, and the links between the pages it names. A theme may have
 * none: the settings are then derived from content/, made of the engine's
 * bricks.
 */

import fs from "node:fs";
import path from "node:path";
import { LINK_TYPES } from "./bricks.js";
import { homeFile, ORDERS, SITE_LISTS, SITE_WORDS } from "./content.js";
import { fail } from "./designer.js";
import { readJson } from "./files.js";
import { languages } from "./i18n.js";

// The name of a word of the theme: what a brick writes in {{words.name}} and
// the client in a header line, "name_de" for its German: no "_" in it.
const WORD_NAME = /^[a-z][a-zA-Z0-9]*$/;

// The image widths of a theme with no theme.json: the ones Quattro and Linden
// have, so the sites that need nothing else write nothing.
const IMAGE_WIDTHS = [800, 1600];

// theme/theme.json, when the theme has one: what holds for the whole theme.
//   imageWidths   the widths every image is cut to, smallest first, set on
//                 the theme's layout (./images.js)
//   frame         the brick every page is made of, handed the page and the
//                 site, which writes what goes inside <body> and puts the
//                 page's own brick in (the head is the engine's,
//                 ./document.js): "skeleton"
//   home          the brick of the home page, whose text is content/home.md,
//                 named in the site's first language, accueil.md in French
//                 (./content.js): "landing"
//   pages         what else content/ makes pages of, each with the brick it
//                 is made of (./tree.js); none for a site of one page:
//                   "about.md": "text"     a file, one page;
//                                          or { "brick": "text" }
//                   "projects": { "list": "gallery", "entry": "project" }
//                                          a folder: projects.md beside it
//                                          is the page of the list, which puts in a piece
//                                          of its own per entry ({{> thumbnail
//                                          entries}}), and a page for each;
//                                          "order" too, optional: "newest"
//                                          (the default), "oldest" or "title"
//                 The nav is no setting of the theme: it is the site's
//                 structure, the client's, in content/site.md ("navigation").
// Each written in full: a file { brick }, a folder { list, entry, order }.
//   notFound      the brick of the page served on any unknown address, which
//                 has no file of its own; none when left out
//   words         the words the theme writes itself, by name, in every
//                 language of the site: "projects": { "en": "Projects",
//                 "fr": "Projets" }; a brick says {{words.projects}}, and the
//                 client may replace one in content/site.md (./bricks.js)
// What a text names is no setting: each brick's folder declares it
// (./bricks.js).
// frame, home and imageWidths are the least a theme.json holds.
// → { frame, home, imageWidths, pages, notFound, words }, the widths checked with
// the rest of the build's context (./build-context.js), the bricks of pages
// by loadTheme, once the bricks are known.
function readSettings(paths) {
  const { THEME_SETTINGS } = paths;
  if (!fs.existsSync(THEME_SETTINGS)) return derivedSettings(paths);
  const {
    frame,
    home,
    imageWidths,
    pages = {},
    notFound,
    words = {},
    ...unknown
  } = readJson(THEME_SETTINGS);
  const extra = Object.keys(unknown);
  if (extra.length) fail("theme-json-unknown", { extra: extra.map((k) => `"${k}"`).join(", ") });
  if (typeof frame !== "string" || !/^[\w-]+$/.test(frame)) fail("theme-frame");
  const named = (value) => typeof value === "string" && /^[\w-]+$/.test(value);
  if (!named(home)) fail("theme-home");
  const written = {};
  for (const [name, made] of Object.entries(pages)) {
    const file = name.endsWith(".md");
    const folder = /^[\w-]+$/.test(name);
    if (!file && !folder) fail("theme-pages-name", { name });
    if (name === homeFile()) fail("theme-pages-home", { name });
    // A folder's page is the file of its name beside it: the home's text, for
    // a folder named as the home.
    if (folder && `${name}.md` === homeFile()) fail("theme-pages-folder-home", { name });
    if (file && Object.hasOwn(pages, name.slice(0, -3)))
      fail("theme-pages-folder-page", { name, folder: name.slice(0, -3) });
    const given = typeof made === "string" && file ? { brick: made } : made;
    const { brick, list, entry, order, nav, ...others } =
      given && typeof given === "object" && !Array.isArray(given) ? given : {};
    // Told by name, as a theme written before the nav was the client's has it.
    if (nav !== undefined) fail("theme-pages-nav", { name });
    if (file) {
      if (
        !named(brick) ||
        list !== undefined ||
        entry !== undefined ||
        order !== undefined ||
        Object.keys(others).length
      )
        fail("theme-pages-file", { name });
      written[name] = { brick };
      continue;
    }
    if (!named(list) || !named(entry) || brick !== undefined || Object.keys(others).length)
      fail("theme-pages-folder", { name });
    written[name] = { list, entry, ...(order !== undefined && { order }) };
    if (order !== undefined && !Object.hasOwn(ORDERS, order))
      fail("theme-pages-order", {
        name,
        orders: Object.keys(ORDERS)
          .map((o) => `"${o}"`)
          .join(", "),
        order: JSON.stringify(order),
      });
  }
  if (notFound !== undefined && !named(notFound)) fail("theme-not-found");
  checkWords(words);
  return { frame, home, imageWidths, pages: written, notFound, words };
}

// What a theme with no theme.json is made of: the engine's bricks (the frame,
// the page, the list, the 404, engine/bricks/) and what content/ holds. Every
// .md file is a page, but site.md (the site's words), the home's text and the
// drafts ("_" first); every folder is a list, its entries pages, by title,
// its own text the file of its name beside it (the folder's page, which the
// Read step asks for, so a folder with none is told to the client).
// → readSettings' answer.
function derivedSettings({ CONTENT, SITE_TEXT }) {
  const found = fs.existsSync(CONTENT)
    ? fs
        .readdirSync(CONTENT, { withFileTypes: true })
        .filter((entry) => !entry.name.startsWith("_"))
        .sort((a, b) => (a.name < b.name ? -1 : 1))
    : [];
  const folders = new Set(found.filter((entry) => entry.isDirectory()).map((entry) => entry.name));
  const pages = {};
  for (const { name } of found) {
    if (folders.has(name)) {
      pages[name] = { list: "list", entry: "page", order: "title" };
      continue;
    }
    const own = name.endsWith(".md") && path.join(CONTENT, name) !== SITE_TEXT;
    // The home's text, and a folder's own page, are no page of their own.
    if (!own || name === homeFile() || folders.has(path.basename(name, ".md"))) continue;
    pages[name] = { brick: "page" };
  }
  return {
    frame: "frame",
    home: "page",
    imageWidths: IMAGE_WIDTHS,
    pages,
    notFound: "not-found",
    words: {},
  };
}

// "words": each a name a header line can give, none of the site's own words
// (the title, the footer…: content/site.md's already), each in every
// language of the site, so that the site works with the theme's alone.
function checkWords(words) {
  const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
  if (!isObject(words)) fail("theme-words-shape");
  for (const [name, said] of Object.entries(words)) {
    if (!WORD_NAME.test(name)) fail("theme-word-name", { name });
    if ([...SITE_WORDS, ...SITE_LISTS].includes(name)) fail("theme-word-site", { name });
    if (!isObject(said)) fail("theme-words-shape");
    for (const lang of languages())
      if (typeof said[lang] !== "string" || !said[lang].trim())
        fail("theme-word-language", { name, lang });
  }
}

// A field that links a page to the entries of a folder is named after that
// folder, which "pages" has to hold: the name is in one place only, the one
// the client sees in content/. "entries" is written in the page's header;
// "inverse" is the other end, written nowhere, so it is an entry's alone and
// the folder it names must pick this one's entries. "folder" is written
// nowhere either: every entry of that folder. A folder's own page takes
// neither "entries" nor "inverse", and no "folder" of itself: it lists its
// folder already.
// pages: readSettings'. fields: a brick's name → { fields, label }.
function checkLinks(pages, fields) {
  const folders = Object.entries(pages).filter(([, made]) => !made.brick);
  const entryFields = new Map(folders.map(([name, made]) => [name, fields(made.entry).fields]));
  const links = (brick) =>
    Object.entries(fields(brick).fields).filter(([, type]) => LINK_TYPES.includes(type));
  // folder: the one the page is an entry of, none for a file.
  function check(brick, folder) {
    const { label } = fields(brick);
    for (const [key, type] of links(brick)) {
      if (!entryFields.has(key)) fail("theme-link-no-folder", { label, key, type });
      if (type === "entries" || type === "folder") continue;
      if (!folder) fail("theme-inverse-not-entry", { label, key });
      if (entryFields.get(key)[folder] !== "entries")
        fail("theme-inverse-unpicked", { label, key, folder });
    }
  }
  for (const [name, made] of Object.entries(pages)) {
    if (made.brick) {
      check(made.brick, null);
      continue;
    }
    check(made.entry, name);
    const own = links(made.list).find(([key, type]) => type !== "folder" || key === name);
    const listLabel = own && fields(made.list).label;
    if (own?.[1] === "folder") fail("theme-list-own-folder", { label: listLabel, key: own[0] });
    if (own) fail("theme-list-field", { label: listLabel, key: own[0], type: own[1] });
    check(made.list, null);
  }
}

export { checkLinks, readSettings };
