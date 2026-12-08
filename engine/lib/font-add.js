/* font-add.js — a font by its name: what the designer asks for with "font
 * add" (docs/font-add.md, the spec md2pdf's own command follows too).
 *
 * The name is looked up at Fontsource, which keeps every Google font and other
 * open fonts, each file at a pinned version. The regular (400) and the bold
 * (700) are taken, upright and italic, those the font has (the weight nearest
 * to one it lacks), with every subset of each: a page loads only the subsets
 * its text needs. The argument may be, instead of a name, the address
 * fonts.google.com gives (css2?family=Inter:ital,wght@0,400;1,700): its
 * family and the variants it names are read, several families are several
 * fonts, and the address is kept nowhere. Other variants are asked for by
 * --weights and --italic / --no-italic, or, for a name alone at a terminal,
 * chosen in a list of those the font has: what is typed is read by `ask`, which
 * is handed over (./ask.js). They are written in the theme's fonts/ and
 * nothing else in
 * the theme is changed: one woff2 file per variant and subset, the licence
 * (a font is taken only under one that lets it be embedded and shared), and
 * <id>.css, the @font-face rules to paste where the CSS declares its fonts.
 * After it the site needs no network: a visitor never asks a third party for
 * a font.
 *
 * Nothing is half written: the files are made in a folder of their own, in
 * .cache/, and moved into fonts/ once all are there, the rules last. A font
 * already there is replaced, which the line it ends on says: the same version
 * or another, read from the comment that opens <id>.css.
 *
 * The network is handed over, as git is to ./new-site.js, so that a test
 * passes a fetch of its own: Node's fetch by default. The reading of the
 * answers is handed over as well, none by default: nothing is asked.
 *
 * → 0 added, 1 not done: an address that is not Google Fonts', the name
 * unknown, a licence not taken, no network or an error from Fontsource or its
 * CDN, a folder that cannot be written. With several fonts, 1 when any is not
 * done: each is added or refused by itself. */

import fs from "node:fs";
import path from "node:path";
import { firstLanguage } from "./config.js";
import { say, speak } from "./refusal.js";
import { done, notDone, progress } from "./tell.js";

const API = "https://api.fontsource.org/v1/fonts/";
const CDN = "https://cdn.jsdelivr.net/npm/@fontsource/";
// How long an answer is waited for, a font file included.
const WAIT_MS = 30_000;

// The licences that let a font be embedded and shared.
const LICENCES = ["OFL-1.1", "Apache-2.0", "MIT"];
// The weights taken by default, and the styles, upright first.
const WEIGHTS = [400, 700];
const STYLES = ["normal", "italic"];

// The address of Google Fonts that is read, and what it holds: a weight is 400
// or a range of them (100..900), a variable font's.
const GOOGLE = "fonts.googleapis.com";
const ADDRESS = /^https?:\/\//i;
const WEIGHT = /^(\d+)(?:\.\.(\d+))?$/;

// What a name is, once in lower case with its spaces as dashes (Source Serif 4
// → source-serif-4): what Fontsource calls a font, and what the files' names
// are made of. Anything else is no name it knows, and is not asked.
const FONT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// What Fontsource's answer may not carry into what is written: a subset's name
// goes into file names, a version into an address and a comment, a
// unicode-range into CSS as CSS writes it (U+0000-00FF, U+0131, U+4??).
const SUBSET = /^[a-z0-9-]+$/;
const VERSION = /^[\w.+-]+$/;
const UNICODE_RANGE =
  /^U\+[0-9A-F?]{1,6}(?:-[0-9A-F]{1,6})?(?:,\s*U\+[0-9A-F?]{1,6}(?:-[0-9A-F]{1,6})?)*$/i;
// The comment that opens <id>.css, and where the version is read back from.
const FROM_LINE = /^\/\* .* (\S+), from Fontsource /;

// A way out with a line to tell: notDone(id, values), the exit status 1.
class Stop extends Error {
  /** @param {string} id @param {Record<string, unknown>} values */
  constructor(id, values) {
    super(id);
    this.id = id;
    this.values = values;
  }
}

/** @typedef {typeof fetch} Fetch */

// What `url` answers, read by `read`. No answer, an error, or a body that
// cannot be read is one thing: the host could not be relied on, nothing is
// written. The status is kept for the one that matters, a 404.
/** @param {Fetch} fetcher @param {string} url @param {(answer: Response) => Promise<any>} read */
async function get(fetcher, url, read) {
  const host = URL.canParse(url) ? new URL(url).host : url;
  let status;
  try {
    const answer = await fetcher(url, { signal: AbortSignal.timeout(WAIT_MS) });
    status = answer.status;
    if (answer.ok) return await read(answer);
  } catch {
    // Said below, the same.
  }
  throw new Stop("font-unreachable", { host, status });
}

