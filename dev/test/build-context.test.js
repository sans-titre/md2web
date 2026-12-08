import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createBuildContext } from "../../engine/lib/build-context.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { refuses } from "./support.js";

const layouts = {
  image: { kind: "layout", template: "<img>" },
  wide: { kind: "layout", template: "<img>" },
};
const make = (changes = {}) =>
  createBuildContext({
    paths: sitePaths("/site"),
    imageWidths: [800, 1600],
    layouts,
    ...changes,
  });

describe("createBuildContext", () => {
  test("it holds the site's paths, the widths and the theme, and gathers nothing yet", () => {
    const modifiers = { invert: { on: ["image"], layout: false } };
    const build = make({ modifiers });
    assert.equal(build.paths.ROOT, "/site");
    assert.deepEqual(build.widths, [800, 1600]);
    assert.equal(build.theme.modifiers, modifiers);
    assert.equal(build.theme.layouts, layouts);
    assert.equal(build.imageUrls.size, 0);
    assert.deepEqual(build.missingAlts, []);
  });

  test("the theme is declared to the reader with the words its CSS names beside its bricks", () => {
    const modifiers = { wide: { on: ["image"], layout: true } };
    const { declaration } = make({ modifiers, words: ["hours", "right"] }).theme;
    assert.deepEqual(declaration.layouts.hours, { kind: "box" });
    assert.deepEqual(declaration.modifiers.right, { on: ["image"], layout: false });
    assert.equal(declaration.layouts.wide, layouts.wide);
    assert.equal(declaration.modifiers.wide, modifiers.wide);
  });

  test("a theme's CSS that names no word declares its bricks alone", () => {
    const { declaration } = make().theme;
    assert.deepEqual(declaration, { layouts, modifiers: {} });
  });

  test("two builds gather apart", () => {
    const one = make();
    one.missingAlts.push({ file: "home", at: "a.jpg", block: "en", src: "a.jpg" });
    assert.deepEqual(make().missingAlts, []);
  });

  test("a ladder lists widths in pixels, smallest first", () => {
    for (const imageWidths of [[], [800, 400], [800, 800], [0], [1.5], "800", undefined])
      refuses(() => make({ imageWidths }), {});
  });
});
