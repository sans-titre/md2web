/* build-context.js — what one build hands to every text it reads, made once at
 * Prepare (./site.js) and passed down rather than set in the modules: the
 * site's paths, the widths its images are cut to, the theme's part in a text,
 * whether it is built to be sent or previewed, and what the build gathers
 * while it reads (the URL of each image, the images without alt, the
 * translations missing, the drafts). */

import { declare } from "./css-words.js";
import { fail } from "./designer.js";

/**
 * @typedef {{ file: string, lang: string, field: string }} MissingTranslation
 * @typedef {{ file: string, address: string }} Draft
 * @typedef {{
 *   paths: import("./paths.js").SitePaths,
 *   send: boolean,
 *   widths: number[],
 *   theme: Declaration & { declaration: Declaration, fit: string },
 *   imageUrls: Map<string, string>,
 *   missingAlts: { file: string, at: string, block: string, src: string }[],
 *   missingTranslations: MissingTranslation[],
 *   drafts: Draft[],
 *   draftsRefused: { file: string, error: import("./refusal.js").Refusal }[],
 * }} BuildContext
 */

/** @typedef {{ on: string[], value?: string, layout: boolean }} Modifier */
/** @typedef {{ layouts: Record<string, { kind: string, videos?: boolean }>, modifiers: Record<string, Modifier> }} Declaration */

// paths: the site's (./paths.js). layouts: the theme's bricks a text names, of
// which Read needs the kind; modifiers: its modifiers, where each applies
// (./bricks.js); words: the classes its CSS names, which a text may write too
// (./css-words.js), the reader being handed them beside the bricks as the
// theme's declaration; imageWidths, from its theme.json (./theme-settings.js).
// send: built to be sent, which refuses what a preview only lists (a
// translation missing) and leaves the drafts out.
/**
 * @param {{ paths: import("./paths.js").SitePaths, imageWidths: number[], layouts: Record<string, { kind: string, videos?: boolean }>, modifiers?: Record<string, Modifier>, words?: string[], fit?: string, send?: boolean }} options
 * @returns {BuildContext}
 */
function createBuildContext({
  paths,
  imageWidths,
  layouts,
  modifiers = {},
  words = [],
  fit = "100vw",
  send = false,
}) {
  const ok =
    Array.isArray(imageWidths) &&
    imageWidths.length &&
    imageWidths.every(
      (w, i) => Number.isInteger(w) && w > 0 && (i === 0 || w > imageWidths[i - 1]),
    );
  if (!ok) fail("theme-image-widths");
  return {
    paths,
    send,
    widths: imageWidths,
    theme: { layouts, modifiers, declaration: declare({ layouts, modifiers }, words), fit },
    // Master file, on a given page → the URL it ships at there, for the
    // Markdown copies (./llms.js). Per page: each page has its own copy
    // (/medias/<prefix>/).
    imageUrls: new Map(),
    // Every image read without alt: { file, at, block, src }, where it is
    // (./refusal.js, place) and its file, listed all at once at the end of the
    // Read step (./content.js).
    missingAlts: [],
    // A text or a field a language of the site has no version of, told at
    // the end of the Read step (./content.js): refused for a send, listed
    // for a preview.
    missingTranslations: [],
    // The entries written as drafts ("_" before their file's name), with the
    // address a text would link them by: built and listed in a preview,
    // left out of a send, where a link to one is refused (./links.js).
    drafts: [],
    // A draft a preview refused: left out of it, told as a warning.
    draftsRefused: [],
  };
}

export { createBuildContext };
