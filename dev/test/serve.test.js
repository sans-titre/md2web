import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";
import { answer, serve } from "../../engine/lib/serve.js";

// Each test site is a folder of its own, public/ and .cache/ side by side as a
// build leaves them, so the server finds its table of addresses as it does.
const work = fs.mkdtempSync(path.join(os.tmpdir(), "md2web-serve-"));
after(() => {
  fs.rmSync(work, { recursive: true, force: true });
});

let sites = 0;
// files: what public/ holds, by path; routes: the table the build wrote, or none.
/** @param {Record<string, string>} files @param {object | null} routes */
function site(files, routes) {
  const root = path.join(work, `site-${sites++}`);
  const publicFolder = path.join(root, "public");
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(publicFolder, file)), { recursive: true });
    fs.writeFileSync(path.join(publicFolder, file), text);
  }
  fs.writeFileSync(path.join(root, "secret.txt"), "not for the web");
  if (routes) {
    fs.mkdirSync(path.join(root, ".cache"));
    fs.writeFileSync(path.join(root, ".cache", "routes.json"), JSON.stringify(routes));
  }
  return { root, publicFolder };
}

const HOST = "studio.example.org";

const several = {
  hostname: HOST,
  prefixed: true,
  languages: ["en", "de", "fr"],
  defaultLanguage: "en",
  oldAddresses: [
    { from: "about", to: "/en/about", lang: "en" },
    { from: "projekte", to: "/de/projekte", lang: "de" },
    { from: "projekte/nachtlinien", to: "/de/projekte/nachtlinien", lang: "de" },
  ],
  notFound: { en: "en/404.html", de: "de/404.html", fr: "fr/404.html" },
};

const single = {
  hostname: HOST,
  prefixed: false,
  languages: ["en"],
  defaultLanguage: "en",
  oldAddresses: [],
  notFound: { en: "404.html" },
};

const pages = {
  "en.html": "<p>en",
  "en.html.br": "br en",
  "en/about.html": "<p>about",
  "en/about.html.br": "br about",
  "en/about.md": "# About",
  "en/projects.html": "<p>projects",
  "en/projects/night-lines.html": "<p>night lines",
  "en/no-brotli.html": "<p>no brotli",
  "en/404.html": "<p>404 en",
  "en/404.html.br": "br 404 en",
  "de.html": "<p>de",
  "de/projekte.html": "<p>projekte",
  "de/404.html": "<p>404 de",
  "de/404.html.br": "br 404 de",
  "fr/404.html": "<p>404 fr",
  "deutsch.html": "<p>a page that only starts with de",
  "fonts/a.woff2": "font",
  "medias/a.avif": "avif",
  "medias/a.webp": "webp",
  "favicon.svg": "<svg/>",
  "favicon.png": "png",
  "robots.txt": "User-agent: *",
  "sitemap.xml": "<urlset/>",
  "llms.txt": "# Studio",
  "style.css": "a{}",
  "data.bin": "bytes",
  ".htaccess": "RewriteEngine On",
};

/** @type {{ root: string, publicFolder: string }} */
let several_site;
/** @type {{ root: string, publicFolder: string }} */
let single_site;
before(() => {
  several_site = site(pages, several);
  single_site = site(
    {
      "index.html": "<p>home",
      "index.html.br": "br home",
      "about.html": "<p>about",
      "404.html": "<p>404",
      "404.html.br": "br 404",
    },
    single,
  );
});

// What the server answers to `target`, with these headers: the answer() of a
// site, its file given under public/. on: the site, "several" languages or
// "single"; routes: another table for that site's folder.
/** @param {string} target @param {Record<string, string | undefined>} [headers]
 * @param {{ method?: string, on?: string, routes?: import("../../engine/lib/routes.js").Routes }} [options] */
function ask(target, headers = {}, { method = "GET", on = "several", routes } = {}) {
  const { publicFolder } = on === "several" ? several_site : single_site;
  const table = routes ?? (on === "several" ? several : single);
  const result = answer(
    { method, path: target, headers: { host: HOST, ...headers } },
    { root: publicFolder, routes: table },
  );
  return { ...result, file: result.file && path.relative(publicFolder, result.file) };
}

