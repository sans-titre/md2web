# Your first hour as a designer

Draft: written from what is built, not yet tried on a designer.

You make a site's look; someone else, the client, writes its texts. This
page takes you from nothing to your own CSS on screen. You write CSS: the
engine writes the HTML, and you never touch its code. The reference of every
detail is [bricks.md](bricks.md).

## 1. Make your site

You need Linux, Docker, make and git (or, without Docker, a recent Node,
vips, avifenc and curl: [below](#without-docker)). Clone md2web, which holds
example sites of three sizes ([examples/](../examples/README.md)), and make
yours from the one closest to it: `blank`, a home and a style sheet;
`minimal`, Linden, a few pages in one language, a list of pieces with their
pictures; `complete`, Quattro, several languages, folders of entries and
bricks of its own. The first two are CSS alone: start from Linden.

```sh
git clone <md2web's address> md2web
cd md2web
make new-site FROM=minimal TO=../my-site
cd ../my-site
```

Your folder holds Linden's theme and texts, as an example to change, a
`site.json` with an id of its own, and the engine. It is a git repository
of its own: commit as you go.

## 2. See it, change it, see it again

```sh
make site watch
```

Open <http://localhost:8000>. Change `theme/style.css`, save, reload the
page: you see your change a second or two later. A text of `content/`
works the same way. Ctrl+C stops watching; the preview stays up until
`make site down`. `make site status` says whether it runs. The preview
answers on your machine only.

What you see is the site as it will be online: the preview answers its
addresses the way the host does (no extension, `/` to the reader's language,
a 404 in each language), and nothing is added to the pages for it.

### Without Docker

`NATIVE=1 make site watch` runs the same on your machine, with its own Node,
vips and avifenc. If one is missing, the command stops at once and names
what to install.

## 3. Whose file is it

| Folder or file | Whose | What |
|---|---|---|
| `content/` | the client's | the texts, their images, `site.md`: the site's title, footer, description, the nav's links |
| `theme/` | yours | the look: a style sheet, its fonts, a favicon, a share card; shared by copying the folder |
| `site.json`, `build.js`, `deploy/` | yours, this site only | its id, address, languages; where it is sent |
| `engine/`, `reader/`, `Makefile` | the engine's | never edited here |

Never copy `site.json`'s `"id"` to another site: it is how a host tells two
sites apart.

## 4. Your look: `theme/style.css`

It is your whole theme: the engine writes the HTML, and every page carries
this sheet.

At its top, the site's values, named by their role: `--color-text`,
`--color-background`, `--font-body`, `--size-body`, `--space-m`,
`--width-text`… Change them first: the rules below read them.

Every page is the same frame: a `<header>` (the site's name, `.site-name`,
and the nav, a `<ul>`), a `<main>` holding an `<article>` (the title in an
`<h1>`, then the text) and a `<footer>` (a `<p>`, then a `<ul>` of links).
A folder's page lists its entries in a `<ul class="entries">`, each a link
holding a picture and a title, and an image alone on its line is a
`<figure>`. The HTML says what a thing is, never how it looks: a list of
entries is a grid, a column of titles or a wall of pictures as your CSS
decides. The elements and classes are the contract
([bricks.md](bricks.md), "The engine's bricks").

Each page says what it is on its `<body>`: its kind (`home`, `page`, `list`,
`entry`, `not-found`), its name (`page-about`) and, for an entry, the folder
it is in (`in-work`), so `.home h1 { … }` styles one kind of page and
`.page-about h1 { … }` one page. The `<head>` is the engine's: a theme
writes none.

The nav is the client's, not yours: they name its pages in `content/site.md`
(`navigation:`, `footerNavigation:`), and the engine marks the page being
shown with `aria-current="page"`, which your CSS may style.

A font: in your site's folder, `md2web font add Inter` fetches a free font
once, from Fontsource (Google Fonts and other open fonts), and keeps it in
`theme/fonts/`: the regular and the bold, upright and italic, with its licence
and `inter.css`, the `@font-face` rules to paste in your CSS (a name of
several words goes in quotes: `md2web font add "Source Serif 4"`). In a
terminal it lists the font's variants first and asks which to keep (Enter alone
keeps the regular and the bold); give instead, in quotes, the address
fonts.google.com gives, and it takes the variants you chose there. The folder then carries the font: no network
afterwards, and your visitors never ask Google for it. `md2web` is what
`make install` links, or the `.deb` installs.
By hand: put its file in `theme/fonts/` and write its `@font-face` with
`src: url('/fonts/<file>')`. The pages preload it; nothing else to declare.
A font cut in subsets, as the command writes it, is preloaded by its latin
file only; the others load when a page's text needs them.

## 5. What the pages are made of

The engine makes every page from `content/`: `home.md` is the home
(`accueil.md` on a French site), every other `.md` file is a page, and every
folder is a list of its pages, by title, its own text the file of its name
beside it. Nothing to declare: a text added to `content/` is a page, and one
removed is gone.

## 6. The words your CSS lets a client write

A client writes `{right}` after an image, or a `::: hours` block, only if
your CSS names it as a class (`.right`, `.hours`): look at the end of
Linden's `style.css`. A word your CSS does not name is refused to them, at
its line, with the list of those it does. So the words a client may use are
the ones you designed.

To add one, write its rule: `{left}` after an image, the picture on the
left, is `.left` beside `.right`, and a text can use it at once. The class
goes on the image's `<figure>`; a `::: name` block is a `<div class="name">`
holding the Markdown between its fences.

Name the column your text is read in `--width-text` (`:root { --width-text:
40rem; }`, in px, rem or em): the engine sizes every image by it, so a
browser fetches the file the column needs. A picture beside the text or in a
grid is narrower: change the columns in CSS alone; nothing in the HTML
follows them.

## 7. When CSS is not enough

A theme may write its own HTML: a brick is a folder of `theme/bricks/`, and
one with the name of an engine's brick replaces it; a `theme/theme.json` says
which brick makes which page and the words the theme writes in each language.
Quattro does so, for its four languages and its folders linked to each other.
It is the high limit, not a place to start:
[bricks.md](bricks.md).

## 8. When the build stops

It says, in one sentence, which file to fix and why:

```
theme/style.css: a @font-face names /fonts/Inter-Regular.woff2, and theme/fonts/ has no Inter-Regular.woff2
```

Fix it and save: the preview builds again. `make site watch V=1` shows
everything the tools print, Node's stack included.

## 9. Before it goes online

`site.json`: the site's address (`"url"`), its languages, the first being
the one it is written in first. `md2web send` says what a send would
change, `md2web send --go` sends it (`make deploy production`, and `GO=1`, from
a checkout). The first one asks where the site goes and keeps it in
`deploy/.env`, never committed: do it on the client's computer, and they are
asked nothing. `make deploy local` first rehearses the send to an
Apache of your machine, which answers on port 8001.
