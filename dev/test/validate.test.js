import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, afterEach, beforeEach, describe, mock, test } from "node:test";
import { tellAs } from "../../engine/lib/tell.js";
import { validate } from "../../engine/lib/validate.js";
import { actionSite, capture, removeFolders, withTools } from "./support.js";

// The validator, as the machine has it: it says on stderr what VNU_SAYS holds,
// as the real one does its JSON, ends on VNU_STATUS, and leaves its arguments,
// one per line, in VNU_ARGS.
const restore = withTools({
  vnu: `const fs = require("node:fs");
fs.writeFileSync(process.env.VNU_ARGS, process.argv.slice(2).join("\\n") + "\\n");
process.stderr.write(process.env.VNU_SAYS ?? "");
process.exit(Number(process.env.VNU_STATUS ?? 0));
`,
});
after(() => {
  removeFolders();
  restore();
});

const said = (/** @type {object[]} */ messages) => JSON.stringify({ version: "x", messages });
// The error of a page, as the validator says it.
const error = (
  /** @type {string} */ file,
  /** @type {number} */ line,
  /** @type {string} */ message,
) => ({ type: "error", url: `file:${file}`, lastLine: line, message });

/** @type {ReturnType<typeof actionSite>} */
let site;
let args = "";
const given = () =>
  fs.existsSync(args) ? fs.readFileSync(args, "utf8").split("\n").filter(Boolean) : undefined;
// The validator, saying `says` and ending on `status`.
function vnu(says = said([]), status = 0) {
  process.env.VNU_SAYS = says;
  process.env.VNU_STATUS = String(status);
}

beforeEach(() => {
  tellAs({ json: true });
  site = actionSite();
  args = path.join(site.root, "vnu-args");
  process.env.VNU_ARGS = args;
  vnu();
  // A built site: its pages and its sitemap.
  site.page("sitemap.xml", "<urlset/>");
  for (const page of ["index.html", "about/index.html"])
    site.page(
      page,
      `<!DOCTYPE html><html><head><meta name="description" content="${page} says it."></head><body><main><p>${page} says it. And more.</p></main></body></html>`,
    );
});
afterEach(() => {
  mock.restoreAll();
  tellAs({ json: false });
  for (const name of ["VNU_ARGS", "VNU_SAYS", "VNU_STATUS"]) delete process.env[name];
});

