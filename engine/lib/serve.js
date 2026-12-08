/* serve.js — the preview: public/ answered the way the host answers it, by
 * Node alone. The host's answers are the .htaccess the build writes
 * (engine/docker/apache/.htaccess); what depends on the site is the table of
 * addresses the build also writes (./routes.js, .cache/routes.json); the rules
 * that are the same for every site are written here as code, each beside the
 * section of the template it mirrors. `make check` asks Apache and this the
 * same questions (dev/make/check.sh), so they stay one.
 *
 * Run as a program:   node engine/lib/serve.js <port> <public folder>
 * it binds the port (0: any free one), prints the port it got on its first
 * line, and serves until it is stopped. The table is read again at every
 * request, so a build that rewrote it is seen at once, with no restart.
 *
 * Left out, the host's alone, which nothing on a local address needs: HTTPS,
 * the one name of the site (www.), the refusal of a copy of the site in a
 * subfolder, gzip.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sitePaths } from "./paths.js";

/** @typedef {{ status: number, headers: Record<string, string>, file: string | null }} Answer
 * file: the file whose bytes are the body, none when the answer has no body */
/** @typedef {{ method?: string, path: string, headers?: Record<string, string | string[] | undefined> }} Request
 * path: the request target, with its query; headers: as Node names them, in
 * lower case */

// .htaccess, "Content types OVH does not know", and AddDefaultCharset: avif,
// webp, woff2, svg and the Markdown copies are typed by the template; html and
// text are utf-8, as it says. The others are the host's own, for what a site
// may hold; a type it does not know is left as bytes.
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".avif": "image/avif",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
  ".xml": "application/xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
};
const BYTES = "application/octet-stream";

// The only address the preview answers on: this machine's own.
const LOOPBACK = "127.0.0.1";

// .htaccess, "Immutable assets": cached for a year.
const YEAR = "public, max-age=31536000, immutable";
const IMMUTABLE = /\.(woff2|avif|webp)$/;

// A regular file, not a folder.
function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

// The request's header, as text: "" when the browser sent none.
const header = (request, name) => String(request.headers?.[name] ?? "");

// The path of the request, decoded: what the host's rules and its files see.
// None when it cannot be an address of the site: not a path, a bad escape, a
// NUL, or an encoded slash (the host refuses those too).
function decode(pathname) {
  if (!pathname.startsWith("/") || /%2f/i.test(pathname)) return null;
  try {
    const decoded = decodeURIComponent(pathname);
    return decoded.includes("\0") ? null : decoded;
  } catch {
    return null;
  }
}

// .htaccess, "The root: a language chosen for the reader": the browser's first
// language, if the site has it, else the default language. Only the first
// entry of Accept-Language is read, the weights are not: `fr-CH, en;q=0.5` is
// French, `ja, fr` is the default.
function rootLanguage({ languages, defaultLanguage }, acceptLanguage) {
  const first = languages.find(
    (lang) => lang !== defaultLanguage && new RegExp(`^\\s*${lang}\\b`, "i").test(acceptLanguage),
  );
  return first ?? defaultLanguage;
}

// The language of an address that is not found: /de/… shows the German 404, any
// other address the default language's (.htaccess, the end: the 404 page, in
// the language of the URL it answers).
function notFoundLanguage({ languages, defaultLanguage }, uri) {
  const own = languages.find(
    (lang) => lang !== defaultLanguage && (uri === `/${lang}` || uri.startsWith(`/${lang}/`)),
  );
  return own ?? defaultLanguage;
}

// The file a path leads to, in root: the file itself, else the page it is the
// address of (.htaccess, "The mapping itself": /works/night-train is
// works/night-train.html, URL unchanged). "/" is the root's index.html, which
// a site of one language has, the host's DirectoryIndex. None when the path
// leaves root (`..`, an encoded one): never served.
function fileOf(root, decoded) {
  const target = path.resolve(root, `.${decoded}`);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  if (decoded === "/")
    return isFile(path.join(root, "index.html")) ? path.join(root, "index.html") : null;
  return [target, `${target}.html`].find(isFile) ?? null;
}

