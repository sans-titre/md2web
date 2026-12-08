import assert from "node:assert/strict";
import fs from "node:fs";
import { afterEach, describe, mock, test } from "node:test";
import { Refusal, read, speak, together } from "../../reader/index.js";
import { refuses } from "./refuses.js";

// A client writes a text, and the designer has declared what it may hold
// (docs/reader.md): the bricks "::: name" may name, the modifiers each object
// takes. Each test is one thing a client writes, or a refusal they meet, and
// checks what they see: what the text becomes, or the line told.
const declaration = {
  layouts: {
    image: { kind: "layout" },
    wide: { kind: "layout" },
    strip: { kind: "group" },
    contact: { kind: "block" },
    facts: { kind: "pairs" },
    note: { kind: "box" },
  },
  modifiers: {
    wide: { on: ["image"], layout: true },
    invert: { on: ["image", "strip"], layout: false },
    ratio: { on: ["image", "video"], value: "ratio", layout: false },
  },
};

speak("en");

// The text is its own source: a refusal finds its line in it, no file is read.
const FILE = "content/hello.md";
const reading = (text, more = {}) =>
  read(text, { declaration, where: (at) => ({ file: FILE, at, text }), ...more });
const refusing = (text, message, more = {}) => refuses(() => reading(text, more), { message });

// Every refusal of a text, in the order of the text, one per line, as an
// engine tells them together.
const told = (text, more = {}) => {
  const noted = [];
  reading(text, { ...more, noted });
  return { said: noted.length ? together(noted).message.split("\n") : [] };
};

describe("a client writes the base: CommonMark", () => {
  // The forms md.md names for the base.
  const BASE = [
    ["a heading", "## Le pain", "<h2>Le pain</h2>"],
    [
      "bold and italic",
      "Du **bon** pain *frais*.",
      "<p>Du <strong>bon</strong> pain <em>frais</em>.</p>",
    ],
    [
      "an unordered list",
      "- Une liste\n- de deux",
      "<ul>\n<li>Une liste</li>\n<li>de deux</li>\n</ul>",
    ],
    ["an ordered list", "1. Pétrir\n2. Cuire", "<ol>\n<li>Pétrir</li>\n<li>Cuire</li>\n</ol>"],
    ["a quote", "> Une citation.", "<blockquote>\n<p>Une citation.</p>\n</blockquote>"],
  ];
  for (const [name, text, html] of BASE)
    test(`${name} is read as CommonMark reads it`, () => {
      assert.deepEqual(reading(text), [{ html }]);
    });

  test("an address on several lines stays one paragraph", () => {
    assert.deepEqual(
      reading(
        "Basé sur Genève\n+33 1 23 45 67 89\n[contact@example.org](mailto:contact@example.org)",
      ),
      [
        {
          html: '<p>Basé sur Genève\n+33 1 23 45 67 89\n<a href="mailto:contact@example.org">contact@example.org</a></p>',
        },
      ],
    );
  });

  test("a < or an & typed in a sentence, or in code, is shown as typed", () => {
    assert.deepEqual(reading("`<b>` vaut 3 < 4 & 5."), [
      { html: "<p><code>&lt;b&gt;</code> vaut 3 &lt; 4 &amp; 5.</p>" },
    ]);
  });

  test("a \\ before < writes the sign: <Paris> can be written as it is", () => {
    assert.deepEqual(reading("\\<b> et \\<Paris>"), [
      { html: "<p>&lt;b&gt; et &lt;Paris&gt;</p>" },
    ]);
  });

  test("a page with nothing under its header has no block", () => {
    assert.deepEqual(reading(""), []);
  });

  test("in a code block nothing is looked for: a page can explain the syntax", () => {
    const [block] = reading("```\n::: strip\n![a](a.jpg)\n| a | b |\n| - | - |\n:::\n```");
    assert.match(
      block.html,
      /<code>::: strip\n!\[a\]\(a\.jpg\)\n\| a \| b \|\n\| - \| - \|\n:::\n<\/code>/,
    );
  });
});

