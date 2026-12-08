import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { htaccess } from "../../engine/lib/htaccess.js";

// The parts that depend on the site, each alone on a line as in the template
// (engine/docker/apache/.htaccess), a word of the template between them.
const template = [
  "HOST {{host}}",
  "NAME",
  "{{one_name}}",
  "ROOT",
  "{{root_redirect}}",
  "OLD",
  "{{old_addresses}}",
  "NOT FOUND",
  "{{not_found}}",
  "END",
].join("\n");

const several = {
  hostname: "studio.example.org",
  prefixed: true,
  languages: ["en", "de", "fr"],
  defaultLanguage: "en",
  oldAddresses: [
    { from: "projects", to: "/en/projects", lang: "en" },
    { from: "projekte", to: "/de/projekte", lang: "de" },
  ],
  notFound: { en: "en/404.html", de: "de/404.html", fr: "fr/404.html" },
};

const one = {
  hostname: "www.example.org",
  prefixed: false,
  languages: ["en"],
  defaultLanguage: "en",
  oldAddresses: [],
  notFound: null,
};

// The lines the table put between two words of the template.
function between(routes, from, to) {
  const lines = htaccess({ template, routes }).split("\n");
  return lines.slice(lines.indexOf(from) + 1, lines.indexOf(to));
}

describe("htaccess", () => {
  test("the host is the pattern of the site's own, its dots escaped", () => {
    assert.match(htaccess({ template, routes: several }), /^HOST studio\\\.example\\\.org$/m);
  });

  test("the name with www added leads to the site's, and the other way round", () => {
    assert.deepEqual(between(several, "NAME", "ROOT"), [
      "\tRewriteCond %{HTTP_HOST} ^www\\.studio\\.example\\.org(:[0-9]+)?$ [NC]",
      "\tRewriteRule ^ https://studio.example.org%{REQUEST_URI} [R=301,L]",
    ]);
    assert.deepEqual(between(one, "NAME", "ROOT"), [
      "\tRewriteCond %{HTTP_HOST} ^example\\.org(:[0-9]+)?$ [NC]",
      "\tRewriteRule ^ https://www.example.org%{REQUEST_URI} [R=301,L]",
    ]);
  });

  test("the root goes to the browser's language if the site has it, else the default's", () => {
    assert.deepEqual(between(several, "ROOT", "OLD"), [
      "\tRewriteCond %{HTTP:Accept-Language} ^\\s*de\\b [NC]",
      "\tRewriteRule ^$ /de [R=302,L]",
      "\tRewriteCond %{HTTP:Accept-Language} ^\\s*fr\\b [NC]",
      "\tRewriteRule ^$ /fr [R=302,L]",
      "\tRewriteRule ^$ /en [R=302,L]",
    ]);
  });

  test("a site of one language has no rule for its root", () => {
    assert.deepEqual(between(one, "ROOT", "OLD"), []);
  });

  test("the old addresses are rules, a heading for each language that has some", () => {
    assert.deepEqual(between(several, "OLD", "NOT FOUND"), [
      "\t# en",
      "\tRewriteRule ^projects$ /en/projects [R=301,L]",
      "\t# de",
      "\tRewriteRule ^projekte$ /de/projekte [R=301,L]",
    ]);
  });

  test("the 404 page of a language is for the URLs that open with it, the default's for the rest", () => {
    assert.deepEqual(between(several, "NOT FOUND", "END"), [
      "ErrorDocument 404 /en/404.html",
      '<If "%{REQUEST_URI} =~ m#^/de(/|$)#">',
      "\tErrorDocument 404 /de/404.html",
      "</If>",
      '<If "%{REQUEST_URI} =~ m#^/fr(/|$)#">',
      "\tErrorDocument 404 /fr/404.html",
      "</If>",
    ]);
  });

  test("a site with no 404 page has no ErrorDocument", () => {
    assert.deepEqual(between(one, "NOT FOUND", "END"), []);
  });
});