// What the answer to a request is, from the request, the site's public/ folder
// and its table of addresses (./routes.js). The rules are the template's, in
// the template's order. It asks the file system which files exist and reads no
// file: the program sends the one `file` names.
// → { status, headers, file }
/** @param {Request} request @param {{ root: string, routes: import("./routes.js").Routes }} site @returns {Answer} */
function answer(request, site) {
  const { routes } = site;
  const root = path.resolve(site.root);
  const target = request.path;
  const at = target.indexOf("?");
  const pathname = at < 0 ? target : target.slice(0, at);
  const query = at < 0 ? "" : target.slice(at);

  /** @param {number} status @param {Record<string, string>} [extra] @param {string | null} [file] @returns {Answer} */
  function reply(status, extra = {}, file = null) {
    // .htaccess, "Security headers that cost nothing": on every answer.
    /** @type {Record<string, string>} */
    const headers = {
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    };
    // .htaccess, "/" answers by the browser's language: said to the caches, on
    // every answer to "/".
    const vary = [
      ...(pathname === "/" ? ["Accept-Language"] : []),
      ...(extra.Vary ? [extra.Vary] : []),
    ];
    Object.assign(headers, extra);
    if (vary.length) headers.Vary = vary.join(", ");
    return { status, headers, file };
  }

  // The query goes along: the host's redirects keep it.
  const redirect = (/** @type {number} */ status, /** @type {string} */ to) =>
    reply(status, { Location: to + query });

  // A page, or any file, as the host sends it: its type, brotli when the
  // browser takes it, the year's cache on what never changes, and a word to
  // the search engines on any host but the site's own.
  function send(status, page) {
    const extra = {};
    let file = page;
    // .htaccess, "Pre-compressed brotli": the .br the build wrote beside a page,
    // when the browser takes brotli ("br" anywhere in Accept-Encoding).
    if (
      page.endsWith(".html") &&
      /br/.test(header(request, "accept-encoding")) &&
      isFile(`${page}.br`)
    ) {
      file = `${page}.br`;
    }
    // .htaccess, the block after it: the .br is still HTML, tagged as brotli.
    const brotli = file.endsWith(".html.br");
    if (brotli) {
      extra["Content-Encoding"] = "br";
      extra.Vary = "Accept-Encoding";
    }
    extra["Content-Type"] =
      TYPES[path.extname(brotli ? file.slice(0, -3) : file).toLowerCase()] ?? BYTES;
    // .htaccess, "Immutable assets".
    if (IMMUTABLE.test(file)) extra["Cache-Control"] = YEAR;
    // .htaccess, "A preview is for looking at, not for finding": any host but
    // the site's own, whatever port it has, is told not to index. The host sets
    // it on what it serves, the 404 page included, not on a redirect.
    const host = header(request, "host")
      .toLowerCase()
      .replace(/:[0-9]+$/, "");
    if (host !== routes.hostname.toLowerCase()) extra["X-Robots-Tag"] = "noindex, nofollow";
    return reply(status, extra, file);
  }

  // .htaccess, the end: the 404 page, in the language of the URL it answers
  // (none if the site has no 404 page).
  function notFound(uri) {
    const pages = routes.notFound;
    if (!pages) return reply(404);
    const page = path.join(root, pages[notFoundLanguage(routes, uri)]);
    return isFile(page) ? send(404, page) : reply(404);
  }

  // Not the host's: a preview is looked at, nothing is sent to it.
  if (request.method !== "GET" && request.method !== "HEAD") {
    return reply(405, { Allow: "GET, HEAD" });
  }

  // .htaccess, "One form, enforced by redirect": the same page has one
  // address, the other forms lead to it, for good, in this order.
  // /index.html and /index → /
  if (/^\/+index(\.html)?$/i.test(pathname)) return redirect(301, "/");
  // /works/ → /works
  const slashed = pathname.match(/^\/(.+)\/$/);
  if (slashed) return redirect(301, `/${slashed[1]}`);
  // /works/night-train.html → /works/night-train
  const extension = pathname.match(/^\/+(\S*?)\.html$/i);
  if (extension) return redirect(301, `/${extension[1]}`);

  // .htaccess, "The root: a language chosen for the reader": a 302, the answer
  // depends on who asks. None on a site of one language: its root is its home
  // page.
  if (pathname === "/" && routes.prefixed) {
    return redirect(302, `/${rootLanguage(routes, header(request, "accept-language"))}`);
  }

  const decoded = decode(pathname);
  if (decoded === null) return notFound(pathname);

  // .htaccess, "Addresses with no language in them": led for good to the page
  // in the language that name is in; any other address with no language is a
  // 404, below.
  const old = routes.oldAddresses.find((row) => row.from === decoded.slice(1));
  if (old) return redirect(301, old.to);

  // .htaccess, "The mapping itself" and "Pre-compressed brotli".
  const file = fileOf(root, decoded);
  if (!file) return notFound(decoded);
  // httpd's own rule, not the template's: a file named .ht… is never served.
  if (path.basename(file).startsWith(".ht")) return reply(403);
  return send(200, file);
}

