import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { inLanguage, useLanguages } from "../../engine/lib/i18n.js";
import { createPieces, SUMMARY_MAX } from "../../engine/lib/pieces.js";

const base = "https://example.org";

before(() => useLanguages(["en", "de"]));

const { summary, listItem, llmsLink } = createPieces({ base });
const inGerman = (build) => inLanguage("de", build);

// A text, as its blocks: prose, here.
const prose = (html) => ({ en: [{ html }] });

describe("summary", () => {
  test("the first sentence of a text, in each language", () => {
    assert.deepEqual(
      summary({
        en: [
          { html: "<p>Signage for a night-train platform. Readable at three in the morning.</p>" },
        ],
        de: [
          {
            html: "<p>Beschilderung für einen Nachtzug-Bahnsteig. Lesbar um drei Uhr morgens.</p>",
          },
        ],
      }),
      {
        en: "Signage for a night-train platform.",
        de: "Beschilderung für einen Nachtzug-Bahnsteig.",
      },
    );
  });

  test("a language with no text of its own is the first's", () => {
    assert.equal(summary(prose("<p>Studio Quattro.</p>")).de, "Studio Quattro.");
  });

  test("a text with no final punctuation is taken whole", () => {
    assert.equal(summary(prose("<p>Studio Quattro</p>")).en, "Studio Quattro");
  });

  test("the characters HTML escapes are read as they are", () => {
    assert.equal(summary(prose("<p>If 5 &lt; 6 &amp; so on.</p>")).en, "If 5 < 6 & so on.");
  });

  test("a brick is not part of the text", () => {
    assert.equal(
      summary({
        en: [
          { brick: "image", values: { caption: "A caption." } },
          { html: "<p>A series of posters.</p>" },
        ],
      }).en,
      "A series of posters.",
    );
  });

  test("a sentence of the limit exactly is kept whole, one more is cut", () => {
    assert.equal(summary(prose(`<p>${"a".repeat(SUMMARY_MAX - 1)}.</p>`)).en.endsWith("…"), false);
    assert.equal(summary(prose(`<p>${"a".repeat(SUMMARY_MAX)}.</p>`)).en.endsWith("…"), true);
  });

  test("a sentence too long is cut between words, with an ellipsis", () => {
    const long = `<p>${"Signage readable at three in the morning ".repeat(10)}.</p>`;
    const { en } = summary(prose(long));
    assert.equal(en.endsWith("…"), true);
    assert.equal(en.length <= SUMMARY_MAX + 1, true);
  });
});

