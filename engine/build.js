#!/usr/bin/env node
/*
 * engine/build.js — the build of a site that has no build.js of its own: the
 * four steps, in this order, Prepare, Read, Write, Verify (engine/lib/site.js),
 * as a site's build.js writes them. A site keeps its own when it has
 * something to add (a "computed" value, docs/bricks.md); `md2web build`
 * runs it when there is one, this one when not (engine/lib/action.js).
 */

import * as engine from "./index.js";

const site = engine.prepare();
site.read();
site.write();
site.verify();
