# md2web

A static site generator, meant to be published: everything here is public.

## What decides

1. `../../00-foundations/system-architecture.md` (how the client, the
   designer and the engine split the work), `md.md` (the Markdown of the
   ecosystem) and `md2web.md` (the client, the designer, the bricks): the
   user's. Never edit them unasked.
2. `ROADMAP.md`: what is left and what is still open.
3. `docs/`: how the engine works today; `README.md` and
   `.github/CONTRIBUTING.md` (checks, tests, commits).

Where they disagree, the higher one wins and the lower one is fixed.

## The sites

- **md2web** (this folder): `engine/`, `reader/` (the Markdown read and
  refused, shared with md2pdf: [docs/reader.md](docs/reader.md)), `dev/` (the
  developer's tools and tests) and `examples/`, the example sites by size,
  each worked in as a site of its own, its engine a link to this one's, each
  pinned by its `snapshot/` ([examples/README.md](examples/README.md)):
  `blank/`, `minimal/` (Linden), `complete/` (Studio Quattro).
- **website-BL** (`../website-BL`): the user's own site, private.
- **A client's site** (a `website-*` folder beside this one): private.

`engine/`, `reader/` and `dev/` are written here only; each site holds the
first two as git subtrees, `dev/` staying here
([docs/architecture.md](docs/architecture.md), "How a site gets the engine").
After a change to them, merged in `main`, `make subtree split` here and `make
subtree pull` in each site, then build it; the examples see the change at once, and `make
-C dev integration` checks them. The reader imports nothing
from the engine and touches no file but its own catalogs.
A site made by the installed `.deb` (built from `dev/deb/`) holds neither: the
package is the engine ([docs/architecture.md](docs/architecture.md), "The
installed engine"); `make -C dev package` and `test-deb` check it.

## The engine's rules

- Something enters the engine only if a plain site with nothing to do with
  BL would need it: it is sized on Quattro and Linden. What only BL needs
  goes in BL's `build.js` (the `computed` plug) or its theme. Nothing of the
  private site (names, words, addresses, data) ever enters this repository.
- A build is four steps, always in this order: Prepare, Read, Write, Verify.
  New code fits one of them; ask before adding a fifth.
- One recipe for every brick ([docs/bricks.md](docs/bricks.md)).
- The client never types `make`: an interface calls `engine/cli.js`. What
  the client reads comes from `reader/messages/<lang>.json` (a text's
  refusals) and `engine/messages/<lang>.json` (the rest)
  ([docs/interface.md](docs/interface.md)).
- No backward compatibility until something is published: change the API
  and update the examples and the sites.
- During the reworks the snapshot may move, if it serves the engine's
  structure: say why each difference is there, then `make snapshot-update`.