// A file's bytes.
/** @param {Response} answer */
const bytesOf = async (answer) => Buffer.from(await answer.arrayBuffer());

// What Fontsource says of `id`, as it answers. A 404 is a name it does not know.
/** @param {Fetch} fetcher @param {string} id @param {string} name */
async function lookup(fetcher, id, name) {
  try {
    return await get(fetcher, `${API}${id}`, (answer) => answer.json());
  } catch (error) {
    if (error instanceof Stop && error.values.status === 404)
      throw new Stop("font-unknown", { name });
    throw error;
  }
}

// An answer that is not the shape the spec reads is an error from Fontsource.
const unreadable = () => new Stop("font-unreachable", { host: new URL(API).host });

/** @typedef {{ weight: number, style: string }} Variant */
/** @typedef {{ from: number, to: number, style: string }} Wanted */

// The family, its version, its licence and the variants the font has, from
// Fontsource's answer: upright first, the weights from the lightest. The
// licence is checked before the files are looked for. Only what is written is
// checked: a subset's name, the version and a unicode-range (their patterns
// above).
/** @param {any} answer */
function readAnswer(answer) {
  const { family, npmVersion, license, subsets = [], unicodeRange = {}, variants } = answer ?? {};
  if (!family || !variants || !VERSION.test(npmVersion ?? "")) throw unreadable();
  if (!LICENCES.includes(license))
    throw new Stop("font-licence", { family, license, known: LICENCES.join(", ") });

  /** @type {string[]} */
  const named = subsets.filter((/** @type {string} */ subset) => SUBSET.test(subset));
  if (named.some((subset) => unicodeRange[subset] && !UNICODE_RANGE.test(unicodeRange[subset])))
    throw unreadable();
  /** @type {(variant: Variant, subset: string) => string | undefined} */
  const woff2 = ({ weight, style }, subset) => variants[weight]?.[style]?.[subset]?.url?.woff2;
  const weights = Object.keys(variants)
    .map(Number)
    .sort((a, b) => a - b);
  /** @type {Variant[]} */
  const available = STYLES.flatMap((style) =>
    weights
      .map((weight) => ({ weight, style }))
      .filter((variant) => named.some((subset) => woff2(variant, subset))),
  );
  if (!available.length) throw unreadable();
  return { family, version: npmVersion, license, subsets: named, unicodeRange, woff2, available };
}

/** @param {number} weight @param {string} style @returns {Wanted} */
const exactly = (weight, style) => ({ from: weight, to: weight, style });
// What is wanted when nothing says: the regular and the bold, upright and italic.
const DEFAULT = STYLES.flatMap((style) => WEIGHTS.map((weight) => exactly(weight, style)));

// Of the variants a font has, those that are wanted: the weights it has within
// a range, else the weight nearest to the one wanted, the heavier of two as
// near, as CSS matches a weight. A font with only a 300 and a 900 gives those
// two for 400 and 700, one with a 400 alone gives it once; a style the font
// lacks gives nothing.
/** @param {Variant[]} available @param {Wanted[]} wanted */
function resolve(available, wanted) {
  const taken = wanted.flatMap(({ from, to, style }) => {
    const own = available.filter((variant) => variant.style === style).map(({ weight }) => weight);
    if (!own.length) return [];
    const inside = own.filter((weight) => weight >= from && weight <= to);
    // `own` goes from the lightest: on a tie the later, heavier one wins.
    const nearest = own.reduce((best, weight) =>
      Math.abs(weight - from) <= Math.abs(best - from) ? weight : best,
    );
    return (inside.length ? inside : [nearest]).map((weight) => ({ weight, style }));
  });
  return available.filter(({ weight, style }) =>
    taken.some((one) => one.weight === weight && one.style === style),
  );
}

// The files of the variants taken, each variant's subsets together:
// [{ weight, style, subset, url, range, file }].
/** @param {string} id @param {ReturnType<typeof readAnswer>} font @param {Variant[]} taken */
function filesOf(id, { subsets, unicodeRange, woff2 }, taken) {
  return taken.flatMap((variant) =>
    subsets.flatMap((subset) => {
      const url = woff2(variant, subset);
      const { weight, style } = variant;
      const file = `${id}-${weight}-${style}-${subset}.woff2`;
      return url ? [{ weight, style, subset, url, range: unicodeRange[subset], file }] : [];
    }),
  );
}

// A variant as a person writes it, and several: "400", "700 italic", "400, 700".
/** @param {Variant} variant */
const nameOf = ({ weight, style }) => (style === "normal" ? `${weight}` : `${weight} ${style}`);
/** @param {Variant[]} variants */
const variantsOf = (variants) => variants.map(nameOf).join(", ");

