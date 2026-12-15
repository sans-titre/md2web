# The reader: one Markdown, read by the same code

`md.md` makes one Markdown for the whole ecosystem: a CommonMark base, the
engine's `:::` and `{…}` layer on top, everything not declared refused with
a sentence the client understands. md2web and md2pdf read it with
the same code: `reader/`, written here only, held by every site and by
md2pdf as a git subtree, as `engine/` is
([architecture.md](architecture.md), "How a site gets the engine").

## What it does, what it leaves

The reader takes a text and a declaration and gives back blocks, or
refusals. It touches no file: it reads what an image line says and never
looks for the image. Preparing what a block names (an image for a screen,
the same image for paper) is each engine's, once the text is read. The cut is
inside Read, the build keeps its four steps.

| The reader's | md2web's (`engine/`) |
| --- | --- |
| CommonMark, through markdown-it (`reader/vendor/`) | the images and videos named, listed after reading, prepared in one pass (AVIF, facade), their URLs |
| the extensions an engine turns on (table, footnote, superscript), the others refused | which it turns on: none |
| the deepest heading an engine takes, a deeper one refused | which it takes: every level |
| a header's `key: value` lines: unknown, twice, empty, not closed; the types a field may have, and a `date` read | what a field's type makes of a value that needs the site (`text` translated, `image`, `entries`), slugs |
| `::: name` … `:::`: a group of images, a block of lines, a block of pairs | the `+++ xx` languages of a text |
| `{…}` modifiers, checked against the declaration, and their value shapes | links to a page of the site (`/projects/x`, `.md` dropped) |
| an image's line `![alt](src "caption"){mods}`, maybe a link, read not prepared | the year handed to the blocks; the alt list |
| HTML refused, an image inside a sentence refused | reading `brick.json` into a declaration |
| code blocks, where none of the above is looked for | |
| the class names a stylesheet's selectors name | which files make a theme's stylesheet, and what its words become |
| a language's typography: its quotes and apostrophes, French's non-breaking spaces | each text's language: its page's, the first language's for an untranslated one |
| the refusals, their catalog, the line they point to | the engine's own messages (preview, send, copy…) |

## Its interface

Everything is reached through `reader/index.js`.

