import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { createBuildContext } from "../../engine/lib/build-context.js";
import { cssWords } from "../../engine/lib/css-words.js";
import { useLanguages } from "../../engine/lib/i18n.js";
import { markdown as list } from "../../engine/lib/markdown.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { noting } from "../../engine/lib/refusal.js";
import { writeText } from "../../engine/lib/text.js";
import { refuses } from "./support.js";

// Images are cut and kept in the site's folder: one of its own, so the
// repository's .cache/ and public/ stay as they are.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-markdown-"));

useLanguages(["en"]);

// A theme of the tests' own, so that a designer replacing the real one breaks
// nothing here. Layouts are the bricks a text names (engine/lib/bricks.js),
// pieces what they put in once per item of a list. What is read is blocks
// (engine/lib/markdown.js); what the theme's bricks make of them is written
// by writeText, brick(name) giving a brick's text.
const figure =
  '<figure><img src="{{image.src}}" alt="{{image.alt}}" class="img {{class}}" style="{{style}}" loading="{{image.loading}}" fetchpriority="{{image.priority}}">\n<figcaption>{{caption}}</figcaption>\n</figure>';
const PIECES = {
  "strip-item": '<img src="{{image.src}}" loading="{{image.loading}}">',
  // A group that takes videos: a facade for one, a picture for an image.
  "reel-item":
    '{{#video}}<a href="{{video.href}}"><img src="{{image.src}}"></a>{{/video}}{{^video}}<img src="{{image.src}}">{{/video}}',
  "contact-line": "{{text}}<br>",
  fact: "<dt>{{label}}</dt><dd>{{value}}</dd>",
  // The engine's block (engine/bricks/block/block.html).
  block: '<div class="{{name}}">\n  {{content}}\n</div>',
};
const THEME = {
  layouts: {
    image: { kind: "layout", template: figure },
    wide: { kind: "layout", template: figure.replace("<figure>", '<figure class="wide">') },
    full: { kind: "layout", template: '<img class="full" src="{{image.src}}">' },
    strip: {
      kind: "group",
      template: '<div data-count="{{images.length}}">\n  {{> strip-item images}}\n</div>',
    },
    reel: { kind: "group", template: "<div>\n  {{> reel-item images}}\n</div>", videos: true },
    contact: {
      kind: "block",
      template: "<address>\n  {{> contact-line lines}}\n</address>",
    },
    facts: { kind: "pairs", template: "<dl>\n  {{> fact pairs}}\n</dl>" },
    video: {
      kind: "layout",
      template:
        '<a href="{{video.href}}" data-embed="{{video.embed}}"><img src="{{image.src}}" alt="{{image.alt}}">\n<figcaption>{{caption}}</figcaption>\n</a>',
    },
  },
  // A layout brings its HTML; a modifier with none, its class; a value, its
  // --name too (engine/lib/bricks.js).
  modifiers: {
    wide: { on: ["image"], layout: true },
    full: { on: ["image"], layout: true },
    invert: { on: ["image", "strip"], layout: false },
    ratio: { on: ["image", "video"], value: "ratio", layout: false },
    padding: { on: ["image"], value: "percent", layout: false },
  },
};
const brick = (name) => THEME.layouts[name]?.template ?? PIECES[name];
const written = (blocks, uses = new Set()) => writeText(blocks, brick, uses);
const build = createBuildContext({
  paths: sitePaths(work),
  imageWidths: [4, 16],
  layouts: THEME.layouts,
  modifiers: THEME.modifiers,
});
const ctx = { build, prefix: "projects/bread-and-salt" };

// A text read, then what it names prepared, as the end of Read does it for
// the whole site (engine/lib/content.js): the text lists its images and
// videos, each one's block is empty until its turn comes. Here the first
// that cannot be prepared is thrown; the build tells them all.
/** @param {string} text @param {Record<string, any>} [context] */
function markdown(text, context = ctx) {
  const medias = [];
  const blocks = list(text, { ...context, medias });
  for (const { run } of medias) run();
  return blocks;
}

