/* strip.js — drops comments from the templates, the CSS and the JS as
 * the build reads them. The sources keep theirs; the pages never carry them. */

function tidy(text) {
  return `${text
    .replace(/^[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}

function stripHtml(html) {
  return tidy(
    html.replace(/^[ \t]*<!--[\s\S]*?-->[ \t]*\r?\n?/gm, "").replace(/<!--[\s\S]*?-->/g, ""),
  );
}

function stripCss(css) {
  return tidy(css.replace(/\/\*[\s\S]*?\*\//g, ""));
}

// Both patterns are anchored to the start of a line: that is what keeps the
// second one from eating the // of an https:// inside a string. A comment
// sitting after code on the same line survives, which is the safe failure.
function stripJs(js) {
  return tidy(
    js.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*\r?\n?/gm, "").replace(/^[ \t]*\/\/.*\r?\n?/gm, ""),
  );
}

export { stripCss, stripHtml, stripJs };
