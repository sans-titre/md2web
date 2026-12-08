import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { FIELD_TYPES, readYear, speak } from "../../reader/index.js";
import { refuses } from "./refuses.js";

speak("en");

describe("FIELD_TYPES", () => {
  test("names every type a field may have, the header's and the fences'", () => {
    for (const type of ["text", "date", "image", "markdown", "images", "lines", "pairs"])
      assert.ok(FIELD_TYPES.includes(type), type);
  });
});

describe("readYear", () => {
  test("a year, or a year and a month, gives the year and the date as written", () => {
    assert.deepEqual(readYear("2026", "notes/a.md"), { year: 2026, date: "2026" });
    assert.deepEqual(readYear("2026-01", "notes/a.md"), { year: 2026, date: "2026-01" });
  });

  test("no value gives nothing", () => {
    assert.deepEqual(readYear(undefined, "notes/a.md"), {});
  });

  test("anything else is refused, naming the value", () => {
    refuses(() => readYear("soon", "notes/a.md"), {
      message:
        'notes/a.md: the year "soon" is written neither 2026 nor 2026-01 (the year, then the month).',
    });
    refuses(() => readYear("2026-13", "notes/a.md"));
  });
});