describe("a client writes an image", () => {
  test("alone on its line: its alt, its caption as Markdown, its options, in a block of its own", () => {
    const blocks = reading(
      'Un texte.\n\n![Un *pain*](bread.png "Pain au *levain*."){4:5}\n\nLa suite.',
    );
    assert.deepEqual(blocks[0], { html: "<p>Un texte.</p>" });
    assert.deepEqual(blocks[1].image, {
      alt: "Un *pain*",
      src: "bread.png",
      srcRaw: 'bread.png "Pain au *levain*."',
      caption: "Pain au <em>levain</em>.",
      href: undefined,
      mods: "4:5",
    });
    assert.deepEqual(blocks[2], { html: "<p>La suite.</p>" });
  });

  // The reader looks at no extension: telling them apart is the engine's.
  const ADDRESSES = [
    ["a photo", "photo.jpg"],
    ["an SVG", "logo.svg"],
    ["a video's address", "https://vimeo.com/1084537"],
  ];
  for (const [name, src] of ADDRESSES)
    test(`${name} is an image line like any other`, () => {
      const [{ image }] = reading(`![Alt](${src} "Big Buck Bunny")`);
      assert.equal(image.src, src);
      assert.equal(image.caption, "Big Buck Bunny");
    });

  test("its {…} may touch it or follow it after a space", () => {
    for (const line of ["![Un pain](bread.png){4:5 wide}", "![Un pain](bread.png) {4:5 wide}"])
      assert.equal(reading(line)[0].image.mods, "4:5 wide", line);
  });

  test("its caption may stand in the quotes a plain editor types, and hold a straight one then", () => {
    for (const quoted of ['"Le pain"', "“Le pain”", "« Le pain »", "„Le pain“"])
      assert.equal(reading(`![Un pain](bread.png ${quoted})`)[0].image.caption, "Le pain");
    assert.equal(
      reading('![Un pain](bread.png “Le pain dit "bon"”)')[0].image.caption,
      'Le pain dit "bon"',
    );
  });

  test("wrapped in a link, it keeps the address of the link", () => {
    const [{ image }] = reading("[![Un pain](bread.png)](/projects/bread)");
    assert.equal(image.src, "bread.png");
    assert.equal(image.href, "/projects/bread");
  });

  test("inside a sentence it is refused at its line, and so inside a block of text", () => {
    refusing(
      "Un texte.\n\nVoici ![a](a.jpg) en vente.",
      /^content\/hello\.md, line 3: the image !\[a\]\(a\.jpg\) must be alone on its line/,
    );
    refusing(
      "::: contact\nBasé ici\n![a](a.jpg)\n:::",
      /^content\/hello\.md, line 3: the image !\[a\]\(a\.jpg\) must be alone on its line/,
    );
  });

  test("two image lines in a row are refused at the first: a group says how they are laid out", () => {
    refusing(
      "Un texte.\n\n![a](a.jpg)\n![b](b.jpg)",
      /^content\/hello\.md, line 3: 2 images follow each other with no blank line; separate them with a blank line, or put them in a "::: …" group/,
    );
  });
});

describe("a client writes a group of images", () => {
  test("it is a brick holding its images, each read as an image alone is, and its own {…}", () => {
    const [block] = reading(
      "::: strip {invert}\n[![Un pain](bread.png)](/a)\n![Un autre](other.png){4:5}\n:::",
    );
    assert.equal(block.brick, "strip");
    assert.deepEqual(block.modifiers, ["invert"]);
    assert.deepEqual(
      block.images.map(({ image: { src, href, mods } }) => [src, href, mods]),
      [
        ["bread.png", "/a", undefined],
        ["other.png", undefined, "4:5"],
      ],
    );
  });

  test("a line that is no image is refused, naming the group and the line", () => {
    refusing(
      "::: strip\n![a](a.jpg)\nUne légende.\n:::",
      /^content\/hello\.md, line 3: in "::: strip", "Une légende\." is not an image; this group holds images only/,
    );
  });

  test("an option the designer did not declare for a group is refused, listing those she did", () => {
    refusing(
      "::: strip {wide}\n![a](a.jpg)\n:::",
      /^content\/hello\.md, line 1: the option \{wide\} does not exist for this block in this theme\. Possible: \{invert\}/,
    );
  });
});

