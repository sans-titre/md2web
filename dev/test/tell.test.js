import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import { noting, refuse } from "../../engine/lib/refusal.js";
import {
  done,
  notDone,
  note,
  progress,
  refused,
  tellAs,
  toolOutput,
  warn,
} from "../../engine/lib/tell.js";

// What each stream received, line by line.
function capture() {
  const out = mock.method(process.stdout, "write", () => true);
  const log = mock.method(console, "log", () => {});
  const warning = mock.method(console, "warn", () => {});
  const error = mock.method(console, "error", () => {});
  const calls = (m) => m.mock.calls.map((call) => String(call.arguments[0]));
  return {
    json: () =>
      calls(out)
        .join("")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
    stdout: () => calls(log),
    stderr: () => [...calls(warning), ...calls(error)],
  };
}

const drafts = {
  items: [
    { shown: "  content/a.md", file: "content/a.md" },
    { shown: "  content/b.md", file: "content/b.md" },
  ],
};

beforeEach(() => useLanguages(["en"]));
afterEach(() => {
  mock.restoreAll();
  tellAs({ json: false });
});

describe("as sentences, what was always printed", () => {
  test("a progress and an end on stdout, an end not done on stderr", () => {
    const seen = capture();
    progress("build-start");
    done("preview-ready", { url: "http://localhost:8000" });
    notDone("send-failed");
    assert.deepEqual(seen.stdout(), ["Building the site…", "Preview ready: http://localhost:8000"]);
    assert.match(seen.stderr()[0], /^The site could not be sent/);
  });

  test("a warning on stderr after ⚠, its list in one sentence", () => {
    const seen = capture();
    warn("drafts-preview", drafts);
    assert.match(seen.stderr()[0], /^ {2}⚠ Drafts[^\n]*\n {2}content\/a\.md\n {2}content\/b\.md$/);
  });

  test("a refusal on stderr after a blank line; the developer's lines on stdout", () => {
    const seen = capture();
    const into = [];
    noting(into, () => refuse("no-title", { file: "a.md" }));
    refused(into[0]);
    note("  ✓ .htaccess");
    assert.match(seen.stderr()[0], /^\na\.md: no title/);
    assert.deepEqual(seen.stdout(), ["  ✓ .htaccess"]);
  });
});

describe("as JSON, one object per line on stdout", () => {
  beforeEach(() => tellAs({ json: true }));

  test("each type, with format 0, its id, its values and its sentence", () => {
    const seen = capture();
    progress("send-start", { sent: 4, removed: 0 });
    done("send-done", { url: "https://example.org" });
    notDone("send-failed");
    assert.deepEqual(
      seen.json().map(({ format, type, id, values }) => [format, type, id, values]),
      [
        [0, "progress", "send-start", { sent: 4, removed: 0 }],
        [0, "done", "send-done", { url: "https://example.org" }],
        [0, "done", "send-failed", {}],
      ],
    );
    assert.equal(seen.json()[1].text, "Site sent: https://example.org");
    assert.deepEqual(seen.stderr(), []);
  });

  test("a list is one line per item, each beside its file", () => {
    const seen = capture();
    warn("drafts-preview", drafts);
    assert.deepEqual(
      seen.json().map(({ type, id, file }) => [type, id, file]),
      [
        ["warning", "drafts-preview", "content/a.md"],
        ["warning", "drafts-preview", "content/b.md"],
      ],
    );
  });

  test("a refusal told together: one line per refusal", () => {
    const seen = capture();
    const into = [];
    noting(into, () => refuse("no-title", { file: "a.md" }));
    refused(into[0]);
    assert.deepEqual(
      seen.json().map(({ type, id, file }) => [type, id, file]),
      [["refusal", "no-title", "a.md"]],
    );
  });

  test("the developer's lines are left out", () => {
    const seen = capture();
    note("  ✓ .htaccess");
    assert.deepEqual([...seen.json(), ...seen.stdout()], []);
  });
});

describe("toolOutput, where a tool's stdout goes", () => {
  /** @type {[name: string, json: boolean, verbose: boolean, to: unknown][]} */
  const CASES = [
    ["nowhere, without verbose", false, false, "ignore"],
    ["the terminal, with verbose", false, true, "inherit"],
    ["nowhere, as JSON without verbose", true, false, "ignore"],
    ["stderr, as JSON with verbose: stdout is the JSON stream", true, true, 2],
  ];
  for (const [name, json, verbose, to] of CASES) {
    test(name, () => {
      tellAs({ json });
      assert.equal(toolOutput(verbose), to);
    });
  }
});
