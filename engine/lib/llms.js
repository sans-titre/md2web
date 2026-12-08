/* llms.js — the site as Markdown, for the readers that are not browsers.
 *
 * Every page with a text of its own is also served as Markdown beside it
 * (/de/werke/nachtzug → /de/werke/nachtzug.md), in its language: its source,
 * cleaned of what only this generator reads (frontmatter, image modifiers and
 * groups, local file names), every link and image made absolute. llms.txt, at
 * the root, lists them in the site's default language, in the format proposed
 * at https://llmstxt.org; each other language has its own, /de/llms.txt, and
 * every one links to the others.
 */

import path from "node:path";
import { FENCE_LINE, outsideCode, QUOTED, unquote } from "../../reader/index.js";
import { languages, splitLanguages, textIn } from "./i18n.js";
import { imageKey, isBlock } from "./markdown.js";
import { isVideo } from "./video.js";

// An image of the text, as ./markdown.js reads it: its caption in any of its
// quotes, its {…} glued or after a space.
const IMAGE = new RegExp(
  String.raw`!\[([^\]]*)\]\(([^)\s]+)(?:\s+(${QUOTED}))?\)(?:[ \t]*\{[^}]*\})?`,
  "g",
);
const INTERNAL_LINK = /\]\((\/[^)\s]*)\)/g;
// A "::: name" … ":::" of the text, maybe with its modifiers ("::: name
// {wide}"), the lines between and the closing fence.
const FENCED = /^:::[ \t]*([\w-]+)[ \t]*(?:\{[^}]*\})?[ \t]*\n([\s\S]*?)^:::[ \t]*$/gm;

// body: the Markdown after the frontmatter; folder and prefix say where its
// images were read and published (./content.js); build: what the build
// gathered, its theme's blocks and its images' URLs (./build-context.js). lang: the language it is
// read in; a language the text has no block for reads the first's.
function cleanBody(body, { folder, prefix, base, build, lang }) {
  const parts = splitLanguages(body, prefix);
  // A code block is shown as written: what the page shows as an example
  // stays one (reader/code-fences.js).
  const clean = (text) => outsideCode(text.trim(), cleanRun).trim();
  const cleanRun = (text) =>
    text
      // A block of text is a list under its name ("::: credits" → "##
      // Credits", then a "- " per line): its lines are apart on the page,
      // and run together into one paragraph without it. A group's fences say
      // how the page lays its images out: not for a reader, they go.
      .replace(FENCED, (block, name, lines) =>
        isBlock(build, name)
          ? `## ${name[0].toUpperCase()}${name.slice(1)}\n\n${lines
              .split("\n")
              .map((line) => line.trim())
              .filter(Boolean)
              .map((line) => `- ${line}`)
              .join("\n")}\n`
          : block,
      )
      .replace(FENCE_LINE, "")
      .replace(IMAGE, (_m, alt, src, quoted) => {
        const caption = quoted && unquote(quoted);
        if (isVideo(src)) return `[▶ ${caption || alt || src}](${src})`;
        const url = build.imageUrls.get(imageKey(prefix, path.resolve(folder, src)));
        if (!url) throw new Error(`${prefix}: no published image for ${src} in its Markdown copy`);
        // In straight quotes, the copy's reader being CommonMark: one inside
        // is escaped.
        const title = caption ? ` "${caption.replace(/"/g, '\\"')}"` : "";
        return `![${alt}](${base}${url}${title})`;
      })
      .replace(INTERNAL_LINK, (_m, url) => `](${base}${url})`);
  return clean(parts[lang]?.trim() ? parts[lang] : parts[languages()[0]]);
}

// One page in a language: its title, its year and address, then its text.
function pageMarkdown(entry, context, lang) {
  const facts = [entry.year, `${context.base}${entry.url}`].filter(Boolean).join(" · ");
  return `# ${textIn(entry.title, lang)}\n\n${facts}\n\n${cleanBody(entry.body, { ...context, folder: entry.folder, prefix: entry.prefix, lang })}\n`;
}

// sections: [{ title, links: [{ title, url, summary }] }], urls absolute.
// languages: the other languages' llms.txt, [{ name, url }], each named in
// itself, none on a site of one language.
function llmsTxt({ title, description, intro, languages: others, sections }) {
  const blocks = sections
    .filter((s) => s.links.length)
    .map(
      (s) =>
        `## ${s.title}\n\n${s.links
          .map((l) => `- [${l.title}](${l.url})${l.summary ? `: ${l.summary}` : ""}`)
          .join("\n")}`,
    );
  const elsewhere = others.map((l) => `- [${l.name}](${l.url})`).join("\n");
  return `${[`# ${title}`, `> ${description}`, intro, elsewhere, ...blocks].filter(Boolean).join("\n\n")}\n`;
}

export { llmsTxt, pageMarkdown };
