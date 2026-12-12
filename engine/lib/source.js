/* source.js — one Markdown source file, read: its frontmatter, typed by the
 * fields its collection declares, and its body in each language. What a
 * folder of them makes is ./content.js's business.
 *
 * The fields are the entry brick's (its brick.json, ./bricks.js), each one
 * required. The field types, and what each gives the entry:
 *   'text'      a translated text: "key" (first language), "key_de"… (the
 *               others, site.json's languages) → entry[key]
 *   'date'      2026 or 2026-01 → entry.year (shown, and handed to the
 *               bricks a text names) and entry.date (orders the list); one at most
 *   'image'     a picture → entry.image (the gallery's thumbnail, with the
 *               theme's modifiers; the page's share card); one at most
 *   'markdown'  the text under the header, "text": not empty
 *   'entries'   file names of the folder the field is named after, "people:
 *               anna, luca" → entry.named[key], as written; which entries
 *               they are is found once every folder is read (./tree.js)
 *   'inverse'   nothing: the other end of an 'entries', no line in the header
 *   'folder'    nothing: every entry of the folder the field is named after
 *   'computed'  nothing: a value the site's build.js computes (./computed.js)
 * "title" is one, as a 'text': the nav, the lists and the order use it.
 *
 * Every page also names itself in each language, in the frontmatter: the
 * file name is its slug in the first language (a folder's page, projects.md
 * beside it, the folder's name), "slug_de: nachtlinien" its slug in German,
 * the first's when it gives none; the home's text, the root, has none. The slugs are what a text's authors promise, a title is not
 * turned into one: correcting a typo in a title does not move a page.
 */

import path from "node:path";
import {
  codeLines,
  header,
  modifiers,
  modifierWords,
  readYear,
  typeset,
} from "../../reader/index.js";
import { fail } from "./designer.js";
import { readText } from "./files.js";
import { languages, splitLanguages } from "./i18n.js";
import { prepareImage, shareImage } from "./images.js";
import { markdown } from "./markdown.js";
import { noting, refuse, together } from "./refusal.js";
import { SLUG } from "./urls.js";

// A translated field from the frontmatter: "key" in the first language,
// "key_de"… in the others. No variant → a plain string; a missing one shows
// the first's (./i18n.js), and is a translation missing (readEntry). Each is
// set in its language's typography, as the text under the header is.
function field(meta, key) {
  if (meta[key] === undefined) return undefined;
  const [first, ...others] = languages();
  const variants = others.filter((lang) => meta[`${key}_${lang}`] !== undefined);
  const set = (name, lang) => typeset(String(meta[name]), lang);
  if (!variants.length) return set(key, first);
  return Object.fromEntries([
    [first, set(key, first)],
    ...variants.map((lang) => [lang, set(`${key}_${lang}`, lang)]),
  ]);
}

// A Markdown body in each language: the first language up to a "+++ xx"
// line, then each block in its own. A missing one shows the first's, and is
// a translation missing (missing, below). Each is read for its language
// anyway: a refusal points to the text of the language it is in.
// → { en: blocks, de: blocks, … } (./markdown.js)
// ctx (optional): image resolution context (see markdown.js). where: the
// file, named in an error.
function localizedBody(body, ctx, where) {
  const parts = splitLanguages(body, where);
  const [first, ...others] = languages();
  const texts = Object.fromEntries(languages().map((lang) => [lang, (parts[lang] || "").trim()]));
  const untranslated = !others.some((lang) => texts[lang]);
  if (ctx?.build && texts[first])
    for (const lang of others.filter((other) => !texts[other]))
      missing(ctx.build, where, lang, "text");
  // What a language has no text for is the first's, read as that language's.
  return Object.fromEntries(
    languages().map((lang) => [
      lang,
      markdown(texts[lang] || texts[first], {
        ...ctx,
        lang,
        untranslated: untranslated || !texts[lang],
      }),
    ]),
  );
}

// A text or a field the language has no version of, shown in the first's
// for now: told at the end of the Read step (./content.js), refused for a
// send, listed for a preview. field: the field's name, "text" for the body.
function missing(build, file, lang, field) {
  build.missingTranslations.push({ file, lang, field });
}

