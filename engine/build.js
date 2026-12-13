#!/usr/bin/env node

/*
 * engine/build.js — the build of a site that has no build.js of its own: the
 * four steps, in this order, Prepare, Read, Write, Verify (engine/lib/site.js).
 * The values the theme computes itself, for the fields its bricks declare
 * "computed", are its theme/computed.js, when it has one (docs/bricks.md).
 * `md2web build` runs this one unless the site has its own (engine/lib/action.js).
 */

import * as engine from "./index.js";
import { computedOf } from "./lib/computed.js";

const site = engine.prepare();
site.read();
site.write(await computedOf(process.cwd()));
site.verify();