describe("a client writes a block of lines, or of pairs", () => {
  test("a block of lines: each line is inline Markdown", () => {
    const [block] = reading("::: contact\nBasé sur Genève\n\n[nous écrire](/contact)\n:::");
    assert.equal(block.brick, "contact");
    assert.deepEqual(block.values.lines, [
      { text: "Basé sur Genève" },
      { text: '<a href="/contact">nous écrire</a>' },
    ]);
  });

  test("a block of pairs: each line is cut at its first colon, in the English or the French way", () => {
    const [block] = reading(
      "::: facts\nClient: *Swiss* Rail\nSite: https://example.org: a link\nClient : CFF\n:::",
    );
    assert.deepEqual(block.values.pairs, [
      { label: "Client", value: "<em>Swiss</em> Rail" },
      { label: "Site", value: "https://example.org: a link" },
      { label: "Client", value: "CFF" },
    ]);
  });

  test("a pair with no colon and a space after it is refused, naming the block and the line", () => {
    refusing(
      "::: facts\nClient: CFF\nTime:12h\n:::",
      /^content\/hello\.md, line 3: in "::: facts", "Time:12h" is not a pair; this block holds one "label: value" per line/,
    );
  });

  test("a block between two paragraphs keeps its place", () => {
    const blocks = reading("Avant.\n\n::: contact\nIci\n:::\n\nAprès.");
    assert.deepEqual(
      blocks.map((block) => block.html ?? block.brick),
      ["<p>Avant.</p>", "contact", "<p>Après.</p>"],
    );
  });
});

describe("a client writes a box", () => {
  test("what is between its fences is Markdown, read as the text around it is", () => {
    const [before, note, after] = reading(
      'Before.\n\n::: note\n## A title\n\nOne *paragraph*.\n\n- a list\n\n![A](a.png "Its caption")\n:::\n\nAfter.',
    );
    assert.deepEqual(before, { html: "<p>Before.</p>" });
    assert.equal(note.brick, "note");
    assert.deepEqual(note.blocks[0], {
      html: "<h2>A title</h2>\n<p>One <em>paragraph</em>.</p>\n<ul>\n<li>a list</li>\n</ul>",
    });
    assert.equal(note.blocks[1].image.caption, "Its caption");
    assert.deepEqual(after, { html: "<p>After.</p>" });
  });

  test("a box inside a box is refused, with its line", () => {
    refusing(
      "::: note\nOne.\n\n::: other\nTwo.\n:::\n:::",
      /^content\/hello\.md, line 4: "::: other" opens a block inside "::: note"; a box holds no other/,
    );
  });
});

describe("a client writes what the designer did not declare", () => {
  test('a "::: name" that is none is refused, listing those that are', () => {
    refusing(
      "Un texte.\n\n::: galerie\n![a](a.jpg)\n:::",
      /^content\/hello\.md, line 3: "::: galerie" does not exist\. Possible: strip, contact, facts, note\./,
    );
  });

  test("on a site with no block at all, the refusal says there is none", () => {
    const bare = { layouts: { image: { kind: "layout" } }, modifiers: {} };
    refusing(
      "::: strip\n![a](a.jpg)\n:::",
      /^content\/hello\.md, line 1: "::: strip" does not exist; this site has no "::: …" block\./,
      { declaration: bare },
    );
  });

  test("a block never closed is refused at its opening", () => {
    refusing(
      "Un texte.\n\n::: strip\n![a](a.jpg)\n![b](b.jpg)",
      /^content\/hello\.md, line 3: "::: strip" is never closed; add a ":::" line at its end\./,
    );
  });

  test("HTML is refused at its line, and the message shows how to write the sign", () => {
    refusing(
      'Un texte.\n\n<div class="note">\nUn mot.\n</div>',
      /^content\/hello\.md, line 3: "<div class="note">" is HTML; a text is written in Markdown only\. To write the sign <, put \\ before it: \\</,
    );
  });
});

