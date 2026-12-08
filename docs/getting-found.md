# Getting found, the artist's way

Draft: a plan, not built, except "For machines" below. In the ROADMAP under
"Features".

A portfolio is only useful if the people looking for the work reach it. The
usual tools for that (ads, bought links, a blog fed on schedule, growth tricks
on social platforms) cost energy or money and work against what an independent
artist's site stands for. This generator takes another line: **be the best
answer to the questions only you can answer, and make that answer easy to read,
to cite and to link to.**

Below, what the generator does for it, and what it leaves to the artist.

## The standard base, kept

Three standard moves are worth their cost, and the generator supports them:

- **Say who, what and where in plain words.** The home page carries a short
  tagline (occupation, city) in its title and its text; the person in the
  structured data has a job title, a home location and the subjects they know.
- **A local business profile** (Google Business Profile, a "service area"
  business needs no shop) is what makes a site appear on searches that name a
  city. Outside the generator, free, and the single strongest local signal.
- **Links from local, relevant sites**: the venues that showed the work, the
  shops that sell it, the collectives around it.

What it leaves out on purpose: ads, bought links, filler content.

## Own your vocabulary

Generic searches ("photographer" + a city) are won by whoever has the most
links and reviews. **Specific searches are won by whoever answers them best**,
and an artist who works inside a scene knows words, places, events and people
that nobody else documents. Those are searches an artist can rank first on.

The generator turns that into a collection of its own: **field notes**, a
glossary that grows into an investigation log.

## Be quotable: the facts page

Search engines and AI assistants answer questions by quoting pages that state
facts plainly. Every site gets a **facts page**: who, what, since when, where,
the publications, the shows, the contact, written as short statements under
question-shaped headings ("Who documents …?"), each answered in its first
sentence. It is the page an assistant quotes when someone asks about the
artist, and the one a journalist copies from.

Its structured data (`ProfilePage`, `Person`) carries the same facts, and the
same sentence should appear word for word wherever the artist presents
themselves (social profiles, shops, publishers' pages): a consistent
description across the web is how an engine becomes sure of who someone is.

## Show the weight

Every page states its own weight and EcoIndex grade in its footer, computed at
build: what a first visit actually downloads (HTML, fonts, the images shown at
once), not a flattering subset. It is true, it is unusual, and it is the kind
of detail people share and sites about a lighter web link to.

## The generator as a link network

Sites built with this generator may keep a small "made with" credit in their
footer (opt-in, one setting). It links to the project, whose own page links to
the sites made with it: a network of links between independent, light,
artist-run sites, which is close to the definition of a link worth having.

## Credit, and link, the people in the work

A credit per image (see [`are-na.md`](are-na.md)) names each photographer or
author, with a link to their site when they have one. Credits are fair, and
links between collaborators are links between real, related sites.

## Print the address

Every printed object (a zine, a book, a poster) is a small sign. A short,
readable address in its colophon, and a QR code, bring direct visits and
searches for the artist's name, which engines read as notoriety.

## For machines

Already part of the generator: one URL per language with `hreflang`, a
sitemap, `llms.txt`, the Markdown source of every page, schema.org structured
data, a `robots.txt` that lets search and the assistants that cite pages in,
and keeps AI training crawlers out when the artist says so.

`llms.txt` has one section per page but the home, out of the nav or not,
listing the pages that have a text. Its introduction, if the site wants one,
is `llmsIntro` in `content/site.md`, translated like the description.

## What to expect

Indexing takes days. The artist's own name ranks within weeks. Specific
searches (the scene's words, places and events) can be won within months, by
writing. Generic searches depend on links and time, and nothing in the code
replaces them.
