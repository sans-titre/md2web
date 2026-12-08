import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { engineId } from "../../engine/lib/version.js";

// A folder to stand for PATH, with a `git` of the script given, or none. The
// engine's id is asked of git as `git rev-parse --short HEAD:engine`, from the
// folder: the fake git answers only to that, and says where it was run.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-version-"));
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

let machines = 0;
/** @param {string | undefined} git the script of a git, none when undefined */
function machineWith(git) {
  const folder = path.join(work, `machine-${machines++}`);
  fs.mkdirSync(folder);
  if (git !== undefined) fs.writeFileSync(path.join(folder, "git"), git, { mode: 0o755 });
  return { PATH: folder };
}

const GIT_THAT_KNOWS_THE_ENGINE =
  '#!/bin/sh\n[ "$*" = "rev-parse --short HEAD:engine" ] && echo abc1234 || exit 128\n';

// No package file: where a package would write it, nothing.
const NONE = path.join(work, "no-package-version");

describe("which engine this is", () => {
  test("the short hash of the engine's tree, as git says it", () => {
    assert.equal(engineId(work, machineWith(GIT_THAT_KNOWS_THE_ENGINE), NONE), "abc1234");
  });

  test("git is run from the folder given", () => {
    // Builtins only: the PATH of this machine holds nothing but the git.
    const where = `#!/bin/sh\necho "\${PWD##*/}"\n`;
    const own = path.join(work, "bead");
    fs.mkdirSync(own);
    assert.equal(engineId(own, machineWith(where), NONE), "bead");
  });

  /** @type {[name: string, git: string | undefined][]} */
  const FALLBACKS = [
    ["no git on the machine", undefined],
    ["a folder that is not a repository, or holds no engine", "#!/bin/sh\nexit 128\n"],
    ["a git that says nothing", "#!/bin/sh\nexit 0\n"],
    ["a git that says something else than a hash", "#!/bin/sh\necho 'warning: not a hash'\n"],
  ];
  for (const [name, git] of FALLBACKS) {
    test(`${name}: development`, () => {
      assert.equal(engineId(work, machineWith(git), NONE), "development");
    });
  }
});

describe("the package's version", () => {
  /** @param {string} text */
  function packageFile(text) {
    const file = path.join(work, `package-version-${machines++}`);
    fs.writeFileSync(file, text);
    return file;
  }

  test("what the package wrote, read first: git is not asked", () => {
    const file = packageFile("0.0.0+12.gabc1234\n");
    assert.equal(engineId(work, machineWith(GIT_THAT_KNOWS_THE_ENGINE), file), "0.0.0+12.gabc1234");
  });

  test("an empty file says nothing: git is asked, then development", () => {
    const file = packageFile("\n");
    assert.equal(engineId(work, machineWith(GIT_THAT_KNOWS_THE_ENGINE), file), "abc1234");
    assert.equal(engineId(work, machineWith(undefined), file), "development");
  });
});
