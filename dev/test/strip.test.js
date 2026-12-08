import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { stripCss, stripHtml, stripJs } from "../../engine/lib/strip.js";

describe("stripHtml", () => {
  test("a comment goes, and its line with it", () => {
    assert.equal(
      stripHtml("<!-- the footer -->\n<footer>Studio Quattro</footer>"),
      "<footer>Studio Quattro</footer>\n",
    );
  });

  test("known flaw: the space before a comment stays, a trailing space", () => {
    assert.equal(
      stripHtml("<p>Studio Quattro</p> <!-- footer -->\n<p>Zurich</p>"),
      "<p>Studio Quattro</p> \n<p>Zurich</p>\n",
    );
  });

  test("blank lines left behind are folded", () => {
    assert.equal(stripHtml("<p>a</p>\n\n\n\n<p>b</p>"), "<p>a</p>\n\n<p>b</p>\n");
  });
});

describe("stripCss", () => {
  test("a comment goes", () => {
    assert.equal(stripCss("/* header */\na { color: red; }"), "a { color: red; }\n");
  });
});

describe("stripJs", () => {
  test("a comment line goes, block or //", () => {
    assert.equal(stripJs("// open the menu\n/* then */\nopen();"), "open();\n");
  });

  test("a // inside a string stays", () => {
    assert.equal(
      stripJs('const home = "https://example.org";'),
      'const home = "https://example.org";\n',
    );
  });
});
