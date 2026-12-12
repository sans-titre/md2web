import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { sitePaths } from "../../engine/lib/paths.js";
import { SUMMARY_MAX } from "../../engine/lib/pieces.js";
import { summarize } from "../../engine/lib/summary.js";

const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-summary-"));
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

let sites = 0;
// A built site: each page is { description, body, head }, by its file in public/.
/** @param {Record<string, { description: string, body: string, head?: string }>} pages */
function built(pages) {
  const root = path.join(work, `site-${sites++}`);
  for (const [file, { description, body, head = "" }] of Object.entries(pages)) {
    fs.mkdirSync(path.dirname(path.join(root, "public", file)), { recursive: true });
    fs.writeFileSync(
      path.join(root, "public", file),
      `<!DOCTYPE html><html><head><meta name="description" content="${description}">${head}</head><body><main>${body}</main></body></html>`,
    );
  }
  return root;
}
const summaryOf = (/** @type {string} */ root) =>
  fs.readFileSync(path.join(root, "summary.md"), "utf8");

describe("summary.md, from the built pages", () => {
  test("a page that opens on its own sentence: its line, its length, nothing to flag", () => {
    const root = built({
      "index.html": {
        description: "Linden makes furniture.",
        body: "<p>Linden makes furniture. By hand.</p>",
      },
    });
    const made = summarize(sitePaths(root));
    assert.deepEqual(made, { count: 1, flagged: 0, file: path.join(root, "summary.md") });
    const text = summaryOf(root);
    assert.match(text, /^# Page summaries\n/);
    assert.match(text, /\n\*\*1 pages, nothing to flag\.\*\*\n/);
    assert.match(text, /\n## `\/`\n\n> Linden makes furniture\.\n\n- 23 characters\n$/);
  });

  test("the pages by address, a nested page at its own", () => {
    const root = built({
      "services.html": { description: "Services.", body: "<p>Services.</p>" },
      "index.html": { description: "Home.", body: "<p>Home.</p>" },
      "work/shelf.html": { description: "A shelf.", body: "<p>A shelf.</p>" },
    });
    summarize(sitePaths(root));
    const headings = [...summaryOf(root).matchAll(/^## `(.*)`/gm)].map(([, url]) => url);
    assert.deepEqual(headings, ["/", "/services", "/work/shelf"]);
  });

  test("a sentence cut at the limit is flagged, in the heading and in a note", () => {
    const long = `${"word ".repeat(SUMMARY_MAX / 5 - 2)}end…`;
    const root = built({
      "index.html": { description: long, body: `<p>${long.slice(0, -1)} and on it goes.</p>` },
    });
    assert.equal(summarize(sitePaths(root)).flagged, 1);
    const text = summaryOf(root);
    assert.match(text, /\n## `\/` ⚠\n/);
    assert.match(
      text,
      new RegExp(`- ⚠ \\*\\*the opening sentence runs past ${SUMMARY_MAX} characters`),
    );
    assert.match(text, /\*\*1 pages, 1 to look at\.\*\*/);
  });

  test("a sentence cut short by an abbreviation is flagged, with what follows", () => {
    const root = built({
      "index.html": {
        description: "Chairs, tables, etc.",
        body: "<p>Chairs, tables, etc. and every kind of shelf.</p>",
      },
    });
    assert.equal(summarize(sitePaths(root)).flagged, 1);
    assert.match(
      summaryOf(root),
      /- ⚠ \*\*cut short at "etc\." — read as an ending, the sentence goes on: "and every kind of shelf\./,
    );
  });

  test("a description that is the site's, not the page's, is told, not flagged", () => {
    const root = built({
      "404.html": { description: "The workshop in Bristol.", body: "<p>Not found.</p>" },
    });
    assert.equal(summarize(sitePaths(root)).flagged, 0);
    assert.match(
      summaryOf(root),
      /- content\/site\.md's description \(this page has no body of its own\)/,
    );
  });

  test("a page kept from search says so; two with the same line are flagged", () => {
    const root = built({
      "a.html": { description: "Same.", body: "<p>Same. A.</p>" },
      "b.html": {
        description: "Same.",
        body: "<p>Same. B.</p>",
        head: '<meta name="robots" content="noindex">',
      },
    });
    assert.equal(summarize(sitePaths(root)).flagged, 2);
    const text = summaryOf(root);
    assert.match(text, /- ⚠ \*\*identical to 1 other page\(s\)\*\*/);
    assert.match(text, /- noindex — never a search result/);
  });

  test("what is inert is not the text, and an attribute is read as it was written", () => {
    const root = built({
      "index.html": {
        description: "Tom &amp; Ann say &quot;hi&quot;.",
        body: '<template><p>Not shown.</p></template><p>Tom &amp; Ann say "hi". More.</p>',
      },
    });
    assert.equal(summarize(sitePaths(root)).flagged, 0);
    assert.doesNotMatch(summaryOf(root), /content\/site\.md's description/);
  });

  test("a page with no main still has its line", () => {
    const root = built({ "index.html": { description: "Bare.", body: "" } });
    assert.equal(summarize(sitePaths(root)).count, 1);
    assert.match(summaryOf(root), /> Bare\./);
  });
});
