# What a client writes

What a text of `content/` may hold, as the engine reads it
(`engine/lib/source.js`, `i18n.js`, `markdown.js`, and `reader/`, the shared
reader) and the three sites write it (Quattro, Linden, BL). Section 1 is what a client writes; section 2, the
ambiguities the syntax had before it was frozen; section 3, the decisions
that froze it, which the engine follows; section 4, the folder of an object
or a modifier. What is built for designers on top of it (the client's
sheet) starts from here.

## 1. What a client writes today

### A file

One `.md` file is one page. Its file name is its address in the first
language (`night-lines.md` → `/projects/night-lines`). A folder's page is
the file of its name beside it (`projects.md` beside `projects/`); the home's
is named in the site's first language, a word its client reads:
`accueil.md` in French, `home.md` in English, `startseite.md` in German. A
file whose name starts with `_` is a draft: a preview builds it (its address
the name after the `_`) and lists it, a send leaves it out and refuses a
link to it.

One file is no page: `content/site.md`, the client's words for the whole
site, a header alone: the site's name, who makes it, what they do, where,
its description, its footer, the introduction of `llms.txt`.

```
---
title: Studio Quattro
title_de: Studio Quattro
tagline: Graphic design in four languages
tagline_de: Grafikdesign in vier Sprachen
footer: Studio Quattro © 2026
footer_de: Studio Quattro © 2026
---
```

Its lines follow the rules of every header, below; `title`, `author`,
`tagline` and `city` are required, a text under the header is refused.
It may also replace a word the theme writes itself (`theme.json`,
`"words"`): `projects: Our work`, `projects_de: Unsere Arbeit`. A name the
theme does not have is refused, listing those it has.

Two more lines name pages, in the order they are shown, and are not
translated: `navigation: gallery, about, contact` for the nav, and
`footerNavigation: legal-notice` for the links after the footer's text. A name
is a file of `content/` without `.md`, or a folder; the link says that page's
title, in the page's language. A page `navigation` leaves out is still a page,
with its address, in the sitemap and `llms.txt`. Without `navigation`, the nav
holds every page but the home, by the names of their files; without
`footerNavigation`, the footer has no links. The home is linked by the site's
name, and is no name. A name that is no page is refused, at its line, listing
the names that are.

### The header

```
---
title: Night Lines
title_de: Nachtlinien
slug_de: nachtlinien
year: 2024
thumbnail: night-lines.jpg {invert 8%}
people: claire-dubois, anna-berger
---
```

- One `key: value` per line, and not YAML: the value is text, as written,
  quotes included; its field's type says how it is read, and a `text` is set
  in its language's typography, as the text under the header is, and shown as
  text: a `<` or a `&` is that character, never HTML. The keys are the
  ones the page's brick declares (`brick.json`), and only those: any other
  line is refused with the form a line takes, so is a key given twice or
  left empty. Every declared key is required.
- A `text` field is translated by a suffix: `title` in the first language,
  `title_de`… in the others. A missing one shows the first language's in a
  preview, which lists it; a send refuses it.
- `slug_xx`: the page's address in each other language, on any page but the
  home; with none, the first language's.