describe("validate", () => {
  test("every page of public/ is given to the validator, errors only, sorted: no error is one line", () => {
    const seen = capture();
    // Java may say a line of its own before the validator's JSON.
    vnu(`Picked up JAVA_TOOL_OPTIONS: \n${said([])}\n`);
    assert.equal(validate({ paths: site.paths, verbose: false }), 0);
    assert.deepEqual(given(), [
      "--errors-only",
      "--format",
      "json",
      "public/about/index.html",
      "public/index.html",
    ]);
    assert.deepEqual(
      seen.json().map(({ type, id, values }) => ({ type, id, values })),
      [
        { type: "progress", id: "check-start", values: {} },
        { type: "done", id: "check-done", values: { count: 2 } },
      ],
    );
  });

  test("no built site: said, the validator not started, status 1", () => {
    const seen = capture();
    fs.rmSync(path.join(site.root, "public", "sitemap.xml"));
    assert.equal(validate({ paths: site.paths, verbose: false }), 1);
    assert.equal(seen.json().at(-1)?.id, "check-no-site");
    assert.equal(given(), undefined);
  });

  test("each error is told with its page, its line and the validator's words: status 1, no end", () => {
    const seen = capture();
    vnu(
      said([
        error(`${site.root}/public/index.html`, 12, "Stray end tag “p”."),
        error(`${site.root}/public/about/index.html`, 3, "Bad value for attribute."),
      ]),
      1,
    );
    assert.equal(validate({ paths: site.paths, verbose: false }), 1);
    const refusals = seen.json().filter(({ type }) => type === "refusal");
    assert.deepEqual(
      refusals.map(({ id, file, values }) => ({
        id,
        file,
        line: values.line,
        message: values.message,
      })),
      [
        {
          id: "html-invalid",
          file: "public/index.html",
          line: 12,
          message: "Stray end tag “p”.",
        },
        {
          id: "html-invalid",
          file: "public/about/index.html",
          line: 3,
          message: "Bad value for attribute.",
        },
      ],
    );
    assert.equal(
      seen.json().some(({ id }) => id === "check-done"),
      false,
    );
  });

  test("as sentences, the refusal lists the pages, one error a line", () => {
    tellAs({ json: false });
    const seen = capture();
    vnu(said([error(`${site.root}/public/index.html`, 12, "Stray end tag “p”.")]), 1);
    assert.equal(validate({ paths: site.paths, verbose: false }), 1);
    assert.match(
      seen.stderr().join("\n"),
      /These pages are not valid HTML:\n.*public\/index\.html.*12.*Stray end tag/,
    );
  });

  test("what to leave out, w3cIgnore in site.json, is handed to the validator as a filter that finds it inside a message", () => {
    capture();
    const settings = JSON.parse(fs.readFileSync(site.paths.SITE, "utf8"));
    fs.writeFileSync(
      site.paths.SITE,
      JSON.stringify({ ...settings, w3cIgnore: "Unknown property|Bad value" }),
    );
    validate({ paths: site.paths, verbose: false });
    assert.deepEqual(given()?.slice(3, 5), ["--filterpattern", ".*(Unknown property|Bad value).*"]);
  });

  test("without it, no filter is given", () => {
    capture();
    validate({ paths: site.paths, verbose: false });
    assert.equal(given()?.includes("--filterpattern"), false);
  });

  test("a validator that says nothing readable, or that dies, is told: status 1", () => {
    const seen = capture();
    for (const [says, status] of [
      ["not JSON", 1],
      ["", 0],
      [said([]), 2],
      ['{"messages": "none"}', 0],
    ]) {
      vnu(String(says), Number(status));
      assert.equal(validate({ paths: site.paths, verbose: false }), 1, String(says));
      assert.equal(seen.json().at(-1)?.id, "check-failed");
    }
  });

  test("a message that is no page's error (a file it could not read) is no pass: status 1", () => {
    const seen = capture();
    vnu(said([{ type: "info", message: "Could not read the file." }]), 0);
    assert.equal(validate({ paths: site.paths, verbose: false }), 1);
    assert.equal(seen.json().at(-1)?.id, "check-failed");
  });

  test("a validator that is not there is told: status 1", () => {
    const seen = capture();
    const machine = process.env.PATH;
    process.env.PATH = "";
    try {
      assert.equal(validate({ paths: site.paths, verbose: false }), 1);
    } finally {
      process.env.PATH = machine;
    }
    assert.equal(seen.json().at(-1)?.id, "check-failed");
  });

  test("verbose shows what the validator said, on stderr", () => {
    const seen = capture();
    vnu(`Picked up JAVA_TOOL_OPTIONS: \n${said([])}\n`);
    validate({ paths: site.paths, verbose: true });
    assert.match(seen.raw(), /Picked up JAVA_TOOL_OPTIONS/);
  });

  test("with summary, summary.md is written after the check, even one that found errors", () => {
    const seen = capture();
    vnu(said([error(`${site.root}/public/index.html`, 1, "Bad.")]), 1);
    assert.equal(validate({ paths: site.paths, verbose: false, summary: true }), 1);
    assert.deepEqual(seen.json().at(-1)?.values, { count: 2, flagged: 0 });
    assert.equal(seen.json().at(-1)?.id, "summary-written");
    assert.match(fs.readFileSync(path.join(site.root, "summary.md"), "utf8"), /^# Page summaries/);
  });

  test("without summary, no summary.md", () => {
    capture();
    validate({ paths: site.paths, verbose: false });
    assert.equal(fs.existsSync(path.join(site.root, "summary.md")), false);
  });
});
