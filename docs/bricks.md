# Bricks

The theme is made of bricks, and every brick follows one recipe. This page is
the reference: what a brick is, what it is handed, where it goes.

## A brick is a folder

`theme/bricks/<name>/` holds the brick's HTML, `<name>.html`, and if it needs
them its CSS, `<name>.css`, its JavaScript, `<name>.js`, and a `brick.json`. The
engine's own bricks are folders too, in `engine/bricks/` (below). The
other `.html` files of the folder are the pieces only it uses
(`facts/fact.html`); a piece several bricks use is a brick of its own
(`img`). The engine finds a piece by the name of its file, wherever it sits, so
a name is in one place only.

Three files, three questions, all the designer's:

| File | Question |
|---|---|
| `<brick>/<brick>.html` (+ `.css`, `.js`) | what it looks like |
| `<brick>/brick.json` | what it takes |
| `theme/theme.json` | where it goes |

A `brick.json` says **one thing: what the brick takes**, each field with its
type. No `brick.json`: the brick takes nothing but what whoever puts it in
hands it (below). A `{{name}}` in the HTML that is not handed is refused when
the theme is loaded, naming the file.

```json
{ "title": "text", "year": "date", "thumbnail": "image", "text": "markdown" }
```

```html
<article>
  <h1>{{title}}</h1>
  <div class="description">{{text}}</div>
</article>
```

The engine reads the client's file, checks it has these fields, and fills the
brick. **Every field a brick declares is required**: a file without one is
refused, with a message to the client ("no "year"; add a line "year: …" to
the header").

## What a brick takes: the types

| Type | What the client's file gives | The brick is handed |
|---|---|---|
| `text` | a line of the header, translated (`title: …`, `title_de: …`) | the text, in the language of the page |
| `date` | a year, `2026`, or a year and a month, `2026-01` | the year |
| `image` | a picture's file name, beside the text, maybe with `{…}` (below) | nothing: read, prepared, shown in the list and as the share card |
| `markdown` | the text under the header; its field is always `text` | the text, written by the bricks |
| `entries` | a line of the header named after a folder of `content/`, its entries' file names without `.md`: `people: anna-berger, luca-moretti` | a list of those entries, in that order |
| `inverse` | nothing: the other end of an `entries` | a list of the entries of the folder it is named after that name this page |
| `folder` | nothing | a list of every entry of the folder it is named after, in that folder's order |
| `computed` | nothing: `theme/computed.js` computes it | the value it returns (below) |
| `images` | for a brick a text names with `:::`: the image lines between the fences | a list of images |
| `lines` | the same, lines of text | a list of `{ text }`, each line's inline Markdown |
| `pairs` | the same, `label: value` lines | a list of `{ label, value }`, each half inline Markdown |

`title` is required of every page. A page takes no `images`, `lines` or
`pairs`, which only a text gives between fences.

### Links between pages: `entries` and `inverse`

A field of type `entries` or `inverse` is named after a folder that
`theme.json` puts in `pages`: the name is the one the client sees in
`content/`. `"people": "entries"` in the brick of a project lets each project
name its people, in its header; `"projects": "inverse"` in the brick of a
person hands each person the projects that named them, in the order of the
folder, with no line to write. A name that is no file of the folder, or one
written twice, is refused. `inverse` is an entry's alone, and only where the
folder it names picks this one with `entries`; a folder's own page takes
neither.

`"projects": "folder"` hands a page every entry of `projects/`, in the
folder's order, with nothing to write: Quattro's home lists its projects so.
Any page may take it, the page of another folder included; the page of a
folder takes no `folder` of its own folder, which it lists already. Its
first thumbnails load at once, the first with priority, as a folder's own
list page does: a home that opens on its works shows them without waiting.
The entries a page names or is named by sit further down it, and all wait.

Each item is an entry as a list has it, put in by a piece:
`{{> link people}}`. Its parts, the same in a folder's own list (`entries`)
and in a `folder`, `entries` or `inverse` field:

| Part | What it is |
|---|---|
| `url` | the address of the entry's page |
| `slug` | its file's name without `.md`, the same in every language: an `id` to link to it in a page that lists it whole |
| `title` | its title, in the language of the page |
| `year` | its year, empty when its brick takes no date |
| `image`, `class` | its thumbnail and the thumbnail's classes, when it has one: the one its header gives it, else the first image of its text, with no classes (below) |
| `thumbnails` | its thumbnail as a list of one, or of none: `{{> picture thumbnails}}` puts a piece in for an entry that has a picture and for no other |
| `text` | its whole text, written by the bricks as on its own page, when its brick takes a `markdown` field; none otherwise, and a `{{text}}` then stops the build |

A page that puts an item's `{{text}}` in carries the CSS and JavaScript of
the bricks that text uses, as the entry's own page does. The text is written
only where a piece asks for it: a list that shows none writes none, and
carries none of its bricks. `build.js` does not see it (its values are text,
never HTML).

### A thumbnail's words

A thumbnail takes the modifiers of an image but its layouts (below, "The
bricks a text names"): `thumbnail: photo.jpg {invert 8%}`. They reach the list
as the item's `class` and `style` (`null` with none, so `class="{{class}}"`
goes); the list's piece puts them in. A layout (`{wide}`) is refused, with a
message to the client: the theme lays its lists out. The file and the share
card are the picture whole, whatever the words: a modifier is what the
theme's CSS makes of it, which a file cannot carry.

### A value the site computes: `computed`

A field of type `computed` is the one plug on the engine: a value no client
writes, that the theme computes, in `theme/computed.js`, one function a brick.
Only a page's bricks take it (those of `pages`, the `frame` and `notFound`),
not the ones a text names.

```json
{ "title": "text", "year": "date", "age": "computed" }
```

```js
// theme/computed.js
export default {
  project: (values, page, lang) => ({ age: `${2026 - values.year}` }),
};
```

The function is called once per page made of that brick, per language:
`values` is what the engine is about to hand the brick in that language (for
the frame, `page` and `site`), `page` the page's read data (`null` for the
404), `lang` the language being written; both are copies, the engine's data
stays as it is. It returns values, never HTML: every key the brick declares
`computed`, and no other. A string returned is text, escaped (`&`, `<`, `>`,
`"`) where it goes, in a list or an object too. The file is refused, in
plain English, when a brick declares a computed field with no function for
it, when a function names a brick that declares none, or when what a
function returns has a key too many or one missing. A theme that
computes nothing has no such file.

