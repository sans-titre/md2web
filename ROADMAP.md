# Roadmap

What is left, at a high level: each line gets detailed and chosen in a work
session. What is built is described in `docs/`, how it was built in the git
history. Publication is far off, several large reworks come first.

What decides above this file: `system-architecture.md` (how the client,
the designer and the engine split the work), `md.md` (the Markdown of the
ecosystem) and `md2web.md` (the client, the designer, the bricks), in
`../../00-foundations/`. Where this file or
`docs/` says otherwise, the foundations win and the doc is fixed.

## Now: one name, installed and understood

For whoever installs md2web and runs it from a terminal. With md2pdf's (its
ROADMAP, "Now"), in this order, each on its branch:

1. **One name**, delivered: md2web's code and docs name md2pdf alone.
2. **Curly quotes**, delivered: the reader sets quotes and apostrophes in
   the text's language, as it sets the non-breaking spaces
   ([docs/reader.md](docs/reader.md)), and md2pdf pulls it.
3. **A `.deb`**, delivered: `md2web` installed as md2pdf is, nothing else to
   set up. The package is the engine: the official Node in `/usr/lib/md2web/`,
   the engine and the examples beside it, a site's own `engine/` run when it
   holds one; vips, avifenc, lftp, curl, bsdtar, ssh and sshpass are its
   dependencies. Built in the build image and tested on clean Debian and
   Ubuntu by the CI, published at a `v*` tag; `man md2web` and the README's
   install ([docs/architecture.md](docs/architecture.md), "The installed
   engine").
4. **What lives on the machine**, delivered: the package, the tools Debian
   supplies, a site's folder and its cache, the preview's server and its
   port, the network a send and a video use, in `docs/architecture.md`
   ("What an installed machine holds").

## Jump: the docs, from a stranger's first page

For whoever meets md2web with no one to ask. Tried from outside on the
remote's `main`: the README's first line says "a static site generator", and
its promises (Markdown, a theme, light pages, several languages) are every
generator's; what no other refuses, a text outside the designer's
declaration, comes much later. A plain `hello.md` reached its page in nine
tries, the refusals clear and leading once a site existed: `make site` at the
engine's root ended on "Invalid JSON… ENOENT", `make new-site` with no git
identity stopped halfway then refused its own folder, the page asked for a
`title:`, then refused its `# Hello`, the failed build leaving a page with
two titles in `public/`.

1. **The README, our way of working first**, delivered: short, in words a
   stranger to technology follows; the promise, the three roles, one
   refusal as the client reads it, one text for the web and print, a site
   checked before it leaves, how to try it; what every generator says goes
   to the developers' section at the end.
2. **The client's guide**, delivered:
   [docs/client-guide.md](docs/client-guide.md), a plain page, the answers
   it gets, the page in the preview.
3. **Nothing half done**, delivered for a new site: `md2web new` and `make
   new-site` ask git who commits before they write, and say how to tell it.
   A refused build still leaves its pages in `public/`: open, below.
4. **The path pinned**, delivered: `dev/test/client-guide.test.js` runs the
   guide's texts and the README's example, read from the files, through
   their answers.

## Jump: a font by its name

For the designer who wants a free font, Inter say, and does not know what a
`woff2` is: today they find the files, in the format each engine reads,
write the `@font-face` and keep the licence, by hand. One command, the same
in md2web and md2pdf, fetches it once from
[Fontsource](https://fontsource.org/docs/api/font-id) (Google Fonts and
other open fonts, each file pinned to a version) and puts it in the theme's
or the template's folder, which keeps it for good: no network afterwards,
the folder copied carries it, and a visitor never asks Google for it. The
engine chooses the format (`woff2` for md2web, `ttf` for md2pdf); the
designer never does. Every subset the font has is taken: a page loads only
those it needs, a PDF embeds only the characters it prints. Each engine
writes its command in its own language, the two alike by one spec
([docs/font-add.md](docs/font-add.md)):
past the font found, md2web keeps a file per subset, md2pdf merges them into
one, as WeasyPrint mixes up the glyphs of a font split in two. In this order,
each on its branch:

1. **By its name**, delivered: `md2web font add Inter`
   ([docs/cli.md](docs/cli.md), "Batch 8"), and `md2pdf font add Inter
   --template poster`: the regular and the bold, upright and
   italic, in the folder's `fonts/`, with the licence and the `@font-face` to
   paste; a name Fontsource does not know, or a font whose licence does not
   let it be embedded, refused in plain words. Of a font cut in subsets, the
   engine preloads the latin file alone.
2. **From an address**, delivered: the address fonts.google.com
   gives (`…/css2?family=Inter:wght@400;700`) is read for the family and the
   variants it chose, several `family=` being several fonts, each added; the
   address itself is kept nowhere, and one of another host is refused.
3. **The variants chosen in a list**, delivered: in a terminal,
   for a name alone, the family's variants listed, numbered, upright then
   italic, to pick by their numbers (Enter alone keeps the regular and the
   bold); `--weights 300,700` and `--italic` / `--no-italic`, or an interface
   (never asked, with `--json`), give them instead.

Shared out: the main agent writes the spec, in md2web's `docs/` (Draft);
then one subagent on Sonnet per engine and per step, from that spec; the
main agent reviews.

## Jump: tests a laptop runs

For the developer on a laptop with little memory: `make -C dev unit` took
a minute alone, several on a busy machine, so the loop of work was slow and
two suites at once froze the machine; its memory, measured, was not the
cause. Measured: most of the unit tests' time is spent
in builds of a copied example whose image cache starts empty (a build with a
warm cache is many times faster); the engine run as a process costs little
beside that.
The rules: [docs/tests.md](docs/tests.md) (Draft).

1. **Unit tests in seconds**, delivered: the CLI's tests and the client's
   guide are in `dev/test/process/`, run by `make -C dev integration` after
   the examples, without the coverage; what they left uncovered (`action`,
   `building`, `preview`, `publish`, `rehearse`, `validate`, `tools`) is
   covered in unit with fakes, the coverage floor kept.
2. **One cold build per file**, delivered: a test file that builds does it
   once in its `before`, and its copies carry the warm `.cache/`.
3. **A ceiling on parallel files**, measured: none is needed, Node's own
   default is the fastest and stays far below a laptop's memory;
   `TEST_CONCURRENCY` lowers it.
4. **Which suite when**, delivered, in `.github/CONTRIBUTING.md`: `TESTS=`
   while working, `make -C dev test` before a merge, the package in CI.

Shared out: the main agent writes the rules (Draft) and measures before and
after; one subagent on Sonnet, then the same for md2pdf, never at once.

## Jump: tests from real cases

For whoever reads or changes a test: they should say what a person does,
not every path of the code. A coverage floor of 99 % (no one's decision:
an agent set it at the figure it had reached) made each defensive branch a
test: `font add` has some fifty tests for a dozen cases a designer meets.
The angle: [docs/tests.md](docs/tests.md), "The angle of a test".

1. **No floor**, delivered: `make unit` reports the coverage, read against Google's
   benchmarks, and stops on none.
2. **The largest test files rewritten from that angle**, delivered:
   `font-add`, `theme`, `reader-read`; the cases a person meets and the guards against
   harm kept, each named in a person's words.
3. **The angle in `.github/CONTRIBUTING.md`**, delivered, where a contributor reads
   how to test.

Shared out: the main agent wrote the angle; one subagent on Sonnet per
repository, md2web then md2pdf, one test file at a time; the main agent
reviews what each removed.

## Jump: a first public release

For whoever gets the link of a release page and installs md2web from it, with
no one to ask: the page says in a few lines what md2web is and does, then how
to install it; the trials that led there stay in git.

1. **The CI green**, delivered, as it is.
2. **A release note read in a minute**, delivered: each version
   of `CHANGELOG.md` opens on a short summary for whoever installs it; the
   release page shows that summary and the install, never a list of
   commits. A tag with no section of its own in the changelog is refused
   before anything is built.
3. **v0.1.0**, delivered: md2web's first release, and its `CHANGELOG.md`.
4. **Public**, delivered, then tagged.

Shared out: the main agent alone, a small jump in both repositories.

## Jump: what a first site in two languages trips on

For the client who adds French to a site made from Linden, and the designer
who places its language menu: seven things stop them or look broken today.

1. **A list's piece anywhere on its line**, delivered: `<div>{{> language
   page.languages}}</div>` puts the pieces in where they are written, instead
   of going out as it is. Alone on its line, nothing changes.
2. **Curly apostrophes in titles**, delivered: `title: Banc d'entrée` reads as
   the text does, in the `<h1>`, the lists, the menu and the page's `<title>`;
   so does every text of a header and of `site.md`.
