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

## 5. Send it, keep a copy

- `md2web send` says what would change online, and sends nothing;
  `md2web send --go` sends it. Your designer sets up the address of your
  host once.
- `md2web copy <folder>` keeps a copy of your texts and images, as one
  `.zip`; `md2web restore <file.zip>` brings them back.

`md2web --help` lists everything, `man md2web` says more.
