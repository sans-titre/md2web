import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { checkLinks } from "../../engine/lib/links.js";
import { refuses } from "./support.js";

let output;
beforeEach(() => {
  output = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-links-"));
});
afterEach(() => fs.rmSync(output, { recursive: true, force: true }));

// A built site: path under public/ → content.
function build(files) {
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(output, file)), { recursive: true });
    fs.writeFileSync(path.join(output, file), content);
  }
}

const pages = new Set(["/", "/projects", "/projects/night-lines"]);

describe("checkLinks", () => {
  test("a link to a page of the site is alive, and counted", () => {
    build({
      "index.html":
        '<a href="/projects">Projects</a><a href="/projects/night-lines">Night Lines</a>',
    });
    assert.equal(checkLinks(output, pages), 2);
  });

  test("a link to a draft, left out of a send, is told as such, with its file", () => {
    build({ "index.html": '<a href="/projects/next">Next</a>' });
    const drafts = [{ file: "content/projects/_next.md", address: "/projects/next" }];
    refuses(() => checkLinks(output, pages, drafts), {
      message: /\/projects\/next \(content\/projects\/_next\.md\)/,
    });
  });

  test("a link to a page that does not exist is dead", () => {
    build({ "index.html": '<a href="/works">Works</a>' });
    refuses(() => checkLinks(output, pages));
  });

  test("a link to the .html file is dead: pages answer without an extension", () => {
    build({ "index.html": '<a href="/projects.html">Projects</a>' });
    refuses(() => checkLinks(output, pages));
  });

  test("a link to a page file with its extension is dead, though the file is there", () => {
    build({ "index.html": '<a href="/projects.html">Projects</a>', "projects.html": "<p>x</p>" });
    refuses(() => checkLinks(output, pages));
  });

  test("a link to a compressed copy is dead, though the file is there", () => {
    build({ "index.html": '<a href="/index.html.br">x</a>', "index.html.br": "x" });
    refuses(() => checkLinks(output, pages));
  });

  test("a link to an asset of the site is alive", () => {
    build({
      "index.html": '<img src="/medias/night-lines/a.avif">',
      "medias/night-lines/a.avif": "x",
    });
    assert.equal(checkLinks(output, pages), 1);
  });

  test("a link to another site is not checked", () => {
    build({
      "index.html": '<a href="https://example.org/nowhere">x</a><img src="//example.org/a.jpg">',
    });
    assert.equal(checkLinks(output, pages), 0);
  });

  test("an #anchor must be an id of the page it leads to", () => {
    build({
      "index.html": '<a href="/projects#detail">Detail</a>',
      "projects.html": '<h2 id="detail">Detail</h2>',
    });
    assert.equal(checkLinks(output, pages), 1);
    build({ "projects.html": '<h2 id="other">Detail</h2>' });
    refuses(() => checkLinks(output, pages));
  });

  test("the files of a srcset are checked", () => {
    build({
      "index.html": '<img srcset="/medias/a-800.avif 800w, /medias/a-1600.avif 1600w">',
      "medias/a-800.avif": "x",
    });
    refuses(() => checkLinks(output, pages));
  });

  test("every dead link is listed at once", () => {
    build({ "index.html": '<a href="/one">1</a><a href="/two">2</a>' });
    refuses(() => checkLinks(output, pages), {
      message: /:\n {2}\/index → \/one\n {2}\/index → \/two$/,
    });
  });
});
