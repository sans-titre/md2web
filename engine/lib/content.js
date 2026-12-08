/* content.js — content/ as a whole, as the pages see it: collections of
 * entries and pages standing alone. Each file is read by ./source.js, which
 * lists the images and videos it names; once every file is read, they are
 * all found, cut and put under public/medias/ in one pass (./images.js,
 * ./video.js), settle() below. Step 2, Read (./site.js).
 */

import fs from "node:fs";
import path from "node:path";
import { languageName, languages, textIn } from "./i18n.js";
import { noting, once, place, refuse, together } from "./refusal.js";
import { checkFields, readEntry, readWords } from "./source.js";
import { warn } from "./tell.js";
import { pageUrl } from "./urls.js";

// The orders a folder's entries can come in, theme.json's "order" for the
// folder (./theme-settings.js): by date, either way, or by title alone. Entries the
// order leaves equal then come by title. A date is a required field
// (./source.js): the entries of a folder all have one, or, when its entry
// brick takes none, none, and come by title whatever the order.
const ORDERS = {
  newest: (a, b) => (b.date || "").localeCompare(a.date || ""),
  oldest: (a, b) => (a.date || "").localeCompare(b.date || ""),
  title: () => 0,
};

// The home's text, content/<name>.md, named in the site's first language,
// a word its client reads; English's for a language not here.
const HOME_FILES = { de: "startseite.md", en: "home.md", fr: "accueil.md", it: "home.md" };
const homeFile = () => HOME_FILES[languages()[0]] ?? HOME_FILES.en;

// Every .md of a folder, as entries, in the order given (ORDERS), then by
// title, in the first language's alphabetical order; the folder's own page
// is the file of its name beside it, content/<dir>.md. A file prefixed with "_" is a draft, its
// slug the name after the "_": an entry marked draft in a preview, left out,
// unread, of a send. A draft still being written does not stop a preview:
// refused, it is left out of it, its refusal told as a warning
// (reportUnsent). → { entries, drafts }, drafts: { file, slug } of each.
// refused: where a file's refusal goes, the others read on; the file is left
// out of the entries. take: what an entry read goes through, which keeps the
// list of what it names (listed, in createContent).
function readFolder(folder, options, order, refused, take) {
  const [first] = languages();
  const byOrder = ORDERS[order];
  const files = fs.readdirSync(folder).filter((f) => f.endsWith(".md"));
  const drafts = files
    .filter((f) => f.startsWith("_"))
    .map((f) => ({
      file: path.relative(options.build.paths.ROOT, path.join(folder, f)),
      slug: path.basename(f, ".md").slice(1),
      name: f,
    }));
  const read = [
    ...files.filter((f) => !f.startsWith("_")).map((f) => ({ f, options })),
    ...(options.build.send
      ? []
      : drafts.map(({ name, slug }) => ({ f: name, options: { ...options, slug } }))),
  ];
  const entries = read
    .map(({ f, options: own }) => {
      if (!f.startsWith("_")) {
        const entry = noting(refused, () => readEntry(folder, f, own));
        return entry && take(entry);
      }
      const errors = [];
      const entry = noting(errors, () => readEntry(folder, f, own));
      if (!entry) {
        const file = path.relative(own.build.paths.ROOT, path.join(folder, f));
        own.build.draftsRefused.push({ file, error: errors[0] });
      }
      return entry && { ...take(entry), draft: true };
    })
    .filter((entry) => entry !== undefined)
    .sort((a, b) => byOrder(a, b) || textIn(a.title).localeCompare(textIn(b.title), first));
  return { entries, drafts };
}

// The client's words for the whole site, in content/site.md (./source.js):
// what a page of the site says beside its own text, and what its structured
// data and llms.txt say of the site (./jsonld.js, ./llms.js).
const SITE_WORDS = ["title", "author", "tagline", "city", "description", "footer", "llmsIntro"];
// Those the site's structured data cannot go without, and its name.
const SITE_WORDS_REQUIRED = ["title", "author", "tagline", "city"];
// Its other keys name pages, not words: the files and folders of content/ the
// nav and the footer's links hold, in the order written (./tree.js). The
// client reads "navigation", never "nav". They are not translated: the
// structure is the same in every language.
const SITE_LISTS = ["navigation", "footerNavigation"];

// Two entries with the same slug in a language would be one URL.
function checkSlugs(entries) {
  for (const lang of languages()) {
    const seen = new Map();
    for (const entry of entries) {
      const slug = entry.slugs[lang];
      if (seen.has(slug))
        refuse("slug-twice", {
          file: entry.file,
          other: seen.get(slug).file,
          lang,
          slug,
        });
      seen.set(slug, entry);
    }
  }
}

