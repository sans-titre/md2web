/* markdown.js — Markdown → blocks: the Read half of a text, md2web's part.
 * It makes data and no HTML of the theme's: the page is written, bricks and
 * all, at Write (./text.js).
 *
 * The text is read by the shared reader (reader/, docs/reader.md): CommonMark,
 * the "::: name" fences, the {…} modifiers, refusing what is not declared.
 * What the reader hands back is what was written; this file makes of it what
 * md2web's pages need. A link to a page of the site is named from the top of
 * content/ and its ".md" dropped; a block of text or of pairs is given the
 * year of the page. An image alone on its line, or a video, is named by the
 * reader and left empty here: the file it names is found, cut and put under
 * /medias/ later, with every other image of the build, in one pass at the end
 * of Read (./content.js), each one's block then filled: { brick, values,
 * modifiers, href? }, the brick of its layout and what that brick is handed
 * (the image's parts, its modifiers, its caption). A group is { brick, values,
 * modifiers, links }, its values the images' and its links where each leads.
 *
 * ctx carries what resolves an image: the build (./build-context.js: the
 * site's paths, the widths, the kinds of the theme's bricks a text names, its
 * modifiers), sourceFolder and prefix; medias, the list this text adds what it
 * names to. How an image looks is the theme's call (theme/bricks/,
 * ./bricks.js), its modifiers included; the engine keeps only what no design
 * decides: the video facade, the alt, and which image loads first.
 */

import path from "node:path";
import { modifiers, plain, read } from "../../reader/index.js";
import { fail } from "./designer.js";
import { languages } from "./i18n.js";
import { prepareImage } from "./images.js";
import { refuse } from "./refusal.js";
import { isVideo, prepareVideo } from "./video.js";

// Whether "::: name" is a block of text or of pairs in the build's theme
// (./llms.js titles it in the Markdown copies). build: ./build-context.js.
const isBlock = (build, name) => ["block", "pairs"].includes(build.theme.layouts[name]?.kind);

