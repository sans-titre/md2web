/* compress.js — pre-compressed brotli for every page.
 *
 * OVH has no mod_brotli (measured by a probe), but a .br beside every page
 * is served straight from disk by an .htaccess rule: smaller than OVH's gzip,
 * no CPU per request. page() (./site.js) writes it with the page, and the
 * same bytes give the page's weight on the wire (./budget.js): each page is
 * compressed once. Pages only, because that is all the rule serves.
 *
 * How hard it compresses depends on where the pages go. A send compresses
 * at brotli's best, what goes online. A preview, built again at every save,
 * compresses fast: the page a browser decompresses is the same, a little
 * heavier on the wire; the best would be most of a rebuild's time, every
 * page carrying the CSS. Hugo's and Eleventy's servers skip the same kind of
 * work, what only matters online.
 */

import zlib from "node:zlib";

const QUALITY = { send: 11, preview: 5 };

// best: built to be sent (./build-context.js, send).
function brotli(buf, { best = true } = {}) {
  return zlib.brotliCompressSync(buf, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: best ? QUALITY.send : QUALITY.preview,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: buf.length,
    },
  });
}

export { brotli };