// The @font-face rules of every file, opened by a comment that says whose they
// are and where their licence is. The family is written in letters, digits
// and what a name holds, whatever Fontsource says: it goes into CSS.
/** @param {string} id @param {{ family: string, version: string, license: string, files: ReturnType<typeof filesOf> }} font */
function rulesOf(id, { family, version, license, files }) {
  const name = family.replace(/[^\p{L}\p{N} .+_-]/gu, "");
  const faces = files.map(({ weight, style, range, file }) =>
    [
      "@font-face {",
      `  font-family: '${name}';`,
      `  src: url('/fonts/${file}') format('woff2');`,
      `  font-weight: ${weight};`,
      `  font-style: ${style};`,
      "  font-display: swap;",
      ...(range ? [`  unicode-range: ${range};`] : []),
      "}",
    ].join("\n"),
  );
  const opening = [
    `/* ${name} ${version}, from Fontsource (${license}); its licence is ${id}-LICENSE.txt.`,
    "   Paste these rules where your CSS declares its fonts. */",
  ];
  return `${opening.join("\n")}\n\n${faces.join("\n\n")}\n`;
}

// A font asked for: its name as typed, and the variants an address names for
// it (none: the default, or, for a name alone, those chosen in a list).
/** @typedef {{ name: string, wanted?: Wanted[], alone?: boolean }} Request */

const unreadableAddress = () => new Stop("font-address-unreadable", {});

// What an address says of one font: `Inter:ital,wght@0,400;1,700` is the
// family, the axes it chose, then each variant as a value per axis in that
// order. Only ital (0 or 1) and wght are read: the other axes (opsz, wdth)
// have no file of their own at Fontsource. No wght is the default weights.
/** @param {string} value @returns {Request} */
function requestOf(value) {
  const colon = value.indexOf(":");
  const name = colon === -1 ? value : value.slice(0, colon);
  if (!name) throw unreadableAddress();
  if (colon === -1) return { name };
  const [axes, variants, ...more] = value.slice(colon + 1).split("@");
  if (!variants || more.length) throw unreadableAddress();
  const tags = axes.split(",");
  const wanted = variants.split(";").flatMap((variant) => {
    const values = variant.split(",");
    if (values.length !== tags.length) throw unreadableAddress();
    const at = (/** @type {string} */ tag) => values[tags.indexOf(tag)];
    const ital = at("ital");
    if (ital !== undefined && ital !== "0" && ital !== "1") throw unreadableAddress();
    const style = ital === "1" ? "italic" : "normal";
    const weight = at("wght");
    if (weight === undefined) return WEIGHTS.map((own) => exactly(own, style));
    const range = WEIGHT.exec(weight);
    if (!range) throw unreadableAddress();
    const from = Number(range[1]);
    return [{ from, to: Number(range[2] ?? from), style }];
  });
  return { name, wanted };
}

// What the argument asks for: a name, or the fonts of an address, which is
// read and kept nowhere. Only Google Fonts' css2 address is read, as
// fonts.google.com gives it.
/** @param {string} argument @returns {Request[]} */
function requestsOf(argument) {
  const text = argument.trim();
  if (!ADDRESS.test(text)) return [{ name: argument, alone: true }];
  const url = URL.canParse(text) ? new URL(text) : undefined;
  if (url?.hostname !== GOOGLE)
    throw new Stop("font-address-host", { host: url?.hostname ?? text });
  const families = url.pathname === "/css2" ? url.searchParams.getAll("family") : [];
  if (!families.length) throw unreadableAddress();
  return families.map(requestOf);
}

// The line a way out tells, the exit status 1; anything else is not ours.
/** @param {unknown} error */
function told(error) {
  if (!(error instanceof Stop)) throw error;
  notDone(error.id, error.values);
  return 1;
}

/** @typedef {(question: string) => Promise<string>} Ask */

// The variants the font has, numbered, upright first, and the numbers the
// person types to keep: nothing typed keeps the default. A wrong answer is
// told in plain words and asked again; the end of the input is nothing typed.
/** @param {Ask} ask @param {ReturnType<typeof readAnswer>} font @returns {Promise<Wanted[] | undefined>} */
async function choose(ask, { family, available }) {
  const width = String(available.length).length;
  const list = available.map(
    (variant, i) => `${String(i + 1).padStart(width + 1)}. ${nameOf(variant)}`,
  );
  const kept = variantsOf(resolve(available, DEFAULT));
  let question = say("font-choose", { family, list: list.join("\n"), kept });
  for (;;) {
    const answer = (await ask(question)).trim();
    if (answer === "") return undefined;
    // Whole numbers, from 1 to the last of the list.
    const numbers = answer.split(/[\s,]+/);
    if (numbers.every((one) => /^\d+$/.test(one) && +one >= 1 && +one <= available.length))
      return numbers.map((one) => exactly(available[+one - 1].weight, available[+one - 1].style));
    question = say("font-choose-again", { answer, count: available.length, kept });
  }
}

