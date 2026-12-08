**Draft** — a research brief, not started.

# How comparable tools describe a brick

Kirby's blueprints came up late: earlier comparisons looked at static
generators (Hugo, Eleventy, Astro, Zola) and at WordPress, and set the CMSs
with forms aside, md2web having none ([interface-output.md](interface-output.md),
"Describe this site"). Yet a `brick.json` is already a blueprint, in JSON
([bricks.md](bricks.md)). The question is not YAML or JSON: it is what a
blueprint says that a `brick.json` does not, and whether md2web needs it.

## Scope

The high limit only: a theme with bricks of its own, Quattro, BL, Léa's
postcard ([css-only-theme.md](css-only-theme.md), "The high limit"). The low
limit, a theme in CSS alone, stays as decided: no file to declare there.

## Questions

1. **Read by a non-technical person.** `md2web.md` asks what a brick's
   description holds to be clear to one. What labels, help texts and
   examples do Kirby blueprints, Grav blueprints, Decap CMS and TinaCMS
   carry, and which of them would fit on the client's one A4 sheet?
2. **Named lines inside a `:::` brick.** Léa's postcard finds its lines by
   their order (ROADMAP, Later). How do Kirby blocks, Hugo shortcodes and
   Markdoc tags name what a block takes, in the text the client writes?
3. **A brick restricting what it holds.** `md2web.md` asks whether a brick
   may restrict the modifiers of its objects (the carousel and its images).
   How do Kirby's block fieldsets, Gutenberg's `allowedBlocks` and Markdoc's
   schema do it?
4. **The format.** The client's header is not YAML ([syntax.md](syntax.md),
   A). If a description grows labels and help texts, does JSON stay, or does
   another format read better to a designer, at the cost of a second set of
   rules?

## Method

Per tool: its docs, cited; then Léa's postcard written in its form, in a
throwaway folder; then what it says against the four questions. End with
one recommendation, and what it changes in `bricks.md`.

## Delivered

A section of this file, then the decision in `bricks.md`; no engine code.
Shared out: the main agent alone, the judgment being the whole of it.
