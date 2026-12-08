#!/usr/bin/env node
/*
 * build.js — this site's build. The engine (engine/) does the rest, in four
 * steps, in this order: Prepare, Read, Write, Verify (engine/lib/site.js).
 * What the pages are made of is said by theme/theme.json ("pages"), what they
 * say by the files of content/. A value a brick declares "computed" is the
 * site's own, given to write() by brick (docs/bricks.md):
 *   site.write({ project: (values, page, lang) => ({ age: "…" }) });
 *
 * Usage: make build
 */

import * as engine from './engine/index.js';

const site = engine.prepare();
site.read();
site.write();
site.verify();
