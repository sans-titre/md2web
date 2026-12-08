import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import {
  catalog,
  namesFrom,
  noting,
  once,
  place,
  READER_MESSAGES,
  refuse,
  sentence,
  speak,
  telling,
  together,
  useMessages,
} from "../../reader/index.js";
import imported from "../../reader/messages/en.json" with { type: "json" };
import { refuses } from "./refuses.js";

const READER = path.join(import.meta.dirname, "..", "..", "reader");
const holes = (text) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map(([, key]) => key).sort();
// A catalog is its sentences and its words, held apart.
const parts = (lang) => {
  const { words, ...sentences } = catalog(lang);
  return { words, sentences };
};
const { words: englishWords, sentences: english } = parts("en");
const translations = fs
  .readdirSync(READER_MESSAGES)
  .filter((file) => file.endsWith(".json"))
  .map((file) => path.basename(file, ".json"))
  .filter((lang) => lang !== "en");

// The ids the reader names in its code, whichever file holds them: the
// string a refusal is made with, "file-line" among them.
const used = new Set(
  fs
    .readdirSync(READER)
    .filter((file) => file.endsWith(".js"))
    .flatMap((file) => [
      ...fs.readFileSync(path.join(READER, file), "utf8").matchAll(/"([a-z]+(?:-[a-z]+)+)"/g),
    ])
    .map(([, id]) => id),
);

describe("the reader's catalogs", () => {
  test("its own are the imported JSON modules, not files read again", () => {
    assert.equal(catalog("en"), imported);
  });

  test("a language it has no catalog for is empty", () => {
    assert.deepEqual(catalog("xx"), {});
  });
});

describe("the reader's messages", () => {
  test("every refusal of the reader has its English sentence", () => {
    assert.deepEqual(
      [...used].filter((id) => !(id in english)),
      [],
    );
  });

  test("every English sentence is a refusal of the reader", () => {
    assert.deepEqual(
      Object.keys(english).filter((id) => !used.has(id)),
      [],
    );
  });

  for (const lang of translations) {
    test(`${lang}.json says what en.json says, with the same holes`, () => {
      const { sentences } = parts(lang);
      assert.deepEqual(Object.keys(sentences).sort(), Object.keys(english).sort());
      for (const [id, text] of Object.entries(sentences))
        assert.deepEqual(holes(text), holes(english[id]), id);
    });

    test(`${lang}.json has the words en.json has`, () => {
      assert.deepEqual(Object.keys(parts(lang).words).sort(), Object.keys(englishWords).sort());
    });
  }

  test("a hole named this_… in a sentence is a word of the catalog", () => {
    for (const lang of ["en", ...translations])
      for (const [id, text] of Object.entries(parts(lang).sentences))
        for (const hole of holes(text).filter((key) => key.startsWith("this_")))
          assert.ok(hole in parts(lang).words, `${lang}.json, ${id}: ${hole}`);
  });

  test("the words are no sentence", () => {
    assert.throws(() => sentence("words", "en"), /no message "words"/);
  });
});

describe("refuse", () => {
  const twice = () => refuse("field-twice", { file: "notes/a.md", field: "year" });

  /** @type {[name: string, language: string | undefined, message: RegExp][]} */
  const CASES = [
    [
      "English until a language is spoken",
      undefined,
      /^notes\/a\.md: the field "year" is written twice/,
    ],
    ["in the language spoken", "fr", /^notes\/a\.md\s:\sle\schamp\s«\syear\s»/],
    ["English for a language with no messages", "xx", /^notes\/a\.md: the field "year" /],
  ];
  for (const [name, language, message] of CASES) {
    test(name, () => {
      speak(language);
      refuses(twice, { message });
    });
  }

  test("an id with no sentence is the engine's mistake", () => {
    speak("en");
    assert.throws(
      () => refuse("no-such-id"),
      /no message "no-such-id" in reader\/messages\/en\.json/,
    );
  });

  test("a hole with no value is the engine's mistake too", () => {
    speak("en");
    assert.throws(() => refuse("field-twice", { file: "a.md" }), /no value for \{\{field\}\}/);
  });
});

