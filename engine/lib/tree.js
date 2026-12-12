/* tree.js — the pages of the site, as theme/theme.json declares them
 * ("home", "pages", "notFound"), or content/ does when the theme has none
 * (./theme-settings.js), and content/ holds them: no build.js to say it. The
 * nav and the footer's links are the client's, named in content/site.md
 * (./content.js), never the theme's.
 *
 * Read: each file or folder the theme names is read, as the brick it is made
 * of says (./content.js); a file of content/ the theme does not name makes no
 * page, and the client is told. What the texts name, their images and
 * videos, is then prepared in one pass (settle, ./content.js). Then the pages
 * are linked: the entries a page picks in its header, the pages that picked
 * an entry, and every entry of a folder another page lists (link).
 * Write: each page is made of its brick, given the fields that brick
 * declares (its brick.json) and nothing else, the ones build.js computes
 * included (./computed.js); the nav, the Markdown copies, the structured data
 * and llms.txt follow from the same declaration, so they cannot drift from the
 * pages. Steps 2 and 3 (./site.js).
 */

import fs from "node:fs";
import path from "node:path";
import { homeFile } from "./content.js";
import { fail } from "./designer.js";
import { currentLanguage, localized, valueIn } from "./i18n.js";
import { escapeAttr } from "./markdown.js";
import { noting, refuse } from "./refusal.js";
import { writeText } from "./text.js";

// What a brick is handed: one value per field its brick.json declares, for
// the language being written. A date is the year; the text under the header
// is "text", written here: its blocks made HTML by the bricks, each one used
// added to uses (./text.js); the entries a page is linked to are a list, each
// as an item of a list (item, below), a folder's with its place in it. A
// computed field is not here: build.js adds it (./computed.js). brick: (name)
// => the text of a brick for the language being written. item: (folder) =>
// (entry, index) => that entry as an item of a list.
function valuesOf(fields, page, brick, uses, item) {
  const values = {};
  for (const [key, type] of Object.entries(fields)) {
    if (type === "text") values[key] = localized(page[key]);
    else if (type === "date") values[key] = page.year;
    else if (type === "markdown") values[key] = textOf(page, brick, uses);
    // A folder's every entry is a list of its own, as a folder's list page
    // has it: its place in it (index) loads the first thumbnails at once,
    // the very first with priority, for a page a gallery opens. The entries
    // a page names or is named by sit further down it, and all wait.
    else if (type === "folder")
      values[key] = page.linked[key].map((entry, i) => item(key)(entry, i));
    else if (type === "entries" || type === "inverse")
      values[key] = page.linked[key].map((entry) => item(key)(entry));
  }
  return values;
}

// The client's words among a brick's values, escaped: a header's text is text,
// "<" and "&" included, never HTML. Last, once build.js has computed its own
// from the words as they are written (./computed.js). In place: the values
// and the items of their lists are this page's alone.
function escapeWords(fields, values) {
  const lists = ["entries"];
  for (const [key, type] of Object.entries(fields)) {
    if (type === "text") values[key] = escapeAttr(values[key]);
    if (["entries", "inverse", "folder"].includes(type)) lists.push(key);
  }
  for (const key of new Set(lists))
    for (const item of values[key] ?? []) item.title = escapeAttr(item.title);
  return values;
}

// A page's text, its blocks written by the bricks, each one used added to uses.
const textOf = (page, brick, uses) =>
  writeText(valueIn(page.description, currentLanguage()), brick, uses);

// An item of a list (./pieces.js), with its entry's text as on its own page
// when the entry's brick takes one (texted). The text is written the first
// time a piece puts {{text}} in, not before: only then are its bricks added
// to uses, so a list that shows no text carries none of their CSS and
// JavaScript, and writes nothing for it. Not enumerable: a copy of the values
// (build.js's, ./computed.js) leaves it out rather than writing it.
function withText(item, entry, texted, brick, uses) {
  if (!texted) return item;
  /** @type {string | undefined} */
  let text;
  return Object.defineProperty(item, "text", {
    get: () => {
      text ??= textOf(entry, brick, uses);
      return text;
    },
  });
}

// The pages, linked: page.linked[key], the entries of the folder `key` that a
// field of that name stands for. "entries": the ones the page's header names,
// by their file names, in the order written; a name that is no file of the
// folder is refused. "inverse": the ones that named this page, in the
// folder's order. "folder": every entry of the folder, in its order. Nothing
// is linked while a file is refused: a name may be that file's.
function link(tree, fieldsOf, refused) {
  if (refused.length) return;
  const folders = new Map(
    tree.filter((node) => node.collection).map((node) => [node.name, node.collection.entries]),
  );
  // folder: the one the page is an entry of, none for a file.
  function linked(page, brick, folder) {
    page.linked = {};
    for (const [key, type] of Object.entries(fieldsOf(brick))) {
      const entries = folders.get(key);
      if (type === "inverse")
        page.linked[key] = entries.filter((entry) => entry.named[folder]?.includes(page.slug));
      if (type === "folder") page.linked[key] = entries;
      if (type !== "entries") continue;
      page.linked[key] = page.named[key].map(
        (name) =>
          entries.find((entry) => entry.slug === name) ??
          refuse("entry-unknown", {
            file: page.file,
            at: `${key}:`,
            name,
            folder: `content/${key}/`,
            known: entries.map((entry) => entry.slug).join(", "),
          }),
      );
    }
  }
  for (const node of tree) {
    if (node.page) noting(refused, () => linked(node.page, node.brick, null));
    if (node.collection) linked(node.collection, node.list, null);
    for (const entry of node.collection?.entries ?? [])
      noting(refused, () => linked(entry, node.entry, node.name));
  }
}

