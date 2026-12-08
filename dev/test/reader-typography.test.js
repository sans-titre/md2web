import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inline, read, typeset } from "../../reader/index.js";

const NARROW = " ";
const FULL = " ";
// The spaces made visible, so a failure says which one is where.
const shown = (text) => text.replaceAll(NARROW, "⍽").replaceAll(FULL, "·");
const fr = (text) => shown(typeset(text, "fr"));

describe("typeset, French", () => {
  test("a narrow space before ; ! ?, added or replacing a typed one", () => {
    assert.equal(fr("Bonjour! Ça va ? Oui; merci !"), "Bonjour⍽! Ça va⍽? Oui⍽; merci⍽!");
  });

  test("a run of marks takes one space before it", () => {
    assert.equal(fr("Quoi?!"), "Quoi⍽?!");
  });

  test("a full space before a colon", () => {
    assert.equal(fr("Note: lire. Note : relire."), "Note·: lire. Note·: relire.");
  });

  test("a narrow space inside « », added or replacing a typed one", () => {
    assert.equal(fr("Il dit «oui» puis « non »."), "Il dit «⍽oui⍽» puis «⍽non⍽».");
  });

  test("a mark between two characters is no punctuation: left alone", () => {
    assert.equal(
      fr("À 12:30, voir https://example.org/a?b=1."),
      "À 12:30, voir https://example.org/a?b=1.",
    );
  });

  test("a mark after an opening one stays glued: (!)", () => {
    assert.equal(fr("Un détail (!) et (?)"), "Un détail (!) et (?)");
  });

  test("a number and its unit, the space typed", () => {
    assert.equal(fr("12 kg, 15 %, 30 €, 3 h, 20 °C"), "12·kg, 15·%, 30·€, 3·h, 20·°C");
  });

  test("a number before a word is no unit", () => {
    assert.equal(fr("12 millions, 2 mois, 3 minutes"), "12 millions, 2 mois, 3 minutes");
  });

  test("a unit glued to its number is left as typed", () => {
    assert.equal(fr("15%"), "15%");
  });

  test("fr-FR and fr-CH are French", () => {
    assert.equal(shown(typeset("Oui!", "fr-FR")), "Oui⍽!");
    assert.equal(shown(typeset("Oui!", "fr-CH")), "Oui⍽!");
  });

  test("Canadian French sets no space before ; ! ?, but before : and inside « »", () => {
    assert.equal(shown(typeset("Oui! «Note: x»", "fr-CA")), "Oui! «⍽Note·: x⍽»");
  });
});

describe("typeset, another language", () => {
  test("English, no language, a language merely starting with fr: as typed", () => {
    for (const lang of ["en", undefined, "fra-x"]) {
      assert.equal(typeset("Hello! Note: 12 kg «x»", lang), "Hello! Note: 12 kg «x»");
    }
  });
});

describe("the reader sets a text in its language", () => {
  test("a mark after a word in bold or a link takes its space", () => {
    assert.equal(
      shown(inline("**Bonjour**! Voir [ici]!", { lang: "fr" })),
      "<strong>Bonjour</strong>⍽! Voir [ici]⍽!",
    );
    assert.equal(
      shown(inline("[Bonjour](https://example.org)!", { lang: "fr" })),
      '<a href="https://example.org">Bonjour</a>⍽!',
    );
  });

  test("code is never touched", () => {
    assert.equal(
      shown(inline("Lancer `a ! b : c` !", { lang: "fr" })),
      "Lancer <code>a ! b : c</code>⍽!",
    );
    const [block] = read("```\nNote: oui !\n```", { lang: "fr" });
    assert.match(block.html, /Note: oui !/);
  });

  test("a paragraph, a heading, a caption", () => {
    const blocks = read('# Titre: un\n\nOui!\n\n![Une photo](a.jpg "Légende !")', { lang: "fr" });
    assert.equal(shown(blocks[0].html), "<h1>Titre·: un</h1>\n<p>Oui⍽!</p>");
    assert.equal(shown(blocks[1].image.caption), "Légende⍽!");
  });

  test("a line break before a mark leaves it where it is", () => {
    assert.equal(shown(inline("Oui\n! non", { lang: "fr" })), "Oui\n! non");
  });

  test("without a language, the text as typed", () => {
    assert.equal(inline("Bonjour! Note: 12 kg"), "Bonjour! Note: 12 kg");
  });
});

describe("quotes and apostrophes, set in the text's language", () => {
  test("English: curly pairs, an apostrophe inside a word", () => {
    assert.equal(
      inline(`The seed's "own" 'true' leaves`, { lang: "en" }),
      "The seed’s “own” ‘true’ leaves",
    );
  });

  test("French: guillemets with their narrow spaces, an apostrophe", () => {
    assert.equal(shown(inline(`L'idée "dit-il"`, { lang: "fr" })), "L’idée «⍽dit-il⍽»");
  });

  test("German low-high, Swiss German guillemets: the region first", () => {
    assert.equal(inline(`"ja" und 'nein'`, { lang: "de" }), "„ja“ und ‚nein‘");
    assert.equal(inline(`"ja"`, { lang: "de-CH" }), "«ja»");
  });

  test("a quote around bold or a link pairs across it", () => {
    assert.equal(
      inline(`"**bold**" and "[a](https://example.org)"`, { lang: "en" }),
      '“<strong>bold</strong>” and “<a href="https://example.org">a</a>”',
    );
  });

  test("code keeps its quotes, and nothing else is replaced", () => {
    assert.equal(
      inline('`"x"` "y" (c) --', { lang: "en" }),
      "<code>&quot;x&quot;</code> “y” (c) --",
    );
  });

  test("no language, or one with no pair: as typed", () => {
    assert.equal(inline(`"x" it's`), `"x" it's`);
    assert.equal(inline(`"x"`, { lang: "nl" }), `"x"`);
  });

  test("a heading and a caption too", () => {
    const blocks = read(`# "Titre"\n\n![Une photo](a.jpg "L'été")`, { lang: "fr" });
    assert.equal(shown(blocks[0].html), "<h1>«⍽Titre⍽»</h1>");
    assert.equal(blocks[1].image.caption, "L’été");
  });

  test("a line that is no Markdown (a header's value): its quotes, its marks kept", () => {
    assert.equal(
      shown(typeset(`L'été "chaud" *x* [y] & <z>`, "fr")),
      "L’été «⍽chaud⍽» *x* [y] & <z>",
    );
    assert.equal(typeset(`Rien "x"`, undefined), `Rien "x"`);
  });
});
