import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import { oldAddresses, routes } from "../../engine/lib/routes.js";

const projects = { en: "projects", de: "projekte" };
const nightLines = { en: "night-lines", de: "nachtlinien" };
const pages = [
  { segments: [] },
  { segments: [projects] },
  { segments: [projects, nightLines] },
  { segments: ["404"], noindex: true },
  { segments: ["legal"], noindex: true },
];

describe("oldAddresses", () => {
  before(() => useLanguages(["en", "de"]));

  test("a page with no language in its address leads to the page in that name's language", () => {
    const table = oldAddresses(pages, ["en", "de"], "en");
    assert.deepEqual(
      table.filter((row) => row.from.startsWith("proje")),
      [
        { from: "projects", to: "/en/projects", lang: "en" },
        { from: "projects/night-lines", to: "/en/projects/night-lines", lang: "en" },
        { from: "projekte", to: "/de/projekte", lang: "de" },
        { from: "projekte/nachtlinien", to: "/de/projekte/nachtlinien", lang: "de" },
      ],
    );
  });

  test("the home page and the pages marked noindex, the 404 included, have none", () => {
    const table = oldAddresses(pages, ["en", "de"], "en");
    assert.equal(
      table.some((row) => ["", "legal", "404"].includes(row.from)),
      false,
    );
  });

  test("a name the languages share belongs to the default language", () => {
    const table = oldAddresses([{ segments: ["contact"] }], ["fr", "en"], "en");
    assert.deepEqual(table, [{ from: "contact", to: "/en/contact", lang: "en" }]);
  });

  test("a site of one language has none", () => {
    useLanguages(["en"]);
    assert.deepEqual(oldAddresses(pages, ["en"], "en"), []);
  });
});

describe("routes", () => {
  const hostname = "studio.example.org";

  test("a site of several languages: they open the URLs, each with its 404", () => {
    useLanguages(["en", "de"]);
    const table = routes({ hostname, pages, languages: ["en", "de"], defaultLanguage: "en" });
    assert.equal(table.hostname, hostname);
    assert.equal(table.prefixed, true);
    assert.deepEqual(table.languages, ["en", "de"]);
    assert.equal(table.defaultLanguage, "en");
    assert.deepEqual(table.oldAddresses, oldAddresses(pages, ["en", "de"], "en"));
    assert.deepEqual(table.notFound, { en: "en/404.html", de: "de/404.html" });
  });

  test("a site of one language: nothing opens the URLs, no old address, a 404 at the root", () => {
    useLanguages(["en"]);
    const table = routes({ hostname, pages, languages: ["en"], defaultLanguage: "en" });
    assert.equal(table.prefixed, false);
    assert.deepEqual(table.oldAddresses, []);
    assert.deepEqual(table.notFound, { en: "404.html" });
  });

  test("a name the languages share is one old address, the default language's", () => {
    useLanguages(["fr", "en"]);
    const table = routes({
      hostname,
      pages: [{ segments: ["contact"] }],
      languages: ["fr", "en"],
      defaultLanguage: "fr",
    });
    assert.deepEqual(table.oldAddresses, [{ from: "contact", to: "/fr/contact", lang: "fr" }]);
  });

  test("a site with no 404 page has none in the table", () => {
    useLanguages(["en", "de"]);
    const table = routes({
      hostname,
      pages: [{ segments: [] }, { segments: [projects] }],
      languages: ["en", "de"],
      defaultLanguage: "en",
    });
    assert.equal(table.notFound, null);
  });

  test("the table is data: it comes back from JSON as it went in", () => {
    useLanguages(["en", "de"]);
    const table = routes({ hostname, pages, languages: ["en", "de"], defaultLanguage: "en" });
    assert.deepEqual(JSON.parse(JSON.stringify(table)), table);
  });
});
