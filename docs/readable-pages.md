# Readable pages

A page is read by people ("view source", a student, the artist's developer
friend, someone who wants to know how it is made) as much as by browsers. So
the HTML the engine writes is **laid out as a person would write it**: indented,
one attribute per line where a tag is long, the JSON-LD written out. It is not
minified, and nothing is reformatted afterwards: the pieces are written right
to begin with.

```html
<main>
  <article>
    <h1>Night Lines</h1>
    <div class="description">
      <p>Signage for a night-train platform.</p>
      <figure class="image">
        <img
          src="/medias/projects/night-lines/night-lines-800w.e2986edc.avif"
          srcset="…"
          width="1600"
          height="1200"
          loading="lazy"
          decoding="async"
          alt="A smooth colour gradient, standing in for the signs">
      </figure>
    </div>
  </article>
</main>
```

## The one rule

A `{{key}}` **alone on its line** (`engine/lib/template.js`):

- is put in at that line's indentation: each line of its value is indented by
  it, so a value is written with no indentation of its own, wherever it ends
  up;
- makes the line go if its value is empty: no blank lines where an optional
  piece (the robots line, a caption, the structured data) is absent.

A `{{key}}` in the middle of a line is put in as it is. Mustache does the same
for a partial on a line of its own. A piece of several lines (`{{> img …}}`,
the brick `img`) goes on at the indentation of the line that calls it.

So a theme's templates read like the page they make:

```html
  <main>
    {{content}}
  </main>
```

## Writing a template

- **Indent as the page will be**, two spaces a level, and put a `{{key}}`
  that holds several lines, or that may be empty, on a line of its own.
- **A long tag goes on several lines** in the template itself, one attribute
  each (see `engine/bricks/img/img.html`). The
  engine has no rule to cut a line: the theme says where.
- **Keep the whitespace that is a rendering.** Between two *inline* elements a
  space is a space: `<span class="title">…</span><span class="year">…</span>`
  stays on one line. Around a block element, a line break changes nothing.
- A value is a value: `loading="{{image.loading}}"` and
  `fetchpriority="{{image.priority}}"` are written whole by the theme, the
  engine gives `lazy` or `eager`, `high` or `auto`. A value not there takes its
  attribute or its line away: `<figcaption>{{caption}}</figcaption>` goes with
  no caption.

## What is left as it is

- **The inlined CSS and JavaScript** start at the left edge inside their tag,
  as the theme's files are written. Indenting a script can change a template
  literal that runs over several lines, and a stylesheet is recognised as it is
  in a brick's `.css`. Only the JSON (the structured data, the speculation rules) is
  written out and indented.
- Comments are removed, as before.

## What it costs

Two spaces a level. Compression absorbs almost all of it: a few tens of
bytes per page once compressed, nothing next to the images and fonts of a
first visit. Of the layouts measured (tabs, four spaces, indenting the CSS and
JavaScript too, cutting every long tag), two spaces cost the least.

What is still long: prose, the `srcset` lists (three or four URLs), and a
theme's own one-line pieces.

## How other tools do it

Astro has `compressHTML`, Hugo `minifyOutput`; Eleventy has no minifier, one
is added as a transform. This engine writes readable HTML and does not minify:
what a page weighs is the images' and fonts' business, and a few bytes are the
price of a page one can read. A site that wants the bytes can minify after the build.
([Astro configuration](https://docs.astro.build/en/reference/configuration-reference/),
[Hugo, configure minify](https://gohugo.io/configuration/minify/),
[Eleventy, transforms](https://www.11ty.dev/docs/transforms/))
