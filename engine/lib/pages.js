/* pages.js — writes the pages: for each language, the values of its <head>
 * and of the frame, the nav, the content inside the theme's frame brick, the
 * document around it (./document.js); beside it the .br and the Markdown
 * copy. Keeps the build's accounts as it goes: the URLs promised, the ones to
 * index, the pages over the weight ceiling, what brotli saved.
 *
 * A page is written once per language, each at its own URL (/de/…). Texts
 * link to a page by its address (/projects/night-lines, the first language's
 * segments, no prefix, see ./urls.js), which can name a page not written
 * yet: so the pages wait, written, until every one exists (finish()), and
 * only then is each link made to lead to the page in the language it is read
 * in.
 */

import fs from "node:fs";
import path from "node:path";
import { firstVisit } from "./budget.js";
import { brotli } from "./compress.js";
import { bodyClass, writeDocument } from "./document.js";
import { inLanguage, languageName, localized, textIn } from "./i18n.js";
import { escapeAttr } from "./markdown.js";
import { say } from "./refusal.js";
import { note } from "./tell.js";
import {
  isNotFound,
  languageFile,
  languageUrl,
  markdownFile,
  markdownUrl,
  pageUrl,
  prefixed,
} from "./urls.js";

const NOINDEX = '<meta name="robots" content="noindex">';

// A link in a page: an href to an address of the site, or the site's absolute
// URL of one (canonical, structured data, a Markdown copy).
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const HREF = /\bhref="(\/(?!\/)[^"#?]*)([^"]*)"/g;