// What a client writes in a text → the HTML the page gets. The base is
// CommonMark's, tested by markdown-it against the spec: here, only that the
// engine hands the text over to it, and what the engine does around it.
const TEXTS = [
  [
    "the base is read by CommonMark: a list, a quote, code, and < and & escaped",
    "- Une liste\n- de deux\n\n> Une citation.\n\n`<b>` vaut 3 < 4 & 5.",
    "<ul>\n<li>Une liste</li>\n<li>de deux</li>\n</ul>\n<blockquote>\n<p>Une citation.</p>\n</blockquote>\n<p><code>&lt;b&gt;</code> vaut 3 &lt; 4 &amp; 5.</p>",
  ],
  [
    "a single line break stays in the same paragraph",
    "Basé sur Genève\n+33 1 23 45 67 89\n[contact@example.org](mailto:contact@example.org)",
    '<p>Basé sur Genève\n+33 1 23 45 67 89\n<a href="mailto:contact@example.org">contact@example.org</a></p>',
  ],
  [
    "a \\ before < writes the sign, not a tag",
    "\\<b> et \\<Paris>",
    "<p>&lt;b&gt; et &lt;Paris&gt;</p>",
  ],
  ["blank lines around a text are dropped", "\n\n  Le goûter.  \n\n\n", "<p>Le goûter.</p>"],
  ["an empty text gives nothing", "", ""],
];

describe("markdown", () => {
  for (const [name, text, html] of TEXTS) {
    test(name, () => {
      assert.equal(written(markdown(text, ctx)), html);
    });
  }

  test("a text is set in its page's language, an untranslated one in the first", () => {
    const text = "Bonjour ! Note : oui.";
    const french = "<p>Bonjour ! Note : oui.</p>";
    try {
      useLanguages(["fr", "en"]);
      assert.equal(written(markdown(text, { ...ctx, lang: "fr" })), french);
      assert.equal(written(markdown(text, { ...ctx, lang: "en" })), `<p>${text}</p>`);
      assert.equal(written(markdown(text, { ...ctx, lang: "en", untranslated: true })), french);
    } finally {
      useLanguages(["en"]);
    }
  });
});

describe("markdown, blocks of text", () => {
  test('a "::: name" block is a brick handed its lines, each with its inline Markdown', () => {
    assert.equal(
      written(markdown("::: contact\nBasé sur Genève\n[nous écrire](/contact)\n:::", ctx)),
      '<address>\n  Basé sur Genève<br>\n  <a href="/contact">nous écrire</a><br>\n</address>',
    );
  });
});

describe("markdown, blocks of pairs", () => {
  test('a "::: name" block of pairs cuts each line at its first colon, each half inline Markdown', () => {
    assert.equal(
      written(
        markdown("::: facts\nClient: *Swiss* Rail\nSite: https://example.org: a link\n:::", ctx),
      ),
      "<dl>\n  <dt>Client</dt><dd><em>Swiss</em> Rail</dd>\n  <dt>Site</dt><dd>https://example.org: a link</dd>\n</dl>",
    );
  });

  test("the French colon, with a space before it, cuts the line too", () => {
    const [block] = markdown("::: facts\nClient : CFF\n:::", ctx);
    assert.deepEqual(block.values.pairs, [{ label: "Client", value: "CFF" }]);
  });

  test("a line with no colon followed by a space is refused, naming the block and the line", () => {
    refuses(() => markdown("::: facts\nClient: CFF\nJust a line\n:::", ctx), {
      message: /^projects\/bread-and-salt: [^\n]*"::: facts"[^\n]*"Just a line"/,
    });
    refuses(() => markdown("::: facts\nTime:12h\n:::", ctx));
  });
});

