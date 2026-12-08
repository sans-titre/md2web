/* images.js — responsive image ladder (AVIF, WebP when animated), no npm dependency.
 *
 * ![alt](photo.jpg) becomes one AVIF per width of the theme's ladder (the build's,
 * ./build-context.js), emitted as <img srcset>. Cached in .cache/avif under a hash of the master's bytes, the
 * encoding options and the width — content-addressed, so nothing re-encodes
 * when a copy or a checkout moves a file's date. That hash also names the
 * output, which is what lets /medias/* be served immutable for a year
 * (engine/docker/apache/.htaccess).
 *
 * An animated GIF or WebP keeps its frames: an animated WebP per width.
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { messageOf } from "./errors.js";
import { refuse } from "./refusal.js";
import { note } from "./tell.js";

// The converted images, kept between builds, in the site's .cache/.
const cacheOf = ({ CACHE }) => path.join(CACHE, "avif");

// --min/--max rather than -q: the quantizer band is the one interface avifenc
// 0.11 and 1.x share. 22-26 buys detail on halftone and texture without
// weighing down flat areas.
// --cicp replaces the masters' 9 KB darktable sRGB profile. The 6 is avifenc's
// own matrix for PNG input and is deliberate: 1/13/1 re-packs the YUV and
// shifts the decoded pixels, 1/13/6 leaves them bit for bit.
const AVIF_ARGS = [
  "--min",
  "22",
  "--max",
  "26",
  "-s",
  "6",
  "--ignore-exif",
  "--ignore-xmp",
  "--ignore-icc",
  "--cicp",
  "1/13/6",
];

/* ─── Files that are not pictures ────────────────────────── */

// Refused by their name, even when vips opens them: it reads a camera's raw
// file as the small preview inside it, a PDF as its first page, a
// Photoshop file as whatever flat copy it holds. Each kind says what to do
// instead.
const VIDEO = "mov mp4 m4v avi mkv webm wmv mpg mpeg 3gp".split(" ");
const RAW =
  "cr2 cr3 crw nef nrw arw srf sr2 dng raf orf rw2 pef srw x3f 3fr iiq erf mrw kdc rwl".split(" ");
const WORKING_FILE = "psd psb ai eps indd afphoto afdesign sketch fig xcf kra procreate".split(" ");
const DOCUMENT = "pdf doc docx odt rtf pages key numbers ppt pptx odp".split(" ");

function refuseNotPicture(src, where) {
  const ext = path.extname(src).slice(1).toLowerCase();
  if (VIDEO.includes(ext)) refuse("image-is-video", { ...where, src });
  if (RAW.includes(ext)) refuse("image-is-raw", { ...where, src });
  if (WORKING_FILE.includes(ext)) refuse("image-is-working-file", { ...where, src });
  if (DOCUMENT.includes(ext)) refuse("image-is-document", { ...where, src });
}

/* ─── Master dimensions, via vips ────────────────────────── */

// `vipsheader file` prints "path: WxH type, …".
function imageSize(file) {
  const header = execFileSync("vipsheader", [file], { encoding: "utf8" });
  const m = header.match(/ (\d+)x(\d+) /);
  if (!m) throw new Error(`cannot read image dimensions: ${file}`);
  return { width: Number(m[1]), height: Number(m[2]) };
}

/* ─── Animated images ────────────────────────────────────── */

// A GIF or a WebP of several frames stays animated: each rung of the ladder is
// an animated WebP, which every browser plays, the frames and their timing
// kept. avifenc only encodes a still, and an animated AVIF needs a video
// encoder this image does not hold. A still GIF goes the AVIF way.
const ANIMATED = ["gif", "webp"];
const WEBP_OPTIONS = "Q=75";

function isAnimated(file) {
  if (!ANIMATED.includes(path.extname(file).slice(1).toLowerCase())) return false;
  const pages = execFileSync("vipsheader", ["-f", "n-pages", file], { encoding: "utf8" });
  return Number(pages) > 1;
}

/* ─── One rung of the ladder ─────────────────────────────── */

