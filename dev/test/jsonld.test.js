import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import { structuredData } from "../../engine/lib/jsonld.js";

const base = "https://example.org";
const studio = {
  title: "Studio Quattro",
  author: "Studio Quattro",
  authorType: "Organization",
  tagline: { en: "Graphic design in four languages", de: "Grafikdesign in vier Sprachen" },
  city: { en: "Zurich", de: "Zürich" },
  country: "CH",
  description: { en: "A fictional studio.", de: "Ein fiktives Studio." },
};

// The data a page carries, read back out of its <script>.
const dataOf = (script) => JSON.parse(script.replace(/^<script[^>]*>|<\/script>$/g, ""));

before(() => useLanguages(["en", "de"]));

describe("structuredData", () => {
  test("the site says who made it, in the language of the page", () => {
    const data = dataOf(structuredData({ site: studio, base }).website()("de"));
    assert.equal(data["@type"], "WebSite");
    assert.equal(data.inLanguage, "de");
    assert.equal(data.description, "Ein fiktives Studio.");
    assert.equal(data.author.address.addressLocality, "Zürich");
  });

  test("an Organization has a slogan, a Person a job and a home", () => {
    const organization = dataOf(structuredData({ site: studio, base }).website()("en")).author;
    assert.equal(organization["@type"], "Organization");
    assert.equal(organization.slogan, "Graphic design in four languages");
    const person = dataOf(
      structuredData({ site: { ...studio, authorType: "Person" }, base }).website()("en"),
    ).author;
    assert.equal(person["@type"], "Person");
    assert.equal(person.jobTitle, "Graphic design in four languages");
    assert.equal(person.homeLocation.name, "Zurich");
  });

  test('a "<" in a text cannot close the script', () => {
    const script = structuredData({ site: { ...studio, title: "A </script> B" }, base }).website()(
      "en",
    );
    assert.equal(script.slice(0, -"</script>".length).includes("</"), false);
  });
});
