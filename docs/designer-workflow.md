# The designer's workflow

Draft. What a designer meets today when they make a site from Studio
Quattro, found by doing it on a throwaway copy, a build after each change;
for each point, what comparable tools do and what was decided; each says
whether it is built. Everything found is fixed before a designer starts:
what is seen here, a designer feels in their first hour. What they read is
[designer-guide.md](designer-guide.md).

What decides: `md2web.md`, "Vue du designer": the designer writes their
style sheet, previews it, declares what the client may write; a brick is
made by copying one and changing it, with no code of the engine to learn;
a blank canvas, a grid of their own, no "right use" of the tool.

The trial was made on Quattro, which has bricks of its own: the high limit. A
designer now starts from Linden, in CSS alone
([css-only-theme.md](css-only-theme.md)): a `style.css` over the HTML the
engine writes, the words a client may write being the ones that CSS names.
Points 1 and 4 speak of bricks and `theme.json`: they hold for a theme that
has them, Quattro's; a theme in CSS alone has one sheet and no `theme.json`,
and meets neither.

## What already works

- **Colours, type, grid, placing the blocks**: CSS alone. The header, the
  main part and the footer are siblings, so a navigation in a column on the
  left is CSS only.
- **A layout of their own**: a word the CSS names, `{right}` after an image,
  is a rule of `style.css`, and a text can use it at once. A theme with
  bricks of its own does it with a folder copied from `image/`, two words
  changed and a one-line `brick.json`.
- **Showing a value the page has**: the year on a project's page is
  `{{year}}` written in `project.html`.

## What they trip on

### 1. Their CSS loses, without a word

Built.

A designer writes their sheet in the frame's CSS (`skeleton.css`), the one
every page carries, and asks for a gallery of three columns. It stays at
two: a page carries the frame's CSS first, then each brick's, so the
brick's rule comes later and wins. They will think their CSS is wrong.

Comparable tools: a WordPress child theme's `style.css` is loaded after its
parent's; in Hugo the site's own assets replace the theme's. The
designer's word comes last.

Decided, three layers, as for the theme's words (4): a default below,
which the layer above may replace.

1. **The brick** keeps its CSS, its whole look: copied to another site, it
   works and looks right at once. A brick is shared by copying its folder
   (`md2web.md`; [syntax.md](syntax.md), G), and there is no official
   library of bricks: designers will pass theirs around, whole.
2. **The variables of the site** (2): a brick reads the site's colours
   and fonts rather than writing its own; a brick from another site takes
   Sans Titre's colours and type at once.
3. **The designer's sheet**, `theme/style.css`, carried by every page
   after every brick's CSS: there they change any brick without touching
   its folder, and nothing comes after them.

Rejected: emptying the bricks' CSS into one sheet. Everything would be in
one place, but a copied brick would come with no look, against sharing a
brick by its folder. WordPress does the same three layers: each block's own
styles, the theme's settings for colours and type, the theme's sheet over
both.

### 2. No place for "my colours, my type, my spacing"

Built: the values and their names are in [bricks.md](bricks.md), "CSS and
JavaScript".

The look is spread over nine CSS files; two variables exist (`--text`,
`--background`); colours are written in the bricks (`#fff` in `padding/`
and `video/`).

Comparable tools: WordPress's `theme.json` presets (colours, font sizes,
spacing by name), Open Props, a Tailwind config: values named by role, read
everywhere.

Decided: the top of `style.css` holds the variables named by role (text,
background, accent, the fonts, a spacing scale); every CSS of the theme
reads them (1, layer 2). A value written in a brick is not forbidden:
reading the variables is the way that holds, and the one the bricks of
the examples show; nothing checks it. Which variables,
and their names: to choose, so that a brick written on one site reads the
same names on another. Already in the ROADMAP (section 3, Theme).

### 3. Pages cannot be told apart in CSS

Built: `<body class="project">`, the brick that made the page, now one of
the body's classes (below). The examples' 404 brick is named `not-found`,
`.404` being no CSS selector. No class was added to the bricks' parts: those
a page holds several of have one already (`.description`, `.links`,
`.entries`, `.facts`), the rest is reached through the page's
class (`.project h1`); a `title` class on the headings would have been the
thumbnail's `.title` too.

A project's page and a person's are the same HTML (`main > article`); the
home and the list of projects differ only by what they hold. Two looks need
a class added in the HTML.

Comparable tools: WordPress writes `body_class()` (the kind of page, its
name), Ghost the same, Hugo hands the page's kind and type to the template.
CSS Zen Garden showed that CSS alone makes any site out of one HTML, given a
hook on every part.

Decided, the smallest that does it:

