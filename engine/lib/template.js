/* template.js — template engine: replaces every {{key}} with its value, a
 * {{key.part}} with that part of it ({{image.src}}). A forgotten key fails
 * the build instead of shipping an empty hole.
 *
 * One brick inside another: {{> name list}} puts the piece name once per item
 * of the value list, each item being that piece's values (Mustache's sections,
 * Handlebars' each), one under the other, at the indentation of the line it is
 * written in, alone there or among other HTML. {{> name key="value"}} is
 * another thing, resolved once when the theme is loaded (./bricks.js). An
 * item of a list may carry, under the symbol AROUND, a function that wraps the
 * piece once it is written (an image that is a link, in a group: the engine's
 * <a> around the whole piece, which knows nothing of it).
 *
 * A value is a value, never a piece of HTML the theme cannot see. What is
 * not there is null, and a null takes the smallest thing around it away: its
 * attribute (aria-current="{{current}}" goes when there is none), or else its
 * line (<figcaption>{{caption}}</figcaption>). An attribute that holds a
 * {{key}} has the spaces at its edges trimmed: class="image {{class}}" is
 * class="image" when there is no class, and class="{{class}}" no attribute
 * at all: an empty class says nothing, where an empty alt does.
 *
 * What makes the pages readable lives here, in one rule: a {{key}} alone on
 * its line takes the line's indentation, each line of its value indented by
 * it, and the line goes if the value is empty. So a value is written with no
 * indentation of its own, wherever it ends up, and the templates read as the
 * page does. (Mustache does the same for a partial on a line of its own.)
 * A {{key}} in the middle of a line is put in as it is.
 *
 * A part written under a condition: {{#key}}…{{/key}} keeps it when the value
 * is there and not empty (a list of none, an empty text, false and null being
 * empty), {{^key}}…{{/key}} when it is empty (Mustache's sections and inverted
 * sections). A condition only, the values inside staying the brick's: a list
 * is gone over by {{> name list}}. A tag alone on its line takes the line
 * away with it, as Mustache's do. Sections nest; one left open fails when the
 * theme is loaded (unclosedSection, ./bricks.js).
 *
 * What is put in is never read again as a template: a text that writes
 * {{title}}, to speak of templates, shows it. */

