/* text.js — a text, written: the Write half of what ./markdown.js read. Its
 * blocks become HTML, each brick of the theme making its own, in the language
 * of the page being written; and the page learns which bricks it used, so
 * that it carries their CSS and JavaScript and no others (./theme.js).
 *
 * A block is { html }, what CommonMark wrote, or { brick, values, … }: the
 * brick is handed its values, and put in its place; a block of Markdown
 * ("::: hours") holds blocks of its own, written first and handed to its
 * brick as {{content}}. An image that is a link has the engine's <a> around
 * the whole brick, which knows nothing of it; in a group, around its own
 * piece.
 */

import { escapeAttr } from "./markdown.js";
import { AROUND, indented, render } from "./template.js";

// An image that is a link: the engine's <a> around the brick.
const linked = (html, href) =>
  href ? `<a href="${escapeAttr(href)}">\n${indented(html, "  ")}\n</a>` : html;

// blocks: ./markdown.js's. brick: (name) => the text of that brick for the
// language being written (./theme.js). uses: the Set the page keeps, which
// each brick used is added to, the modifiers of its blocks too.
/** @param {any[]} blocks @param {(name: string) => string} brick @param {Set<string>} uses */
function writeText(blocks, brick, uses) {
  return blocks
    .map((block) => {
      if (block.html !== undefined) return block.html;
      uses.add(block.brick);
      for (const modifier of block.modifiers ?? []) uses.add(modifier);
      const { links } = block;
      // A group's items, each with the link that wraps its own piece; a
      // block of Markdown's content, its own blocks written the same way.
      let { values } = block;
      if (links)
        values = {
          ...values,
          images: values.images.map((image, k) => ({
            ...image,
            [AROUND]: (html) => linked(html, links[k]),
          })),
        };
      if (block.blocks) values = { ...values, content: writeText(block.blocks, brick, uses) };
      return linked(render(brick(block.brick), values, brick), block.href);
    })
    .join("\n");
}

export { writeText };
