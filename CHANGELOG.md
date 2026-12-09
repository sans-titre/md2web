# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Each version opens on a short summary: the release page shows it.

## [Unreleased]

## [0.1.1] - 2026-12-09

`md2web check` works once md2web is installed: the package carries the W3C's
validator, and installs the Java it runs on.

- **Fixed**: an installed md2web said `vnu` was missing on every check. The
  validator is now in the package, the same as the one a site is checked with
  in Docker; without Java, `check` says so, as it says any missing tool.

## [0.1.0] - 2026-12-08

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