// Texts the engine refuses. What the client reads when it does is another
// piece of work, so only the refusal is pinned here, not the wording.
const MISTAKES = [
  ['a "::: name" the theme does not have fails', "::: galerie\n![a](bread.png)\n:::"],
  ["a group never closed fails", "::: strip\n![a](bread.png)\n![b](bread.png)"],
  ["a group holds images only", "::: strip\nUne légende.\n:::"],
  ["a group needs a brick made for groups", "::: wide\n![a](bread.png)\n:::"],
  ["a block of text is not a group of images", "::: contact\n![a](bread.png)\n:::"],
  ["two images together are not a group", "![a](bread.png)\n![b](bread.png)"],
  ["a misspelt {modifier} fails", "![a](bread.png){wdie}"],
  ["two layouts for one image fail", "![a](bread.png){wide full}"],
  ["a layout for one image inside a group fails", "::: strip\n![a](bread.png){wide}\n:::"],
  ["a fence takes no layout", "::: strip {wide}\n![a](bread.png)\n:::"],
  ["a fence takes only the modifiers declared for it", "::: contact {invert}\nBasé ici\n:::"],
  ["an image in a list item fails", "- Le livre ![a](bread.png)"],
  ["an image in a quote fails", "> ![a](bread.png)"],
  ["an image in a heading fails", "## ![a](bread.png)"],
  ["HTML on its own lines fails", '<div class="note">\nUn mot.\n</div>'],
  ["an HTML tag inside a sentence fails", "Un <span>mot</span>."],
  ["an HTML comment fails", "Un texte.\n\n<!-- une note -->"],
  ["HTML inside a block of the theme fails", "::: contact\nBasé <b>ici</b>\n:::"],
];

describe("markdown, the client's forms", () => {
  test('a "::: name" line inside a code block is text, shown as written', () => {
    assert.match(html("```\n::: strip\n![a](a.jpg)\n:::\n```"), /<code>::: strip\n/);
  });

  test("an image's {…} may follow it after a space", () => {
    assert.match(html("![Un pain](bread.png) {4:5}"), /class="img ratio"/);
  });

  test("a caption may stand in the quotes a plain editor types", () => {
    for (const quoted of ['"Le pain"', "“Le pain”", "« Le pain »", "„Le pain“"])
      assert.match(html(`![Un pain](bread.png ${quoted})`), /<figcaption>Le pain<\/figcaption>/);
    assert.match(
      html('![Un pain](bread.png “Le pain dit "bon"”)'),
      /<figcaption>Le pain dit “bon”<\/figcaption>/,
    );
  });

  test("a link to a page may end in .md, the file's name: the page is linked", () => {
    assert.match(
      html("Voir [le pain](/projects/bread.md#recette)."),
      /href="\/projects\/bread#recette"/,
    );
    assert.match(
      html("Voir [ailleurs](https://example.org/a.md)."),
      /href="https:\/\/example\.org\/a\.md"/,
    );
  });

  test("a link written from the page it is on is refused, with the form it takes", () => {
    refuses(() => html("Voir [le sel](salt.md)."), {
      message: /^projects\/bread-and-salt: [^\n]*\/projects\/salt\b/,
    });
    assert.doesNotThrow(() => html("Écrire à [nous](mailto:hello@example.org), [plus bas](#fin)."));
  });
});

describe("markdown, mistakes", () => {
  for (const [name, text] of MISTAKES) {
    test(name, () => {
      refuses(() => markdown(text, photo));
    });
  }

  test("every refusal names the page", () => {
    for (const [, text] of MISTAKES) {
      refuses(() => markdown(text, photo), { message: /^projects\/bread-and-salt: / });
    }
  });
});

// A photo of 16 by 8 pixels, as small as an image can be, next to its text.
const sourceFolder = path.join(work, "content", "projects");
/** @type {Record<string, any>} */
const photo = { ...ctx, sourceFolder };
// The name of an image holds a hash of its bytes: not what these tests are about.
const html = (text, context = photo, uses = new Set()) =>
  written(markdown(text, context), uses).replace(/\.[0-9a-f]{8}\./g, ".HASH.");

before(() => {
  fs.mkdirSync(sourceFolder, { recursive: true });
  execFileSync("vips", ["black", path.join(sourceFolder, "bread.png"), "16", "8"]);
});
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

