Built: the engine, the three examples, Léa's site and BL's follow it. How
it works today is in [bricks.md](bricks.md) and
[designer-guide.md](designer-guide.md); this file keeps why.

# A theme in CSS alone

The client writes Markdown, the designer writes CSS, the engine writes all
the HTML. Today a simple site asks its designer for HTML templates, a
`brick.json` per brick and a `theme.json`: the machinery sized on Quattro and
BL is carried by the smallest site. This draft sets the low limit, on two
real cases: Léa's site, which has to fit whole, and Linden, the example a
designer starts from, which freezes the result.

A theme that writes its own HTML keeps doing so, Quattro's and BL's (below,
"The high limit").

## How comparable tools do it

- Hugo, at its simplest, has four templates: a frame (`baseof`), a home, a
  page (`single`), a list (`list`).
- Classless CSS (Pico, Water.css) dresses a whole site from plain semantic
  HTML; CSS Zen Garden showed how far one fixed HTML goes in CSS alone.
- Cargo, the closest to an artist's portfolio: CSS over a default
  structure, HTML only for who asks.
- md2pdf already reads its template's CSS as the declaration of what a text
  may hold ([reader.md](reader.md)).

## The rule for a brick

A brick exists only if Markdown cannot say it and a real site needs it.
Headings, paragraphs, lists and links are Markdown's own HTML, no brick. The
HTML says what a thing is, never how it looks: a folder is a list of its
pages, not a grid; the CSS makes it a grid, a column of titles or a wall of
pictures.

## The seven bricks

The engine writes them; the designer dresses them. Their elements and
classes are the contract between engine and designer: once sites are built
on them, they do not change.

### The frame

```html
<body class="page page-a-propos">
  <header>
    <a class="site-name" href="/">Léa Martin</a>
    <nav>
      <ul>
        <li><a href="/galerie">Galerie</a></li>
        <li><a href="/a-propos" aria-current="page">À propos</a></li>
        <li><a href="/contact">Contact</a></li>
      </ul>
    </nav>
  </header>
  <main>…</main>
  <footer>
    <p>Léa Martin © 2026</p>
    <ul><li><a href="/mentions-legales">Mentions légales</a></li></ul>
  </footer>
</body>
```

The `<head>` is the engine's alone: description, canonical address, share
card, favicon, fonts preloaded from the CSS's `@font-face`, the styles
inlined, the scripts. None of it is design.

The body's classes let the CSS aim at a page without HTML: its kind, then
its name.

| Kind | Which page | Example |
|---|---|---|
| `home` | the home's text | `home page-accueil` |
| `page` | a file of `content/` | `page page-contact` |
| `list` | a folder's page | `list page-galerie` |
| `entry` | a file inside a folder, with the folder's name | `entry in-galerie page-printemps` |
| `not-found` | the 404 | `not-found` |

### The navigation

The nav and the footer's links are the site's structure, so the client's:
`content/site.md` names them, in order, under keys a client reads as words
(`navigation`, never `nav`).

Léa's whole `site.md`, the two last lines new:

```yaml
---
title: Léa Martin
author: Léa Martin
tagline: Je dessine des carnets et des affiches pour les lieux qui accueillent.
city: Lyon
description: Léa Martin — Graphiste pour librairies, cafés et festivals.
footer: Léa Martin © 2026
navigation: galerie, a-propos, contact
footerNavigation: mentions-legales
---
```

A name is a file of `content/` without `.md`, or a folder; the link's words
are that page's title, in the page's language. A name with no file is
refused, at its line.

Without `navigation:`, every page of `content/` but the home, in its files' order.
A `theme.json` says nothing of the nav: its `"nav"` is refused.
The current page has `aria-current="page"`.

### The page

```html
<article>
  <h1>À propos</h1>
  …the text…
</article>
```

The home is a page. A title shown by the nav already is hidden by the CSS if
the designer wants it hidden, kept for screen readers.

### The list

A folder's page: its own text, if `galerie.md` has one, then its entries.

```html
<article>
  <h1>Galerie</h1>
  …galerie.md's text…
  <ul class="entries">
    <li><a href="/galerie/printemps"><img alt="" …><span>Printemps</span></a></li>
  </ul>
</article>
```

