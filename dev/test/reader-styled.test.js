import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { classesIn } from "../../reader/index.js";

// A stylesheet → the class names its selectors name, once each, in the order
// they first appear.
/** @type {[string, string, string[]][]} */
const NAMED = [
  ["a class", ".right { float: right }", ["right"]],
  ["a class among others, in a list of selectors", "h1, .a, p.b { }", ["a", "b"]],
  ["a class deep in a selector", ".box > ul li + .hours::before { }", ["box", "hours"]],
  ["a class inside :not(), the selector speaks of it", "a:not(.hours) { }", ["hours"]],
  ["a class in a media query's rule", "@media (min-width: 40em) { .wide { } }", ["wide"]],
  ["a class twice is named once", ".a { } .b { } .a:hover { }", ["a", "b"]],
  [
    "a name is a whole word",
    ".hours-note, .hours_x, .hoursé { }",
    ["hours-note", "hours_x", "hoursé"],
  ],
  ["an accented name", ".été { }", ["été"]],
  ["a rule inside a rule, as CSS nests them", ".a { color: red; &.b { } .c { } }", ["a", "b", "c"]],
  ["an escaped character is its character", String.raw`.md\:wide { }`, ["md:wide"]],
  ["an escaped dot as part of the name", String.raw`.a\.b { }`, ["a.b"]],
];

/** @type {[string, string][]} */
const NOT_NAMED = [
  ["a comment", "/* .old { } */ p { }"],
  ["a string", 'p::before { content: ".hours { }"; }'],
  ["a number, a keyframe's percentage", "@keyframes k { 12.5% { opacity: 0 } }"],
  ["a decimal in a declaration", "p { margin: .5em 1.5em; }"],
  ["an attribute selector's value", 'a[href=".hours"], a[class~=hours] { }'],
  ["an at-rule's own words", "@media (min-width: 40.5em) { } @page :first { } @import url(a.css);"],
  ["an element's name", "table, sup, h4 { }"],
  ["an id", "#hours { }"],
  ["the text after the last rule, which opens none", "p { } .tail"],
];

describe("classesIn", () => {
  for (const [name, css, expected] of NAMED) {
    test(`it names ${name}`, () => {
      assert.deepEqual(classesIn(css), expected);
    });
  }

  for (const [name, css] of NOT_NAMED) {
    test(`it takes ${name} for no class`, () => {
      assert.deepEqual(classesIn(css), []);
    });
  }

  test("a comment or a string is blanked whatever it holds, the rules after it are read", () => {
    assert.deepEqual(classesIn('p::before { content: "/*"; } .after { } /* ." */ .last { }'), [
      "after",
      "last",
    ]);
  });

  test("a stylesheet with no class, or none at all, names none", () => {
    assert.deepEqual(classesIn("body { margin: 0 }"), []);
    assert.deepEqual(classesIn(""), []);
  });
});
