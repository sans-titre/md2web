import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  forLanguage,
  inLanguage,
  languageName,
  localized,
  splitLanguages,
  textIn,
  useLanguages,
} from "../../engine/lib/i18n.js";
import { refuses } from "./support.js";

useLanguages(["en", "de", "fr"]);

describe("textIn", () => {
  const city = { en: "Zurich", de: "Zürich" };

  test("a plain string is the same in every language", () => {
    assert.equal(textIn("CH", "de"), "CH");
  });

  test("a value is read in its language", () => {
    assert.equal(textIn(city, "de"), "Zürich");
  });

  test("a missing language shows the first language", () => {
    assert.equal(textIn(city, "fr"), "Zurich");
  });

  test("a value with no first language fails", () => {
    refuses(() => textIn({ de: "Zürich" }));
  });
});

describe("inLanguage", () => {
  test("localized() reads in the language the page is written in", () => {
    assert.equal(
      inLanguage("de", () => localized({ en: "Back", de: "Zurück" })),
      "Zurück",
    );
  });

  test("localized() outside a page fails", () => {
    refuses(() => localized({ en: "Back" }));
  });
});

describe("forLanguage", () => {
  const back = '<span lang="en">Back</span>\n<span lang="de">Zurück</span>\n';

  test("the other languages go, with their line", () => {
    assert.equal(forLanguage(back, "de"), "Zurück\n");
  });

  test("an element keeps its other attributes and loses its lang", () => {
    assert.equal(forLanguage('<a href="/" lang="de">Zurück</a>', "de"), '<a href="/">Zurück</a>');
  });
});

describe("splitLanguages", () => {
  test("the text before the first +++ is in the first language", () => {
    assert.deepEqual(splitLanguages("Hello\n\n+++ de\n\nHallo\n"), {
      en: "Hello\n\n",
      de: "\nHallo\n",
    });
  });

  test("a language with no block is absent", () => {
    assert.equal(splitLanguages("Hello").de, undefined);
  });

  test("a language the site does not have fails", () => {
    refuses(() => splitLanguages("Hello\n+++ it\nCiao", "projects/x"));
  });

  test("a language given twice fails", () => {
    refuses(() => splitLanguages("Hello\n+++ de\nHallo\n+++ de\nHallo", "projects/x"));
  });
});

describe("languageName", () => {
  test("a language is named in itself, capitalized", () => {
    assert.deepEqual(["en", "de", "fr"].map(languageName), ["English", "Deutsch", "Français"]);
  });
});
