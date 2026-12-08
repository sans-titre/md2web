/* jsonld.js — structured data (schema.org, as JSON-LD) for the home page.
 *
 * Only what is true by construction: the site, who made it, where they are,
 * all from content/site.md, and the country from site.json. An entry of a folder gets none: the engine does not
 * know what an entry is (a work, a person, a post), and data that guesses
 * would assert what the content does not say. A designer who knows writes
 * schema.org microdata in the brick (docs/bricks.md).
 *
 * The home says it in each language: the builder returns a function of the
 * language, which page() calls once per language (./pages.js).
 */

import { textIn } from "./i18n.js";
import { indented } from "./template.js";

// Inside a <script>, "</" would end it early: JSON allows the escape. Written
// out, as a person reads it; where it sits is the template's (./template.js).
function script(data) {
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }, null, 2).replace(
    /</g,
    "\\u003c",
  );
  return `<script type="application/ld+json">\n${indented(json, "  ")}\n</script>`;
}

// site: config.site, site.json's settings and content/site.md's words
// (./config.js); base: its address without the trailing slash.
function structuredData({ site, base }) {
  // What the data of a page says in `lang`: build(pick, lang) → the object,
  // pick reading a translated value in that language.
  const inEachLanguage = (build) => (lang) => script(build((value) => textIn(value, lang), lang));

  // Who and where: what a search that names a craft or a city matches. A
  // Person has a job and a home; an Organization (site.json's "authorType") a
  // slogan and an address.
  const authorIn = (pick) => {
    const address = {
      "@type": "PostalAddress",
      addressLocality: pick(site.city),
      addressCountry: site.country,
    };
    const who = { name: pick(site.author), url: `${base}/` };
    if (site.authorType === "Organization")
      return { "@type": "Organization", ...who, slogan: pick(site.tagline), address };
    return {
      "@type": "Person",
      ...who,
      jobTitle: pick(site.tagline),
      homeLocation: { "@type": "Place", name: pick(site.city), address },
    };
  };

  return {
    website: () =>
      inEachLanguage((pick, lang) => ({
        "@type": "WebSite",
        name: pick(site.title),
        url: `${base}/`,
        description: pick(site.description),
        inLanguage: lang,
        author: authorIn(pick),
      })),
  };
}

export { structuredData };
