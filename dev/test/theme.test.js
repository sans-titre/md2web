import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, beforeEach, describe, mock, test } from "node:test";
import { inLanguage, useLanguages } from "../../engine/lib/i18n.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { loadTheme } from "../../engine/lib/theme.js";
import { refuses } from "./support.js";

// What a designer does and meets when the engine loads her theme/ (docs/
// designer-guide.md, docs/bricks.md): each test is one case of the guide, named
// in her words, and checked by what she sees, the HTML and the CSS the pages
// carry, and the refusal told with the file to fix. theme.js, bricks.js and
// theme-settings.js are tested through loadTheme.

// theme.js reads theme/ and writes public/fonts/ in the site's folder: one of
// its own, made again by each test (theme()).
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-theme-"));

useLanguages(["en", "de"]);
const inGerman = (build) => inLanguage("de", build);

// A brick a text names ({name} or "::: name"): a test marks it by giving its
// folder this brick.json, which theme() turns into what declares it there
// (docs/syntax.md, section 4): what it takes, for a fence,
// syntax({ images: "images" }); for a layout, "on": ["image"]; nothing for
// the base objects, image and video, found by their names.
const syntax = (fields = {}) => JSON.stringify({ __syntax: true, ...fields });
const SYNTAX = syntax();

// A theme of the tests' own: the least the engine asks for.
const BASE = {
  "theme.json": JSON.stringify({
    imageWidths: [800, 1600],
    frame: "skeleton",
    home: "landing",
  }),
  "bricks/landing/landing.html": "<p>{{text}}</p>",
  "fonts/text.woff2": "the bytes of a font",
  "bricks/skeleton/skeleton.html":
    '<!-- the page -->\n<p><span lang="en">Hello</span><span lang="de">Hallo</span></p>',
  "bricks/image/image.html": '<img src="{{image.src}}">',
  "share-card.svg": '<svg width="1200" height="630"></svg>',
  "favicon.svg": '<svg width="32" height="32"></svg>',
  "bricks/skeleton/skeleton.css": "/* the look */\nbody { font-family: url(/fonts/text.woff2); }",
};

// theme/ made again from BASE and what a test changes: a path given a
// string is written, one given null is left out. → the theme, loaded.
/** @param {Record<string, string | null>} [changes] */
function theme(changes = {}) {
  // A site of its own each time, so that no test reads what an earlier one wrote.
  const root = fs.mkdtempSync(path.join(work, "site-"));
  const dir = path.join(root, "theme");
  const files = { ...BASE, ...changes };
  for (const file of Object.keys(files)) {
    if (!files[file]?.includes("__syntax")) continue;
    const { __syntax, ...fields } = JSON.parse(files[file]);
    const base = ["image", "video"].includes(file.split("/")[1]);
    if (Object.keys(fields).length) files[file] = JSON.stringify(fields);
    else if (base) delete files[file];
    else files[file] = JSON.stringify({ on: ["image"] });
  }
  for (const [file, content] of Object.entries(files)) {
    if (content === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), content);
  }
  return loadTheme(sitePaths(root));
}

// The theme.json of the least a theme says, and what a test adds to it.
/** @param {Record<string, unknown>} [more] */
const themeJson = (more = {}) =>
  JSON.stringify({ frame: "skeleton", home: "landing", imageWidths: [800], ...more });

beforeEach(() => mock.method(console, "log", () => {}));
after(() => {
  mock.restoreAll();
  fs.rmSync(work, { recursive: true, force: true });
});

// A theme of CSS alone: no theme.json, no bricks/, the engine's bricks and
// what content/ holds (the blank and minimal examples are such sites).
const CSS_ONLY = {
  "theme.json": null,
  "bricks/landing/landing.html": null,
  "bricks/skeleton/skeleton.html": null,
  "bricks/skeleton/skeleton.css": null,
  "bricks/image/image.html": null,
  "style.css":
    "body { font-family: url(/fonts/text.woff2); }\n.right { float: right; }\n.hours { }",
};
// What a test adds to content/, from the theme's folder.
const page = (title, text = "Words.") => `---\ntitle: ${title}\n---\n\n${text}\n`;
const CONTENT = {
  "../content/home.md": page("Home"),
  "../content/site.md": "---\ntitle: A site\n---\n",
  "../content/about.md": page("About"),
  "../content/gallery.md": "---\ntitle: Gallery\n---\n",
  "../content/gallery/first.md": page("First"),
  "../content/contact.md": page("Contact"),
  "../content/_soon.md": page("Soon"),
  "../content/_notes/one.md": page("One"),
};

describe("a theme of CSS alone, with no theme.json and no bricks/", () => {
  test("is a theme: the frame, the pages, the list and the 404 are the engine's", () => {
    const { settings } = theme({ ...CSS_ONLY, ...CONTENT });

    assert.equal(settings.frame, "frame");
    assert.equal(settings.home, "page");
    assert.equal(settings.notFound, "not-found");
    assert.deepEqual(settings.imageWidths, [800, 1600]);
    assert.deepEqual(settings.words, {});
  });

  test("every file of content/ is a page and every folder a list, by the order of their names; the home's text, site.md, a folder's own page and the drafts are none", () => {
    const { pages } = theme({ ...CSS_ONLY, ...CONTENT }).settings;

    assert.deepEqual(pages, {
      "about.md": { brick: "page" },
      "contact.md": { brick: "page" },
      gallery: { list: "list", entry: "page", order: "title" },
    });
    assert.deepEqual(Object.keys(pages), ["about.md", "contact.md", "gallery"]);
  });

  test("on a French site the home's text is accueil.md, and is no page either", () => {
    useLanguages(["fr"]);
    try {
      const files = {
        ...CONTENT,
        "../content/home.md": null,
        "../content/accueil.md": page("Accueil"),
      };

      const { pages } = theme({ ...CSS_ONLY, ...files }).settings;

      assert.deepEqual(Object.keys(pages), ["about.md", "contact.md", "gallery"]);
    } finally {
      useLanguages(["en", "de"]);
    }
  });

  test("a theme.json, once there, says everything: the pages are the ones it names, not the files of content/", () => {
    const json = {
      frame: "frame",
      home: "page",
      imageWidths: [400],
      pages: { "about.md": "page" },
    };

    const { settings } = theme({ ...CSS_ONLY, ...CONTENT, "theme.json": JSON.stringify(json) });

    assert.deepEqual(settings.pages, { "about.md": { brick: "page" } });
    assert.deepEqual(settings.imageWidths, [400]);
  });

  test("the words a client may write are the classes its CSS names: style.css, what it imports and every brick's CSS, and never the classes the engine writes", () => {
    const { words } = theme({
      ...CSS_ONLY,
      "style.css": '@import "more.css";\n.right { }\n.site-name, .entries, .page-about { }',
      "more.css": ".hours { }",
      "bricks/note/note.html": "<p>{{text}}</p>",
      "bricks/note/note.css": ".framed { }",
    });

    assert.deepEqual(words, ["framed", "hours", "right"]);
  });

  test("its images ask for the column the CSS names, the whole width when it names none", () => {
    const named = theme({ ...CSS_ONLY, "style.css": ":root { --width-text: 40rem; }" });
    const none = theme(CSS_ONLY);

    assert.equal(named.fit, "(min-width: 40rem) 40rem, 100vw");
    assert.equal(none.fit, "100vw");
  });
});

