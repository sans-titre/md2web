# What a graphical interface calls

Whoever writes a site never types `make`: an interface calls the engine's CLI,
`engine/cli.js`, which does the work and says what the client reads. `make` is
the developer's and the designer's way to it, so both keep the same contract.
Making a site, building it, checking it, preview, send and keeping a copy are
built.

## The contract

1. **What it prints is for the client.** A few short lines, in the site's first
   language, phrased by `engine/messages/<lang>.json` like the refusals: the
   interface shows them as they are. With `--json`, the same as data, one
   JSON object per line, for an interface that places them
   ([`interface-output.md`](interface-output.md)). The help and a wrong use
   are the terminal's, not the client's: see "The command line" below.
2. **The tools stay quiet.** What the build's tools, lftp or Apache print never
   reaches the client. When one of them fails, or is not installed, a sentence
   of the catalog says it.
3. **The exit status says whether it worked**: 0 done, 1 not done (the lines
   say why), 2 a wrong use or a tool missing, as `md2pdf` has it. Through
   make, which exits 2 whenever a recipe fails, whatever the recipe returned,
   the three cannot be told apart: an interface calls the CLI.
4. **`V=1` shows everything**, for a developer: the output of today, tools
   included, as the Linux kernel and automake do.

## The actions

- **New site** (`node engine/cli.js new <folder>`, what `make new-site`
  does): a site made from one of md2web's examples, `--from blank`, `linden`
  or `quattro` (`examples/blank`, `minimal`, `complete`), `linden` by default,
  the one a designer starts from. In md2web's checkout the folder holds what
  git tracks in the example (its theme, its content to write over, its
  settings with an id of its own, its `Makefile`), is a git repository of its
  own, and holds the engine and the reader as subtrees of md2web
  ([architecture.md](architecture.md), "How a site gets the engine"). Installed,
  the package has no git history to hand on: the folder holds the example's own
  files and an id of its own, nothing more, and the installed engine builds it
  ([architecture.md](architecture.md), "The installed engine"). It is made
  whole or not at all: a step that fails removes the folder and the branches
  made on the way. The examples are found beside the engine that runs, and a
  site's copy of the engine, which has none, refuses (`new-in-site`); so does a
  folder that exists (`new-exists`), and, in md2web's checkout, a git that does
  not know who commits (`new-no-identity`), asked before anything is written. It is made at a terminal and there is no
  site yet to give it a language: it speaks the system's, as the help does. git
  shows what it prints with `--verbose` only.
- **Build** (`node engine/cli.js build`, what `make build` does): the site
  built into `public/`, by its own `build.js` when it has one (the `computed`
  values of a site are written there) and by the engine's (`engine/build.js`,
  the same four steps) when not, as lenient as a preview. What the build says
  of its own progress (`✓ /about`, `Done: 41 files`) is shown, since this is
  the designer's and the developer's command; `--verbose` adds the stack of a
  designer's error. It ends on one line, `build-done`. One build of a site
  runs at a time, whoever starts it (a preview that watches, a send): the next
  one says it waits (`build-waiting`), then runs.
- **Check** (`node engine/cli.js check`, what `make validate` does): every page
  of `public/` through the W3C's validator, `vnu`, errors only. The build comes
  first: with no built site it says so (`check-no-site`) and starts nothing.
  Each error is a line, `public/about/index.html, line 12:` and what the
  validator says in its own words (English); no error ends on one line,
  `check-done`, the pages counted. A site whose CSS the validator does not know
  yet leaves those messages out with `W3C_IGNORE`, a regular expression found
  in a message, in the environment. `--summary` (what `make summary` does)
  writes `summary.md` too, the line each page says about itself, read back from
  the built pages: one more look, which never fails, even when the check found
  errors; it ends on `summary-written`.
