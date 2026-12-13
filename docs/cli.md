**Built** — the `md2web` command, the one contract of the engine; what is
left is in the ROADMAP's Later.

# The `md2web` command

Today the engine has three doors: `node engine/cli.js` (preview, send,
copies), `node build.js` (the build) and `make` alone (validation, the
summary, a new site). Whoever runs a site has to know which is which, and
`make` does work that is the engine's. There is no interface yet: the users of
the command are a terminal and `make`.

This draft makes one command, `md2web`, the engine's one door, as `md2pdf` is
md2pdf's: `make` and any later interface only call it. It is read in batches,
each a theme, so that each is judged and built as a whole.

Why both alike: the ground for one interface, later, over the two tools. It
will drive `md2web` and `md2pdf` the same way only if they answer the same
way: the same lines with `--json` (`interface-output.md`, which `md2pdf`
already writes), the same kinds of event (a step, a warning, a refusal, the
end), the same exit status, the same help. What one of them gains, the other
follows; a difference between them is a defect, unless this file says why.

Comparable tools: Zola (`zola init | build | serve | check`), the closest,
one binary and four commands; Hugo (`hugo`, `hugo server`, `hugo new site`);
Astro (`astro dev | build | preview | check`). Each is one command with
subcommands and a help for each; none asks for `make`.

## Batch 1: the frame, shared with `md2pdf`

What every command of both tools does the same way. `md2pdf` already does
most of it; the right column is what md2web gains.

| | `md2pdf` today | `md2web` |
|---|---|---|
| Name | `md2pdf`, installed by the `.deb` | `md2web`, installed by the `.deb`, run from a site's folder (batch 6) |
| Options read by | `node:util`'s `parseArgs`, loose, each wrong use told in the tool's words | the same; today strict, an unknown option ends in a Node stack |
| `-h`, `--help` | the usage, the options, an example | `md2web --help`: the commands; `md2web <command> --help`: its options |
| `--version` | `md2pdf <version>` | `md2web <version>`, the engine's |
| `man` page | `md2pdf(1)` | `md2web(1)`, installed by the `.deb` or by `make install` (batch 6) |
| Exit status | 0 done, 1 not done (refused, failed), 2 wrong use | the same: 2 also for a tool missing, which is a wrong use of the machine |
| What goes where | the answer on stdout, what is wrong on stderr | the same |
| `--json` | md2web's line format, `format: 0` | unchanged (`interface-output.md`) |
| `--verbose` | none | kept: the tools' own output, for a developer |
| Language | the system's | help and wrong use in the system's; what an action tells the client stays in the site's first language |

Decided here, as `md2pdf` does: options anywhere, `--name=value` and `--`;
`-h` answers wherever it is and touches nothing; a wrong use is one sentence
then the usage, status 2.

## Batch 2: making a site

```
md2web new <folder> [--from blank|linden|quattro]
md2web build
md2web check
```