// base: the site's address, for the Markdown copies' absolute links.
// summary: an entry's one sentence, in each language (./pieces.js).
// build: ./build-context.js. fieldsOf: a brick's name → what it takes,
// { fields, label } (./bricks.js). themeWords: the names of the theme's
// words, which content/site.md may replace (theme.json, "words").
function createContent({
  build,
  base,
  summary,
  fieldsOf,
  themeWords = /** @type {string[]} */ ([]),
}) {
  const { CONTENT, ROOT } = build.paths;
  const markdownContext = { base, build };
  // One refusal per file at most, every file read: all told at the end of the
  // Read step (reportMissingAlts), not at the first. The images and videos
  // that cannot be prepared are added to them (settle).
  const refused = [];
  // What the texts name, listed as they are read: { file, run } each, the
  // thumbnails and the images and videos of the texts (./source.js,
  // ./markdown.js), prepared by settle() once every file is read.
  const medias = [];
  // The collections read, whose entries settle() leaves out or keeps.
  const collections = [];

  // An entry read, as the pages see it: the list of what it names taken out
  // of it, and added to the build's.
  function listed(entry) {
    const { medias: named, ...rest } = entry;
    medias.push(...named);
    return rest;
  }

  // The page a header names, read as an entry of the brick it is made of:
  // brick, its name. slug: as readEntry's. textOptional: as readEntry's.
  // Refused: told at the end of the Read step, its name standing in for its
  // title and its address until then.
  function readPage(folder, file, slug, brick, textOptional = false) {
    const { fields, label } = fieldsOf(brick);
    checkFields(fields, label);
    const read = noting(refused, () =>
      readEntry(folder, file, { build, fields, slug, textOptional }),
    );
    if (read) return { ...listed(read), segment: read.slugs, summary: summary(read.description) };
    const name = slug ?? path.basename(file, ".md");
    return {
      title: name,
      segment: name,
      body: "",
      description: {},
      summary: {},
      folder,
      prefix: name,
    };
  }

  // content/<dir>/, one entry per file. declaration: { dir, template, list,
  // order }, template being the brick of an entry's page: what it takes is
  // what an entry's file holds (./source.js); order, the name of one of
  // ORDERS, "newest" when left out. content/<dir>.md, beside the folder, is
  // its own page, made of the brick list: its title, and its name in the URLs in
  // each language (segment, { en: 'projects', de: 'projekte' }), and its own
  // text, if it has one, for a list brick that takes a "text": above the
  // entries, empty when the file holds none. Handed back with its entries,
  // each ready for the pages: its url (the address a text links by), its
  // path (the segments of its page, for page()) and its summary.
  function collection(declaration) {
    const { dir, template, list, order = "newest" } = declaration;
    const { fields, label } = fieldsOf(template);
    checkFields(fields, label);
    const folder = path.join(CONTENT, dir);
    const where = path.relative(ROOT, folder);
    const own = `${dir}.md`;
    const there = fs.existsSync(path.join(CONTENT, own));
    if (!there)
      noting(refused, () =>
        refuse("folder-no-page", {
          file: path.relative(ROOT, path.join(CONTENT, own)),
          folder: `${where}/`,
        }),
      );
    const page = there ? readPage(CONTENT, own, dir, list, true) : { title: dir, segment: dir };
    const { segment } = page;
    const read = readFolder(folder, { build, fields }, order, refused, listed);
    for (const { file, slug } of read.drafts)
      build.drafts.push({ file, address: pageUrl(segment, slug) });
    /** @type {Record<string, any>[]} */
    const entries = read.entries.map((entry) => {
      const segments = [segment, entry.slugs];
      return {
        ...entry,
        path: segments,
        url: pageUrl(...segments),
        summary: summary(entry.description),
      };
    });
    const made = { ...declaration, ...page, entries };
    collections.push(made);
    return made;
  }

  // The end of reading, once every file is read. What the texts name is
  // found, cut and put under public/medias/ in one pass, in the order it was
  // read: each one that cannot be is noted and the rest go on, so a text with
  // three missing images says the three at once, as a header's lines are told
  // (Astro, too, collects every image it optimizes and does them together). A
  // text with no translation is read once per language: what it names is
  // listed each time, and a refusal said twice is kept once.
  // A draft that cannot be prepared is left out of the preview, its refusals
  // told as a warning, as one refused while it was read is; the others' go
  // with the files refused. Then the slugs of the entries left are checked,
  // a draft left out being no clash.
  function settle() {
    const drafts = new Set(build.drafts.map(({ file }) => file));
    /** @type {Map<string, import("./refusal.js").Refusal[]>} */
    const leftOut = new Map();
    for (const { file, run } of medias) {
      if (drafts.has(file) && !leftOut.has(file)) leftOut.set(file, []);
      const into = leftOut.get(file) ?? refused;
      const found = [];
      noting(found, run);
      for (const one of found)
        if (!into.some(({ message }) => message === one.message)) into.push(one);
    }
    medias.length = 0;
    for (const [file, errors] of leftOut) {
      if (errors.length) build.draftsRefused.push({ file, error: together(errors) });
      else leftOut.delete(file);
    }
    for (const made of collections) {
      made.entries = made.entries.filter(({ file }) => !leftOut.has(file));
      noting(refused, () => checkSlugs(made.entries));
    }
  }

  // A page with a text of its own and no collection behind it, shaped like an
  // entry of one: content/<source>, made of the brick, its title and its name
  // in each language in its header. The home's (homeFile) is the root, with
  // no name.
  function standalone(source, brick) {
    const root = source === homeFile();
    const page = readPage(CONTENT, source, root ? null : undefined, brick);
    const segments = root ? [] : [page.segment];
    return {
      ...page,
      path: segments,
      url: pageUrl(...segments),
    };
  }

  // content/site.md, read; refused, told at the end of the Read step with the
  // other files. → { site, theme, navigation }: the site's words, the theme's
  // it replaces, and the lists of page names (SITE_LISTS), each {} when it is
  // missing or refused, or when the file gives none.
  function siteWords() {
    const { SITE_TEXT } = build.paths;
    const read =
      noting(refused, () => {
        if (!fs.existsSync(SITE_TEXT))
          refuse("site-text-missing", { file: path.relative(ROOT, SITE_TEXT) });
        return readWords(SITE_TEXT, {
          words: [...SITE_WORDS, ...themeWords],
          lists: SITE_LISTS,
          required: SITE_WORDS_REQUIRED,
          build,
        });
      }) ?? {};
    const pick = (names) =>
      Object.fromEntries(Object.entries(read).filter(([key]) => names.includes(key)));
    return { site: pick(SITE_WORDS), theme: pick(themeWords), navigation: pick(SITE_LISTS) };
  }

  return { collection, standalone, siteWords, settle, markdownContext, refused };
}

