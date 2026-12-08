/* video.js — a hosted video in a page, as a facade.
 *
 * ![caption](https://instance/w/<id>) or ![caption](https://vimeo.com/<id>)
 * on its own line shows the video's preview image, linking to the video;
 * video.js (the theme's) swaps in the host's player on click, so a page nobody plays loads
 * no player. The preview and the embed address are fetched once and kept in
 * .cache/video: after that, the build needs no network.
 */

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { messageOf } from "./errors.js";
import { prepareImage } from "./images.js";
import { refuse } from "./refusal.js";
import { note } from "./tell.js";

// What a video host answered, kept between builds, in the site's .cache/.
const cacheOf = ({ CACHE }) => path.join(CACHE, "video");

function download(url) {
  return execFileSync("curl", ["-fsSL", "--max-time", "30", url], {
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

// The same, for an address that answers with text.
const downloadText = (url) => download(url).toString("utf8");

const HOSTS = [
  {
    label: "PeerTube",
    match: /^(https:\/\/[^/\s]+)\/(?:w|videos\/watch)\/([\w-]+)\/?$/,
    fetch(url) {
      const [, host, id] = url.match(this.match);
      const meta = JSON.parse(downloadText(`${host}/api/v1/videos/${id}`));
      return {
        name: meta.name,
        embed: host + meta.embedPath,
        preview: download(host + (meta.previewPath || meta.thumbnailPath)),
      };
    },
  },
  {
    // vimeo.com/<id>, an unlisted vimeo.com/<id>/<hash>, or under a channel.
    label: "Vimeo",
    match: /^https:\/\/(?:www\.)?vimeo\.com\/(?:[\w/]+\/)?\d+(?:\/[0-9a-f]+)?\/?$/,
    fetch(url) {
      const meta = JSON.parse(
        downloadText(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`),
      );
      // The player address, with an unlisted video's h= key, is only in the
      // oEmbed iframe. dnt=1: no tracking cookies from the player.
      const embed = new URL(meta.html.match(/src="([^"]+)"/)[1]);
      embed.searchParams.set("dnt", "1");
      // The thumbnail's -d_<width> suffix picks its size: oEmbed hands out 640,
      // or 295x166, whose height would survive and squash the image.
      const preview = meta.thumbnail_url.replace(/-d_\d+(?:x\d+)?/, "-d_1920");
      return { name: meta.title, embed: embed.href, preview: download(preview) };
    },
  },
];

const hostOf = (url) => HOSTS.find((h) => h.match.test(url));
const isVideo = (url) => Boolean(hostOf(url));

// → { name, embed, image } — image as prepareImage returns it.
// build: ./build-context.js. prefix: where its picture is published,
// /medias/<prefix>/; where: the text that shows it, named in a refusal
// (./refusal.js).
/** @param {import("./build-context.js").BuildContext} build @param {{ url: string, prefix: string, where?: Record<string, unknown> }} video */
function prepareVideo(build, { url, prefix, where = { file: prefix } }) {
  const CACHE = cacheOf(build.paths);
  const key = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);
  const metaFile = path.join(CACHE, `${key}.json`);
  const imageName = `${key}.jpg`;

  if (!fs.existsSync(metaFile)) {
    const host = hostOf(url);
    if (!host) throw new Error(`${url} is not the address of a video`);
    let video;
    try {
      video = host.fetch(url);
    } catch (e) {
      const why = messageOf(e).trim().split("\n").pop();
      refuse("video-unreachable", { ...where, host: host.label, url, why });
    }
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(path.join(CACHE, imageName), video.preview);
    fs.writeFileSync(metaFile, JSON.stringify({ name: video.name, embed: video.embed }));
    note(`  ✓ ${host.label}: ${video.name}`);
  }

  const { name, embed } = JSON.parse(fs.readFileSync(metaFile, "utf8"));
  return { name, embed, image: prepareImage(build, { folder: CACHE, src: imageName, prefix }) };
}

export { isVideo, prepareVideo };
