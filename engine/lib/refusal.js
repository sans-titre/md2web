/* refusal.js — what the person writing a site reads when a text is wrong.
 *
 * The refusals are the reader's (reader/refusal.js): the engine names one, it
 * does not phrase it, refuse("year-format", { file, value }). The sentence
 * comes from the reader's catalog or from engine/messages/<lang>.json, which
 * this file adds to it, in the site's first language, its {{holes}} filled
 * with the values; a language with no file, or a sentence it lacks, shows the
 * English one. Adding a language is copying en.json and translating it. What
 * a refusal or a warning says is kept as data too, for an interface:
 * ./tell.js.
 *
 * The engine's modules import the reader's functions from here, so that its
 * own sentences are always there to be found.
 *
 * Only what a text's author can get wrong is a refusal: the content. What
 * the theme, build.js or site.json (the designer's settings) get wrong stays
 * a plain Error, in English, for the designer or the developer (./designer.js);
 * site.json is read before the site's language is known anyway. A warning is
 * phrased the same way, by say(). */

import path from "node:path";
import {
  catalog,
  namesFrom,
  noting,
  once,
  place,
  Refusal,
  refuse,
  say,
  sentence,
  speak,
  telling,
  together,
  useMessages,
} from "../../reader/index.js";

/** @typedef {import("../../reader/refusal.js").Told} Told */

const MESSAGES = path.join(import.meta.dirname, "..", "messages");
useMessages(MESSAGES);

export {
  catalog,
  MESSAGES,
  namesFrom,
  noting,
  once,
  place,
  Refusal,
  refuse,
  say,
  sentence,
  speak,
  telling,
  together,
};
