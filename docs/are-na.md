# Are.na: what to learn from it, and how to connect to it

Draft: a plan, not built. Written for the private site, whose content is
objects and projects; Quattro's are projects and people.

[Are.na](https://www.are.na) is a platform for collecting and connecting:
images, texts, links and files gathered into channels, by artists,
designers and researchers. It is close to this generator's model, pushed
further, which makes it both a reference and a natural source of content.

## The same model

| Are.na | The private site |
|---|---|
| **Block**: one unit (image, text, link, file, media) | Object |
| **Channel**: a set of blocks | Project |
| A block can sit in many channels | An object can belong to many projects |
| "Connections": every block lists the channels holding it | "Part of", on an object page |

The core idea is shared: **connect rather than classify**.

## What to take

1. **Typed blocks, files included.** On Are.na a PDF is a block like any
   other. Here, a zine's PDF should be a first-class attachment of its object
   ("read the zine"), its weight shown, not a file left out of the site.
2. **Every element keeps its source.** Are.na records where a block comes
   from and who added it. Artists often publish other people's photographs:
   a **credit per image**, in the Markdown and carried into the structured
   data (each image with its own author), is fairer and more precise than a
   list of names in the text.
3. **Discovery by association.** On Are.na one moves from connection to
   connection rather than through a menu. The generator already knows every
   internal link (the link checker reads them all), so it can show
   **backlinks**: on a glossary term or an object, "cited in" the pages that
   link to it.
4. **Text as a block.** A dated stream of images and short texts (a daily
   photo journal, a notebook) is a channel. The model should take it without
   a new page type: a collection whose entries are dated and listed in
   order.
5. **Open to other tools.** Are.na has a public API, and many artists use it
   as the back end of their site. The generator's static equivalent is the
   Markdown copy of every page, `llms.txt` and the JSON-LD. What is missing
   is a **feed** (Atom): the oldest, most direct way to follow a site
   without a platform in between.
6. **The ethos.** No likes, no algorithm, no ads, a neutral design that
   steps back for the content. Same line here.

## What to leave

- **The technology.** Are.na is a heavy JavaScript application, the opposite
  of this generator's lightness. Take the model, not the stack.
- **The social layer** (following, collaborating, commenting): out of scope
  for a portfolio.

## Connecting to Are.na

An artist who already collects on Are.na should get a site without
rewriting anything. Two ways to do it; the first one is the plan.

### Import into Markdown (recommended)

A command, `make import-arena CHANNEL=<slug>`, reads a channel through the
public API and **writes Markdown files into `content/`**: one project for
the channel, one object per block worth a page, images downloaded next to
their `.md` like any other master.

- `content/` stays the single source of truth: the imported pages are plain
  files, edited, versioned and reviewed like the others.
- The build itself never touches the network, as today.
- Run again, it updates what it imported (each file remembers the block id
  it came from) and leaves alone what the artist has rewritten by hand.

Mapping:

| Are.na block | Becomes |
|---|---|
| Channel | A project: its title, its description as the opening text |
| Image | An image on the project page, its source as credit, its description as alt candidate |
| Text | A paragraph, or an object page if it has a title of its own |
| Link | A link, with its title |
| Attachment (PDF…) | An attachment of the object |
| Media (video) | A video facade, as for PeerTube and Vimeo |
| Nested channel | A linked project |

### Live source at build time (not planned)

Fetching the channel on every build keeps nothing to edit and puts the
network back into the build. Rejected for the same reasons as fetching
videos on every build: a site that cannot be built offline is a fragile
site.

### To check before building it

- The current version of the public API and its rate limits (read the
  documentation again first).
- Rights: a channel often holds other people's images. The importer keeps
  every block's source and credit, flags blocks without one, and never
  publishes on its own: the artist reviews the files before the build.
- Private channels need a token, read from `.env` like any secret.

## In the roadmap

- Credit per image, attachments, backlinks, Atom feed, dated collections:
  under "Features".
- The Are.na importer: under "Features", after the reworks.