// The name a page goes by, in the body's class and in content/site.md's
// lists: its file's, without ".md", or its folder's.
const nameOf = (node) => path.basename(node.name, ".md");

// The names content/site.md's lists may give, in the pages' order: every page
// but the home, whose link is the site's name.
const namesOf = (tree) => tree.filter((node) => !node.root).map(nameOf);

// The names the client wrote in "navigation" and "footerNavigation", each one
// a page: one that is not is refused at its line of site.md, with the names
// there are. Every one is told, with the other files'. lists: { key: names },
// as content.siteWords() gives them.
function checkLists(tree, lists, paths, refused) {
  const known = namesOf(tree);
  const file = path.relative(paths.ROOT, paths.SITE_TEXT);
  for (const [key, names] of Object.entries(lists))
    for (const name of names.filter((each) => !known.includes(each)))
      noting(refused, () =>
        refuse("navigation-unknown", { file, at: `${key}:`, key, name, known: known.join(", ") }),
      );
}

// → the pages, the home first, then in the order the theme names them:
// { name, brick, page, root } for a file, { name, list, entry, collection }
// for a folder.
// content: ./content.js. theme: ./theme.js. paths: the site's (./paths.js).
// lists: the client's "navigation" and "footerNavigation", { key: names }
// (content.siteWords()), checked here: none by default.
function readTree({ content, theme, paths, lists = {} }) {
  const { home, pages } = theme.settings;
  const HOME_FILE = homeFile();
  // Every site has a home: its text missing is the client's to write.
  const homeNodes = [];
  if (fs.existsSync(path.join(paths.CONTENT, HOME_FILE)))
    homeNodes.push({
      name: HOME_FILE,
      brick: home,
      root: true,
      page: content.standalone(HOME_FILE, home),
    });
  else
    noting(content.refused, () =>
      refuse("home-missing", {
        file: path.relative(paths.ROOT, path.join(paths.CONTENT, HOME_FILE)),
      }),
    );
  const named = Object.entries(pages).map(([name, made]) => {
    const at = path.join(paths.CONTENT, name);
    if (!fs.existsSync(at)) fail("theme-content-missing", { name });
    if (made.brick)
      return {
        name,
        ...made,
        page: content.standalone(name, made.brick),
      };
    return {
      name,
      ...made,
      collection: content.collection({
        dir: name,
        template: made.entry,
        list: made.list,
        order: made.order,
      }),
    };
  });
  // A draft, a file prefixed with "_", is the client's own business;
  // content/site.md is the site's words, no page (./content.js).
  for (const found of fs.readdirSync(paths.CONTENT, { withFileTypes: true })) {
    const at = path.join(paths.CONTENT, found.name);
    const page = (found.isDirectory() || found.name.endsWith(".md")) && at !== paths.SITE_TEXT;
    // A folder's own page is the file of its name beside it.
    const folderPage = found.name.endsWith(".md") && pages[path.basename(found.name, ".md")]?.list;
    const made = found.name === HOME_FILE || found.name in pages || Boolean(folderPage);
    if (page && !found.name.startsWith("_") && !made)
      noting(content.refused, () =>
        refuse("page-no-brick", {
          file: path.relative(paths.ROOT, at),
        }),
      );
  }
  // Every text is read: what they name is prepared, then the pages are linked.
  const tree = [...homeNodes, ...named];
  content.settle();
  link(tree, (brick) => theme.fields(brick).fields, content.refused);
  checkLists(tree, lists, paths, content.refused);
  return tree;
}

