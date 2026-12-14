# What an interface reads

What the CLI says is written for a person: sentences, in the site's first
language ([interface.md](interface.md)). An interface needs the same as data,
to put a refusal beside its file, at its line. `--json`, on every command of
`engine/cli.js`, gives it: the same things, one JSON object per line on
stdout, as they happen.

```
$ node engine/cli.js preview --json
{"format":0,"type":"progress","id":"build-start","values":{},"text":"Building the site…"}
{"format":0,"type":"refusal","id":"year-format","file":"content/projects/night-lines.md","line":9,"values":{"value":"soon"},"text":"content/projects/night-lines.md, line 9: the year \"soon\" is written neither 2026 nor 2026-01 (the year, then the month)."}
```

Without `--json`, nothing changes: the sentences stay the default, word for
word.

## One line per event

| Key | What it holds |
| --- | --- |
| `format` | `0`: promises nothing yet, may change without notice. Publication makes it `1`, the first an interface may rely on. Carried by every line, so the place is there from the start. |
| `type` | `progress` (something one waits for starts: the build, the connection, what is sent, a font fetched), `warning` (the build goes on: a draft, a translation missing, an image without alt in "warning" mode), `refusal` (the build stops), `done` (what the action ends with). |
| `id` | The message's id in `reader/messages/` or `engine/messages/`: stable, what an interface keys on. |
| `file`, `line` | Where, when there is a where: the source as the site's folder names it, and the line found as the sentence finds it. Either may be absent. |
| `values` | The holes of the sentence, as data (`{ "value": "soon" }`). |
| `text` | The sentence itself, in the site's first language: an interface that does not know an id still shows something right, and never needs the catalog. |

The shape follows the diagnostics of the Language Server Protocol, which
every editor reads (a range, a severity, a code, a message), and SARIF, the
format of code scanners. One line per event, as it happens, is what Cargo
(`--message-format=json`) and Deno (`--json`) do, rather than one document at
the end (ESLint, Biome): an interface shows the build starting, each
refusal, then the end, as the sentences do.

**A list is one line per item.** A message that lists (the dead links, the
drafts, the translations missing, the images without alt) is one event per
item, so an interface puts each beside its file; the sentence output groups
them back into one sentence. Each item's `values` say what its line of the
list says: a dead link's page and `href`, a translation's missing fields by
language, a draft left out's own refusals (`refusals`).

**`done` says the action ended, not that it worked.** The exit status says
whether it worked, as for the sentences (interface.md, the contract): 0 done,
1 not done, 2 a wrong use or a tool missing. A build refused, or a check
that found errors, ends on its refusals, with no `done`. A `send` without
`--go` ends on `send-plan`, then on the files it would remove if there are any.

## How a command ends

The `done` line is what an interface keys on, by `id`; the exit status says
whether it worked. Besides the lines each command prints on the way (the
build starts, the connection, what is sent):

| Command | Worked (exit 0) | Not done |
| --- | --- | --- |
| `new` | `new-done`, with the folder in `values.folder` | `new-exists` (`values.folder`), `new-in-site`, `new-no-identity`, `new-failed` |
| `build` | `build-done` | a refused build ends on its refusals |
| `check` | `check-done`, with the pages counted in `values.count`; `--summary` adds `summary-written` (`values.count`, `values.flagged`), after a check that found errors too | `check-no-site`, `check-failed`; errors found end on `html-invalid` refusals, one per error: `file` the page, `values.line` and `values.message` |
| `preview` | `preview-ready`, with the address in `values.url` (the port it got, when 0 was asked for); `--watch` adds `preview-watching` once the server is up and ends on `preview-watch-stopped` at Ctrl+C | `preview-port-busy` (`values.port`, and `values.next`, the port to try), `preview-not-started`; a refused build ends on its refusals |
| `stop` | `preview-stopped`, or `preview-none` when none ran | |
| `status` | `preview-running` with the address, or `preview-none` | |
| `rehearse` | `rehearsal-ready`, with the address of the local Apache | `rehearsal-not-sent`, `send-other-site` |
| `send` | `--go`: `send-done`; alone, which sends nothing: `send-plan`, then `send-plan-removed`; either, `send-nothing` when the site online is up to date | `send-failed`, `send-no-access`, `send-other-site` |
| `copy` | `copy-done` | `copy-no-folder`, `copy-failed` |
| `restore` | `restore-done` | `restore-no-file`, `restore-not-a-copy`, `restore-failed` |
| `font add` | after `font-start` (one pair for each family an address names), one of `font-added`, `font-replaced` (the files were there, replaced), `font-updated` (they were there in another version, `values.was`): `values.family`, `values.variants` (`400, 400 italic, 700`), `values.folder`, `values.version`, and `file`, the rules to paste | `font-unknown` (`values.name`, as typed), `font-address-host` (`values.host`), `font-address-unreadable`, `font-no-variant` (`values.family`, `values.has`), `font-licence` (`values.family`, `values.license`, `values.known`), `font-unreachable` (`values.host`, and `values.status` when it answered), `font-failed` (`values.folder`) |

What the right column says is the exit status 1: not done, and why. `new` has
no site to read a language from: its lines are in the system's, as the help is.
Any command but `new`, `stop`, `status` and `check`, typed in a folder with no
`site.json`, ends on `not-a-site` (`values.folder`) before anything ran, exit
status 2. Any command but `stop` and `status` may instead end on `tools-missing`, before anything
ran: `values.tools` names what the machine lacks, as one list (`vips,
avifenc`), and the exit status is 2 ([interface.md](interface.md), "Where the
CLI runs").

## One stream

Everything an interface reads is on stdout. With `--json`, `cli.js` hands
`--json` to the site's `build.js` (as it hands `--send`) and lets its stdout
through as it is: the build writes its warnings and refusals there, `cli.js`
its own events (the build starts, the connection, what is sent, the end).
`cli.js` neither reads nor rewrites the build's lines.

Left out of the stream:

- **The developer's progress** (`✓ llms.txt`, `Done: … files`): not
  written with `--json`.
- **What breaks** (a theme, `site.json`, `build.js`, the engine itself): on
  stderr, in English, as without `--json`: the designer's errors one
  sentence naming the file to fix, the engine's own with their stack.
- **The tools' output** with `--verbose` (lftp): on stderr, so that it never
  breaks the stream.
- **Help, the version and a wrong use**: plain text, in the system's language,
  with `--json` as without; a wrong use is on stderr with exit status 2, no
  line of the stream ([interface.md](interface.md), "The command line").

## How it is built

Every refusal and warning is named and its values handed over
(`refuse("year-format", { file, at, value })`); the sentence is made from
`reader/messages/<lang>.json` or `engine/messages/<lang>.json`
(`reader/refusal.js`), and the refusal keeps what it says as data too. One
module writes what whoever writes the site is told, as sentences or as JSON lines (`engine/lib/tell.js`): every
action, the build and the CLI, goes through it.

## "Describe this site": not built

A command that would print, from the theme's declaration, what a client may
write (the pages, each brick's fields and their types, the fences, the
modifiers). Comparable tools use such a description for three things: a
CMS's forms (Decap CMS, TinaCMS, Sanity), an editor's autocompletion (a JSON
Schema read by VS Code), a generated page of documentation. None fits
md2web: the client writes each `.md` in the editor of their own system
(`md2web.md`, "Vue du client"), there are no forms; the explanations are
the documentation's (the Markdown of the ecosystem, for the engine's types)
and the designer's (their own sheet, in their words, for their bricks).
Built if a GUI needs it one day.