describe("markdown, images", () => {
  const src = "/medias/projects/bread-and-salt/bread-4w.HASH.avif";

  test("an image alone on its line is laid out by the theme", () => {
    assert.equal(
      html("![Un pain sur un plan de travail](bread.png)"),
      `<figure><img src="${src}" alt="Un pain sur un plan de travail" class="img" loading="eager" fetchpriority="high">\n</figure>`,
    );
  });

  test("a caption in quotes goes under the image", () => {
    assert.match(
      html('![Un pain](bread.png "Pain au levain, 2025.")'),
      /<figcaption>Pain au levain, 2025\.<\/figcaption>/,
    );
  });

  test("a caption may hold Markdown", () => {
    assert.match(
      html('![Un pain](bread.png "Photo *Léa*.")'),
      /<figcaption>Photo <em>Léa<\/em>\.<\/figcaption>/,
    );
  });

  test("the alt is the brackets, as plain text", () => {
    assert.match(html("![Le *pain* de **Léa**](bread.png)"), /alt="Le pain de Léa"/);
  });

  test("the first image of a text loads at once, the others as they come", () => {
    const page = html("![Un pain](bread.png)\n\nUn texte.\n\n![Un autre pain](bread.png)");
    assert.match(page, /alt="Un pain" class="img" loading="eager" fetchpriority="high"/);
    assert.match(page, /alt="Un autre pain" class="img" loading="lazy" fetchpriority="auto"/);
  });

  test("an image that is not the first block of a text loads as it comes", () => {
    assert.match(html("Un texte.\n\n![Un pain](bread.png)"), /loading="lazy"/);
  });

  test("an image after a block of the theme loads as it comes", () => {
    assert.match(
      html("::: contact\nBasé sur Genève\n:::\n\n![Un pain](bread.png)"),
      /loading="lazy"/,
    );
  });

  test("a {value} of the shape a modifier takes is its class and its --name", () => {
    assert.match(html("![Un pain](bread.png){4:5}"), /class="img ratio" style="--ratio: 4 \/ 5"/);
    assert.match(
      html("![Un pain](bread.png){4:5 8%}"),
      /class="img ratio padding" style="--ratio: 4 \/ 5; --padding: 8%"/,
    );
  });

  test("a {word} the theme declares is a class of the image", () => {
    assert.match(html("![Un pain](bread.png){invert}"), /class="img invert"/);
  });

  test("a {word} naming a layout of the theme lays the image out with it", () => {
    assert.match(html("![Un pain](bread.png){wide}"), /^<figure class="wide">/);
  });

  test("a {padding} is the theme's CSS: the file is the picture whole", () => {
    assert.match(html("![Un pain](bread.png){8%}"), /bread-4w\.HASH\.avif/);
  });

  test("a modifier the theme does not declare for an image fails", () => {
    const bare = createBuildContext({
      paths: sitePaths(work),
      imageWidths: [4, 16],
      layouts: THEME.layouts,
    });
    for (const word of ["4:5", "8%", "invert"])
      refuses(() => html(`![Un pain](bread.png){${word}}`, { ...photo, build: bare }), {
        message: /^projects\/bread-and-salt: /,
      });
  });

  test("an image that is a link: the engine's <a> around the whole brick", () => {
    assert.match(
      html("[![Un pain](bread.png)](/projects)"),
      /<a href="\/projects">\n {2}<figure><img /,
    );
  });

  test("an image with no alt is listed, with its page, to be fixed", () => {
    build.missingAlts.length = 0;
    html("![](bread.png)");
    assert.deepEqual(
      build.missingAlts.map(({ file, src }) => `${file} → ${src}`),
      ["projects/bread-and-salt → bread.png"],
    );
    build.missingAlts.length = 0;
  });

  test("a group lays out its images together, and says how many", () => {
    const page = html("::: strip\n![Un pain](bread.png)\n![Un autre](bread.png)\n:::");
    assert.equal(
      page,
      `<div data-count="2">\n  <img src="${src}" loading="eager">\n  <img src="${src}" loading="lazy">\n</div>`,
    );
  });

  test("an image that is a link, in a group, has the engine's <a> around its own piece", () => {
    const page = html("::: strip\n[![Un pain](bread.png)](/projects)\n![Un autre](bread.png)\n:::");
    assert.match(
      page,
      /\n {2}<a href="\/projects">\n {4}<img src="[^"]+" loading="eager">\n {2}<\/a>\n/,
    );
    assert.match(page, /\n {2}<img src="[^"]+" loading="lazy">\n<\/div>$/);
  });

  test("an image missing from the folder fails", () => {
    refuses(() => html("![Un pain](missing.png)"));
  });
});

