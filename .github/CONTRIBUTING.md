# Contributing to md2web

## Commit messages

[Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<scope>)!: <description>
```

- `type` is one of `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`,
  `build`, `ci`, `chore`, `revert`.
- `scope` is optional and lower case: `fix(print): keep the signature on the
  last page`.
- The description is in the imperative. The whole first line is 72 characters
  or fewer, with no final period.
- The body, after a blank line, says why, not what the diff already shows.
- `!` after the type, or a `BREAKING CHANGE:` line in the body, marks a change
  that breaks existing users.

## Checks

Run from `dev/`: `make` there lists the developer's targets and the site's
commands, all run from the site's folder; from the site's folder, `make` lists
only the site's (Client, Designer).

```bash
cd dev
make lint          # Biome (rules, formatting) and the type check
make format        # apply Biome's fixes and formatting
make test          # the unit tests, the integration tests, then new-site-test
make unit          # the unit tests of the engine and the reader, with their coverage
make unit TESTS=dev/test/font-add.test.js   # one file alone, no coverage, while working
make integration   # build every example, compare it with its snapshot/, check its URLs, validate its HTML, then the process tests (EXAMPLE=<name> for one example alone)
make snapshot-update  # write the examples' snapshot/ from their build, when the output is meant to change
make new-site-test # make a new site in a throwaway folder, and check it
make package       # build dist/md2web_<version>_amd64.deb, in the build image (md2web's root)
make test-deb      # install it on clean Debian and Ubuntu, and check it
```

While working, one file with `TESTS=`; before a commit, `make unit`; before a
merge, `make -C dev test`. CI runs `make -C dev lint`, `unit` and `integration`
on every push, and builds and tests the package with `package` and `test-deb`,
which are not run by hand unless the package is what changed. On a laptop, run
one suite at a time: the files of a suite run side by side, as many as Node
decides, and `TEST_CONCURRENCY=2` lowers it on a machine short of memory. A `v*`
tag publishes the package (`.github/workflows/release.yml`): it is built, tested
on clean Debian and Ubuntu, then released with its checksums. Its page shows the
summary opening the version's section of `CHANGELOG.md`, then how to install
(`make -C dev release-notes TAG=v0.1.0` prints it); a tag whose section has no
summary stops it before the build.

These targets, the tests and the configuration of Biome and TypeScript live in
`dev/`, apart from `engine/` and `reader/` (the Markdown reader shared with
md2pdf, [reader](../docs/reader.md)). A site holds the three as git subtrees of
md2web, brought up to date by `make subtree pull`, after `make subtree split`
here ([architecture](../docs/architecture.md), "How a site gets the engine").

## The package

`dev/deb/` holds what the `.deb` is made of: `build-deb-in-container.sh` (run by
`make package` in the build image, which has the Node, git and curl it needs:
no image of its own), `test-deb-in-container.sh` (run on each clean image by
`make test-deb`), `copyright`, and `node.sha256`, which pins the archive of the
official Node the package carries, as md2pdf's `python.sha256` pins its Python.
The build stops when the pinned Node's major is not the `node:` of
`engine/docker/Dockerfile.build`: to move Node, change both, the archive's
sha256 coming from nodejs.org's `SHASUMS256.txt`. The W3C's validator is the
build image's `vnu.jar`, pinned there by digest, on the Java the package
recommends. What the engine calls (vips,
avifenc, lftp, curl, bsdtar, ssh, sshpass) is the package's dependencies, never
bundled; a tool the engine starts to call is added there and in
`engine/lib/tools.js`. The version is `git describe`'s, so a tag `vX.Y.Z` gives
`X.Y.Z`. How an installed md2web finds its files and a site's own:
[architecture](../docs/architecture.md), "The installed engine".

## Code

JavaScript as the standard writes it: ES modules (`import`, `export`)
everywhere, the engine, the reader, their tests and a site's `build.js`.
`engine/package.json`, `reader/package.json` and `dev/package.json` say so,
and hold nothing else: the engine has no dependency to install. markdown-it
and its two plugins (`markdown-it-footnote`, `markdown-it-sup`), copied as
they are published into `reader/vendor/`, keep their own licences, and
markdown-it its own `package.json` (`reader/vendor/markdown-it/package.json`).

## Tests

One file per module of `engine/lib/`, named after it: `dev/test/template.test.js`
tests `engine/lib/template.js`. The reader's are named after its modules with
`reader-` in front: `dev/test/reader-read.test.js` tests `reader/read.js`, with
a declaration and its hooks and no build object, the reader knowing none. A
test gives an input and expects an output; it does not reach into the inside
of a module, so a rework does not break it. A flaw the code has today is
pinned by a test whose name starts with `known flaw:`, so fixing it shows up.
Whether a behaviour is a flaw is the team's call, not the call of whoever
writes the test: when in doubt, pin it plainly and ask.

Cases that look alike go in a list read by one loop, so adding one costs a line.
A test of an error checks that the engine refuses and, when there is a page, that
the message starts with it; the wording is left free, what a client reads is its
own piece of work.

A test that needs a theme or a folder of content builds its own, in a temporary
folder, and hands it to the module as the site's: its paths
(`sitePaths(folder)`, `engine/lib/paths.js`), or what a build hands to its
texts (`buildIn(folder)` in `dev/test/support.js`, `engine/lib/build-context.js`).
The engine reads no path from the folder it runs from. The site's theme,
`.cache/` and `public/` are never used by a test. `engine/lib/summary.js` is
tooling, so it has no unit test. `bricks.js` and `theme-settings.js` are parts
of `theme.js`, tested through `loadTheme` in `dev/test/theme.test.js`.

The unit tests pin each module; each example's `snapshot/` pins that whole
site, so a rework that moves code around shows whether the sites it builds
changed. A change meant to alter the output runs `make snapshot-update` and
commits the `snapshot/` folders with it: the diff of the commit is what the site gains or loses.

A test that calls a module goes in `dev/test/`, with the tool the module runs
(`git`, `vips`) if it runs one: `make unit` runs it, with the coverage. A test
that starts the engine as an interface does, `engine/cli.js` or a whole build, goes
in `dev/test/process/`, under the same names: `make integration` runs it after
the examples, with no coverage. What a process test leaves uncovered in
`engine/lib/` and `reader/` is covered in unit, by calling the module with fakes:
a `build.js` that builds nothing, an `lftp` or a `vnu` written for the test
(`actionSite`, `withLftp` and `withTools` in `dev/test/support.js`), which is how
`preview.js`, `publish.js`, `rehearse.js` and `validate.js` are tested. A test that
builds a site copies it from one built once, in its `before`, so that each copy
carries a full `.cache/` (`carryCache`): one cold build per file. A test about the
cache itself starts from an empty one, and says so.

A test starts from a person and what they do: a step of a guide, an answer of
a spec, a refusal they can meet, named in their words. It checks what they see
(the files written, the line told, the status), real where that is cheap, one
test per case; a corner case only if it would do harm (write outside its
folder, lose a file, send what should not be sent), and one claim at one level.
The whole angle: [docs/tests.md](../docs/tests.md).

`make unit` prints the coverage of every file of `engine/lib/` and `reader/`
(`reader/vendor/` left out), tested or not, as a report with no floor: a module
far under is looked at, never filled with tests written for the figure.
