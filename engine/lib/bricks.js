/* bricks.js — the bricks, read: the engine's own (engine/bricks/) then the
 * theme's (theme/bricks/, which it may not have): each brick's HTML, the
 * pieces it calls written in place, what it takes (its brick.json), and the
 * CSS and JS each brings to the pages that use it. A brick of the theme
 * replaces the engine's of the same name.
 */

import fs from "node:fs";
import path from "node:path";
import { FIELD_TYPES, VALUE_SHAPES } from "../../reader/index.js";
import { fail } from "./designer.js";
import { readJson, readText } from "./files.js";
import { rewrite, rewriteSheet } from "./fonts.js";
import { currentLanguage, forLanguage, textIn } from "./i18n.js";
import { escapeAttr } from "./markdown.js";
import { ENGINE_BRICKS } from "./paths.js";
import { stripCss, stripHtml, stripJs } from "./strip.js";
import { unclosedSection } from "./template.js";

// {{> name key="value" …}}: the piece name.html, written in place. It
// sees the same values as the brick that calls it, and each key="value"
// fills its {{key}}: the one thing that differs from caller to caller (Mustache
// and Handlebars partials, Hugo's partial with a dict). Resolved once, here;
// a piece of several lines goes on at the indentation of the line that
// calls it.
const PARTIAL = /\{\{>\s*([\w-]+)((?:\s+[\w-]+="[^"]*")*)\s*\}\}/g;
const PARAMETER = /([\w-]+)="([^"]*)"/g;
// {{> name list}}: a piece put in once per item of a list, when a text is
// written (./template.js), not written in place here.
const EACH_CALL = /\{\{>\s*([\w-]+)\s+([\w.]+)\s*\}\}/g;
// Any call of a piece, in place or per item: what a brick needs.
const PIECE_CALL = /\{\{>\s*([\w-]+)/g;
// {{words.name}}: a word the theme writes itself (theme.json, "words"), or
// the engine, for its own bricks, in the language of the page, the client's
// own when content/site.md replaces it. Put in when the brick is read for a
// language, before its values.
const WORD = /\{\{words\.(\w+)\}\}/g;

// pieces: name → { label, source }, label being the piece's path as the theme
// shows it. A piece that is written in place does not call another.
function includePieces(text, label, pieces) {
  return text
    .split("\n")
    .map((line) =>
      line.replace(PARTIAL, (call, name, parameters) => {
        const piece = pieces.get(name);
        if (!piece) fail("theme-piece-missing", { label, call, name });
        if ([...piece.source.matchAll(PARTIAL)].length)
          fail("theme-piece-nested", { label: piece.label });
        let out = piece.source.trimEnd();
        for (const [, key, value] of parameters.matchAll(PARAMETER)) {
          if (!out.includes(`{{${key}}}`))
            fail("theme-parameter-missing", { label, call, name, key });
          out = out.split(`{{${key}}}`).join(value);
        }
        return out.split("\n").join(`\n${line.match(/^[ \t]*/)[0]}`);
      }),
    )
    .join("\n");
}

// The {{values}} the engine fills an image layout with (engine/lib/markdown.js):
// the parts of the image type, then what the text says around it; a video's
// two more, and a group's: a template asking for anything else has a misspelt
// key, or a partial parameter left out.
const IMAGE_PARTS = [
  "src",
  "srcset",
  "width",
  "height",
  "alt",
  "loading",
  "priority",
  "auto",
  "fit",
];
// class and style: the modifiers' (below), on whatever a text names.
const MODIFIED = ["class", "style"];
const IMAGE_VALUES = [...IMAGE_PARTS.map((part) => `image.${part}`), ...MODIFIED, "caption"];
const VIDEO_VALUES = [...IMAGE_VALUES, "video.href", "video.embed"];
// A piece that names a video's values, or a section on it: {{video.href}},
// {{#video}}, {{^video}}.
const NAMES_VIDEO = /\{\{[#^]?video[.}]/;

// A word of the theme, {{words.name}}, is no value: the brick has it once
// read for a language, and the theme checks its name (WORD, loadBricks). A
// section's key ({{#video}}) may be a value whose parts are known
// (video.href).
function checkValues(template, label, known) {
  for (const [, key] of template.matchAll(/\{\{[#^/]?([\w.]+)\}\}/g)) {
    if (key.startsWith("words.")) continue;
    if (!known.some((value) => value === key || value.startsWith(`${key}.`)))
      fail("theme-value-unknown", { label, key, known: known.join(", ") });
  }
}

// The types a field may have are the reader's (reader/fields.js).
const LIST_TYPES = ["images", "lines", "pairs"];
// The types that link a page to the entries of a folder (checkLinks,
// ./theme-settings.js).
const LINK_TYPES = ["entries", "inverse", "folder"];

// <bricks>/<folder>/brick.json, when there is one. Either what the brick
// takes, each field with its type, { "title": "text", "year": "date" }; or,
// for a modifier, where it applies and maybe the shape of its value,
// { "on": ["image", "carousel"], "value": "ratio" }.
// shown: the folder as an error names it, theme/bricks/<folder>.
// → { fields, label, modifier? }
function readDeclaration(dir, shown) {
  const label = `${shown}/brick.json`;
  const file = path.join(dir, "brick.json");
  if (!fs.existsSync(file)) return { fields: {}, label };
  const declaration = readJson(file);
  if ("on" in declaration) {
    const { on, value, ...others } = declaration;
    if (Object.keys(others).length) fail("theme-modifier-keys", { label });
    if (!Array.isArray(on) || !on.length || !on.every((o) => typeof o === "string"))
      fail("theme-modifier-on", { label });
    if (value !== undefined && !Object.hasOwn(VALUE_SHAPES, value))
      fail("theme-modifier-value", {
        label,
        shapes: Object.keys(VALUE_SHAPES)
          .map((v) => `"${v}"`)
          .join(" or "),
      });
    return { fields: {}, label, modifier: { on, ...(value && { value }) } };
  }
  for (const [key, type] of Object.entries(declaration)) {
    if (!FIELD_TYPES.includes(type))
      fail("theme-field-type", { label, key, types: FIELD_TYPES.join(", ") });
    if ((key === "text") !== (type === "markdown")) fail("theme-field-markdown", { label });
  }
  return { fields: declaration, label };
}

// The pieces of HTML, one folder per brick: the engine's (engine/bricks/),
// then the theme's (theme/bricks/, if it has one). A piece is found by the
// name of its file, wherever it sits, so a name is in one place only: the
// brick is <folder>/<folder>.html, and the other .html files of its folder are
// the pieces only it uses (facts/fact.html). A piece used by several is a
// brick of its own, written in place with {{> name …}} (includePieces).
// What the theme has of the same name replaces the engine's: a folder, the
// engine's folder whole (HTML, CSS, JavaScript, what it takes), and a piece
// found elsewhere, the engine's piece of that name. So a theme needs none of
// the engine's bricks, and may take any one for its own.
//
// The bricks a text names, each declared by its own folder (docs/syntax.md,
// section 4), its brick.json saying how:
//   image, video             the base objects, found by those names: an image
//                            alone on its line (required), a video's facade
//   "on": [...]              a modifier, picked by {name} (or by its value's
//                            shape, {4:5}) on the objects it names; with a
//                            <name>.html, a layout, which takes the place of
//                            the image's; with none, its class
//   "images": "images"       a group, picked by "::: name": the images between
//                            the fences, put in with {{> name-item images}}
//   "lines": "lines"         a block of text, picked by "::: name": the lines
//   (+ "year": "date")       between the fences, put in with
//                            {{> name-line lines}}, and the year of the page
//   "pairs": "pairs"         a block of pairs, picked by "::: name": the lines
//   (+ "year": "date")       between the fences, each { label, value }, and
//                            the year of the page
// → { brick, hasBrick, imageLayouts, modifiers, … }: the text of a piece for
// the current language, whether there is one, name → { kind, template } for
// the bricks a text names, kind being "layout", "group", "block" or "pairs",
// and name → { on, value?, layout } for the modifiers.
// words: theme.json's (./theme-settings.js). engineWords: what the engine's
// own bricks say, the theme's words of the same name taking their place.
function loadBricks({ BRICKS }, fontUrls, frame, words = {}, engineWords = {}) {
  const sources = [
    { root: ENGINE_BRICKS, shown: "engine/bricks", engine: true },
    { root: BRICKS, shown: "theme/bricks", engine: false },
  ];
  // name → { label, folder, engine, source }: every piece, whoever has it.
  const pieces = new Map();
  const declarations = new Map();
  // folder → { dir, shown }: where each brick's files are.
  const places = new Map();
  for (const { root, shown, engine } of sources) {
    // A theme with no bricks/ is valid: it takes the engine's.
    if (!fs.existsSync(root)) continue;
    const found = fs
      .readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const folder of found) {
      const dir = path.join(root, folder);
      // The theme's folder takes the engine's place, all of it.
      for (const [name, piece] of pieces) {
        if (piece.engine && !engine && piece.folder === folder) pieces.delete(name);
      }
      places.set(folder, { dir, shown: `${shown}/${folder}` });
      declarations.set(folder, readDeclaration(dir, `${shown}/${folder}`));
      for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".html"))) {
        const name = path.basename(file, ".html");
        const label = `${shown}/${folder}/${file}`;
        const source = stripHtml(readText(path.join(dir, file)));
        const tag = unclosedSection(source);
        if (tag) fail("theme-section-unclosed", { label, tag });
        const known = pieces.get(name);
        if (known && !(known.engine && !engine))
          fail("theme-piece-twice", { label, name, other: known.label });
        pieces.set(name, {
          label,
          folder,
          engine,
          source,
        });
      }
    }
  }
  const folders = [...places.keys()].sort();
  // The words the client replaces (content/site.md), once the Read step has
  // read them: name → a value as a header gives it (./source.js).
  /** @type {Record<string, any>} */
  let replaced = {};

  // What a piece is, its pieces written in place; a layout is one of those in
  // the flow of a text, so it ends where its last tag does.
  const written = (name) =>
    rewrite(includePieces(pieces.get(name).source, pieces.get(name).label, pieces), fontUrls);

  // What a text names: the base objects, the fences (a brick.json with a
  // list), the layouts (a modifier with its HTML).
  const isFence = (folder) =>
    Object.values(declarations.get(folder).fields).some((type) => LIST_TYPES.includes(type));
  const modifiers = {};
  for (const folder of folders) {
    const { modifier } = declarations.get(folder);
    if (modifier)
      modifiers[folder] = { ...modifier, layout: pieces.get(folder)?.folder === folder };
  }
  const syntax = folders.filter(
    (folder) => ["image", "video"].includes(folder) || isFence(folder) || modifiers[folder]?.layout,
  );
  if (!syntax.includes("image") || pieces.get("image")?.folder !== "image")
    fail("theme-image-missing");

  const layouts = {};
  for (const name of syntax) {
    const main = pieces.get(name);
    if (main?.folder !== name) fail("theme-named-brick-html", { name });
    const { fields: own, label } = declarations.get(name);
    const listed = Object.entries(own).filter(([, type]) => LIST_TYPES.includes(type));
    if (listed.length > 1) fail("theme-named-brick-lists", { label });
    const template = written(name).trimEnd();
    // What the brick is handed, and each piece it puts in once per item.
    /** @type {Record<string, string>} */
    const kinds = { images: "group", lines: "block", pairs: "pairs" };
    const kind = listed.length ? kinds[listed[0][1]] : "layout";
    /** @type {Record<string, string[]>} */
    const taken = {
      layout: [],
      group: ["images"],
      block: ["lines", "year"],
      pairs: ["pairs", "year"],
    };
    const allowed = taken[kind];
    for (const key of Object.keys(own)) {
      if (allowed.includes(key)) continue;
      if (kind === "layout") fail("theme-layout-field", { label, key });
      fail("theme-named-brick-field", { label, key, kind, allowed: allowed.join(" and ") });
    }
    const known = {
      layout: name === "video" ? VIDEO_VALUES : IMAGE_VALUES,
      group: ["images.length", ...MODIFIED],
      block: ["lines.length", "year", ...MODIFIED],
      pairs: ["pairs.length", "year", ...MODIFIED],
    }[kind];
    checkValues(template, main.label, known);
    const calls = [...template.matchAll(EACH_CALL)];
    if (listed.length && !calls.some(([, , list]) => list === listed[0][0]))
      fail("theme-list-unused", { file: main.label, list: listed[0][0], label });
    // A group takes a video when its piece names it ({{#video}}…): the
    // piece then writes a facade for a video and a picture for an image.
    let videos = false;
    for (const [call, piece, list] of calls) {
      if (!listed.length || list !== listed[0][0])
        fail("theme-list-unknown", { file: main.label, call, list });
      const item = pieces.get(piece);
      if (!item) fail("theme-list-piece-missing", { file: main.label, call, piece });
      /** @type {Record<string, string[]>} */
      const itemValues = { group: VIDEO_VALUES, block: ["text"], pairs: ["label", "value"] };
      checkValues(written(piece), item.label, itemValues[kind]);
      if (kind === "group" && NAMES_VIDEO.test(written(piece))) videos = true;
    }
    layouts[name] = { kind, template, videos };
  }
  if (layouts.image.kind !== "layout") fail("theme-image-list");
  checkModifiers(modifiers, layouts);

  const texts = new Map();
  for (const name of pieces.keys()) {
    if (!(name in layouts)) texts.set(name, written(name));
  }
  for (const [name, { template }] of Object.entries(layouts)) texts.set(name, template);

  // What a brick takes, as its brick.json says: → { fields, label }, label
  // naming the file. A piece of another brick's folder has none of its own.
  function fields(name) {
    if (!texts.has(name)) fail("theme-brick-missing", { name });
    const { folder } = pieces.get(name);
    if (folder !== name) fail("theme-piece-fields", { folder, name });
    if (syntax.includes(folder) || modifiers[folder]) fail("theme-named-brick-page", { folder });
    return declarations.get(folder);
  }

  // The words a piece may write: the theme's, and for the engine's own pieces
  // the engine's too, the theme's of the same name winning.
  const wordsOf = (name) => (pieces.get(name).engine ? { ...engineWords, ...words } : words);

  // A piece for the current language, its words in it.
  function brick(name) {
    if (!texts.has(name)) fail("theme-brick-missing", { name });
    const lang = currentLanguage();
    const said = wordsOf(name);
    return forLanguage(texts.get(name), lang).replace(WORD, (_call, word) =>
      // The client's is text, its {{ included, the brick being read as a
      // template after it; the designer's may be HTML.
      replaced[word] === undefined
        ? textIn(said[word], lang)
        : escapeAttr(textIn(replaced[word], lang)).replaceAll("{{", "&#123;&#123;"),
    );
  }

  // What each folder brings: <folder>/<folder>.css and <folder>/<folder>.js,
  // both optional. A page carries those of the bricks it uses: the frame's
  // first, then the others by name, the order being the cascade's. A theme
  // with no JavaScript has no .js, and its pages carry no <script>.
  const ordered = [frame, ...folders.filter((folder) => folder !== frame)];
  // The frame may name a brick nobody has: told by whoever uses it.
  const own = (folder, extension) => path.join(places.get(folder).dir, `${folder}.${extension}`);
  const sheets = ordered.filter((folder) => places.has(folder));
  const cssOf = new Map(
    sheets
      .filter((folder) => fs.existsSync(own(folder, "css")))
      .map((folder) => [
        folder,
        rewriteSheet(
          stripCss(readText(own(folder, "css"))),
          fontUrls,
          `${places.get(folder).shown}/${folder}.css`,
        ),
      ]),
  );
  const jsOf = new Map(
    sheets
      .filter((folder) => fs.existsSync(own(folder, "js")))
      .map((folder) => [folder, stripJs(readText(own(folder, "js"))).trim()]),
  );

  // The folders a brick needs: its own, and those of the pieces it puts in,
  // in place or once per item ({{> name …}}), and theirs in turn.
  const needs = new Map();
  function foldersOf(name) {
    if (needs.has(name)) return needs.get(name);
    // A modifier with no HTML brings its folder alone.
    if (modifiers[name] && !pieces.has(name)) return new Set([name]);
    if (!pieces.has(name)) fail("theme-brick-missing", { name });
    const { folder, source } = pieces.get(name);
    const found = new Set([folder]);
    needs.set(name, found);
    for (const [, piece] of [...source.matchAll(PIECE_CALL)]) {
      if (pieces.has(piece)) for (const f of foldersOf(piece)) found.add(f);
    }
    return found;
  }

  // What a page that uses these bricks carries: their CSS and their
  // JavaScript. names: the bricks (the frame's included).
  function assets(names) {
    const wanted = new Set([...names].flatMap((name) => [...foldersOf(name)]));
    const chosen = ordered.filter((folder) => wanted.has(folder));
    return {
      css: chosen
        .map((folder) => cssOf.get(folder))
        .filter(Boolean)
        .join(""),
      js: chosen
        .map((folder) => jsOf.get(folder))
        .filter(Boolean)
        .join("\n"),
    };
  }

  // Every word a piece of the site writes, the theme has. names: the bricks
  // of the pages (the frame, the pages', the 404's); those a text names are
  // added here. A brick no page uses is left unchecked: a designer who
  // removes a section and its words may keep its folder for later, as
  // Jekyll or Eleventy leave a layout no page names.
  function checkWords(names) {
    const used = new Set(
      [...names, ...Object.keys(layouts), ...Object.keys(modifiers)].flatMap((name) => [
        ...foldersOf(name),
      ]),
    );
    for (const [piece, { label, folder, source }] of pieces) {
      if (!used.has(folder)) continue;
      const said = wordsOf(piece);
      for (const [call, name] of source.matchAll(WORD))
        if (!Object.hasOwn(said, name))
          fail("theme-word-unknown", { label, call, known: Object.keys(said).join(", ") });
    }
  }

  return {
    brick,
    checkWords,
    // own: the words the client replaces, by name.
    useWords: (own) => {
      replaced = own;
    },
    hasBrick: (name) => texts.has(name),
    // Whether a brick is the engine's own, not replaced by the theme's.
    isEngine: (name) => pieces.get(name)?.engine === true,
    // The file of a piece, as a designer's error names it.
    labelOf: (name) => pieces.get(name).label,
    imageLayouts: layouts,
    modifiers,
    fields,
    assets,
    // The CSS of every brick, those no page uses too: what its selectors name
    // is a word a text may write (./css-words.js).
    sheets: () => [...cssOf.values()],
  };
}

// Each modifier applies to objects a text names: the base ones and the
// fences; a layout, to an image alone, and with no value. An object a
// modifier names hands {{class}} (and {{style}}, for a value) on, or the
// modifier would vanish: its brick, and every layout that takes an image's
// place. Two modifiers of one object taking the same shape of value would
// make {4:5} ambiguous.
function checkModifiers(modifiers, layouts) {
  const objects = Object.keys(layouts).filter((name) => !modifiers[name]);
  for (const [name, { on, value, layout }] of Object.entries(modifiers)) {
    const label = `theme/bricks/${name}/brick.json`;
    for (const object of on) {
      if (!objects.includes(object))
        fail("theme-modifier-object", { label, object, objects: objects.join(", ") });
    }
    if (layout && (value || on.length !== 1 || on[0] !== "image"))
      fail("theme-layout-on", { label, name });
    if (layout) continue;
    for (const object of on) {
      const shown = object === "image" ? ["image", ...layoutsOf(modifiers)] : [object];
      for (const brick of shown) {
        for (const key of value ? MODIFIED : ["class"]) {
          if (!layouts[brick].template.includes(`{{${key}}}`))
            fail("theme-modifier-hole", { brick, name, label, key });
        }
      }
      const same = Object.entries(modifiers).find(
        ([other, m]) => other < name && value && m.value === value && m.on.includes(object),
      );
      if (same)
        fail("theme-modifier-shape-twice", {
          label,
          other: same[0],
          name,
          value,
          object,
          example: VALUE_SHAPES[value].example,
        });
    }
  }
}

const layoutsOf = (modifiers) =>
  Object.entries(modifiers)
    .filter(([, m]) => m.layout)
    .map(([name]) => name);

export { LINK_TYPES, loadBricks };