describe("a text with several mistakes", () => {
  test("tells them all at once, each at its line, in the order of the text", () => {
    const text = "Line<br>two and <b>x</b>.\n\n::: box\nhello\n:::\n\nSee ![a](a.jpg) here.";
    const { said } = told(text);
    assert.equal(said.length, 4);
    assert.match(said[0], /^content\/hello\.md, line 1: "<br>" is HTML/);
    assert.match(said[1], /^content\/hello\.md, line 1: "<b>" is HTML/);
    assert.match(said[2], /^content\/hello\.md, line 3: "::: box" does not exist/);
    assert.match(said[3], /^content\/hello\.md, line 7: the image !\[a\]\(a\.jpg\) must be alone/);
  });

  test("a tag and its closing tag are one mistake; a closing tag alone is one", () => {
    assert.equal(told("A <b>word</b> and an </i> alone.").said.length, 2);
  });

  test("without a list to tell them in, the first one stops the reading", () => {
    refusing("Line<br>two and <b>x</b>.", /^content\/hello\.md, line 1: "<br>" is HTML/);
  });
});

// What an engine turns on is a table, a superscript, a footnote (md2pdf turns
// all three on, md2web none); what it leaves off is refused, never read
// another way.
describe("a client writes a table", () => {
  const TABLE = "| Item | Price |\n| --- | ---: |\n| Bread | 3 |";

  test("where it is taken, it is read as GitHub Flavored Markdown reads it", () => {
    const [{ html }] = reading(TABLE, { extensions: ["table"] });
    assert.match(
      html,
      /^<table>\n<thead>\n<tr>\n<th>Item<\/th>\n<th style="text-align:right">Price<\/th>/,
    );
    assert.match(html, /<td>Bread<\/td>\n<td style="text-align:right">3<\/td>/);
  });

  test("where it is not, it is refused at its line, not shown as lines of pipes", () => {
    refusing(
      `Un texte.\n\n${TABLE}`,
      /^content\/hello\.md, line 3: "\| Item \| Price \|" opens a table; this site does not take tables\./,
    );
  });
});

describe("a client writes a superscript", () => {
  test("where it is taken, ^…^ is a <sup>, and a lone ^ stays a sign", () => {
    assert.deepEqual(reading("m^2^ and 2^10 or 3 ^ 4 ^ 5", { extensions: ["superscript"] }), [
      { html: "<p>m<sup>2</sup> and 2^10 or 3 ^ 4 ^ 5</p>" },
    ]);
  });

  test("where it is not, it is refused at its line", () => {
    refusing(
      "Un texte.\n\nm^2^ en tout.",
      /^content\/hello\.md, line 3: "\^2\^" is a superscript; this site does not take superscripts\./,
    );
  });

  test("a pattern such as ^[a-z] is no note: it stays as written", () => {
    for (const extensions of [[], ["table", { footnote: "call" }, "superscript"]])
      assert.deepEqual(reading("the pattern ^[a-z] and ^[0-9]", { extensions }), [
        { html: "<p>the pattern ^[a-z] and ^[0-9]</p>" },
      ]);
  });
});

