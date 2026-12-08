/*
 * engine/lib/summary.js — writes summary.md: the line every page says about
 * itself, read back out of public/ rather than recomputed, so the file holds
 * what actually ships. Gitignored, and deliberately not in public/, which is
 * what a send puts online.
 *
 * Usage: md2web check --summary (./validate.js), which make summary calls
 */

import fs from "node:fs";
import path from "node:path";
import { SUMMARY_MAX } from "./pieces.js";
import { fileUrl } from "./urls.js";

/* ─── Reading the built pages ────────────────────────────── */

function htmlFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...htmlFiles(full));
    else if (entry.name.endsWith(".html")) files.push(full);
  }
  return files;
}

const meta = (html, name) => {
  const m = html.match(new RegExp(`<meta (?:name|property)="${name}" content="([^"]*)"`));
  return m ? m[1] : "";
};

// Used to find the summary back in the body, and see what follows it.
// A <template> is inert, not part of the text: out, as the build's summary does.
const bodyText = (html) =>
  (html.match(/<main>([\s\S]*?)<\/main>/) || [undefined, ""])[1]
    .replace(/<template\b[\s\S]*?<\/template>/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();

// Attributes are escaped on the way out; undo it to compare with the body.
const unescapeAttr = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");

/* ─── Judging one summary ────────────────────────────────── */

function remarks(text, body) {
  // The ellipsis is not in the body: look the sentence up without it, or every
  // truncated page looks like it has no body at all.
  const truncated = text.endsWith("…");
  const sentence = truncated ? text.slice(0, -1) : text;
  const found = body.indexOf(sentence);
  if (found === -1) {
    // Not from this page: it is the site's own, content/site.md's.
    return [
      { level: "info", note: "content/site.md's description (this page has no body of its own)" },
    ];
  }
  // Only facts about what shipped. Whether a sentence is any good is not this
  // tool's call.
  const out = [];
  if (truncated) {
    out.push({
      level: "warn",
      note: `the opening sentence runs past ${SUMMARY_MAX} characters and is cut here — shorten it`,
    });
  } else {
    // Cut short by an abbreviation: the body carries on in lower case and the
    // last word is short or carries a digit ("etc.", "n°1."). Four characters,
    // so "à Nice." closing a real sentence is not mistaken for one.
    const after = body.slice(found + sentence.length).trim();
    const last = text.split(/\s+/).pop();
    if (after && /^[a-zà-öø-ÿ]/.test(after) && (last.length <= 4 || /\d/.test(last))) {
      out.push({
        level: "warn",
        note: `cut short at "${last}" — read as an ending, the sentence goes on: "${after.slice(0, 40)}…"`,
      });
    }
  }
  return out;
}

/* ─── Report ─────────────────────────────────────────────── */

// summary.md written from the built pages of the site `paths` names (./paths.js).
// Never fails: a tool to write against, not a gate. → how many pages it read,
// how many of them it flags, and the file.
/** @param {{ ROOT: string, OUTPUT: string }} paths @returns {{ count: number, flagged: number, file: string }} */
function summarize({ ROOT, OUTPUT }) {
  const pages = htmlFiles(OUTPUT)
    .map((file) => {
      const html = fs.readFileSync(file, "utf8");
      const text = unescapeAttr(meta(html, "description"));
      return {
        url: fileUrl(path.relative(OUTPUT, file)),
        text,
        body: bodyText(html),
        noindex: /name="robots"/.test(html),
      };
    })
    .sort((a, b) => a.url.localeCompare(b.url));

  // The fallback pages share content/site.md's on purpose; counted once here.
  const seen = new Map();
  for (const p of pages) seen.set(p.text, (seen.get(p.text) || 0) + 1);

  // Markdown so an editor colours and outlines it with nothing to configure.
  // Flagged pages carry the mark in their heading, so the outline alone shows
  // what needs a look.
  const pageBlocks = [];
  let warnings = 0;

  for (const page of pages) {
    const notes = remarks(page.text, page.body);
    if (page.noindex) notes.push({ level: "info", note: "noindex — never a search result" });
    if (seen.get(page.text) > 1 && !notes.some((n) => n.note.startsWith("content/site.md"))) {
      notes.push({ level: "warn", note: `identical to ${seen.get(page.text) - 1} other page(s)` });
    }
    const flagged = notes.some((n) => n.level === "warn");
    if (flagged) warnings += 1;

    const block = [
      `## \`${page.url}\`${flagged ? " ⚠" : ""}`,
      "",
      `> ${page.text}`,
      "",
      `- ${page.text.length} characters`,
    ];
    for (const { level, note } of notes) {
      block.push(level === "warn" ? `- ⚠ **${note}**` : `- ${note}`);
    }
    pageBlocks.push(block.join("\n"));
  }

  const tally = warnings
    ? `**${pages.length} pages, ${warnings} to look at.**`
    : `**${pages.length} pages, nothing to flag.**`;

  // One block, so every block joins the same way without doubling a blank line.
  const header = [
    "# Page summaries",
    "",
    "What each page says about itself: the bytes `public/` ships, as",
    '`<meta name="description">` and `og:description`.',
    "",
    tally,
    "",
    `*Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")}.*`,
  ].join("\n");

  const report = [header, ...pageBlocks].join("\n\n");

  const file = path.join(ROOT, "summary.md");
  fs.writeFileSync(file, `${report}\n`);
  return { count: pages.length, flagged: warnings, file };
}

export { summarize };