// paths: the site's (./paths.js). config: ./config.js. theme: ./theme.js.
// send: built to be sent, its pages compressed at brotli's best (./compress.js).
function createPages({ paths, config, theme, send = false }) {
  const { OUTPUT, FAVICON } = paths;
  const { site, base, languages, defaultLanguage, locales } = config;

  // Derived from the same declarations as the pages, so a segment cannot drift
  // between the nav and its target. List pages have no title, so the
  // active-page marker is the only clue to where you are.
  let navLinks = [];
  let footerLinks = [];
  // sections: collections or standalone pages, in the order shown; the
  // second list is the footer's links.
  function nav(sections, footerSections = []) {
    const linksOf = (list) =>
      list.map((c) => ({
        title: c.title,
        href: pageUrl(c.segment),
        section: textIn(c.segment),
      }));
    navLinks = linksOf(sections);
    footerLinks = linksOf(footerSections);
  }
  // section, below: the segment of the entry to mark as current, if any.
  const isCurrent = (link, section) => section !== undefined && textIn(section) === link.section;
  // The nav as HTML, for a theme's own frame that writes {{page.nav}}.
  function navHtml(section) {
    return navLinks
      .map((link) => {
        const active = isCurrent(link, section) ? ' aria-current="page"' : "";
        return `<a href="${link.href}"${active}>${escapeAttr(localized(link.title))}</a>`;
      })
      .join("\n");
  }
  // The same links as data, for a frame that writes its own list:
  // { url, title, current }, current "page" or null.
  const linksFor = (links, section) =>
    links.map((link) => ({
      url: link.href,
      title: localized(link.title),
      current: isCurrent(link, section) ? "page" : null,
    }));
  // What the frame is handed, the client's words escaped: last, once build.js
  // has computed its own from them as they are written (./tree.js). The menus
  // hold the same links.
  const escapeWords = (values) => {
    const { page, site: words } = values;
    for (const link of [...page.navigation, ...page.footerNavigation])
      link.title = escapeAttr(link.title);
    return {
      ...values,
      site: {
        ...words,
        title: escapeAttr(words.title),
        // None when the client gives none: its line goes.
        footer: words.footer === null ? null : escapeAttr(words.footer),
      },
    };
  };
  // Links as a list of one menu, or of none when there are no links: what a
  // piece puts its <nav> or its <ul> in for, and only for a menu that exists.
  const menuOf = (links) => (links.length ? [{ links }] : []);

  /** @type {{ emittedUrls: Set<string>, indexedUrls: string[], overLimit: { page: string, weight: number }[], titles: { url: string, titles: number, file?: string, heading?: string }[], compressed: { files: number, raw: number, br: number } }} */
  const accounts = {
    // Every URL the build promises to answer. Handed to the link checker at
    // the end: the contract is declared here, nowhere else.
    emittedUrls: new Set(),
    // The ones a search result may point to: sitemap.xml lists these.
    indexedUrls: [],
    // The pages heavier than the site's limit, if it sets one.
    overLimit: [],
    // A page with more than one <h1> (finish), told at Verify.
    titles: [],
    // What the pre-compressed brotli saved, for the build's summary.
    compressed: { files: 0, raw: 0, br: 0 },
  };

  // Each page weighed against the site's limit, if it sets one (./config.js).
  // The images and fonts are in public/ by the time the pages are written;
  // the favicon is copied last, so it is counted from its source.
  const fileSize = (url) => fs.statSync(path.join(OUTPUT, decodeURI(url))).size;
  const FAVICON_BYTES = fs.statSync(FAVICON).size;

  // Every page, each language of it, written but not yet linked and on disk.
  const pending = [];
  // address → { en: '/en/projects/night-lines', de: '/de/projekte/nachtlinien' }
  const addresses = new Map();
  // URL → address, to name two pages that come to the same one.
  const urlOwners = new Map();
  // Every page written, for what is built from the whole of them (./routes.js).
  const registry = [];

  const alternateLink = (hreflang, href) =>
    `<link rel="alternate" hreflang="${hreflang}" href="${href}">`;

  // The site's languages, each at the same page: what the frame's language
  // menu shows, {{> language page.languages}}.
  const languagesOf = (urls, lang) =>
    languages.map((code) => ({
      code,
      name: languageName(code),
      href: urls[code],
      current: code === lang ? "true" : null,
    }));

  // segments: the page's address, [] for the root: strings, or one per
  // language, { en, de }. What depends on the language is given as a function
  // of it, called once per language: content, markdown, structuredData; the
  // theme's helpers read that language (localized(), site.brick(), …).
  // title, description: translated values. title: said in the title and the
  // card. section: the segment of the nav entry marked as current, if any.
  // description: the page's own summary, falling back to the site's for the
  // pages that are a way in rather than a text (the root, the lists).
  // content(lang, uses): the page's HTML, which adds to uses (a Set) the
  // bricks it is made of, for the CSS and JavaScript the page carries.
  /**
   * @param {unknown[]} segments
   * @param {{
   *   title?: any,
   *   section?: any,
   *   content: (lang: string, uses: Set<string>) => string,
   *   description?: any,
   *   markdown?: (lang: string) => string,
   *   structuredData?: (lang: string) => string,
   *   share?: { url: string, type: string, width: number | string, height: number | string },
   *   frame?: (values: Record<string, any>, lang: string) => Record<string, any>,
   *   source?: { file: string, heading?: string },
   *   brick?: string | null,
   *   kind?: string,
   *   name?: string,
   *   folder?: string,
   * }} options
   */
  // markdown: the page as Markdown (./llms.js), written beside it and
  // announced in its <head>. structuredData: its JSON-LD <script>
  // (./jsonld.js). share: its share card (./images.js), the site's own by default.
  // frame: what the frame is handed, made into what it is given in the end
  // (the values build.js computes, ./computed.js); as it is by default.
  // source: the file the page is read from, and the first "#" of its text,
  // if it writes one: what a second main title is told by (finish).
  // kind, name, folder, brick: what the <body>'s classes say, so that a page
  // is aimed at in CSS with no HTML of its own (bodyClass, ./document.js):
  // its kind ("home", "page", "list", "entry", "not-found"; "page" by
  // default), the file or folder it is made from, without ".md", the folder
  // an entry is in, and the theme's brick that made it.
  function page(
    segments,
    {
      title: pageTitle,
      section,
      content,
      description = config.site.description,
      markdown,
      structuredData,
      share = theme.share,
      frame: frameValues = (values) => values,
      source,
      brick = null,
      kind = "page",
      name: pageName,
      folder,
    },
  ) {
    const address = pageUrl(...segments);
    for (const [name, value] of Object.entries({ content, markdown, structuredData })) {
      if (value !== undefined && typeof value !== "function") {
        throw new Error(
          `page ${address}: ${name} is a function of the language, (lang) => …, called once per language`,
        );
      }
    }
    if (typeof content !== "function") throw new Error(`page ${address}: no content`);
    if (addresses.has(address)) throw new Error(`page ${address}: written twice`);
    // The 404 is kept out of the indexes: that much follows from where it sits.
    const noindex = isNotFound(segments);

    const urls = Object.fromEntries(languages.map((lang) => [lang, languageUrl(lang, segments)]));
    for (const lang of languages) {
      const taken = urlOwners.get(urls[lang]);
      if (taken)
        throw new Error(`pages ${taken} and ${address}: both are ${urls[lang]} in ${lang}`);
      urlOwners.set(urls[lang], address);
      // A language's own prefix must stay the only thing /xx/… can mean.
      if (prefixed() && segments.length && languages.includes(textIn(segments[0], lang))) {
        throw new Error(
          `page ${address}: its first segment in ${lang}, "${textIn(segments[0], lang)}", is a language's code, which opens every URL`,
        );
      }
      // With no prefix, index.html is the root's file.
      if (!prefixed() && segments.length === 1 && textIn(segments[0], lang) === "index") {
        throw new Error(`page ${address}: "index" is the root's file, the home page`);
      }
    }
    addresses.set(address, urls);
    registry.push({ segments, noindex });

    for (const lang of languages) {
      const html = inLanguage(lang, () => {
        const title = pageTitle && textIn(pageTitle, lang);
        const siteTitle = textIn(site.title, lang);
        // The page, written first: it says which bricks it used, and so which
        // CSS and JavaScript it carries (./theme.js).
        const uses = new Set([theme.settings.frame]);
        const main = content(lang, uses);
        const { styles, script, fonts } = theme.assets(uses);
        // The page in each language, and where a search engine goes when
        // nothing fits: the same page in the default language, which is also
        // where the root sends a reader whose language the site does not have.
        // A page kept out of the indexes names no other. A site of one
        // language has no other to name.
        const hreflangs =
          noindex || !prefixed()
            ? []
            : [
                ...languages.map((code) => alternateLink(code, `${base}${urls[code]}`)),
                alternateLink("x-default", `${base}${urls[defaultLanguage]}`),
              ];
        const markdownLink = markdown
          ? [`<link rel="alternate" type="text/markdown" href="${markdownUrl(lang, segments)}">`]
          : [];
        // What the head is written from, and what the frame is handed
        // (docs/bricks.md): the head is the engine's alone (./document.js),
        // the frame writes what goes inside <body>. Prose inside an
        // attribute is escaped: one straight quote would end it early. The
        // ones that are HTML the engine writes say so.
        const name = escapeAttr(title || siteTitle);
        const navigation = linksFor(navLinks, section);
        const footerNavigation = linksFor(footerLinks, section);
        const inLanguages = languagesOf(urls, lang);
        const head = {
          page: {
            lang,
            title: escapeAttr(title ? `${title} — ${siteTitle}` : siteTitle),
            // Its own title, or the site's: what a share card says.
            name,
            description: escapeAttr(textIn(description, lang)),
            // Absolute, for the readers that are not the browser. Same segments
            // as the page, so a canonical URL cannot drift from what it names.
            url: `${base}${urls[lang]}`,
            // Open Graph's type: "website" for every page. "article" would
            // say an entry is a dated piece of writing, which the content
            // does not say.
            type: "website",
            locale: locales[lang],
            // HTML: one og:locale:alternate per other language.
            locales: languages
              .filter((l) => l !== lang)
              .map((l) => `<meta property="og:locale:alternate" content="${locales[l]}">`)
              .join("\n"),
            // The share card.
            image: {
              url: `${base}${share.url}`,
              type: share.type,
              width: share.width,
              height: share.height,
              alt: name,
            },
            // HTML: the robots line of a page kept out of the indexes, the
            // hreflang links and the Markdown copy's, the structured data.
            robots: noindex ? NOINDEX : "",
            alternates: [...hreflangs, ...markdownLink].join("\n"),
            data: structuredData ? structuredData(lang) : "",
          },
          // A list: the fonts preloaded. The bricks' CSS and JS.
          site: { title: escapeAttr(siteTitle), fonts, styles, script },
        };
        const frame = theme.render(
          theme.settings.frame,
          escapeWords(
            frameValues(
              {
                page: {
                  lang,
                  // HTML: the nav, the current entry marked.
                  nav: navHtml(section),
                  // The same, and the footer's links, as lists of { url, title,
                  // current }; the menus, a list of one { links } or of none.
                  navigation,
                  footerNavigation,
                  navigationMenu: menuOf(navigation),
                  footerMenu: menuOf(footerNavigation),
                  content: main,
                  // A list: the page in each language, {{> language page.languages}}.
                  languages: inLanguages,
                  // The same as a menu, of none on a site of one language.
                  languagesMenu: menuOf(prefixed() ? inLanguages : []),
                },
                site: {
                  title: siteTitle,
                  footer: site.footer === undefined ? null : textIn(site.footer, lang),
                },
              },
              lang,
            ),
          ),
        );
        return writeDocument({
          ...head,
          body: { class: bodyClass({ kind, name: pageName, folder, brick }), frame },
        });
      });
      pending.push({
        lang,
        segments,
        url: urls[lang],
        noindex,
        html,
        markdown: markdown && inLanguage(lang, markdown),
        source,
      });
    }
  }

  // The address of a page, or of its Markdown copy, → its URL in a language.
  function target(address, lang) {
    if (addresses.has(address)) return addresses.get(address)[lang];
    const copy = address.endsWith(".md") && addresses.get(address.slice(0, -3));
    return copy ? `${copy[lang]}.md` : null;
  }

  // Every link to an address of the site, in a page or its Markdown copy,
  // made to lead to that page in `lang`. What is no page's address (a font,
  // an image, llms.txt) stays as it is: the link checker has the last word
  // on a link that leads nowhere (./links.js).
  const ABSOLUTE = new RegExp(`${escapeRegExp(base)}(/[^\\s"'<>)\\\\#?]*)`, "g");
  function link(text, lang) {
    return text
      .replace(HREF, (match, address, rest) => {
        const url = target(address, lang);
        return url ? `href="${url}${rest}"` : match;
      })
      .replace(ABSOLUTE, (match, address) => {
        const url = target(address, lang);
        return url ? `${base}${url}` : match;
      });
  }

  // A page and its brotli, which the .htaccess serves (./compress.js), added
  // to what finish() hands back; the same bytes give the page's weight on the
  // wire: one compression for both.
  /** @param {import("./output.js").OutputFile[]} files */
  function emit(files, file, html, { url, weighed = true }) {
    const raw = Buffer.from(html);
    const br = brotli(raw, { best: send });
    files.push({ file, bytes: html }, { file: `${file}.br`, bytes: br });
    accounts.compressed.files += 1;
    accounts.compressed.raw += raw.length;
    accounts.compressed.br += br.length;
    if (weighed && config.weightLimit) {
      const bytes = firstVisit(html, {
        htmlBytes: br.length,
        sizeOf: fileSize,
        extra: [FAVICON_BYTES],
      });
      if (bytes > config.weightLimit)
        accounts.overLimit.push({ page: url, weight: Math.round(bytes / 1024) });
    }
    accounts.emittedUrls.add(url);
  }

  // The root: for a server that cannot choose a language for a visitor (the
  // .htaccess does, by their browser's), the way to each, and the default
  // language's after an instant. Only names: the languages', each in itself.
  /** @param {import("./output.js").OutputFile[]} files */
  function rootPage(files) {
    const home = (lang) => languageUrl(lang, []);
    const html = `<!doctype html>
<html lang="${defaultLanguage}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeAttr(textIn(site.title, defaultLanguage))}</title>
  <meta http-equiv="refresh" content="0; url=${home(defaultLanguage)}">
  <link rel="canonical" href="${base}/">
  ${[
    ...languages.map((lang) => alternateLink(lang, `${base}${home(lang)}`)),
    alternateLink("x-default", `${base}/`),
  ].join("\n  ")}
</head>
<body>
  <ul>
${languages.map((lang) => `    <li><a href="${home(lang)}" hreflang="${lang}" lang="${lang}">${languageName(lang)}</a></li>`).join("\n")}
  </ul>
</body>
</html>
`;
    emit(files, "index.html", html, { url: "/", weighed: false });
    note(`  ✓ / (${say("built-languages")})`);
  }

  // After the last page: every page is made, each link now has its page.
  // → the files to write (./output.js): each page, its brotli, its Markdown
  // copy, in the order they were asked for.
  function finish() {
    /** @type {import("./output.js").OutputFile[]} */
    const files = [];
    for (const { lang, segments, url, noindex, html, markdown, source } of pending) {
      // A page has one main title at most, the theme's or the text's: what a
      // screen reader and a search engine read, its <h1>, not its look.
      const titles = (html.match(/<h1[\s>]/g) ?? []).length;
      if (titles > 1) accounts.titles.push({ url, titles, ...source });
      emit(files, languageFile(lang, segments), link(html, lang), { url });
      if (markdown) files.push({ file: markdownFile(lang, segments), bytes: link(markdown, lang) });
      if (!noindex) accounts.indexedUrls.push(url);
      note(`  ✓ ${url}`);
    }
    pending.length = 0;
    if (prefixed()) rootPage(files);
    return files;
  }

  return { nav, page, finish, link, accounts, registry };
}

export { createPages };
