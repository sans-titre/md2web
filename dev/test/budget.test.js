import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { firstVisit } from "../../engine/lib/budget.js";

const sizes = { "/fonts/text.woff2": 200, "/medias/night-lines/a.avif": 300 };
const sizeOf = (url) => sizes[url];

describe("firstVisit", () => {
  test("a page weighs its HTML, its preloaded fonts and its images", () => {
    const html =
      '<link rel="preload" href="/fonts/text.woff2"><img src="/medias/night-lines/a.avif">';
    assert.equal(firstVisit(html, { htmlBytes: 1000, sizeOf }), 1500);
  });

  test("an image loaded lazily is not part of the first visit", () => {
    const html = '<img src="/medias/night-lines/a.avif" loading="lazy">';
    assert.equal(firstVisit(html, { htmlBytes: 1000, sizeOf }), 1000);
  });

  test("a file used twice counts once", () => {
    const html = '<img src="/medias/night-lines/a.avif"><img src="/medias/night-lines/a.avif">';
    assert.equal(firstVisit(html, { htmlBytes: 1000, sizeOf }), 1300);
  });

  test("an image from another site is not counted", () => {
    const html = '<img src="https://example.org/a.jpg"><img src="//example.org/b.jpg">';
    assert.equal(firstVisit(html, { htmlBytes: 1000, sizeOf }), 1000);
  });

  test("the requests the HTML does not name are added", () => {
    assert.equal(firstVisit("<p>x</p>", { htmlBytes: 1000, sizeOf, extra: [50] }), 1050);
  });
});