- A `date`: `2026` or `2026-01`. An `image`: a file beside the text, maybe
  followed by `{…}` (the theme's modifiers of an image, no layout). An
  `entries`: file names of another folder, without `.md`, comma-separated.

### The text, per language

The text under the header is in the first language, up to a line `+++ de`;
each `+++ xx` line opens the text in `xx`, except inside a code block, where it
is text. A language with no block shows the first's text in a preview, which
lists it; a send refuses it.

### Inside a text

- **CommonMark**: headings, paragraphs, lists, quotes, code, emphasis, links.
  HTML is refused (`\<` writes the sign), and so are a table, a footnote
  (`[^1]`) and a superscript (`^…^`), which the reader offers to an engine
  that turns them on and md2web does not ([reader](reader.md)). A page has
  one main title at most, its `<h1>`: under a header's title, a text's
  headings start at `##`; a `#` there is refused at its line. Two from the
  theme are the theme's error.
- **An image** stands alone on its line, never inside a sentence:
  `![alt](file.jpg "caption"){4:5 8% wide invert}`. The brackets are the alt
  (required), the quotes the caption: straight, or those a plain editor types
  (`“ ”`, `« »`, `„ “`). The braces follow, glued or after a space, their
  words split by spaces or commas: the theme's modifiers
  of an image: by name (`invert`), by a value's shape (`4:5`, `8%`), at most
  one layout (`wide`), or a class its CSS names (`right`, for a selector
  `.right`). It may be wrapped in a link:
  `[![alt](file.jpg)](/projects/x)`. Two image lines in a row without a fence
  are refused.
- **A video** is an image whose address is a video's
  (`![](https://vimeo.com/1084537 "caption")`): the theme's modifiers of a
  video, no layout, no link.
- **A fence**, `::: name` … `:::`, names one of the theme's bricks, or a class
  its CSS names, maybe with its modifiers (`::: carousel {invert}`); inside a
  code block it is text. What it holds depends on that brick's kind:
  - a group: image lines only (`::: carousel`);
  - a block of lines: each line inline Markdown;
  - a block of pairs: `label: value` lines, cut at the first `: ` (or ` : `)
    (`::: facts`, `::: colophon`);
  - a block of Markdown, for a name no brick has (`::: hours`, for a selector
    `.hours`): paragraphs, lists, headings and images, written in a
    `<div class="hours">`. It takes no `{…}` and holds no other block.
- **A link to a page** names its file's place in `content/`, from the top,
  which is also its address in the first language:
  `[Night Lines](/projects/night-lines)`, or with the file's `.md`. The engine
  rewrites it to the language it is read in, and refuses a dead one. A link
  written from the page it is on (`[x](night-lines)`) is refused, with the
  form it takes; one with a scheme (`https:`, `mailto:`) or an `#anchor`
  leads where it says.

## 2. What is ambiguous

1. **The header looks like YAML and is not.** Quotes stay in the value
   (`title: "Home"` shows the quotes), a `#` is not a comment, a value holds
   one line, a YAML list (`- anna`) is refused as an unknown key, a number
   becomes a number. The rule is nowhere stated, and a client cannot guess
   it.
2. **Two ways to translate.** The header translates by suffix (`title_de`),
   the text by blocks (`+++ de`). The first language has no `+++` line of its
   own.
3. **A missing translation is silent.** `content/home.md` has no `title_it`:
   the Italian home is titled "Home", and nothing says so. Same for a missing
   `+++ it` block.
4. **Slugs repeated.** Every page but the home gives `slug_xx` for every other
   language, even when it is the same word (`anna-berger` three times).
5. **`{…}` glued or spaced.** In a text it must touch the image,
   `…){4:5}`: `…) {4:5}` is read as an image inside a sentence, and refused
   with that message, which misleads. In the header it is spaced,
   `night-lines.jpg {invert}`.
6. **One namespace in the braces.** The engine's words (`4:5`, `8%`) and the
   theme's (`wide`, `invert`) sit side by side, separated by spaces or
   commas; which is which is known only from the theme.
7. **Alt and caption.** Brackets for the alt, quotes for the caption: both
   say something about the image, and a caption cannot hold a `"`.
8. **One fence for three kinds.** `::: name` opens a group, a block of lines
   or a block of pairs: the kind is the theme's, the client cannot tell from
   the text. A fence takes no modifier (`::: carousel {wide}`), does not nest,
   and holds no block Markdown (no list inside a block). A pair's label cannot
   hold `: `.
9. **Two ways to name a page.** In the header, an entry by its file name
   (`people: anna-berger`); in a text, a page by its address
   (`/people/anna-berger`). Renaming a file changes both, differently. A
   relative link (`[x](night-lines)`) is not checked at all, and breaks in
   the other languages.
10. **Lines read before Markdown.** `+++ xx` and `:::` are found line by
    line, before CommonMark: inside a code block they still split the
    languages or open a fence. `+++` is also Hugo's TOML header.
11. **Headings.** CommonMark gives six levels; `md.md` says three. A `#` in a
    text makes a second `<h1>` beside the page's title.

## 3. What is frozen

Each point was a proposal, decided one by one. The client weighed is the one
of `md2web.md`: not a programmer, who learns Markdown in a few hours and
writes in the plain text editor of their system.

| # | Question | Decision |
|---|---|---|
| A | The header's language | **Decided.** Not YAML: one rule, `key: value` on one line. The value is text, quotes included, a `text` set in its language's typography; nothing is guessed, the field's type (date, image…) says how it is read. Anything else is refused with a message that shows a correct line. |
| B | Translating the header | **Decided.** All the languages of a page stay in one file: one file per language would multiply the files of the tree the client opens, which `md2web.md` makes the site's structure, and spread a page over several places. The header keeps `key_xx`: one line per value, what a form maps to one field. |
| C | Translating the text | **Decided.** Keep `+++ xx`. Inside a code block it is text shown as written, so a page can explain the syntax. |
| D | A missing translation | **Decided.** A send is refused while a translation is missing, a field (`title_it`) or a text (`+++ it`), in plain words: *Night Lines: the Italian text is missing.* A preview builds anyway, the first language in place of what is missing, and says so beside the pages, never on them (an unknown designer's layout must not break, and a preview shows the page as it will be): a list in plain words after each preview, in the client's language (`engine/messages/`), each line naming the page, its file and what is missing, and the same list readable by an interface. The engine never writes into the client's files, and the designer writes nothing for it. A name the same in every language is written in each (`title_it: Anna Berger`), in `content/site.md` too (`footer_it: Studio Quattro © 2026`). |
| E | Slugs | **Decided.** `slug_xx` optional: missing, the first language's slug is used (`/it/persone/anna-berger`), as Kirby does. A slug is an address, not a text a visitor reads: the exception to D. |
| F | `{…}` | **Decided.** One rule in the text and the header: the braces glued to the image or after a space, the words inside separated by spaces or commas. Nothing is ambiguous, so a stray space or comma is no trap. |
| G | Engine words vs theme words | **Decided.** Every word between braces comes from the theme's declaration, as `md2web.md` says (the designer declares the modifiers, padding and ratio among them), its CSS included (section 4). A ratio or a padding exists because a theme needs it. **A modifier is a folder**, as a brick is: its name, its CSS, its declaration (what it applies to, whether it takes a value), so it is shared by copying one folder. Nothing of a modifier hides in the middle of another file, nor in the engine: the engine knows no modifier by name, it only reads a value (`4:5`) and hands it to the modifier's CSS. An undeclared word is refused like any other. What the folder holds: section 4. |
| H | Alt, caption | **Decided.** Keep CommonMark's form: brackets = what is seen, quotes = what it is. On an image line, the caption may also stand in the quotes a plain editor puts in place of `"` (`“ ”`, `« »`, `„ “`, as macOS's smart quotes give them by language): that place can hold nothing but a caption, so no text changes meaning. A `"` inside the caption is then written as it is. |
| I | Fences | **Decided.** Keep `::: name` … `:::`, no nesting; inside a code block it is text. A fence takes modifiers by F's rule (`::: carousel {invert}`), those its modifiers declare for it; no layout. The kind stays the theme's; the designer's sheet tells the client what each name holds. An object is shared by copying its folder and nothing else, no line to add elsewhere; the same for a modifier (G). |
| J | Links between pages | **Decided.** A page is named by where its file is: `[Night Lines](/projects/night-lines)`, the path of `content/projects/night-lines.md`, which is also its address in the first language; the engine rewrites it per language and refuses a dead one. A trailing `.md` is accepted too. A relative link (`[x](night-lines)`) is refused, with the right form in the message. A header's `entries` keep the bare file name: the field already knows the folder. |
| K | Headings | **Decided, to try.** The engine forbids no level: a page has at most one main title (`<h1>`), whether the theme writes it from the header or the client writes it as `#`, checked on the built page (Verify) by counting its `<h1>` elements, the HTML a screen reader and a search engine read, not the look. Read notes each `#` of a text with its file and line: a second `<h1>` with a `#` in the text is the client's, refused at that line ("this page has its title already; start at `##` in the text"); with none, both are the theme's, refused as a theme's error. A page with none is allowed. The three levels of `md.md` count from there (`##` to `####` under a header's title). To revisit if it proves too strict. |
| L | Drafts | **Decided.** Keep the `_` prefix: seen in the tree without opening the file. A preview builds a draft and lists it as one, as D lists a missing translation; a send leaves it out, so its missing translations do not block. A link from a sent page to a draft is refused at send, in plain words. |
| M | The site's languages | **Decided.** The order of `languages` in `site.json` decides: the first is the language a page is written in first and the one given to a visitor who asks for none. `defaultLanguage` goes. A site written first in French and served first in English is no longer possible. |