// The first line of a text that CommonMark makes a main title, an <h1>:
// "# …", or a line underlined with "===". Inside a code block it is text
// (reader/code-fences.js). → that line, as written, or undefined.
function mainHeading(body) {
  const lines = body.split("\n");
  const code = codeLines(lines);
  for (const [i, line] of lines.entries()) {
    if (code.has(i)) continue;
    if (/^ {0,3}#(?:[ \t]|$)/.test(line)) return line;
    const above = lines[i - 1];
    if (/^ {0,3}=+[ \t]*$/.test(line) && above?.trim() && !code.has(i - 1)) return above;
  }
  return undefined;
}

// "photo.jpg", or "photo.jpg {invert 8%}": the gallery's thumbnail, as the
// theme lays it out, and the same picture as the page's share card
// (og:image). It takes an image's modifiers but its layouts, as a text's
// image does (./markdown.js), handed to the list as "class" and "style": a
// layout is the theme's to choose for its lists, and refused. The share card
// is the picture whole: a modifier means what the theme's CSS makes of it,
// which a file cannot carry.
// Its words are read here; its file is only found and cut later, with every
// image of the build, in one pass: the thumbnail is added to `medias`, the
// list of what the entry names (./content.js), and filled then.
function readThumbnail(build, folder, written, prefix, file, medias) {
  const [, src, mods] = written.match(/^(.+?)\s*\{([^}]*)\}$/) || [null, written, ""];
  const where = { file, at: written };
  const layout = modifierWords(mods, build.theme, "image").find((word) => word.kind === "layout");
  if (layout) refuse("thumbnail-layout", { ...where, modifier: layout.word });
  const { classes, style } = modifiers(
    mods,
    withoutLayouts(build.theme),
    where,
    "image",
    "thumbnail-modifier",
  );
  const thumbnail = { class: classes.join(" ") || null, style, modifiers: classes };
  medias.push({
    file,
    run: () =>
      Object.assign(thumbnail, prepareImage(build, { folder, src, prefix, where }), {
        share: shareImage(build, { folder, src, prefix }),
      }),
  });
  return thumbnail;
}

// The theme's declaration without its layouts: what a thumbnail may be
// written with, a refusal listing no more.
const withoutLayouts = ({ layouts, modifiers }) => ({
  layouts,
  modifiers: Object.fromEntries(Object.entries(modifiers).filter(([, m]) => !m.layout)),
});

// "people: anna, luca": the file names of entries of another folder, without
// their ".md", in the order they are to be shown. → the names, as written.
function readNames(key, value, file) {
  const names = String(value)
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  if (!names.length) refuse("field-empty", { file, at: `${key}:`, field: key });
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice) refuse("entry-twice", { file, at: `${key}:`, field: key, name: twice });
  return names;
}

// The types no line of a header gives.
const UNWRITTEN = ["markdown", "inverse", "folder", "computed"];

// The frontmatter keys a collection's fields allow: a 'text' also takes a
// "_xx" variant for each language after the first, and so does the slug, on
// every page but the root.
function keysOf(fields, named) {
  const others = languages().slice(1);
  return new Set([
    ...Object.entries(fields).flatMap(([key, type]) =>
      type === "text"
        ? [key, ...others.map((lang) => `${key}_${lang}`)]
        : UNWRITTEN.includes(type)
          ? []
          : [key],
    ),
    ...(named ? others.map((lang) => `slug_${lang}`) : []),
  ]);
}

// An entry's slug in each language: its file name in the first, "slug_xx" in
// the others, the first's when it gives none: a slug is an address, not a
// text a reader reads, so the same word in every language is no translation
// missing.
function readSlugs(slug, meta, where) {
  const [first, ...others] = languages();
  const slugs = { [first]: slug };
  for (const lang of others) slugs[lang] = String(meta[`slug_${lang}`] ?? slug);
  for (const [lang, value] of Object.entries(slugs)) {
    if (!SLUG.test(value)) refuse("slug-format", { file: where, at: `: ${value}`, lang, value });
  }
  return slugs;
}

// Checks a collection's fields once, before its first file.
// label: where the fields are declared, named in an error (the brick.json).
function checkFields(fields, label) {
  if (fields.title !== "text") fail("theme-entry-title", { label });
  for (const [key, type] of Object.entries(fields)) {
    if (type === "images" || type === "lines" || type === "pairs")
      fail("theme-entry-list-field", { label, key, type });
  }
  for (const type of ["date", "image"]) {
    if (Object.values(fields).filter((t) => t === type).length > 1)
      fail("theme-entry-field-twice", { label, type });
  }
}

// folder/file, read as one entry of a collection; the slug = the file name.
// build: ./build-context.js. fields: the collection's, checked. slug: the
// page's name in the first language, the file's by default; null for the
// root, which has no name. textOptional: a text under the header may be
// empty, as a folder's own page may be, its text only above its entries.
/**
 * @param {string} folder
 * @param {string} file
 * @param {{ build: any, fields: Record<string, string>, slug?: string | null, textOptional?: boolean }} options
 * @returns {Record<string, any>}
 */