describe("a client writes a footnote", () => {
  const NOTED = "A claim[^1] here.\n\n[^1]: Its *source*.";
  const END = ["footnote"];
  const CALL = [{ footnote: "call" }];

  test("where it is not taken, it is refused at its line", () => {
    refusing(
      NOTED,
      /^content\/hello\.md, line 1: "\[\^1\]" is a footnote; this site does not take footnotes\./,
    );
  });

  describe("at the end of the text", () => {
    test("each call is numbered in order, its note listed at the end", () => {
      const [{ html }] = reading("B[^b] and A[^a].\n\n[^a]: Note a.\n[^b]: Note b.", {
        extensions: END,
      });
      assert.match(
        html,
        /^<p>B<sup class="footnote-ref"><a href="#fn1" id="fnref1">\[1\]<\/a><\/sup> and A<sup class="footnote-ref"><a href="#fn2"/,
      );
      assert.match(
        html,
        /<hr class="footnotes-sep">\n<section class="footnotes">\n<ol class="footnotes-list">/,
      );
      assert.match(
        html,
        /<li id="fn1" class="footnote-item"><p>Note b\. <a href="#fnref1" class="footnote-backref">/,
      );
      assert.match(html, /<li id="fn2" class="footnote-item"><p>Note a\. <a href="#fnref2"/);
    });

    test("a note may hold several paragraphs, a list, the call of another note", () => {
      const [{ html }] = reading(
        "A[^1].\n\n[^1]: One,[^2]\n\n    - two\n    - three\n\n[^2]: Inner.",
        {
          extensions: END,
        },
      );
      assert.match(
        html,
        /<li id="fn1" class="footnote-item"><p>One,<sup class="footnote-ref"><a href="#fn2"/,
      );
      assert.match(html, /<ul>\n<li>two<\/li>/);
    });

    test("a note called twice is one note, with a link back to each call", () => {
      const [{ html }] = reading("A[^1] and B[^1].\n\n[^1]: Same.", { extensions: END });
      assert.match(html, /id="fnref1"/);
      assert.match(html, /id="fnref1:1"/);
      assert.equal(html.match(/<li id="fn1"/g)?.length, 1);
    });

    test("a note is the whole text's: called before a block, written after it", () => {
      const text = "A[^1].\n\n::: contact\nx\n:::\n\nB.\n\n[^1]: One.";
      const [first, , second] = reading(text, { extensions: END }).map((block) => block.html);
      assert.match(first, /id="fnref1"[\s\S]*<li id="fn1"[\s\S]*One\./);
      assert.doesNotMatch(second, /footnote/);
    });

    test("a note written twice is refused at its line", () => {
      const { said } = told("A[^1].\n\n[^1]: One.\n\n[^1]: Two.", { extensions: END });
      assert.match(
        said[0],
        /^content\/hello\.md, line 3: the note "\[\^1\]: …" is written twice; keep one/,
      );
    });
  });

  describe("at its call", () => {
    test("each note's text stands at its call, in a span, whatever the order it is written in", () => {
      assert.deepEqual(
        reading("B[^b] and A[^a].\n\n[^a]: Note a\n    wraps.\n[^b]: Note *b*.", {
          extensions: CALL,
        }),
        [
          {
            html: '<p>B<span class="footnote">Note <em>b</em>.</span> and A<span class="footnote">Note a\nwraps.</span>.</p>',
          },
        ],
      );
    });

    test("a note called twice is written at each call", () => {
      const [{ html }] = reading("A[^1] and B[^1].\n\n[^1]: Same.", { extensions: CALL });
      assert.equal(html.match(/<span class="footnote">Same\.<\/span>/g)?.length, 2);
    });

    test("a note called in a box and written at the end of the text is at its call", () => {
      const noted = [];
      const [note] = reading("::: note\nA claim[^1].\n:::\n\nMore.\n\n[^1]: Its source.", {
        extensions: CALL,
        noted,
      });
      assert.deepEqual(noted, []);
      assert.equal(note.blocks[0].html, '<p>A claim<span class="footnote">Its source.</span>.</p>');
    });

    // A note stands at its call as one paragraph: the forms the docs name.
    const TOO_LONG = [
      ["several paragraphs", "A[^1].\n\n[^1]: One.\n\n    Two."],
      ["a list", "A[^1].\n\n[^1]:\n    - one\n    - two"],
    ];
    for (const [name, text] of TOO_LONG)
      test(`a note of ${name} is refused there, at its line`, () => {
        refusing(
          text,
          /^content\/hello\.md, line 3: the note "\[\^1\]" holds more than a paragraph of text; a note stands at its call as one paragraph/,
          { extensions: CALL },
        );
      });
  });

  describe("in either place", () => {
    const PLACES = [
      ["at the end", END],
      ["at its call", CALL],
    ];

    test("a call with no note is refused at its line", () => {
      for (const [, extensions] of PLACES)
        refusing(
          "Un texte.\n\nA[^1] here.",
          /^content\/hello\.md, line 3: "\[\^1\]" calls a note that is nowhere; add a line "\[\^1\]: …"/,
          { extensions },
        );
    });

    test("a note no call names is refused at its line", () => {
      for (const [, extensions] of PLACES)
        refusing(
          "Un texte.\n\nA claim.\n\n[^1]: Alone.",
          /^content\/hello\.md, line 5: the note "\[\^1\]: …" is called nowhere; write "\[\^1\]" in the text/,
          { extensions },
        );
    });

    test("a \\ writes the signs themselves", () => {
      for (const extensions of [CALL, END, []])
        assert.deepEqual(reading("write \\[^1] as it is", { extensions }), [
          { html: "<p>write [^1] as it is</p>" },
        ]);
    });
  });

  test("with a table and a superscript, all three are read in one text", () => {
    const text = "| Item | Price |\n| --- | ---: |\n| Bread | 3 |\n\nm^2^[^1].\n\n[^1]: Note.";
    const [{ html }] = reading(text, {
      extensions: ["table", { footnote: "call" }, "superscript"],
    });
    assert.match(
      html,
      /^<table>[\s\S]*<\/table>\n<p>m<sup>2<\/sup><span class="footnote">Note\.<\/span>\.<\/p>$/,
    );
  });
});