3. **One build at a time**, delivered: `md2web build` while `preview --watch`
   rebuilds says in plain words that a build is running, never a Node stack,
   and runs once the other ends.
4. **A build in one language**, delivered: every line it tells comes from the
   messages' catalogue, in French or in English, never both.
5. **"Add a language" in the client's guide**, delivered: what to write, in
   `site.json`, `site.md` and a text (`+++ en`, `title_en`, `slug_en`), its
   example run by the guide's test.
6. **A title is text**, delivered: `<` and `&` in a header's text or in
   `site.md` are shown as typed, never read as HTML.
7. **A text is read once**, delivered: `{{title}}` written in a text is shown,
   never filled nor a reason to stop; a `<` in a page's first sentence is a `<`
   in its description.

Its release is the next jump's.

Shared out: the main agent alone, small fixes in code it has already read.

## Jump: completion in the shell

For whoever types `md2web` in a terminal and does not know its commands by
heart: Tab says what can follow, in bash and in zsh. No release goes out
without it.

1. **What Tab gives**: the commands (`md2web pre` → `preview`, `font` →
   `add`), the options of the command typed and of no other (`preview --` →
   `--port`, `--watch`…), the examples after `new --from`, folders for `new`
   and `copy`, the `.zip` files for `restore`. In zsh, a line says what each
   command and option does.
