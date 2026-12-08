# Examples

Sites made with md2web, named by their size, each a folder you work in as in
a site of its own: `cd examples/minimal`, then `make build`, `make site
watch`, `make validate`, the same commands.

| Folder | What it shows |
|---|---|
| `blank/` | The least a site holds: a home and a `style.css`, with one font |
| `minimal/` | Linden Joinery, the site a designer starts from: one language, a home, a few pages, a list of pieces with their pictures, a legal notice in the footer; its theme is CSS alone |
| `complete/` | Studio Quattro: four languages, folders of projects and people linked to each other, images and a video; its theme keeps bricks of its own where the engine's do not do the work (the language menu, the year, the links between folders, the video) and a `theme.json`: [bricks.md](../docs/bricks.md) |

An example holds no copy of the engine: its `engine/`, `dev/` and `reader/`
are links to md2web's own. A change to the engine is seen at once by every
example, with nothing to pull. For that, Docker is given md2web's folder and
starts in the example's (`engine/make/main.mk`, `DOCKER_RUN`); a site of its
own, whose `engine/` is a real folder, is given its own folder as before.

From md2web's root, `make -C dev integration` builds and checks every
example against its own `snapshot/`, `EXAMPLE=minimal` for one; `make
new-site FROM=<example> TO=<folder>` starts a site of its own from one.
