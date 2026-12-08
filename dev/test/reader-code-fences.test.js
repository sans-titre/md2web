import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { codeLines, outsideCode } from "../../reader/code-fences.js";

const inside = (text) => [...codeLines(text.split("\n"))];

describe("codeLines", () => {
  test("a fence of backticks or tildes holds its lines, its fences included", () => {
    assert.deepEqual(inside("a\n```\n+++ de\n```\nb"), [1, 2, 3]);
    assert.deepEqual(inside("~~~\n::: strip\n~~~"), [0, 1, 2]);
  });

  test("it closes only on the same character, at least as long", () => {
    assert.deepEqual(inside("````\n```\n~~~~\n````\nb"), [0, 1, 2, 3]);
  });

  test("an info string opens it, and a closing fence has none", () => {
    assert.deepEqual(inside("```md\n+++ de\n``` x\n```\nb"), [0, 1, 2, 3]);
  });

  test("a block never closed runs to the end", () => {
    assert.deepEqual(inside("a\n```\nb\nc"), [1, 2, 3]);
  });

  test("three backticks inside a sentence, or four spaces in, are no fence", () => {
    assert.deepEqual(inside("a ``` b\n    ```\nc"), []);
  });
});

describe("outsideCode", () => {
  test("the function sees the text outside the code, the code is kept as it is", () => {
    const text = "::: a\n```\n::: b\n```\n::: c";
    assert.equal(
      outsideCode(text, (run) => run.replaceAll(":::", "—")),
      "— a\n```\n::: b\n```\n— c",
    );
  });
});