### The image, its parts

An image is handed as one value with parts, the same for a text's images and
the list's thumbnails: `{{image.src}}`, `{{image.srcset}}`, `{{image.width}}`,
`{{image.height}}`, `{{image.alt}}`, `{{image.loading}}` (`lazy` or `eager`),
`{{image.priority}}` (`high` or `auto`), `{{image.auto}}` (`auto, ` in front
of the `sizes` of a lazy one, whose place the browser then measures) and
`{{image.fit}}` (the place it takes at most: the column the CSS names). A text's
image also brings `{{class}}`, `{{style}}` (its modifiers) and
`{{caption}}`; a video, `{{video.href}}` and `{{video.embed}}`.

### The page and the site, for the frame

The frame, the brick every page is made of, writes what goes inside `<body>`:
header, main, footer. The engine writes the rest (`engine/document.html`):
`<!doctype html>`, `<html lang>`, the whole `<head>` (description, title,
canonical address, `robots`, `hreflang` links, Open Graph and structured
data, favicon, the fonts the CSS declares preloaded, the styles inlined, the
speculation rules), the `<body>` element and, in it, the bricks' JavaScript
before the frame. None of it is design: a theme repeats none of it, and a
head that every theme repeats is a head every theme can get wrong.

The frame is handed two values, and a `{{key}}` outside them stops the build,
naming the file:

- `page`: `lang`, `languages` (a list: `code`, `name`, `href`, `current`), the
  links the client chose in `content/site.md` (below), and the HTML the engine
  writes, `nav` and `content`;
