import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mock } from "node:test";
import { createBuildContext } from "../../engine/lib/build-context.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { refuses } from "./refuses.js";

// What a build hands to its texts (engine/lib/build-context.js), for a site
// in root: no theme unless one is given, small widths, built for a preview
// unless send is given.
/** @param {string} root @param {Partial<Parameters<typeof createBuildContext>[0]>} [theme] */
function buildIn(root, theme = {}) {
  const { imageWidths = [4, 16], layouts = {}, modifiers = {}, words = [], send = false } = theme;
  return createBuildContext({
    paths: sitePaths(root),
    imageWidths,
    layouts,
    modifiers,
    words,
    send,
  });
}

// The throwaway folders of a file's tests, removed by its `after`.
/** @type {string[]} */
const folders = [];
function removeFolders() {
  for (const folder of folders.splice(0)) fs.rmSync(folder, { recursive: true, force: true });
}

// What a build waits for is its .cache/ (the pictures it encodes, the previews
// it fetches): a site built once holds it full, and a copy that carries it
// builds in a moment. → the copy's, filled from `built`'s. A test that is about
// the cache itself starts from an empty one, and says so.
/** @param {string} built a folder of a site that was built @param {string} copy */
function carryCache(built, copy) {
  fs.cpSync(path.join(built, ".cache"), path.join(copy, ".cache"), { recursive: true });
}

// What a site's build.js does in actionSite(): note how it was started, and
// end as the site says, which it says by a file named "refused".
const FAKE_BUILD = `const fs = require("node:fs");
fs.appendFileSync("started.jsonl", JSON.stringify(process.argv.slice(2)) + "\\n");
process.exit(fs.existsSync("refused") ? 1 : 0);
`;

// A site for what an action does around a build (engine/lib/action.js and
// the actions that build first): its site.json, and a build.js that builds
// nothing, so a test is about the action, not about the build, which the
// process tests run (docs/tests.md). Its public/ holds what the test puts
// there with `page`.
/** @param {{ languages?: Record<string, string> }} [options] */
function actionSite({ languages = { en: "en_GB" } } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-action-"));
  folders.push(root);
  fs.writeFileSync(
    path.join(root, "site.json"),
    JSON.stringify({ id: "0f1e2d3c-site", url: "https://example.org", languages }),
  );
  fs.writeFileSync(path.join(root, "build.js"), FAKE_BUILD);
  return {
    root,
    paths: sitePaths(root),
    // The build stops, as a refusal stops it; or goes on.
    refuse(refusing = true) {
      const refused = path.join(root, "refused");
      if (refusing) fs.writeFileSync(refused, "");
      else fs.rmSync(refused, { force: true });
    },
    // The arguments each build of the site was started with, in order.
    started() {
      const file = path.join(root, "started.jsonl");
      if (!fs.existsSync(file)) return [];
      return fs
        .readFileSync(file, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    },
    // A file of the built site.
    /** @param {string} name @param {string} text */
    page(name, text) {
      const file = path.join(root, "public", name);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, text);
    },
  };
}

const PATH = process.env.PATH ?? "";

// Programs written for a test, first on the PATH, as the machine has them:
// each a Node script, given by its name and its text (CommonJS). → what puts
// the PATH back and removes them, for the test's `after`.
/** @param {Record<string, string>} tools */
function withTools(tools) {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-tools-"));
  for (const [name, script] of Object.entries(tools))
    fs.writeFileSync(path.join(bin, name), `#!${process.execPath}\n${script}`, { mode: 0o755 });
  process.env.PATH = `${bin}${path.delimiter}${PATH}`;
  return () => {
    process.env.PATH = PATH;
    fs.rmSync(bin, { recursive: true, force: true });
  };
}

// lftp, played (withLftp): each session it is given is logged, one JSON line
// each. What the host says is in LFTP_PLAYED, a JSON object: "files", what the
// host's folder holds; "manifest", the file a send left there; "door", what
// lftp says when it cannot enter the folder (it then stops, as a real one
// does); "halfway", a second session that stops where it writes.
const FAKE_LFTP = `const fs = require("node:fs");
const script = fs.readFileSync(0, "utf8");
fs.appendFileSync(process.env.LFTP_LOG, JSON.stringify(script) + "\\n");
const played = JSON.parse(process.env.LFTP_PLAYED || "{}");
if (played.door) {
  console.error(played.door);
  process.exit(3);
}
const remote = script.match(/get \\S+ -o "(.*)" \\|\\|/);
if (remote && played.manifest !== undefined) {
  fs.writeFileSync(remote[1], played.manifest);
  process.exit(0);
}
const listing = script.match(/find \\. > "(.*)"$/m);
if (listing) {
  fs.writeFileSync(listing[1], "./\\n" + (played.files ?? []).map((file) => "./" + file + "\\n").join(""));
  process.exit(0);
}
process.exit(played.halfway ? 1 : 0);
`;

// An lftp as the machine has it, played as the test says. → plays(played):
// what the host does from now on, the log emptied; sessions(): the scripts
// lftp was given, in order; restore(), for the test's `after`.
function withLftp() {
  const bin = withTools({ lftp: FAKE_LFTP });
  const log = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "md2web-lftp-")), "sessions.jsonl");
  process.env.LFTP_LOG = log;
  return {
    /** @param {{ files?: string[], manifest?: string, door?: string, halfway?: boolean }} [played] */
    plays(played = {}) {
      process.env.LFTP_PLAYED = JSON.stringify(played);
      fs.rmSync(log, { force: true });
    },
    /** @returns {string[]} */
    sessions() {
      if (!fs.existsSync(log)) return [];
      return fs
        .readFileSync(log, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    },
    restore() {
      bin();
      delete process.env.LFTP_PLAYED;
      delete process.env.LFTP_LOG;
      fs.rmSync(path.dirname(log), { recursive: true, force: true });
    },
  };
}

// What each stream receives while a test runs, line by line: stdout, stderr,
// and, as JSON, what is told as data (engine/lib/tell.js). Put back with
// mock.restoreAll(). Only text is taken: what the test runner itself writes
// to the streams, in bytes, goes on its way, for a test that waits lets it
// write while it is on.
/** @param {NodeJS.WriteStream} stream @returns {string[]} */
function taking(stream) {
  /** @type {string[]} */
  const taken = [];
  const write = stream.write.bind(stream);
  mock.method(stream, "write", (/** @type {any} */ chunk, /** @type {any[]} */ ...rest) => {
    if (typeof chunk !== "string") return write(chunk, ...rest);
    taken.push(chunk);
    return true;
  });
  return taken;
}

function capture() {
  const out = taking(process.stdout);
  const err = taking(process.stderr);
  const log = mock.method(console, "log", () => {});
  const warning = mock.method(console, "warn", () => {});
  const error = mock.method(console, "error", () => {});
  /** @param {{ mock: { calls: { arguments: unknown[] }[] } }} m */
  const calls = (m) => m.mock.calls.map((call) => String(call.arguments[0]));
  return {
    json: () =>
      out
        .join("")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
    stdout: () => calls(log),
    stderr: () => [...calls(warning), ...calls(error)],
    // What was written to stderr as it is (a tool's transcript), not told.
    raw: () => err.join(""),
  };
}

export { actionSite, buildIn, capture, carryCache, refuses, removeFolders, withLftp, withTools };