// The table of addresses of the site whose public/ is `root`, written by its
// build (paths.js ROUTES): the folder beside public/, .cache/. → the table, or
// null while there is none (not built yet) or it is not whole.
function readRoutes(root) {
  try {
    return JSON.parse(fs.readFileSync(sitePaths(path.dirname(root)).ROUTES, "utf8"));
  } catch {
    return null;
  }
}

// Sends what answer() says: the file's bytes, but for a HEAD.
function handle(root) {
  return (
    /** @type {http.IncomingMessage} */ request,
    /** @type {http.ServerResponse} */ response,
  ) => {
    const routes = readRoutes(root);
    if (!routes) {
      response.writeHead(503, { "Retry-After": "1", "Content-Length": 0 }).end();
      return;
    }
    const { status, headers, file } = answer(
      { method: request.method, path: request.url ?? "/", headers: request.headers },
      { root, routes },
    );
    let size = 0;
    try {
      size = file ? fs.statSync(file).size : 0;
    } catch {
      // Gone since answer() looked: a build is rewriting public/.
      response.writeHead(404, { "Content-Length": 0 }).end();
      return;
    }
    response.writeHead(status, { ...headers, "Content-Length": size });
    if (!file || request.method === "HEAD") {
      response.end();
      return;
    }
    fs.createReadStream(file)
      .on("error", () => response.destroy())
      .pipe(response);
  };
}

// The server of the site whose public/ folder is `root`, listening on `port`
// (0: any free one), on this machine only (127.0.0.1): a preview shows the
// drafts, which no one else on the network is meant to see, as hugo server and
// zola serve bind by default. → the server once it listens, its address()
// says the port it got.
/** @param {{ root: string, port?: number }} options @returns {Promise<http.Server>} */
function serve({ root, port = 0 }) {
  const server = http.createServer(handle(path.resolve(root)));
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, LOOPBACK, () => resolve(server));
  });
}

// Run as a program: node engine/lib/serve.js <port> <public folder>. The port it
// got is its first line, what the CLI reads; a port held by another program
// is an error on stderr and exit status 1, nothing printed.
async function main() {
  const [port, folder] = process.argv.slice(2);
  if (!folder || !/^[0-9]+$/.test(port ?? "")) {
    console.error("Usage: node engine/lib/serve.js <port> <public folder>");
    process.exit(2);
  }
  try {
    const server = await serve({ root: folder, port: Number(port) });
    const { port: bound } = /** @type {import("node:net").AddressInfo} */ (server.address());
    console.log(bound);
  } catch (error) {
    console.error(`serve: ${/** @type {NodeJS.ErrnoException} */ (error).code ?? error}`);
    process.exit(1);
  }
}

// Run as a program: its real path, run through a link too (an example's engine/).
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}

export { answer, serve };
