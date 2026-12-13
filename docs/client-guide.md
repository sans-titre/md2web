# Your first page

Draft: tried from outside on an example site, not yet on a client.

You write a site's texts; a designer made its look. This page takes you from
a plain text to your page on screen. You need no code: write, look, and
follow what md2web answers.

## 1. Where your texts are

In the site's folder, `content/` holds one file a page, ending in `.md`.
Open one with the text editor your computer already has. No site yet? Make
one from an example to try:

```bash
md2web new my-site
cd my-site
md2web preview
```

The site opens at `http://localhost:8000`.

## 2. A page

Make a file `content/hello.md` and write in it:

```markdown
# Hello

My first page.
```

Run `md2web preview`. md2web answers, and the site is not built:

```
content/hello.md: no title; add a line "title: …" to the header.
```

A page starts with a header, between two `---` lines; its title is there:

```markdown
---
title: Hello
---

# Hello

My first page.
```

Run it again. md2web answers:

```
These pages have their title already, the one of their header; in the text, start at ##:
  content/hello.md, line 5
```

The title is written once, in the header. Remove the `# Hello` line, and the
page is at `http://localhost:8000/hello`.

Each answer names the file and the line, and says what to do. Do it, and
run again: that is the whole way of working.

## 3. In the menu

The menu is in `content/site.md`, on the line `navigation:`. Add your page's
name there:

```
navigation: services, work, about, hello
```

## 4. What your designer allows

Beyond plain text (paragraphs, `##` headings, lists, **bold**, *italic*,
links, images), your designer chose blocks for your site, written `::: name`
and closed by `:::`. One that does not exist is refused, with those that do:

```
content/hello.md, line 11: "::: map" does not exist. Possible: hours, right.
```

What each block is for, ask your designer once; md2web tells you the rest.

## 5. Add a language

Your designer adds it to `site.json`, after the one your texts are in:

```json
"languages": { "en": "en_GB", "fr": "fr_FR" }
```

The first language is the one a text is written in with nothing said: put
`fr` first, and your English texts are taken for French ones.

In each page, a line of the header takes the language's letters, `title_fr`,
and the text goes on under a line `+++ fr`:

```markdown
---
title: Hello
title_fr: Bonjour
slug_fr: bonjour
---

My first page.

+++ fr

Ma première page.
```

Every address now starts with its language, `/en/hello`, and the old ones lead
there. `slug_fr` is the page's in French, `/fr/bonjour`; without it, the
address keeps the file's name. The site's own words, in `content/site.md`, are
translated the same way: `tagline_fr: …`, `footer_fr: …`.

`md2web preview` lists what is left to translate, and shows it in the first
language until then; a send waits for all of it:

```
content/site.md → fr: title, author, tagline, city, description, footer, llmsIntro
```

Each page then leads to itself in the other language, at its foot, or where
your designer put that menu.

## 6. Send it, keep a copy

- `md2web send` says what would change online, and sends nothing;
  `md2web send --go` sends it. The first time, it asks where your site goes:
  the address, the folder, the login and the password your host gave you. It
  keeps them in `deploy/.env`, for you alone, and asks no more.
- `md2web copy <folder>` keeps a copy of your texts and images, as one
  `.zip`; `md2web restore <file.zip>` brings them back.

`md2web --help` lists everything, `man md2web` says more.
