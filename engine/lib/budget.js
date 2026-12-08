/* budget.js — what a first visit to a page downloads, weighed against the
 * limit a site sets itself in site.json ("pageWeightLimitKB", ./config.js).
 * Without one, no page is weighed. A page over it fails the build.
 *
 * A first visit downloads the page (brotli, as the server sends it), the fonts
 * it preloads, the images it does not lazy-load, and the favicon, each once.
 * Only this site's files are counted: an image linked from elsewhere (raw HTML
 * in a text) has no size known at build time.
 */

// The value of an attribute in a tag, whatever its quotes and its place.
const attr = (tag, name) => (tag.match(new RegExp(`\\b${name}=["']([^"']*)["']`)) || [])[1];
const local = (url) => url?.startsWith("/") && !url.startsWith("//");

// html: the page as written; htmlBytes: what it weighs on the wire; sizeOf:
// bytes of a URL on this site; extra: bytes of the requests the HTML does not
// name (the favicon). → bytes
/** @param {string} html @param {{ htmlBytes: number, sizeOf: (url: string) => number, extra?: number[] }} options */
function firstVisit(html, { htmlBytes, sizeOf, extra = [] }) {
  const tags = (name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "g"))].map((m) => m[0]);
  const urls = new Set(
    [
      ...tags("link")
        .filter((tag) => attr(tag, "rel") === "preload")
        .map((tag) => attr(tag, "href")),
      ...tags("img")
        .filter((tag) => attr(tag, "loading") !== "lazy")
        .map((tag) => attr(tag, "src")),
    ].filter(local),
  );
  return [htmlBytes, ...[...urls].map(sizeOf), ...extra].reduce((sum, n) => sum + n, 0);
}

export { firstVisit };
