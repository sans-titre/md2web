**Draft** — the spec of `font add`, for md2web and md2pdf; the ROADMAP's
jump "a font by its name" says why and in what order.

# A font by its name

A designer wants a free font and should not have to know what a `woff2` is.
One command fetches it once and puts it in the folder that keeps it for
good: the theme's (md2web) or the template's (md2pdf). After it, no network:
the folder copied carries its fonts, and a visitor never asks a third party
for them (a Munich court fined a site that let Google Fonts serve its
visitors, in 2022).

```
md2web font add Inter                     # in a site's folder: theme/fonts/
md2pdf font add Inter --template poster   # templates/poster/fonts/
```

Each engine writes its own command, in its own language; this file keeps
them alike: the same source, the same choices, the same answers.

## Where a font comes from

[Fontsource](https://fontsource.org/docs/api/font-id): every Google font
and other open fonts, each file at a pinned version.

- `GET https://api.fontsource.org/v1/fonts/<id>`, `<id>` the name in lower
  case, its spaces as `-` (`Source Serif 4` → `source-serif-4`). A 404 is a
  name it does not know. The answer gives `family`, `weights`, `styles`,
  `subsets`, `unicodeRange` (by subset), `license`, `npmVersion`, and
  `variants[weight][style][subset].url` with `woff2`, `woff` and `ttf`.
- The files are taken at `npmVersion`, as the URLs of `variants` give them
  (`https://cdn.jsdelivr.net/fontsource/fonts/inter@5.3.0/latin-400-normal.woff2`).
- The licence: `https://cdn.jsdelivr.net/npm/@fontsource/<id>@<npmVersion>/LICENSE`,
  kept beside the files. A `license` other than `OFL-1.1`, `Apache-2.0` or
  `MIT` is refused: the three let a font be embedded and shared.

## What is taken

- **Variants**: the regular (400) and the bold (700), upright and italic,
  those the font has. A font with no 400 or no 700 takes the weight nearest
  to it, the heavier of two as near, as CSS matches a weight; each variant
  once. Step 3 lets the designer choose instead.
- **Subsets**: every one the font has. A page loads only those its text
  needs; a PDF embeds only the characters it prints. No language decides
  it: a text in French may hold a Polish name.

## What each engine writes

The files are named `<id>-<weight>-<style>` (`inter-700-italic`), then, for
md2web only, `-<subset>`; the licence `<id>-LICENSE.txt`; the `@font-face`
rules `<id>.css`, all in the folder's `fonts/`. Nothing else in the theme or
the template is changed: the command says where the rules are, and the
designer pastes them where their CSS wants them.

- **md2web**: one `woff2` per variant and subset, and one `@font-face` each,
  with its `unicode-range` and `font-display: swap`, its `src` at
  `/fonts/<file>` as the designer's guide writes it. The engine preloads a
  font only if its `@font-face` has no `unicode-range` or one that holds
  U+0041 (`A`): the latin file, not every subset.
- **md2pdf**: the `ttf` of every subset, merged into one file per variant
  with fontTools (`fontTools.merge.Merger`), run by the Python that carries
  WeasyPrint; one `@font-face` per variant, no `unicode-range`, its `src`
  at `fonts/<file>` as the templates write it. Why: WeasyPrint embeds two
  files of one family as one font, and the second one's letters print as
  other glyphs (tried: `ż`, `ł`, `ę` drawn wrong, the text extracted right).

## What it answers

In the engine's words, in the system's language (English, French), one line
each, as every refusal (`--json` alike). The ids are the same in both
engines, so that one interface reads both:

- `font-added`: the family, the variants, the folder, the file of the rules
  to paste;
- `font-replaced`: the same, files of that font were there, in the same
  version or one that cannot be read; `font-updated`: in another version,
  `was` naming it. The version is read back from the comment that opens
  `<id>.css`;
- `font-unknown`: a name Fontsource does not know, or one that cannot be a
  font's id, with the name as typed; no request is made for the latter;
- `font-licence`: a licence it does not take, naming it;
- `font-unreachable`: no network, or Fontsource or the CDN answering an
  error or what cannot be read: nothing written;
- `font-failed`: a folder that cannot be written, a merge that fails;
- (md2web) no site here: as every command; (md2pdf) a template that does not
  exist, with those that do.

Several words unquoted (`font add Source Serif 4`) are a wrong use, which
says to quote the name.

Nothing is half written: the files are made in a folder of their own, then
moved into `fonts/` once all are there.

Past step 1, the ids both engines share: `font-address-host` (an address
of another site), `font-address-unreadable` (a Google address with no font
read in it), `font-no-variant` (none of the variants asked for, listing
those the font has); the wrong uses `font-unquoted`, `option-bad-weights`
(not whole numbers from 1 to 1000), `options-italic-both`; the list's
`font-choose` and `font-choose-again`.

## Step 2: from an address

The argument may be the address fonts.google.com gives:
`https://fonts.googleapis.com/css2?family=Inter:ital,wght@0,400;0,700;1,400`.
The family (`+` as a space) and the variants it names are read from it; the
rest is step 1. `wght@100..900` is the weights the font has in that range;
`ital@1` alone takes step 1's weights; other axes (`opsz`, `wdth`) are left
out. Several `family=` are several fonts, each added or refused by itself,
the status 1 if one is refused. The address itself is written nowhere. An
address of another site is refused before anything is fetched. A weight
the font lacks is the nearest, as in step 1.

## Step 3: the variants chosen

With a name alone, in a terminal (stdin a TTY, no `--json`), the variants
the family has are listed, numbered, upright then italic, and the designer
types the numbers to keep; an empty answer, or the end of input, keeps step
1's choice; an answer that is not numbers of the list is asked again,
saying why. `--weights 300,700` and `--no-italic` give them instead, and are
what an interface uses (`--italic` is the default, said for clarity; both
together are a wrong use). Options win over an address, an address over the
list. No `fzf`: a family has at most eighteen
variants.

## Tests

No network in a test: Fontsource's answer is a fixture, cut from the real
one (`inter`: two subsets, two weights), and the fetch is handed over as
md2web's tests hand over git. A test per answer above; md2pdf adds one
merged file printed, its `ż` drawn as `ż`.

## Comparable tools

[Astro's fonts](https://docs.astro.build/en/reference/experimental-flags/fonts)
fetch Google or Fontsource fonts at each build and self-host them; here the
fetch is once, by the designer, so a build needs no network.
[Typst](https://forum.typst.app/t/what-fonts-are-available-everywhere/3120)
reads a folder of fonts and fetches none.
