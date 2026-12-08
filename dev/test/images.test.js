import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { prepareImage, shareImage } from "../../engine/lib/images.js";
import { buildIn, refuses } from "./support.js";

// images.js writes its cache and its files in the site's folder: one of its
// own, so the repository's .cache/ and public/ stay as they are.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-images-"));

const build = buildIn(work, { imageWidths: [4, 8, 32] });

const source = path.join(work, "content");
const prefix = "projects/night-lines";

before(() => {
  fs.mkdirSync(source);
  // A photo of 16 by 8 pixels, as small as an image can be.
  execFileSync("vips", ["black", path.join(source, "night-lines.png"), "16", "8"]);
});
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

describe("prepareImage", () => {
  describe("with a ladder", () => {
    test("an image is cut to every width of the ladder, none above its own", () => {
      const image = prepareImage(build, { folder: source, src: "night-lines.png", prefix });
      assert.match(
        image.srcset,
        /^\/medias\/projects\/night-lines\/night-lines-4w\.\w+\.avif 4w, \/medias\/projects\/night-lines\/night-lines-8w\.\w+\.avif 8w, \/medias\/projects\/night-lines\/night-lines-16w\.\w+\.avif 16w$/,
      );
    });

    test("it gives the size of the master, for the box the page reserves", () => {
      const image = prepareImage(build, { folder: source, src: "night-lines.png", prefix });
      assert.equal(image.width, 16);
      assert.equal(image.height, 8);
    });

    test("the fallback src is the middle width", () => {
      const image = prepareImage(build, { folder: source, src: "night-lines.png", prefix });
      assert.match(image.src, /night-lines-8w\.\w+\.avif$/);
    });

    test("every file it names is published under /medias/", () => {
      const image = prepareImage(build, { folder: source, src: "night-lines.png", prefix });
      const file = path.join(work, "public", image.src);
      assert.equal(fs.existsSync(file), true);
    });

    test("an image already prepared asks no tool again, even moved", () => {
      prepareImage(build, { folder: source, src: "night-lines.png", prefix });
      fs.copyFileSync(path.join(source, "night-lines.png"), path.join(source, "moved.png"));
      const tools = process.env.PATH;
      process.env.PATH = "";
      try {
        const image = prepareImage(build, { folder: source, src: "moved.png", prefix });
        assert.equal(image.width, 16);
      } finally {
        process.env.PATH = tools;
      }
    });

    test("an image that is not there fails", () => {
      refuses(() => prepareImage(build, { folder: source, src: "missing.png", prefix }), {
        message: /^projects\/night-lines: /,
      });
    });

    test("a video, a camera's raw file, a working file or a document is refused, even one vips reads", () => {
      for (const name of ["clip.MOV", "photo.nef", "poster.psd", "flyer.pdf"]) {
        // A real picture under each name: the name alone refuses it.
        fs.copyFileSync(path.join(source, "night-lines.png"), path.join(source, name));
        refuses(() => prepareImage(build, { folder: source, src: name, prefix }), {
          message: /^projects\/night-lines: /,
        });
      }
    });

    test("a file vips cannot read is refused, named by its page", () => {
      fs.writeFileSync(path.join(source, "broken.png"), "not an image");
      refuses(() => prepareImage(build, { folder: source, src: "broken.png", prefix }), {
        message: /^projects\/night-lines: /,
      });
    });
  });
});

describe("an animated image", () => {
  // Four frames of 16 by 8, a white square moving across black.
  before(() => {
    const frames = [0, 1, 2, 3].map((i) => {
      const frame = path.join(work, `frame-${i}.v`);
      execFileSync("vips", ["black", frame, "16", "8"]);
      execFileSync("vips", ["draw_rect", frame, "255", String(i * 4), "2", "4", "4", "--fill"]);
      return frame;
    });
    const strip = path.join(work, "strip.v");
    execFileSync("vips", ["arrayjoin", frames.join(" "), strip, "--across", "1"]);
    execFileSync("vips", ["copy", strip, `${path.join(source, "moving.gif")}[page-height=8]`]);
    execFileSync("vips", ["copy", frames[0], path.join(source, "still.gif")]);
  });
  const framesOf = (url) =>
    Number(execFileSync("vipsheader", ["-f", "n-pages", published(url)], { encoding: "utf8" }));

  test("a GIF of several frames stays animated, a WebP at every width", () => {
    const image = prepareImage(build, { folder: source, src: "moving.gif", prefix });
    assert.match(
      image.srcset,
      /moving-4w\.\w+\.webp 4w, .*moving-8w\.\w+\.webp 8w, .*moving-16w\.\w+\.webp 16w$/,
    );
    for (const url of image.srcset.split(", ").map((rung) => rung.split(" ")[0])) {
      assert.equal(framesOf(url), 4, url);
    }
  });

  test("it gives the size of one frame", () => {
    const image = prepareImage(build, { folder: source, src: "moving.gif", prefix });
    assert.deepEqual([image.width, image.height], [16, 8]);
  });

  test("a GIF of one frame is a still, an AVIF", () => {
    assert.match(
      prepareImage(build, { folder: source, src: "still.gif", prefix }).src,
      /still-8w\.\w+\.avif$/,
    );
  });

  test("its share card is its first frame, a JPEG", () => {
    assert.match(
      shareImage(build, { folder: source, src: "moving.gif", prefix }).url,
      /moving-share\.\w{8}\.jpg$/,
    );
  });
});

// The size of a published file.
const published = (url) => path.join(work, "public", url);
const sizeOf = (url) => execFileSync("vipsheader", [published(url)], { encoding: "utf8" });

describe("shareImage", () => {
  test("a card is a JPEG of 1200 by 630, published under /medias/", () => {
    const card = shareImage(build, { folder: source, src: "night-lines.png", prefix });
    assert.match(card.url, /^\/medias\/projects\/night-lines\/night-lines-share\.\w{8}\.jpg$/);
    assert.deepEqual(
      { width: card.width, height: card.height, type: card.type },
      { width: 1200, height: 630, type: "image/jpeg" },
    );
    assert.match(sizeOf(card.url), / 1200x630 /);
  });

  test("the same card asked twice is the same file", () => {
    const first = shareImage(build, { folder: source, src: "night-lines.png", prefix });
    assert.equal(
      shareImage(build, { folder: source, src: "night-lines.png", prefix }).url,
      first.url,
    );
  });
});