- `new`: today `make new-site FROM= TO=`. The examples are beside the engine
  that runs (a site's copy of it has none, and refuses). In md2web's checkout
  it needs `git` for the engine's subtrees, checked first as any tool.
  Installed, it copies an example the package ships, its own files only: the
  installed engine builds the site, which holds none and needs no git
  ([architecture.md](architecture.md), "The installed engine").
- `build`: today `make build`, `node build.js`. What a theme computes is in its
  `theme/computed.js`; a site's own `build.js` is run when there is one.
- `check`: what `make validate` does, the W3C validator on every page. It
  needs Java and the validator on the machine; in Docker, the build image
  carries them; installed, the package carries the same validator and
  recommends Java, and without it `check` says `java` is missing, as it says
  any tool. The summary (`make summary`, `summary.md`) becomes `md2web
  check --summary`: one more look at the built pages.

## Batch 3: the preview

```
md2web preview [--port 8000] [--watch]
md2web stop
md2web status
```

As built today (`interface.md`), renamed nothing: only the door changes.

## Batch 4: sending

```
md2web send [--go]
md2web rehearse [--port 8001] [--ftp-port 2121]
```

- `send` alone says what a send would change, as `--dry-run` did and
  `make deploy production` without `GO=1` does; `--go` sends. The safe one is
  the one with no option, as `make` has it: `--dry-run` is gone, and `make`
  passes `--go` for `GO=1`.
- `rehearse`: as today; `make` still starts the local Apache it sends to.

## Batch 5: the content

```
md2web copy <folder>
md2web restore <file.zip>
```

As built today.

## Batch 6: make, and installing it

- `engine/md2web`, a POSIX shell script, is the command a person types in a
  site's folder. With Node on the machine (or `NATIVE=1`) it runs `node
  engine/cli.js` there; otherwise inside the site's engine container, which
  make keeps up for `make site` and readies for it (`make cli-engine`): no
  image of its own, no logic of make's written twice.
- `make install` links it as `~/.local/bin/md2web` (the XDG place for a
  person's commands), puts `md2web(1)` in `~/.local/share/man` and links
  bash's completion; `make uninstall` takes them all away: the developer's
  way, links into a checkout.
- Tab completes the command in bash and in zsh: `engine/completion/`, a file
  per shell, written by hand as the `man` page is, and held to `args.js` by a
  test, so an option added to the engine and forgotten there is told. The
  package puts each in the system's folder, where its shell looks by itself.
  `make install` links bash's alone: a folder of one's own needs a line in
  `~/.zshrc`, and zsh, whose completions Ubuntu has already listed without it,
  then makes its cache again at every shell.
- The `.deb` is the person's: `/usr/bin/md2web` runs the site's own `engine/`
  when the folder holds one, the installed engine when not, by the Node the
  package carries, with `md2web(1)` and the tools it calls (vips, avifenc,
  lftp, curl, bsdtar, ssh, sshpass) as its dependencies. `make -C dev
  package` builds it and `make -C dev test-deb` installs it on clean Debian
  and Ubuntu, as md2pdf's are; the CI does both at each push and publishes
  the package at a `v*` tag ([architecture.md](architecture.md), "The
  installed engine").
- `make build`, `make validate` and `make summary` call `md2web build`,
  `check` and `check --summary`; `make site …`, `make deploy …` and `make
  content …` already called the CLI.
- The build image carries `git` (for `--version`) and the W3C validator, its
  Java from Debian and `vnu.jar` from the validator's pinned image. Every
  site's image has the same layers, which Docker keeps once: the validator
  weighs once on a machine, not per site.
- `make new-site` stays make's, on the machine: the new site is written
  beside md2web, outside what a container sees, and committed with the
  person's own git identity. `md2web new` works where `git` is.

## Batch 7: `md2pdf` aligned

What batch 1 asks of `md2pdf` and it does not do yet: `--verbose` (what
WeasyPrint prints). Nothing else.

## Batch 8: a font

```
md2web font add <name>
```

- `font add`: the free font the designer names (`Inter`, `"Source Serif 4"`),
  fetched once from Fontsource into the theme's `fonts/` (one `woff2` per
  variant and subset, its licence, the `@font-face` rules to paste), so that
  the site needs no network afterwards. What it takes, writes and answers is
  [font-add.md](font-add.md), which `md2pdf font add` follows too.
- The argument may be the address fonts.google.com gives
  (`'https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;1,700'`,
  in quotes: a shell reads its `&` and `;`). The family and the variants it
  names are read (`ital` and `wght`, a range of weights as the weights the
  font has in it; no variant is the default); several `family=` are several
  fonts, each added or refused by itself, the status 1 if one is. An address
  of another host (`font-address-host`) or of Google Fonts with no font to read
  (`font-address-unreadable`) is refused before anything is fetched. The
  address is written nowhere.
- The variants are chosen, first that gives: `--weights 300,700` and
  `--italic` / `--no-italic` (the italic ones too, as with neither, or the
  upright alone), which are what an interface gives; the variants an address
  names; for a name alone, in a terminal (stdin a TTY, no `--json`), a list of
  those the font has, numbered, upright then italic, and the numbers typed to
  keep (spaces or commas), nothing typed keeping the regular and the bold; else
  the regular and the bold. A wrong number is told and asked again. A weight
  the font lacks is the nearest to it, the heavier of two as near, as CSS
  matches one. The reading of the answer is `engine/lib/ask.js`, Node's
  `readline`, handed to `font add` by `engine/cli.js`, so that a test passes
  its own. `--weights` is whole numbers from 1 to 1000, else a wrong use;
  `--italic` with `--no-italic` is one too.
- Several words left unquoted (`font add Source Serif 4`) are a wrong use, which
  says to quote the name (`font-unquoted`).
- The first command of two words: the two first words of the line are tried
  as one command, then the first alone (`engine/lib/args.js`). It needs no
  tool, only the network, once; run in a folder that is no site, it ends on
  `not-a-site` as the others do.

## Decided with the user

1. **Help and wrong use in the system's language**, as `md2pdf`: whoever
   reads `--help` is at the terminal. What an action tells the client stays
   in the site's first language.
2. **The summary in the command**: `md2web check --summary`, so that a
   site's checks have one door.
3. **`send` alone is a dry run**, as `make` has it; `--go` sends.
