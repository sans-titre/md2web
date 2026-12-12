# How the engine works

The build and the send, step by step. The whole, from the interface to the host,
is in the README ("For developers"). Each module also says what it is for in its
first comment; this page only shows how they join.

## What a build does

`build.js` drives the engine in four steps (`prepare()`, `read()`, `write()`,
`verify()`), in this order; a call made at the wrong step stops the build
(`engine/lib/site.js`). What the pages are made of is `theme/theme.json`
(`"home"`, `"pages"`), or with none the engine's bricks and what `content/`
holds, what they say is `content/`: `tree.js` reads the one and the
other, and writes each page from the brick that is named for it. The one
plug on the engine is `site.write({ <brick>: (values, page, lang) => ({ … })
})`: the values a page's brick declares `computed`, which the site computes
(`computed.js`, [bricks.md](bricks.md)).

```mermaid
flowchart LR
    subgraph P["1. Prepare"]
        direction TB
        Empty["empty public/"] --> Config["config.js<br>site.json"] --> Theme["theme.js<br>theme-settings.js: theme.json<br>bricks.js: HTML, CSS, JS<br>fonts under hashed names"]
        Theme --> Context["build-context.js<br>what every text is given"]
    end
    subgraph R["2. Read"]
        direction TB
        Source["source.js<br>header, text per language"] --> Markdown["markdown.js<br>reader/: Markdown → blocks<br>data, no theme HTML, no file touched"]
        Markdown --> List["content.js, settle()<br>every image, video and thumbnail<br>named: one list, prepared in one pass"]
        List --> Images["images.js<br>AVIF ladder, WebP if animated<br>.cache/avif"]
        List --> Video["video.js<br>facade, .cache/video"]
        Tree["tree.js<br>theme.json pages → files and folders"] --> Source
        Source --> Check["checkContent()<br>missing alt text"]
    end
    subgraph W["3. Write"]
        direction TB
        Text["text.js<br>blocks → HTML, by the bricks<br>which bricks the page used"] --> Pages["pages.js<br>one page per language<br>CSS and JS of the bricks used<br>jsonld.js<br>document.js: head, body"]
        Pages --> Brotli["compress.js<br>.br beside each page"]
        Pages --> Md["llms.js<br>Markdown copy"]
        Pages --> Finish["finish()<br>links resolved<br>per language"]
        Finish --> Files["site-files.js<br>favicon, share card, llms.txt<br>sitemap, robots.txt, .htaccess<br>.cache/routes.json"]
        Finish --> Output["output.js<br>writes public/"]
        Files --> Output
    end
    subgraph V["4. Verify"]
        direction TB
        Budget["budget.js<br>page weight"] --> Links["links.js<br>dead links"] --> Summary["summary of the build"]
    end
    P --> R --> W --> V
    V --> Out[("public/")]
```

- **Refusals.** A text that is wrong stops the build with a sentence from
  the reader's catalog (`reader/messages/<lang>.json`) or from
  `engine/messages/<lang>.json`, in the site's first language: the person
  writing it reads it as is, no stack. The functions are the reader's
  (`reader/refusal.js`), which `engine/lib/refusal.js` adds the engine's
  sentences to. An interface reads the same as data with `--json`
  (`tell.js`, [interface-output.md](interface-output.md)).
- **The designer's errors.** A theme, a `site.json` or a `build.js` that is
  wrong stops the build the same way: a sentence from
  `engine/messages/designer/<lang>.json`, English only for now, naming the
  file to fix (`designer.js`); Node's stack only with `--verbose` (`V=1`
  from make). What is
  the engine's own mistake, or a tool's failure, keeps its stack.
- **The theme is bricks.** The engine ships its own (`engine/bricks/`), loaded
  first: a theme needs none, and a brick of the theme with the same name
  replaces the engine's ([bricks.md](bricks.md)).
  `theme/bricks/<name>/<name>.html` is a brick; the
  other `.html` files of its folder are the pieces only it uses
  (`facts/fact.html`, `skeleton/language.html`), and a piece several
  bricks use is a brick of its own (`img`, written in place with `{{> img}}`).
  The engine finds a piece by the name of its file, wherever it sits, so a name
  is in one place only. The bricks a text names, an image line, `{wide}`,
  `{invert}` or `::: strip`, are declared by their own folders
  ([bricks.md](bricks.md), "The bricks a text names"). What a page is follows from where it sits, not from its
  brick: the 404 is kept out of the indexes, the home carries the site's
  structured data; an entry asserts nothing the content does not say. The
  recipe the bricks are heading to is in
  [bricks.md](bricks.md).
