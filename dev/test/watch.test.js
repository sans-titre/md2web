import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { watch } from "../../engine/lib/watch.js";

// watch.js watches a site's folder: one of its own per test.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-watch-"));
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

let sites = 0;
function site() {
  const root = path.join(work, `site-${sites++}`);
  fs.mkdirSync(path.join(root, "content", "projects"), { recursive: true });
  fs.mkdirSync(path.join(root, "theme"));
  fs.writeFileSync(path.join(root, "site.json"), "{}");
  return root;
}

const QUIET = 50;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// What watch() tells while `saves` runs, then once the folder is quiet.
/** @param {(root: string) => unknown} saves @param {{ busy?: number }} [options] */
async function told(saves, { busy = 0 } = {}) {
  const root = site();
  /** @type {string[][]} */
  const calls = [];
  const stop = watch(
    root,
    ["content", "theme", "site.json"],
    async (files) => {
      calls.push(files);
      await pause(busy);
    },
    { quiet: QUIET },
  );
  try {
    await pause(QUIET);
    await saves(root);
    await pause(busy + QUIET * 6);
    return calls;
  } finally {
    stop();
  }
}

describe("watch", () => {
  test("a save is told once, naming the file as the site's folder does", async () => {
    const calls = await told((root) => {
      fs.writeFileSync(path.join(root, "content", "projects", "night-lines.md"), "a");
      fs.writeFileSync(path.join(root, "content", "projects", "night-lines.md"), "ab");
    });
    assert.deepEqual(calls, [["content/projects/night-lines.md"]]);
  });

  test("a file at the top of the site is watched, even saved by a rename", async () => {
    const calls = await told((root) => {
      fs.writeFileSync(path.join(root, "site.json.new"), "{ }");
      fs.renameSync(path.join(root, "site.json.new"), path.join(root, "site.json"));
    });
    assert.deepEqual(calls, [["site.json"]]);
  });

  test("an editor's files beside the one it edits are no save", async () => {
    const calls = await told((root) => {
      fs.writeFileSync(path.join(root, "theme", ".style.css.swp"), "vim");
      fs.writeFileSync(path.join(root, "theme", "style.css~"), "emacs");
    });
    assert.deepEqual(calls, []);
  });

  test("what is not watched is no save: public/, built by the preview", async () => {
    const calls = await told((root) => {
      fs.mkdirSync(path.join(root, "public"));
      fs.writeFileSync(path.join(root, "public", "en.html"), "<p>");
    });
    assert.deepEqual(calls, []);
  });

  test("a save made while the site is built again is told after, once", async () => {
    const calls = await told(
      async (root) => {
        fs.writeFileSync(path.join(root, "theme", "style.css"), "a");
        await pause(QUIET * 3);
        fs.writeFileSync(path.join(root, "content", "about.md"), "b");
        fs.writeFileSync(path.join(root, "theme", "style.css"), "c");
      },
      { busy: QUIET * 4 },
    );
    assert.deepEqual(calls, [["theme/style.css"], ["content/about.md", "theme/style.css"]]);
  });
});