- `site`: `title` and `footer`.

The links are the client's: `navigation:` and `footerNavigation:` in
`content/site.md` name pages, in order ([syntax.md](syntax.md)). The frame is
handed them as two lists, `page.navigation` and `page.footerNavigation`, each
link `url`, `title` (the page's, in the language of the page) and `current`
(`page` on the page shown, as `aria-current` takes it, none otherwise):
`{{> link page.navigation}}` puts a piece in once per link. The same two as
menus, `page.navigationMenu` and `page.footerMenu`, each a list of one
`{ links }`, or of none when the site has no such link, and
`page.languagesMenu`, the links of `page.languages`, none on a site of one
language: a piece that holds
the `<nav>` or the `<ul>` is put in for a menu that exists and for no other,
as `thumbnails` is for a picture. `page.nav` is the nav's links as HTML, one
`<a>` per line, for a frame that writes it so.

The `<body>` carries classes, so that the CSS aims at a page with no HTML of
its own, as WordPress's and Ghost's body classes do: the page's kind, then
its name, then for an entry the folder it is in, then the brick that made it.

| Page | Classes |
|---|---|
| the home | `home page-home` |
| a file of `content/` | `page page-about` |
| a folder's page | `list page-projects` |
| an entry of a folder | `entry in-projects page-night-lines` |
| the 404 | `not-found` |

`page-<name>` is the file's or the folder's name without `.md`, the same in
every language (the home's is its file's, `page-accueil` on a French site).
The name of the theme's brick that made the page comes last (`landing`,
`project`), so that a rule aimed at `body.project` keeps working; a name the
classes already hold is said once (the 404's brick, `not-found`). The
engine's own bricks add none: `page` would put `.page` on the home too. A brick
named so starts with a letter, `.404` being no CSS selector. These classes
are on `<body>`: a rule aimed at `.home` reaches it too, so the link to the
home of the examples is `.site-name`.

## The engine's bricks

The engine ships the bricks a site needs, in `engine/bricks/`, written as a
theme's are: one folder each, the same templates and recipe. They write what a
thing is, never how it looks: a folder is a list of its pages, not a grid; the
theme's CSS makes it one.

| Brick | Writes | Takes |
|---|---|---|
| `frame` | `<header>` (`<a class="site-name" href="/">`, `<nav><ul>` of the client's links), `<main>`, `<footer>` (the site's footer, then a `<ul>` of the client's footer links, if it gives some, then `<ul class="languages">`, the page in each language of a site in several) | `page`, `site` |
| `page` | `<article>`, the title in `<h1>`, the text: the home, a file of `content/`, an entry | `title`, `text` |
| `list` | a folder's page: the title, its own text if its file beside the folder holds one, then `<ul class="entries">` | `title`, `text`, `entries` |
| `list-entry`, `list-entry-image` | one entry: `<li><a href><img alt=""><span>title</span></a></li>`, the `<img>` only if it has a picture | one entry |
| `block` | a block of Markdown, `::: hours`: `<div class="hours">` and what is between the fences | `name`, `content` |
| `image` | an image alone on its line: `<figure class="…">`, the image, its `<figcaption>` | the image, `class`, `style`, `caption` |
| `img` | the `<img>` | the image of its caller, `sizes` |
| `not-found` | the 404 | nothing |

Entries come by title. An entry's picture is the first image of its text, with
no `thumbnail:` line to write (one that its brick takes still wins); its `alt`
is empty, the title being in the same link.

`image` and the list's pictures ask `img` for `sizes="{{image.fit}}"` (`auto, `
in front for a lazy one): the column the theme's CSS names, `--width-text: 40rem;`
in px, rem or em, gives `(min-width: 40rem) 40rem, 100vw`. A picture floated
beside the text or in a grid is narrower: never blurred, never the largest
file for a column of text. A theme with no `--width-text` asks for `100vw`,
the whole screen. A brick that shows an image wider than the column writes
its own `sizes`.

The 404's words, "This page does not exist." and a link to the home, are the
engine's (`engine/messages/<lang>.json`), in the site's first language, in
English when the engine has no catalog for it. A word of the theme's `"words"`
named `pageMissing` or `backHome` takes the place of the engine's, in every
language.

**A theme needs none of them.** The engine's bricks load first, then the
theme's `bricks/`, which it may not have. A brick of the theme with the name of
the engine's replaces it, whole for a folder (its HTML, CSS, JavaScript,
`brick.json` and pieces), and a piece found in another folder replaces the
engine's piece of that name. `image` and `img` are the names the engine already
looks for, so a theme's own keep replacing them. The engine's bricks call
`{{> img sizes="…"}}`: a theme's own `img` keeps its `{{sizes}}`.