2. **Installed with the command**: by the package, in the folders both shells
   read by themselves, nothing to set up; by `make install` too, which says
   the line zsh needs.
3. **Never behind the command**: one file per shell, written by hand as the
   `man` page is; a test holds both to the commands and options the engine
   reads, and runs them in a real bash and a real zsh.
4. **v0.2.0 ready to tag**: a minor release, as it adds something; its
   `CHANGELOG.md` section takes in the fixes written for 0.1.2.

md2pdf's comes in a jump of its own.

Shared out: the main agent alone, two short files and their tests.

## 1. Protect the engine

The net is in place: `make lint`, `make test`, the CI, the snapshot of the
example site, a unit test per module ([CONTRIBUTING](.github/CONTRIBUTING.md)).
Left:

- **The same ways as md2pdf**: its `make` targets, CI, checks and coverage
  line up with this repository's. Left on md2pdf's side: its tests cover what
  needs them, as here.
- **Strict typing**: `strict` is on, `noImplicitAny` apart, which would ask
  for hundreds of annotations with nothing to find: module by module, or
  never.

## 2. Next: editing a site

The client's three actions (`md2web.md`: preview, send, keep a copy of the
content) and its refusals in plain words are built
([`docs/interface.md`](docs/interface.md)), and what they say as data, for
an interface ([`docs/interface-output.md`](docs/interface-output.md)).
The client's syntax is frozen ([`docs/syntax.md`](docs/syntax.md),
section 3) and the engine, the examples and the sites follow it.

Left, in this order:

0. **The shared reader**: built ([`docs/reader.md`](docs/reader.md)), for
   Sans Titre's client, who writes the same Markdown for the site and for
   the PDFs.
1. **The designer's workflow**: every point the trial found is built
   ([`docs/designer-workflow.md`](docs/designer-workflow.md)). Left: the
   guide ([`docs/designer-guide.md`](docs/designer-guide.md)) tried on Sans
   Titre's designer, and what their own design asks for.
   The `md2web` command: built ([`docs/cli.md`](docs/cli.md)), one door
   for a terminal and `make`, answering as `md2pdf` does, the ground for one
   interface over both tools.
