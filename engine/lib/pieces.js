/* pieces.js — what pages are made of: a summary sentence, an item of a list,
 * a line of llms.txt. Each one returns values and writes nothing.
 */

import { currentLanguage, languages, localized, valueIn } from "./i18n.js";
import { unescaped } from "./markdown.js";

// og:description: the first sentence of the body, in the default language.
// It works for a text that opens on a sentence standing alone: the site's
// writing convention to keep. 200 is a guard rail, platforms cut between 150
// and 300 and cut mid-word.
const SUMMARY_MAX = 200;

// One row of the widest layout: fetched right away, the rest as they scroll in.
const EAGER_THUMBNAILS = 3;

// The first image of a text, in the language being written: an image alone on
// its line, or the first of a group that is no video, a video's preview not
// being an image of the text. Its parts as they are once prepared (./markdown.js), none until
// then. → the image's parts, or undefined.
function firstImage(description) {
  for (const block of valueIn(description ?? {}, currentLanguage()) ?? []) {
    const { image, images, video } = block.values ?? {};
    const found = video ? undefined : (image ?? images?.find((item) => !item.video)?.image);
    if (found) return found;
  }
  return undefined;
}

// base: the site's address; fit: the sizes of an image of a list, the
// column the CSS names (./css-words.js, columnFit).
function createPieces({ base, fit = "100vw" }) {
  // The first sentence of a text, in each language: a translated value. A
  // text is its blocks (./markdown.js): what is prose says it, a brick does not.
  function summary(description) {
    return Object.fromEntries(
      languages().map((lang) => [
        lang,
        firstSentence(
          (valueIn(description, lang) ?? []).map((block) => block.html ?? "").join("\n"),
        ),
      ]),
    );
  }

  function firstSentence(html) {
    // Rendered HTML in, plain text out (blocks are already apart by a line break).
    const flat = unescaped(html.replace(/<[^>]+>/g, ""))
      .replace(/\s+/g, " ")
      .trim();
    // No match (a body with no final punctuation) → the whole thing.
    const [sentence] = flat.match(/^.*?[.!?](?=\s|$)/) || [flat];
    return sentence.length <= SUMMARY_MAX
      ? sentence
      : `${sentence.slice(0, SUMMARY_MAX).replace(/\s+\S*$/, "")}…`;
  }

  // An entry as an item of a list, what a brick puts in once per entry
  // ({{> thumbnail entries}}): its address, its file's name (slug, the same
  // in every language: an anchor to it in a page that lists it whole), its
  // title, its year, and its thumbnail when it has one: the one its header
  // gives it, with the modifiers it gives it ("class" and "style", null when
  // none, as a text's image has them), else the first image of its text, with
  // none. "thumbnails" is that thumbnail as a list of one, or of none: the way
  // a piece puts in the picture only when there is one ({{> picture
  // thumbnails}}, ./template.js). index: its place in the list a page opens
  // on; none for a list further down, whose thumbnails all wait. Its text,
  // when its brick takes one, is the page's to write (./tree.js).
  function listItem(entry, index = Number.POSITIVE_INFINITY) {
    const item = {
      url: entry.url,
      slug: entry.slug,
      title: localized(entry.title),
      year: entry.year || "",
    };
    const picture = entry.image ?? firstImage(entry.description);
    if (!picture) return { ...item, thumbnails: [] };
    const { src, srcset, width, height } = picture;
    const eager = index < EAGER_THUMBNAILS;
    // The image type's parts, as a text's images have them (./markdown.js).
    const image = {
      src,
      srcset,
      width,
      height,
      // Empty: the title is written beside the thumbnail, inside the same
      // link, and a screen reader would say it twice.
      alt: "",
      loading: eager ? "eager" : "lazy",
      priority: index === 0 ? "high" : "auto",
      // A lazy one lets the browser measure its place (sizes="auto, …"); the
      // column is the place it takes at most (./css-words.js, columnFit).
      auto: eager ? "" : "auto, ",
      fit,
    };
    return {
      ...item,
      class: picture.class ?? null,
      style: picture.style ?? null,
      image,
      thumbnails: [{ image }],
    };
  }

  // One line of llms.txt: an entry's Markdown copy, which sits beside its
  // page (in the current language).
  const llmsLink = (entry) => ({
    title: localized(entry.title),
    url: `${base}${entry.url}.md`,
    summary: localized(entry.summary),
  });

  return { summary, listItem, llmsLink };
}

export { createPieces, SUMMARY_MAX };
