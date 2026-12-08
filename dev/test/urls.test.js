import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import {
  addressIn,
  fileUrl,
  languageFile,
  languageUrl,
  markdownFile,
  markdownUrl,
  pageUrl,
  prefixed,
} from "../../engine/lib/urls.js";
import { refuses } from "./support.js";

const projects = { en: "projects", de: "projekte" };
const nightLines = { en: "night-lines", de: "nachtlinien" };

describe("a site of several languages", () => {
  before(() => useLanguages(["en", "de"]));

  test("the language opens the URLs", () => {
    assert.equal(prefixed(), true);
    assert.equal(languageUrl("de", [projects, nightLines]), "/de/projekte/nachtlinien");
  });

  test("each language has a home page of its own", () => {
    assert.equal(languageUrl("de", []), "/de");
    assert.equal(languageFile("de", []), "de.html");
  });

  test("a page is a flat .html file", () => {
    assert.equal(languageFile("de", [projects, nightLines]), "de/projekte/nachtlinien.html");
  });

  test("its Markdown copy sits beside it", () => {
    assert.equal(markdownUrl("de", [projects, nightLines]), "/de/projekte/nachtlinien.md");
    assert.equal(markdownFile("de", []), "de.md");
  });

  test("a link to a page is written in the first language, with no prefix", () => {
    assert.equal(pageUrl("projects", "night-lines"), "/projects/night-lines");
  });

  test("a name in the URL is the same everywhere, or has every language", () => {
    assert.equal(addressIn("de", [projects, nightLines]), "/projekte/nachtlinien");
    refuses(() => addressIn("de", [{ en: "about" }]));
  });

  test("a name in the URL is lowercase letters and digits joined by dashes", () => {
    refuses(() => addressIn("en", ["Night Lines"]));
  });
});

describe("a site of one language", () => {
  before(() => useLanguages(["en"]));

  test("no language opens the URLs", () => {
    assert.equal(prefixed(), false);
    assert.equal(languageUrl("en", [projects, nightLines]), "/projects/night-lines");
  });

  test("the root is the home page", () => {
    assert.equal(languageUrl("en", []), "/");
    assert.equal(languageFile("en", []), "index.html");
  });
});

describe("fileUrl", () => {
  test("a file under public/ gives the URL it answers at", () => {
    assert.equal(fileUrl("index.html"), "/");
    assert.equal(fileUrl("de.html"), "/de");
    assert.equal(fileUrl("de/projekte/nachtlinien.html"), "/de/projekte/nachtlinien");
  });
});
