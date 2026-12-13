import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { readConfig } from "../../engine/lib/config.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { refuses } from "./support.js";

// config.js reads site.json from the site's folder: one of its own.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-config-"));

const paths = sitePaths(work);

after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

const studio = {
  id: "0f1e2d3c-studio",
  authorType: "Organization",
  country: "CH",
  url: "https://example.org/",
  languages: { en: "en_GB", de: "de_CH" },
};

// What site.json holds, as a site writes it, with what a test changes.
function read(changes = {}) {
  const site = { ...studio, ...changes };
  for (const key of Object.keys(site)) if (site[key] === undefined) delete site[key];
  fs.writeFileSync(path.join(work, "site.json"), JSON.stringify(site));
  return readConfig(paths);
}

describe("readConfig", () => {
  test("a site gives its languages, its default language and its address", () => {
    const config = read();
    assert.deepEqual(config.languages, ["en", "de"]);
    assert.equal(config.defaultLanguage, "en");
    assert.equal(config.base, "https://example.org");
  });

  test("the default language is the first of the languages, in their order", () => {
    assert.equal(read({ languages: { de: "de_CH", en: "en_GB" } }).defaultLanguage, "de");
  });

  test("a page weight limit is given in bytes, and none when the site sets none", () => {
    assert.equal(read({ pageWeightLimitKB: 512 }).weightLimit, 512 * 1024);
    assert.equal(read().weightLimit, null);
  });

  test('an image with no alt stops the build, unless the site says "warning"', () => {
    assert.equal(read().altMode, "error");
    assert.equal(read({ missingAlt: "warning" }).altMode, "warning");
  });
});

test("a site.json with no id is told one, made for it", () => {
  refuses(() => read({ id: undefined }), { message: /"id": "[0-9a-f-]{36}"/ });
});

// A site.json the build refuses, one mistake each.
/** @type {[name: string, changes: Record<string, unknown>][]} */
const REFUSED = [
  ["no url", { url: undefined }],
  ["no id", { id: undefined }],
  ["an id that is no text", { id: 42 }],
  ["an allowAiTraining that is not true or false", { allowAiTraining: "no" }],
  ["a word of the client's, which content/site.md holds", { tagline: "Design" }],
  ["the client's navigation, which content/site.md holds", { navigation: "about" }],
  ["no country", { country: undefined }],
  ["an authorType that is neither Person nor Organization", { authorType: "Company" }],
  ["no languages", { languages: undefined }],
  ["languages given as a list", { languages: ["en", "de"] }],
  ["languages given as null", { languages: null }],
  ["languages with none in it", { languages: {} }],
  ["a language code that is not a code", { languages: { english: "en_GB" } }],
  ["a locale that is not a locale", { languages: { en: "en-GB" } }],
  ["a defaultLanguage, which the order of the languages says", { defaultLanguage: "en" }],
  ["a missingAlt that is neither error nor warning", { missingAlt: "ignore" }],
  ["a w3cIgnore that is no text", { w3cIgnore: true }],
  ["a page weight limit of 0", { pageWeightLimitKB: 0 }],
  ["a page weight limit that is not a number", { pageWeightLimitKB: "512" }],
];

describe("readConfig, a site.json it refuses", () => {
  for (const [name, changes] of REFUSED) {
    test(name, () => {
      refuses(() => read(changes));
    });
  }
});