// What --weights and --italic / --no-italic ask for: the weights given (the
// default ones with none), upright and italic, or upright alone with
// --no-italic; nothing when none is given.
/** @param {number[] | undefined} weights @param {boolean | undefined} italic @returns {Wanted[] | undefined} */
function asked(weights, italic) {
  if (!weights && italic === undefined) return undefined;
  const styles = italic === false ? ["normal"] : STYLES;
  return styles.flatMap((style) => (weights ?? WEIGHTS).map((weight) => exactly(weight, style)));
}

// How the variants are chosen, first that gives: the options, what an address
// names, the list for a name alone where someone can answer, the default.
/** @param {Request} request @param {{ paths: import("./paths.js").SitePaths, verbose: boolean, fetcher: Fetch, options?: Wanted[], ask?: Ask }} how */
async function addOne(request, { paths, verbose, fetcher, options, ask }) {
  const { name } = request;
  const id = name.trim().toLowerCase().replace(/\s+/g, "-");
  if (!FONT_ID.test(id)) return told(new Stop("font-unknown", { name }));
  const folder = path.relative(paths.ROOT, paths.FONTS);
  const rulesFile = `${id}.css`;
  const licenceFile = `${id}-LICENSE.txt`;
  /** @type {string | undefined} */
  let work;

  progress("font-start", { name });
  try {
    const found = readAnswer(await lookup(fetcher, id, name));
    const { version } = found;
    const wanted =
      options ??
      request.wanted ??
      (request.alone && ask ? await choose(ask, found) : undefined) ??
      DEFAULT;
    const taken = resolve(found.available, wanted);
    if (!taken.length)
      throw new Stop("font-no-variant", { family: found.family, has: variantsOf(found.available) });
    const files = filesOf(id, found, taken);
    const [licence, ...bytes] = await Promise.all([
      get(fetcher, `${CDN}${id}@${version}/LICENSE`, (answer) => answer.text()),
      ...files.map(({ url }) => get(fetcher, url, bytesOf)),
    ]);

    // What was there: the rules say which version, when they are ours.
    const rules = path.join(paths.FONTS, rulesFile);
    const was = fs.existsSync(rules)
      ? fs.readFileSync(rules, "utf8").match(FROM_LINE)?.[1]
      : undefined;
    const names = [...files.map(({ file }) => file), licenceFile, rulesFile];
    const replaced = names.some((one) => fs.existsSync(path.join(paths.FONTS, one)));

    // Made in a folder of its own, then moved: the rules last, so that they
    // never name a file that is not there.
    fs.mkdirSync(paths.CACHE, { recursive: true });
    const made = fs.mkdtempSync(path.join(paths.CACHE, "font-add-"));
    work = made;
    files.forEach(({ file }, i) => {
      fs.writeFileSync(path.join(made, file), bytes[i]);
    });
    fs.writeFileSync(path.join(made, licenceFile), licence);
    fs.writeFileSync(path.join(made, rulesFile), rulesOf(id, { ...found, files }));
    fs.mkdirSync(paths.FONTS, { recursive: true });
    for (const one of names) fs.renameSync(path.join(made, one), path.join(paths.FONTS, one));

    const values = {
      family: found.family,
      variants: variantsOf(taken),
      folder,
      file: path.join(folder, rulesFile),
      version,
    };
    if (!replaced) done("font-added", values);
    else if (was !== undefined && was !== version) done("font-updated", { ...values, was });
    else done("font-replaced", values);
    return 0;
  } catch (error) {
    if (error instanceof Stop) return told(error);
    // A folder that cannot be written, a disk that is full.
    if (verbose) console.error(error);
    return told(new Stop("font-failed", { folder }));
  } finally {
    if (work) fs.rmSync(work, { recursive: true, force: true });
  }
}

/** @param {{ font?: string, weights?: number[], italic?: boolean, ask?: Ask, paths: import("./paths.js").SitePaths, verbose: boolean, fetch?: Fetch }} options
 * font: the name as typed, or an address; weights, italic: --weights and
 * --italic / --no-italic; ask: how a question is put and answered, none where
 * no one can answer; paths: the site's (./paths.js); fetch: how the network is
 * reached, which a test hands over */
async function fontAdd({
  font = "",
  weights,
  italic,
  ask,
  paths,
  verbose,
  fetch: fetcher = globalThis.fetch,
}) {
  speak(firstLanguage(paths));
  /** @type {Request[]} */
  let requests;
  try {
    requests = requestsOf(font);
  } catch (error) {
    return told(error);
  }
  const options = asked(weights, italic);
  let status = 0;
  for (const request of requests)
    status = Math.max(status, await addOne(request, { paths, verbose, fetcher, options, ask }));
  return status;
}

export { fontAdd };