describe("answer: the one form of an address", () => {
  test("/index.html and /index lead to /, for good, with their query", () => {
    for (const [from, to] of [
      ["/index.html", "/"],
      ["/index", "/"],
      ["/INDEX.HTML", "/"],
      ["/index.html?a=1", "/?a=1"],
    ]) {
      const { status, headers, file } = ask(from);
      assert.equal(status, 301, from);
      assert.equal(headers.Location, to, from);
      assert.equal(file, null, from);
    }
  });

  test("a trailing slash is taken off, for good, with the query", () => {
    for (const [from, to] of [
      ["/en/about/", "/en/about"],
      ["/en/about/?a=1", "/en/about?a=1"],
    ]) {
      const { status, headers } = ask(from);
      assert.equal(status, 301, from);
      assert.equal(headers.Location, to, from);
    }
  });

  test(".html is taken off, for good, with the query", () => {
    for (const [from, to] of [
      ["/en/about.html", "/en/about"],
      ["/en.html", "/en"],
      ["/en/about.html?a=1", "/en/about?a=1"],
      ["/en/About.HTML", "/en/About"],
    ]) {
      const { status, headers } = ask(from);
      assert.equal(status, 301, from);
      assert.equal(headers.Location, to, from);
    }
  });

  test("an address with no extension is the .html file beside it, a folder of that name or not", () => {
    assert.equal(ask("/en/about").file, path.join("en", "about.html"));
    assert.equal(ask("/en/projects").file, path.join("en", "projects.html"));
    assert.equal(
      ask("/en/projects/night-lines").file,
      path.join("en", "projects", "night-lines.html"),
    );
    assert.equal(ask("/en/about").status, 200);
  });

  test("a file with an extension is served as it is", () => {
    assert.equal(ask("/fonts/a.woff2").file, path.join("fonts", "a.woff2"));
    assert.equal(ask("/en/about.md").file, path.join("en", "about.md"));
  });

  test("an encoded name is the name it spells", () => {
    assert.equal(ask("/en/ab%6Fut").file, path.join("en", "about.html"));
  });
});

describe("answer: the root", () => {
  // The first entry of Accept-Language, if the site has it, else the default.
  const cases = [
    [undefined, "/en"],
    ["", "/en"],
    ["ja, zz;q=0.5", "/en"],
    ["de-CH, en;q=0.5", "/de"],
    ["DE", "/de"],
    ["  fr", "/fr"],
    ["en, de;q=0.9", "/en"],
    ["ja, de;q=0.8", "/en"],
    ["den", "/en"],
  ];
  for (const [language, to] of cases) {
    test(`Accept-Language ${JSON.stringify(language)} leads to ${to}`, () => {
      const { status, headers, file } = ask("/", { "accept-language": language });
      assert.equal(status, 302);
      assert.equal(headers.Location, to);
      assert.equal(file, null);
    });
  }

  test("it says to the caches that the answer depends on the language, and keeps the query", () => {
    const { headers } = ask("/?utm=1", { "accept-language": "de" });
    assert.equal(headers.Vary, "Accept-Language");
    assert.equal(headers.Location, "/de?utm=1");
  });

  test("a site of one language has no redirect: the root is its home page", () => {
    const { status, file } = ask("/", {}, { on: "single" });
    assert.equal(status, 200);
    assert.equal(file, "index.html");
  });

  test("the root of a site of one language says Vary too, and is brotli when taken", () => {
    const { headers, file } = ask("/", { "accept-encoding": "br" }, { on: "single" });
    assert.equal(file, "index.html.br");
    assert.equal(headers.Vary, "Accept-Language, Accept-Encoding");
  });
});

describe("answer: the old addresses", () => {
  test("an address with no language leads, for good, to the page in its language", () => {
    for (const [from, to] of [
      ["/about", "/en/about"],
      ["/projekte", "/de/projekte"],
      ["/projekte/nachtlinien", "/de/projekte/nachtlinien"],
      ["/projekte?a=1", "/de/projekte?a=1"],
    ]) {
      const { status, headers, file } = ask(from);
      assert.equal(status, 301, from);
      assert.equal(headers.Location, to, from);
      assert.equal(file, null, from);
    }
  });

  test("any other address with no language is not found", () => {
    assert.equal(ask("/projects").status, 404);
  });

  test("a site of one language has none: its addresses are the pages'", () => {
    const { status, file } = ask("/about", {}, { on: "single" });
    assert.equal(status, 200);
    assert.equal(file, "about.html");
  });
});

