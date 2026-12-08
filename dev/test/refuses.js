import assert from "node:assert/strict";

// A refusal is an error the engine means to throw, with its own message. A
// TypeError or a ReferenceError is a crash that happens to stop the build too:
// a test that only waited for "an error" would stay green on it.
/** @param {() => unknown} fn @param {Record<string, unknown>} [expected] */
function refuses(fn, expected = {}) {
  assert.throws(fn, { name: "Error", ...expected });
}

export { refuses };