describe("markdown, a video", () => {
  const url = "https://vimeo.com/1084537";
  const key = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);

  // What an earlier build kept, so that this one needs no network.
  before(() => {
    const cache = path.join(work, ".cache", "video");
    fs.mkdirSync(cache, { recursive: true });
    execFileSync("vips", ["black", path.join(cache, `${key}.jpg`), "16", "8"]);
    fs.writeFileSync(
      path.join(cache, `${key}.json`),
      JSON.stringify({
        name: "Big Buck Bunny",
        embed: "https://player.vimeo.com/video/1084537?dnt=1",
      }),
    );
  });

  test("a video address in place of a file is the video's facade, linking to the video", () => {
    assert.equal(
      html(`![](${url} "Big Buck Bunny, CC BY 3.0.")`),
      `<a href="${url}" data-embed="https://player.vimeo.com/video/1084537?dnt=1"><img src="/medias/projects/bread-and-salt/${key}-4w.HASH.avif" alt="Big Buck Bunny">\n<figcaption>Big Buck Bunny, CC BY 3.0.</figcaption>\n</a>`,
    );
  });

  test("a video in a theme with no video layout fails, naming the page", () => {
    const imagesOnly = createBuildContext({
      paths: sitePaths(work),
      imageWidths: [4, 16],
      layouts: { image: THEME.layouts.image },
    });
    refuses(() => html(`![](${url})`, { ...photo, build: imagesOnly }), {
      message: /^projects\/bread-and-salt: /,
    });
  });

  test("a video with no alt takes its own name, and is not listed as missing one", () => {
    build.missingAlts.length = 0;
    html(`![](${url})`);
    assert.deepEqual(build.missingAlts, []);
  });

  test("a video cannot be a link, nor take a padding, nor another layout", () => {
    refuses(() => html(`[![](${url})](/projects)`));
    refuses(() => html(`![](${url}){8%}`));
    refuses(() => html(`![](${url}){wide}`));
  });

  test("a video in a group whose piece names none is refused, naming the group", () => {
    refuses(() => html(`::: strip\n![](${url})\n:::`), { message: /strip/ });
  });

  test("a video in a group whose piece names one: its facade, beside an image", () => {
    const uses = new Set();
    const page = html(`::: reel\n![](${url})\n![Un pain](bread.png)\n:::`, photo, uses);
    assert.match(
      page,
      new RegExp(
        `^<div>\n {2}<a href="${url}"><img src="[^"]+${key}[^"]+"></a>\n {2}<img src="[^"]+bread[^"]+">\n</div>$`,
      ),
    );
    assert.ok(uses.has("video"), "the page carries the video brick's CSS and script");
  });
});

describe("markdown, what is read is data", () => {
  test("a text is its blocks: what CommonMark writes, and a brick with its values", () => {
    const blocks = markdown("Un texte.\n\n![Un pain](bread.png)\n\nLa suite.", photo);
    assert.equal(blocks.length, 3);
    assert.deepEqual(blocks[0], { html: "<p>Un texte.</p>" });
    assert.equal(blocks[1].brick, "image");
    assert.equal(blocks[1].values.image.alt, "Un pain");
    assert.equal(blocks[1].values.image.loading, "lazy");
    assert.deepEqual(blocks[2], { html: "<p>La suite.</p>" });
  });

  test("an image that is a link says where it leads, and its brick knows nothing of it", () => {
    const [block] = markdown("[![Un pain](bread.png)](/projects)", photo);
    assert.equal(block.href, "/projects");
    assert.equal("href" in block.values, false);
  });

  test("a group is a brick with its images, and where each leads", () => {
    const [block] = markdown(
      "::: strip\n[![Un pain](bread.png)](/a)\n![Un autre](bread.png)\n:::",
      photo,
    );
    assert.equal(block.brick, "strip");
    assert.equal(block.values.images.length, 2);
    assert.deepEqual(block.links, ["/a", undefined]);
  });

  test("a block of text is a brick with its lines and the year of the page", () => {
    const [block] = markdown("::: contact\nBasé sur Genève\n:::", { ...photo, year: 2024 });
    assert.deepEqual(block, {
      brick: "contact",
      values: { lines: [{ text: "Basé sur Genève" }], year: 2024, class: "", style: null },
      modifiers: [],
    });
  });

  test("a fence takes the modifiers the theme declares for it, as an image does", () => {
    const [block] = markdown("::: strip {invert}\n![Un pain](bread.png){4:5}\n:::", photo);
    assert.equal(block.values.class, "invert");
    assert.equal(block.values.images[0].class, "ratio");
    assert.deepEqual(block.modifiers, ["invert", "ratio"]);
  });
});

