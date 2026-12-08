import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { commands, listed, look, run } from "../../engine/lib/lftp.js";

describe("commands", () => {
  const nothing = { folders: [], add: [], replace: [], remove: [], emptied: [] };

  const manifests = { before: "/tmp/send/before.json", after: "/tmp/send/after.json" };

  test("a plan in lftp's words, between the manifest of a send that runs and the one it ends on", () => {
    const steps = {
      folders: ["en"],
      add: ["fonts/text.0a1b.woff2", "en/about.html"],
      replace: ["en.html", ".htaccess"],
      remove: ["old-folder/old-file.txt"],
      emptied: ["old-folder"],
    };
    assert.deepEqual(commands(steps, "/site/public", manifests), [
      'put "/tmp/send/before.json" -o .ht-site-manifest.json',
      'mkdir -f "en"',
      'put "/site/public/fonts/text.0a1b.woff2" -o "fonts/text.0a1b.woff2"',
      'put "/site/public/en/about.html" -o "en/about.html"',
      'put "/site/public/en.html" -o "en.html"',
      'put "/site/public/.htaccess" -o ".htaccess"',
      'rm -f "old-folder/old-file.txt"',
      'rmdir -f "old-folder"',
      'put "/tmp/send/after.json" -o .ht-site-manifest.json',
    ]);
  });

  /** @type {[name: string, file: string, word: string][]} */
  const NAMES = [
    ["a space", "old folder/a b.txt", '"old folder/a b.txt"'],
    ["a quote", 'the "old" page.html', '"the \\"old\\" page.html"'],
    ["a backslash", "back\\slash.txt", '"back\\\\slash.txt"'],
  ];

  for (const [name, file, word] of NAMES) {
    test(`a name with ${name} stays one word`, () => {
      const [, remove] = commands({ ...nothing, remove: [file] }, "/site/public", manifests);
      assert.equal(remove, `rm -f ${word}`);
    });
  }
});

describe("the sessions", () => {
  const host = {
    url: "ftp://localhost:2121",
    user: "deploy",
    password: "deploy",
    target: "/",
    verifyCertificate: false,
  };
  const last = (script) => script.trimEnd().split("\n").at(-1);

  test("the first fetches the manifest, and lists the folder only when there is none", () => {
    assert.equal(
      last(look(host, "/tmp/send")),
      'get .ht-site-manifest.json -o "/tmp/send/remote.json" || find . > "/tmp/send/listing.txt"',
    );
  });

  test("or lists the folder alone, when the manifest there cannot be read", () => {
    assert.equal(last(look(host, "/tmp/send", { list: true })), 'find . > "/tmp/send/listing.txt"');
  });

  test("the second stops at the first failure, before any of its commands", () => {
    const lines = run(host, ['rm -f "a"']).split("\n");
    assert.equal(lines.indexOf("set cmd:fail-exit true") < lines.indexOf('rm -f "a"'), true);
  });

  test("both enter the folder first, and say when they cannot", () => {
    for (const script of [look(host, "/tmp/send"), run(host, [])])
      assert.equal(script.includes('cd "/" || exit 3'), true);
  });
});

describe("listed", () => {
  test("what find printed: the files, without the folders, named as the host names them", () => {
    const text = "./\n./de/\n./de/404.html\n./en.html\n./.htaccess\n";
    assert.deepEqual(listed(text), ["de/404.html", "en.html", ".htaccess"]);
  });
});
