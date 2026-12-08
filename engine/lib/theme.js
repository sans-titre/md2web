/* theme.js — theme/, loaded once: its theme.json (./theme-settings.js), if
 * it has one, its fonts copied into public/ under hashed names, then the
 * bricks (./bricks.js), the engine's and the theme's own (theme/bricks/):
 * their HTML, and the CSS and JS each brings to the pages that use it, which
 * point at those names.
 *
 * The bricks are written for every language at once, the theme's words named
 * ({{words.projects}}, theme.json) or each language in an element of its own
 * (<span lang="de">…</span>, see forLanguage in ./i18n.js), and read for the
 * language a page is written in.
 */

import fs from "node:fs";
import { loadBricks } from "./bricks.js";
import { columnFit, cssWords, sheetTexts } from "./css-words.js";
import { fail } from "./designer.js";
import { readText } from "./files.js";
import { copyFonts, declaredFonts, rewriteSheet } from "./fonts.js";
import { say } from "./refusal.js";
import { stripCss } from "./strip.js";
import { note } from "./tell.js";
import { MissingValue, render } from "./template.js";
import { checkLinks, readSettings } from "./theme-settings.js";

// The words the engine's own bricks write: its 404's, in the site's first
// language, or English when the engine has no catalog for it
// (engine/messages/).
const engineWords = () => ({ pageMissing: say("page-missing"), backHome: say("back-home") });

// paths: the site's (./paths.js).
function loadTheme(paths) {
  const { OUTPUT, FONTS, SHARE_CARD, FAVICON, STYLE } = paths;
  const settings = readSettings(paths);
  // Before the bricks: they reference the fonts, and it is the hashed URLs
  // they have to carry.
  const fontUrls = copyFonts(FONTS, OUTPUT);
  note(`  ✓ fonts/ (${fontUrls.size} files, content-addressed)`);

  const bricks = loadBricks(paths, fontUrls, settings.frame, settings.words, engineWords());
  // Every brick the pages name is there.
  const named = Object.values(settings.pages).flatMap((made) =>
    made.brick ? [made.brick] : [made.list, made.entry],
  );
  const used = [
    settings.frame,
    settings.home,
    ...named,
    ...(settings.notFound ? [settings.notFound] : []),
  ];
  for (const name of used) {
    if (!bricks.hasBrick(name)) fail("theme-page-brick-missing", { name });
  }
  bricks.checkWords(used);
  checkLinks(settings.pages, bricks.fields);

  // The designer's sheet, theme/style.css, if the theme has one: carried by
  // every page after every brick's CSS, so that it changes any brick without
  // touching its folder, and nothing comes after it. A brick's CSS is its
  // look as it is shared; this sheet is the site's own
  // (docs/designer-workflow.md, 1).
  const style = fs.existsSync(STYLE)
    ? rewriteSheet(stripCss(readText(STYLE)), fontUrls, "theme/style.css")
    : "";

  // The words a text may write beyond the bricks' own: the classes the
  // theme's CSS names, in its sheet (and what it @imports from the theme),
  // and in its bricks' (./css-words.js).
  const sheets = [...sheetTexts(STYLE, paths.THEME), ...bricks.sheets()];
  const words = cssWords(sheets);
  // The place an image takes at most, read from the column the CSS names.
  const fit = columnFit(sheets);

  // The share card and the icon, which every page names: a theme has both.
  if (!fs.existsSync(SHARE_CARD)) fail("theme-share-card-missing");
  if (!fs.existsSync(FAVICON)) fail("theme-favicon-missing");
  // Read from share-card.svg rather than restated, so the announced size and the
  // raster rendered at the end cannot drift apart.
  const size = readText(SHARE_CARD).match(/width="(\d+)"\s+height="(\d+)"/);
  if (!size) fail("theme-share-card-size");
  const [, width, height] = size;

  return {
    settings,
    brick: bricks.brick,
    // The theme's words the client replaces (content/site.md), from the Read
    // step on.
    useWords: bricks.useWords,
    hasBrick: bricks.hasBrick,
    // Whether the engine's own brick makes a page, which then has no class of
    // the brick's name on its <body> (./document.js).
    isEngine: bricks.isEngine,
    // The brick name, written with values, its pieces put in: a {{key}} it
    // or a piece is given no value for is told with the piece's file.
    /** @param {string} name @param {Record<string, any>} values */
    render(name, values) {
      try {
        return render(bricks.brick(name), values, bricks.brick);
      } catch (error) {
        if (!(error instanceof MissingValue)) throw error;
        return fail("theme-no-value", {
          file: bricks.labelOf(error.piece ?? name),
          key: error.key,
          known: error.known.join(", "),
        });
      }
    },
    imageLayouts: bricks.imageLayouts,
    modifiers: bricks.modifiers,
    // The classes the CSS names, which a text may write too.
    words,
    // The sizes of an image of a text or a list ({{image.fit}}).
    fit,
    fields: bricks.fields,
    // CSS and JS inlined into every page: no blocking request on first render,
    // the page paints from its HTML response alone. The CSS is the theme's
    // alone, modifiers included. The engine has no JS: a page is read
    // without any. The script is written here, at the left edge as the
    // files have it, so the document puts it at the left edge too
    // (./document.js).
    // uses: the bricks the page is made of.
    // fonts: those the page's CSS declares with a @font-face, at their
    // hashed addresses, which the document's head preloads: a font is said
    // where CSS says it, and nowhere else.
    assets(uses) {
      const { css, js } = bricks.assets(uses);
      const styles = css + style;
      return {
        styles,
        script: js ? `  <script>\n${js}\n  </script>` : "",
        fonts: declaredFonts(styles).map((href) => ({ href })),
      };
    },
    // The site's own card, for the pages with no picture of their own.
    share: { url: "/share-card.png", width, height, type: "image/png" },
  };
}

export { loadTheme };