- **The document is the engine's.** The frame brick writes what goes inside
  `<body>`; the engine writes the doctype, the whole `<head>` and the `<body>`
  element with its classes (`document.js`, `engine/document.html`,
  [bricks.md](bricks.md)), so that a designer's theme holds no head to get
  wrong.
- **A brick may bring CSS and JavaScript.** Its folder may hold `<name>.css`
  and `<name>.js`, the theme's own; the engine finds them without being told.
  A page inlines those of the bricks it uses, and of the pieces they put in,
  the frame's first, then the others' by name (the order is the cascade's): a
  page with no video has no video CSS and no video script. A theme with no
  `.js` has pages with no `<script>`.
- **Read is data, Write is HTML.** Reading a text makes blocks: the shared
  reader reads it (`reader/`, [reader.md](reader.md)), `markdown.js` is
  md2web's part. A block is the HTML CommonMark writes, and for an image, a
  video, a group or a block of text, the brick's name and what it is handed.
  The bricks make the HTML when the page is written (`text.js`), in the
  language of the page, and say which they used: that is how a page knows what
  to carry. The text of a page is `description` on its entry, `{ en: blocks,
  de: blocks }`.
- **What a text names is prepared once, at the end of Read.** The reader
  touches no file: an image or a video is a block that says what was written,
  empty until its file is found. Each text lists what it names, its images and
  videos and its header's thumbnail; once every file is read, `settle()`
  (`content.js`) prepares the whole list in one pass and fills each block. A
  refusal there is noted and the pass goes on: a text with three missing images
  says the three at once, and a draft that cannot be prepared is left out of a
  preview, its refusals told as a warning.
- **Handed down, not set.** What a text needs to be read (the site's paths,
  the image widths, the theme's bricks a text names and their pieces, the
  classes its CSS names) and what the build gathers
  while reading (each image's URL, the images without alt) is one object made
  at Prepare (`build-context.js`) and passed to each text. Two things stay set
  once for the whole process, one build being one site: the site's languages
  (`i18n.js`), and the language and folder its refusals speak from
  (`reader/refusal.js`).
- **Made, then written.** The pages and the site's files are made as a list
  of files and written by one module, `output.js`, once the last is made. The
  images and the fonts are the exception: converted while the site is read, the
  images in one pass at the end of Read, from a cache.
- **What a tool made is kept.** `.cache/` keeps, under a hash of their
  source, every image converted, what vips says of a master (its size,
  whether it moves), the favicon and the share card: a rebuild asks a tool
  only for what changed, and a preview is built again at every save. The
  pages' brotli is the one thing done again each time, fast for a preview,
  at its best for a send (`compress.js`).
- **Deterministic.** Built twice from the same sources, `public/` is identical
  byte for byte. Images, fonts and other assets carry a hash of their content
  in their name; pages keep fixed names. That is what lets a send compare
  hashes rather than dates.
- **Nothing half done.** The build empties `public/` first and a failed step
  stops everything: a send never meets a site the build refused.

## What a send does

`make deploy production GO=1`, or `send --go` from an interface. Without
`GO=1` or `--go`, it stops after the plan and says what it would send and
remove.

```mermaid
sequenceDiagram
    participant C as publish.js
    participant B as build.js
    participant S as send.js
    participant P as plan.js
    participant L as lftp.js
    participant H as The host

    C->>B: build the site
    B-->>C: public/
    C->>S: send(host)
    S->>L: look (first session)
    L->>H: get .ht-site-manifest.json
    alt the host has a manifest
        H-->>L: path → sha256, site id
    else none, or unreadable
        L->>H: list the folder once
        H-->>L: every file, content unknown
    end
    L-->>S: what the host holds
    S->>P: public/ set against what the host holds
    alt the manifest names another site
        P-->>S: refuse, nothing is touched
        S-->>C: other-site
    else
        P-->>S: folders, files to add, to replace, to remove
    end
    Note over C,S: dry run: the plan is the answer, nothing is written
    S->>L: run (second session)
    L->>H: manifest, files about to change marked unknown
    L->>H: folders, then new files, then changed ones, .htaccess last
    L->>H: removals, then emptied folders
    L->>H: manifest, as the site now is
    L-->>S: done
    S-->>C: sent
```

- **The host is read once.** The manifest holds every file with the sha256 of
  its bytes: one file read says what is there, whatever the size of the site.
  A folder with no manifest is listed once and mirrored (what the site lacks
  is removed).
- **The plan is the engine's, the transport is lftp's.** `plan.js` knows
  nothing of any host; `lftp.js` speaks ftp, ftps and sftp, the protocol being
  the one written in the host's address. Another kind of host needs three
  operations: read a file, write one in place of the old, remove one.
- **The order keeps the site whole.** What new pages point to goes first, the
  `.htaccess` last, the removals after it. Each file goes under a temporary
  name next to its own, then is renamed: a visitor gets the old file or the
  new one, never half.
- **An interruption is recoverable.** The manifest is left before anything is
  touched, the files about to change marked as unknown, and again at the end:
  the next send writes those files again or removes them.
- **A site is known by its id**, the `"id"` of its `site.json`, not by its
  address.

## The preview is served by Node

`make site` builds, then the CLI starts a server of its own, `serve.js`:
Node's `http` alone, no dependency, no Apache, no FTP. What a client needs to
preview is what builds the site. `hugo server`, `zola serve` and Eleventy's
dev server do the same, serving the folder they built; none of them starts the
host's own server. What they cannot promise is that the preview answers as the
host does. Here the host's answers are written by the build, and the preview
reads the same data.

```mermaid
flowchart LR
    Pages["pages, languages<br>the site's host"] --> Routes["routes.js<br>the table of addresses"]
    Routes --> Htaccess["htaccess.js<br>.htaccess in public/"]
    Routes --> Json[".cache/routes.json<br>not sent"]
    Htaccess --> Host[("The host")]
    Json --> Serve["serve.js<br>the preview"]
    Public[("public/")] --> Serve
    Preview["preview.js<br>starts, stops, asks"] --> Serve
```

- **The table of addresses** (`routes.js`) is what the `.htaccess` says that
  depends on the site, computed once as data at the Write step: the site's
  host, whether several languages open the URLs, the languages and the default
  one, the addresses a page had before it had a language, each language's 404
  page. `htaccess.js` renders it into the template and nothing else; the build
  also writes it to `.cache/routes.json`, beside the `.htaccess` and not in
  `public/`: a send would put it online, and it is the preview's alone.
- **The rules that are the same for every site** stay in the `.htaccess`
  template (`engine/docker/apache/.htaccess`); `serve.js` writes them as code,
  each beside a comment naming the template's section. `make check` is what
  holds the two together: the same questions are asked of a throwaway Apache
  and of the server, both given the same `public/`, so a rule that one answers
  and the other does not fails the check
  ([languages.md](languages.md), "Redirects").
- **What it answers**, in the template's order: `/index.html` and `/index` to
  `/` (301); a trailing slash taken off (301); `.html` taken off (301); `/` by
  `Accept-Language`'s first entry, else the default language (302, `Vary:
  Accept-Language`), none on a site of one language; the old addresses (301);
  an address with no extension to its `.html` file; the `.br` beside it when
  the browser takes brotli; any other address the 404 of its language, else the
  default's. The content types of the template, the year's `Cache-Control` on
  woff2, avif and webp, `X-Robots-Tag: noindex, nofollow` on any host but the
  site's own, `nosniff` and the referrer policy. The table is read again at
  every request, so a build that rewrote it is seen at once, without a restart;
  without one (nothing built yet) it answers 503.
- **Left out, the host's alone**: HTTPS, the one name (`www.`), the refusal of
  a copy in a subfolder, gzip. Nothing on a local address needs them. A path
  that leaves `public/` (`..`, an encoded one) is a 404; only `GET` and `HEAD`
  are answered. It listens on this machine only (`127.0.0.1`).
- **Run as a program**, `node engine/lib/serve.js <port> <public folder>`: it
  binds the port (0: any free one), prints the port it got on its first line
  and serves until it is stopped. A port held by another program is an exit
  status 1 and `serve: EADDRINUSE` on stderr, nothing on stdout.
- **The CLI starts it and lets it go** (`preview.js`): detached, in a session
  of its own, so that neither the CLI's end nor Ctrl+C reaches it; the CLI reads
  its first line, the port, then closes the pipes. A server that says no port
  within a few seconds is `preview-not-started`, a port held by another program
  `preview-port-busy`. The pid and the port are kept in `.cache/preview.json`.
- **The CLI knows whether it runs**, and trusts nothing it merely read: a
  machine restarted keeps the file while its pid may be another program's. So
  the pid must be alive and, where the system says what a process runs
  (`/proc`), be `serve.js`, and the port must answer. A file whose pid fails is
  stale and removed; `stop` only ever signals a process that is alive and is
  `serve.js`, never a number that has become another program's. One preview
  per site: asked again, the CLI finds it; asked for another port, it moves
  it. With `--watch` the server is started first, then the site is built
  again at every save (`watch.js`), and nothing is sent.
- **The tools are looked for before anything runs** (`tools.js`): what each
  command needs on `PATH`, Node's major, one catalog line for what is missing
  ([interface.md](interface.md), "Where the CLI runs").

## The rehearsal is the same send

The local Apache with its FTP server and its decoy site is not the client's
preview; it is what proves a send, the developer's. `make deploy local` starts
it when it does not run (port 8001 by default, so it never takes the preview's)
and calls `rehearse` (`rehearse.js`), which builds and sends to it through the
same `send.js` as a host: what is rehearsed locally is what goes out. Only the
address differs.

```mermaid
flowchart LR
    Rehearse["rehearse.js"] --> Action["action.js<br>build"]
    Publish["publish.js"] --> Action
    Action --> Send["send.js"]
    Rehearse -->|"ftp://localhost, own login<br>certificate not verified"| Send
    Publish -->|"SEND_URL, SEND_TARGET<br>SEND_USER, SEND_PASSWORD"| Send
    Send --> Lftp["lftp.js"]
    Lftp --> Local["local Apache"]
    Lftp --> Host[("The host")]
```

The host's address and login reach the CLI through its environment, never on a
command line, and lftp's output is never shown: no credential is printed.

## How a site gets the engine

The developer's way; a site made by an installed md2web has no engine of its
own ([the installed engine](#the-installed-engine), below). md2web is where
`engine/`, `dev/` and `reader/` are written; a site holds `engine/` and
`reader/` as two git subtrees, never edited there. `dev/` tests
the engine and stays in md2web: a site has no use for it. An example of
`examples/` holds none: its three folders are links to md2web's, and Docker is given
md2web's folder, starting in the example's
([examples/README.md](../examples/README.md)). `reader/` is the shared
Markdown reader ([reader.md](reader.md)): md2pdf holds it the same way. md2web
makes a branch of each folder's history alone, `engine-split` and
`reader-split`, and a site pulls those branches into its own folders, squashed
to one commit per pull, so its history stays its own.

In md2web, after a commit that touches one of the two, merged in `main`, the
branches made again (the same commits each time for the same history); from a
chantier's branch it is refused, a rebase rewriting its commits where no later
split could follow them:

```sh
make subtree split
```

In a site, the two folders brought up to date, from md2web's local folder,
`../02-md2web` unless `FROM=` says another:

```sh
make subtree pull
make subtree pull FROM=../elsewhere/md2web
```

Each folder is pulled with `git subtree pull --squash`, or added with
`git subtree add --squash` when the site does not have it yet (a site that
predates `reader/` gets it the first time). Every branch is checked in md2web
before any folder is pulled, and a pull with nothing new says so. The
commands are `engine/make/subtree.mk`'s, on `new-site.mk`'s macros. Once
md2web's remote has the two branches, a site pulls from that address
instead of a folder. A new site is made from md2web's checkout by
`make new-site FROM=<example> TO=<folder>` (`engine/make/new-site.mk`) or
`md2web new <folder> [--from <example>]` (`engine/lib/new-site.js`, the same
steps): that example's theme, its content to write over, its settings with an
id of its own, and the two folders brought in by `git subtree add`, from branches of its own, removed
once added, so a new site made on a chantier's branch leaves the shared ones
alone. No snapshot,
docs or history of md2web go with it.

## The installed engine

The `.deb` is the engine, as the binary of Hugo or Zola is: one engine on the
machine, upgraded by `apt`, builds every site it is typed in. A site made by an
installed md2web holds only what is its own, `content/`, `theme/`,
`site.json`, and its `deploy/` once it is sent: no engine, no git subtree, no
git. A site that holds its own `engine/` (the way above, its `build.js`
plugging its own computed fields) keeps it. Eleventy and Astro go the other
way, each site pinning its engine in its `package.json` at the price of Node
and npm on the machine: the package takes the first for whoever installs it,
and the subtrees keep the second for md2web's own sites.

```mermaid
flowchart LR
    Command["/usr/bin/md2web"] --> Own{"engine/cli.js<br>in the folder?"}
    Own -->|"yes"| Site["the site's engine"]
    Own -->|"no"| Lib["/usr/lib/md2web/engine"]
    Site --> Node["/usr/lib/md2web/bin/node"]
    Lib --> Node
    Node --> Folder[("the site's folder<br>public/, .cache/")]
    Node --> Tools["vips, avifenc, lftp, curl,<br>bsdtar, ssh: Debian's"]
```

- **Which engine.** The command reads the folder it is typed in: an
  `engine/cli.js` there is the site's engine and runs, none and the installed
  one does. Either is run by the bundled Node, whatever `node` the machine has.
- **A new site.** `md2web new` finds the examples beside the engine that
  runs. In md2web's checkout, which holds git's history (`paths.js`,
  `isCheckout`), it makes the site as above, with git and the subtrees. The
  package holds no history and no `git`: it copies the own files of an example
  it ships, the id its own, and nothing of the example's engine, build,
  `Makefile` or snapshot. The installed engine builds it, with its own
  `build.js` as it does for any site that has none.
- **The version.** The package writes its version in a file beside its
  engine, which `md2web --version` reads first (`version.js`); git is asked
  only where there is none, in a checkout or a site's copy of the engine.
- **Node.** The engine runs every Node it starts with `process.execPath`, the
  build as the preview's server: the bundled one, never a `node` of the
  `PATH`, which a clean machine may lack.
- **The validator.** `md2web check` asks the W3C's validator: the package
  carries the build image's `vnu.jar`, the one Docker checks a site with, and
  its launcher in `/usr/lib/md2web/tools/`, which the command puts first on
  `PATH`. It runs on the system's Java, which the package recommends: installed
  without it, `check` says `java` is missing, as it says any tool.
- **What stays in Docker.** The local Apache of a rehearsal (`md2web
  rehearse`): installed, it finds no local server, as a send finds no host.

### What an installed machine holds

- **`/usr/bin/md2web`**, a shell script: it picks the engine, then runs the
  bundled Node on its `cli.js`.
- **`/usr/lib/md2web/`**, root's and never written to at run time, so that
  `apt purge` leaves nothing under `/usr`: the official Node binary
  (`bin/node`, downloaded from nodejs.org at build, its archive's sha256
  pinned in `dev/deb/node.sha256` as md2pdf pins its Python, at the major the
  build image runs), `engine/` and `reader/` without what only a developer
  runs (`make/`, the Dockerfiles, the local Apache's files), the examples,
  and the file that says the version. The `.deb` is built from md2web's
  checkout in the build image and tested on clean Debian and Ubuntu by the CI
  (`make -C dev package`, `make -C dev test-deb`).
- **The tools Debian supplies**, the package's dependencies, never bundled
  and upgraded with the system: vips, avifenc, lftp, curl, bsdtar, ssh and
  sshpass (the engine refuses an sftp send without it, and sftp is where
  hosts that refuse FTPS are reached).
- **The site's own folder**, where the engine writes and nowhere else:
  `public/` (the build), `.cache/` (the converted images, the previews of
  hosted videos, the table of addresses, `preview.json`, the pid and port
  of the preview, and `building`, the pid of the build that runs: a second one
  waits for it) and `summary.md`.
- **The preview's server**: `serve.js`, run by the bundled Node, detached,
  listening on this machine only (`127.0.0.1`), on port 8000 unless another is
  asked, until `md2web stop`.
- **The network**: the send to the host, which `send --go` alone does (lftp, to
  the address of the environment), and a hosted video's preview, fetched once
  at build from its own host and kept in `.cache/`. Nothing else: no update
  check, no report.
