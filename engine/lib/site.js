/*
 * site.js — one build, as a site's build.js drives it. Four steps, always in
 * this order; a call made at the wrong step stops the build.
 *
 *   1. Prepare   prepare()                 empty public/, read site.json, load the theme
 *                                          (./config.js, ./theme.js)
 *   2. Read      read()                    the site's words (content/site.md), the
 *                                          texts and their images, as
 *                                          theme/theme.json says what makes a
 *                                          page (./tree.js, ./content.js, ./source.js)
 *   3. Write     write(computed?)          the pages, in every language, then the files
 *                                          that are not pages, and the table of addresses
 *                                          the preview reads (./tree.js, ./pages.js,
 *                                          ./pieces.js, ./site-files.js); computed: the
 *                                          site's own values, by brick (./computed.js)
 *   4. Verify    verify()                  public/ as a whole: weight, links, summary
 *                                          (./verify.js)
 *
 * This file only joins those modules and keeps the order.
 */

import fs from "node:fs";
import { createBuildContext } from "./build-context.js";
import { createComputed } from "./computed.js";
import { firstLanguage, readConfig } from "./config.js";
import { createContent, reportMissingAlts, reportUnsent } from "./content.js";
import { fail } from "./designer.js";
import { structuredData } from "./jsonld.js";
import { pageMarkdown } from "./llms.js";
import { oneBuild } from "./one-build.js";
import { writeFiles, writeRoutes } from "./output.js";
import { createPages } from "./pages.js";
import { sitePaths } from "./paths.js";
import { createPieces } from "./pieces.js";
import { namesFrom, speak } from "./refusal.js";
import { siteFiles } from "./site-files.js";
import { tellAs } from "./tell.js";
import { loadTheme } from "./theme.js";
import { readTree, writeTree } from "./tree.js";
import { verify } from "./verify.js";

/* ─── 1. Prepare ─────────────────────────────────────────── */

// root: the site's folder, the one the build runs from by default; every
// path of the build is found from it (./paths.js). The fonts and the image
// widths are the theme's: theme/theme.json (./theme-settings.js). send: the
// site is built to be sent, which build.js is told by "--send" on its command
// line (./action.js): a translation missing is refused, the drafts left out.
// Built otherwise (a preview, make build), they are listed. json: what it
// tells, as JSON lines, "--json" on its command line too (./tell.js).
function prepare({
  root = process.cwd(),
  send = process.argv.includes("--send"),
  json = process.argv.includes("--json"),
} = {}) {
  tellAs({ json });
  const paths = sitePaths(root);
  const { OUTPUT } = paths;
  speak(firstLanguage(paths));
  oneBuild(paths);
  // public/ is emptied BEFORE reading content: reading already converts images
  // and writes into public/medias/ (see images.js), so it must not be wiped
  // afterwards.
  fs.rmSync(OUTPUT, { recursive: true, force: true });
  fs.mkdirSync(OUTPUT, { recursive: true });

  namesFrom(paths.ROOT);
  const config = readConfig(paths);
  const theme = loadTheme(paths);
  // What every text read from here on is given (./build-context.js).
  const build = createBuildContext({
    paths,
    imageWidths: theme.settings.imageWidths,
    layouts: theme.imageLayouts,
    modifiers: theme.modifiers,
    words: theme.words,
    fit: theme.fit,
    send,
  });
  const pieces = createPieces({ base: config.base, fit: theme.fit });
  const content = createContent({
    build,
    base: config.base,
    summary: pieces.summary,
    fieldsOf: theme.fields,
    themeWords: Object.keys(theme.settings.words),
  });
  const pages = createPages({ paths, config, theme, send });

  let step = "Read";
  // What read() read, for write().
  /** @type {ReturnType<typeof readTree> | null} */
  let tree = null;
  // The client's "navigation" and "footerNavigation": { key: names }.
  let lists = {};
  // Stops the build when a call comes at the wrong step.
  function at(expected, call) {
    if (step !== expected) fail("build-step-order", { call, expected, step });
  }

  // A page as Markdown, a function of the language (./llms.js).
  const markdownOf = (entry) => (lang) => pageMarkdown(entry, content.markdownContext, lang);
  const schema = structuredData({ site: config.site, base: config.base });

  return {
    /* ─── 2. Read ──────────────────────────────────────────── */

    // Every file and folder theme.json names, read; every image with it, so
    // the ones without alt are listed now, before any page.
    read() {
      at("Read", "read");
      // The client's words join the designer's settings: config.site is
      // both from here on, for the pages and the structured data; the
      // theme's words they replace go to the bricks.
      const words = content.siteWords();
      Object.assign(config.site, words.site);
      theme.useWords(words.theme);
      lists = words.navigation;
      tree = readTree({ content, theme, paths, lists });
      reportMissingAlts(build, config.altMode, content.refused);
      reportUnsent(build);
      step = "Write";
    },

    /* ─── 3. Write ─────────────────────────────────────────── */

    // Every page of what read() read, then the files that are not pages: the
    // pages are put on disk, each link made to lead to its page in the page's
    // language, then the sitemap lists them. functions: the values the site
    // computes, brick → (values, page, lang) => ({ key: value }), for the
    // fields its bricks declare "computed" (./computed.js).
    write(functions = {}) {
      at("Write", "write");
      const { frame, home, notFound } = theme.settings;
      const bricks = [
        home,
        ...Object.values(theme.settings.pages).flatMap((made) =>
          made.brick ? [made.brick] : [made.list, made.entry],
        ),
        frame,
        ...(notFound ? [notFound] : []),
      ];
      const computed = createComputed(functions, bricks, theme.fields);
      const llms = writeTree(tree, {
        pages,
        theme,
        config,
        schema,
        pieces,
        markdownOf,
        computed,
        lists,
      });
      const pageFiles = pages.finish();
      const { files, routes } = siteFiles({
        paths,
        config,
        theme,
        indexedUrls: pages.accounts.indexedUrls,
        pages: pages.registry,
        link: pages.link,
        llms,
      });
      writeFiles(paths.OUTPUT, [...pageFiles, ...files]);
      writeRoutes(paths.ROUTES, routes);
      step = "Verify";
    },

    /* ─── 4. Verify ────────────────────────────────────────── */

    verify() {
      at("Verify", "verify");
      verify(pages.accounts, config.weightLimit, paths, build.drafts);
      step = "done";
    },
  };
}

export { prepare };