describe("markdown, what it names is listed, prepared later", () => {
  test("an image is listed for the end of Read, its block empty until then", () => {
    const medias = [];
    const blocks = list("Un texte.\n\n![Un pain](bread.png)", { ...photo, medias });
    assert.equal(medias.length, 1);
    assert.deepEqual(blocks[1], {});
    medias[0].run();
    assert.equal(blocks[1].brick, "image");
    assert.equal(blocks[1].values.image.alt, "Un pain");
  });

  test("each is listed with the file its text is read from, as the drafts are told apart", () => {
    const medias = [];
    list("![Un pain](bread.png)", { ...photo, medias, file: "content/projects/_a.md" });
    list("![Un pain](bread.png)", { ...photo, medias });
    assert.deepEqual(
      medias.map(({ file }) => file),
      ["content/projects/_a.md", "projects/bread-and-salt"],
    );
  });

  test("every image of a group is listed, filled or refused on its own", () => {
    const medias = [];
    const [block] = list(
      "::: strip {invert}\n![Un pain](bread.png)\n![Absent](missing.png)\n![Perdu](gone.png)\n:::",
      { ...photo, medias },
    );
    assert.equal(medias.length, 3);
    const refused = [];
    for (const { run } of medias) noting(refused, run);
    assert.equal(refused.length, 2);
    assert.match(refused[0].message, /missing\.png/);
    assert.match(refused[1].message, /gone\.png/);
    assert.equal(block.values.images[0].image.alt, "Un pain");
    assert.deepEqual(block.modifiers, ["invert"]);
  });

  test("a text with three missing images tells the three, each naming its page", () => {
    const medias = [];
    list("![a](a.png)\n\nUn texte.\n\n![b](b.png)\n\n![c](c.png)", { ...photo, medias });
    const refused = [];
    for (const { run } of medias) noting(refused, run);
    assert.deepEqual(
      refused.map(({ message }) => message.match(/[abc]\.png/)?.[0]),
      ["a.png", "b.png", "c.png"],
    );
    for (const { message } of refused) assert.match(message, /^projects\/bread-and-salt: /);
  });
});

describe("writeText, the bricks a text used", () => {
  test("each brick written is told to the page, a prose block is not a brick", () => {
    const uses = new Set();
    html(
      "Un texte.\n\n![Un pain](bread.png)\n\n::: strip\n![Un autre](bread.png)\n:::",
      photo,
      uses,
    );
    assert.deepEqual([...uses].sort(), ["image", "strip"]);
    const modified = new Set();
    html("![Un pain](bread.png){invert 4:5}", photo, modified);
    assert.deepEqual([...modified].sort(), ["image", "invert", "ratio"]);
    const none = new Set();
    html("Un texte, rien d'autre.", photo, none);
    assert.equal(none.size, 0);
  });
});

