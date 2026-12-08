import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { before, describe, test } from "node:test";
import { useLanguages } from "../../engine/lib/i18n.js";
import { llmsTxt, pageMarkdown } from "../../engine/lib/llms.js";
import { imageKey } from "../../engine/lib/markdown.js";
import { buildIn, refuses } from "./support.js";

before(() => useLanguages(["en", "de"]));

describe("llmsTxt", () => {
  test("a site is its title, its description, its languages and its sections", () => {
    assert.equal(
      llmsTxt({
        title: "Studio Quattro",
        description: "A fictional design studio.",
        intro: "Four languages, one site.",
        languages: [{ name: "Deutsch", url: "https://example.org/de/llms.txt" }],
        sections: [
          {
            title: "Projects",
            links: [
              {
                title: "Night Lines",
                url: "https://example.org/projects/night-lines",
                summary: "Signage for a night train.",
              },
              { title: "Bread and Salt", url: "https://example.org/projects/bread-and-salt" },
            ],
          },
        ],
      }),
      `# Studio Quattro

> A fictional design studio.

Four languages, one site.

- [Deutsch](https://example.org/de/llms.txt)

## Projects

- [Night Lines](https://example.org/projects/night-lines): Signage for a night train.
- [Bread and Salt](https://example.org/projects/bread-and-salt)
`,
    );
  });

  test("a section with no link is left out", () => {
    const text = llmsTxt({
      title: "Studio Quattro",
      description: "A studio.",
      intro: "",
      languages: [],
      sections: [{ title: "Projects", links: [] }],
    });
    assert.equal(text, "# Studio Quattro\n\n> A studio.\n");
  });
});

describe("pageMarkdown", () => {
  const context = {
    base: "https://example.org",
    build: buildIn(os.tmpdir()),
  };
  const entry = {
    title: { en: "Night Lines", de: "Nachtlinien" },
    year: 2024,
    url: "/projects/night-lines",
    body: "Signage for [the platform](/about).\n\n+++ de\n\nBeschilderung für den [Bahnsteig](/about).",
    folder: "/unused",
    prefix: "projects/night-lines",
  };

  test("a page is its title, its year and address, then its text, links made absolute", () => {
    assert.equal(
      pageMarkdown(entry, context, "en"),
      "# Night Lines\n\n2024 · https://example.org/projects/night-lines\n\nSignage for [the platform](https://example.org/about).\n",
    );
  });

  test("a page is read in its language", () => {
    assert.equal(
      pageMarkdown(entry, context, "de"),
      "# Nachtlinien\n\n2024 · https://example.org/projects/night-lines\n\nBeschilderung für den [Bahnsteig](https://example.org/about).\n",
    );
  });
});

describe("pageMarkdown, images and videos", () => {
  const context = {
    base: "https://example.org",
    build: buildIn(os.tmpdir()),
  };
  const page = (body) => ({
    title: "Night Lines",
    url: "/projects/night-lines",
    body,
    folder: "/unused",
    prefix: "projects/night-lines",
  });
  const text = (body) =>
    pageMarkdown(page(body), context, "en").split("\n\n").slice(2).join("\n\n");

  before(() => {
    context.build.imageUrls.set(
      imageKey("projects/night-lines", path.resolve("/unused", "bread.png")),
      "/medias/projects/night-lines/bread-8w.1a2b3c4d.avif",
    );
  });

  test("an image is an absolute address of the file that ships, its modifiers gone", () => {
    assert.equal(
      text('![Un pain](bread.png "Pain au levain."){4:5}'),
      '![Un pain](https://example.org/medias/projects/night-lines/bread-8w.1a2b3c4d.avif "Pain au levain.")\n',
    );
  });

  test("an image the page did not publish fails, naming the page", () => {
    refuses(() => text("![Un pain](other.png)"), { message: /^projects\/night-lines: / });
  });

  test("a block of text is a list under its name, its lines apart", () => {
    const facts = {
      group: { kind: "group" },
      facts: { kind: "pairs" },
    };
    const blocks = { ...context, build: { ...context.build, theme: { layouts: facts } } };
    const copy = pageMarkdown(page("::: facts\nClient: a railway\nYear: 2026\n:::"), blocks, "en");
    assert.equal(
      copy.split("\n\n").slice(2).join("\n\n"),
      "## Facts\n\n- Client: a railway\n- Year: 2026\n",
    );
  });

  test("a block of Markdown is its Markdown with no fences, as the page says it", () => {
    assert.equal(
      text("::: hours\n- Monday: 9 to 5\n\n![Un pain](bread.png)\n:::"),
      "- Monday: 9 to 5\n\n![Un pain](https://example.org/medias/projects/night-lines/bread-8w.1a2b3c4d.avif)\n",
    );
  });

  test("a video is a link, named by its caption, else its alt, else its address", () => {
    const url = "https://vimeo.com/1084537";
    assert.equal(text(`![Film](${url} "Big Buck Bunny.")`), `[▶ Big Buck Bunny.](${url})\n`);
    assert.equal(text(`![Film](${url})`), `[▶ Film](${url})\n`);
    assert.equal(text(`![](${url})`), `[▶ ${url}](${url})\n`);
  });
});