- **Preview** (`node engine/cli.js preview`, behind `make site`): the address
  once the site is up, or the refusals and the warnings of the build. The CLI
  builds the site, then starts the server that answers it
  ([architecture.md](architecture.md), "The preview is served by Node") and
  lets it go: the server lives on when the CLI ends, so the client reloads the
  page between two commands, and it answers on this machine only. One preview
  runs per site: asked again, the CLI finds the one that answers and says its
  address, and asked for another port it moves it. A port another program
  holds, or a server that does not start, is said in plain words and nothing
  is left running. `--port` says the port (8000 by default, 0 for any free
  one: the address says the one it got).
  `stop` (`make site down`) and `status` (`make site status`) say one line
  each: the CLI knows whether its server runs, from the file it keeps in
  `.cache/` and from asking the port, so make asks nothing of Docker. A preview
  is lenient where a send is strict: it builds with a translation missing and
  lists it, builds the drafts and lists them, leaves out a draft still
  incomplete and says why; nothing of it is written on the pages, a preview
  shows them as they will be. `build` builds the same way. `--watch`
  (`make site watch`, the designer's) starts the server first, then stays up
  and builds the site again at every save of `content/`, `theme/`, `site.json`
  or `build.js`, each time told as the first, until Ctrl+C, which stops the
  watching and leaves the preview running; nothing is sent, the server
  serves `public/` as it is. A build that stops waits for the next save.
- **Rehearse a send** (`node engine/cli.js rehearse`, behind `make deploy
  local`), the developer's: the site built and sent to a local Apache with an
  FTP server, through the same send as a host's ([deployment.md](deployment.md)),
  then the address where that Apache answers (8001 by default, `--port`;
  `--ftp-port` for its FTP server). It is what proves a send, not the client's
  preview.
- **Preview or send, one build**: `build.js` is told it builds for a send by
  `--send` on its command line (`engine/lib/action.js`), which
  `engine/lib/site.js` reads.
- **Send** (`node engine/cli.js send --go`): that the site is sent and
  where, or that the site online is already up to date; when it is not sent,
  why: a translation missing (a field, a text, a word of `content/site.md`), a
  link to a draft, any refusal; the drafts are left out. Where
  it goes is in the site's `deploy/.env`, or handed over in the environment
  (`SEND_URL`, `SEND_TARGET`, `SEND_USER`, `SEND_PASSWORD`), never on the command
  line; one missing is asked at a terminal, else named (`send-no-host`) and
  nothing is built. Over sftp, a server never met is told with its fingerprint
  (`send-key-unknown`), which the interface hands back in `SEND_KEY` once the
  client has accepted it ([`deployment.md`](deployment.md)). `send` alone is a
  dry run: it says how many files it would send and remove, and lists the
  removed ones, writing nothing ([`deployment.md`](deployment.md)); only
  `--go` sends, so that a word typed out of habit never puts a site online.
  `make deploy production` calls it, with `--go` when `GO=1`.
- **Keep a copy of the content** (`node engine/cli.js copy <folder>`, behind
  `make content copy TO=<folder>`): `content/`, the texts and their images
  and the site's words (`content/site.md`), in a `.zip` named after the site and the time
  (`studio-quattro-2026-11-14-2103.zip`), in the folder the interface chose;
  the line names the file. Not the theme, `site.json` (the designer's
  settings), the engine or `public/`, which the site's repository makes
  again. Files whose name starts with a dot are left
  out, and `__MACOSX/` when a copy was zipped by hand.
- **Restore a copy** (`node engine/cli.js restore <file.zip>`, behind
  `make content restore FROM=<file.zip>`): a file that is not a copy is
  refused and nothing changes; otherwise the content as it is goes first in a
  copy of its own, beside the one restored, then `content/` is replaced; a
  `.zip` without `content/site.md` is no copy. The line names both files: restoring the second undoes it.
  Nothing is built or sent, the site online stays as it is.
- **Add a font** (`node engine/cli.js font add <name>`, `md2web font add
  Inter`): the free font the designer names, looked up at Fontsource and kept
  in `theme/fonts/`, so that the site needs no network afterwards and a
  visitor never asks a third party for it. The regular and the bold, upright
  and italic, those the font has (the weight nearest to one it lacks, the
  heavier of two as near); every subset it has, one `woff2` each; its
  licence; `<id>.css`, the `@font-face` rules, with their `unicode-range`, to
  paste where the CSS declares its fonts:
  nothing else of the theme is changed. The line names the family, its
  variants, the folder and that file. A name Fontsource does not know
  (`font-unknown`, as typed), a licence that does not let a font be embedded
  and shared (`font-licence`, naming it; only OFL-1.1, Apache-2.0 and MIT are
  taken), no network or an error from Fontsource or its CDN
  (`font-unreachable`) end with nothing written: the files are made in a
  folder of their own in `.cache/`, moved into `fonts/` once all are there. A
  font already there is replaced, and the line says so, the same version
  (`font-replaced`) or another (`font-updated`), read from the comment that
  opens its `.css`. The network is the one thing it needs, so no tool is
  looked for. Instead of a name, the argument may be the address
  fonts.google.com gives: its family and the variants it names are taken
  (a weight the font lacks is the nearest to it, the heavier of two as near; a
  range, the weights it has in it), several families are several fonts, each with its own lines, and
  `font-no-variant` says a font has none of the variants asked for; an address
  of another host (`font-address-host`) or with no font to read
  (`font-address-unreadable`) is refused before anything is fetched, and the
  address is written nowhere. The variants are given as options, `--weights
  300,700` and `--italic` / `--no-italic`: an interface never gets the list a
  person is shown at a terminal (a name alone, stdin a TTY, no `--json`), where
  the numbers of the variants wanted are typed. What it does is
  [font-add.md](font-add.md).

Each action says when it starts to wait, one line each, so that nothing looks
stuck: the build (`Construction du site…`), the font fetched (`Récupération de
Inter chez Fontsource…`) and, for a send, the connection
(`Connexion à l'hébergeur…`) and what goes (`Envoi : 4 à envoyer, 0 à
supprimer…`). An interface can show them as they come.

## The command line

`engine/cli.js` reads its arguments as `md2pdf` does, with `node:util`'s
`parseArgs`, loose, so that each wrong use is told in the engine's own words:
options go anywhere, `--name=value` is `--name value`, `--` ends the options
(an argument after it may start with a dash). Every command takes `--json` and
`--verbose`; an option that another command takes, or none, is a wrong use.

- **Help and the version answer wherever they are**, on stdout, status 0, and
  touch nothing: no site is read, no tool looked for, whatever else is wrong
  in the line. `--help` (`-h`) lists the commands and the options every one
  takes; `<command> --help` says that command's usage and options.
  `--version` is `md2web <id>`, the short hash of the engine's tree, `git
  rev-parse --short HEAD:engine` run from the site's folder: a site holds the
  engine as a subtree, which keeps its tree, so the id is the same in md2web
  and in every site that holds the same engine. Where git cannot say (none on
  the machine, not a repository), it is `md2web development`.
- **A wrong use is one sentence, then the usage**, on stderr, status 2, and
  nothing runs: an unknown command or option, an option the command does not
  take, a value or an argument missing, one too many. The command alone says
  the usage and the commands, with no sentence. Always sentences, never JSON
  lines, with `--json` as without.
- **In the system's language**, which the locale says (`LC_ALL`, then
  `LC_MESSAGES`, then `LANG`; English when it names none, or one with no
  catalog): whoever reads the help is at the terminal. What an action tells
  the client stays in the site's first language, whatever the system speaks.
  Both are `engine/messages/<lang>.json`.

## Two ways in, one engine

```
client           interface → CLI
developer, designer   terminal → make → CLI
```

The CLI (`engine/cli.js`) is the engine's one door: it does the work, phrases
what the client reads and filters the tools' output. `make` only chooses where
it runs, and starts what the CLI cannot start from inside its container (the
local Apache of a rehearsal) and keeps the developer's targets.

## Where the CLI runs

**The tools it needs, checked first.** Before a command runs, the CLI looks
for what that command needs on the machine (`engine/lib/tools.js`): `vips`,
`vipsheader`, `vipsthumbnail`, `avifenc` and `curl` for the build (`build`,
`preview`, `rehearse`, `send`), `lftp` for what sends (`rehearse`, `send`),
`ssh` and `sshpass` besides when the host's address is `sftp://`, `bsdtar` for
`copy` and `restore`, `git` for `new` in md2web's checkout (installed, it only
copies an example), `vnu` and `java` for `check` (the W3C's validator, which the
build image holds and the package carries, and the Java it runs on, which the
package recommends), and a Node recent enough for all of them (the recursive `fs.watch` of
`--watch` is reliable on Linux only from a certain major, which `tools.js`
names). `stop` and `status` need nothing. A tool that is missing, or a Node
too old, stops the command before anything runs, in one line of the catalog
that names them (`tools-missing`): nothing is left half done.

