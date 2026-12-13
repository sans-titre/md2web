/* validate.js — the built pages checked by the W3C's own validator, vnu, what
 * whoever writes the site asks for with "check" (`make validate` today): every
 * page of public/, errors only. It reads the built site, so the build comes
 * first. vnu is a tool of the machine, found on PATH (./tools.js): the CLI
 * starts no Docker, the build image carries it.
 *
 * vnu tells its errors as JSON, on stderr; each becomes one line of the
 * refusal "html-invalid", the page, the line and what the validator says in
 * its own words (English, which is the validator's, not the engine's). A site
 * that writes CSS the validator does not know yet leaves those messages out
 * with "w3cIgnore" in its site.json: a regular expression found in a
 * message. vnu wants the pattern to match a whole message, so the filter is
 * ".*( … ).*", which finds it inside.
 *
 * With summary, summary.md is written too, from the same built pages
 * (./summary.js): one more look at them, which never fails.
 *
 * → 0 no error, 1 not done: errors found, no built site, or vnu that did not
 * answer. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { firstLanguage } from "./config.js";
import { readJson } from "./files.js";
import { Refusal, say, speak, telling } from "./refusal.js";
import { summarize } from "./summary.js";
import { notDone, progress, refused, done as told } from "./tell.js";

// What vnu may say, in bytes: one message per error, a site may have many.
const MAX_OUTPUT = 256 * 1024 * 1024;

// The pages, as vnu is given them, from the site's folder: public/index.html…
// sorted, so the same site is always told in the same order.
/** @param {import("./paths.js").SitePaths} paths @returns {string[]} */
function pagesOf({ ROOT, OUTPUT }) {
  return fs
    .readdirSync(OUTPUT, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".html"))
    .map((name) => path.relative(ROOT, path.join(OUTPUT, name)))
    .sort();
}

// vnu's option to leave messages out, only when there is something to leave
// out.
/** @param {string | undefined} pattern @returns {string[]} */
const ignoring = (pattern) => (pattern ? ["--filterpattern", `.*(${pattern}).*`] : []);

// What the site leaves out; nothing for built pages alone, with no site.json.
/** @param {import("./paths.js").SitePaths} paths @returns {string | undefined} */
const leftOut = ({ SITE }) => (fs.existsSync(SITE) ? readJson(SITE).w3cIgnore : undefined);

/** @typedef {{ type: string, url?: string, lastLine?: number, message: string }} Message */

// What vnu said, its JSON: the line after any a Java may print before it
// ("Picked up JAVA_TOOL_OPTIONS"). → the messages, or undefined when it
// answered nothing readable: it did not run, or died.
/** @param {{ status: number | null, stdout?: string, stderr?: string, error?: Error }} run @returns {Message[] | undefined} */
function answered({ status, stdout = "", stderr = "", error }) {
  if (error || (status !== 0 && status !== 1)) return undefined;
  const said = `${stderr}${stdout}`;
  try {
    const { messages } = JSON.parse(said.slice(said.indexOf("{")));
    return Array.isArray(messages) ? messages : undefined;
  } catch {
    return undefined;
  }
}

// The errors of the pages as the items of one refusal (./refusal.js), each
// told with its page, its line and the validator's own words.
/** @param {Message[]} messages @param {string} root */
function itemsOf(messages, root) {
  return messages.map(({ url = "", lastLine = 0, message }) => {
    const file = url.startsWith("file:") ? path.relative(root, fileURLToPath(url)) : url;
    return {
      shown: `${say("file-line", { file, line: lastLine })}: ${message}`,
      file,
      line: lastLine,
      message,
    };
  });
}

/** @param {{ paths: import("./paths.js").SitePaths, verbose: boolean, summary?: boolean }} options
 * paths: the site's (./paths.js); summary: write summary.md too */
function validate({ paths, verbose, summary = false }) {
  speak(firstLanguage(paths));
  if (!fs.existsSync(path.join(paths.OUTPUT, "sitemap.xml"))) {
    notDone("check-no-site");
    return 1;
  }
  const pages = pagesOf(paths);
  progress("check-start");
  const run = spawnSync(
    "vnu",
    ["--errors-only", "--format", "json", ...ignoring(leftOut(paths)), ...pages],
    { cwd: paths.ROOT, encoding: "utf8", maxBuffer: MAX_OUTPUT },
  );
  if (verbose) process.stderr.write(`${run.stdout ?? ""}${run.stderr ?? ""}`);

  const messages = answered(run);
  const errors = messages?.filter(({ type }) => type === "error");
  let status = 0;
  if (!messages || messages.length > (errors?.length ?? 0)) {
    // No answer, or a message that is no page's error (a file that could not be read).
    notDone("check-failed");
    status = 1;
  } else if (errors?.length) {
    const { text, told: lines } = telling("html-invalid", { items: itemsOf(errors, paths.ROOT) });
    refused(new Refusal(text, lines));
    status = 1;
  } else {
    told("check-done", { count: pages.length });
  }

  if (summary) {
    const { count, flagged } = summarize(paths);
    told("summary-written", { count, flagged });
  }
  return status;
}

export { validate };