describe("theme.json: where the bricks go", () => {
  const PAGE_BRICKS = {
    "bricks/landing/landing.html": "<p>{{text}}</p>",
    "bricks/project/project.html": "<p>{{text}}</p>",
    "bricks/gallery/gallery.html": "<ul>{{entries}}</ul>",
    "bricks/gallery/thumbnail.html": "<li></li>",
    "bricks/404/404.html": "<p>No</p>",
  };
  // theme.json with pages, and the bricks they name.
  /** @param {Record<string, unknown>} pages @param {Record<string, unknown>} [more] */
  const withPages = (pages, more = {}) => ({
    ...PAGE_BRICKS,
    "theme.json": themeJson({ pages, ...more }),
  });

  test("the least it says: the frame, the home and the widths; no page, no 404, no word", () => {
    assert.deepEqual(theme().settings, {
      imageWidths: [800, 1600],
      frame: "skeleton",
      home: "landing",
      pages: {},
      notFound: undefined,
      words: {},
    });
  });

  test("a file is one page, a folder a list and its entries, in the order it says, and the 404 has its brick", () => {
    const pages = {
      "about.md": "landing",
      projects: { list: "gallery", entry: "project", order: "oldest" },
    };

    const { settings } = theme(withPages(pages, { notFound: "404" }));

    assert.deepEqual(settings.pages, {
      "about.md": { brick: "landing" },
      projects: { list: "gallery", entry: "project", order: "oldest" },
    });
    assert.equal(settings.notFound, "404");
  });
});

