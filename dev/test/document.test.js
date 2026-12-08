import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { bodyClass, writeDocument } from "../../engine/lib/document.js";

describe("the body's classes", () => {
  // The spec's table (docs/css-only-theme.md), one line per kind of page.
  const cases = [
    ["the home's text", { kind: "home", name: "home" }, "home page-home"],
    ["a file of content/", { kind: "page", name: "contact" }, "page page-contact"],
    ["a folder's page", { kind: "list", name: "galerie" }, "list page-galerie"],
    [
      "an entry, with its folder's name",
      { kind: "entry", folder: "galerie", name: "printemps" },
      "entry in-galerie page-printemps",
    ],
    ["the 404, no file's", { kind: "not-found" }, "not-found"],
  ];
  for (const [what, page, expected] of cases) {
    test(`${what}: ${expected}`, () => {
      assert.equal(bodyClass(/** @type {any} */ (page)), expected);
    });
  }

  test("the theme's brick comes after, so a rule aimed at body.<brick> keeps working", () => {
    assert.equal(
      bodyClass({ kind: "entry", folder: "projects", name: "night-lines", brick: "project" }),
      "entry in-projects page-night-lines project",
    );
  });

  test("a brick named like a class already there is said once", () => {
    assert.equal(bodyClass({ kind: "not-found", brick: "not-found" }), "not-found");
    assert.equal(bodyClass({ kind: "page", name: "about", brick: "page" }), "page page-about");
  });
});

describe("the document", () => {
  const values = {
    page: {
      lang: "de",
      title: "Projekte — Studio",
      name: "Projekte",
      description: "Ein Studio.",
      url: "https://example.org/de/projekte",
      type: "website",
      locale: "de_CH",
      locales: '<meta property="og:locale:alternate" content="en_GB">',
      image: {
        url: "https://example.org/share-card.png",
        type: "image/png",
        width: 1200,
        height: 630,
        alt: "Projekte",
      },
      robots: "",
      alternates: '<link rel="alternate" hreflang="en" href="https://example.org/en/projects">',
      data: "",
    },
    site: {
      title: "Studio",
      fonts: [{ href: "/fonts/a.woff2" }, { href: "/fonts/b.woff2" }],
      styles: "body { margin: 0; }",
      script: "  <script>\nopen();\n  </script>",
    },
    body: {
      class: "list page-projekte",
      frame: "<header>Studio</header>\n<main>\n  <p>x</p>\n</main>",
    },
  };
  const html = writeDocument(values);

  test("starts with the doctype and the page's language", () => {
    assert.match(html, /^<!doctype html>\n<html lang="de">\n<head>\n {2}<meta charset="UTF-8">\n/);
  });

  test("tells a search engine and a pasted link what the page is", () => {
    assert.match(html, /<title>Projekte — Studio<\/title>/);
    assert.match(html, /<meta name="description" content="Ein Studio\.">/);
    assert.match(html, /<link rel="canonical" href="https:\/\/example\.org\/de\/projekte">/);
    assert.match(
      html,
      /<link rel="alternate" hreflang="en" href="https:\/\/example\.org\/en\/projects">/,
    );
    assert.match(html, /<meta property="og:title" content="Projekte">/);
    assert.match(html, /<meta property="og:locale" content="de_CH">/);
    assert.match(html, /<meta property="og:locale:alternate" content="en_GB">/);
    assert.match(html, /<meta property="og:image:width" content="1200">/);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
    assert.match(html, /<link rel="icon" href="\/favicon\.svg"/);
  });

  test("preloads each font, then inlines the styles", () => {
    assert.match(
      html,
      /<link rel="preload" href="\/fonts\/a\.woff2" as="font" type="font\/woff2" crossorigin>\n {2}<link rel="preload" href="\/fonts\/b\.woff2" as="font" type="font\/woff2" crossorigin>\n {2}<style>\nbody \{ margin: 0; \}\n {2}<\/style>/,
    );
  });

  test("asks Chromium to prerender the links the pointer reaches for", () => {
    const [, rules] =
      html.match(/<script type="speculationrules">\s*([\s\S]*?)\s*<\/script>/) ?? [];
    assert.deepEqual(JSON.parse(rules), {
      prerender: [{ where: { href_matches: "/*" }, eagerness: "moderate" }],
    });
  });

  test("opens the body with its classes, the scripts first, then the frame indented", () => {
    assert.match(
      html,
      /<\/head>\n<body class="list page-projekte">\n {2}<script>\nopen\(\);\n {2}<\/script>\n {2}<header>Studio<\/header>\n {2}<main>\n {4}<p>x<\/p>\n {2}<\/main>\n<\/body>\n<\/html>\n$/,
    );
  });

  test("leaves out the line of what is empty: no robots, no script, no other language", () => {
    const bare = writeDocument({
      ...values,
      page: { ...values.page, locales: "", alternates: "" },
      site: { ...values.site, fonts: [], script: "" },
    });
    assert.doesNotMatch(bare, /noindex|hreflang|alternate|preload|\n\s*\n\s*\n/);
    assert.match(bare, /<body class="list page-projekte">\n {2}<header>/);
  });

  test("keeps a page out of the indexes when it is handed the robots line", () => {
    const hidden = writeDocument({
      ...values,
      page: { ...values.page, robots: '<meta name="robots" content="noindex">' },
    });
    assert.match(
      hidden,
      /<link rel="canonical"[^\n]*\n {2}<meta name="robots" content="noindex">\n/,
    );
  });
});