// What an engine takes of CommonMark's six levels is its choice (md.md says
// three; md2web takes every level, md2pdf the ones its template styles): a
// heading deeper than the deepest it takes is refused, never read as a
// shallower one.
describe("a client writes a heading", () => {
  const SIX = "# One\n\n## Two\n\n### Three\n\n#### Four\n\n##### Five\n\n###### Six";

  test("where no limit is set, the six levels are taken", () => {
    const [{ html }] = reading(SIX);
    assert.deepEqual(
      [...html.matchAll(/<h(\d)>/g)].map(([, level]) => level),
      ["1", "2", "3", "4", "5", "6"],
    );
  });

  test("a heading at the deepest level taken is read, and so are the shallower ones", () => {
    assert.deepEqual(reading("# One\n\n## Two\n\n### Three", { headings: 3 }), [
      { html: "<h1>One</h1>\n<h2>Two</h2>\n<h3>Three</h3>" },
    ]);
  });

  test("a deeper one is refused at its line, with the deepest taken", () => {
    refusing(
      "Intro.\n\n#### Four",
      /^content\/hello\.md, line 3: a heading of level 4 \(####\) is not in this theme; its headings go down to level 3 \(###\)\. Write this one at level 3 at most, or as a plain paragraph\./,
      { headings: 3 },
    );
  });

  test("so is one underlined with dashes", () => {
    refusing(
      "Intro.\n\nTitle\n-----",
      /^content\/hello\.md, line 3: a heading of level 2 \(##\) is not in this theme; its headings go down to level 1 \(#\)/,
      { headings: 1 },
    );
  });

  test("a # in code, or in the middle of a line, is no heading", () => {
    const text = "```\n#### code\n```\n\n    #### indented code\n\n####x\n\nA #### in a line.";
    assert.equal(reading(text, { headings: 1 }).length, 1);
  });
});

describe("a designer declares to the reader what a text may take", () => {
  // Her mistake is not a client's: an Error, not a Refusal.
  const engines = (/** @type {Error} */ error) =>
    error.name === "Error" && !(error instanceof Refusal);

  test("an extension that does not exist is her mistake, naming those that do", () => {
    assert.throws(
      () => reading("x", { extensions: ["tables"] }),
      (/** @type {Error} */ error) =>
        engines(error) &&
        /no extension "tables", only table, footnote, superscript/.test(error.message),
    );
  });

  test("a deepest heading that is no level from 1 to 6 is her mistake too", () => {
    for (const headings of [0, 7, "3"])
      assert.throws(
        () => reading("x", { headings }),
        (/** @type {Error} */ error) =>
          engines(error) &&
          /headings is the deepest level taken, an integer from 1 to 6/.test(error.message),
        JSON.stringify(headings),
      );
  });
});

// What would let a text put HTML or script in a page, or reach a file outside
// the site: one test per harm.
describe("what a text cannot do to the page", () => {
  afterEach(() => mock.restoreAll());

  test("write HTML or a script, by any door: a paragraph, a caption, a block's line, a pair, a box, a note", () => {
    const SCRIPT = "<script>alert(1)</script>";
    /** @type {[door: string, text: string, more: Record<string, any>][]} */
    const DOORS = [
      ["a paragraph", `Un ${SCRIPT} mot.`, {}],
      ["a comment", `<!-- ${SCRIPT} -->`, {}],
      ["an attribute", "Un <img src=x onerror=alert(1)>", {}],
      ["a caption", `![a](a.jpg "${SCRIPT}")`, {}],
      ["a block's line", `::: contact\n${SCRIPT}\n:::`, {}],
      ["a pair", "::: facts\nSite: <img src=x onerror=alert(1)>\n:::", {}],
      ["a box", `::: note\n${SCRIPT}\n:::`, {}],
      [
        "a note at the end",
        "A[^1].\n\n[^1]: Un <img src=x onerror=alert(1)> mot.",
        { extensions: ["footnote"] },
      ],
      [
        "a note at its call",
        "A[^1].\n\n[^1]: Un <img src=x onerror=alert(1)> mot.",
        { extensions: [{ footnote: "call" }] },
      ],
    ];
    for (const [door, text, more] of DOORS)
      assert.throws(
        () => reading(text, more),
        { name: "Error", message: /^content\/hello\.md, line \d: ".*" is HTML/ },
        door,
      );
  });

  test("make a link that runs a script: javascript:, vbscript:, data: and file: stay text", () => {
    for (const address of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "&#x6A;avascript:alert(1)",
      "vbscript:x",
      "data:text/html;base64,AAA",
      "file:///etc/passwd",
    ])
      assert.doesNotMatch(reading(`[x](${address})`)[0].html, /<a /, address);
  });

  test("open an attribute with a quote in a link's title or address", () => {
    const [{ html }] = reading('[x](a "t\\" onclick=\\"alert(1)") and [y](<a" onclick="y>)');
    assert.doesNotMatch(html, /"\s*onclick=/);
    assert.equal(html.match(/<a /g)?.length, 2);
  });

  test("bring a style or a class of its own through an option: only the words declared are taken", () => {
    refusing(
      "::: strip {invert;color:red}\n![a](a.jpg)\n:::",
      /^content\/hello\.md, line 1: the option \{invert;color:red\} does not exist/,
    );
  });

  test("make the reader open a file: an image named outside the site is read as written, nothing more", () => {
    const opened = [
      mock.method(fs, "existsSync"),
      mock.method(fs, "readFileSync"),
      mock.method(fs, "statSync"),
      mock.method(fs, "openSync"),
      mock.method(fs, "readdirSync"),
    ];
    const [{ image }] = reading("![](../../../../etc/passwd)");
    assert.equal(image.src, "../../../../etc/passwd");
    assert.deepEqual(
      opened.map((spy) => spy.mock.callCount()),
      [0, 0, 0, 0, 0],
    );
  });
});

// A link is the engine's to say (a page's address in the language read, a dead
// one refused): the reader hands over every one, wherever a client writes it.
describe("a client writes a link to a page", () => {
  const CALL = [{ footnote: "call" }];
  /** @type {[place: string, written: (href: string) => string, extensions: any[]][]} */
  const PLACES = [
    ["a sentence", (href) => `Voir [le pain](${href}).`, []],
    ["a list", (href) => `- [le pain](${href})`, []],
    ["a quote", (href) => `> [le pain](${href})`, []],
    ["a heading", (href) => `## [le pain](${href})`, []],
    ["an image", (href) => `[![Un pain](bread.png)](${href})`, []],
    ["a group's image", (href) => `::: strip\n[![Un pain](bread.png)](${href})\n:::`, []],
    ["a block's line", (href) => `::: contact\n[le pain](${href})\n:::`, []],
    ["a pair's value", (href) => `::: facts\nSite: [le pain](${href})\n:::`, []],
    ["a box", (href) => `::: note\n[le pain](${href})\n:::`, []],
    ["a note", (href) => `A[^1].\n\n[^1]: See [it](${href}).`, CALL],
  ];
  const link = (/** @type {string} */ href) => {
    if (href === "/projects/gone.md") throw new Error("this page is not there");
    return href.replace(/\.md$/, "");
  };

  for (const [place, written, extensions] of PLACES)
    test(`in ${place}, the engine rewrites it, or refuses a dead one`, () => {
      const blocks = JSON.stringify(reading(written("/projects/bread.md"), { link, extensions }));
      assert.match(blocks, /\/projects\/bread[\\"]/);
      assert.doesNotMatch(blocks, /\.md/);
      assert.throws(
        () => reading(written("/projects/gone.md"), { link, extensions }),
        /this page is not there/,
      );
    });

  test("with no engine to say, it leads where it is written", () => {
    assert.match(reading("Voir [le pain](bread.md).")[0].html, /href="bread\.md"/);
  });
});