// A folder an engine adds for its own sentences: looked for after the
// reader's, in the language spoken, then in English.
describe("an engine's own sentences", () => {
  let folder;
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-reader-messages-"));
    fs.writeFileSync(
      path.join(folder, "en.json"),
      JSON.stringify({
        "list-demo": "Some files:\n{{list}}",
        "only-english": "Only in English.",
        "field-twice": "The engine's own sentence must not hide the reader's.",
      }),
    );
    fs.writeFileSync(
      path.join(folder, "fr.json"),
      JSON.stringify({ "list-demo": "Des fichiers :\n{{list}}" }),
    );
    useMessages(folder);
    useMessages(folder);
  });
  after(() => fs.rmSync(folder, { recursive: true, force: true }));

  test("the reader's sentence comes first, the engine's is found after it", () => {
    assert.match(sentence("field-twice", "en"), /^\{\{file\}\}: the field/);
    assert.equal(sentence("only-english", "en"), "Only in English.");
  });

  test("a language is looked for in every folder before English is", () => {
    assert.equal(sentence("list-demo", "fr"), "Des fichiers :\n{{list}}");
    assert.equal(sentence("only-english", "fr"), "Only in English.");
  });

  test("a list: one sentence for all its items, one thing told per item", () => {
    speak("en");
    const items = [
      { shown: "  content/a.md", file: "content/a.md" },
      { shown: "  content/b.md", file: "content/b.md" },
    ];
    const { text, told } = telling("list-demo", { items });
    assert.equal(text, "Some files:\n  content/a.md\n  content/b.md");
    assert.deepEqual(
      told.map(({ file, values, text }) => [file, values, text.endsWith(`:\n  ${file}`)]),
      [
        ["content/a.md", {}, true],
        ["content/b.md", {}, true],
      ],
    );
  });

  test("a line said twice is kept once", () => {
    const items = [{ shown: "  a" }, { shown: "  b" }, { shown: "  a" }];
    assert.deepEqual(
      once(items).map(({ shown }) => shown),
      ["  a", "  b"],
    );
  });
});

describe("place", () => {
  let file;
  before(() => {
    file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "md2web-reader-place-")), "a.md");
    fs.writeFileSync(
      file,
      "---\ntitle: A\nthumbnail: a.jpg\n---\n\n![](a.jpg){wide}\n\n+++ de\n\n![](a.jpg){wide}\n",
    );
    speak("en");
  });
  after(() => fs.rmSync(path.dirname(file), { recursive: true, force: true }));

  /** @type {[name: string, where: { at?: string, block?: string }, line: number][]} */
  const CASES = [
    ["the first line holding what was written", { at: "{wide}" }, 6],
    ["in a language's block, from its +++ line", { at: "{wide}", block: "de" }, 10],
    ["the first language's text: after the header", { at: "a.jpg", block: "en" }, 6],
    ["no language: from the top, the header included", { at: "a.jpg" }, 3],
  ];
  for (const [name, where, line] of CASES) {
    test(name, () => assert.equal(place({ file, ...where }), `${file}, line ${line}`));
  }

  // A text that is no file: the line is found in it, whatever the disk holds
  // under that name.
  describe("with a text of its own", () => {
    const text = "---\ntitle: A\n---\n\n![](a.jpg){wide}\n\n+++ de\n\n![](b.jpg){wide}\n";

    /** @type {[name: string, where: { at?: string, block?: string, text?: string }, said: string][]} */
    const TEXTS = [
      ["the line is found in it", { at: "{wide}", text }, "Your text, line 5"],
      ["in a language's block", { at: "{wide}", block: "de", text }, "Your text, line 9"],
      ["not there: the name alone", { at: "{narrow}", text }, "Your text"],
    ];
    for (const [name, where, said] of TEXTS) {
      test(name, () => assert.equal(place({ file: "Your text", ...where }), said));
    }

    test("the disk is not touched: a file of that name is not read", () => {
      assert.equal(place({ file, at: "a.jpg", text: "a.jpg" }), `${file}, line 1`);
      assert.equal(place({ file, at: "a.jpg", text: "nothing here" }), file);
    });

    test("an empty text is a text: nothing is found in it", () => {
      assert.equal(place({ file, at: "a.jpg", text: "" }), file);
    });
  });

  test("what is not found again names the file alone", () => {
    assert.equal(place({ file, at: "{narrow}" }), file);
  });

  test("a file that is not there is named alone", () => {
    assert.equal(place({ file: "nowhere.md", at: "{wide}" }), "nowhere.md");
  });

  test("a file is found from the folder the engine names", () => {
    namesFrom(path.dirname(file));
    assert.equal(place({ file: "a.md", at: "a.jpg" }), "a.md, line 3");
    namesFrom(".");
  });
});