- **`read(text, options)`** → blocks, in order. `options`:
  - `declaration`: `{ layouts: { name: { kind } }, modifiers: { name: { on,
    value?, layout } } }`, the kinds `layout`, `group`, `block`, `pairs`, `box`.
    md2web builds it from `theme/bricks/` and the classes its CSS names,
    md2pdf from its template.
  - `where(at)`: where a refusal points, `{ file, at, block, text }`, `at`
    being what was written. `text` is optional: the source itself, for a text
    that is no file (one pasted into an interface); the line is then found in
    it and the disk is not touched. md2web gives none and its files are read
    as before. Like `at` and `block`, `text` only finds the line: it is not
    told as data.
  - `link(href, at)`: the engine's hook for each link's address, an image's
    link included; the address as written when there is none. An address is
    no file: the reader may ask.
  - `extensions`: what the engine turns on, from a closed set (see
    "Extensions" below); none by default.
  - `headings`: the deepest level of heading the engine takes, an integer from
    1 to 6; none, CommonMark's six. A deeper one, `####` or underlined, in a
    `:::` box too, is refused with its line, as an extension left off is,
    never read as a shallower one. Anything but an integer from 1 to 6 is the
    engine's mistake, an `Error`. It is for an engine whose template styles
    only some levels, where a heading it does not name would print unstyled
    (md2pdf's). md2web sets none: its engine forbids no level
    ([syntax.md](syntax.md), K).
  - `lang`: the text's language, a tag (`fr`, `fr-CA`), whose typography
    the text is set in: the client types spaces as any keyboard does, or
    none, and the reader writes the non-breaking ones, as LaTeX's
    babel-french and SPIP do. In French, a narrow one (U+202F) before
    `; ! ?` and inside « », a full one (U+00A0) before `:` and between a
    number and its unit (`12 kg`, `15 %`, from a closed list); none before
    `; ! ?` in Canadian French. A mark between two characters (`12:30`,
    `https://`) is no punctuation, and code is never touched. Quotes and
    apostrophes are set too, paired by markdown-it's smartquotes as Pandoc's
    smart extension pairs them: an apostrophe is ’, quotes are the
    language's (`“…”` in English, `«…»` in French, Italian and Spanish,
    `„…“` in German, `«…»` in Swiss German, `de-CH`), its single ones inside
    them. An apostrophe opening a word (`'90s`) stays straight: nothing says
    it opens no quote. Another language, or none, leaves the text as typed.
    `typeset(text, lang)` does the same to a line that is no Markdown, an
    engine's own text, a header's value.
  - `noted`: a list, as `header()` takes one. Each refusal is added to it
    and the reading goes on, so a text tells every one at once: each piece
    (a stretch of prose, a `:::` block) is read on its own, and inside a
    stretch every check (HTML, an image in a sentence, an extension, a note)
    adds its own; `<b>x</b>` is one refusal. The engine throws
    `together(noted)`, which tells them in the order of the text: file by
    file as they came, the one about a whole file first, then line by line, a
    sentence said twice kept once. Without it, the first refusal is thrown,
    as md2web reads. unified's vfile and markdownlint collect a file's messages the
    same way.

  A block is one of:
  - `{ html }`: what CommonMark wrote.
  - `{ image, lead, inGroup }`: an image alone on its line, what was read:
    `image` is `{ alt, src, srcRaw, caption, href, mods }`, the caption already
    inline HTML, `href` the link around it, `mods` what was between the braces,
    unchecked. `lead`: the text opens on it. The reader does not tell a video's
    address from a file's.
  - `{ brick, images, values, modifiers }`: a group, `images` each an
    `{ image, lead, inGroup }`, `values` the fence's own `class` and `style`.
  - `{ brick, values, modifiers }`: a block of text (`values.lines`, each
    `{ text }`) or of pairs (`values.pairs`, each `{ label, value }`), the
    fence's `class` and `style` beside them.
  - `{ brick, blocks, values, modifiers }`: a box, what is between its fences
    read as Markdown, as the text around it is (paragraphs, headings, lists,
    tables, images, notes, the text's own notes among them): `blocks` as
    `read` gives them. A box holds no other box, refused with its line. md2pdf
    declares its boxes; md2web makes one of each class its CSS names that no
    brick takes ([bricks.md](bricks.md), "The CSS is the declaration").
- **`inline(text, options)`**, **`plain(text, options)`**: a line as CommonMark
  reads it inside a paragraph, as HTML or as plain text (an alt). They take
  the same `options` as `read`.
- **`modifiers(mods, declaration, here, object, refusal?)`**: what an object's
  `{…}` makes of it, `{ layout, classes, style }`; `refusal` names the one for
  a word it does not take (`image-modifier` by default). An engine that takes
  fewer words than an image (md2web's thumbnails, which take no layout) hands
  it a declaration without them. `modifierWords` gives the words one by one;
  `VALUE_SHAPES` are the shapes a value may take (`{4:5}`, `{8%}`).
- **`classesIn(css)`** (`reader/styled.js`) → the class names the selectors of
  a stylesheet's text name, once each. The CSS is the designer's declaration
  of what a client may write beyond the base, so there is nothing to write
  beside it that could disagree with it: md2web accepts `{right}` and
  `::: hours` if its CSS names `.right` and `.hours`. It reads by pattern, no
  parser, as md2pdf reads a template's stylesheet: comments and strings are
  blanked, the text before each `{` is a selector (an at-rule's own words,
  `@media` or `@page`, and a declaration are none), and a name counts
  wherever it stands in one (`.box .hours`, `a:not(.hours)`), as a whole word:
  `.hours-note` is no `.hours`, an attribute selector's value and a decimal
  (`12.5%`) are no class. Which files make the stylesheet is each engine's:
  the reader reads text and touches no file.
- **`header(text, file, keys, noted)`** → `{ meta, body, written }`: the
  `--- … ---` lines, each checked on its own, every refusal added to `noted`.
- **`FIELD_TYPES`**, **`readYear(value, file)`** (`reader/fields.js`): the
  types a field may have, which md2web's bricks and md2pdf's templates
  declare their fields with, and a `date` read (`2026`, `2026-01`) into
  `{ year, date }`, refused otherwise. A type whose value needs a site (an
  image prepared, an entry found) is read by md2web.
- **The refusals** (`reader/refusal.js`): `refuse`, `together`, `noting`,
  `telling`, `Refusal`, `speak(lang)`, `namesFrom(root)`. A sentence is
  looked for in `reader/messages/<lang>.json`, then in each folder an
  engine adds (`useMessages`, read from the disk), then in English. md2web
  speaks the site's first language, md2pdf the system's. A language of the
  reader's own is a file there and an import in `reader/refusal.js`.
- **Each engine's words**: the reader's sentences speak of a theme, a site
  and a page, which are md2web's, where md2pdf has a template and a document.
  The words are held apart from the sentences, as Mozilla Fluent's terms are
  (`-brand-name`, written once, used by every message): a catalog has a
  `words` entry, `{ "this_theme": "this theme", "this_site": "this site",
  "this_page": "this page" }`, and a sentence uses one as any hole,
  `{{this_theme}}`. `say` fills the words before the values, so they are
  never in what is told as data. An engine gives its own `words` in its
  catalog folder (`useMessages`), and they win over the reader's, word by
  word, as an application's translations win over a library's (Django's
  `LOCALE_PATHS`, Rails's load path); as for a sentence, a language is looked
  for in every folder before English is. The reader's own words are md2web's,
  so md2web gives none and its sentences say what they always said. A word
  carries its determiner ("this theme", « ce thème »), so a language whose
  words agree in gender writes the whole group: no article is built from a
  word.
- **For an engine that writes the text again**: `codeLines`, `outsideCode`
  (which lines are code), `FENCE_LINE`, `QUOTED`, `unquote`.

## Extensions, turned on by each engine

What CommonMark leaves open stays closed, unless an engine turns it on.
`options.extensions` of `read`, `inline` and `plain` is a list of names from
a closed set the reader knows, each borrowed from an existing flavour, never
invented:

| Name | Syntax | Borrowed from | Read by |
| --- | --- | --- | --- |
| `table` | a GFM table | GitHub Flavored Markdown | markdown-it's own `table` rule |
| `footnote` | `[^1]` and `[^1]: …` | PHP Markdown Extra, Pandoc, GFM | `markdown-it-footnote`, vendored |
| `superscript` | `^…^` | Pandoc | `markdown-it-sup`, vendored |

A name outside the set, a place a footnote cannot go, an option on the other
two, a name given twice: the engine's mistake, an `Error`, not a refusal.
md2web turns none on; md2pdf turns all three on, in one place of its code.

**Off is refused.** What an engine does not turn on, it refuses, never reads
another way. A text is always parsed with every extension of the set, and the
tokens of each one the engine left off are refused, with the line, as HTML
is: a table in an md2web text is refused rather than shown as lines of
pipes. So one markdown-it serves every engine: the engine's set decides what
is refused and where a note goes, never how a text is parsed. A backslash
writes the signs themselves (`\[^1]`, `\^`).

**Footnotes, two places.** `{ footnote: "end" }`, or `"footnote"` alone, is a
numbered list at the end of the text, as `markdown-it-footnote` writes it
(the web's way). `{ footnote: "call" }` is each note's text at its call,
`<span class="footnote">…</span>`, the way print places them (LaTeX's
`\footnote{…}`, WeasyPrint's `float: footnote`). At its call a note is one
paragraph of inline text, as a `:::` block's line is: a note of several
paragraphs, a list, a quote, code or the call of another note is refused
there, with a sentence that says so. A note called twice is written at each
call. In both places a call with no note, and a note no call names, is
refused.

A note is the whole text's, as Pandoc and PHP Markdown Extra read it: called
in one stretch between two `:::` blocks and written in another, at the end of
the text as is the custom, it is found. The notes are taken out of the
stretches and handed to each; a note written twice is refused, and a note no
call of the whole text names. At the end, a note's list closes the stretch
that calls it, with ids of its own, so none is twice in a page. A call inside
a `:::` block's line is no stretch's, and finds no note. Pandoc's inline note, `^[…]`, is
left out: a note has one syntax, and a pattern such as `^[a-z]` stays text.

## What an engine does with the images

The reader hands over images as they were written, so that each engine
prepares them its own way and every refusal can be told at once. md2web lists
what each text names while it reads it (its images, its videos, its header's
thumbnail), and once every text is read prepares the whole list in one pass:
the file found, cut, put under `/medias/`, each block then filled with its
brick and values. A refusal there (a file missing, a video in a group that
takes none) is noted and the pass goes on, so a text with three missing
images says the three, as a header's lines are told. Astro does the same: it collects every
image a build uses and optimizes them together at the end.

## Where its edge is

The reader never imports from `engine/`, and touches the file system only to
read the catalogs an engine adds and the line a refusal points to, when the
engine gave no `text`; a test pins both. Its own catalogs are imported as JSON modules, not read from its folder,
so that a bundler carries them: an engine compiled into one file has no folder
beside it.
Behaviour does not move when a text is read through it: the snapshot of
Quattro stays the same, byte for byte, and every refusal says what it said.
`engine/lib/markdown.js` keeps what is md2web's (the layouts and the
preparation of an image, the links, the year of a block, `imageKey`,
`isBlock`, `escapeAttr`) and calls the reader; `engine/lib/refusal.js` adds
`engine/messages/` to the reader's catalogs and hands on its functions, so
the engine's modules keep importing it. Comparable tools hook the same way:
markdown-it's renderer rules, unified's plugins over a syntax tree.
