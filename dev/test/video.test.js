import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { isVideo, prepareVideo } from "../../engine/lib/video.js";
import { buildIn, refuses } from "./support.js";

// video.js keeps what it fetched in the site's folder: one of its own, so the
// repository's .cache/ stays as it is.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-video-"));

const build = buildIn(work);

after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

describe("isVideo", () => {
  const videos = [
    "https://vimeo.com/1084537",
    "https://www.vimeo.com/1084537",
    "https://vimeo.com/channels/staff/1084537",
    "https://vimeo.com/1084537/0a1b2c3d4e",
    "https://framatube.org/w/9c9de5e8-0a1e-484a-b099-e80766180a6d",
    "https://framatube.org/videos/watch/9c9de5e8-0a1e-484a-b099-e80766180a6d",
  ];
  const others = [
    "night-lines.jpg",
    "https://example.org/night-lines.jpg",
    "http://vimeo.com/1084537",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  ];

  test("the address of a Vimeo or PeerTube video is a video", () => {
    for (const url of videos) assert.equal(isVideo(url), true, url);
  });

  test("a file or another address is not", () => {
    for (const url of others) assert.equal(isVideo(url), false, url);
  });
});

describe("prepareVideo", () => {
  const url = "https://vimeo.com/1084537";
  const key = crypto.createHash("sha1").update(url).digest("hex").slice(0, 16);

  // What an earlier build kept, so that this one needs no network.
  before(() => {
    const cache = path.join(work, ".cache", "video");
    fs.mkdirSync(cache, { recursive: true });
    execFileSync("vips", ["black", path.join(cache, `${key}.jpg`), "16", "8"]);
    fs.writeFileSync(
      path.join(cache, `${key}.json`),
      JSON.stringify({
        name: "Big Buck Bunny",
        embed: "https://player.vimeo.com/video/1084537?dnt=1",
      }),
    );
  });

  test("a video already fetched gives its name, its player and its preview image", () => {
    const video = prepareVideo(build, { url: url, prefix: "home" });
    assert.equal(video.name, "Big Buck Bunny");
    assert.equal(video.embed, "https://player.vimeo.com/video/1084537?dnt=1");
    assert.equal(video.image.width, 16);
    assert.match(video.image.src, /^\/medias\/home\/\w+-\d+w\.\w+\.avif$/);
  });
});

// A curl of its own, first in the PATH: it answers each address with the file
// the test left for it, and fails as curl does for any other. No network.
describe("prepareVideo, fetching", () => {
  const answers = path.join(work, "answers");
  const answerFor = (url) =>
    path.join(answers, crypto.createHash("sha1").update(url).digest("hex"));
  const answer = (url, body) => fs.writeFileSync(answerFor(url), body);
  const picture = () => {
    const file = path.join(work, "picture.jpg");
    execFileSync("vips", ["black", file, "16", "8"]);
    return fs.readFileSync(file);
  };
  let pathBefore;

  before(() => {
    const bin = path.join(work, "bin");
    fs.mkdirSync(bin);
    fs.mkdirSync(answers);
    fs.writeFileSync(
      path.join(bin, "curl"),
      `#!/bin/sh
for url; do :; done
file="${answers}/$(printf %s "$url" | sha1sum | cut -d" " -f1)"
[ -f "$file" ] && exec cat "$file"
echo "curl: (22) The requested URL returned error: 404" >&2
exit 22
`,
      { mode: 0o755 },
    );
    pathBefore = process.env.PATH;
    process.env.PATH = `${bin}:${pathBefore}`;
  });
  after(() => {
    process.env.PATH = pathBefore;
  });

  test("a PeerTube video gives its name, its player and its preview, kept for the next build", () => {
    answer(
      "https://tube.example/api/v1/videos/abc-1",
      JSON.stringify({
        name: "Night Train",
        embedPath: "/videos/embed/abc-1",
        previewPath: "/lazy-static/previews/abc-1.jpg",
      }),
    );
    answer("https://tube.example/lazy-static/previews/abc-1.jpg", picture());
    const video = prepareVideo(build, { url: "https://tube.example/w/abc-1", prefix: "home" });
    assert.equal(video.name, "Night Train");
    assert.equal(video.embed, "https://tube.example/videos/embed/abc-1");
    assert.equal(video.image.width, 16);

    fs.rmSync(answers, { recursive: true });
    fs.mkdirSync(answers);
    assert.equal(
      prepareVideo(build, { url: "https://tube.example/w/abc-1", prefix: "home" }).name,
      "Night Train",
    );
  });

  test("a PeerTube video with no preview gives its thumbnail", () => {
    answer(
      "https://tube.example/api/v1/videos/abc-2",
      JSON.stringify({
        name: "Day Train",
        embedPath: "/videos/embed/abc-2",
        thumbnailPath: "/static/thumbnails/abc-2.jpg",
      }),
    );
    answer("https://tube.example/static/thumbnails/abc-2.jpg", picture());
    assert.equal(
      prepareVideo(build, { url: "https://tube.example/videos/watch/abc-2", prefix: "home" }).name,
      "Day Train",
    );
  });

  test("a Vimeo video keeps its player's key, asks for no tracking and for a large preview", () => {
    const url = "https://vimeo.com/76979871/8272103f6e";
    answer(
      `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(url)}`,
      JSON.stringify({
        title: "The New Vimeo Player",
        html: '<iframe src="https://player.vimeo.com/video/76979871?h=8272103f6e" width="640"></iframe>',
        thumbnail_url: "https://i.vimeocdn.com/video/452001751-8216e0b2-d_295x166",
      }),
    );
    answer("https://i.vimeocdn.com/video/452001751-8216e0b2-d_1920", picture());
    const video = prepareVideo(build, { url: url, prefix: "home" });
    assert.equal(video.name, "The New Vimeo Player");
    assert.equal(video.embed, "https://player.vimeo.com/video/76979871?h=8272103f6e&dnt=1");
  });

  test("a video that cannot be reached is refused, named by its page", () => {
    refuses(() => prepareVideo(build, { url: "https://vimeo.com/1", prefix: "home" }), {
      message: /^home: /,
    });
    refuses(
      () =>
        prepareVideo(build, {
          url: "https://vimeo.com/1",
          prefix: "home",
          where: { file: "content/home.md" },
        }),
      {
        message: /^content\/home\.md: /,
      },
    );
  });
});
