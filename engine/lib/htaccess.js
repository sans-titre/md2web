/* htaccess.js — the .htaccess the build writes: engine/docker/apache/.htaccess
 * with the parts that depend on the site filled in, the root's redirect, the
 * addresses with no language, the 404 of each language, the site's host. The
 * rest of the file is the same for every site. It is rendered from the table of
 * addresses (./routes.js) and from nothing else, the table the preview reads
 * too. Step 3, Write (./site-files.js).
 */

import { render } from "./template.js";

const T = "\t";

// "/": the browser's first language, if the site has it, else the default
// language. Only the first of the Accept-Language list is read: a browser puts
// the one its reader prefers first, and "the first, or the default" is a rule a
// person can say in a breath. The weights (q=) are not read. The default
// language needs no rule of its own: it is the fallback. None on a site of one
// language: the root is its home page.
function rootRedirect({ prefixed, languages, defaultLanguage }) {
  if (!prefixed) return "";
  const rules = languages
    .filter((lang) => lang !== defaultLanguage)
    .map((lang) =>
      [
        `${T}RewriteCond %{HTTP:Accept-Language} ^\\s*${lang}\\b [NC]`,
        `${T}RewriteRule ^$ /${lang} [R=302,L]`,
      ].join("\n"),
    );
  return [...rules, `${T}RewriteRule ^$ /${defaultLanguage} [R=302,L]`].join("\n");
}

function oldAddressRules(table, languages) {
  return languages
    .filter((lang) => table.some((r) => r.lang === lang))
    .map((lang) =>
      [
        `${T}# ${lang}`,
        ...table
          .filter((r) => r.lang === lang)
          .map((r) => `${T}RewriteRule ^${r.from}$ ${r.to} [R=301,L]`),
      ].join("\n"),
    )
    .join("\n");
}

// The 404 page, in the language of the URL it answers: /de/… shows the German
// one; any other address, the default language's. None if the site has no such
// page.
function notFound({ notFound: files, languages, defaultLanguage }) {
  if (!files) return "";
  const document = (lang) => `ErrorDocument 404 /${files[lang]}`;
  return [
    document(defaultLanguage),
    ...languages
      .filter((lang) => lang !== defaultLanguage)
      .map((lang) => `<If "%{REQUEST_URI} =~ m#^/${lang}(/|$)#">\n${T}${document(lang)}\n</If>`),
  ].join("\n");
}

// The site has one name: its own host, from site.json's "url". The name with
// "www." added, or taken off when it has it, leads there for good. The target
// is written in full: a redirect made of the path alone is completed by the
// server, which may add its own port.
function oneName(hostname) {
  const other = hostname.startsWith("www.") ? hostname.slice(4) : `www.${hostname}`;
  return [
    `${T}RewriteCond %{HTTP_HOST} ^${other.replace(/\./g, "\\.")}(:[0-9]+)?$ [NC]`,
    `${T}RewriteRule ^ https://${hostname}%{REQUEST_URI} [R=301,L]`,
  ].join("\n");
}

// template: engine/docker/apache/.htaccess. routes: the table of addresses
// (./routes.js). The host goes in the template as a pattern, for the preview
// rule.
function htaccess({ template, routes }) {
  return render(template, {
    host: routes.hostname.replace(/\./g, "\\."),
    one_name: oneName(routes.hostname),
    root_redirect: rootRedirect(routes),
    old_addresses: oldAddressRules(routes.oldAddresses, routes.languages),
    not_found: notFound(routes),
  });
}

export { htaccess };