## What a value is

A `{{key}}` is a value, never a piece of HTML the theme cannot see:
`loading="{{image.loading}}"`, `class="image {{class}}"`,
`<figcaption>{{caption}}</figcaption>`. A value that is not there is `null`,
and takes the smallest thing around it away: its attribute (`style="{{style}}"`
with no value), or else its line (a `<figcaption>` with no caption). An
attribute that holds a `{{key}}` has the spaces at its edges trimmed:
`class="image {{class}}"` is `class="image"` with no class, and
`class="{{class}}"` with none is no attribute: an empty `class` says nothing,
where an empty `alt` does. (The pieces of HTML the engine does write are named
above: `page.nav`, `page.data`…)

A `{{key}}` alone on its line takes the line's indentation, each line of its
value indented by it, and the line goes if the value is empty: a value is
written with no indentation of its own, wherever it ends up.

### A part written under a condition

Mustache's sections: `{{#key}}…{{/key}}` writes its part when the value is
there and not empty, `{{^key}}…{{/key}}` when it is empty, a list of none, an
empty text, `false` and null being empty. A heading over a list goes with the
list:

```html
{{#projects}}
<h2>{{words.partOf}}</h2>
<ul>
  {{> item projects}}
</ul>
{{/projects}}
```

A condition only, the values inside staying the brick's: a list is gone over
by `{{> name list}}`. A tag alone on its line takes its line away. Sections
nest; one left open is refused when the theme is loaded, and a section's key
is checked as a `{{key}}` is.

### A brick inside another, two ways

- `{{> name list}}` puts the piece `name` once per item of `list`, where it is
  written, each item being that piece's values:

  ```html
  <ul class="entries">
    {{> list-entry entries}}
  </ul>
  ```

  A theme's own bricks name theirs: the language menu
  (`{{> language page.languages}}`), a group's images. The engine's list has
  its `list-entry`, which a theme's piece of that name replaces.
- `{{> img sizes="…"}}` is a piece written in place, when the theme is loaded.
  It sees the values of the brick that calls it, and `{{sizes}}` is the
  caller's own.

## `theme/theme.json`: where the bricks go

