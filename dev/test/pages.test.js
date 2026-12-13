import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, beforeEach, describe, mock, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import { createPages } from "../../engine/lib/pages.js";
import { render } from "../../engine/lib/template.js";
import { refuses } from "./support.js";

// pages.js weighs a page against the favicon and writes nothing itself: a
// folder of its own holds the favicon the tests give it.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-pages-"));
fs.writeFileSync(path.join(work, "favicon.svg"), "<svg/>");

before(() => useLanguages(["en", "de"]));
beforeEach(() => mock.method(console, "log", () => {}));
after(() => {
  mock.restoreAll();
  fs.rmSync(work, { recursive: true, force: true });
});

// A frame writes what goes inside <body>: the head is the engine's.
const FRAME = `<nav>
  {{page.nav}}
</nav>
<main>{{page.content}}</main>
<footer>{{site.footer}}
  {{> language page.languages}}
</footer>`;
const BRICKS = {
  frame: FRAME,
  language: '<a href="{{href}}" aria-current="{{current}}">{{code}}</a>',
};
const config = {
  site: {
    title: { en: "Studio", de: "Studio" },
    footer: "© 2026",
    description: { en: "A studio.", de: "Ein Studio." },
  },
  base: "https://example.org",
  languages: ["en", "de"],
  defaultLanguage: "en",
  locales: { en: "en_GB", de: "de_CH" },
  weightLimit: null,
};
const share = { url: "/share-card.png", width: 1200, height: 630, type: "image/png" };
const projects = { en: "projects", de: "projekte" };
const nightLines = { en: "night-lines", de: "nachtlinien" };

// A fresh set of pages over a theme of the tests' own, which says what it was
// asked for: the bricks each page said it used.
function setup() {
  /** @type {Set<string>[]} */
  const asked = [];
  const theme = {
    settings: { frame: "frame" },
    brick: (/** @type {string} */ name) => BRICKS[name],
    render: (/** @type {string} */ name, /** @type {Record<string, any>} */ values) =>
      render(BRICKS[name], values, (/** @type {string} */ piece) => BRICKS[piece]),
    assets: (/** @type {Set<string>} */ uses) => {
      asked.push(uses);
      return { styles: [...uses].join(","), script: "", fonts: [{ href: "/fonts/text.woff2" }] };
    },
    share,
  };
  const paths = { OUTPUT: work, FAVICON: path.join(work, "favicon.svg") };
  // The parts of the theme and of the paths this module reads.
  const pages = createPages({ paths, config, theme });
  return { pages, asked };
}

const written = (/** @type {{ file: string, bytes: any }[]} */ files) =>
  /** @type {Record<string, string>} */ (
    Object.fromEntries(files.map(({ file, bytes }) => [file, bytes]))
  );

