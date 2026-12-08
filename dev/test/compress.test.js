import assert from "node:assert/strict";
import { describe, test } from "node:test";
import zlib from "node:zlib";
import { brotli } from "../../engine/lib/compress.js";

describe("brotli", () => {
  const page = Buffer.from("<p>Studio Quattro, à Zurich.</p>\n".repeat(50));

  test("a page gives back the same bytes once decompressed", () => {
    assert.deepEqual(zlib.brotliDecompressSync(brotli(page)), page);
  });

  test("a page weighs less compressed", () => {
    assert.equal(brotli(page).length < page.length, true);
  });

  test("a preview's is fast, and gives back the same bytes", () => {
    assert.deepEqual(zlib.brotliDecompressSync(brotli(page, { best: false })), page);
  });
});
