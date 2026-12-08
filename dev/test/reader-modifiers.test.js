import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { modifiers, modifierWords, speak, VALUE_SHAPES } from "../../reader/index.js";
import { refuses } from "./refuses.js";

speak("en");

const declaration = {
  layouts: { image: { kind: "layout" }, wide: { kind: "layout" }, full: { kind: "layout" } },
  modifiers: {
    wide: { on: ["image"], layout: true },
    full: { on: ["image"], layout: true },
    invert: { on: ["image", "strip"], layout: false },
    ratio: { on: ["image", "video"], value: "ratio", layout: false },
    padding: { on: ["image"], value: "percent", layout: false },
  },
};
const here = { file: "notes/a.md", at: "![a](a.jpg)" };

describe("VALUE_SHAPES", () => {
  test("a ratio is read from {4:5} and handed to the CSS as 4 / 5", () => {
    const match = "4:5".match(VALUE_SHAPES.ratio.pattern);
    assert.equal(VALUE_SHAPES.ratio.css(match), "4 / 5");
    assert.equal("0:5".match(VALUE_SHAPES.ratio.pattern), null);
    assert.equal("4:5:6".match(VALUE_SHAPES.ratio.pattern), null);
  });

  test("a percentage is read from {8%} and {2.5%}", () => {
    assert.equal(VALUE_SHAPES.percent.css("8%".match(VALUE_SHAPES.percent.pattern)), "8%");
    assert.equal(VALUE_SHAPES.percent.css("2.5%".match(VALUE_SHAPES.percent.pattern)), "2.5%");
    assert.equal("8".match(VALUE_SHAPES.percent.pattern), null);
  });
});

describe("modifierWords", () => {
  test("each word is a modifier of the object, by its name or by its value's shape", () => {
    assert.deepEqual(modifierWords("invert 4:5, wide", declaration, "image"), [
      { word: "invert", name: "invert", kind: "class" },
      { word: "4:5", name: "ratio", kind: "value", css: "4 / 5" },
      { word: "wide", name: "wide", kind: "layout" },
    ]);
  });

  test("a word the object does not take has no name", () => {
    assert.deepEqual(modifierWords("wide 8%", declaration, "video"), [
      { word: "wide", name: null, kind: null, css: null },
      { word: "8%", name: null, kind: null, css: null },
    ]);
  });

  test("no words, no modifiers", () => {
    assert.deepEqual(modifierWords(undefined, declaration, "image"), []);
    assert.deepEqual(modifierWords("", declaration, "image"), []);
  });
});

describe("modifiers", () => {
  test("a class, a value's class and its --name, a layout", () => {
    assert.deepEqual(modifiers("invert 4:5 8% wide", declaration, here, "image"), {
      layout: "wide",
      classes: ["invert", "ratio", "padding"],
      style: "--ratio: 4 / 5; --padding: 8%",
    });
  });

  test("with no word: no class, no style, no layout", () => {
    assert.deepEqual(modifiers(undefined, declaration, here, "image"), {
      layout: undefined,
      classes: [],
      style: null,
    });
  });

  test("two layouts for one image are refused, naming both", () => {
    refuses(() => modifiers("wide full", declaration, here, "image"), {
      message: /^notes\/a\.md: \{wide\} and \{full\} are two layouts for one image/,
    });
  });

  test("a word the object does not take is refused, listing those it takes", () => {
    refuses(() => modifiers("wdie", declaration, here, "image"), {
      message:
        /^notes\/a\.md: the image option \{wdie\} does not exist in this theme\. Possible: \{wide\}, \{full\}, \{invert\}, \{4:5\}, \{8%\}\./,
    });
    refuses(() => modifiers("8%", declaration, here, "video"), {
      message: /Possible: \{4:5\}\./,
    });
  });

  test("an object that takes none says so", () => {
    refuses(() => modifiers("invert", declaration, here, "carousel"), { message: /Possible: —\./ });
  });

  test("the engine names the refusal for a word it does not take, and may take fewer words", () => {
    const withoutLayouts = {
      ...declaration,
      modifiers: Object.fromEntries(
        Object.entries(declaration.modifiers).filter(([, m]) => !m.layout),
      ),
    };
    refuses(() => modifiers("wide", withoutLayouts, here, "image", "image-modifier"), {
      message: /Possible: \{invert\}, \{4:5\}, \{8%\}\./,
    });
    refuses(() => modifiers("wide", declaration, here, "strip", "fence-modifier"), {
      message: /does not exist for this block/,
    });
  });
});
