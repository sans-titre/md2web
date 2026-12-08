/* designer.js — what the designer reads when the theme or the site's
 * settings are wrong (theme/, site.json), and the developer when build.js
 * is.
 *
 * As a refusal is for the client (./refusal.js): the engine names it, it
 * does not phrase it, fail("theme-frame"); the sentence comes from
 * engine/messages/designer/<lang>.json, its {{holes}} filled with the values,
 * and names the file to fix. In English for now, as for the developer: a
 * language is added by copying en.json and translating it, once a designer
 * needs it and a setting chooses it.
 *
 * Printed as a refusal is, the sentence alone; Node's stack only with
 * --verbose (../index.js). What is not the designer's to fix (the engine's
 * own mistake, a tool that fails) stays a plain Error, stack included. */

import path from "node:path";
import { MESSAGES, sentence } from "./refusal.js";
import { render } from "./template.js";

const DESIGNER = path.join(MESSAGES, "designer");

// The designer's language: English, the only catalog yet.
const LANG = "en";

// An error of the designer's, told by its sentence: its class tells it from
// a crash, as a Refusal's does.
class DesignerError extends Error {}

/** @param {string} id @param {Record<string, unknown>} [values] @returns {never} */
function fail(id, values = {}) {
  throw new DesignerError(render(sentence(id, LANG, [DESIGNER]), values));
}

export { DESIGNER, DesignerError, fail };