describe("what a refusal tells, as data", () => {
  let file;
  before(() => {
    file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "md2web-reader-told-")), "a.md");
    fs.writeFileSync(file, "---\ntitle: A\nyear: soon\nyear: later\n---\n");
    speak("en");
  });
  after(() => fs.rmSync(path.dirname(file), { recursive: true, force: true }));

  const caught = (fn) => {
    const into = [];
    noting(into, fn);
    return into[0];
  };

  test("its id, its file, the line found, its values, its sentence", () => {
    const refused = caught(() => refuse("field-twice", { file, at: "year:", field: "year" }));
    assert.deepEqual(refused.told, [
      {
        id: "field-twice",
        file,
        line: 3,
        values: { field: "year" },
        text: refused.message,
      },
    ]);
  });

  test("a text of its own finds the line, and is not told", () => {
    const refused = caught(() =>
      refuse("field-twice", {
        file: "Your text",
        at: "year: later",
        text: "title: A\nyear: soon\nyear: later\n",
        field: "year",
      }),
    );
    assert.deepEqual(refused.told, [
      {
        id: "field-twice",
        file: "Your text",
        line: 3,
        values: { field: "year" },
        text: refused.message,
      },
    ]);
    assert.match(refused.message, /^Your text, line 3: /);
  });

  test("no line when what was written is not found, no file when there is none", () => {
    const refused = caught(() => refuse("field-empty", { file: "nowhere.md", field: "year" }));
    assert.deepEqual(Object.keys(refused.told[0]), ["id", "file", "values", "text"]);
    assert.equal(
      noting([], () => 1),
      1,
    );
  });

  test("refusals told together keep each one's data", () => {
    const one = caught(() => refuse("field-empty", { file: "a.md", field: "title" }));
    const two = caught(() => refuse("field-twice", { file: "b.md", field: "year" }));
    assert.deepEqual(
      together([one, two]).told.map(({ id, file }) => [id, file]),
      [
        ["field-empty", "a.md"],
        ["field-twice", "b.md"],
      ],
    );
    assert.equal(together([one, two]).message, `${one.message}\n${two.message}`);
  });

  test("refusals told together come in the order of the text, file by file", () => {
    const text = "title: x\nyear: soon\n\nA <b>bold</b> word.";
    const at = (written) => ({ file: "Your text", at: written, text });
    const html = caught(() => refuse("html-in-text", { ...at("<b>"), html: "<b>" }));
    const year = caught(() => refuse("field-empty", { ...at("year:"), field: "year" }));
    const whole = caught(() => refuse("field-empty", { file: "Your text", field: "date" }));
    const other = caught(() => refuse("field-empty", { file: "b.md", field: "title" }));
    const told = together([other, html, year, whole, html]).told;
    assert.deepEqual(
      told.map(({ file, line }) => [file, line]),
      [
        ["b.md", undefined],
        ["Your text", undefined],
        ["Your text", 2],
        ["Your text", 4],
      ],
    );
  });

  test("a refusal is noted and the work goes on; a crash is thrown on", () => {
    const into = [];
    noting(into, () => refuse("field-empty", { file: "a.md", field: "title" }));
    assert.equal(into.length, 1);
    assert.throws(
      () =>
        noting(into, () => {
          throw new TypeError("a crash");
        }),
      TypeError,
    );
    assert.equal(into.length, 1);
  });
});

