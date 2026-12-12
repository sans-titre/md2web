/* site-files.js — the files that are not pages, made once the last page is:
 * favicon, share card, llms.txt, sitemap, robots.txt, .htaccess, handed back
 * to be written (./output.js), with the table of addresses the .htaccess is
 * rendered from, which the preview reads (./routes.js). Step 3, Write (./site.js).
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readText } from "./files.js";
import { htaccess } from "./htaccess.js";
import { inLanguage, languageName, textIn } from "./i18n.js";
import { llmsTxt } from "./llms.js";
import { HTACCESS } from "./paths.js";
import { say } from "./refusal.js";
import { robotsTxt } from "./robots.js";
import { routes } from "./routes.js";
import { note } from "./tell.js";

// config: ./config.js. theme: ./theme.js. indexedUrls: the pages a search
// result may point to, pages: all of them (./pages.js). link: what makes a link lead to a page in
// a language (./pages.js). llms: (lang) => { intro, sections }, what llms.txt
// says and lists in that language.
// → { files: the files to write under public/ (./output.js), routes: the table
// of addresses, which goes beside them, not in public/: a send would put it
// online (./output.js writeRoutes) }.
/** @returns {{ files: import("./output.js").OutputFile[], routes: import("./routes.js").Routes }} */
function siteFiles({ paths, config, theme, indexedUrls, pages, link, llms }) {
  const { FAVICON, SHARE_CARD } = paths;
  const { site, base, languages, defaultLanguage } = config;
  /** @type {import("./output.js").OutputFile[]} */
  const files = [];

  // What vips renders goes to a file: rendered in a folder of its own, then
  // handed back with the rest. Kept in the cache under a hash of its source
  // and of how it is rendered, as the images are (./images.js): rendering
  // again what did not change is a good part of a rebuild otherwise.
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-site-files-"));
  const cache = path.join(paths.CACHE, "site-files");
  /** @param {string} tool @param {string} source @param {(to: string) => string[]} args @param {string} name */
  const rendered = (tool, source, args, name) => {
    const key = crypto
      .createHash("sha1")
      .update(fs.readFileSync(source))
      .update("\0")
      .update([tool, ...args("")].join(" "))
      .digest("hex")
      .slice(0, 16);
    const cached = path.join(cache, `${key}${path.extname(name)}`);
    if (!fs.existsSync(cached)) {
      const to = path.join(work, name);
      execFileSync(tool, args(to), { stdio: ["ignore", "ignore", "pipe"] });
      fs.mkdirSync(cache, { recursive: true });
      fs.copyFileSync(to, cached);
    }
    return fs.readFileSync(cached);
  };
  try {
    // favicon.svg is theme-aware; the 32px PNG is for Safari < 26 and anything
    // that cannot read an SVG. The head (./document.js) links both.
    files.push({ file: "favicon.svg", bytes: fs.readFileSync(FAVICON) });
    files.push({
      file: "favicon.png",
      bytes: rendered(
        "vipsthumbnail",
        FAVICON,
        (to) => [FAVICON, "--size", "32x", "-o", to],
        "favicon.png",
      ),
    });
    note("  ✓ favicon.svg + favicon.png");

    // flatten drops the alpha librsvg always adds: measured opaque, and some
    // platforms composite a transparent card their own way. PNG and not AVIF —
    // a card a scraper cannot decode is a card it does not show.
    files.push({
      file: "share-card.png",
      bytes: rendered("vips", SHARE_CARD, (to) => ["flatten", SHARE_CARD, to], "share-card.png"),
    });
    note(`  ✓ share-card.png (${theme.share.width}×${theme.share.height})`);
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }

  // For language models: every page that has a Markdown copy, under the
  // section it belongs to. One per language, the default one's at the root;
  // each names the others'.
  const llmsFile = (lang) => (lang === defaultLanguage ? "llms.txt" : `${lang}/llms.txt`);
  for (const lang of languages) {
    const text = inLanguage(lang, () => {
      const { intro, sections } = llms(lang);
      return llmsTxt({
        title: textIn(site.title, lang),
        description: textIn(config.site.description, lang),
        intro,
        languages: languages
          .filter((other) => other !== lang)
          .map((other) => ({ name: languageName(other), url: `${base}/${llmsFile(other)}` })),
        sections,
      });
    });
    files.push({ file: llmsFile(lang), bytes: link(text, lang) });
  }
  note(`  ✓ llms.txt (${languages.map(llmsFile).join(", ")})`);

  // For crawlers. No <lastmod>: every build rewrites every page, so a date
  // would announce changes that never happened.
  const sitemap = indexedUrls.map((url) => `  <url><loc>${base}${url}</loc></url>`).join("\n");
  files.push({
    file: "sitemap.xml",
    bytes:
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`,
  });
  files.push({
    file: "robots.txt",
    bytes: robotsTxt({ base, allowAiTraining: site.allowAiTraining !== false }),
  });
  note(`  ✓ ${say("built-sitemap", { count: indexedUrls.length })}`);

  // The server side of the URL contract. It has to be IN public/: a send
  // puts there what public/ holds, so leaving it out would leave the host
  // without it, and every URL down. Rendered from the table the preview reads.
  const { hostname } = new URL(base);
  const table = routes({ hostname, pages, languages, defaultLanguage });
  files.push({
    file: ".htaccess",
    bytes: htaccess({ template: readText(HTACCESS), routes: table }),
  });
  note("  ✓ .htaccess");
  return { files, routes: table };
}

export { siteFiles };
