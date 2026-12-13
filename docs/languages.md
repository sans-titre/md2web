# Languages: one page, one URL, per language

A site is written in one to four languages (more work, nothing more
complicated). **Every page exists once per language, each at its own URL**:

```
/en/projects/night-lines
/de/projekte/nachtlinien
/fr/projets/lignes-de-nuit
/it/progetti/linee-notturne
```

Four files, each holding one language and nothing else. No script chooses
what to show: the language switch in the footer is four plain links.

## Why

A search engine indexes a URL, in the one language the page is written in:
Google reads *"the visible content of your page to determine its language"*.
It also says plainly: *"Google recommends using different URLs for each
language version of a page rather than using cookies or browser settings to
adjust the content language on the page."* A page that held all four languages
and hid three with CSS was one page in one language; the other three could not
be found by a search, and someone in Zurich searching in German would not have
found the German text. ([Managing multi-regional and multilingual
sites](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites))

It also lightens the pages: no script, no hidden text.

What it costs is the reload when a reader changes language. See
[the switch](#the-switch-what-it-costs-and-what-softens-it).

## The shape of a URL

```
/{language}/{segment}/{segment}        /de/projekte/nachtlinien
/{language}                            /de          the root of a language
/                                      the root, see below
```

- The language comes first, always, even for the default language: `/en/…`
  and not `/…` (a site of one language has none, see
  [below](#a-site-of-one-language)). Hugo (`defaultContentLanguageInSubdir`) and Astro
  (`prefixDefaultLocale`) offer the same choice; with a prefix everywhere, no
  language is "the real one" and `/` is free to choose a language for the
  reader.
- Segments are **translated**: `/de/projekte`, not `/de/projects`. A page's
  name is its own in each language.
- No extension, no trailing slash. A page is a flat file: `de/projekte.html`
  (the list) sits next to `de/projekte/` (the entries). The server maps the
  one onto the other (`engine/docker/apache/.htaccess` on the host,
  `engine/lib/serve.js` in the preview).
- A segment is lowercase letters and digits separated by dashes. It ends up in
  a URL, is read aloud and typed by hand: no accent, no space, no capital.
- The first segment of a page cannot be a language code: what `/en/…` means
  must stay one thing.

## Setting it up

`site.json`:

```json
"languages": { "en": "en_GB", "de": "de_CH", "fr": "fr_CH", "it": "it_CH" }
```

- `languages`: each language and its Open Graph locale. **The first is the
  language the site is written in**: the text before any `+++` line, the
  slug that is a file name, the language a missing translation shows. The
  order is the order of the sitemap and of the language menu.
- **The first is also the default language**, given to a reader who asks for
  none: where `/` leads, what `x-default` points to, the language of the root
  `llms.txt`, and the one an address with no language in it falls back to
  (see [Redirects](#redirects)). One setting, as Zola and Kirby have it: a
  site written first in French welcomes in French a reader whose browser
  speaks none of its languages. `site.json` refuses a `defaultLanguage`.

## A site of one language

With one language in `site.json`, a reader has nothing to choose, so the URLs
say nothing of it:

```
/services           the page, not /en/services
/                   the home page itself (index.html), not a redirect
```

- Hugo (`defaultContentLanguageInSubdir`) and Astro (`prefixDefaultLocale`)
  both leave the default language without a prefix unless asked.
- No root page that lists languages, no `Accept-Language` rule, no `hreflang`
  (a page has no other version to name), no language menu: the theme leaves out
  `theme/bricks/skeleton/language.html` and the
  `{{> language page.languages}}` line of its `skeleton.html`. A title or a
  segment is a plain string, and no `+++` block is needed.
- A page cannot be called `index`: that is the root's file.
- Adding a language later is safe: every address of the site with no language
  leads, for good, to its page under the new prefix (see
  [Redirects](#redirects)). The other way, taking languages away, does not
  redirect: `/en/services` becomes a 404.
- `dev/make/check.sh` asks the one-language questions (the root answers 200
  with no redirect, nothing answers behind a language prefix) in place of the
  root and the language ones.

## Writing

### Texts

One file per page, every language in it, as before:

```markdown
Signage for a night-train platform, readable at three in the morning.

+++ de

Beschilderung für einen Nachtzug-Bahnsteig, lesbar um drei Uhr morgens.
```

The text before the first `+++` is in the first language. A language with no
block shows the first language's text, and is a translation missing: a
preview lists it, a send refuses it ([interface.md](interface.md)). A text the
same in every language is written in each. Either way the text is read once
per language, so that the theme's layouts and blocks can speak each one.

### Titles and slugs, in the frontmatter

Every page names itself in its own file: a project, `about.md`, and a folder
by the file of its name beside it (`content/projects.md` is the page of the
projects, its title and its name in the URL). `content/home.md` is the home
page, `accueil.md` on a site first in French: a title, and no slug, the
root has no name.

```yaml
---
title: Night Lines
title_de: Nachtlinien
title_fr: Lignes de nuit
title_it: Linee notturne
slug_de: nachtlinien
slug_fr: lignes-de-nuit
slug_it: linee-notturne
year: 2024
---
```

- The **file name is the slug in the first language**: `night-lines.md`.
- Every other language may give its own, `slug_xx`; with none, the page
  keeps the first language's there (`/de/people/anna-berger`). A slug is an
  address, not a text a reader reads: the same word in two languages is no
  translation missing.
- The slugs are never made from the titles. Correcting a typo in a title does
  not move a page, and a page that moved is a link that broke.
- The slug of a folder is its name in the first language, `projects`, and
  its page beside it gives the others: `slug_de: projekte`.
- Two entries of a collection cannot share a slug in a language.

### Links between pages

A text links to a page by its **address**: its segments in the first language,
no prefix, as it has always been written:

```markdown
See the [projects](/projects), or read [about the studio](/about).
```

The same line is in every language block. When the page is written, each link
is made to lead to the page in the language it is read in: in German,
`/de/projekte` and `/de/ueber-uns`. Nobody writes a prefix, nobody translates
a link. The same goes for the `href`s the engine and the theme write
themselves (the nav, the lists, the logo's link to `/`), for the URLs in the
structured data and in the Markdown copies.

A link to something that is not a page (`/medias/…`, `/llms.txt`) stays as it
is. A link to a page that does not exist stops the build ("dead internal
link").

## `build.js`

A site's `build.js` is four lines: `engine.prepare()`, `site.read()`,
`site.write()` and `site.verify()`, and a site with none is built by the
engine's, the same; `site.write()` may be handed the values the theme
computes, the third argument of each function being the language being written ([bricks.md](bricks.md), `computed`). What its pages are made of is
`theme/theme.json` (`"home"`, `"pages"`, `"notFound"`: [bricks.md](bricks.md)), what they
say is `content/`.

Each page is written once per language: the engine makes its brick for each,
with that language as **the current language**, the one a theme text and a
translated value are read in.

- A page's **segments** are its folder's slug, then its own, in each
  language. A slug given per language must name every language, and each
  must be a slug; no silent fallback.
- `entry.url` is a page's **address**, the one a text links by. Its URLs are
  in each language (`engine/lib/urls.js`).

## The theme

### Texts are written for every language at once

A word the theme writes itself is named, `{{words.backHome}}`, and given in
every language in `theme/theme.json` (`"words"`, [bricks.md](bricks.md)):
one place per word, which the client may replace in `content/site.md`.
Anything else a brick says per language is written in each, in an element
of its own:

```html
<p><span lang="en">This page does not exist.</span><span lang="de">Diese Seite gibt es nicht.</span></p>
```

The engine keeps the language of the page being written: in `de`, the line
above is `<p>Diese Seite gibt es nicht.</p>`. The other elements are gone, and
the kept one loses its `lang` (and its element too, if `lang` was all it had:
`<span class="sr" lang="de">…</span>` stays a `<span class="sr">`). It applies
to every brick (`theme/bricks/`), image layouts included, to *leaf*
elements only (no element of the same name inside). A text holds no HTML:
it is refused there. A **block of text** (a brick a text names with `:::`)
is written the same way: its HTML says its own words for every language at
once.

A text written for a language the site does not have is dropped; a language
the theme has no text for shows nothing at that place. Add the text.

### The language menu

`theme/bricks/skeleton/language.html` is written once and repeated for each language:

```html
<a href="{{href}}" hreflang="{{code}}" lang="{{code}}" aria-label="{{name}}"{{current}}>{{code}}</a>
```

| Value | |
|---|---|
| `{{code}}` | `de` |
| `{{name}}` | the language's name in itself, `Deutsch` (`Intl.DisplayNames`) |
| `{{href}}` | the same page in that language |
| `{{current}}` | `true` on the language of the page, else not there: `aria-current="{{current}}"` goes |

The engine's own frame has this menu, the names written in full, in the footer
of a site in several languages: a theme with no frame of its own has nothing
to write. In a theme's,
`skeleton.html` places the menu with `{{> language page.languages}}`: the piece
`language.html` once per language. The piece is optional, but asking for it
without it stops the build.

- **Keep `hreflang`:** it says which language the page the link leads to is in.
- **`lang="{{code}}"` and `aria-label="{{name}}"`** make a screen reader say
  *Deutsch* in a German voice, where the glyph `DE` is spelt "D E". The visible
  text is the theme's to choose (`DE`, `Deutsch`, a flag is not a text):
  keep the accessible name containing it, a voice command says what is seen
  (WCAG 2.5.3).
- Styling: `a[aria-current]` is the language shown.

### No wrapper, no script

The text of a page is no longer inside a `<div lang>` per language: a theme's
`.description > * > * + *` is `.description > * + *`. The engine writes **no
JavaScript** and no CSS of its own. The
JavaScript of a brick (`<brick>/<brick>.js`) is the theme's own.

### What `skeleton.html` is given

Two values, `page` and `site` (their parts are in [bricks.md](bricks.md)):
`{{page.lang}}`, `{{page.languages}}` (a list, for
`{{> language page.languages}}`), and the others. The head is the engine's:
the `hreflang` links, the Markdown copy's, `og:locale` and its alternates are
written by it, never by the theme. There is no `data-languages` any more, no
`lang-xx` class on `<body>`.

## What a page tells the engines

In the `<head>` of `/de/projekte/nachtlinien`:

```html
<link rel="canonical" href="https://example.org/de/projekte/nachtlinien">
<link rel="alternate" hreflang="en" href="https://example.org/en/projects/night-lines">
<link rel="alternate" hreflang="de" href="https://example.org/de/projekte/nachtlinien">
<link rel="alternate" hreflang="fr" href="https://example.org/fr/projets/lignes-de-nuit">
<link rel="alternate" hreflang="it" href="https://example.org/it/progetti/linee-notturne">
<link rel="alternate" hreflang="x-default" href="https://example.org/en/projects/night-lines">
<link rel="alternate" type="text/markdown" href="/de/projekte/nachtlinien.md">
```

- Each page names **all its languages, itself included**, and every page names
  every other: Google ignores an annotation the other page does not return.
- `x-default`: the same page in the default language, on every page, the home
  included: the one place `/` also sends a reader whose language the site does
  not have, so the two say the same thing. (The home page used to name `/`; the
  link rewriting that makes every link of the site lead to the page's language
  turned it into the home of its own language, so the four home pages named
  four different defaults.)
- A page kept out of the index (the 404) names none.
- `og:locale` is the page's, `og:locale:alternate` the others'. `inLanguage`
  in the structured data (the home's) is the page's language.
- `sitemap.xml` lists every URL of every language, and nothing else: Google
  says the `<head>`, the HTTP header and the sitemap are equivalent and that
  *"there's no benefit in Search"* to using several.

The Markdown copy of a page is in the page's language too:
`/de/projekte/nachtlinien.md`, the German text alone.

### `llms.txt`

One per language, in the format of [llmstxt.org](https://llmstxt.org): the
root `/llms.txt` is the default language's, the others' are `/de/llms.txt`, …
Each lists, first, the other languages' files, each named in itself.

### The root

`/` is the one URL with no language. A visitor on `/` is sent to a language
([Redirects](#redirects)). For a server that does not do it, `index.html` is a
page of one link per language, that moves on to the default language after an
instant. It holds nothing but the languages' own names.

## The switch: what it costs, and what softens it

A change of language is a page load. Measured in Chromium, Firefox and
WebKit (Playwright, from the click to the first contentful paint): a fraction
of a second, about the same in the three engines, the round trip being most
of it.

Fetching the other languages ahead (a speculation rule, Chromium only) made
the switch near instant. **It was tried and dropped**: it cost every page
view, a request per other language, more than the page gained by being one language, for a click that comes once in a
visit if at all, in one browser, and it hides the click from the server (see the
cookie below). What stays is one rule, the same on every page:

```html
<script type="speculationrules">
  {
    "prerender": [
      {
        "where": { "href_matches": "/*" },
        "eagerness": "moderate"
      }
    ]
  }
</script>
```

A link is rendered ahead in Chromium once the pointer has been on it for a
moment: nothing loads that the reader has not reached for, and the click that
follows is nearly instant. Firefox and Safari ignore the block, and do a normal
page load.

Not measured: a real network, prerendering (Chromium refuses it while a test
tool drives it: `PrerenderingDisabledByDevTools`, so it is judged by hand), and
pages heavier than the example's.

## Redirects

All in the `.htaccess` the build writes: `engine/lib/routes.js` computes what
depends on the site (the languages, the old addresses, the 404 pages) as one
table, which `engine/lib/htaccess.js` renders into the template
`engine/docker/apache/.htaccess`. The preview, `engine/lib/serve.js`, answers
the same way from the same table ([architecture.md](architecture.md), "The
preview is served by Node"), so it cannot drift from the host. No cookie
anywhere.

**`/`** answers 302 to the browser's first language (`Accept-Language`) if the
site has it, else the default language, with `Vary: Accept-Language`.

| `Accept-Language` | `/` goes to |
|---|---|
| `de-CH, de;q=0.9, en;q=0.8` | `/de` |
| `ja, fr;q=0.8` | `/en` (Japanese, the first, is not a language of the site: the default) |
| `en, de;q=0.9` | `/en` |
| nothing, `*`, `ja` | `/en` (the default language) |

Only the first language counts, and the weights are not read: a browser puts the
one its reader prefers first, and "the first, or the default" is a rule that can
be said in a breath. (An earlier version walked down the list and skipped the
languages the site lacks or the browser refuses; it was a page of expression for
a case that is rare.) Google's advice is to avoid redirecting by guessed language, and
it provides `x-default` for "language selectors or auto-redirecting home
pages": the root is that page, and the only one that redirects. It is a 302:
the answer depends on who asks.

**One name for the site.** The host of site.json's `url`, `example.org`, is the
one that answers: `www.example.org` (or, when the `url` has `www.`, the name
without it) leads there, for good (301), in https, in one hop, with the path
and the query kept. The target is written in full, which also keeps the
server from adding a port of its own. Left alone, the site would be served a
second time under the other name (marked `noindex`, but still two addresses).

**An address with no language** in it leads, for good (301), to the page in the
language that name is in:

```
/projekte/nachtlinien   →  301  /de/projekte/nachtlinien
/projets/lignes-de-nuit →  301  /fr/projets/lignes-de-nuit
```

This is what a site answered before its pages had a language in their URL
(the old addresses are the first language's), and what a reader may type. A
name that several languages have, or that two pages have in two languages,
goes to the default language's page if it is one of them, else to the first.
Any other address with no language is a 404. The build writes one line per page
and language; indexed pages only.

**A 404 per language**: an unknown address under `/de/` shows the German 404
(`de/404.html`), any other the default language's. It needs a page named by
`"notFound"` in `theme/theme.json` (a brick); without one, Apache's own is
shown. It uses `<If>`
and `ErrorDocument` (Apache 2.4): to check on the host at the first deploy.

`make check` asks all of it, from `public/` after `make build`: a throwaway
Apache is given the built site and curl asks it, as the site's own host, what
the `.htaccess` is meant to answer (`dev/make/check.sh`). The preview server
is given the same `public/` and asked the same questions: a rule that one
answers and the other does not fails the check, and both are asked even if the
first fails. What only a host does, the one name of the site and the refusal of
a copy in a subfolder, is asked of the Apache alone. No server to start first,
nothing rewritten: the file tested is the one deployed.

- every page of the sitemap: found, in brotli, open to search engines;
- the root: with no language, with a first one the site lacks, with a region
  (`de-CH`), with the wanted language second, and `Vary`;
- every address with no language, **worked out from the sitemap and not read
  from the `.htaccess`**: a rule that is wrong or gone must be seen;
- the 404 of each language, told by its size;
- the older rules of the file: a preview host is `noindex`, a copy of the site
  in a subfolder is a 404, the three forms of a URL lead to one, fonts and
  images are cached a year.

## To watch in use

Choices made, to look at again once the site is lived with:

- **An address with no language goes to the default language, not to the
  browser's.** `/projets/lignes-de-nuit` leads to the page in the language that name is
  in, and a name several languages share to the default language's page. Only `/` reads the browser's language. A reader who follows an old link
  with a browser in another language lands in the default one, a click from the
  menu away from theirs. Decided on purpose; to watch.
- **The language a reader chose by hand is not remembered.** No cookie, no
  storage: coming back through `/` is the browser's language again. Fine when the
  two agree, a nuisance when they do not. A cookie set only by a click on a
  language link may be exempt from consent (below); not built.
- **Nothing is fetched ahead for the other languages.** A switch is a page load
  (see above), a little faster in Chromium after a
  moment of hover.
- **A text with no translation shows the first language's text** under the
  other language's URL, in a preview only, which lists it; a send refuses it.
- **On one real host, every redirect to an address of the site
  carries the port: `https://example.org:443/fr`.** The root, the old
  addresses, a trailing slash, `/index.html`: not the `http` to `https` rule,
  whose target is written in full. A browser and a search engine read `:443` as
  the default port, one hop, the page answers 200: harmless, only `curl` shows
  it. The cause is probably the host's TLS proxy (not confirmed); local
  `make check` cannot show it. If it ever matters, try a redirect written in
  full (`https://%{HTTP_HOST}/fr`, as the `https` rule is) on the preview first,
  and give `check.sh` both forms. Left as it is.

### If a cookie for the language is ever added

Not a lawyer's opinion, a reading of the sources. A cookie that holds only
the language the reader asked for is in the class the rules exempt from
consent: the CNIL lists trackers that personalise the interface "such as the
choice of a language" as exempt when that personalisation is an expected part of
the service, and its recommendation takes a language-preference cookie as an
example. The conditions that keep it exempt: set **only after an explicit
action** (a click on a language link, not on arrival), holding **only the
language code**, used for **nothing else**, a lifetime that is reasonable, and
a line about it in the site's privacy information. It would be set by a click,
not by the server on every page of a language. localStorage is under the same
rule as a cookie (ePrivacy art. 5(3)), a theme's own day/night choice included.
Sources: [CNIL, Cookies et traceurs: que dit la loi](https://www.cnil.fr/fr/cookies-et-autres-traceurs/que-dit-la-loi),
[CNIL recommendation, January 2026](https://www.cnil.fr/sites/default/files/2026-01/recommandation_cookies_consolidee.pdf),
[Article 29 Working Party, opinion 04/2012](https://www.espcoalition.org/sites/default/files/resources/WP29%20Opinion%20on%20Cookies%20Consent%206-12-12%20red.pdf).
Not checked: the law of other countries (Swiss law, for one).

**Not built, and why.** Decided against for now: `/` already follows the
browser's language, so a cookie would only matter to a reader whose choice is not
their browser's, coming back through the bare address. Tried in a throwaway
Apache with Chromium and Firefox, in case it is taken up again:

- A server-side cookie (mod_rewrite's `[CO=…]` flag, no script) on a navigation
  from a page of another language works when the server sees the click. With a
  page fetched ahead, it does not: the click is served from the browser's cache
  and the server only ever saw the prefetch.
- A `Set-Cookie` on a prefetch response is applied by Chromium at once, before any
  click: the last language fetched wins. Unusable.
- A cookie set by a few lines of JavaScript at the click works, and the prefetched
  page is still used.
- The `ping` attribute of a link sent nothing in either browser.
- `[CO=…]` wants a domain of at least two parts (so no plain `localhost`), a
  lifetime in minutes, and `samesite` only from Apache 2.4.47.

With no language fetched ahead, as now, the server-side cookie needs no script.

## Errors

| The build says | Because |
|---|---|
| `no "slug_de" (the page's name in de, …)` | a page without the slug of a language |
| `content/projects.md is missing: it is the page of the folder` | a folder of entries with no page beside it |
| `the slug in fr, "Lignes de Nuit", is not lowercase letters and digits separated by dashes` | a slug that is not one |
| `the same slug in de, "…"` | two entries, one URL |
| `unknown frontmatter line "slug_es: …"` | a slug for a language the site does not have |
| `{…}: a name in the URL, but none in it` | a segment given for some languages only |
| `its first segment in de, "en", is a language's code` | a segment that would read as a language |
| `both are /de/… in de` | two pages with the same name |
| `no current language: this is written for a page, inside its content() …` | a language-dependent helper called outside a page |
| `content is a function of the language, (lang) => …` | `content: render(…)` and not `content: () => render(…)` |
| `dead internal link(s)` | a text links to an address that is no page |

## How other tools do it

- **Hugo**: one file per language (`about.fr.md`), translations linked by name
  or `translationKey`; translated URLs by `slug` or `url` in the frontmatter;
  the default language in a subdirectory with `defaultContentLanguageInSubdir`.
  [Multilingual mode](https://gohugo.io/content-management/multilingual/),
  [configuration](https://gohugo.io/configuration/all/).
- **Astro**: `prefixDefaultLocale`; with it, a URL without a prefix is a 404
  unless a fallback is set; the browser's language is read for pages rendered
  on demand only. [Internationalization
  routing](https://docs.astro.build/en/guides/internationalization/).
- **Eleventy**: `locale_url` and `locale_links` to link translations, and the
  `hreflang` links written by hand from them. [i18n
  plugin](https://www.11ty.dev/docs/plugins/i18n/).
- **MDN**: `/` and any URL without a language → 302
  to the language of `Accept-Language`, `/en-US/` when there is none.

This engine differs on one point: it keeps every language of a text in **one
file** (`+++ de`), where Hugo, Astro and Eleventy make a file per language,
because a translation sits next to the text it translates, and the writer sees
at once what is missing.

## Where it lives

| | |
|---|---|
| `engine/lib/urls.js` | the shape of a URL, the slug rule |
| `engine/lib/pages.js` | a page per language, the values of its `<head>`, the links made to lead to a language, the root |
| `engine/lib/document.js`, `engine/document.html` | the page around the frame: its `<head>`, the `<body>` and its classes |
| `engine/lib/i18n.js` | the current language, `localized`, the theme's texts per language, the `+++` blocks |
| `reader/header.js`, `engine/lib/source.js` | the header's lines, the slugs |
| `engine/lib/jsonld.js`, `llms.js`, `site-files.js` | structured data, Markdown copies, `llms.txt`, the sitemap, in each language |