describe("a page", () => {
  test("is written once per language, each at its own URL, with its brotli", () => {
    const { pages } = setup();
    pages.page([projects], {
      title: { en: "Projects", de: "Projekte" },
      content: () => "<p>x</p>",
    });
    const files = written(pages.finish());
    assert.ok(files["en/projects.html"]);
    assert.ok(files["de/projekte.html"]);
    assert.ok(files["en/projects.html.br"]);
    assert.ok(files["de/projekte.html.br"]);
    assert.equal(pages.accounts.compressed.files, 3);
  });

  test("has its own head: title, canonical address, language, description", () => {
    const { pages } = setup();
    pages.page([projects], { title: { en: "Projects", de: "Projekte" }, content: () => "" });
    const html = written(pages.finish())["de/projekte.html"];
    assert.match(html, /<html lang="de">/);
    assert.match(html, /<title>Projekte — Studio<\/title>/);
    assert.match(html, /<link rel="canonical" href="https:\/\/example\.org\/de\/projekte">/);
    assert.match(html, /content="Ein Studio\."/);
  });

  test("is a whole document: the frame inside its <body>, whose classes say what the page is", () => {
    const { pages } = setup();
    pages.page([projects, nightLines], {
      title: "Night Lines",
      kind: "entry",
      name: "night-lines",
      folder: "projects",
      brick: "project",
      content: () => "<p>x</p>",
    });
    const html = written(pages.finish())["en/projects/night-lines.html"];
    assert.match(html, /^<!doctype html>\n<html lang="en">\n<head>\n/);
    assert.match(html, /\n<body class="entry in-projects page-night-lines project">\n/);
    assert.match(html, /<main><p>x<\/p><\/main>/);
    assert.match(html, /<\/footer>\n<\/body>\n<\/html>\n$/);
  });

  test("is a plain page when it says no kind", () => {
    const { pages } = setup();
    pages.page([projects], { title: "Projects", content: () => "" });
    assert.match(written(pages.finish())["en/projects.html"], /<body class="page">/);
  });

  test("hands its frame what the body shows, nothing of the head", () => {
    const { pages } = setup();
    /** @type {Record<string, any>[]} */
    const seen = [];
    pages.page([projects], {
      title: "Projects",
      content: () => "<p>x</p>",
      frame: (values) => {
        seen.push(values);
        return values;
      },
    });
    pages.finish();
    assert.deepEqual(Object.keys(seen[0].page).sort(), [
      "content",
      "footerMenu",
      "footerNavigation",
      "lang",
      "languages",
      "languagesMenu",
      "nav",
      "navigation",
      "navigationMenu",
    ]);
    assert.deepEqual(Object.keys(seen[0].site).sort(), ["footer", "title"]);
  });

  test("a site with no footer: the line of its frame goes, never the word undefined", () => {
    const { footer } = config.site;
    BRICKS.frame = "<footer>\n  <p>{{site.footer}}</p>\n</footer>";
    Reflect.deleteProperty(config.site, "footer");
    try {
      const { pages } = setup();
      pages.page([projects], { title: "Projects", content: () => "" });
      assert.match(written(pages.finish())["en/projects.html"], /<footer>\s+<\/footer>/);
    } finally {
      config.site.footer = footer;
      BRICKS.frame = FRAME;
    }
  });

  test("stops a frame that asks for a value of the head, which is the engine's", () => {
    const { pages } = setup();
    BRICKS.frame = "<p>{{page.description}}</p>";
    try {
      assert.throws(
        () => pages.page([projects], { title: "Projects", content: () => "" }),
        /no value for \{\{page\.description\}\}/,
      );
    } finally {
      BRICKS.frame = FRAME;
    }
  });

  test("preloads the fonts its CSS declares, in its head", () => {
    const { pages } = setup();
    pages.page([projects], { title: "Projects", content: () => "" });
    assert.match(
      written(pages.finish())["en/projects.html"],
      /<link rel="preload" href="\/fonts\/text\.woff2" as="font" type="font\/woff2" crossorigin>/,
    );
  });

  test("with no title of its own is the site's name, and describes itself as the site does", () => {
    const { pages } = setup();
    pages.page([], { content: () => "" });
    assert.match(written(pages.finish())["en.html"], /<title>Studio<\/title>/);
  });

  test("names the others in each language, and where a search engine goes when nothing fits", () => {
    const { pages } = setup();
    pages.page([projects], { title: "Projects", content: () => "" });
    const html = written(pages.finish())["en/projects.html"];
    assert.match(html, /hreflang="de" href="https:\/\/example\.org\/de\/projekte"/);
    assert.match(html, /hreflang="x-default" href="https:\/\/example\.org\/en\/projects"/);
  });

  test("marks the language it is in, in the menu", () => {
    const { pages } = setup();
    pages.page([projects], { title: "Projects", content: () => "" });
    const html = written(pages.finish())["de/projekte.html"];
    assert.match(html, /<a href="\/en\/projects">en<\/a>/);
    assert.match(html, /<a href="\/de\/projekte" aria-current="true">de<\/a>/);
  });

  test("is a website for Open Graph, an entry of a folder too", () => {
    const { pages } = setup();
    pages.page([projects, nightLines], { title: "Night Lines", content: () => "" });
    pages.page([projects], { title: "Projects", content: () => "" });
    const files = written(pages.finish());
    assert.match(files["en/projects/night-lines.html"], /og:type" content="website"/);
    assert.match(files["en/projects.html"], /og:type" content="website"/);
  });

  test("is kept out of the indexes when it is the 404, and names no other language", () => {
    const { pages } = setup();
    pages.page(["404"], { title: "404", content: () => "" });
    pages.page([projects], { title: "Projects", content: () => "" });
    const files = written(pages.finish());
    assert.match(files["en/404.html"], /<meta name="robots" content="noindex">/);
    assert.doesNotMatch(files["en/404.html"], /hreflang/);
    assert.deepEqual(pages.accounts.indexedUrls, ["/en/projects", "/de/projekte"]);
  });

  test("carries the CSS and JavaScript of the bricks it used, told when it was written", () => {
    const { pages, asked } = setup();
    pages.page([projects], {
      title: "Projects",
      content: (_lang, uses) => {
        uses.add("gallery");
        return "<ul></ul>";
      },
    });
    const html = written(pages.finish())["en/projects.html"];
    assert.deepEqual([...asked[0]], ["frame", "gallery"]);
    assert.match(html, /<style>\nframe,gallery\n {2}<\/style>/);
  });

  test("has a Markdown copy beside it, announced in its head, when it has a text", () => {
    const { pages } = setup();
    pages.page([projects], {
      title: "Projects",
      content: () => "",
      markdown: (lang) => `# ${lang}`,
    });
    const files = written(pages.finish());
    assert.equal(files["en/projects.md"], "# en");
    assert.match(files["en/projects.html"], /type="text\/markdown" href="\/en\/projects\.md"/);
  });

  test("a description with a quote does not end its attribute", () => {
    const { pages } = setup();
    pages.page([projects], { title: "P", description: 'Say "hello".', content: () => "" });
    assert.match(written(pages.finish())["en/projects.html"], /content="Say &quot;hello&quot;\."/);
  });
});

describe("the nav", () => {
  test("marks the page of the section, in the language of the page", () => {
    const { pages } = setup();
    pages.nav([
      { title: { en: "Projects", de: "Projekte" }, segment: projects },
      { title: { en: "About", de: "Über uns" }, segment: { en: "about", de: "ueber-uns" } },
    ]);
    pages.page([projects], { title: "Projects", content: () => "" });
    pages.page([{ en: "about", de: "ueber-uns" }], { title: "About", content: () => "" });
    pages.page([projects, nightLines], {
      title: "Night Lines",
      section: projects,
      content: () => "",
    });
    const html = written(pages.finish())["de/projekte/nachtlinien.html"];
    assert.match(html, /<a href="\/de\/projekte" aria-current="page">Projekte<\/a>/);
    assert.match(html, /<a href="\/de\/ueber-uns">Über uns<\/a>/);
  });
});

describe("the nav as data, for a frame that writes its own", () => {
  const about = { en: "about", de: "ueber-uns" };
  const legal = { en: "legal", de: "impressum" };
  const PROJECTS = { title: { en: "Projects", de: "Projekte" }, segment: projects };
  const ABOUT = { title: { en: "About", de: "Über uns" }, segment: about };
  const LEGAL = { title: { en: "Legal", de: "Impressum" }, segment: legal };
  // A frame that puts the lists and the menus in, as the engine's does.
  const OWN = {
    frame: `<ul>
  {{> item page.navigation}}
</ul>
{{> menu page.navigationMenu}}
{{> menu page.footerMenu}}`,
    item: '<li><a href="{{url}}" aria-current="{{current}}">{{title}}</a></li>',
    menu: "<ol>\n  {{> item links}}\n</ol>",
  };
  const kept = { ...BRICKS };
  beforeEach(() => Object.assign(BRICKS, OWN));
  after(() => {
    for (const key of Object.keys(OWN)) delete BRICKS[key];
    Object.assign(BRICKS, kept);
  });

  // The pages written, the nav and the footer's links given, each page the
  // section of its own.
  function built(nav, footer) {
    const { pages } = setup();
    pages.nav(nav, footer);
    for (const segment of [projects, about, legal])
      pages.page([segment], { title: "T", section: segment, content: () => "" });
    return written(pages.finish());
  }

  test("the links, in the language of the page, the current one marked", () => {
    const html = built([PROJECTS, ABOUT], [LEGAL])["de/projekte.html"];
    assert.match(
      html,
      /<ul>\s+<li><a href="\/de\/projekte" aria-current="page">Projekte<\/a><\/li>\s+<li><a href="\/de\/ueber-uns">Über uns<\/a><\/li>\s+<\/ul>/,
    );
  });

  test("a title that holds < or & is text, in the head, the nav and the menus", () => {
    const salt = { title: "Salt & <pepper>", segment: projects };
    const shown = "Salt &amp; &lt;pepper>";
    const { pages } = setup();
    pages.nav([salt], [salt]);
    pages.page([projects], { title: salt.title, content: () => "" });
    const html = written(pages.finish())["en/projects.html"];
    assert.ok(html.includes(`<title>${shown} — Studio</title>`));
    assert.ok(html.includes(`<meta property="og:title" content="${shown}">`));
    assert.equal(html.split(`<a href="/en/projects">${shown}</a>`).length - 1, 3);
  });

  test("the footer's links are a list of their own", () => {
    assert.match(
      built([PROJECTS], [LEGAL])["en/projects.html"],
      /<\/ul>\s+<ol>\s+<li><a href="\/en\/projects"[^>]*>Projects<\/a><\/li>\s+<\/ol>\s+<ol>\s+<li><a href="\/en\/legal">Legal<\/a><\/li>\s+<\/ol>/,
    );
  });

  test("a footer's link is marked when its page is shown", () => {
    const html = built([PROJECTS], [LEGAL])["en/legal.html"];
    assert.match(html, /<a href="\/en\/legal" aria-current="page">Legal<\/a>/);
  });

  test("a menu with no links is not there at all", () => {
    const html = built([PROJECTS], [])["en/projects.html"];
    assert.equal((html.match(/<ol>/g) ?? []).length, 1);
  });

  test("{{page.nav}} stays the nav's links as HTML, which a theme's own frame goes on writing", () => {
    BRICKS.frame = FRAME;
    const html = built([PROJECTS], [LEGAL])["en/projects.html"];
    assert.match(
      html,
      /<nav>\s+<a href="\/en\/projects" aria-current="page">Projects<\/a>\s+<\/nav>/,
    );
    assert.doesNotMatch(html, /Legal/);
  });
});

describe("the links between pages", () => {
  test("a link to an address leads to that page in the language it is read in", () => {
    const { pages } = setup();
    pages.page([projects, nightLines], { title: "Night Lines", content: () => "" });
    assert.equal(
      pages.link('<a href="/projects/night-lines#top">', "de"),
      '<a href="/de/projekte/nachtlinien#top">',
    );
    assert.equal(
      pages.link("See https://example.org/projects/night-lines.md", "de"),
      "See https://example.org/de/projekte/nachtlinien.md",
    );
  });

  test("a link to what is no page stays as it is", () => {
    const { pages } = setup();
    assert.equal(pages.link('<a href="/medias/a.avif">', "de"), '<a href="/medias/a.avif">');
  });
});

describe("the root, and what is promised", () => {
  test("finish writes the root, which names each language, and promises every URL", () => {
    const { pages } = setup();
    pages.page([projects], { title: "Projects", content: () => "" });
    const files = written(pages.finish());
    assert.match(files["index.html"], /<a href="\/de" hreflang="de" lang="de">Deutsch<\/a>/);
    assert.deepEqual([...pages.accounts.emittedUrls].sort(), ["/", "/de/projekte", "/en/projects"]);
  });

  test("the registry tells the .htaccess every page, and which is kept out of the indexes", () => {
    const { pages } = setup();
    pages.page(["404"], { title: "404", content: () => "" });
    pages.page([projects], { title: "Projects", content: () => "" });
    assert.deepEqual(
      pages.registry.map(({ noindex }) => noindex),
      [true, false],
    );
  });
});

describe("a page it refuses", () => {
  test("written twice", () => {
    const { pages } = setup();
    pages.page([projects], { title: "P", content: () => "" });
    refuses(() => pages.page([projects], { title: "P", content: () => "" }));
  });

  test("with a content that is not a function of the language", () => {
    const { pages } = setup();
    // @ts-expect-error: what a site that forgot the arrow function writes
    refuses(() => pages.page([projects], { title: "P", content: "<p>x</p>" }));
  });

  test("with no content", () => {
    const { pages } = setup();
    // @ts-expect-error: no content at all
    refuses(() => pages.page([projects], { title: "P" }));
  });

  test("whose first segment is a language's code, which opens every URL", () => {
    const { pages } = setup();
    refuses(() => pages.page(["de"], { title: "P", content: () => "" }));
  });

  test("two pages that come to the same URL in a language", () => {
    const { pages } = setup();
    pages.page([{ en: "a", de: "same" }], { title: "A", content: () => "" });
    refuses(() => pages.page([{ en: "b", de: "same" }], { title: "B", content: () => "" }));
  });
});