// Writes every page. tree: readTree's. pages: ./pages.js. theme: ./theme.js.
// config: ./config.js. schema: the structured data builders (./jsonld.js), the
// home's alone.
// pieces: ./pieces.js. markdownOf: (page) => (lang) => its Markdown copy.
// computed: (brick, values, page, lang) => values, with what build.js
// computes added (./computed.js); none by default. lists: the client's
// "navigation" and "footerNavigation", as readTree has them checked.
// → what llms.txt says, for writeSiteFiles: (lang) => { intro, sections }
function writeTree(
  tree,
  {
    pages,
    theme,
    config,
    schema,
    pieces,
    markdownOf,
    computed = (_brick, values, _page, _lang) => values,
    lists = /** @type {{ navigation?: string[], footerNavigation?: string[] }} */ ({}),
  },
) {
  const fieldsOf = (brick) => theme.fields(brick).fields;
  const hasText = (brick) => Object.values(fieldsOf(brick)).includes("markdown");
  // Whether the entries of a folder have a text, by the folder's name.
  const texted = new Map(
    tree.filter((node) => node.collection).map((node) => [node.name, hasText(node.entry)]),
  );
  // A page made of a brick, for each language: what it takes is its fields,
  // and more (called for each language, given item) the values beyond. uses:
  // the bricks it is made of, which the page then carries the CSS and
  // JavaScript of.
  const made =
    (brick, page, more = (_item) => ({})) =>
    (lang, uses) => {
      uses.add(brick);
      // An item's thumbnail brings its modifiers' CSS to the page.
      const item = (folder) => (entry, index) => {
        for (const modifier of entry.image?.modifiers ?? []) uses.add(modifier);
        return withText(
          pieces.listItem(entry, index),
          entry,
          texted.get(folder),
          theme.brick,
          uses,
        );
      };
      const values = {
        ...valuesOf(fieldsOf(brick), page, theme.brick, uses, item),
        ...more(item),
      };
      return theme.render(brick, escapeWords(fieldsOf(brick), computed(brick, values, page, lang)));
    };
  // What the frame of a page is handed, with what build.js computes for it.
  // data: the page's read data, null for the 404.
  const framed = (data) => (values, lang) => computed(theme.settings.frame, values, data, lang);
  // Where a page is read from, and the first main title its text writes:
  // what a second <h1> on it is told by (./pages.js).
  const sourceOf = (page) => page.file && { file: page.file, heading: page.heading };
  // A page with a text has a summary for its description, and a Markdown copy.
  const described = (brick, page) =>
    hasText(brick) ? { description: page.summary, markdown: markdownOf(page) } : {};

  // The brick a page's body class says: the theme's, which a rule aimed at
  // body.<brick> goes on reaching; not the engine's, whose names (page, list)
  // would put .page on the home and .list on every folder's page.
  const classOf = (brick) => (theme.isEngine(brick) ? null : brick);

  // The nav and the footer's links, before the pages, which read them. The
  // client's "navigation" says alone what the nav holds and in which order,
  // a page it leaves out still being a page; without it, every page but the
  // home, in the order of their names, as content/ shows them to the client.
  // The footer's links hold what "footerNavigation" names, none without it.
  const named = (names) =>
    names.map((name) => tree.find((node) => !node.root && nameOf(node) === name));
  const sectionOf = (node) => node.collection ?? node.page;
  const inNav = lists.navigation
    ? named(lists.navigation)
    : tree.filter((node) => !node.root).sort((a, b) => (nameOf(a) < nameOf(b) ? -1 : 1));
  pages.nav(inNav.map(sectionOf), named(lists.footerNavigation ?? []).map(sectionOf));

  for (const node of tree) {
    if (node.root) {
      pages.page([], {
        brick: classOf(node.brick),
        kind: "home",
        name: nameOf(node),
        content: made(node.brick, node.page),
        description: hasText(node.brick) ? node.page.summary : undefined,
        structuredData: schema.website(),
        frame: framed(node.page),
        source: sourceOf(node.page),
      });
    } else if (node.page) {
      const { page, brick } = node;
      pages.page(page.path, {
        brick: classOf(brick),
        kind: "page",
        name: nameOf(node),
        title: page.title,
        section: page.segment,
        content: made(brick, page),
        ...described(brick, page),
        frame: framed(page),
        source: sourceOf(page),
      });
    } else {
      const { name, collection, list, entry } = node;
      const { segment, title } = collection;
      // The list brick puts in a piece of its own once per entry, {{> name entries}}.
      pages.page([segment], {
        brick: classOf(list),
        kind: "list",
        name,
        title,
        section: segment,
        content: made(list, collection, (item) => ({
          entries: collection.entries.map((each, i) => item(name)(each, i)),
        })),
        frame: framed(collection),
        source: sourceOf(collection),
      });
      for (const each of collection.entries) {
        pages.page(each.path, {
          brick: classOf(entry),
          kind: "entry",
          name: each.slug,
          folder: name,
          title: each.title,
          section: segment,
          content: made(entry, each),
          ...described(entry, each),
          share: each.image?.share,
          frame: framed(each),
          source: sourceOf(each),
        });
      }
    }
  }

  const { notFound } = theme.settings;
  if (notFound) {
    pages.page(["404"], {
      brick: classOf(notFound),
      kind: "not-found",
      title: "404",
      content: (lang, uses) => {
        uses.add(notFound);
        return theme.render(notFound, computed(notFound, {}, null, lang));
      },
      frame: framed(null),
    });
  }

  // One section per page but the home, the ones that have a Markdown copy: a
  // page out of the nav included.
  const listed = tree.filter(
    (node) => !node.root && hasText(node.collection ? node.entry : node.brick),
  );
  return () => ({
    intro: config.site.llmsIntro && localized(config.site.llmsIntro),
    sections: listed.map((node) =>
      node.collection
        ? {
            title: localized(node.collection.title),
            links: node.collection.entries.map(pieces.llmsLink),
          }
        : { title: localized(node.page.title), links: [pieces.llmsLink(node.page)] },
    ),
  });
}

export { readTree, writeTree };
