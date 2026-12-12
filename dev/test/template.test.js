import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { render } from "../../engine/lib/template.js";
import { refuses } from "./support.js";

describe("render", () => {
  test("a {{key}} is replaced by its value", () => {
    assert.equal(render("Hello {{name}}", { name: "world" }), "Hello world");
  });

  test("a {{key}} may come several times", () => {
    assert.equal(render("<p>{{a}} et {{a}}</p>", { a: "x" }), "<p>x et x</p>");
  });

  test("a value of 0 is a value", () => {
    assert.equal(render("{{count}} images", { count: 0 }), "0 images");
  });

  test("a {{key}} alone on its line takes its indentation, line by line", () => {
    assert.equal(
      render("<ul>\n  {{items}}\n</ul>\n", { items: "<li>a</li>\n<li>b</li>" }),
      "<ul>\n  <li>a</li>\n  <li>b</li>\n</ul>\n",
    );
  });

  test("a {{key}} alone on its line goes with its line when the value is empty", () => {
    assert.equal(render("<ul>\n  {{items}}\n</ul>\n", { items: "" }), "<ul>\n</ul>\n");
  });

  test("a text that writes {{title}} shows it, wherever it is put in", () => {
    const text = "Write {{title}} or {{> item list}}";
    assert.equal(
      render('<p title="{{a}}">{{a}}</p>\n{{a}}\n', { a: text, title: "no" }),
      `<p title="${text}">${text}</p>\n${text}\n`,
    );
    assert.equal(
      render("{{> item list}}\n<i>{{> item list}}</i>", { list: [{ a: text }] }, () => "{{a}}"),
      `${text}\n<i>${text}</i>`,
    );
  });

  test("a forgotten key fails", () => {
    refuses(() => render("{{title}}", {}));
  });

  test("a {{key.part}} is that part of the value", () => {
    assert.equal(
      render('<img src="{{image.src}}">', { image: { src: "a.avif" } }),
      '<img src="a.avif">',
    );
    refuses(() => render("{{image.alt}}", { image: { src: "a.avif" } }));
  });
});

describe("render, a piece per item of a list", () => {
  const pieces = { item: '<li><a href="{{href}}">{{name}}</a></li>' };
  const piece = (name) => pieces[name];
  const languages = [
    { href: "/en", name: "English" },
    { href: "/de", name: "Deutsch" },
  ];

  test("{{> name list}} alone on its line puts the piece once per item, at its indentation", () => {
    assert.equal(
      render("<ul>\n  {{> item languages}}\n</ul>\n", { languages }, piece),
      '<ul>\n  <li><a href="/en">English</a></li>\n  <li><a href="/de">Deutsch</a></li>\n</ul>\n',
    );
  });

  test("an empty list takes its line away", () => {
    assert.equal(
      render("<ul>\n  {{> item languages}}\n</ul>\n", { languages: [] }, piece),
      "<ul>\n</ul>\n",
    );
  });

  test("among other HTML on its line, the pieces go where they are written", () => {
    assert.equal(
      render("  <p>In: {{> item languages}}.</p>\n", { languages }, piece),
      '  <p>In: <li><a href="/en">English</a></li>\n  <li><a href="/de">Deutsch</a></li>.</p>\n',
    );
  });

  test("among other HTML, an empty list leaves its line", () => {
    assert.equal(
      render("<div>{{> item languages}}</div>\n", { languages: [] }, piece),
      "<div></div>\n",
    );
  });

  test("a null beside the pieces takes the whole line away, every piece with it", () => {
    assert.equal(
      render("<p>{{note}} {{> item languages}}</p>\n<hr>\n", { languages, note: null }, piece),
      "<hr>\n",
    );
  });

  test("a value that is not a list fails, and so does a piece with no pieces to take it from", () => {
    refuses(() => render("{{> item languages}}", { languages: "English" }, piece));
    refuses(() => render("{{> item languages}}", { languages }));
  });
});

describe("render, a value that is not there", () => {
  test("a null takes its attribute away", () => {
    assert.equal(
      render('<a href="/de" aria-current="{{current}}">DE</a>', { current: null }),
      '<a href="/de">DE</a>',
    );
    assert.equal(
      render('<a href="/de" aria-current="{{current}}">DE</a>', { current: "true" }),
      '<a href="/de" aria-current="true">DE</a>',
    );
  });

  test("a null outside an attribute takes its line away", () => {
    assert.equal(
      render("<figure>\n  <figcaption>{{caption}}</figcaption>\n</figure>\n", { caption: null }),
      "<figure>\n</figure>\n",
    );
  });

  test("an attribute's value has the spaces at its edges trimmed", () => {
    assert.equal(
      render('<figure class="image {{class}}">', { class: "" }),
      '<figure class="image">',
    );
    assert.equal(
      render('<figure class="image {{class}}">', { class: "wide ratio" }),
      '<figure class="image wide ratio">',
    );
  });

  test("a space inside an attribute stays, between two values or a piece and a value", () => {
    assert.equal(
      render('<img sizes="{{auto}}{{sizes}}">', { auto: "auto, ", sizes: "100vw" }),
      '<img sizes="auto, 100vw">',
    );
    assert.equal(
      render(
        '<p class="{{> word words}} {{a}}">',
        { words: [{ w: "big" }], a: "red" },
        () => "{{w}}",
      ),
      '<p class="big red">',
    );
  });

  test("a class left empty is no attribute, an empty alt stays: it says something", () => {
    assert.equal(render('<figure class="{{class}}">', { class: "" }), "<figure>");
    assert.equal(
      render('<figure class="{{class}}">', { class: "right" }),
      '<figure class="right">',
    );
    assert.equal(render('<img alt="{{alt}}">', { alt: "" }), '<img alt="">');
  });

  test("an attribute alone on its line keeps its line, or goes with it", () => {
    assert.equal(
      render('<img\n  src="a.avif"\n  style="{{style}}">', { style: null }),
      '<img\n  src="a.avif">',
    );
  });
});
