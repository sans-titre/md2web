import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inline, plain, speak } from "../../reader/index.js";
import { refuses } from "./refuses.js";

speak("en");

const where = (at) => ({ file: "notes/a.md", at });

describe("inline", () => {
  test("a line as CommonMark reads it inside a paragraph, as HTML", () => {
    assert.equal(
      inline("Du *pain* & du [sel](https://example.org)."),
      'Du <em>pain</em> &amp; du <a href="https://example.org">sel</a>.',
    );
  });

  test("an image inside a text is refused", () => {
    refuses(() => inline("Voici le livre ![couverture](livre.jpg) en vente.", { where }), {
      message: /^notes\/a\.md: the image !\[couverture\]\(livre\.jpg\) must be alone on its line/,
    });
  });

  test("HTML is refused, naming the first line of it", () => {
    refuses(() => inline("Un <span>mot</span>.", { where }), { message: /"<span>" is HTML/ });
  });

  test("a link goes through the engine's hook", () => {
    assert.equal(
      inline("[le pain](bread.md)", { link: (href) => href.replace(/\.md$/, "") }),
      '<a href="bread">le pain</a>',
    );
  });
});

// A line holds no table and no note's text, only what can stand in a
// paragraph: a superscript, and the call of a note, which a line cannot name.
describe("inline and plain, extensions", () => {
  test("a superscript, on, is a <sup>; off, it is refused", () => {
    assert.equal(inline("m^2^", { extensions: ["superscript"] }), "m<sup>2</sup>");
    refuses(() => inline("m^2^", { where }), {
      message: /^notes\/a\.md: "\^2\^" is a superscript; this site does not take superscripts/,
    });
  });

  test("a call has no note to name in a line: on or off, it is refused, each its own way", () => {
    refuses(() => inline("A[^1]", { where, extensions: [{ footnote: "call" }] }), {
      message: /^notes\/a\.md: "\[\^1\]" calls a note that is nowhere/,
    });
    refuses(() => inline("A[^1]", { where }), {
      message: /^notes\/a\.md: "\[\^1\]" is a footnote; this site does not take footnotes/,
    });
  });

  test("a line is no table", () => {
    assert.equal(inline("| a | b |", { extensions: ["table"] }), "| a | b |");
    assert.equal(inline("| a | b |"), "| a | b |");
  });

  test("plain: a superscript is its text, refused when off, as in a text", () => {
    assert.equal(plain("m^2^", { extensions: ["superscript"] }), "m2");
    refuses(() => plain("m^2^", { where }), { message: /is a superscript/ });
  });

  test("a name outside the set is the engine's mistake, not a refusal", () => {
    assert.throws(() => inline("a", { extensions: ["tables"] }), {
      message: /no extension "tables"/,
    });
  });
});

describe("plain", () => {
  test("the line as plain text: the Markdown's tags gone", () => {
    assert.equal(plain("Le *pain* de **Léa**"), "Le pain de Léa");
    assert.equal(plain("Le [pain](bread.md) <3"), "Le pain <3");
  });

  test("it is read as a text is: HTML and an image are refused", () => {
    refuses(() => plain("Un <b>pain</b>", { where }));
    refuses(() => plain("![a](a.jpg)", { where }));
  });

  test("its links go through the hook too", () => {
    assert.throws(
      () =>
        plain("[a](b.md)", {
          link: () => {
            throw new Error("the engine's refusal");
          },
        }),
      /the engine's refusal/,
    );
  });
});