2. **A preview without Apache or Docker**: built
   ([`docs/architecture.md`](docs/architecture.md), "The preview is served by
   Node").
3. **The interface itself**: it calls the engine's CLI, never `make`.

Noted, not urgent: redirects declared in `site.json` (a renamed page keeps
its old address).

Later:

- An SPDX header (`GPL-3.0-or-later`) on every file, as md2pdf's carry.
- Installed, the settings of a send (`SEND_URL`…) are typed in the
  environment, and a send without them ends on a Node stack: `deploy/targets.mk`
  and `deploy/.env` are make's, and the pinned host key is still made by hand.
  A file the CLI reads itself, with `make deploy trust` below.
- Installed, `md2web rehearse` finds no local server (the local Apache lives in
  Docker) and tells it as "stop it (make docker remove)": say so in plain words.
- Outside a site's folder, `md2web build` and the others end on "Invalid JSON in
  …/site.json: ENOENT", where `engine/md2web` said "run it in a site's folder":
  the CLI tells it in plain words, as whoever installs the package will meet it
  first.
- The designer's first hour ([docs/designer-guide.md](docs/designer-guide.md))
  starts from `make new-site`: an installed one starts from `md2web new` then
  `md2web preview`.
- `md2web --version`'s id is `git rev-parse --short`, which grows with a
  repository's size: a fixed `--short=N` if an interface compares the ids.
- A `--port` that is not a number is told as a server that does not start
  (`preview-not-started`), not as a wrong use.
- `send` alone ends on "Nothing was sent" without saying how to send: `make`
  adds its own "add GO=1" line. Once batch 6 makes `make` a line calling
  `md2web`, the plan's line names `--go` (or `GO=1`) itself.
- A push that redates main (safe-push) leaves `engine-split` and
  `reader-split` behind: `make subtree split` then refuses, and the two are
  made again from nothing. Make it say so, or do it.
- The engine preloads every font of the sheet, even one used on a few pages
  (Léa's Ronzino); an entry's share card is the site's, not its picture.
- `font add` with fewer variants than an earlier run for the same font leaves
  that run's other files in `fonts/`, which its new `.css` no longer names.
- An image inside a block that takes lines (`::: contact`) is refused as
  "must be alone on its line", though it is: say that the block takes no
  image. "A note written twice" points at the first one, not the repeat.
- `markdown.test.js` proves again what `reader-read.test.js` proves (caption
  quotes, `{…}` after a space, a block of pairs): one claim, one level.
- From the first release: each bug reported gets its test, in a folder of
  its own named by the report, as Eleventy's `test/_issues/`.
- `font add`'s answers share their ids across the two engines, not all
  their values: `font-unreachable` (`host`, `status` here; `address`,
  `reason` in md2pdf) and `font-licence` (`license`, `known`; `licence`,
  `accepted`). Align them before an interface reads both.
- `font add` on a font cut in numbered slices (Noto Sans JP): only its named
  subsets are taken, and its `japanese` one comes with no `unicode-range`
  from Fontsource, so every page preloads it.
- A send that says where it is, after Léa's site is online: her first
  send read an old WordPress of 8,306 files for minutes after "Connexion à
  l'hébergeur…", silent, and seemed stuck. Each long step on one line
  updated in place, its dots moving at least: the host read ("Premier
  envoi : lecture du serveur… 3 200 fichiers", told it may take minutes
  the first time), the removals and the files sent counted ("Suppression…
  1 000 / 8 306"), the address and the time it took at the end; the counts
  read from lftp's output as it comes, `V=1` keeping the raw one. As rsync's
  `--info=progress2` or a host's CLI does.
- `make deploy trust`, after Léa's site is online: the first contact
  with a host over sftp, made once, as ssh's own "yes/no" or a CI's
  `ssh-keyscan` step. Today it is two commands in a comment of
  `targets.example.mk`, missed when that file is renamed, and a send
  without `deploy/known_hosts` is told as a host refusing the connection.
  What it does:
  - reads the address from `deploy/targets.mk`; over ftp, says there is
    no key to pin, and stops;
  - asks the server for its key (ed25519), and shows its fingerprint
    (`SHA256:…`) and where to check it: the host's client area, or a
    connection from another network;
  - writes `deploy/known_hosts` only on an answer of yes; it writes
    nothing on the host, so no `GO=1`;
  - the file already there with the same key: says so, changes nothing;
    with another key: refuses, shows both, and replaces it only on an
    explicit yes (a host moved, or someone in between);
  - a send without the file is refused in plain words, naming the
    command: "the host's key is not pinned: make deploy trust".
  Its words are the client's (`engine/messages/`), its doc
  `docs/deployment.md`, and the comment of `targets.example.mk` points to
  it. Tested: the file written on yes only, the same key, another key, a
  send without the file.
- A font named in the CSS (`font-family: 'Inter'`) with no `@font-face`:
  the browser takes another, and nothing says so.
- The engine's frame has no language menu: a site in several languages with
  no theme of its own cannot switch language. A theme's own `frame` brick
  then needs `frame-nav`, `frame-link` and `frame-footer-links` copied, each
  told missing one at a time ("theme/bricks/: no frame-nav.html").
- A site with no `footer:` in `content/site.md` shows the word "undefined" in
  the engine's frame: the footer is not a required word, and an absent one
  is written as text. Leave the line out, or refuse the site.
- The engine has no `video` brick: a video address in a text of a site with
  none of its own is told as a brick missing.
- A list's own text has no Markdown copy, no line in `llms.txt` and does not
  describe its page: the site's description stands.
- `llms.txt` and `sitemap.xml` of a site with no `theme.json` list its pages by
  file name, not in the order of its `navigation:`: Linden's Services comes
  after its legal notice.

- A build run while `make site watch` rebuilds stops on an image: both
  write the same `.cache/avif/` files.
- An image beside the text (Léa's `droite`, coded in her first minutes):
  either one generic brick any site takes at once, or nothing; to discuss.
- A `theme.json` with no `imageWidths` takes the engine's (800 and 1600), as
  a theme with no `theme.json` does: required today, Quattro writes the
  engine's own.
- An entry whose brick takes no date is handed `year` as an empty text, so a
  piece that writes it (Quattro's `list-entry`) leaves an empty
  `<span class="year">` in the people's list: a `years` list of one or none,
  as `thumbnails` is.
- Quattro's project and person pages have no space under their title, unlike
  its text pages: one rhythm for every article.
- A `:::` brick's lines found by their order (Léa's postcard, its message
  the first line): named instead, the brick declaring the labels it takes.
- How Kirby, Grav and others describe a brick (labels, named lines,
  restrictions): [docs/brick-description-research.md](docs/brick-description-research.md).
- md2pdf reads its stylesheets with `reader/`'s function (`classesIn`)
  instead of its own `styled.ts`.
- A theme's `@import` is read for the words its CSS names, but a page carries
  `style.css` and the bricks' CSS only: inline the imported files, or leave
  the imports out of the reading.
- A word of the CSS on a block's fence (`::: hours {wide}`): refused today,
  a block taking no `{…}`.
- Dashes typed as `--` and `---` set as – and —, as the quotes are: a
  language's typography too, markdown-it's `replacements` left off today.
- Not `sharp` for the images, which would be the engine's first dependency
  and change them: the `.deb` takes vips and avifenc from the system.
- The preview shown on a phone of the same network: an option asked for on
  purpose (`hugo server --bind`), the preview answering on this machine only
  by default.
- `make unit` takes twice as long since the CLI's tests build a real site
  several times: one build shared by those tests would win it back.
- `make site watch` repeats the build's warnings (the drafts) at every
  save: say them only when they change.
- `make new-site-test` runs in `make test`, not in CI, whose checkout of one
  commit has no history to split: a CI with the whole history would run it.
- `once` (`reader/refusal.js`) keeps the data of the last of two equal lines,
  its comment says the first; harmless while equal lines carry equal data.
- A note written twice (`[^1]: …` two times): markdown-it-footnote keeps the
  last, with no word about the first.
- A refusal finds its line by the first line holding what was written: two
  equal lines (two `####` of the same title) are told once, at the first's.
- What a site leaves out of the W3C's check (`W3C_IGNORE`) is read from the
  environment, which `make` must hand over in batch 6; in `site.json`,
  `md2web check` alone would know it.
- `summary.md` reads a page's body without undoing its entities: a first
  sentence with an `&` is told as the site's description, "no body of its own".
- The process tests could take their `.cache/` from the examples' own, which
  `make integration` has just built: no cold build left in a file.
- `engine/lib/tools.js`: the type comment of `check` sits above `SITELESS`, so
  `check` is typed from its destructuring, `address` required.

## 3. Reworks, before publication

One at a time, tests green, never a rewrite from scratch.

- **Architecture**: done as planned
  ([`docs/architecture.md`](docs/architecture.md)); a site gets the engine
  as git subtrees.
- **The client's syntax**: `md.md`'s base names SVG images, which the
  engine does not take yet.
- **CLI**: consistent `make` targets.
- **Theme**: a specimen page.
- **Deployment** ([`docs/deployment.md`](docs/deployment.md)): a wrong
  password given up at once, a ceiling on removals, checking the site online,
  a rollback.
- **An empty list and its heading**: on BL, an object no project names
  (Zebralab) shows "Fait partie de" over an empty list
  (`theme/bricks/object/object.html`; its comment says `skeleton.css` hides
  it, which no longer holds). The section has to go when the list is empty:
  see whether the engine or the theme does it, for Quattro's `inverse` lists
  too.
- **Build speed**: rebuild only what a changed text touches.
- **The page's body class**: it is the brick's name, so a brick using its
  own name as a class (`.galerie` in `galerie`) turns the whole page into
  that, silently, the HTML still valid. Warn, or give the body another
  name.
- **Between a page and a list**: a subfolder is a generated list or
  nothing, and an entry needs a brick of its own only to take a thumbnail,
  every field being required. See whether a plain page can live in a
  subfolder, and a field be optional.
- **`image` and `img`**: two bricks whose names do not say which is which.
  Name them after what they write: `figure` (the image, its frame and
  caption) and `img` (the tag alone, shared).

## 4. Features, to choose from

- **Blog and feed**: dated collections, Atom. Kept for later.
- **Periods**: a date that spans years (`2021-2022`, `2024-`), still sorted.
- **Connections** ([`docs/are-na.md`](docs/are-na.md)): credit per image,
  attachments, backlinks; an Are.na importer.
- **Getting found** ([`docs/getting-found.md`](docs/getting-found.md)): field
  notes, facts page, page weight in the footer, opt-in "made with" credit.
- **Accessibility**: reduced motion, skip link, button names, contrast check.
- **Lightness**: EcoIndex at build.
- **Mac**, after full Linux support: TextEdit's smart dashes on `---`,
  AppleDouble `._x.md` files read as pages, screenshot names with spaces,
  RTF saved as `.md`, Biome's binary for Apple Silicon.

## 5. After publication

The repository is public from its first release (above), with no audit first.

- `.editorconfig`.
- The private site consumes the generator; its signature feature moves to its
  theme.

## Decisions still open

- Public name (`md2web` is a working title, and a GitHub `md2web` already
  turns Markdown into HTML). The licence is decided: GPL-3.0-or-later, as
  md2pdf.
- Who it is for: artists' portfolios only, or any small site. Seen from
  outside, its neighbours are Publii (a desktop app over a generator, sent
  by FTP or SFTP) and Kirby (text files, a designer and a client), not Hugo
  or Zola.
- A build refused at Verify leaves its pages in `public/`, which a running
  preview serves: emptying it there would blank the designer's watch at
  every mistake, which `designer-workflow.md` (7) chose to keep; a last good
  build kept aside, as Hugo's server does, or nothing.
- A first text starting with `# Title`, the most natural Markdown: taken as
  the title when the header has none, or refused as today; for both engines,
  the reader being shared.
- The theme extension point: what a theme may add, and how.
- Hosts supported out of the box: Apache today; most others need nothing.
- CSS inlined in every page or one cached file: measure on 20+ pages.