- the engine writes the `<body>`, and the name of the brick that made the
  page is one of its classes (`project`, `person`, `landing`…): two looks are
  then CSS only, `.project { … }`; its kind and name come with it
  ([bricks.md](bricks.md), "The page and the site, for the frame"). The idea
  is WordPress's and Ghost's, a convention a designer knows already; their
  code is not taken.
- the bricks of the examples name their parts with a class (the title,
  the description, a list): the examples' HTML, nothing of the engine.

Left out: a look for one page alone (one project in red). It would ask a
word of the client, a declaration of the designer and rules for both, and
nobody needs it yet.

### 4. The theme's words are written in the HTML, in four languages

Built: `"words"` in `theme.json` ([bricks.md](bricks.md)), replaced from
`content/site.md`; Quattro's home takes its title from its text.

"Projects", "People", "Legal notice", the 404's sentences are
`<span lang="en">…</span><span lang="de">…</span>…` in five bricks.
Renaming "Projets" to "Travaux" is editing several files; a site in other
languages is editing every span. The home page writes "Studio Quattro"
itself instead of the site's title: the first bug a copy for Sans Titre
shows.

Comparable tools: Hugo's `i18n/<lang>.toml`, Ghost's `locales/<lang>.json`,
WordPress's `.po` files: the theme's words in one file per language, the
template naming them.

Not the pages' names and addresses: those are the client's already, in
each text's header (`title_fr: Projets`, `slug_fr: projets`). These are the
words the theme writes itself: a heading over a list, a link of the footer,
the 404's sentences.

Hugo does it in two layers: the theme's `i18n/` files give each word, the
site's own `i18n/` files replace the ones they name.

Decided, the same two layers:

- the designer gives each word of the theme, by name, in each language
  (`projects`: "Projets", "Projects"…), named in the HTML; the site works
  with these alone;
- the client may replace one, written as a header is, a field and its
  languages:

  ```
  projects: Nos travaux
  projects_en: Our work
  ```

- a name the theme does not have is refused, listing those it has; a
  translation missing is listed by a preview and refused by a send, as for
  a page's title.

The client writes them in `content/site.md`, with their other words for
the whole site (8). The home's title comes from its text, as every page's.

### 5. The HTML has to follow the CSS

Built: every image asks for the column the CSS names, at most.