describe("answer: brotli", () => {
  test("the .br beside a page is sent when the browser takes brotli, tagged as such", () => {
    const { status, headers, file } = ask("/en/about", { "accept-encoding": "gzip, deflate, br" });
    assert.equal(status, 200);
    assert.equal(file, path.join("en", "about.html.br"));
    assert.equal(headers["Content-Encoding"], "br");
    assert.equal(headers["Content-Type"], "text/html; charset=utf-8");
    assert.equal(headers.Vary, "Accept-Encoding");
  });

  test("the page itself is sent when it does not", () => {
    for (const encoding of [undefined, "gzip", ""]) {
      const { headers, file } = ask("/en/about", { "accept-encoding": encoding });
      assert.equal(file, path.join("en", "about.html"));
      assert.equal(headers["Content-Encoding"], undefined);
    }
  });

  test("a page with no .br is sent as it is, whatever the browser takes", () => {
    const { headers, file } = ask("/en/no-brotli", { "accept-encoding": "br" });
    assert.equal(file, path.join("en", "no-brotli.html"));
    assert.equal(headers["Content-Encoding"], undefined);
  });

  test("a .br asked for by name is sent as what it is", () => {
    const { headers, file } = ask("/en/about.html.br");
    assert.equal(file, path.join("en", "about.html.br"));
    assert.equal(headers["Content-Encoding"], "br");
    assert.equal(headers["Content-Type"], "text/html; charset=utf-8");
  });
});

describe("answer: not found", () => {
  test("an address under /de/ shows the German 404, any other the default language's", () => {
    for (const [target, file] of [
      ["/de/no-such-page", "de/404.html"],
      ["/de/projekte/no-such-page", "de/404.html"],
      ["/fr", "fr/404.html"],
      ["/no-such-page", "en/404.html"],
      ["/en/no-such-page", "en/404.html"],
    ]) {
      const { status, file: found } = ask(target);
      assert.equal(status, 404, target);
      assert.equal(found, path.normalize(file), target);
    }
  });

  test("an address that is only like a language does not take its 404", () => {
    const { status, file } = ask("/deutsch/x");
    assert.equal(status, 404);
    assert.equal(file, path.join("en", "404.html"));
  });

  test("the 404 page is brotli too, when taken", () => {
    const { status, headers, file } = ask("/de/no-such-page", { "accept-encoding": "br" });
    assert.equal(status, 404);
    assert.equal(file, path.join("de", "404.html.br"));
    assert.equal(headers["Content-Encoding"], "br");
  });

  test("a folder is not found, the .htaccess is never sent", () => {
    assert.equal(ask("/fonts").status, 404);
    assert.equal(ask("/medias/").status, 301);
    const hidden = ask("/.htaccess");
    assert.equal(hidden.status, 403);
    assert.equal(hidden.file, null);
  });

  test("a site with no 404 page answers 404 with no file", () => {
    const { status, file } = ask("/no-such-page", {}, { routes: { ...several, notFound: null } });
    assert.equal(status, 404);
    assert.equal(file, null);
  });

  test("a 404 page the build has not written yet is no file either", () => {
    const { status, file } = ask(
      "/it/x",
      {},
      { routes: { ...several, notFound: { en: "en/none.html" } } },
    );
    assert.equal(status, 404);
    assert.equal(file, null);
  });
});

describe("answer: types and caches", () => {
  const types = [
    ["/en/about", "text/html; charset=utf-8"],
    ["/en/about.md", "text/markdown; charset=utf-8"],
    ["/robots.txt", "text/plain; charset=utf-8"],
    ["/llms.txt", "text/plain; charset=utf-8"],
    ["/sitemap.xml", "application/xml"],
    ["/style.css", "text/css"],
    ["/favicon.svg", "image/svg+xml"],
    ["/favicon.png", "image/png"],
    ["/medias/a.avif", "image/avif"],
    ["/medias/a.webp", "image/webp"],
    ["/fonts/a.woff2", "font/woff2"],
    ["/data.bin", "application/octet-stream"],
  ];
  for (const [target, type] of types) {
    test(`${target} is ${type}`, () => {
      assert.equal(ask(target).headers["Content-Type"], type);
    });
  }

  test("fonts and images are cached for a year, nothing else is", () => {
    const year = "public, max-age=31536000, immutable";
    for (const target of ["/fonts/a.woff2", "/medias/a.avif", "/medias/a.webp"]) {
      assert.equal(ask(target).headers["Cache-Control"], year, target);
    }
    for (const target of ["/en/about", "/favicon.svg", "/robots.txt", "/no-such-page"]) {
      assert.equal(ask(target).headers["Cache-Control"], undefined, target);
    }
  });
});

