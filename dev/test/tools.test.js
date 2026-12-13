import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, describe, mock, test } from "node:test";
import { sitePaths } from "../../engine/lib/paths.js";
import { speak } from "../../engine/lib/refusal.js";
import { tellAs } from "../../engine/lib/tell.js";
import { check, missing, needs } from "../../engine/lib/tools.js";
import { actionSite, capture, removeFolders } from "./support.js";

// A folder to stand for PATH: each tool is an executable file in it, or not
// there. One folder per test, so that a test names what its machine has.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-tools-"));
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
  removeFolders();
});

let machines = 0;
/** @param {string[]} tools */
function machineWith(tools) {
  const folder = path.join(work, `machine-${machines++}`);
  fs.mkdirSync(folder);
  for (const tool of tools)
    fs.writeFileSync(path.join(folder, tool), "#!/bin/sh\n", { mode: 0o755 });
  return folder;
}

const IMAGES = ["vips", "vipsheader", "vipsthumbnail", "avifenc", "curl"];
const NODE = "22.4.1";

describe("what each command needs", () => {
  /** @type {[command: string, tools: string[]][]} */
  const CASES = [
    ["build", IMAGES],
    ["check", ["vnu", "java"]],
    ["preview", IMAGES],
    ["rehearse", [...IMAGES, "lftp"]],
    ["send", [...IMAGES, "lftp"]],
    ["copy", ["bsdtar"]],
    ["restore", ["bsdtar"]],
    ["font add", []],
    ["stop", []],
    ["status", []],
  ];
  for (const [command, tools] of CASES) {
    test(`${command}: ${tools.join(", ") || "nothing"}`, () => {
      assert.deepEqual(needs(command), tools);
    });
  }

  test("a new site needs git in md2web's checkout, nothing once installed", () => {
    assert.deepEqual(needs("new", { checkout: true }), ["git"]);
    assert.deepEqual(needs("new", { checkout: false }), []);
    // Tested in the checkout: the machine says so by default.
    assert.deepEqual(needs("new"), ["git"]);
  });

  test("a send over sftp needs ssh and sshpass too, a rehearsal and an ftp send do not", () => {
    assert.deepEqual(needs("send", { address: "sftp://ftp.example.org" }).slice(-4), [
      "ssh",
      "ssh-keygen",
      "ssh-keyscan",
      "sshpass",
    ]);
    assert.deepEqual(needs("send", { address: "ftps://ftp.example.org" }), needs("send"));
    assert.deepEqual(needs("rehearse", { address: "ftp://localhost:2121" }), needs("rehearse"));
  });

  test("a preview never needs them, whatever address is in the environment", () => {
    assert.deepEqual(needs("preview", { address: "sftp://ftp.example.org" }), IMAGES);
  });
});