A gallery tells the browser the width its images take (`sizes`, "two
columns" in a thumbnail's HTML), so it fetches the right file. A designer
who goes to three columns in CSS must change that line too, and nothing
tells them: the images are then heavier than needed, or blurred.

Comparable tools: Astro's and Next.js's image components ask for `sizes` by
hand too, or derive it from a layout named once (Astro's `layout`:
`full-width`, `constrained`). `sizes="auto"` lets the browser measure, for
lazy images only, and not in every browser yet.

Decided, the simplest: the designer names the column once in CSS,
`--width-text`, and every image asks for it at most; with none, the whole
screen. An image laid out in the column, beside the text or in a grid, is
then never blurred, nor heavier than the column needs. `auto` stays first
for a lazy image, where a browser measures it itself. The designer never
writes `sizes`.

### 6. Their errors are not in plain words

Built.

A value a brick does not know (`{{client}}`) stops the build with Node's
stack and "template: no value for {{client}}", without the brick's file.
Most theme errors do name their file in a sentence
(`theme/theme.json: …`), but come printed with the stack too.

Comparable tools: Hugo names `file:line:col` with the lines around it;
Eleventy and Vite print the file, the line and the cause, the stack
folded away.

Decided: a theme error is printed as a refusal is, framed: the file, the
line when there is one, the sentence, a little more technical than the
client's; the stack only with `--verbose`. Every error names its file.

Decided: in English for now, as for the developer, and adding a language
is simple: the designer's sentences are named and kept in a catalog, as the
client's are (`engine/messages/`), so a language is one file copied and
translated, added when a designer needs it.

### 7. A whole build per change, by hand

Built: `make site watch` ([interface.md](interface.md), "Preview").

Each CSS change is `make build` again, a whole build with Docker started
for it, then reloading the page.

Comparable tools: `hugo server`, `eleventy --serve`, `jekyll serve
--livereload`: the site is built again when a file is saved, the browser
reloads, and a CSS change is only the CSS.

Decided:

- the preview builds the site again when a file of `content/` or `theme/`
  is saved (and `site.json`, `build.js`), in a container that stays up
  (Node watches files on Linux by itself), and the CLI's own server, which
  runs on, serves the new `public/`: nothing is sent. `make site` stays as
  the client's interface calls it, and returns; watching is `make site
  watch`, which stays in the foreground, as `hugo server` does;
- the designer reloads the page (F5): nothing is added to the pages, a
  preview shows them as they will be online ([interface.md](interface.md)),
  which a reload script would break.

Built first, the build's time: a rebuild that shows the old page at F5
is worse than none. What a tool says of an image already converted (its
size, whether it moves), the favicon and the share card are kept in
`.cache/` under a hash of their source, as the converted images were; a
preview compresses its pages fast, a send at brotli's best
(`engine/lib/compress.js`). What is left of a build is mostly starting
Node, which a preview that stays up starts once (in Docker, the engine
container stays up between two calls).

### 8. Whose file is it: the zones of a site

Built: the client's words in `content/site.md`, the id in `site.json`,
`make new-site FROM=<example> TO=<folder>`, which keeps the example's content
to write over: a theme with a `theme.json` names every page it makes, and a
site without them does not build.

A site's folder does not say whose each file is. `content/` is the
client's, `theme/` the designer's, `engine/` and `reader/` the
engine's; the rest is mixed: `site.json` holds the client's words (the
title, the footer) beside the site's settings (its address, its languages, its weight limit),
`deploy/` holds the site's id and where it goes, and `build.js`, the
`Makefile`, `snapshot/` sit beside them.

The site's id shows what that costs. A site is known by the id in
`deploy/site-id`, versioned, so that it survives a new clone. A clone of
Quattro for Sans Titre carries Quattro's id: sent to a folder that holds
Quattro, it replaces it without a word, the very case the id is there to
stop ([deployment.md](deployment.md)). The id has to be changed, and
nothing says it is the designer's to change.

Comparable tools: Hugo keeps the site's settings (`hugo.toml`) apart from
its `themes/`; Netlify and Vercel keep a site's link to its host in a folder
of the site's own (`.netlify/`, `.vercel/`), apart from its theme, and out of
git; `hugo new site`, `npm create astro` and Eleventy's starters make a new
site with nothing of the example's identity.

Decided: every file at the top of a site falls in a named zone, the
client's, the designer's or the engine's. The designer has two: the theme
(the look, shared by copying its folder) and the settings of this site (its
id, its address, its languages, its host), never shared. The id is not in
the theme, or a shared theme would carry it again.

The zones, file by file:

- **the client's**: `content/`, all of it. Their words for the whole site
  (the title, who makes it, what they do, where, the description, the
  footer, the introduction of `llms.txt`) are `content/site.md`, a header
  alone, by the rule of every header; the theme's words they replace (4)
  go there too. A copy of the content is then `content/` alone, as
  `md2web.md` says: "une copie du contenu de mon site uniquement".
- **the designer's, the theme**: `theme/`.
- **the designer's, this site**: `site.json` (the address, the languages,
  the country, `authorType`, what the site asks of its pages), its id, and
  `deploy/`, whose host and login git ignores; `build.js`, the code of this
  site alone.
- **the engine's**: `engine/`, `reader/`, the `Makefile`, `snapshot/`.
- **made by the build**, ignored by git: `public/`, `.cache/`,
  `summary.md`.

Comparable tools: Kirby keeps a site's own fields in `content/site.txt`,
written as a page is, and its settings in `site/config/`; Eleventy and Decap
CMS put a site's global data in its content folder. Hugo and Jekyll mix both
in one configuration file, which is what `site.json` was.

`country` and `authorType` stay in `site.json`: codes for the search
engines (`CH`, `Organization`), not words the client reads again. A word
of the client's left in `site.json` stops the build, naming the file it
goes in.

Decided too: the id moves into `site.json` (`"id"`), so that `deploy/`
holds only what git ignores and a new site has one line to write.

Decided too: one command makes a new site from an example: its theme and
its text kept, a new id, no snapshot, the engine, the developer's tools
and the reader as subtrees.

### 9. No guide for a designer

Written: [designer-guide.md](designer-guide.md), not yet tried on a designer.

`bricks.md` is a reference, for whoever knows the engine. A designer has
nothing that says: where your CSS goes, how to see it, how to make a brick,
what a page is made of.

Decided: a guide for the designer's first hour, in the site they start
from (Linden), written last (it says what is built), tried on the person it is
written for. In English, as the docs; other languages when one is needed.

### 10. A font is said in three places

Built: [bricks.md](bricks.md), "`theme/theme.json`".

The file in `theme/fonts/`, its name in `theme.json` ("fonts", for the
preload), its `@font-face` in the CSS.

Decided: two places, both standard: the file in `theme/fonts/` and its
`@font-face` in the CSS. The engine already reads the CSS to rewrite a
font's address; the fonts it finds there are the ones it preloads, and
`theme.json` says nothing of them.

## Not covered by this trial

The trial changed the theme the way a designer would; it did not look at
the pages in a browser. What Sans Titre's design asks for is the next trial,
the designer's own.