describe("answer: the headers of every answer", () => {
  test("nosniff and the referrer policy are on a page, a redirect, a 404 and a refusal", () => {
    for (const [target, method] of [
      ["/en/about", "GET"],
      ["/en/about.html", "GET"],
      ["/no-such-page", "GET"],
      ["/en/about", "POST"],
    ]) {
      const { headers } = ask(target, {}, { method });
      assert.equal(headers["X-Content-Type-Options"], "nosniff", target);
      assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin", target);
    }
  });

  test("any host but the site's own is told not to index, the port apart", () => {
    for (const host of [
      `preview.${HOST}`,
      "localhost:8000",
      "127.0.0.1",
      `www.${HOST}`,
      undefined,
      "",
    ]) {
      const { headers } = ask("/en/about", { host });
      assert.equal(headers["X-Robots-Tag"], "noindex, nofollow", String(host));
    }
    for (const host of [HOST, `${HOST}:8000`, HOST.toUpperCase()]) {
      const { headers } = ask("/en/about", { host });
      assert.equal(headers["X-Robots-Tag"], undefined, host);
    }
  });

  test("it is on what is served, the 404 page and the Markdown copies included, not on a redirect", () => {
    const own = { host: "localhost:8000" };
    assert.equal(ask("/no-such-page", own).headers["X-Robots-Tag"], "noindex, nofollow");
    assert.equal(ask("/en/about.md", own).headers["X-Robots-Tag"], "noindex, nofollow");
    assert.equal(ask("/en/about/", own).headers["X-Robots-Tag"], undefined);
    assert.equal(ask("/", own).headers["X-Robots-Tag"], undefined);
  });
});

describe("answer: what is refused", () => {
  test("only GET and HEAD are answered", () => {
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      const { status, headers, file } = ask("/en/about", {}, { method });
      assert.equal(status, 405, method);
      assert.equal(headers.Allow, "GET, HEAD", method);
      assert.equal(file, null, method);
    }
  });

  test("a HEAD is answered as a GET is", () => {
    const get = ask("/en/about", { "accept-encoding": "br" });
    const head = ask("/en/about", { "accept-encoding": "br" }, { method: "HEAD" });
    assert.deepEqual(head, get);
  });

  test("a path that leaves public/ is not found, whatever it is made of", () => {
    for (const target of [
      "/../secret.txt",
      "/en/../../secret.txt",
      "/%2e%2e/secret.txt",
      "/%2E%2E/secret.txt",
      "/en/%2e%2e/%2e%2e/secret.txt",
      "/..%2fsecret.txt",
      "/en/..%2f..%2fsecret.txt",
      "/%00",
      "/%zz",
      "//etc/passwd",
      "http://example.org/en/about",
    ]) {
      const { status, file } = ask(target);
      assert.equal(status, 404, target);
      assert.ok(file === null || file.endsWith("404.html"), `${target}: ${file}`);
    }
  });
});

// What a server on `port` answers to a request, through a socket.
/** @param {number} port @param {string} target @param {http.OutgoingHttpHeaders} [headers] @param {string} [method]
 * @returns {Promise<{ status: number | undefined, headers: http.IncomingHttpHeaders, body: string }>} */
function request(port, target, headers = {}, method = "GET") {
  return new Promise((resolve, reject) => {
    http
      .request({ port, host: "127.0.0.1", path: target, method, headers }, (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode,
            headers: response.headers,
            body: Buffer.concat(chunks).toString(),
          }),
        );
      })
      .on("error", reject)
      .end();
  });
}

