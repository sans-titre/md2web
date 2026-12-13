/* paths.js — project locations. Everything else refers to this rather than
 * recomputing paths. The engine's own files sit beside this file; a site's
 * are found from its folder, given by whoever starts the work (./site.js
 * prepare(), ../cli.js), never read from the process at load. */

import fs from "node:fs";
import path from "node:path";

const ENGINE = path.join(import.meta.dirname, "..");
// The folder that holds the engine: md2web's own checkout, where the package
// puts the engine (/usr/lib/md2web), or a site that holds a copy of it.
const MD2WEB = path.join(ENGINE, "..");
// What the package writes beside its engine to say its version
// (./version.js): a checkout and a site's copy of the engine have none.
const PACKAGE_VERSION = path.join(MD2WEB, "package-version");
const HTACCESS = path.join(ENGINE, "docker", "apache", ".htaccess");
// The bricks the engine ships, written as a theme's are (./bricks.js).
const ENGINE_BRICKS = path.join(ENGINE, "bricks");

// The places of the site in `root`. → { ROOT, SITE, CONTENT, THEME, … }
function sitePaths(root) {
  const ROOT = path.resolve(root);
  const THEME = path.join(ROOT, "theme");
  const CONTENT = path.join(ROOT, "content");
  const CACHE = path.join(ROOT, ".cache");
  return {
    ROOT,
    SITE: path.join(ROOT, "site.json"), // the designer's settings of this site (./config.js)
    CONTENT,
    SITE_TEXT: path.join(CONTENT, "site.md"), // the client's words for the whole site (./content.js)
    THEME, // the theme: style.css, fonts, and if it wants them theme.json and bricks/
    THEME_SETTINGS: path.join(THEME, "theme.json"), // what holds for the whole theme, optional (./theme-settings.js)
    COMPUTED: path.join(THEME, "computed.js"), // the values the theme computes itself, optional (./computed.js)
    BRICKS: path.join(THEME, "bricks"), // the theme's pieces of HTML, one folder each, optional (./bricks.js)
    OUTPUT: path.join(ROOT, "public"),
    CACHE, // converted images and videos, kept between builds
    ROUTES: path.join(CACHE, "routes.json"), // the table of addresses the preview reads, not sent (./routes.js)
    PREVIEW: path.join(CACHE, "preview.json"), // the pid and port of the preview that runs (./preview.js)
    BUILDING: path.join(CACHE, "building"), // the pid of the build that runs (./one-build.js)
    HOST: path.join(ROOT, "deploy", ".env"), // where the site is sent, and the login there (./host.js)
    KNOWN_HOSTS: path.join(ROOT, "deploy", "known_hosts"), // the key of that server, over sftp
    FONTS: path.join(THEME, "fonts"),
    FAVICON: path.join(THEME, "favicon.svg"), // the PNG fallback is rendered from it
    SHARE_CARD: path.join(THEME, "share-card.svg"), // the card a shared link shows, rasterized to public/share-card.png
    STYLE: path.join(THEME, "style.css"), // the designer's sheet, after every brick's (./theme.js)
  };
}

// Whether `root` holds git's history: md2web's checkout, which makes a new
// site with git subtrees (./new-site.js). The package holds none.
/** @param {string} [root] */
function isCheckout(root = MD2WEB) {
  return fs.existsSync(path.join(root, ".git"));
}

/** @typedef {ReturnType<typeof sitePaths>} SitePaths */

export { ENGINE_BRICKS, HTACCESS, isCheckout, MD2WEB, PACKAGE_VERSION, sitePaths };