function readEntry(
  folder,
  file,
  { build, fields, slug = path.basename(file, ".md"), textOptional = false },
) {
  // Named in every refusal as the site's folder shows it: content/projects/night-lines.md.
  const where = path.relative(build.paths.ROOT, path.join(folder, file));
  // The frontmatter is checked whole, every refusal told at once: its lines
  // and fields do not depend on one another. The body depends on it, so it is
  // read only once the frontmatter holds.
  const noted = [];
  // What the entry names and has still to prepare: its thumbnail, the images
  // and videos of its text (./markdown.js).
  const medias = [];
  const text = readText(path.join(folder, file));
  const { meta, body, written } = header(text, where, keysOf(fields, slug !== null), noted);
  // Its images go under /medias/<its path in content/>/: projects/night-lines.
  const prefix = path
    .relative(build.paths.CONTENT, path.join(folder, file))
    .replace(/\.md$/, "")
    .split(path.sep)
    .join("/");
  /** @type {Record<string, any>} */
  const entry = { slug, named: {} };
  if (slug !== null) entry.slugs = noting(noted, () => readSlugs(slug, meta, where));
  for (const [key, type] of Object.entries(fields)) noting(noted, () => readField(key, type));
  function readField(key, type) {
    if (type === "markdown") {
      if (!body.trim() && !textOptional) refuse("no-text", { file: where });
      return;
    }
    if (UNWRITTEN.includes(type)) return;
    // A field written but refused (empty, given twice) is told once, as such.
    if (meta[key] === undefined) {
      if (written.has(key)) return;
      if (key === "title") refuse("no-title", { file: where });
      refuse("field-missing", { file: where, field: key });
    }
    if (type === "text") {
      entry[key] = field(meta, key);
      for (const lang of languages().slice(1))
        if (meta[`${key}_${lang}`] === undefined) missing(build, where, lang, key);
    } else if (type === "date") Object.assign(entry, readYear(meta[key], where));
    // Its file is prepared with the others, at the end of Read.
    else if (type === "image")
      entry.image = readThumbnail(build, folder, String(meta[key]), prefix, where, medias);
    else if (type === "entries") entry.named[key] = readNames(key, meta[key], where);
  }
  if (noted.length) throw together(noted);
  // Image context: masters next to the .md (folder), output under
  // /medias/<prefix>/.
  // The year also goes to the bricks a text names with ":::".
  const ctx = { build, sourceFolder: folder, prefix, file: where, year: entry.year, medias };
  return {
    ...entry,
    medias,
    description: localizedBody(body, ctx, where),
    // Its first main title, if its text writes one: told by a page that has
    // one from its theme too (./pages.js).
    heading: mainHeading(body),
    // The source as written, for its Markdown copy (./llms.js).
    body,
    folder,
    prefix,
    file: where,
  };
}

// content/site.md: the client's words for the whole site, the site's name,
// who makes it, its footer… A header alone, by the rule of every header:
// "key" in the first language, "key_de"… in the others, a variant missing a
// translation missing. A key not in `words` or `lists` is refused, naming
// those it has; a text under the header is refused, being shown nowhere.
// A list is the names of pages, as an "entries" field gives them
// (readNames): the site's structure, the same in every language, so it takes
// no variant.
// file: the path. words: the keys it takes. lists: the keys that name pages.
// required: those it must give. build: ./build-context.js.
// → { key: value }, a word as field() gives it, a list as readNames does.
/**
 * @param {string} file
 * @param {{ words: string[], lists?: string[], required: string[], build: any }} options
 * @returns {Record<string, any>}
 */
function readWords(file, { words, lists = [], required, build }) {
  const where = path.relative(build.paths.ROOT, file);
  const noted = [];
  const fields = Object.fromEntries(words.map((key) => [key, "text"]));
  const keys = new Set([...keysOf(fields, false), ...lists]);
  const { meta, body, written } = header(readText(file), where, keys, noted);
  if (body.trim()) noting(noted, () => refuse("site-text-body", { file: where }));
  /** @type {Record<string, any>} */
  const read = {};
  for (const key of words) noting(noted, () => readWord(key));
  function readWord(key) {
    if (meta[key] === undefined) {
      // "projects_de" alone: a translation of nothing, the first language's
      // line is missing.
      const variant = languages().some((lang) => meta[`${key}_${lang}`] !== undefined);
      if ((required.includes(key) || variant) && !written.has(key))
        refuse("field-missing", { file: where, field: key });
      return;
    }
    read[key] = field(meta, key);
    for (const lang of languages().slice(1))
      if (meta[`${key}_${lang}`] === undefined) missing(build, where, lang, key);
  }
  for (const key of lists)
    noting(noted, () => {
      if (meta[key] !== undefined) read[key] = readNames(key, meta[key], where);
    });
  if (noted.length) throw together(noted);
  return read;
}

export { checkFields, localizedBody, readEntry, readWords };