function escapeAttr(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

// The text of a piece of HTML whose tags are gone, its characters as they are
// read: what escaped writes, undone.
const CHARACTERS = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"' };
const unescaped = (html) => html.replace(/&(?:amp|lt|gt|quot);/g, (one) => CHARACTERS[one]);

// The language a text is written in: the page's, or the first language's for
// an untranslated one.
const textLanguage = (ctx) => (ctx.untranslated || !ctx.lang ? languages()[0] : ctx.lang);

// Where a refusal points: the text's file, and what was written, searched in
// the text of its language. A text read from no file, as in the tests, is
// named by its prefix.
const where = (ctx, at) => ({ file: ctx.file ?? ctx.prefix, at, block: textLanguage(ctx) });

// A link of a text to a page of the site names it by its file's place in
// content/, from the top: /projects/night-lines, which is also its address
// in the first language (./pages.js makes it the page's in each language).
// A ".md" at the end is the file's name, taken off. A link with a scheme
// (https:, mailto:), to an #anchor, or to another host leads where it says.
// Any other is written from the page it is on (night-lines): it would lead
// elsewhere in each language, and is refused with the form it takes.
// → the href, as the page links it.
const SCHEME = /^[a-z][a-z\d+.-]*:/i;
function siteLink(href, ctx, at = href) {
  if (SCHEME.test(href) || href.startsWith("#") || href.startsWith("//")) return href;
  if (!href.startsWith("/")) {
    const folder = ctx.prefix.includes("/")
      ? ctx.prefix.slice(0, ctx.prefix.lastIndexOf("/") + 1)
      : "";
    refuse("link-relative", {
      ...where(ctx, at),
      href,
      example: `/${folder}${href.replace(/^\.\//, "").replace(/\.md(?=$|[#?])/, "")}`,
    });
  }
  return href.replace(/\.md(?=$|[#?])/, "");
}

// What the reader is given of this text: the theme's declaration of what a
// text may name, where a refusal points, what a link leads to, and the
// language whose typography it is set in.
const reading = (ctx) => ({
  declaration: ctx.build?.theme.declaration,
  lang: textLanguage(ctx),
  where: (at) => where(ctx, at),
  link: (href, at) => siteLink(href, ctx, at),
});

// Alt and caption do different jobs: the alt says what is seen, the caption
// what it is. A caption never stands in for the alt, or a screen reader reads
// the same sentence twice (the alt, then the <figcaption>). So the alt is the
// brackets. fallback: what else may stand in (a video's own title). An
// attribute holds plain text, so Markdown goes through the same reading and
// loses its tags.
/** @param {{ fallback?: string }} [options] */
function imageAlt(alt, ctx, options = {}) {
  const { fallback } = options;
  const text = alt.trim() || fallback;
  return text ? plain(text, reading(ctx)) : "";
}

// Every image left without alt, gathered across the whole build: site.js
// lists them all at once, then stops or goes on (site.json,
// "missingAlt"). The build keeps the list (./build-context.js).
function checkAlt(alt, src, ctx) {
  if (!alt) ctx.build.missingAlts.push({ ...where(ctx, src), src });
}

// The key of a master file on a given page, in the build's imageUrls
// (./build-context.js), read again by the Markdown copies (./llms.js).
const imageKey = (prefix, file) => `${prefix}\0${file}`;

// The parts of an image, as every brick is handed it ({{image.src}}): the
// image type (docs/bricks.md). lead: the image a page opens on, on screen at
// once, so fetched first (loading eager, priority high); every other one
// loads as it comes near (lazy, auto) and lets the browser measure the place
// it takes ({{image.auto}}: sizes="auto, …", which only a lazy image may
// ask). fit: the place it takes at most, the column the CSS names
// (./css-words.js, columnFit), for an eager one and a browser that cannot
// measure. width and height are always there: the anti-CLS box.
function imageParts(info, alt, lead, fit) {
  return {
    src: info.src,
    srcset: info.srcset,
    width: info.width,
    height: info.height,
    alt: escapeAttr(alt),
    loading: lead ? "eager" : "lazy",
    priority: lead ? "high" : "auto",
    auto: lead ? "" : "auto, ",
    fit,
  };
}

// What a layout template is filled with, for one image or video: the image,
// and what the text says around it, its modifiers, its caption. Values, null
// when there is none (./template.js): the classes, words apart, empty for
// none; the values' style; the caption's text.
function imageValues(info, { alt, classes, style, caption, lead, fit }) {
  return {
    image: imageParts(info, alt, lead, fit),
    class: classes.join(" "),
    style,
    caption: caption || null,
    video: null,
  };
}

// The theme's layout of that name, which must exist: → its name. why: what
// asks for it.
function layoutOf(name, ctx, why) {
  if (!ctx.build.theme.layouts[name]) fail("theme-layout-missing", { file: ctx.prefix, name, why });
  return name;
}

// The modifiers among an image's classes: those the theme's bricks declare,
// whose CSS the page carries. A word only its CSS names is a class and no
// brick.
const declaredIn = (classes, ctx) =>
  classes.filter((name) => Object.hasOwn(ctx.build.theme.modifiers, name));

// One image the reader read, resolved: the brick it is laid out with, the
// values that brick is handed (the image, its modifiers, its caption; a
// video's two more), the modifiers it uses and the link it leads to, if it is
// one. → { brick, values, modifiers, href }. inGroup: it is one of a group's,
// laid out by the group's own piece; group: that group's brick, which takes a
// video if its piece names one. A video address in place of a file: the
// video's facade (./video.js, theme/bricks/video/video.html), its preview
// linking to the video until the theme's script swaps in the player. An
// image's video is null, for a group's piece to tell one from the other
// ({{#video}}, ./template.js).
function resolveImage({ image, lead, inGroup }, ctx, group = "") {
  const { alt, src, srcRaw, caption, href, mods } = image;
  const here = where(ctx, srcRaw);
  if (isVideo(src)) {
    if (inGroup && !ctx.build.theme.layouts[group]?.videos)
      refuse("video-in-group", { ...here, src, group });
    if (href) refuse("video-link", { ...here, src });
    const { classes, style } = modifiers(mods, ctx.build.theme.declaration, here, "video");
    const video = prepareVideo(ctx.build, { url: src, prefix: ctx.prefix, where: here });
    return {
      brick: layoutOf("video", ctx, `the text has a video (${src})`),
      values: {
        ...imageValues(video.image, {
          alt: imageAlt(alt, ctx, { fallback: video.name }),
          classes,
          style,
          caption,
          lead,
          fit: ctx.build.theme.fit,
        }),
        video: { href: escapeAttr(src), embed: escapeAttr(video.embed) },
      },
      modifiers: declaredIn(classes, ctx),
    };
  }
  const { layout, classes, style } = modifiers(mods, ctx.build.theme.declaration, here, "image");
  if (layout && inGroup) refuse("image-layout-in-group", { ...here, layout });
  const info = prepareImage(ctx.build, {
    folder: ctx.sourceFolder,
    src,
    prefix: ctx.prefix,
    where: here,
  });
  ctx.build.imageUrls.set(imageKey(ctx.prefix, path.resolve(ctx.sourceFolder, src)), info.src);
  const text = imageAlt(alt, ctx);
  checkAlt(text, src, ctx);
  return {
    brick: inGroup ? null : layoutOf(layout || "image", ctx, "an image is laid out with it"),
    values: imageValues(info, {
      alt: text,
      classes,
      style,
      caption,
      lead,
      fit: ctx.build.theme.fit,
    }),
    modifiers: declaredIn(classes, ctx),
    href,
  };
}

// What the text names, still to prepare: each image and video is added to the
// text's list, ctx.medias, as { file, run }: the file it is read from, and
// what fills its block once its file is found (./content.js runs them all,
// every refusal told at once).
function listed(ctx, run) {
  ctx.medias.push({ file: ctx.file ?? ctx.prefix, run });
}

// An image alone on its line: a block of its layout's brick, and the
// modifiers it uses, whose CSS its page carries (./text.js). Empty until its
// image is prepared.
function figure(item, ctx) {
  /** @type {Record<string, any>} */
  const block = {};
  listed(ctx, () => {
    const { brick, values, modifiers: used, href } = resolveImage(item, ctx);
    Object.assign(block, { brick, values, modifiers: used, ...(href && { href }) });
  });
  return block;
}

// A group: a brick with its images and videos, and where each leads, each
// filled as its own image is prepared, so that every one that cannot be is
// told.
function group({ brick, images, values, modifiers: own }, ctx) {
  const block = {
    brick,
    values: { images: new Array(images.length), ...values },
    modifiers: own,
    links: new Array(images.length),
  };
  const used = new Array(images.length);
  for (const [k, item] of images.entries()) {
    listed(ctx, () => {
      const resolved = resolveImage(item, ctx, brick);
      block.values.images[k] = resolved.values;
      block.links[k] = resolved.href;
      // A video brings the video brick's CSS and script to the page.
      used[k] = [...resolved.modifiers, ...(resolved.values.video ? [resolved.brick] : [])];
      block.modifiers = [...new Set([...own, ...used.flat()])];
    });
  }
  return block;
}

// A block of text or of pairs, with the year of the page its bricks are handed.
function withYear({ values: { class: classes, style, ...content }, ...block }, ctx) {
  return { ...block, values: { ...content, year: ctx.year ?? null, class: classes, style } };
}

// A block of Markdown, "::: hours" with no brick of that name: the engine's
// block brick, handed the word and the blocks between the fences, each made as
// the text's own are. It uses no CSS of its own: the word is the class a
// theme's CSS dresses.
/** @param {{ brick: string, blocks: any[] }} box @param {Record<string, any>} ctx */
function box({ brick: name, blocks }, ctx) {
  return {
    brick: "block",
    values: { name },
    blocks: blocks.map((block) => made(block, ctx)),
    modifiers: [],
  };
}

// What the reader read, made into what the build needs: an image or a group
// still to prepare, a block of Markdown, a block of text with the year.
function made(block, ctx) {
  if (block.html !== undefined) return block;
  if (block.image) return figure(block, ctx);
  if (block.images) return group(block, ctx);
  if (block.blocks) return box(block, ctx);
  return withYear(block, ctx);
}

// A text, piece by piece: what CommonMark reads, a group, a block of text.
// → its blocks, in order; a language's text is its own list of them.
/** @param {string} text @param {Record<string, any>} ctx @returns {Record<string, any>[]} */
function markdown(text, ctx) {
  return read(text, reading(ctx)).map((block) => made(block, ctx));
}

export { escapeAttr, imageKey, isBlock, markdown, unescaped };
