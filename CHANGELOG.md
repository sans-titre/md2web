# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Each version opens on a short summary: the release page shows it.

## [Unreleased]

## [0.4.0]

A brick writes a part only when it has something to show: a heading leaves
with its empty list, and a group takes a video beside its pictures.

- **Changed**: `md2web preview`, when its port is taken, says the command that
  chooses another.
- **Added**: a brick writes a part under a condition, with Mustache's
  sections (`{{#key}}…{{/key}}`, `{{^key}}…{{/key}}`): a heading leaves with
  its empty list.
- **Added**: a video in a group whose piece names it (`{{#video}}`).

## [0.3.0]

A site is sent with `md2web` alone: the first `md2web send` asks where it goes,
keeps it, and no file has to be written by hand.

- **Added**: `md2web send` asks, at a terminal, for the address, the folder, the
  login and the password it does not find in `deploy/.env`, and keeps them
  there, readable by their owner alone. The first time it only says what it
  would send and remove, `--go` or not.
- **Added**: over sftp, a server met for the first time shows its key's
  fingerprint and is trusted on a yes; one that shows another key later is sent
  nothing, and why is told.
- **Added**: a theme computes values of its own in `theme/computed.js`, for the
  fields its bricks declare `computed`: no `build.js`, nor a copy of the engine.
- **Changed**: what the W3C's validator does not know yet is left out by
  `"w3cIgnore"` in `site.json`, no longer by `W3C_IGNORE` in the environment.
- **Changed**: `make deploy production` reads the same `deploy/.env`, now with
  `URL_production` and `TARGET_production`; `deploy/targets.mk` is no longer
  read. A password is taken as it is typed: a `$$` written for make is now two
  `$`.
- **Fixed**: a password with a space, a quote or a `;` did not reach the host as
  it was.

## [0.2.0]

Tab completes `md2web` in bash and in zsh, and a site in two languages goes
smoothly: the client's guide says how to add a language, and the language menu
fits anywhere in the designer's HTML.

- **Added**: Tab gives the commands, the options of the one typed, the examples
  of `new --from`, the folders and the `.zip` a command takes; in zsh, with a
  line on each. The package installs it, nothing to set up.
- **Added**: "Add a language" in the client's guide.
- **Added**: the engine's frame leads from one language to the other, in its
  footer, on a site that has several.
- **Fixed**: `md2web send` with no host given ended on an error of Node; it says
  which settings are missing and what each one is.
- **Fixed**: a site with no `footer:` showed the word "undefined" at the foot
  of its pages.
- **Fixed**: a `--port` that is not a port is told as such, before anything is
  built.
- **Fixed**: a list's piece sharing its line with other HTML
  (`<div>{{> language page.languages}}</div>`) went out as it was written; it
  is now put in there.
- **Fixed**: the titles and the other texts of a header, and the site's own
  words, kept their straight quotes and apostrophes; they are set in their
  language's typography, as the texts are.
- **Fixed**: a `<` or a `&` in a title, or in any text of a header and of
  `content/site.md`, was read as HTML; it is shown as it was typed.
- **Fixed**: a text that writes `{{title}}`, to speak of templates, stopped the
  build or was filled; it is shown as it was typed.
- **Fixed**: a page whose first sentence holds a `<` or a `&` showed `&lt;` in
  its description, in a search result or a share card.
- **Fixed**: a build started while another one ran, a preview that watches for
  one, could stop on an error of Node; it now says so, and waits its turn.
- **Fixed**: a build in French told some of its lines in English.

## [0.1.1]

`md2web check` works once md2web is installed: the package carries the W3C's
validator, and installs the Java it runs on.

- **Fixed**: an installed md2web said `vnu` was missing on every check. The
  validator is now in the package, the same as the one a site is checked with
  in Docker; without Java, `check` says so, as it says any missing tool.

## [0.1.0]

md2web turns plain texts into a light website. The designer declares what a
text may hold beyond plain writing and draws it in CSS; the client writes,
previews and sends the site; whatever the designer did not declare is
refused, at its line, in a sentence the client understands.

- **A site in three commands**: `md2web new my-site`, then `md2web preview`
  to see it, `md2web send --go` to put it on its host by FTP or SFTP, only
  what changed.
- **Checked before it leaves**: a refused text, a page heavier than the site
  allows or a broken link stops the send; the same texts make the same site.
- **A language's typography**: curly quotes and apostrophes, and in French
  the non-breaking spaces, set by md2web whatever was typed; a site in
  several languages.
- **Light pages**: images resized for each screen and converted to AVIF at
  the build, the styles inlined in the page.
- **A free font by its name**: `md2web font add Inter` fetches it once into
  the theme, with its licence; a visitor never asks Google for it.
- **One text, the web and print**: the same Markdown, read by the same code,
  makes a PDF with [md2pdf](https://github.com/sans-titre/md2pdf).
