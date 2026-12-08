import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, mock, test } from "node:test";
import { copy, restore } from "../../engine/lib/copy.js";
import { sitePaths } from "../../engine/lib/paths.js";

// copy.js reads the content of the site's folder: a site of its own,
// and a folder of its own for the copies.
const site = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-copy-site-"));
const copies = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-copy-to-"));

const paths = sitePaths(site);

const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(site, file)), { recursive: true });
  fs.writeFileSync(path.join(site, file), text);
};
// Every file under a folder, as a sorted list of paths.
const filesOf = (folder) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((f) => fs.statSync(path.join(folder, f)).isFile())
    .sort();
const zips = () =>
  fs
    .readdirSync(copies)
    .filter((f) => f.endsWith(".zip"))
    .sort();
const listing = (zip) =>
  execFileSync("bsdtar", ["-tf", path.join(copies, zip)], {
    encoding: "utf8",
    env: { ...process.env, LC_ALL: "C.UTF-8" },
  })
    .split("\n")
    .filter((n) => n && !n.endsWith("/"))
    .sort();

const SITE_TEXT = "---\ntitle: Studio Été\ntitle_en: Summer Studio\n---\n";

beforeEach(() => {
  mock.method(console, "log", () => {});
  mock.method(console, "error", () => {});
  for (const f of fs.readdirSync(site)) fs.rmSync(path.join(site, f), { recursive: true });
  for (const f of fs.readdirSync(copies)) fs.rmSync(path.join(copies, f), { recursive: true });
  write("site.json", JSON.stringify({ languages: { fr: "fr_FR", en: "en_GB" } }));
  write("content/site.md", SITE_TEXT);
  write("content/home.md", "Home");
  write("content/projets/été.jpg", "a picture");
  write("content/projets/.DS_Store", "a system's file");
  write("theme/styles.css", "the theme");
  write("public/index.html", "the built site");
});
after(() => {
  fs.rmSync(site, { recursive: true, force: true });
  fs.rmSync(copies, { recursive: true, force: true });
});

describe("copy", () => {
  test("the content alone goes in a .zip named after the site and the time", () => {
    assert.equal(copy({ paths, folder: copies, verbose: false }), 0);
    const [zip] = zips();
    assert.match(zip, /^studio-ete-\d{4}-\d{2}-\d{2}-\d{4}\.zip$/);
    assert.deepEqual(listing(zip), [
      "content/home.md",
      "content/projets/été.jpg",
      "content/site.md",
    ]);
  });

  test("two copies in the same minute are two files", () => {
    copy({ paths, folder: copies, verbose: false });
    copy({ paths, folder: copies, verbose: false });
    assert.equal(zips().length, 2);
  });

  test("to a folder that is not there, nothing is written", () => {
    assert.notEqual(copy({ paths, folder: path.join(copies, "missing"), verbose: false }), 0);
    assert.notEqual(copy({ paths, verbose: false }), 0);
    assert.deepEqual(fs.readdirSync(copies), []);
  });
});

describe("restore", () => {
  test("the content becomes the copy's again, after a copy of it as it was", () => {
    copy({ paths, folder: copies, verbose: false });
    const [kept] = zips();
    fs.rmSync(path.join(site, "content/home.md"));
    write("content/new.md", "written after the copy");
    write("content/site.md", "---\ntitle: Autre\n---\n");

    assert.equal(restore({ paths, file: path.join(copies, kept), verbose: false }), 0);
    assert.deepEqual(filesOf(path.join(site, "content")), [
      "home.md",
      "projets/été.jpg",
      "site.md",
    ]);
    assert.equal(fs.readFileSync(path.join(site, "content/site.md"), "utf8"), SITE_TEXT);
    // The content as it was before, new.md included, is a copy of its own.
    const before = zips().find((z) => z !== kept);
    assert.deepEqual(listing(before), [
      "content/new.md",
      "content/projets/été.jpg",
      "content/site.md",
    ]);
    // The theme and the built site are not the content: left as they are.
    assert.equal(fs.existsSync(path.join(site, "theme/styles.css")), true);
    assert.equal(fs.existsSync(path.join(site, "public/index.html")), true);
  });

  test("a copy made by hand from the site's folder is taken, the system's files left out", () => {
    write("__MACOSX/content/._home.md", "a system's file");
    write("content/._home.md", "a system's file");
    execFileSync(
      "bsdtar",
      ["--format", "zip", "-cf", path.join(copies, "by-hand.zip"), "content", "__MACOSX"],
      { cwd: site },
    );
    fs.rmSync(path.join(site, "__MACOSX"), { recursive: true });
    assert.equal(restore({ paths, file: path.join(copies, "by-hand.zip"), verbose: false }), 0);
    assert.deepEqual(filesOf(path.join(site, "content")), [
      "home.md",
      "projets/été.jpg",
      "site.md",
    ]);
  });

  test("a .zip that is not a copy of a site's content changes nothing", () => {
    execFileSync("bsdtar", ["--format", "zip", "-cf", path.join(copies, "theme.zip"), "theme"], {
      cwd: site,
    });
    execFileSync(
      "bsdtar",
      ["--format", "zip", "-cf", path.join(copies, "more.zip"), "content", "site.json"],
      { cwd: site },
    );
    // content/ without its site.md: the site's words would be lost.
    execFileSync(
      "bsdtar",
      ["--format", "zip", "-cf", path.join(copies, "no-words.zip"), "content/home.md"],
      { cwd: site },
    );
    fs.writeFileSync(path.join(copies, "not-a-zip.zip"), "not a zip");
    for (const zip of ["theme.zip", "more.zip", "no-words.zip", "not-a-zip.zip"]) {
      assert.notEqual(restore({ paths, file: path.join(copies, zip), verbose: false }), 0, zip);
    }
    assert.notEqual(restore({ paths, file: path.join(copies, "missing.zip"), verbose: false }), 0);
    assert.notEqual(restore({ paths, verbose: false }), 0);
    assert.deepEqual(filesOf(path.join(site, "content")), [
      "home.md",
      "projets/.DS_Store",
      "projets/été.jpg",
      "site.md",
    ]);
    assert.deepEqual(zips(), ["more.zip", "no-words.zip", "not-a-zip.zip", "theme.zip"]);
  });
});