**On the machine, or in Docker.** An interface that finds those tools on the
machine calls the CLI directly: Node, vips and avifenc are all a client
needs, no Docker, no Apache. `make` runs the same CLI in Docker by default,
and on the machine with `NATIVE=1` (`make site`, `make site watch`, `make site
status`, `make site down`, `make deploy local`); what the CLI reports then is
what the machine lacks. In Docker the CLI does not run in a container made for
one call: the preview server it starts has to outlive the call, so `make` keeps
one container for the site, `<project>-engine` (the build image, the site
mounted, the host's network), and each call is a `docker exec` into it. It is
made again when the build image changed, and `make docker remove` takes it away
with the local Apache.

**The `md2web` command.** Two ways in, one CLI. For a developer,
`engine/md2web`, linked as `~/.local/bin/md2web` by `make install` (with
`md2web(1)`), is the CLI as a person types it in a site's folder: Node on the
machine, or `NATIVE=1`, runs it there; otherwise it asks make for the engine
container (`make cli-engine`) and runs it inside, so that `md2web` and `make`
give the same thing. It runs the engine of the site it is typed in. For
whoever installs the `.deb`, `/usr/bin/md2web` runs the site's own `engine/`
when the folder holds one and the installed engine when not, always by the
Node the package carries: no Docker, no make
([architecture.md](architecture.md), "The installed engine").

One debt, known and accepted for now:

- **lftp's failures are classified by reading its stderr** (`NO_ACCESS` in
  `engine/lib/send.js`): a refused login, a missing folder. A new wording of
  lftp's messages would fall into "failed", which still tells the client to
  try again.
