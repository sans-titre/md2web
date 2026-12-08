/* i18n.js — the languages a site is written in, each with a page of its own
 * (/de/…, ./pages.js). A value is either a plain string, the same in every
 * language, or { fr, de, … }: the first language is required, a missing one
 * shows the first's text.
 *
 * The list is site.json's "languages", in its order, set once by
 * ./config.js before anything is read. While a page is written for one of
 * them (inLanguage), that is the current language, the one localized() and
 * the theme's texts speak. */

import { codeLines } from "../../reader/index.js";
import { refuse, speak } from "./refusal.js";

let LANGUAGES = [];
let CURRENT = null;

function useLanguages(list) {
  LANGUAGES = list;
  speak(list[0]);
}

const languages = () => LANGUAGES;

// A value in a given language; the first language by default, and in place
// of a missing one.
function textIn(value, lang = LANGUAGES[0]) {
  if (typeof value !== "object" || value === null) return String(value);
  if (value[LANGUAGES[0]] === undefined)
    throw new Error(`${JSON.stringify(value)}: no "${LANGUAGES[0]}", the site's first language`);
  return String(value[lang] ?? value[LANGUAGES[0]]);
}

// A value in a given language, as it is: not made a string, for a value that
// is a list. The first language's in place of a missing one.
const valueIn = (value, lang = LANGUAGES[0]) => value[lang] ?? value[LANGUAGES[0]];

// Runs build() with `lang` as the current language: what a page is written
// in. → what build(lang) returns
function inLanguage(lang, build) {
  CURRENT = lang;
  try {
    return build(lang);
  } finally {
    CURRENT = null;
  }
}

function currentLanguage() {
  if (!CURRENT)
    throw new Error(
      "no current language: this is written for a page, inside its content() (or markdown(), structuredData()), which is called once per language",
    );
  return CURRENT;
}

// A value in the current language.
const localized = (value) => textIn(value, currentLanguage());

// A theme text is written for every language at once, each in an element of
// its own: <span lang="de">Zurück</span>. For one language, the others'
// elements are gone (their line with them, when they were alone on it) and its
// own loses its lang (and the element too when lang was all it had). Leaf
// elements only: no element of the same name inside.
const LANG_ELEMENT = /<(\w+)([^>]*?)\slang="([a-z]{2,3})"([^>]*)>([\s\S]*?)<\/\1>/g;
const GONE = "\u0000";
function forLanguage(html, lang) {
  return html
    .replace(LANG_ELEMENT, (_element, tag, before, code, after, inner) => {
      if (code !== lang) return GONE;
      return `${before}${after}`.trim() ? `<${tag}${before}${after}>${inner}</${tag}>` : inner;
    })
    .replace(new RegExp(`^[ \\t]*${GONE}[ \\t]*\\r?\\n`, "gm"), "")
    .replaceAll(GONE, "");
}

// A body's parts, one per language: the text before the first "+++ xx" line
// is in the first language, each "+++ xx" opens the text in xx. A language
// with no block is absent (undefined). Inside a code block, a "+++ xx" line
// is text (reader/code-fences.js). where: names the file in an error.
const BLOCK = /^\+{3}\s*([a-z]+)\s*$/i;
function splitLanguages(body, where = "a text") {
  const lines = body.split("\n");
  const code = codeLines(lines);
  const parts = { [LANGUAGES[0]]: "" };
  const others = LANGUAGES.slice(1);
  let lang = LANGUAGES[0];
  /** @type {string[]} */
  let run = [];
  // A part ends where the next "+++ xx" line starts: with the line break
  // before it, if it holds any line.
  const close = (atBlock) => {
    parts[lang] = run.join("\n") + (atBlock && run.length ? "\n" : "");
    run = [];
  };
  lines.forEach((line, i) => {
    const block = !code.has(i) && line.match(BLOCK);
    if (!block) {
      run.push(line);
      return;
    }
    close(true);
    const written = block[1];
    lang = written.toLowerCase();
    if (!others.includes(lang)) {
      const here = { file: where, at: `+++ ${written}` };
      if (!others.length) refuse("language-only-one", { ...here, lang, first: LANGUAGES[0] });
      refuse("language-unknown", { ...here, lang, known: others.join(", ") });
    }
    if (lang in parts) refuse("language-twice", { file: where, at: `+++ ${written}`, lang });
  });
  close(false);
  return parts;
}

// A language's name in itself, capitalized as a heading: "Français",
// "Deutsch". Node's own data (Intl), nothing to declare.
function languageName(lang) {
  const name = new Intl.DisplayNames([lang], { type: "language" }).of(lang) ?? lang;
  return name[0].toLocaleUpperCase(lang) + name.slice(1);
}

export {
  currentLanguage,
  forLanguage,
  inLanguage,
  languageName,
  languages,
  localized,
  splitLanguages,
  textIn,
  useLanguages,
  valueIn,
};