Optional. A theme with none is made of the engine's bricks and what `content/`
holds: the frame, the home and every page are the engine's `frame` and `page`;
every `.md` file of `content/` is a page, in the nav, in the order of the
files' names (unless the client's `navigation:` says otherwise), but
`site.md`, the home's text and the drafts (`_` first); every
folder is a list (the engine's `list`) whose entries are pages, by title, its
own page the file of its name beside it, which a folder with none is told to
the client for; the 404 is the engine's; the images are cut to 800 and 1600.
A `theme.json` says everything, as below: nothing is taken from the engine's
bricks but the ones it names.

The least it holds, a site of one page, its home (the theme also has what
every theme has: its fonts in `fonts/`, `share-card.svg`, the card a shared
link shows, and `favicon.svg`):

```json
{
  "frame": "skeleton",
  "home": "landing",
  "imageWidths": [800, 1600]
}
```

With the rest, Quattro's in short:

```json
{
  "frame": "skeleton",
  "home": "landing",
  "imageWidths": [800, 1600],
  "pages": {
    "projects": { "list": "list", "entry": "project" },
    "about.md": "page"
  },
  "notFound": "not-found",
  "words": {
    "projects": { "en": "Projects", "fr": "Projets" }
  }
}
```

- `frame`: the brick every page is made of, which writes what goes inside
  `<body>` and puts the page's own brick in (`{{page.content}}`).
- `home`: the brick of the home page, whose text is `content/home.md`, named
  in the site's first language (`accueil.md` in French). Every site has
  one; its address is `/`, and the nav leaves it out, the frame linking to
  it. No folder takes its name (`home/`, `accueil/`): its page would be the
  home's text.
- `pages`: what else `content/` makes pages of, and the brick each is made
  of; none for a site of one page.
  - A **file** is one page, made of one brick. Written in full,
    `{ "brick": "text" }`.
  - A **folder** is a list page (the file of its name beside it,
    `projects.md`, made of the `list` brick) and
    a page for each of its entries, made of the `entry` brick. The list brick
    takes `title` and `entries`, a list it puts a piece of its own in for, and
    if it wants it a `text`: the folder's own, which its file may leave empty,
    the text then being empty.
    `"order"`, optional, is the order of the entries: `"newest"` (the
    default: newest date first), `"oldest"`, or `"title"` (by title in the
    first language). Entries of the same date come by title; a folder whose
    entry brick takes no date comes by title whatever the order.
  - The nav is no setting of the theme: it is the site's structure, the
    client's, `navigation:` and `footerNavigation:` in `content/site.md`.
    Without them, every page but the home, by the names of their files. A
    `"nav"` here is refused, naming `content/site.md`.
  - A file or a folder of `content/` that `pages` does not name makes no page,
    and the client is told. (A name starting with `_` is a draft: an entry
    of a folder built in a preview, left out of a send.)
- `notFound`: the brick of the page served on any unknown address.
- `words`: the words the theme writes itself (a heading over a list, a link
  of the footer, the 404's sentences), each by name, in every language of
  the site: a word missing one stops the build. A brick writes
  `{{words.projects}}`, in the page's language; a name the theme does not
  have stops the build, naming the brick's file. Only the bricks the site
  uses are checked (the frame, the pages', the 404's, those a text names,
  and what they put in): a brick no page uses may keep a word the theme no
  longer has, its folder kept for later. The client may replace a
  word in `content/site.md` (`projects: Our work`,
  [syntax.md](syntax.md)); the site works with the theme's alone. A name is
  letters and digits, no `_` (`backHome`), and none of the site's own words
  (`title`, `footer`…), which are the client's.
- `imageWidths` are the widths every image is cut to.

A font is said in two places, both standard: its file in `theme/fonts/` and
its `@font-face` in the CSS, at `/fonts/<file>`. A page preloads the fonts
the CSS it carries declares, each `@font-face`'s woff2, one with a
`unicode-range` only if it holds U+0041 (`A`): a font cut in subsets is
preloaded by its latin file, not every subset; a `@font-face` that names a
file `theme/fonts/` lacks stops the build, naming the sheet.

What the engine derives from the place of a page, with nothing to declare: the
home page carries the site's `WebSite` data (its title, its author, the city,
all from `content/site.md`); the 404 is kept out of the indexes; a page with a
`text` has its Markdown copy and its line in `llms.txt`, and its first
sentence for description. It asserts nothing the content does not say: an
entry of a folder has no structured data, since the engine does not know
whether it is a work, a person or a post, and every page is a `website` for
the share cards. A list's thumbnail has an empty `alt`: the title is written
beside it, in the same link, and a screen reader would say it twice.

A designer who knows what an entry is says it in the brick's HTML, as
schema.org microdata; the engine adds nothing for it:

```html
<article itemscope itemtype="https://schema.org/CreativeWork">
  <h1 itemprop="name">{{title}}</h1> <span itemprop="dateCreated">{{year}}</span>
```

## The bricks a text names

Each one's folder declares it, with no list elsewhere: copying the folder is
sharing it. Its `brick.json` says how a text names it:

| Its folder | A text names it with | It is handed |
|---|---|---|
| `image/`, `video/`, by those names | an image alone on its line; a video address | the image, `class`, `style`, `caption` (a video: `video.href`, `video.embed` too) |
| `"images": "images"` | `::: strip`, image lines, `:::` | `images`, a list, each item an image or a video as above, an image's `video` being null; `{{images.length}}` is how many; `class`, `style` |
| `"lines": "lines"` | `::: contact`, lines of text, `:::` | `lines`, a list of `{ text }`; and `year`, with `"year": "date"`; `class`, `style` |
| `"pairs": "pairs"` | `::: facts`, `label: value` lines, `:::` | `pairs`, a list of `{ label, value }`; and `year`, with `"year": "date"`; `class`, `style` |
| `"on": ["image"]` and a `<name>.html` | `{wide}` after one image: a layout, its HTML in place of the image's | the image, `class`, `style`, `caption` |
| `"on": [...]` and no HTML | `{invert}` after the objects it names: a modifier | nothing: its CSS does the work |
| `"on": [...]`, `"value": "ratio"` or `"percent"` | `{4:5}`, `{8%}`: the value alone, by its shape | nothing: its CSS reads `--<name>` |
| no folder: a selector of the CSS names `.right` | `{right}` after an image | its figure's `class` |
| no folder: a selector of the CSS names `.hours` | `::: hours`, Markdown, `:::` | the engine's `block` |

### Modifiers

A modifier is a brick whose `brick.json` says where it applies, `on`: the
image, the video, a fence's name (`::: strip {invert}`). The modifier says so,
not the object, so sharing it touches no other folder. The engine knows no
modifier by name: it puts the modifier's name in the object's `{{class}}`,
and, for one that takes a value, `--<name>: <value>` in its `{{style}}`;
its `<name>.css` does the rest, carried by the pages that use it.

```
theme/bricks/ratio/
  brick.json   { "on": ["image", "video"], "value": "ratio" }
  ratio.css    .ratio img { aspect-ratio: var(--ratio); object-fit: cover; }
```

`{4:5}` is then `class="ratio" style="--ratio: 4 / 5"`. The shapes of value
are a ratio (`4:5`, handed as `4 / 5`) and a percentage (`8%`). A layout is a
modifier with its HTML, on an image alone, with no value; an image takes one
at most, a fence none. The theme is refused when a modifier names what no
text names, when an object it names puts no `{{class}}` (or `{{style}}`, for
a value) in, or when two modifiers of one object take the same shape, which
`{4:5}` could not tell apart. A word that no modifier declares for that object
and no selector of the CSS names is refused to the client, listing those it
may write.

### The CSS is the declaration

A word a client writes beyond the bricks' own needs no folder: `{right}` after
an image and `::: hours` are accepted if a selector of the theme's CSS names it
as a class (`.right`, `.hours`), and refused at its line otherwise, in the
client's language, listing the words the theme names. The CSS read is
`theme/style.css`, the files it `@import`s from the theme, and every brick's
`<name>.css`, whether a page uses the brick or not. It is read as md2pdf reads
a template's ([reader.md](reader.md), `classesIn`): comments and strings
blanked, a selector is the text before a `{`, a name counts as a whole word
wherever it stands in one, so `.hours-note` is no `.hours`. The classes the
engine writes itself are never words: `site-name`, `entries`, `languages`, the body's kinds
(`home`, `page`, `list`, `entry`, `not-found`), and any `page-*` or `in-*`. The
words are one list for both uses.

- `{right}` becomes a class of the image's figure, as a modifier with no HTML
  does: `<figure class="right">`. It applies to an image alone on its line,
  or in a group; a video, a thumbnail and a fence take the declared
  modifiers only.
- `::: hours` with no brick of that name is a block of Markdown: the engine's
  `block` brick writes `<div class="hours">` around what is between the
  fences, read as a text is, paragraphs, lists, headings, images. It takes no
  `{…}` of its own, and holds no other block. A block is no brick of the
  theme: its word is a class and nothing else, so a page carries no CSS for it
  but the sheet's.

What `brick.json` declares goes on as it is, and wins on the same name: a
modifier with `"on"`, a value (`{4:5}`), a layout, a brick that takes `lines`,
`pairs` or `images` stays what it is. A `block` brick in the theme replaces
the engine's like any other, and is handed the same `name` and `content`.

A brick that takes a list puts its own piece in once per item:
`{{> strip-item images}}`, `{{> contact-line lines}}`, `{{> fact pairs}}`. A
line of pairs is cut at its first colon followed by a space, the French
` : ` too; a line with none is refused, at its line. In the Markdown copy, a
block of lines or of pairs opens under its name, as a heading. An image that is a link
has the engine's `<a>` around the whole brick, or around its own piece in a
group. A video goes in a group whose piece names it, a section telling it
from an image (`{{#video}}` its facade, `{{^video}}` its picture), and its
page then carries the `video` brick's CSS and JavaScript; in any other group
it is refused. `image` is required.

## CSS and JavaScript

A page carries the CSS and JavaScript of the bricks it is made of, of the
pieces they put in, in place or once per item, and of the modifiers its texts
and thumbnails use, and none of the others: the
frame's first, then the others' by name, the order being the cascade's. A page
with no video has no video script. The engine finds `<name>.css` and
`<name>.js` without being told, and writes the JavaScript in one `<script>`.

Three layers, each one able to change the one below:

1. **A brick's CSS** is its whole look, so that a brick copied to another
   site works and looks right at once.
2. **The site's values**, named by their role, which every brick reads
   rather than writing its own: `--color-text`, `--color-background`,
   `--color-muted`; `--font-body`, `--font-heading`; `--size-body`,
   `--size-small`, `--size-title`; `--space-s` to `--space-xl`;
   `--width-text`, `--width-wide`. A brick from another site takes this
   one's colours, type and spacing. A value written in a brick is not
   forbidden; reading these is the way that holds. A name of two words never
   meets a modifier's variable (`--padding`).
3. **The designer's sheet**, `theme/style.css`, where those values are set:
   carried by every page after every brick's CSS, so a rule there changes any
   brick without touching its folder. A rule there applies on every screen:
   one that a brick sets for a phone only (a gallery of one column) is
   written again for it there, in a media query of its own.

## The bricks of Quattro

Quattro keeps a brick where it carries what the engine's does not. The text
pages, the folders' lists, the figure, `img` and the 404 are the engine's, the
theme's CSS dressing them (`style.css`, `list-entry.css`).

| Brick | Placed by | Takes |
|---|---|---|
| `skeleton` | `theme.json` (`frame`) | `page`, `site` |
| `language` | `skeleton`, `{{> language page.languages}}` | one language: `code`, `name`, `href`, `current` |
| `landing` | `theme.json` (`home`) | `title`, `text`, `projects` |
| `list-entry` | the engine's `list` and `landing`, `{{> list-entry entries}}`: replaces the engine's piece, to write the year | one entry: `url`, `title`, `year`, `thumbnails` |
| `project` | `theme.json` (entry of `projects/`) | `title`, `year`, `thumbnail`, `text`, `people` |
| `person` | `theme.json` (entry of `people/`) | `title`, `text`, `projects` |
| `link` | `project`, `person`, `{{> link …}}` | one entry: `url`, `title` |
| `video` | its name, a video address | the image, `class`, `style`, `caption`, and `video.href`, `video.embed` |
| `facts` | its `brick.json`, `::: facts` | `pairs` |
| `fact` | `facts`, `{{> fact pairs}}` | one pair: `label`, `value` |
| `ratio` | its `brick.json`, `{4:5}` on an image or a video | nothing: `--ratio` |
| `padding` | its `brick.json`, `{8%}` on an image | nothing: `--padding`, a white frame |

## Left out

- **Structured data a page asks for** (a FAQ, a profile), beyond what a brick
  writes as microdata: to come as a declaration of the page, not as a call.
