import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { systemLanguage } from "../../engine/lib/language.js";

describe("the language the system speaks", () => {
  /** @type {[name: string, env: Record<string, string>, language: string][]} */
  const CASES = [
    ["LC_ALL", { LC_ALL: "fr_FR.UTF-8" }, "fr"],
    ["LC_MESSAGES", { LC_MESSAGES: "de_CH.UTF-8" }, "de"],
    ["LANG", { LANG: "fr_CH.UTF-8" }, "fr"],
    ["LC_ALL over LC_MESSAGES over LANG", { LC_ALL: "fr_FR", LC_MESSAGES: "de", LANG: "it" }, "fr"],
    ["LC_MESSAGES over LANG", { LC_MESSAGES: "de_DE", LANG: "it_IT" }, "de"],
    ["an empty variable is not set", { LC_ALL: "", LANG: "fr_FR.UTF-8" }, "fr"],
    ["a modifier", { LANG: "fr@euro" }, "fr"],
    ["a codeset alone", { LANG: "fr.UTF-8" }, "fr"],
    ["the case of a language", { LANG: "FR_fr" }, "fr"],
    ["a language of three letters", { LANG: "gsw_CH" }, "gsw"],
    ["nothing set", {}, "en"],
    ["the C locale, which is no language", { LANG: "C" }, "en"],
    ["the POSIX locale", { LC_ALL: "POSIX" }, "en"],
    ["a name that is no language code", { LANG: "../etc" }, "en"],
  ];
  for (const [name, env, language] of CASES) {
    test(name, () => assert.equal(systemLanguage(env), language));
  }

  test("the process's own environment by default", () => {
    assert.match(systemLanguage(), /^[a-z]{2,3}$/);
  });
});