describe("listItem", () => {
  const entry = {
    title: { en: "Night Lines", de: "Nachtlinien" },
    slug: "night-lines",
    url: "/projects/night-lines",
    image: { src: "/medias/n.avif", srcset: "", width: 16, height: 8 },
  };
  const at = (index) => inGerman(() => listItem(entry, index));

  test("the first items load at once, the first with priority, the others as they come", () => {
    assert.deepEqual(
      [0, 2, 3].map((index) => [at(index).image.loading, at(index).image.priority]),
      [
        ["eager", "high"],
        ["eager", "auto"],
        ["lazy", "auto"],
      ],
    );
  });

  test("its address, its file's name, its title and its year, empty when it has none", () => {
    assert.equal(at(0).url, "/projects/night-lines");
    assert.equal(at(0).slug, "night-lines");
    assert.equal(at(0).title, "Nachtlinien");
    assert.equal(at(0).year, "");
    assert.equal(inGerman(() => listItem({ ...entry, year: 2024 }, 0)).year, 2024);
  });

  test("its thumbnail's alt is empty: the title beside it says it once", () => {
    assert.equal(at(0).image.alt, "");
  });

  test("its thumbnail's modifiers come with it, null when it has none", () => {
    assert.equal(at(0).class, null);
    const inverted = { ...entry, image: { ...entry.image, class: "invert" } };
    assert.equal(inGerman(() => listItem(inverted, 0)).class, "invert");
    assert.equal(at(0).style, null);
    const framed = { ...entry, image: { ...entry.image, style: "--padding: 8%" } };
    assert.equal(inGerman(() => listItem(framed, 0)).style, "--padding: 8%");
  });

  test("an item with no place in a list that opens the page waits, as those further down", () => {
    const { loading, priority } = inGerman(() => listItem(entry)).image;
    assert.deepEqual([loading, priority], ["lazy", "auto"]);
  });

  test("an entry with no thumbnail and no image in its text is an item with none", () => {
    const { image: _, ...bare } = entry;
    assert.deepEqual(
      inGerman(() => listItem(bare, 0)),
      {
        url: "/projects/night-lines",
        slug: "night-lines",
        title: "Nachtlinien",
        year: "",
        thumbnails: [],
      },
    );
  });

  test("its thumbnail is also a list of one, for a piece that shows it only if there is one", () => {
    assert.deepEqual(at(0).thumbnails, [{ image: at(0).image }]);
  });

  // An entry's text, as its blocks once its images are prepared (./markdown.js).
  const picture = { src: "/medias/a.avif", srcset: "/medias/a.avif 16w", width: 16, height: 8 };
  const figure = (image) => ({ brick: "image", values: { image, class: "", style: null } });
  const texted = (...blocks) => {
    const { image: _, ...bare } = entry;
    return { ...bare, description: { en: blocks } };
  };

  test("with no thumbnail of its own, its picture is the first image of its text", () => {
    const item = inGerman(() => listItem(texted({ html: "<p>Words.</p>" }, figure(picture)), 5));
    assert.deepEqual(item.image, {
      ...picture,
      alt: "",
      loading: "lazy",
      priority: "auto",
      auto: "auto, ",
      fit: "100vw",
    });
    assert.deepEqual(item.thumbnails, [{ image: item.image }]);
    assert.equal(item.class, null);
  });

  test("its picture asks for the column the CSS names, when the theme names one", () => {
    const fit = "(min-width: 40rem) 40rem, 100vw";
    const { listItem: inColumn } = createPieces({ base, fit });
    const item = inGerman(() => inColumn(texted(figure(picture)), 5));
    assert.equal(item.image.fit, fit);
  });

  test("the first image of a group counts, the preview of a video does not, alone or in it", () => {
    const group = {
      brick: "strip",
      values: {
        images: [
          { image: { ...picture, src: "/w.avif" }, video: {} },
          { image: picture, video: null },
        ],
      },
    };
    const video = { brick: "video", values: { image: { ...picture, src: "/v.avif" }, video: {} } };
    assert.equal(inGerman(() => listItem(texted(video, group), 0)).image.src, picture.src);
    assert.deepEqual(inGerman(() => listItem(texted(video), 0)).thumbnails, []);
  });

  test("the thumbnail its header gives wins over the images of its text", () => {
    const other = { ...picture, src: "/medias/other.avif" };
    const item = inGerman(() => listItem({ ...entry, ...texted(figure(other)) }, 0));
    assert.equal(item.image.src, "/medias/n.avif");
  });

  test("the image of the language's own text, the first language's for a missing one", () => {
    const own = { ...picture, src: "/medias/de.avif" };
    const entryDe = {
      ...texted(figure(picture)),
      description: { en: [figure(picture)], de: [figure(own)] },
    };
    assert.equal(inGerman(() => listItem(entryDe, 0)).image.src, "/medias/de.avif");
    const entryEn = { ...texted(figure(picture)), description: { en: [figure(picture)] } };
    assert.equal(inGerman(() => listItem(entryEn, 0)).image.src, picture.src);
  });
});

describe("llmsLink", () => {
  test("an entry is a line of llms.txt: the Markdown copy beside its page", () => {
    const entry = {
      title: { en: "Night Lines", de: "Nachtlinien" },
      url: "/de/projekte/nachtlinien",
      summary: { en: "Signage.", de: "Beschilderung." },
    };
    assert.deepEqual(
      inGerman(() => llmsLink(entry)),
      {
        title: "Nachtlinien",
        url: "https://example.org/de/projekte/nachtlinien.md",
        summary: "Beschilderung.",
      },
    );
  });
});
