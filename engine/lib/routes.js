/* routes.js — what the host answers that depends on the site, as data: the
 * languages and the one the root leads to, the addresses a page had before it
 * had a language, the 404 page of each language, the site's own host. Step 3,
 * Write (./site-files.js).
 *
 * Two readers, one table, so they cannot drift: ./htaccess.js renders it as the
 * .htaccess the host reads, and ./serve.js, the preview, answers from it. The
 * rules that are the same for every site stay in the .htaccess template
 * (engine/docker/apache/.htaccess); ./serve.js writes them as code, and
 * `make check` asks both the same questions.
 */

import { addressIn, isNotFound, languageFile, languageUrl, prefixed } from "./urls.js";

/** @typedef {{ from: string, to: string, lang: string }} OldAddress from: no
 * leading slash (projects/night-lines), to: the URL it leads to */
/** @typedef {{
 *   hostname: string,
 *   prefixed: boolean,
 *   languages: string[],
 *   defaultLanguage: string,
 *   oldAddresses: OldAddress[],
 *   notFound: Record<string, string> | null,
 * }} Routes hostname: the site's own (site.json "url"). prefixed: several
 * languages, which open the URLs. notFound: each language's 404 page, as its
 * file under public/, null when the site has none. */

// Every page, in each language, as an address with no language in it: what the
// site answered before its pages had one, and what a reader may type. It
// leads, for good (301), to the page in the language that name is in. A name
// that several languages have (a word the same in French and English), or
// that is one page's in one language and another's in another, belongs to the
// default language if it is one of them, else to the first. None on a site of
// one language: its addresses have no language to lack.
// pages: [{ segments, noindex }] (./pages.js). → [{ from, to, lang }]
/** @returns {OldAddress[]} */
function oldAddresses(pages, languages, defaultLanguage) {
  if (!prefixed()) return [];
  const claims = new Map();
  for (const { segments, noindex } of pages) {
    if (noindex || !segments.length) continue;
    for (const lang of languages) {
      const address = addressIn(lang, segments);
      claims.set(address, [...(claims.get(address) || []), { lang, segments }]);
    }
  }
  return [...claims]
    .map(([address, owners]) => {
      const { lang, segments } = owners.find((o) => o.lang === defaultLanguage) || owners[0];
      return { from: address.slice(1), to: languageUrl(lang, segments), lang };
    })
    .sort((a, b) => languages.indexOf(a.lang) - languages.indexOf(b.lang));
}

// The 404 page, page(['404']), of each language: the one a URL of that language
// shows (the default language's for any other). None if the site has no such
// page.
function notFoundPages(pages, languages) {
  if (!pages.some(({ segments }) => isNotFound(segments))) return null;
  return Object.fromEntries(languages.map((lang) => [lang, languageFile(lang, ["404"])]));
}

// hostname: the site's, from site.json's "url". pages, languages,
// defaultLanguage: ./pages.js, ./config.js.
/** @returns {Routes} */
function routes({ hostname, pages, languages, defaultLanguage }) {
  return {
    hostname,
    prefixed: prefixed(),
    languages,
    defaultLanguage,
    oldAddresses: oldAddresses(pages, languages, defaultLanguage),
    notFound: notFoundPages(pages, languages),
  };
}

export { oldAddresses, routes };