What does not change: the base is CommonMark, HTML is refused, an image
stands alone on its line, every declared field is required, an unknown key or
word is refused rather than dropped.

## 4. Objects and modifiers as folders

Decided (G, I). Both are bricks: one place, `theme/bricks/<name>/`, one
recipe ([bricks.md](bricks.md)).

**An object** opened by `::: name` is a brick whose `brick.json` declares a
fence's content (`images`, `lines` or `pairs`): that is its declaration, no
list of names in `theme.json`.

**A modifier** is a brick whose `brick.json` says where it applies, and its
CSS what it does:

```
theme/bricks/invert/
  invert.css      .invert { filter: invert(1); }
  brick.json      { "on": ["image", "carousel"] }
```

- `on`: the objects it applies to. The modifier says so, not the object, so
  sharing it is copying its folder without touching the object (WordPress's
  `block.json` goes the other way: the block lists what it supports).
- `value`, for a modifier that takes one: the shape of the value, a ratio
  (`4:5`) or a percentage (`8%`). The client writes the value alone,
  `{4:5}`; the engine finds the one modifier of that object taking that
  shape and writes `class="ratio" style="--ratio: 4 / 5"`, the folder's CSS
  doing the rest:

```
theme/bricks/ratio/
  ratio.css       .ratio { aspect-ratio: var(--ratio); object-fit: cover; }
  brick.json      { "on": ["image"], "value": "ratio" }
```

A modifier that brings a `<name>.html` is a layout: its HTML takes the
place of the object's (`theme/bricks/wide/wide.html`, `{ "on": ["image"] }`).
An object takes one layout at most; a modifier with no HTML adds its class.

`image` (an image alone on its line, CommonMark's) and `video` (an address
of a video) are the base objects, not the designer's additions: the engine
finds their bricks by those names, and every theme lays them out.

**The CSS declares too.** A word with no folder is accepted if a selector of the
theme's CSS names it as a class: `{right}` after an image, `::: hours`. The
designer writes the CSS and nothing beside it, so the declaration cannot
disagree with the design. The engine's own classes (`site-name`, `entries`,
the body's kinds, `page-*`, `in-*`) are never words. What a folder declares
wins on the same name ([bricks.md](bricks.md), "The CSS is the declaration").

The engine knows shapes of value, never a modifier's name. The padding
becomes a white frame in CSS, no longer written into the image file. Two
modifiers taking the same shape on the same object refuse the theme; a word
no modifier declares for that object is refused to the client.