describe("serve: through a socket", () => {
  test("a page, a redirect and a 404 are sent as answer() says, on any free port", async () => {
    const { publicFolder } = site(pages, several);
    const server = await serve({ root: publicFolder, port: 0 });
    try {
      const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
      assert.ok(port > 0);

      const page = await request(port, "/en/about", { host: HOST, "accept-encoding": "br" });
      assert.equal(page.status, 200);
      assert.equal(page.body, "br about");
      assert.equal(page.headers["content-encoding"], "br");
      assert.equal(page.headers["content-length"], String("br about".length));

      const plain = await request(port, "/en/about", { host: HOST });
      assert.equal(plain.body, "<p>about");

      const redirect = await request(port, "/en/about.html?a=1", { host: HOST });
      assert.equal(redirect.status, 301);
      assert.equal(redirect.headers.location, "/en/about?a=1");
      assert.equal(redirect.body, "");

      const root = await request(port, "/", { host: HOST, "accept-language": "de" });
      assert.equal(root.status, 302);
      assert.equal(root.headers.location, "/de");

      const missing = await request(port, "/de/no-such-page", { host: HOST });
      assert.equal(missing.status, 404);
      assert.equal(missing.body, "<p>404 de");

      const head = await request(port, "/en/about", { host: HOST }, "HEAD");
      assert.equal(head.status, 200);
      assert.equal(head.body, "");
      assert.equal(head.headers["content-length"], String("<p>about".length));

      const outside = await request(port, "/%2e%2e/secret.txt", { host: HOST });
      assert.equal(outside.status, 404);
      assert.doesNotMatch(outside.body, /not for the web/);
    } finally {
      server.close();
    }
  });

  test("the table is read again at every request: a new build is seen with no restart", async () => {
    const { root, publicFolder } = site(pages, several);
    const server = await serve({ root: publicFolder, port: 0 });
    try {
      const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
      assert.equal((await request(port, "/projects", { host: HOST })).status, 404);

      const table = {
        ...several,
        oldAddresses: [{ from: "projects", to: "/en/projects", lang: "en" }],
      };
      fs.writeFileSync(path.join(root, ".cache", "routes.json"), JSON.stringify(table));
      const now = await request(port, "/projects", { host: HOST });
      assert.equal(now.status, 301);
      assert.equal(now.headers.location, "/en/projects");
    } finally {
      server.close();
    }
  });

  test("with no table, nor a whole one, the answer is that it is not ready, not a guess", async () => {
    const { root, publicFolder } = site(pages, null);
    const server = await serve({ root: publicFolder, port: 0 });
    try {
      const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
      assert.equal((await request(port, "/en/about", { host: HOST })).status, 503);
      fs.mkdirSync(path.join(root, ".cache"));
      fs.writeFileSync(path.join(root, ".cache", "routes.json"), '{ "hostname": "stud');
      assert.equal((await request(port, "/en/about", { host: HOST })).status, 503);
    } finally {
      server.close();
    }
  });

  test("a page a build removed is a 404, the server keeps answering", async () => {
    const { publicFolder } = site(pages, several);
    const server = await serve({ root: publicFolder, port: 0 });
    try {
      const { port } = /** @type {import("node:net").AddressInfo} */ (server.address());
      fs.rmSync(path.join(publicFolder, "en", "about.html"));
      const gone = await request(port, "/en/about", { host: HOST });
      assert.equal(gone.status, 404);
    } finally {
      server.close();
    }
  });

  test("a port another program holds is an error, not a second server", async () => {
    const { publicFolder } = site(pages, several);
    const first = await serve({ root: publicFolder, port: 0 });
    try {
      const { port } = /** @type {import("node:net").AddressInfo} */ (first.address());
      await assert.rejects(serve({ root: publicFolder, port }), { code: "EADDRINUSE" });
    } finally {
      first.close();
    }
  });
});

describe("serve.js run as a program", () => {
  const program = path.join(import.meta.dirname, "..", "..", "engine", "lib", "serve.js");

  test("its first line is the port it got, and it answers there until it is stopped", async () => {
    const { publicFolder } = site(pages, several);
    const child = spawn(process.execPath, [program, "0", publicFolder], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    try {
      const first = /** @type {string} */ (
        await new Promise((resolve) => child.stdout.once("data", (chunk) => resolve(String(chunk))))
      );
      assert.match(first, /^[0-9]+\n$/);
      const page = await request(Number(first.trim()), "/en/about", { host: HOST });
      assert.equal(page.status, 200);
      assert.equal(page.body, "<p>about");
    } finally {
      child.kill();
    }
  });

  test("a port held by another program: nothing on stdout, the reason on stderr, status 1", async () => {
    const { publicFolder } = site(pages, several);
    const holder = await serve({ root: publicFolder, port: 0 });
    try {
      const { port } = /** @type {import("node:net").AddressInfo} */ (holder.address());
      const child = spawn(process.execPath, [program, String(port), publicFolder], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      let out = "";
      let err = "";
      child.stdout.on("data", (chunk) => {
        out += chunk;
      });
      child.stderr.on("data", (chunk) => {
        err += chunk;
      });
      const status = await new Promise((resolve) => child.on("close", resolve));
      assert.equal(status, 1);
      assert.equal(out, "");
      assert.match(err, /EADDRINUSE/);
    } finally {
      holder.close();
    }
  });

  test("without a folder or with a port that is not a number, it says how it is used", async () => {
    for (const args of [[], ["0"], ["http", "public"]]) {
      const child = spawn(process.execPath, [program, ...args], {
        stdio: ["ignore", "pipe", "pipe"],
      });
      let err = "";
      child.stderr.on("data", (chunk) => {
        err += chunk;
      });
      const status = await new Promise((resolve) => child.on("close", resolve));
      assert.equal(status, 2, args.join(" "));
      assert.match(err, /Usage/);
    }
  });
});
