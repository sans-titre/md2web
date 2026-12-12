import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, describe, mock, test } from "node:test";
import { oneBuild } from "../../engine/lib/one-build.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { speak } from "../../engine/lib/refusal.js";
import { capture } from "./support.js";

const folders = [];
function site() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-one-build-"));
  folders.push(root);
  return sitePaths(root);
}
after(() => {
  for (const folder of folders) fs.rmSync(folder, { recursive: true, force: true });
});
afterEach(() => mock.restoreAll());

// Two builds typed at once, or one typed while a preview watches.
describe("one build of a site at a time", () => {
  test("a build alone starts at once, and names itself", () => {
    const paths = site();
    const seen = capture();
    oneBuild(paths);
    assert.deepEqual(seen.stderr(), []);
    assert.equal(fs.readFileSync(paths.BUILDING, "utf8"), String(process.pid));
  });

  test("a build while another runs says so, and starts when the other ends", async () => {
    const paths = site();
    const script = path.join(paths.ROOT, "build.js");
    fs.writeFileSync(script, 'console.log("up"); setTimeout(() => {}, 500);');
    const other = spawn(process.execPath, [script]);
    await new Promise((resolve) => other.stdout.once("data", resolve));
    fs.mkdirSync(paths.CACHE);
    fs.writeFileSync(paths.BUILDING, String(other.pid));

    speak("en");
    const seen = capture();
    oneBuild(paths);
    assert.deepEqual(seen.stderr(), [
      "  ⚠ Another build of this site is running; this one starts when it ends.",
    ]);
    assert.equal(fs.readFileSync(paths.BUILDING, "utf8"), String(process.pid));
  });

  test("a build that was killed stops no other", async () => {
    const paths = site();
    const gone = spawn(process.execPath, ["-e", ""]);
    await new Promise((resolve) => gone.once("close", resolve));
    fs.mkdirSync(paths.CACHE);
    fs.writeFileSync(paths.BUILDING, String(gone.pid));
    const seen = capture();
    oneBuild(paths);
    assert.deepEqual(seen.stderr(), []);
  });
});
