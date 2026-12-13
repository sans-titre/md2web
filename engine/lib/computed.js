/* computed.js — a site's own values, the one plug on the engine. A brick of a
 * page (theme.json's home, one of its "pages", its frame or its notFound)
 * may declare a field "computed": its value is no client's line, the theme
 * computes it, in theme/computed.js, one function a brick:
 *
 *   export default { project: (values, page, lang) => ({ age: 2026 - values.year }) };
 *
 * The engine's build hands them to site.write(), as a site's own build.js may.
 *
 * values: what the engine is about to hand that brick, in the language being
 * written; page: the page's read data (null for the 404); lang: that
 * language. Both are copies: the function cannot change the engine's data.
 * It returns values, never HTML: each string is escaped, as text put in a
 * page (& < > "). What it returns is checked against what the brick declares,
 * every key, no more, no less: a mistake there stops the build, in plain
 * English, naming the brick.
 */

import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { fail } from "./designer.js";
import { escapeAttr } from "./markdown.js";
import { sitePaths } from "./paths.js";

// The functions of the site's theme, none when it computes nothing.
/** @param {string} root the site's folder @returns {Promise<any>} */
async function computedOf(root) {
  const { COMPUTED } = sitePaths(root);
  if (!fs.existsSync(COMPUTED)) return {};
  return (await import(pathToFileURL(COMPUTED).href)).default;
}

// A value as text in a page: its strings escaped, in a list or an object too.
function escaped(value) {
  if (typeof value === "string") return escapeAttr(value).replace(/>/g, "&gt;");
  if (Array.isArray(value)) return value.map(escaped);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([key, part]) => [key, escaped(part)]));
  return value;
}

// functions: the theme's, brick → (values, page, lang) => values; none by
// default. bricks: the bricks of pages, the frame's and the 404's.
// fieldsOf: a brick's name → { fields, label } (./bricks.js).
// → (brick, values, page, lang) => values, with the computed ones added.
/** @param {any} functions @param {string[]} bricks @param {(name: string) => { fields: Record<string, string>, label: string }} fieldsOf */
function createComputed(functions, bricks, fieldsOf) {
  if (!functions || typeof functions !== "object" || Array.isArray(functions))
    fail("build-write-shape");
  const computed = (brick) =>
    Object.entries(fieldsOf(brick).fields)
      .filter(([, type]) => type === "computed")
      .map(([key]) => key);
  for (const brick of new Set(bricks)) {
    const keys = computed(brick);
    if (keys.length && !(brick in functions))
      fail("build-computed-missing", {
        declaration: fieldsOf(brick).label,
        keys: keys.map((k) => `"${k}"`).join(", "),
        brick,
      });
  }
  for (const [brick, fn] of Object.entries(functions)) {
    if (!bricks.includes(brick) || !computed(brick).length)
      fail("build-computed-unknown", { brick });
    if (typeof fn !== "function") fail("build-computed-not-function", { brick });
  }

  return (brick, values, page, lang) => {
    const keys = computed(brick);
    if (!keys.length) return values;
    const made = functions[brick](structuredClone(values), structuredClone(page), lang);
    if (!made || typeof made !== "object" || Array.isArray(made))
      fail("build-computed-not-object", { brick });
    const extra = Object.keys(made).filter((key) => !keys.includes(key));
    if (extra.length)
      fail("build-computed-extra", {
        brick,
        extra: extra.map((k) => `"${k}"`).join(", "),
        declaration: fieldsOf(brick).label,
      });
    const missing = keys.filter((key) => made[key] === undefined);
    if (missing.length)
      fail("build-computed-returns-missing", {
        brick,
        missing: missing.map((k) => `"${k}"`).join(", "),
        declaration: fieldsOf(brick).label,
      });
    return { ...values, ...escaped(made) };
  };
}

export { computedOf, createComputed };