describe("what a machine lacks", () => {
  test("nothing, when every tool is on PATH and Node is recent enough", () => {
    const where = machineWith([...IMAGES, "lftp", "bsdtar", "git", "vnu", "java"]);
    for (const command of [
      "new",
      "build",
      "check",
      "preview",
      "rehearse",
      "send",
      "copy",
      "restore",
      "stop",
      "status",
    ])
      assert.deepEqual(missing(command, { where, node: NODE }), [], command);
  });

  test("the tools that are not there, in the order they are needed", () => {
    const where = machineWith(["vips", "curl", "lftp"]);
    assert.deepEqual(missing("rehearse", { where, node: NODE }), [
      "vipsheader",
      "vipsthumbnail",
      "avifenc",
    ]);
  });

  test("a send over sftp lacks ssh and sshpass when the machine has only lftp", () => {
    const where = machineWith([...IMAGES, "lftp"]);
    assert.deepEqual(missing("send", { where, node: NODE, address: "sftp://ftp.example.org" }), [
      "ssh",
      "ssh-keygen",
      "ssh-keyscan",
      "sshpass",
    ]);
    assert.deepEqual(missing("send", { where, node: NODE, address: "ftp://ftp.example.org" }), []);
  });

  test("a command is not stopped by a tool another one needs", () => {
    assert.deepEqual(missing("copy", { where: machineWith(["bsdtar"]), node: NODE }), []);
  });

  test("git alone makes a new site, vnu and java check it, neither builds it", () => {
    assert.deepEqual(missing("new", { where: machineWith(["git"]), node: NODE }), []);
    assert.deepEqual(missing("check", { where: machineWith(["vnu", "java"]), node: NODE }), []);
    assert.deepEqual(
      missing("build", { where: machineWith(["git", "vnu", "java"]), node: NODE }),
      IMAGES,
    );
    assert.deepEqual(missing("new", { where: machineWith(["vnu", "java"]), node: NODE }), ["git"]);
    assert.deepEqual(missing("check", { where: machineWith(["git"]), node: NODE }), [
      "vnu",
      "java",
    ]);
  });

  test("installed, a new site is made on a machine with no git; the package's vnu without Java is told", () => {
    const where = machineWith(["vnu"]);
    assert.deepEqual(missing("new", { where, node: NODE, checkout: false }), []);
    assert.deepEqual(missing("new", { where, node: NODE, checkout: true }), ["git"]);
    assert.deepEqual(missing("check", { where, node: NODE, checkout: false }), ["java"]);
  });

  test("a file that is not executable, or a folder, is not a tool", () => {
    const where = machineWith(["curl"]);
    fs.writeFileSync(path.join(where, "bsdtar"), "", { mode: 0o644 });
    assert.deepEqual(missing("copy", { where, node: NODE }), ["bsdtar"]);
    fs.rmSync(path.join(where, "bsdtar"));
    fs.mkdirSync(path.join(where, "bsdtar"));
    assert.deepEqual(missing("copy", { where, node: NODE }), ["bsdtar"]);
  });

  test("every folder of PATH is looked in, an empty entry or one that is not there is skipped", () => {
    const first = machineWith(["bsdtar"]);
    const second = machineWith(["vips"]);
    const where = ["", path.join(work, "no-such-folder"), first, second].join(path.delimiter);
    assert.deepEqual(missing("copy", { where, node: NODE }), []);
    assert.deepEqual(missing("preview", { where, node: NODE }).slice(0, 1), ["vipsheader"]);
  });

  test("an empty PATH lacks everything the command names", () => {
    assert.deepEqual(missing("preview", { where: "", node: NODE }), IMAGES);
  });

  test("Node older than 22 is told with the tools, after them", () => {
    const where = machineWith(["avifenc", "curl", "vips", "vipsheader"]);
    assert.deepEqual(missing("preview", { where, node: "20.11.0" }), ["vipsthumbnail", "node 22+"]);
    assert.deepEqual(missing("preview", { where, node: "22.0.0" }), ["vipsthumbnail"]);
  });

  test("a command that needs nothing is not stopped by an empty machine", () => {
    for (const command of ["stop", "status"])
      assert.deepEqual(missing(command, { where: "", node: "18.0.0" }), [], command);
  });

  test("PATH is the machine's by default", () => {
    const was = process.env.PATH;
    process.env.PATH = machineWith(["bsdtar"]);
    try {
      assert.deepEqual(missing("copy"), []);
      assert.deepEqual(missing("restore"), []);
    } finally {
      process.env.PATH = was;
    }
  });
});

describe("check", () => {
  const was = process.env.PATH;
  afterEach(() => {
    process.env.PATH = was;
    mock.restoreAll();
    tellAs({ json: false });
    speak("en");
  });

  // What the command says, as data, with the machine as it has been given.
  /** @param {string} command @param {string[]} tools @param {{ paths?: import("../../engine/lib/paths.js").SitePaths }} [options] */
  function checking(command, tools, { paths = actionSite().paths } = {}) {
    process.env.PATH = machineWith(tools);
    tellAs({ json: true });
    const seen = capture();
    const ready = check(command, { paths, address: undefined });
    return { ready, said: seen.json().map(({ id, values }) => ({ id, values })) };
  }

  test("a machine that has what the command needs: it can run, and nothing is said", () => {
    assert.deepEqual(checking("build", IMAGES), { ready: true, said: [] });
  });

  test("a command that reads a site, typed where there is none, is told so before the tools are asked", () => {
    const folder = path.join(work, "no-site");
    fs.mkdirSync(folder);
    const { ready, said } = checking("build", [], { paths: sitePaths(folder) });
    assert.equal(ready, false);
    assert.deepEqual(said, [{ id: "not-a-site", values: { folder } }]);
  });

  test("a tool missing stops the command, one line naming the tools in the order they are needed", () => {
    const { ready, said } = checking("build", ["vips", "curl"]);
    assert.equal(ready, false);
    assert.deepEqual(said, [
      { id: "tools-missing", values: { tools: "vipsheader, vipsthumbnail, avifenc" } },
    ]);
  });

  test("said in the site's first language", () => {
    const site = actionSite({ languages: { fr: "fr_FR" } });
    process.env.PATH = machineWith([]);
    const seen = capture();
    assert.equal(check("check", { paths: site.paths, address: undefined }), false);
    assert.match(seen.stderr()[0], /^Rien n'a été fait/);
  });

  test("the commands that read no site.json are not stopped by its absence", () => {
    const folder = path.join(work, "no-site");
    for (const command of ["stop", "status", "check", "new"]) {
      const { said } = checking(command, ["vnu", "java", "git"], { paths: sitePaths(folder) });
      assert.deepEqual(said, [], command);
    }
  });
});