An entry's picture is the first image of its text: no `thumbnail:` to write.
Its `alt` is empty, the link being named by its title. Entries come by title.
The entry's page shows its image too; a designer who wants it in the list
only hides it with `.entry img:first-of-type`.

### The figure

An image alone on its line:

```html
<figure class="droite"><img …><figcaption>…</figcaption></figure>
```

Its `{…}` words become its classes. The engine sets `sizes` itself, as the
column the CSS names (`--width-text`) at most: an image is never blurred, nor
heavier than its column needs.

### The block

```html
<div class="hours">…Markdown…</div>
```

`::: hours` holds Markdown, as md2pdf's boxes do: paragraphs, lists,
headings, images. No `lines` or `pairs` to declare.

### The page not found

A page whose words are the engine's, in the site's first language
(`engine/messages/`): "This page does not exist", a link to the home.

## The CSS declares

A word the client writes, `{droite}` or `::: hours`, is accepted if a
selector of the theme's CSS names it as a class (`.droite`, `.hours`), and
refused at its line otherwise, listing those the theme names. The CSS is read
as md2pdf reads it: comments and strings blanked, a selector is the text
before `{`, a name counts as a whole word wherever it stands. The classes the
engine writes itself (`site-name`, `entries`, the kinds, `page-*`, `in-*`)
are not words for the client. One reading for both engines: it moves into
`reader/`.

## A theme

```
theme/
  style.css       and the files it @imports
  fonts/
  favicon.svg
  share-card.svg
  motif.svg       any picture the CSS uses
```

No `bricks/`, no `brick.json`, no `theme.json`: the image widths are the
engine's (800 and 1600, as both sites have them).

## Checked on Léa

| Her site today | In this draft |
|---|---|
| `skeleton` (68 lines, 40 of them the head) | the frame, dressed by `style.css` |
| `accueil`, `info`: the same HTML, two looks | pages; `.home` and `.page` in the CSS |
| `image`, `img`, `{droite}` (`brick.json`) | the figure; `.droite` in the CSS |
| `carte`: an SVG in HTML, `Message :` on each line | kept as it is: her own brick, the high limit |
| `galerie`, `vignette`, `fiche`, `thumbnail:` | the list and its entries; the grid of 4 by 5 in the CSS |
| `not-found`, its French words | the engine's page, in French |
| `theme.json`: home, pages, nav, legal notice | `navigation:` and `footerNavigation:` in `site.md` |
| the footer's "Mentions légales", written in the theme | `footerNavigation:` |

Her theme becomes CSS, fonts and pictures, and her `carte` brick as it is. What the trial met on the
gallery goes with it: a folder's page with its own text, a brick's name used
as a class, the required thumbnail.

## Checked on Linden

Linden is the example a designer starts from, so it shows the seven
bricks; it was kept without a picture as the smallest site, `blank` now
being that. Today a home, three pages and a legal notice; it gains:

- `content/work/`, a folder of three pieces (a table, a bench, a shelf),
  each a page with its picture, and `work.md`, a line above them: the list;
- on `about.md`, a picture of the workshop, `{right}`: the figure and an
  option;
- on `about.md`, with the contact, `::: hours`, the opening hours as a list:
  the block.

Its pictures are drawn, invented, small. Its theme becomes `style.css`, its
fonts, its favicon and its share card; `site.md` gains `navigation:` and
`footerNavigation:`.

## The high limit

A theme that holds `bricks/<name>/<name>.html` replaces the engine's brick of
that name, as today, with its `brick.json` and `theme.json`: Quattro and BL
keep their bricks, and the designer's guide does not teach it. The engine's
seven bricks are themselves bricks, in `engine/bricks/`, written with the
same templates.

Quattro is lighter, a little: the head left its `skeleton`, and the bricks
the engine writes (`text`, `image`, `img`, `not-found`, and the list's
`gallery` and `people`) left its theme, their look moved into the CSS. What
makes it complex stays, being what it shows: four languages (its `skeleton`
is the engine's frame and a language menu), folders linked to each other, a
year (its `list-entry` replaces the engine's piece of that name to write it),
a video, value modifiers (`{4:5}`).
