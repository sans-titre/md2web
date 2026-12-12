# md2web

**Unbreakable style sheet.** A client writes plain text, a designer shapes the
site; md2web builds a light website, checks it, sends it to the host, and
refuses in plain words whatever the theme does not allow. The name is a
working title.

Today md2web is a command, typed in a terminal. The goal is an application
for the client and the designer: one interface over md2web and md2pdf alike,
plugged on these commands, so neither has to type one. What comes next is in
the [roadmap](ROADMAP.md).

## Three roles

- **The client writes.** Their texts are plain files, opened with the editor
  the computer already has. They preview the site, send it to their host,
  and keep a copy of their texts. The texts are theirs.
- **The designer makes the look.** They declare what a text may hold beyond
  plain writing (a block of opening hours, a gallery, an image on the right)
  and draw it in CSS. Nothing else is allowed.
- **The engine checks.** It compares each text with what the designer
  declared. What is not declared is refused, in a sentence the client
  understands, with the file and the line.

## An example

A designer declared a block `hours`, not a block `map`. The client writes:

```markdown
We are open:

::: hours
- Monday to Friday, 8:00 to 17:00
:::

::: map
Lyon
:::
```

The site is not built. The client reads:

```
content/hello.md, line 11: "::: map" does not exist. Possible: hours, right.
```

The client cannot break the site; the designer is not called for a comma.

## One Markdown, shared with md2pdf

md2web and [md2pdf](https://github.com/sans-titre/md2pdf), its twin for
documents on screen and paper, read a text with the same brick, the reader:
plain Markdown (CommonMark), with a small layer on top for what a designer
declares (`::: hours` blocks, `{…}` modifiers). The same rules, the same
refusals in the same words, the same typography, down to French's
non-breaking spaces. A client learns one way of writing, for their site and
for their documents. Each tool says what it takes, a theme its blocks, a
template its deepest heading; the reader refuses the rest. It lives in
`reader/`, written here and held by md2pdf as a git subtree: [the
reader](docs/reader.md).

## A site checked before it leaves

A site is not sent while something is wrong: a refused text, a page heavier
than the site allows, a link to a page that does not exist. Built twice, it is the same to
the byte, so a send only sends what changed. `md2web check` also asks the
W3C's validator about every page.

## Try it

On Debian or Ubuntu (amd64), from the `.deb` of a release:

```bash
sudo apt install ./md2web_<version>_amd64.deb
md2web new my-site
cd my-site
md2web preview
```

Tab completes the commands and their options, in bash and in zsh. The site
opens at `http://localhost:8000`. Change a text in
`my-site/content/`, run `md2web preview` again, and follow what it answers:
[your first page](docs/client-guide.md). A designer starts at
[their first hour](docs/designer-guide.md).

## For developers

```mermaid
flowchart LR
    Writer["Interface or make"] -->|"preview, send, copy"| CLI["cli.js<br>says what the client reads"]
    CLI --> Build["build.js<br>Prepare, Read, Write, Verify"]
    Content[("content/<br>site.json, theme/")] --> Build
    Build --> Public[("public/")]
    Public --> Serve["serve.js<br>the preview, on this machine"]
    Public --> Send["send.js<br>plan.js, lftp.js"]
    Send --> Host[("The host<br>ftp, ftps or sftp")]
```

- `cli.js` is the engine's one door: the build, the preview, the send, a
  copy of the content; what it tells is in `engine/messages/` and
  `reader/messages/`, in the site's language. `make` is the developer's way
  to it.
- `build.js` runs four steps, Prepare, Read, Write, Verify; `reader/` reads
  a text: CommonMark, the `:::` and `{…}` layer on top.
- `send.js` sends only what changed, over ftp, ftps or sftp.

The package carries its own Node and the W3C's validator, which runs on the
Java it recommends; vips, avifenc, lftp, curl, bsdtar and ssh come from the
system ([the installed
engine](docs/architecture.md#the-installed-engine)). In a checkout everything
runs in Docker: `make` lists the commands, `make install` puts `md2web` in
`~/.local/bin`. The rest: [architecture](docs/architecture.md), the
[examples](examples/README.md), [contributing](.github/CONTRIBUTING.md).

## Licence

GPL-3.0-or-later, as md2pdf: [LICENSE](LICENSE). What md2web carries of others,
markdown-it and Node, keeps its own licence:
[third-party notices](THIRD-PARTY-NOTICES.md).
