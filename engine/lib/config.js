/* config.js — site.json, read and checked once: the designer's settings of
 * this site, its address, its languages, what it asks of its pages. Anything
 * missing or out of range stops the build here, before a single file is
 * written. The client's words for the whole site are content/site.md's
 * (./content.js), read with the texts and joined to these at the Read step
 * (./site.js). */

import crypto from "node:crypto";
import { SITE_LISTS, SITE_WORDS } from "./content.js";
import { fail } from "./designer.js";
import { readJson } from "./files.js";
import { useLanguages } from "./i18n.js";

// "fr", "de", "gsw": a language as <html lang> writes it. "fr_FR", "de_CH":
// the Open Graph locale it is given.
const LANGUAGE = /^[a-z]{2,3}$/;
const LOCALE = /^[a-z]{2,3}_[A-Z]{2}$/;
// What an image without alt does to the build.
const ALT_MODES = ["error", "warning"];

// The languages of "languages", in its order: the first is the one the site
// is written in first, and the one it speaks to whoever writes it.
const languagesOf = (locales) => Object.keys(locales);

// That first language, for what a site's actions say before the build has
// read site.json (./action.js); English when site.json cannot tell, the build
// then saying why.
// paths: the site's (./paths.js).
function firstLanguage({ SITE }) {
  try {
    return languagesOf(readJson(SITE).languages)[0] ?? "en";
  } catch {
    return "en";
  }
}

function readConfig({ SITE }) {
  const site = readJson(SITE);

  // The one place the site learns its own domain, for the links a remote
  // scraper has to resolve. No default: a wrong one points every preview card
  // at someone else's site, so an absent one stops the build.
  if (!site.url) fail("site-url-missing");

  // "id": who this site is, for its host. A send leaves it in the folder it
  // fills, and refuses a folder that holds another site's (./send.js): two
  // sites given the same folder would erase each other. The id, not the
  // address, names the site: one that changes its domain is still itself.
  // Missing, the build stops and gives one to write, made for this site.
  if (typeof site.id !== "string" || !site.id.trim())
    fail("site-id-missing", { id: crypto.randomUUID() });

  // Whether crawlers that train AI models may read the site (./robots.js).
  // Absent → they may, as with no robots.txt at all.
  if (!["undefined", "boolean"].includes(typeof site.allowAiTraining)) {
    fail("site-ai-training");
  }

  // A word of the client's left here: it would be read nowhere.
  for (const key of [...SITE_WORDS, ...SITE_LISTS])
    if (key in site) fail("site-word-moved", { key });

  // Where the work is made, named in every page's structured data
  // (./jsonld.js), with who makes it and where, the client's words.
  if (!site.country) fail("site-country-missing");
  // "authorType": a Person, the default, or an Organization (a studio, a
  // company): schema.org describes them differently.
  if (![undefined, "Person", "Organization"].includes(site.authorType)) {
    fail("site-author-type");
  }

  // Two settings, two jobs.
  // "languages": the languages the site is written in, each with its Open
  // Graph locale, { "fr": "fr_FR", "en": "en_US" }. Their order decides: the
  // first is the one it is written in first (the text before any "+++ xx"
  // line, the text a missing translation shows), and the one given to whoever
  // asks for none (a visitor whose browser speaks none of them, an address
  // with no language in it): the default language.
  const locales = site.languages;
  if (
    typeof locales !== "object" ||
    locales === null ||
    Array.isArray(locales) ||
    !Object.keys(locales).length
  ) {
    fail("site-languages-shape");
  }
  for (const [language, locale] of Object.entries(locales)) {
    if (!LANGUAGE.test(language)) fail("site-language-code", { language });
    if (!LOCALE.test(locale)) fail("site-language-locale", { language, locale });
  }
  const languages = languagesOf(locales);
  if ("defaultLanguage" in site) fail("site-default-language-gone", { first: languages[0] });
  useLanguages(languages);

  // An image without alt does not exist for a screen reader, a search engine or
  // an AI. "error", the default, stops the build; "warning" lists the
  // images and builds anyway.
  const altMode = site.missingAlt ?? ALT_MODES[0];
  if (!ALT_MODES.includes(altMode)) {
    fail("site-missing-alt-mode", { modes: ALT_MODES.join(", ") });
  }

  // "pageWeightLimitKB": optional, for the sites that want to play the game
  // (Quattro: 512, the 512kb.club's threshold). Every page must then weigh less on
  // a first visit (./budget.js), or the build fails. Absent: nothing is weighed.
  const limit = site.pageWeightLimitKB;
  if (limit !== undefined && !(Number.isFinite(limit) && limit > 0)) {
    fail("site-weight-limit");
  }

  // "w3cIgnore": what the W3C's validator does not know yet in the theme's CSS,
  // a regular expression found in its messages, which "check" leaves out
  // (./validate.js).
  if (site.w3cIgnore !== undefined && (typeof site.w3cIgnore !== "string" || !site.w3cIgnore))
    fail("site-w3c-ignore");

  return {
    site,
    base: site.url.replace(/\/$/, ""),
    languages,
    defaultLanguage: languages[0],
    locales,
    altMode,
    // In bytes; null when the site sets none.
    weightLimit: limit === undefined ? null : limit * 1024,
  };
}

export { firstLanguage, readConfig };