describe("markdown, the words the theme's CSS names", () => {
  // What a theme's CSS names, as the engine gives it to the build: .entries
  // and .page-x are the engine's own classes, no word; .facts is a brick of
  // the theme's.
  const words = cssWords([".right { } .hours { } .facts { } .entries, .page-x { }"]);
  const styled = {
    ...photo,
    build: createBuildContext({
      paths: sitePaths(work),
      imageWidths: [4, 16],
      layouts: THEME.layouts,
      modifiers: THEME.modifiers,
      words,
    }),
  };
  const styledHtml = (text, uses = new Set()) => html(text, styled, uses);

  test("{word} after an image, a class the CSS names, is a class of its figure", () => {
    assert.match(styledHtml("![Un pain](bread.png){right}"), /class="img right"/);
    assert.match(styledHtml("![Un pain](bread.png){invert right}"), /class="img invert right"/);
  });

  test("a word the CSS does not name is refused, listing the words the theme names", () => {
    refuses(() => styledHtml("![Un pain](bread.png){lefft}"), {
      message:
        /^projects\/bread-and-salt: .*\{lefft\}.*Possible: .*\{invert\}.*\{facts\}, \{hours\}, \{right\}\./,
    });
    refuses(() => styledHtml("::: hous\nOpen.\n:::"), {
      message: /^projects\/bread-and-salt: .*"::: hous".*Possible: .*hours.*right/,
    });
  });

  test("a class the engine writes itself is refused as a word", () => {
    for (const word of ["entries", "page-x", "site-name", "home"]) {
      refuses(() => styledHtml(`![Un pain](bread.png){${word}}`), {
        message: /^projects\/bread-and-salt: /,
      });
      refuses(() => styledHtml(`::: ${word}\nOpen.\n:::`), {
        message: /^projects\/bread-and-salt: /,
      });
    }
  });

  test("a word the theme's bricks declare keeps what it declares", () => {
    assert.match(styledHtml("![Un pain](bread.png){4:5}"), /style="--ratio: 4 \/ 5"/);
    refuses(() => styledHtml("![Un pain](bread.png){ratio}"), {});
  });

  test('"::: word" with no brick of that name is a block: a div of that class', () => {
    assert.equal(
      styledHtml("::: hours\nOpen on *Monday*.\n:::"),
      '<div class="hours">\n  <p>Open on <em>Monday</em>.</p>\n</div>',
    );
  });

  test("a block holds the Markdown between its fences: a heading, a list, an image", () => {
    assert.equal(
      styledHtml(
        "Before.\n\n::: hours\n## Hours\n\n- Monday: 9 to 5\n- Tuesday: closed\n\n![Un pain](bread.png)\n:::\n\nAfter.",
      ),
      `<p>Before.</p>
<div class="hours">
  <h2>Hours</h2>
  <ul>
  <li>Monday: 9 to 5</li>
  <li>Tuesday: closed</li>
  </ul>
  <figure><img src="/medias/projects/bread-and-salt/bread-4w.HASH.avif" alt="Un pain" class="img" loading="lazy" fetchpriority="auto">
  </figure>
</div>
<p>After.</p>`,
    );
  });

  test("an image of a block takes its words as any image does, and is no lead image", () => {
    assert.match(
      styledHtml("::: hours\n![Un pain](bread.png){right}\n:::"),
      /class="img right" loading="lazy"/,
    );
  });

  test("a block is the engine's block brick, handed its word and its blocks", () => {
    const [block] = markdown("::: hours\nOpen.\n\n![Un pain](bread.png)\n:::", styled);
    assert.equal(block.brick, "block");
    assert.deepEqual(block.values, { name: "hours" });
    assert.deepEqual(block.modifiers, []);
    assert.equal(block.blocks[0].html, "<p>Open.</p>");
    assert.equal(block.blocks[1].brick, "image");
  });

  test("a page that uses a block carries the block brick's CSS, and the figure's inside it", () => {
    const uses = new Set();
    styledHtml("::: hours\nOpen.\n\n![Un pain](bread.png)\n:::", uses);
    assert.deepEqual([...uses].sort(), ["block", "image"]);
  });

  test("a theme's brick of that name stays what it is, a block of pairs here", () => {
    assert.equal(styledHtml("::: facts\nSize: 4\n:::"), "<dl>\n  <dt>Size</dt><dd>4</dd>\n</dl>");
  });

  test("a block takes no {…} of its own, and holds no other block", () => {
    refuses(() => styledHtml("::: hours {right}\nOpen.\n:::"), {
      message: /^projects\/bread-and-salt: /,
    });
    refuses(() => styledHtml("::: hours\nOpen.\n\n::: right\nNo.\n:::\n:::"), {
      message: /^projects\/bread-and-salt: /,
    });
  });

  test("a block of the text is HTML-free, as the text is", () => {
    refuses(() => styledHtml("::: hours\nOpen <b>now</b>.\n:::"), {
      message: /^projects\/bread-and-salt: /,
    });
  });
});
