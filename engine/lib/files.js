/* files.js — reading text and JSON files. */

import fs from "node:fs";
import { fail } from "./designer.js";
import { messageOf } from "./errors.js";

function readText(path) {
  return fs.readFileSync(path, "utf8");
}

function readJson(path) {
  try {
    return JSON.parse(readText(path));
  } catch (e) {
    fail("json-invalid", { path, why: messageOf(e) });
  }
}

export { readJson, readText };