// A section's tag alone on its line: the tag, its line gone.
const SECTION_LINE = /^[ \t]*(\{\{[#^/][\w.]+\}\})[ \t]*(?:\r?\n|$)/gm;
// The innermost section: its tag, its key, then what it holds, which opens
// no other section, up to its closing tag.
const SECTION = /\{\{([#^])([\w.]+)\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\2\}\}/;
// Any section's tag, left once every section is resolved: one not closed.
const SECTION_TAG = /\{\{[#^/][\w.]+\}\}/;
const EACH = /^([ \t]*)\{\{>\s*([\w-]+)\s+([\w.]+)\s*\}\}[ \t]*(\r?\n|$)/gm;
const EACH_AMONG = /^.*\{\{>\s*[\w-]+\s+[\w.]+\s*\}\}.*$/gm;
const EACH_CALL = /\{\{>\s*([\w-]+)\s+([\w.]+)\s*\}\}/g;
const ATTRIBUTE = /(\s+)([\w:-]+)="([^"]*\{\{[\w.]+\}\}[^"]*)"/g;
const LINE = /^.*\{\{[\w.]+\}\}.*(?:\r?\n|$)/gm;
const STANDALONE = /^([ \t]*)\{\{([\w.]+)\}\}[ \t]*(\r?\n|$)/gm;
const INLINE = /\{\{([\w.]+)\}\}/g;
// The mark of what is held, which no text holds.
const HELD = /\0(\d+)\0/g;
const INLINE_OR_HELD = new RegExp(`${INLINE.source}|${HELD.source}`, "g");

// text with every line, the empty ones aside, behind `indent`.
const indented = (text, indent) =>
  text
    .split("\n")
    .map((line) => (line ? indent + line : line))
    .join("\n");

// What an item of a list carries to wrap its own rendering: (html) => html.
const AROUND = Symbol("around");

// A {{key}} with no value: the template's mistake, told with its file by
// whoever knows it (./theme.js). known: the keys it is given; piece: the piece
// it is in, when one put in by {{> piece list}}.
class MissingValue extends Error {
  /** @param {string} key @param {string[]} known */
  constructor(key, known) {
    super(`template: no value for {{${key}}}`);
    this.key = key;
    this.known = known;
    /** @type {string | undefined} */
    this.piece = undefined;
  }
}

// template with its sections resolved, the innermost first: each one's part
// kept when keep(sign, key) says so, else taken away.
/** @param {string} template @param {(sign: string, key: string) => boolean} keep */
function sections(template, keep) {
  let kept = template.replace(SECTION_LINE, "$1");
  while (SECTION.test(kept))
    kept = kept.replace(SECTION, (_whole, sign, key, inside) => (keep(sign, key) ? inside : ""));
  return kept;
}

// piece: name → the text of that piece, for a {{> name list}}.
/** @param {string} template @param {Record<string, any>} values @param {(name: string) => string} [piece] */
function render(template, values, piece) {
  const found = (key) =>
    key
      .split(".")
      .reduce(
        (part, name) =>
          part != null && Object.hasOwn(Object(part), name) ? part[name] : undefined,
        values,
      );
  const value = (key) => {
    const at = found(key);
    if (at === undefined) throw new MissingValue(key, Object.keys(values));
    return at === null ? "" : String(at);
  };
  // Whether a text holds a {{key}} that is null, a value not there.
  const absent = (text) => [...text.matchAll(INLINE)].some(([, key]) => found(key) === null);
  // What is put in waits here until the template is read to its end, a mark in
  // its place: the template's own lines stay as they are, and nothing put in
  // is read as a template.
  /** @type {string[]} */
  const held = [];
  const hold = (text) => (text ? `\0${held.push(text) - 1}\0` : "");
  // A line, with its indentation, or nothing when its text is empty.
  const line = (text, indent, newline) => (text ? `${hold(indented(text, indent))}${newline}` : "");
  // The piece `name`, once per item of the list `key`.
  const each = (name, key) => {
    const items = found(key);
    if (!Array.isArray(items))
      throw new Error(`template: {{> ${name} ${key}}}, but ${key} is not a list`);
    if (!piece) throw new Error(`template: {{> ${name} ${key}}}, but no piece to put in`);
    return items
      .map((item) => {
        let html;
        try {
          html = render(piece(name), item, piece).trimEnd();
        } catch (error) {
          if (error instanceof MissingValue && !error.piece) error.piece = name;
          throw error;
        }
        return item[AROUND] ? item[AROUND](html) : html;
      })
      .join("\n");
  };
  // The value of a section: kept when there and not empty.
  const shown = (key) => {
    const at = found(key);
    if (at === undefined) throw new MissingValue(key, Object.keys(values));
    return Array.isArray(at) ? at.length > 0 : at != null && at !== false && at !== "";
  };
  return sections(template, (sign, key) => shown(key) === (sign === "#"))
    .replace(EACH, (_line, indent, name, key, newline) => line(each(name, key), indent, newline))
    .replace(EACH_AMONG, (whole) => {
      const [indent] = whole.match(/^[ \t]*/) ?? [""];
      return whole.replace(EACH_CALL, (_call, name, key) =>
        hold(indented(each(name, key), indent).slice(indent.length)),
      );
    })
    .replace(ATTRIBUTE, (_attribute, space, name, text) => {
      if (absent(text)) return "";
      // Whole, a piece already put in with it, for its edges to be trimmed.
      const shown = text
        .replace(INLINE_OR_HELD, (_m, key, at) => (key ? value(key) : held[Number(at)]))
        .trim();
      return name === "class" && !shown ? "" : `${space}${name}="${hold(shown)}"`;
    })
    .replace(LINE, (whole) => (absent(whole) ? "" : whole))
    .replace(STANDALONE, (_line, indent, key, newline) =>
      // Blank lines around a multi-line value are not part of it.
      line(value(key).replace(/^\n+/, "").trimEnd(), indent, newline),
    )
    .replace(INLINE, (_match, key) => hold(value(key)))
    .replace(HELD, (_mark, at) => held[Number(at)]);
}

// The first section tag of a template that is not closed, or opened in
// another's place (no section left once each is resolved): → the tag, or "".
/** @param {string} template */
function unclosedSection(template) {
  return sections(template, () => false).match(SECTION_TAG)?.[0] ?? "";
}

export { AROUND, indented, MissingValue, render, unclosedSection };
