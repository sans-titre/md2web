import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, mock, test } from "node:test";
import { sitePaths } from "../../engine/lib/paths.js";
import { verify } from "../../engine/lib/verify.js";
import { refuses } from "./support.js";

// verify.js reads public/ from the site's folder: one of its own.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-verify-"));

const paths = sitePaths(work);

before(() => {
  mock.method(console, "log", () => {});
  fs.mkdirSync(path.join(work, "public"));
  fs.writeFileSync(path.join(work, "public", "index.html"), '<a href="/about">About</a>');
});
after(() => {
  mock.restoreAll();
  fs.rmSync(work, { recursive: true, force: true });
});

const accounts = (changes = {}) => ({
  emittedUrls: new Set(["/", "/about"]),
  overLimit: [],
  compressed: { files: 1, raw: 2048, br: 512 },
  ...changes,
});

describe("verify", () => {
  test("a site with no page over the limit and no dead link passes", () => {
    assert.doesNotThrow(() => verify(accounts(), 512 * 1024, paths));
  });

  test("a second main title the text wrote is the client's, told at its line", () => {
    fs.mkdirSync(path.join(work, "content"), { recursive: true });
    fs.writeFileSync(path.join(work, "content", "about.md"), "---\ntitle: About\n---\n\n# Us\n");
    const titles = [{ url: "/about", titles: 2, file: "content/about.md", heading: "# Us" }];
    refuses(() => verify(accounts({ titles }), null, paths), { message: /content\/about\.md/ });
  });

  test("a second main title with none in the text is the theme's", () => {
    const titles = [{ url: "/about", titles: 2, file: "content/about.md" }];
    assert.throws(
      () => verify(accounts({ titles }), null, paths),
      /theme\/bricks\/: \/about has 2 <h1>/,
    );
  });

  test("a page over the limit fails, every one listed", () => {
    const overLimit = [
      { page: "/about", weight: 600 },
      { page: "/projects", weight: 700 },
    ];
    refuses(() => verify(accounts({ overLimit }), 512 * 1024, paths), {
      message: /512 KB[\s\S]*:\n {2}\/about: 600 KB\n {2}\/projects: 700 KB$/,
    });
  });

  test("with no limit, no page is weighed", () => {
    assert.doesNotThrow(() => verify(accounts({ overLimit: ["/about"] }), null, paths));
  });

  test("a dead internal link fails", () => {
    refuses(() => verify(accounts({ emittedUrls: new Set(["/"]) }), null, paths));
  });
});