// md2web's own words are the reader's: its sentences say what they said
// before the words were held apart, whatever the language. The words in these
// texts are spelled out here, on purpose.
describe("the words, md2web's own", () => {
  const values = {
    file: "a.md",
    line: "colour: red",
    modifier: "wide",
    known: "narrow",
    name: "box",
  };

  /** @type {[language: string, id: string, said: string][]} */
  const SAID = [
    [
      "en",
      "unknown-field",
      'a.md: the header line "colour: red" is not a field of this page; a line is a field, a colon, its value: title: Night Lines. Fields it can have: narrow.',
    ],
    [
      "en",
      "image-modifier",
      "a.md: the image option {wide} does not exist in this theme. Possible: narrow.",
    ],
    [
      "en",
      "fence-modifier",
      "a.md: the option {wide} does not exist for this block in this theme. Possible: narrow.",
    ],
    ["en", "group-none", 'a.md: "::: box" does not exist; this site has no "::: \u2026" block.'],
    [
      "fr",
      "unknown-field",
      "a.md : la ligne d'en-t\u00eate \u00ab colour: red \u00bb n'est pas un champ de cette page ; une ligne est un champ, deux-points, sa valeur : title: Lignes de nuit. Champs possibles : narrow.",
    ],
    [
      "fr",
      "image-modifier",
      "a.md : l'option {wide} de l'image n'existe pas dans ce th\u00e8me. Existants : narrow.",
    ],
    [
      "fr",
      "fence-modifier",
      "a.md : l'option {wide} n'existe pas pour ce bloc dans ce th\u00e8me. Existants : narrow.",
    ],
    [
      "fr",
      "group-none",
      "a.md\u00a0: \u00ab\u00a0::: box\u00a0\u00bb n'existe pas\u202f; ce site n'a aucun bloc \u00ab\u00a0::: \u2026\u00a0\u00bb.",
    ],
  ];
  for (const [lang, id, said] of SAID) {
    test(`${lang}: ${id} says what it said`, () => {
      speak(lang);
      assert.equal(telling(id, values).text, said);
    });
  }

  test("the words are not told as data", () => {
    speak("en");
    const { told } = telling("group-none", { file: "a.md", name: "box" });
    assert.deepEqual(told[0].values, { name: "box" });
    assert.match(told[0].text, /this site has no/);
  });
});

// useMessages cannot be taken back: the engine added here changes the words
// of every test after it, so this one stays last. The reader has English and
// French, the engine English and German.
describe("an engine's own words", () => {
  let folder;
  before(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-reader-words-"));
    fs.writeFileSync(
      path.join(folder, "en.json"),
      JSON.stringify({ words: { this_theme: "this template", this_page: "this document" } }),
    );
    fs.writeFileSync(
      path.join(folder, "de.json"),
      JSON.stringify({ words: { this_theme: "diese Vorlage", this_page: "dieses Dokument" } }),
    );
    useMessages(folder);
  });
  after(() => fs.rmSync(folder, { recursive: true, force: true }));

  const values = {
    file: "a.md",
    line: "colour: red",
    modifier: "wide",
    known: "narrow",
    name: "box",
  };

  test("they win over the reader's, in the language spoken", () => {
    speak("en");
    assert.match(telling("image-modifier", values).text, /does not exist in this template\./);
    assert.match(telling("unknown-field", values).text, /not a field of this document;/);
    // The sentence is English, the reader having no German: only the words are the engine's.
    speak("de");
    assert.match(telling("image-modifier", values).text, /does not exist in diese Vorlage\./);
  });

  test("a word the engine does not give is the reader's", () => {
    speak("en");
    assert.match(telling("group-none", values).text, /; this site has no/);
  });

  test("a language is looked for in every folder before English is", () => {
    speak("fr");
    assert.match(telling("image-modifier", values).text, /dans ce th\u00e8me\./);
  });

  test("they are not told as data", () => {
    speak("en");
    const { file, ...rest } = values;
    assert.deepEqual(telling("image-modifier", values).told[0].values, rest);
  });
});