// What a designer writes wrong in theme.json, each told with the file.
describe("theme.json: what the build refuses", () => {
  const PAGE_BRICKS = {
    "bricks/gallery/gallery.html": "<ul>{{entries}}</ul>",
    "bricks/project/project.html": "<p>{{text}}</p>",
  };
  /** @param {Record<string, unknown>} pages */
  const withPages = (pages) => ({ ...PAGE_BRICKS, "theme.json": themeJson({ pages }) });
  const FOLDER = { list: "gallery", entry: "project" };

  test("a theme.json that is not JSON is told with its file", () => {
    refuses(() => theme({ "theme.json": "{ frame: 'skeleton' }" }), {
      message: /^Invalid JSON in .*theme\.json: /,
    });
  });

  test("a font listed in theme.json is refused: a font is said by its @font-face", () => {
    refuses(() => theme({ "theme.json": themeJson({ fonts: [] }) }), {
      message: /^theme\/theme\.json: unknown "fonts" .*a font is said by its @font-face in the CSS/,
    });
  });

  test("no frame, or no home, is refused, saying what each is", () => {
    refuses(
      () => theme({ "theme.json": JSON.stringify({ home: "landing", imageWidths: [800] }) }),
      {
        message: /^theme\/theme\.json: "frame" is the name of the brick every page is made of/,
      },
    );
    refuses(
      () => theme({ "theme.json": JSON.stringify({ frame: "skeleton", imageWidths: [800] }) }),
      { message: /^theme\/theme\.json: "home" is the name of the brick the home page is made of/ },
    );
  });

  test("a brick that a page names and the theme does not have is refused, with its name", () => {
    refuses(() => theme(withPages({ "about.md": "missing" })), {
      message: /^theme\/theme\.json: missing is named, but there is no missing\.html/,
    });
  });

  test("the home is said in home alone: neither among the pages nor as the name of a folder", () => {
    refuses(() => theme(withPages({ "home.md": "landing" })), {
      message:
        /^theme\/theme\.json: "pages": "home\.md" is the home's text, whose brick is said in "home"/,
    });
    refuses(() => theme(withPages({ home: FOLDER })), {
      message: /the folder "home" would have content\/home\.md as its page/,
    });
  });

  test("a page written the wrong way is refused, saying how a file and a folder are written", () => {
    const refused = (pages, message) => refuses(() => theme(withPages(pages)), { message });

    refused(
      { "about.txt": "landing" },
      /^theme\/theme\.json: "pages": "about\.txt" is a file of content\/ \(about\.md\) or a folder/,
    );
    refused(
      { "about.md": FOLDER },
      /^theme\/theme\.json: "pages": "about\.md" is made of one brick/,
    );
    refused(
      { projects: "gallery" },
      /^theme\/theme\.json: "pages": "projects" is a folder, made of \{ "list"/,
    );
    refused(
      { "projects.md": "landing", projects: FOLDER },
      /^theme\/theme\.json: "pages": "projects\.md" is the page of the folder projects/,
    );
  });

  test("an order the engine does not know is refused, with the orders there are", () => {
    refuses(() => theme(withPages({ projects: { ...FOLDER, order: "random" } })), {
      message: /^theme\/theme\.json: "pages": "projects": "order" is "newest", "oldest", "title"/,
    });
  });

  test('a "nav" in theme.json is refused: the nav is the client\'s, in content/site.md', () => {
    refuses(() => theme(withPages({ "about.md": { brick: "landing", nav: false } })), {
      message:
        /^theme\/theme\.json: "pages": "about\.md": "nav" is not the theme's: .*content\/site\.md/,
    });
  });
});

describe("the bricks a page is made of", () => {
  test("a brick written for every language is read in the language of the page, its comments gone", () => {
    const html = inGerman(() => theme().brick("skeleton"));

    assert.equal(html, "<p>Hallo</p>\n");
  });

  test("a piece is found by its file's name, whatever folder it sits in", () => {
    const loaded = theme({
      "bricks/gallery/gallery.html": "<ul>\n  {{> thumbnail entries}}\n</ul>",
      "bricks/shared/thumbnail.html": "<li>{{title}}</li>",
    });

    const html = inGerman(() =>
      loaded.render("gallery", { entries: [{ title: "A" }, { title: "B" }] }),
    );

    assert.equal(html, "<ul>\n  <li>A</li>\n  <li>B</li>\n</ul>\n");
  });

  test('a piece is written in place with its parameters: {{> caption text="Zurich"}}', () => {
    const { imageLayouts } = theme({
      "bricks/wide/wide.html": '<figure>{{> caption text="Zurich"}}</figure>',
      "bricks/wide/brick.json": SYNTAX,
      "bricks/caption/caption.html": "<figcaption>{{text}}</figcaption>",
    });

    assert.equal(imageLayouts.wide.template, "<figure><figcaption>Zurich</figcaption></figure>");
  });

  test("a {{key}} with no value is told with the file that holds it, the brick's or its piece's, and the values there are", () => {
    const loaded = theme({
      "bricks/list/list.html": "<h1>{{client}}</h1>",
      "bricks/shelf/shelf.html": "<ul>\n  {{> item entries}}\n</ul>",
      "bricks/item/item.html": "<li>{{title}}</li>",
    });

    refuses(() => inGerman(() => loaded.render("list", { title: "A", year: 2026 })), {
      message:
        /^theme\/bricks\/list\/list\.html: \{\{client\}\} has no value; the values here are title, year\./,
    });
    refuses(() => inGerman(() => loaded.render("shelf", { entries: [{}] })), {
      message: /^theme\/bricks\/item\/item\.html: \{\{title\}\} has no value/,
    });
  });

  test("a piece called the wrong way is refused, naming the file: not there, a parameter it has no place for, calling another, a name held twice", () => {
    const wide = { "bricks/wide/wide.html": "{{> caption}}", "bricks/wide/brick.json": SYNTAX };
    const caption = { "bricks/caption/caption.html": "<figcaption>{{text}}</figcaption>" };

    refuses(() => theme(wide), {
      message:
        /^theme\/bricks\/wide\/wide\.html: \{\{> caption\}\}, but theme\/bricks\/ has no caption\.html/,
    });
    refuses(
      () => theme({ ...wide, ...caption, "bricks/wide/wide.html": '{{> caption title="Zurich"}}' }),
      {
        message: /^theme\/bricks\/wide\/wide\.html: .*, but caption\.html has no \{\{title\}\}/,
      },
    );
    refuses(
      () =>
        theme({
          ...wide,
          "bricks/wide/wide.html": "{{> first}}",
          "bricks/first/first.html": "{{> second}}",
          "bricks/second/second.html": "x",
        }),
      {
        message:
          /^theme\/bricks\/first\/first\.html: a piece written in place does not call another/,
      },
    );
    refuses(() => theme({ ...wide, ...caption, "bricks/gallery/caption.html": "y" }), {
      message:
        /^theme\/bricks\/gallery\/caption\.html: caption is also theme\/bricks\/caption\/caption\.html, a piece has one place/,
    });
  });
});

describe("what a brick takes: its brick.json", () => {
  const FIELDS = {
    "bricks/project/project.html": "<h1>{{title}}</h1>{{text}}",
    "bricks/project/brick.json": JSON.stringify({ title: "text", year: "date", text: "markdown" }),
    "bricks/landing/landing.html": "{{text}}",
  };

  test("a brick takes the fields its brick.json declares, each with its type, and nothing without one", () => {
    const loaded = theme(FIELDS);

    assert.deepEqual(loaded.fields("project"), {
      fields: { title: "text", year: "date", text: "markdown" },
      label: "theme/bricks/project/brick.json",
    });
    assert.deepEqual(loaded.fields("landing").fields, {});
  });

  test("a field of a type the engine does not know, or a text that is not the markdown under the header, is refused, naming the brick.json", () => {
    const refused = (fields, message) =>
      refuses(() => theme({ "bricks/project/brick.json": JSON.stringify(fields) }), { message });

    refused(
      { title: "text", year: "number" },
      /^theme\/bricks\/project\/brick\.json: "year" has no type/,
    );
    refused(
      { title: "text", body: "markdown" },
      /^theme\/bricks\/project\/brick\.json: "text" is the text under the header, and only it is "markdown"/,
    );
  });

  test("a page made of something that is no page's brick, a piece or the brick a text names, is refused, naming its file", () => {
    const made = { ...FIELDS, "bricks/project/credit.html": "<p></p>" };
    const only = (brick) => ({
      ...made,
      "theme.json": themeJson({ pages: { "about.md": brick } }),
    });

    refuses(() => theme(only("credit")), {
      message: /^theme\/bricks\/project\/credit\.html: a piece of project, it takes no fields/,
    });
    refuses(() => theme(only("image")), {
      message: /^theme\/bricks\/image\/: a brick a text names, not a page's/,
    });
  });
});

describe("links between pages: entries, inverse, folder", () => {
  const PAGE_BRICKS = {
    "bricks/gallery/gallery.html": "<ul>{{entries}}</ul>",
    "bricks/gallery/thumbnail.html": "<li></li>",
    "bricks/project/project.html": "<p></p>",
    "bricks/team/team.html": "<ul></ul>",
    "bricks/person/person.html": "<p></p>",
  };
  // Two folders whose entries are linked: a project picks its people, a
  // person is handed the projects that picked them.
  const PAGES = {
    "about.md": "landing",
    projects: { list: "gallery", entry: "project" },
    people: { list: "team", entry: "person" },
  };
  // fields: brick → what its brick.json adds to its title.
  /** @param {Record<string, Record<string, string>>} fields */
  const linked = (fields) => ({
    ...PAGE_BRICKS,
    "theme.json": themeJson({ pages: PAGES }),
    ...Object.fromEntries(
      Object.entries(fields).map(([brick, own]) => [
        `bricks/${brick}/brick.json`,
        JSON.stringify({ title: "text", ...own }),
      ]),
    ),
  });
  const PICKS = { project: { people: "entries" } };

  test("a project names its people and a person is handed the projects that named them", () => {
    const loaded = theme(linked({ ...PICKS, person: { projects: "inverse" } }));

    assert.equal(loaded.fields("project").fields.people, "entries");
    assert.equal(loaded.fields("person").fields.projects, "inverse");
  });

  test("a page, the page of another folder included, may list every entry of a folder", () => {
    const loaded = theme(linked({ landing: { projects: "folder" }, team: { projects: "folder" } }));

    assert.equal(loaded.fields("landing").fields.projects, "folder");
    assert.equal(loaded.fields("team").fields.projects, "folder");
  });

  test("a link to a folder that theme.json does not have is refused, naming the brick.json", () => {
    refuses(() => theme(linked({ project: { clients: "entries" } })), {
      message:
        /^theme\/bricks\/project\/brick\.json: "clients" is entries, and theme\/theme\.json has no folder clients/,
    });
  });

  test("inverse is an entry's alone, and only where the folder's entries pick this one's", () => {
    refuses(() => theme(linked({ ...PICKS, landing: { projects: "inverse" } })), {
      message:
        /^theme\/bricks\/landing\/brick\.json: "projects" is inverse, which only an entry of a folder takes/,
    });
    refuses(() => theme(linked({ person: { projects: "inverse" } })), {
      message: /^theme\/bricks\/person\/brick\.json: .*"people": "entries" in their brick\.json/,
    });
  });

  test("the page of a folder takes no entries, and no folder of its own: it lists its entries already", () => {
    refuses(() => theme(linked({ gallery: { people: "entries" } })), {
      message:
        /^theme\/bricks\/gallery\/brick\.json: "people" is entries, which the page of a folder does not take/,
    });
    refuses(() => theme(linked({ team: { people: "folder" } })), {
      message: /^theme\/bricks\/team\/brick\.json: .*on the page of that folder itself/,
    });
  });
});

describe("the theme's words", () => {
  const PROJECTS = { en: "Projects", de: "Projekte" };
  // theme.json with words, and a brick that writes some, the home's.
  /** @param {unknown} words @param {string} [html] */
  const withWords = (words, html = "<h2>{{words.projects}}</h2>") => ({
    "theme.json": themeJson({ words }),
    "bricks/landing/landing.html": html,
  });

  test("a brick writes a word in the language of the page, a page's brick or one a text names", () => {
    const loaded = theme({
      ...withWords({ projects: PROJECTS }),
      "bricks/image/image.html": '<img src="{{image.src}}" alt="{{words.projects}}">',
    });

    assert.equal(
      inGerman(() => loaded.brick("landing")),
      "<h2>Projekte</h2>\n",
    );
    assert.equal(
      inGerman(() => loaded.brick("image")),
      '<img src="{{image.src}}" alt="Projekte">',
    );
  });

  test("a word the client replaces in content/site.md takes the theme's place", () => {
    const loaded = theme(withWords({ projects: PROJECTS }));

    loaded.useWords({ projects: { en: "Our work", de: "Unsere Arbeit" } });

    assert.equal(
      inGerman(() => loaded.brick("landing")),
      "<h2>Unsere Arbeit</h2>\n",
    );
  });

  test("a word the client writes is text: its < and & are shown, never read as HTML", () => {
    const loaded = theme(withWords({ projects: PROJECTS }));

    loaded.useWords({ projects: { en: "Work", de: "Arbeit & <mehr> {{title}}" } });

    assert.equal(
      inGerman(() => loaded.brick("landing")),
      "<h2>Arbeit &amp; &lt;mehr> &#123;&#123;title}}</h2>\n",
    );
  });

  test("a word the theme does not have is refused, naming the file of the brick or of the piece that writes it", () => {
    refuses(() => theme(withWords({ projects: PROJECTS }, "<p>{{words.people}}</p>")), {
      message:
        /^theme\/bricks\/landing\/landing\.html: \{\{words\.people\}\} is no word of the theme; .*has: projects$/,
    });
    refuses(
      () =>
        theme({
          ...withWords({ projects: PROJECTS }, "<ul>{{> card entries}}</ul>"),
          "bricks/card/card.html": "<li>{{words.people}}</li>",
        }),
      { message: /^theme\/bricks\/card\/card\.html: \{\{words\.people\}\} is no word/ },
    );
  });

  test("a brick no page uses may keep a word the theme no longer has: its folder is kept for later", () => {
    const loaded = theme({
      ...withWords({ projects: PROJECTS }),
      "bricks/person/person.html": "<h2>{{words.people}}</h2>",
    });

    assert.equal(
      inGerman(() => loaded.brick("landing")),
      "<h2>Projekte</h2>\n",
    );
  });

  test("a word missing in a language of the site is refused", () => {
    refuses(() => theme(withWords({ projects: { en: "Projects" } }, "<p></p>")), {
      message: /^theme\/theme\.json: "words": "projects" has no text in "de"/,
    });
  });

  test("a word named wrongly is refused: with an underscore, as one of the site's own (the footer), or the words given as a list", () => {
    const refused = (words, message) =>
      refuses(() => theme(withWords(words, "<p></p>")), { message });

    refused(
      { back_home: PROJECTS },
      /^theme\/theme\.json: "words": "back_home" is not a name a header line can give/,
    );
    refused({ footer: PROJECTS }, /^theme\/theme\.json: "words": "footer" is a word of the site/);
    refused(
      ["projects"],
      /^theme\/theme\.json: "words" names each word with its text in each language/,
    );
  });
});

describe("the bricks a text names: layouts, fences, modifiers", () => {
  test("image.html lays out an image alone on its line, its comments gone", () => {
    const { imageLayouts } = theme({
      "bricks/image/image.html": '<!-- the image -->\n<img src="{{image.src}}">',
    });

    assert.equal(imageLayouts.image.template, '<img src="{{image.src}}">');
    assert.equal(imageLayouts.image.kind, "layout");
  });

  test("video.html may use the address and the player of the video", () => {
    const { imageLayouts } = theme({
      "bricks/video/video.html":
        '<a href="{{video.href}}" data-embed="{{video.embed}}"><img src="{{image.src}}"></a>',
      "bricks/video/brick.json": SYNTAX,
    });

    assert.match(imageLayouts.video.template, /\{\{video\.embed\}\}/);
  });

  test("a brick that takes images, lines or pairs is a fence, its piece put in once per item, and lines and pairs may take the year too", () => {
    const loaded = theme({
      "bricks/strip/strip.html": "<div>\n  {{> strip-item images}}\n</div>",
      "bricks/strip/strip-item.html": "<i>{{image.src}}</i>",
      "bricks/strip/brick.json": syntax({ images: "images" }),
      "bricks/contact/contact.html": "<address>\n  {{> contact-line lines}}\n</address>\n{{year}}",
      "bricks/contact/contact-line.html": "{{text}}<br>",
      "bricks/contact/brick.json": syntax({ lines: "lines", year: "date" }),
      "bricks/facts/facts.html": "<dl>\n  {{> fact pairs}}\n</dl>\n{{year}}",
      "bricks/facts/fact.html": "<dt>{{label}}</dt><dd>{{value}}</dd>",
      "bricks/facts/brick.json": syntax({ pairs: "pairs", year: "date" }),
    });

    const { strip, contact, facts } = loaded.imageLayouts;

    assert.deepEqual(strip, {
      kind: "group",
      template: "<div>\n  {{> strip-item images}}\n</div>",
      videos: false,
    });
    assert.equal(contact.kind, "block");
    assert.equal(facts.kind, "pairs");
  });

  test("a layout that uses a {{value}} the engine does not fill in is refused, with the values there are", () => {
    refuses(
      () =>
        theme({
          "bricks/wide/wide.html": '<img src="{{source}}">',
          "bricks/wide/brick.json": SYNTAX,
        }),
      {
        message:
          /^theme\/bricks\/wide\/wide\.html: \{\{source\}\} is not a value the engine fills in \(image\.src/,
      },
    );
  });

  test("a group whose piece names a video takes one: a section on it, its values checked", () => {
    const reel = {
      "bricks/reel/reel.html": "<div>\n  {{> reel-item images}}\n</div>",
      "bricks/reel/brick.json": syntax({ images: "images" }),
    };
    const { imageLayouts } = theme({
      ...reel,
      "bricks/reel/reel-item.html":
        '{{#video}}<a href="{{video.href}}">{{/video}}<img src="{{image.src}}">{{#video}}</a>{{/video}}',
    });
    assert.equal(imageLayouts.reel.videos, true);
    refuses(() => theme({ ...reel, "bricks/reel/reel-item.html": "{{#film}}x{{/film}}" }), {
      message: /^theme\/bricks\/reel\/reel-item\.html: \{\{film\}\} is not a value/,
    });
  });

  test("a section left open is refused when the theme is loaded, naming its file and tag", () => {
    refuses(() => theme({ "bricks/landing/landing.html": "{{#text}}<p>{{text}}</p>" }), {
      message: /^theme\/bricks\/landing\/landing\.html: the section \{\{#text\}\} is not closed/,
    });
  });

  test("an image folder with no image.html is refused: it replaces the engine's, which an image needs", () => {
    refuses(() => theme({ "bricks/image/image.html": null, "bricks/image/brick.json": "{}" }), {
      message: /^theme\/bricks\/image\/: its image\.html is missing/,
    });
  });

  test("a fence that does not follow the recipe is refused: it never puts its images in, it puts in a piece that is not there, it takes two lists", () => {
    const strip = { "bricks/strip/brick.json": syntax({ images: "images" }) };

    refuses(() => theme({ ...strip, "bricks/strip/strip.html": "<div></div>" }), {
      message: /^theme\/bricks\/strip\/strip\.html: takes images .*and never puts them in/,
    });
    refuses(() => theme({ ...strip, "bricks/strip/strip.html": "{{> strip-item images}}" }), {
      message:
        /^theme\/bricks\/strip\/strip\.html: .*, but theme\/bricks\/ has no strip-item\.html/,
    });
    refuses(
      () =>
        theme({
          "bricks/mixed/mixed.html": "{{> a lines}}{{> b pairs}}",
          "bricks/mixed/brick.json": syntax({ lines: "lines", pairs: "pairs" }),
        }),
      { message: /^theme\/bricks\/mixed\/brick\.json: a brick a text names holds one list/ },
    );
  });

  test("a fence that takes a computed value is refused: only a page's brick takes one", () => {
    refuses(
      () =>
        theme({
          "bricks/contact/contact.html": "{{> contact-line lines}}",
          "bricks/contact/contact-line.html": "{{text}}",
          "bricks/contact/brick.json": syntax({ lines: "lines", age: "computed" }),
        }),
      { message: /^theme\/bricks\/contact\/brick\.json: "age": a block takes lines and year/ },
    );
  });
});

describe("modifiers", () => {
  const MODIFIED = {
    "bricks/image/image.html": '<img class="{{class}}" style="{{style}}" src="{{image.src}}">',
  };

  test("a folder whose brick.json says where it applies is a modifier, and its CSS goes to the pages that use it alone", () => {
    const loaded = theme({
      ...MODIFIED,
      "bricks/invert/brick.json": JSON.stringify({ on: ["image"] }),
      "bricks/invert/invert.css": ".invert img { filter: invert(1); }",
      "bricks/ratio/brick.json": JSON.stringify({ on: ["image"], value: "ratio" }),
    });

    assert.deepEqual(loaded.modifiers, {
      invert: { on: ["image"], layout: false },
      ratio: { on: ["image"], value: "ratio", layout: false },
    });
    assert.match(loaded.assets(["skeleton", "invert"]).styles, /\.invert img/);
    assert.doesNotMatch(loaded.assets(["skeleton"]).styles, /\.invert img/);
  });

  test("a modifier with its HTML is a layout, which takes the place of an image's", () => {
    const loaded = theme({
      ...MODIFIED,
      "bricks/wide/wide.html": '<img class="wide {{class}}" style="{{style}}" src="{{image.src}}">',
      "bricks/wide/brick.json": JSON.stringify({ on: ["image"] }),
    });

    assert.equal(loaded.modifiers.wide.layout, true);
    assert.equal(loaded.imageLayouts.wide.kind, "layout");
  });

  test("a modifier may apply to a fence", () => {
    const loaded = theme({
      "bricks/strip/strip.html": '<div class="{{class}}">\n  {{> strip-item images}}\n</div>',
      "bricks/strip/strip-item.html": "<i>{{image.src}}</i>",
      "bricks/strip/brick.json": syntax({ images: "images" }),
      "bricks/invert/brick.json": JSON.stringify({ on: ["strip"] }),
    });

    assert.deepEqual(loaded.modifiers.invert.on, ["strip"]);
  });

  test("a modifier's brick.json that does not say where it applies, names a shape of value the engine lacks, or holds more, is refused", () => {
    const refused = (declaration, message) =>
      refuses(() => theme({ "bricks/invert/brick.json": JSON.stringify(declaration) }), {
        message,
      });

    refused(
      { on: [] },
      /^theme\/bricks\/invert\/brick\.json: "on" lists what the modifier applies to/,
    );
    refused(
      { on: ["image"], value: "pixels" },
      /^theme\/bricks\/invert\/brick\.json: "value" is "ratio" or "percent"/,
    );
    refused(
      { on: ["image"], title: "text" },
      /^theme\/bricks\/invert\/brick\.json: a modifier holds "on" and maybe "value"/,
    );
  });

  test("a modifier of an object no text names is refused, with the objects there are", () => {
    refuses(() => theme({ "bricks/invert/brick.json": JSON.stringify({ on: ["landing"] }) }), {
      message:
        /^theme\/bricks\/invert\/brick\.json: "on" names landing, which a text does not name \(.*image/,
    });
  });

  test("a modifier on an object whose HTML puts no {{class}} in, or no {{style}} for a value, is refused", () => {
    refuses(() => theme({ "bricks/invert/brick.json": JSON.stringify({ on: ["image"] }) }), {
      message:
        /^theme\/bricks\/image\/image\.html: invert applies to it \(theme\/bricks\/invert\/brick\.json\), and it puts no \{\{class\}\} in/,
    });
    refuses(
      () =>
        theme({
          "bricks/image/image.html": '<img class="{{class}}" src="{{image.src}}">',
          "bricks/ratio/brick.json": JSON.stringify({ on: ["image"], value: "ratio" }),
        }),
      {
        message:
          /^theme\/bricks\/image\/image\.html: ratio applies to it .*puts no \{\{style\}\} in/,
      },
    );
  });

  test("two modifiers of one object that take the same shape of value are refused: {4:5} could not tell them apart", () => {
    refuses(
      () =>
        theme({
          ...MODIFIED,
          "bricks/ratio/brick.json": JSON.stringify({ on: ["image"], value: "ratio" }),
          "bricks/crop/brick.json": JSON.stringify({ on: ["image"], value: "ratio" }),
        }),
      {
        message:
          /^theme\/bricks\/ratio\/brick\.json: crop and ratio both take a ratio on image, which \{4:5\} could not tell apart/,
      },
    );
  });

  test("a layout that takes a value is refused: it takes the place of an image's, with none", () => {
    refuses(
      () =>
        theme({
          "bricks/wide/wide.html": '<img src="{{image.src}}">',
          "bricks/wide/brick.json": JSON.stringify({ on: ["image"], value: "ratio" }),
        }),
      { message: /^theme\/bricks\/wide\/brick\.json: wide\.html takes the place of an image's/ },
    );
  });
});

describe("the engine's bricks", () => {
  const own = () => theme({ ...CSS_ONLY, ...CONTENT });
  const fit = "(min-width: 40rem) 40rem, 100vw";
  const image = {
    src: "/a.avif",
    srcset: "/a.avif 16w",
    width: 16,
    height: 8,
    alt: "",
    loading: "lazy",
    priority: "auto",
    auto: "auto, ",
    fit,
  };

  // What the engine hands the frame: the links as menus, a list of one
  // { links } or of none (docs/bricks.md).
  const link = (url, title, current = /** @type {string | null} */ (null)) => ({
    url,
    title,
    current,
  });
  const frame = (links, footer = [], languages = /** @type {object[]} */ ([])) =>
    inGerman(() =>
      own().render("frame", {
        site: { title: "A site", footer: "A site © 2026" },
        page: {
          navigationMenu: links.length ? [{ links }] : [],
          footerMenu: footer.length ? [{ links: footer }] : [],
          languagesMenu: languages.length ? [{ links: languages }] : [],
          content: "<article></article>",
        },
      }),
    );

  test("the frame writes the site's name, the nav as a list with the page shown marked, the page and the footer with its links", () => {
    const html = frame(
      [link("/about", "About", "page"), link("/contact", "Contact")],
      [link("/legal", "Legal notice")],
    );

    assert.equal(
      html,
      `<header>
  <a class="site-name" href="/">A site</a>
  <nav>
    <ul>
      <li><a href="/about" aria-current="page">About</a></li>
      <li><a href="/contact">Contact</a></li>
    </ul>
  </nav>
</header>
<main>
  <article></article>
</main>
<footer>
  <p>A site © 2026</p>
  <ul>
    <li><a href="/legal">Legal notice</a></li>
  </ul>
</footer>
`,
    );
  });

  test("the frame of a site with no link has no nav and no list in its footer", () => {
    const html = frame([]);

    assert.doesNotMatch(html, /<nav>/);
    assert.doesNotMatch(html, /<footer>[\s\S]*<ul>/);
  });

  test("the frame of a site in several languages leads to the page in each, the one being read marked", () => {
    const html = frame(
      [],
      [],
      [
        { code: "en", name: "English", href: "/en/about", current: null },
        { code: "de", name: "Deutsch", href: "/de/ueber-uns", current: "true" },
      ],
    );

    assert.match(
      html,
      /<footer>\n {2}<p>.*<\/p>\n {2}<ul class="languages">\n {4}<li><a href="\/en\/about" hreflang="en" lang="en">English<\/a><\/li>\n {4}<li><a href="\/de\/ueber-uns" hreflang="de" lang="de" aria-current="true">Deutsch<\/a><\/li>\n {2}<\/ul>\n<\/footer>/,
    );
  });

  test("the page is an article: its title in an h1, then its text", () => {
    const html = inGerman(() => own().render("page", { title: "About", text: "<p>Us.</p>" }));

    assert.equal(html, "<article>\n  <h1>About</h1>\n  <p>Us.</p>\n</article>\n");
    assert.deepEqual(own().fields("page").fields, { title: "text", text: "markdown" });
  });

  test("the list of a folder is its title, its own text if it has one, then its entries, each a link, a picture only where there is one", () => {
    const entries = [
      { url: "/gallery/a", title: "A", thumbnails: [{ image }] },
      { url: "/gallery/b", title: "B", thumbnails: [] },
    ];

    const html = inGerman(() => own().render("list", { title: "Gallery", text: "", entries }));
    const withText = inGerman(() =>
      own().render("list", { title: "Gallery", text: "<p>Words.</p>", entries: [] }),
    );

    assert.equal(
      html,
      `<article>
  <h1>Gallery</h1>
  <ul class="entries">
    <li>
      <a href="/gallery/a">
        <img
          src="/a.avif"
          srcset="/a.avif 16w"
          sizes="auto, (min-width: 40rem) 40rem, 100vw"
          width="16"
          height="8"
          loading="lazy"
          fetchpriority="auto"
          decoding="async"
          alt="">
        <span>A</span>
      </a>
    </li>
    <li>
      <a href="/gallery/b">
        <span>B</span>
      </a>
    </li>
  </ul>
</article>
`,
    );
    assert.match(withText, /<h1>Gallery<\/h1>\n {2}<p>Words\.<\/p>\n {2}<ul class="entries">/);
  });

  test("an image alone on its line is a figure with the client's words as its classes and its caption, its sizes the column at most", () => {
    const html = inGerman(() =>
      own().render("image", { image, class: "right", style: null, caption: "A bench" }),
    );

    assert.equal(
      html,
      `<figure class="right">
  <img
    src="/a.avif"
    srcset="/a.avif 16w"
    sizes="auto, (min-width: 40rem) 40rem, 100vw"
    width="16"
    height="8"
    loading="lazy"
    fetchpriority="auto"
    decoding="async"
    alt="">
  <figcaption>A bench</figcaption>
</figure>`,
    );
  });

  test("a figure with no word and no caption has no class and no figcaption, and a picture that loads at once leaves the browser no `auto` to measure", () => {
    const eager = { ...image, loading: "eager", priority: "high", auto: "" };

    const html = inGerman(() =>
      own().render("image", { image: eager, class: "", style: null, caption: null }),
    );

    assert.match(html, /^<figure>\n/);
    assert.doesNotMatch(html, /figcaption/);
    assert.match(html, /sizes="\(min-width: 40rem\) 40rem, 100vw"/);
  });

  // The 404 of a CSS-only theme, for a page in `lang` on a site whose
  // languages are `languages`.
  /** @param {string[]} languages @param {string} lang */
  function notFound(languages, lang) {
    useLanguages(languages);
    try {
      return inLanguage(lang, () => theme(CSS_ONLY).brick("not-found"));
    } finally {
      useLanguages(["en", "de"]);
    }
  }

  test("the 404 says its words in the site's first language, on the page of every language", () => {
    const html = notFound(["fr", "de"], "de");

    assert.match(
      html,
      /<p>Cette page n'existe pas\.<\/p>\n {2}<p><a href="\/">Retour à l'accueil<\/a><\/p>/,
    );
  });

  test("the 404 says its words in English when the engine has no catalog for the site's language", () => {
    const html = notFound(["it"], "it");

    assert.equal(
      html,
      '<article>\n  <h1>404</h1>\n  <p>This page does not exist.</p>\n  <p><a href="/">Back to home</a></p>\n</article>\n',
    );
  });

  test("the theme's own words pageMissing and backHome take the place of the 404's", () => {
    const words = {
      pageMissing: { en: "Nothing here.", de: "Nichts hier." },
      backHome: { en: "Home", de: "Start" },
    };
    const json = themeJson({ frame: "frame", home: "page", notFound: "not-found", words });

    const html = inGerman(() => theme({ ...CSS_ONLY, "theme.json": json }).brick("not-found"));

    assert.match(html, /<p>Nichts hier\.<\/p>/);
    assert.match(html, /<a href="\/">Start<\/a>/);
  });
});

describe("a brick of the theme with the engine's name", () => {
  test("replaces the engine's whole: its HTML, what it takes and the pieces it had", () => {
    const loaded = theme({
      ...CSS_ONLY,
      "bricks/list/list.html": "<ul>{{> item entries}}</ul>",
      "bricks/list/item.html": "<li>{{title}}</li>",
    });

    assert.equal(
      inGerman(() => loaded.brick("list")),
      "<ul>{{> item entries}}</ul>\n",
    );
    assert.deepEqual(loaded.fields("list"), {
      fields: {},
      label: "theme/bricks/list/brick.json",
    });
    assert.equal(loaded.hasBrick("list-entry"), false);
    assert.equal(loaded.hasBrick("page"), true);
  });

  test("a piece of another folder with the name of the engine's piece replaces it", () => {
    const loaded = theme({ ...CSS_ONLY, "bricks/gallery/list-entry.html": "<li>{{title}}</li>" });

    assert.equal(
      inGerman(() => loaded.brick("list-entry")),
      "<li>{{title}}</li>\n",
    );
  });

  test("the figure the theme writes replaces the engine's, and its img is still the engine's, asked for its own sizes", () => {
    const loaded = theme({
      ...CSS_ONLY,
      "bricks/image/image.html": '<figure>{{> img sizes="608px"}}</figure>',
    });

    assert.match(loaded.imageLayouts.image.template, /<figure><img\n/);
    assert.match(loaded.imageLayouts.image.template, /sizes="\{\{image\.auto\}\}608px"/);
  });

  test("an img with no place for the sizes the engine's bricks give is refused, naming the engine's file", () => {
    refuses(() => theme({ ...CSS_ONLY, "bricks/img/img.html": '<img src="{{image.src}}">' }), {
      message: /^engine\/bricks\/.*\.html: .*but img\.html has no \{\{sizes\}\}/,
    });
  });
});

// What a page inlines: the CSS and JS of the bricks it uses, found by name.
const ASSETS = {
  "bricks/gallery/gallery.html": "<ul></ul>",
  "bricks/gallery/gallery.css": ".gallery { display: grid; }",
  "bricks/image/image.css": "figure.image { margin: 1rem; }",
  "bricks/video/video.html": "<a></a>",
  "bricks/video/video.css": "figure.video { margin: 2rem; }",
  "bricks/video/video.js": "play();",
  "bricks/carousel/carousel.html": "<div>\n  {{> carousel-item images}}\n</div>",
  "bricks/carousel/carousel-item.html": "<i>{{image.src}}</i>",
  "bricks/carousel/brick.json": syntax({ images: "images" }),
  "bricks/carousel/carousel.css": ".carousel { display: flex; }",
  "bricks/carousel/carousel.js": "slide();",
};
// What the engine's own CSS is: whatever comes before the skeleton's.
const bricksOnly = (styles) => styles.slice(styles.indexOf("body {"));

const ALL = ["skeleton", "carousel", "gallery", "image", "video"];

describe("the CSS and JavaScript the pages carry", () => {
  test("the frame's CSS comes first, then the other bricks', by name", () => {
    const { styles } = theme(ASSETS).assets(ALL);

    assert.deepEqual(bricksOnly(styles).split("\n").filter(Boolean), [
      `body { font-family: url(${styles.match(/\/fonts\/text\.[0-9a-f]{8}\.woff2/)?.[0]}); }`,
      ".carousel { display: flex; }",
      ".gallery { display: grid; }",
      "figure.image { margin: 1rem; }",
      "figure.video { margin: 2rem; }",
    ]);
  });

  test("theme/style.css comes after every brick's CSS, on every page, so that nothing wins over it", () => {
    const loaded = theme({
      ...ASSETS,
      "style.css":
        "/* the site's own */\n.gallery { display: block; }\nh1 { font: url(/fonts/text.woff2); }",
    });

    for (const uses of [ALL, ["skeleton"]]) {
      const lines = bricksOnly(loaded.assets(uses).styles).split("\n").filter(Boolean);

      assert.equal(lines.at(-2), ".gallery { display: block; }");
      assert.match(lines.at(-1), /^h1 \{ font: url\(\/fonts\/text\.[0-9a-f]{8}\.woff2\); \}$/);
    }
  });

  test("a page carries the CSS and JavaScript of the bricks it is made of and of no other: no video, no video script", () => {
    const loaded = theme(ASSETS);

    const { styles, script } = loaded.assets(["skeleton", "image"]);

    assert.deepEqual(bricksOnly(styles).split("\n").filter(Boolean).slice(1), [
      "figure.image { margin: 1rem; }",
    ]);
    assert.equal(script, "");
    assert.equal(loaded.assets(["skeleton", "video"]).script, "  <script>\nplay();\n  </script>");
  });

  test("a brick brings the CSS of the pieces it puts in, in place or once per item", () => {
    const loaded = theme({
      ...ASSETS,
      "bricks/video/video.html": '{{> caption text="x"}}',
      "bricks/caption/caption.html": "<figcaption>{{text}}</figcaption>",
      "bricks/caption/caption.css": ".caption { color: grey; }",
      "bricks/carousel/carousel-item.html": '<i>{{image.src}}</i>{{> badge n="1"}}',
      "bricks/badge/badge.html": "<b>{{n}}</b>",
      "bricks/badge/badge.css": ".badge { color: red; }",
    });

    assert.match(loaded.assets(["skeleton", "video"]).styles, /\.caption \{ color: grey; \}/);
    assert.match(loaded.assets(["skeleton", "carousel"]).styles, /\.badge \{ color: red; \}/);
    assert.doesNotMatch(loaded.assets(["skeleton", "carousel"]).styles, /\.caption/);
  });

  test("the scripts of the bricks go in one <script>, by name; a theme with none, or a file of comments alone, writes no <script>", () => {
    const quiet = theme({ "bricks/skeleton/skeleton.js": "// nothing yet\n" });

    assert.equal(theme(ASSETS).assets(ALL).script, "  <script>\nslide();\nplay();\n  </script>");
    assert.equal(theme().assets(["skeleton"]).script, "");
    assert.equal(quiet.assets(["skeleton"]).script, "");
  });
});

describe("fonts", () => {
  test("a font named in a brick's HTML or in its CSS goes by the name that ships, which holds its content's hash", () => {
    const loaded = theme({ "bricks/landing/landing.html": '<link href="/fonts/text.woff2">' });

    const href = inGerman(() => loaded.brick("landing")).match(/href="(.*?)"/)?.[1];
    const { styles } = loaded.assets(["skeleton"]);

    assert.match(href ?? "", /^\/fonts\/text\.[0-9a-f]{8}\.woff2$/);
    assert.match(styles, /body \{ font-family: url\(\/fonts\/text\.[0-9a-f]{8}\.woff2\); \}\n$/);
  });

  test("a font its @font-face declares is preloaded by every page that carries the CSS", () => {
    const face = "@font-face { font-family: Text; src: url('/fonts/text.woff2') format('woff2'); }";
    const loaded = theme({ "style.css": face });

    const { fonts } = loaded.assets(["skeleton"]);

    assert.equal(fonts.length, 1);
    assert.match(fonts[0].href, /^\/fonts\/text\.[0-9a-f]{8}\.woff2$/);
  });

  test("a font cut in subsets is preloaded by its latin file alone, the others being still served", () => {
    const face = (/** @type {string} */ subset, /** @type {string} */ range) =>
      `@font-face { font-family: Inter; src: url('/fonts/inter-${subset}.woff2') format('woff2'); unicode-range: ${range}; }`;
    const loaded = theme({
      "fonts/inter-latin.woff2": "the latin subset",
      "fonts/inter-latin-ext.woff2": "the latin-ext subset",
      "style.css": `${face("latin-ext", "U+0100-02BA")}\n${face("latin", "U+0000-00FF,U+0131")}`,
    });

    const { fonts, styles } = loaded.assets(["skeleton"]);

    assert.equal(fonts.length, 1);
    assert.match(fonts[0].href, /^\/fonts\/inter-latin\.[0-9a-f]{8}\.woff2$/);
    assert.match(styles, /\/fonts\/inter-latin-ext\.[0-9a-f]{8}\.woff2/);
  });

  test("a @font-face of a file theme/fonts/ does not have is refused, naming the sheet, in the guide's own words", () => {
    const face = "@font-face { src: url(/fonts/Inter-Regular.woff2); }";

    refuses(() => theme({ "style.css": face }), {
      message:
        "theme/style.css: a @font-face names /fonts/Inter-Regular.woff2, and theme/fonts/ has no Inter-Regular.woff2",
    });
    refuses(() => theme({ "bricks/skeleton/skeleton.css": face }), {
      message:
        /^theme\/bricks\/skeleton\/skeleton\.css: a @font-face names \/fonts\/Inter-Regular\.woff2/,
    });
  });
});

describe("the share card and the icon", () => {
  test("the share card has the size its share-card.svg says", () => {
    assert.deepEqual(theme().share, {
      url: "/share-card.png",
      width: "1200",
      height: "630",
      type: "image/png",
    });
  });

  test("a share card or an icon that is missing, or a card with no width and height, is refused, naming the file", () => {
    refuses(() => theme({ "share-card.svg": null }), {
      message: /^theme\/share-card\.svg: missing, the card a link to the site shows when shared/,
    });
    refuses(() => theme({ "favicon.svg": null }), {
      message: /^theme\/favicon\.svg: missing, the site's icon in a browser's tab/,
    });
    refuses(() => theme({ "share-card.svg": "<svg></svg>" }), {
      message: /^theme\/share-card\.svg: no width="…" height="…" on the <svg>/,
    });
  });
});