// Every image read without alt, all listed at once: the build stops
// (altMode "error") or goes on with a warning ("warning"). refused: the files
// refused while the texts were read, told alone: an image linking to a refused
// entry has lost the title it takes as alt, and would be listed for nothing.
// A draft's, read for a preview only, is a warning whatever the mode: a
// draft still being written stops nothing.
/** @param {import("./build-context.js").BuildContext} build @param {string} altMode @param {import("./refusal.js").Refusal[]} [refused] */
function reportMissingAlts({ missingAlts, drafts }, altMode, refused = []) {
  if (refused.length) throw together(refused);
  if (!missingAlts.length) return;
  const inDraft = ({ file }) => drafts.some((draft) => draft.file === file);
  const items = once(
    missingAlts.map((image) => ({ shown: `  ${place(image)} → ${image.src}`, ...image })),
  );
  const own = items.filter((item) => !inDraft(item));
  if (own.length && altMode === "error") refuse("images-without-alt", { items: own });
  warn("images-without-alt", { items });
}

// What a preview shows and a send refuses or leaves out, told at the end of
// the Read step: the translations missing, by file, then by language; the
// drafts. For a send, a translation missing is refused, the drafts were
// never read; for a preview, both are listed and the site is built anyway.
/** @param {import("./build-context.js").BuildContext} build */
function reportUnsent({ send, missingTranslations, drafts, draftsRefused }) {
  // A draft left out of the preview is told for what stops it, not more.
  const left = new Set(draftsRefused.map(({ file }) => file));
  const missing = missingTranslations.filter(({ file }) => !left.has(file));
  if (missing.length) {
    const byFile = new Map();
    for (const { file, lang, field } of missing) {
      if (!byFile.has(file)) byFile.set(file, new Map());
      const byLang = byFile.get(file);
      byLang.set(lang, [...(byLang.get(lang) ?? []), field]);
    }
    const items = [...byFile].map(([file, byLang]) => ({
      shown: `  ${file} → ${[...byLang].map(([lang, fields]) => `${lang}: ${fields.join(", ")}`).join("; ")}`,
      file,
      missing: Object.fromEntries(byLang),
    }));
    if (send) refuse("translations-missing", { items });
    warn("translations-missing-preview", { items, first: languageName(languages()[0]) });
  }
  if (send) return;
  const shown = drafts.filter(({ file }) => !left.has(file));
  if (shown.length)
    warn("drafts-preview", { items: shown.map(({ file }) => ({ shown: `  ${file}`, file })) });
  if (draftsRefused.length)
    warn("drafts-not-shown", {
      items: draftsRefused.map(({ file, error }) => ({
        shown: `  ${error.message.split("\n").join("\n  ")}`,
        file,
        refusals: error.told,
      })),
    });
}

export { createContent, homeFile, ORDERS, reportMissingAlts, reportUnsent, SITE_LISTS, SITE_WORDS };