function encodeWidth(paths, masterPath, identity, width, prefix, baseName, animated) {
  const CACHE = cacheOf(paths);
  const ext = animated ? "webp" : "avif";
  const hash = crypto
    .createHash("sha1")
    .update(identity)
    .update("\0")
    .update(animated ? `webp ${WEBP_OPTIONS}` : AVIF_ARGS.join(" "))
    .update("\0")
    .update(String(width))
    .digest("hex")
    .slice(0, 16);
  const cacheFile = path.join(CACHE, `${hash}.${ext}`);

  const outputName = `${baseName}-${width}w.${hash.slice(0, 8)}.${ext}`;
  const url = `/medias/${path.posix.join(prefix, outputName)}`;
  const dest = path.join(paths.OUTPUT, "medias", prefix, outputName);

  if (!fs.existsSync(cacheFile)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const tmpPng = path.join(CACHE, `${hash}.png`);
    const run = (tool, args) => execFileSync(tool, args, { stdio: ["ignore", "ignore", "pipe"] });
    try {
      if (animated) {
        // n=-1: every frame, not the first alone.
        run("vipsthumbnail", [
          `${masterPath}[n=-1]`,
          "--size",
          `${width}x`,
          "-o",
          `${cacheFile}[${WEBP_OPTIONS}]`,
        ]);
      } else {
        run("vipsthumbnail", [masterPath, "--size", `${width}x`, "-o", tmpPng]);
        run("avifenc", [...AVIF_ARGS, tmpPng, cacheFile]);
      }
    } catch (e) {
      const msg = messageOf(e).trim().split("\n").pop();
      throw new Error(`image ${path.basename(masterPath)} at ${width}w: ${msg}`);
    } finally {
      fs.rmSync(tmpPng, { force: true });
    }
    note(`  ✓ ${url}`);
  } else {
    note(`  · ${url}  (cache)`);
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(cacheFile, dest);
  return { url, width };
}

/* ─── Preparing an image for the site ────────────────────── */

// The master. A missing one, or one vips cannot read, is refused.
// identity: what names the files made from it, the source's bytes.
// where: the text that asks for it, named in a refusal (./refusal.js).
/** @param {import("./paths.js").SitePaths} paths @param {{ folder: string, src: string, prefix: string, where?: Record<string, unknown> }} image */
function loadMaster(paths, { folder, src, prefix, where = { file: prefix } }) {
  const masterPath = path.join(folder, src);
  if (!fs.existsSync(masterPath))
    refuse("image-not-found", { ...where, src, folder: path.relative(paths.ROOT, folder) });
  refuseNotPicture(src, where);
  const identity = fs.readFileSync(masterPath);
  const { width, height, animated } = factsOf(paths, masterPath, identity, { ...where, src });
  const baseName = path.basename(src, path.extname(src));
  return { masterPath, identity, master: { width, height }, baseName, animated };
}

// What vips says of a master, its size and whether it moves, kept in the
// cache under a hash of its bytes: asking vips is most of a build's time
// otherwise, for an image already converted. Whatever vips reads is taken
// (JPEG, PNG, a phone's HEIC…); a file it cannot read is damaged or in a
// format the site does not take, and nothing is kept of it.
function factsOf(paths, masterPath, bytes, where) {
  const CACHE = cacheOf(paths);
  const hash = crypto.createHash("sha1").update(bytes).digest("hex").slice(0, 16);
  const factsFile = path.join(CACHE, `${hash}.json`);
  if (fs.existsSync(factsFile)) return JSON.parse(fs.readFileSync(factsFile, "utf8"));
  let facts;
  try {
    facts = { ...imageSize(masterPath), animated: isAnimated(masterPath) };
  } catch {
    refuse("image-unreadable", where);
  }
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(factsFile, JSON.stringify(facts));
  return facts;
}

// build: ./build-context.js. image: the master src in folder, published
// under /medias/<prefix>/; where: the text that asks for it, named in a
// refusal (./refusal.js).
/** @param {import("./build-context.js").BuildContext} build @param {{ folder: string, src: string, prefix: string, where?: Record<string, unknown> }} image */
function prepareImage(build, image) {
  const { paths } = build;
  const { prefix } = image;
  const { masterPath, identity, master, baseName, animated } = loadMaster(paths, image);
  // The build's widths, capped at the master's: a master is never upscaled,
  // so a small one yields fewer files.
  const widths = [...new Set(build.widths.map((w) => Math.min(w, master.width)))].sort(
    (a, b) => a - b,
  );
  const rungs = widths.map((w) =>
    encodeWidth(paths, masterPath, identity, w, prefix, baseName, animated),
  );

  return {
    // Middle rung: the fallback for a client without srcset.
    src: rungs[Math.floor((rungs.length - 1) / 2)].url,
    srcset: rungs.map((r) => `${r.url} ${r.width}w`).join(", "),
    width: master.width,
    height: master.height,
  };
}

/* ─── The share card ─────────────────────────────────────── */

// What a link preview shows (og:image): the picture whole, centred on white,
// at the size every platform expects. JPEG and not AVIF: a card a scraper
// cannot decode is a card it does not show.
const SHARE = { width: 1200, height: 630 };

// build and image as prepareImage's.
/** @param {import("./build-context.js").BuildContext} build @param {{ folder: string, src: string, prefix: string }} image */
function shareImage(build, { folder, src, prefix }) {
  const { paths } = build;
  const CACHE = cacheOf(paths);
  const { masterPath, identity, baseName } = loadMaster(paths, { folder, src, prefix });
  const hash = crypto
    .createHash("sha1")
    .update(identity)
    .update("\0")
    .update(`share ${SHARE.width}x${SHARE.height}`)
    .digest("hex")
    .slice(0, 16);
  const cacheFile = path.join(CACHE, `${hash}.jpg`);
  const outputName = `${baseName}-share.${hash.slice(0, 8)}.jpg`;
  const url = `/medias/${path.posix.join(prefix, outputName)}`;

  if (!fs.existsSync(cacheFile)) {
    fs.mkdirSync(CACHE, { recursive: true });
    const fitted = path.join(CACHE, `${hash}-fit.png`);
    const run = (tool, args) => execFileSync(tool, args, { stdio: ["ignore", "ignore", "pipe"] });
    try {
      run("vipsthumbnail", [masterPath, "--size", `${SHARE.width}x${SHARE.height}`, "-o", fitted]);
      run("vips", [
        "gravity",
        fitted,
        `${cacheFile}[Q=85,strip]`,
        "centre",
        String(SHARE.width),
        String(SHARE.height),
        "--extend",
        "background",
        "--background",
        "255",
      ]);
    } catch (e) {
      const msg = messageOf(e).trim().split("\n").pop();
      throw new Error(`share card for ${path.basename(masterPath)}: ${msg}`);
    } finally {
      fs.rmSync(fitted, { force: true });
    }
  }
  const dest = path.join(paths.OUTPUT, "medias", prefix, outputName);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(cacheFile, dest);
  return { url, ...SHARE, type: "image/jpeg" };
}

export { prepareImage, shareImage };
