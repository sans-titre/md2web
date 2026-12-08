/* urls.js — the URL shape, and the files that answer it.
 *
 * Every page has one URL per language, the language first: /de/projekte/nachtlinien.
 * A site of one language has no language to say: /projekte/nachtlinien, and the
 * root is its home page. No extension, no trailing slash. Pages stay flat
 * .html files and the only index.html is the root one, so "de/projekte.html"
 * (the list) and "de/projekte/" (the entries) never collide — which is what
 * lets a section and its entries share one URL segment. Resolving
 * /de/projekte/nachtlinien back onto the file is the server's job
 * (engine/docker/apache/.htaccess).
 *
 * A page is named by its segments: ['projects', 'night-lines'], each a plain
 * string, the same in every language, or { en, de, … } (./i18n.js).
 */

import { languages, textIn } from "./i18n.js";

// What a slug may be: it ends up in a URL, read out loud and typed by hand.
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// A segment in a language. A page's name in the URL is never left to a
// fallback: one given per language must name every language, and each is a
// slug.
function segmentIn(segment, lang) {
  if (typeof segment === "object" && segment !== null) {
    const missing = languages().filter((l) => segment[l] === undefined);
    if (missing.length)
      throw new Error(
        `${JSON.stringify(segment)}: a name in the URL, but none in ${missing.join(", ")}`,
      );
  }
  const value = textIn(segment, lang);
  if (!SLUG.test(value))
    throw new Error(
      `"${value}", a name in the URL (${lang}), is not lowercase letters and digits separated by dashes`,
    );
  return value;
}

// A page's name with no language in front, in a language: /projekte/nachtlinien.
// The root is "/".
const addressIn = (lang, segments) =>
  segments.length ? `/${segments.map((s) => segmentIn(s, lang)).join("/")}` : "/";

// The address of a page, as a text links to it: its segments in the first
// language, no prefix (/projects/night-lines). Rewritten to the URL of the
// language the link is read in (./pages.js).
const pageUrl = (...segments) => addressIn(languages()[0], segments);

// Whether the language opens the URLs: only on a site of several, where the
// root sends each reader to theirs. With one, nothing to choose, nothing to say.
const prefixed = () => languages().length > 1;

// A page in a language, as its path under public/ with no extension:
// de/projekte/nachtlinien, de for the root of a language, index for the root
// of a site of one.
function stem(lang, segments) {
  const names = segments.map((s) => segmentIn(s, lang));
  if (prefixed()) return [lang, ...names].join("/");
  return names.length ? names.join("/") : "index";
}

// A page in a language: its URL (/de/projekte/nachtlinien, the root of the
// language /de) and the flat file that answers it.
const languageUrl = (lang, segments) =>
  !prefixed() && !segments.length ? "/" : `/${stem(lang, segments)}`;
const languageFile = (lang, segments) => `${stem(lang, segments)}.html`;

// The reverse: the URL a page file answers at, from its path under public/.
// index.html is "/", de.html is "/de", de/x.html is "/de/x".
function fileUrl(relativePath) {
  const rel = relativePath.replace(/\.html$/, "");
  return rel === "index" ? "/" : `/${rel}`;
}

// The Markdown copy of a page sits beside its file: /de/projekte/nachtlinien.md.
const markdownUrl = (lang, segments) => `/${stem(lang, segments)}.md`;
const markdownFile = (lang, segments) => `${stem(lang, segments)}.md`;

// The page served on any unknown URL, page(['404']) (./routes.js): never in
// an index.
const isNotFound = (segments) => segments.length === 1 && segments[0] === "404";

export {
  addressIn,
  fileUrl,
  isNotFound,
  languageFile,
  languageUrl,
  markdownFile,
  markdownUrl,
  pageUrl,
  prefixed,
  SLUG,
};
