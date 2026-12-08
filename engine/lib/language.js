/* language.js — the language a person's system speaks, for what the command
 * tells at the terminal: its help and a wrong use. What an action tells the
 * client stays in the site's first language (./config.js), which is the
 * site's, not the machine's.
 *
 * The first of these variables that is set, as the locale rules have it
 * (LC_ALL over LC_MESSAGES over LANG), as md2pdf reads it. */

const LOCALE_VARIABLES = ["LC_ALL", "LC_MESSAGES", "LANG"];

// A locale, fr_FR.UTF-8 or fr@euro, is its language, then what narrows it: a
// territory, a codeset, a modifier.
const LANGUAGE_END = /[_.@-]/;

// An ISO 639 code. It names a catalog file, so nothing else may through it;
// the C and POSIX locales, which name no language, are not one.
const LANGUAGE_CODE = /^[a-z]{2,3}$/;

// English when nothing is set or the locale names no language. A language no
// catalog has is the catalog's to answer in English (./refusal.js).
/** @param {Record<string, string | undefined>} [env] @returns {string} */
function systemLanguage(env = process.env) {
  const locale = LOCALE_VARIABLES.map((name) => env[name]).find((value) => value);
  const language = locale?.split(LANGUAGE_END)[0].toLowerCase() ?? "";
  return LANGUAGE_CODE.test(language) ? language : "en";
}

export { systemLanguage };
