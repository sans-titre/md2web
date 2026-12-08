/* ask.js — a question put to the person at the terminal, and the line they
 * type in answer: Node's readline, nothing more. An action that asks is handed
 * this (cli.js hands it only where a person can answer: stdin a terminal, no
 * --json), so that a test passes an answer of its own. The question goes to
 * stderr, as md2pdf's does: stdout is the command's answer, and may be piped.
 *
 * → the line typed, which is "" for nothing typed or for the end of the
 * input (Ctrl+D): an action reads that as the answer that changes nothing. */

import readline from "node:readline/promises";

/** @param {string} question @param {{ input?: NodeJS.ReadableStream, output?: NodeJS.WritableStream }} [streams] @returns {Promise<string>} */
async function terminalAsk(question, { input = process.stdin, output = process.stderr } = {}) {
  const lines = readline.createInterface({ input, output });
  // Ctrl+C is the person giving up, not the end of the input: the command
  // stops, with nothing written yet, as a shell's 130 says.
  lines.once("SIGINT", () => {
    lines.close();
    process.exit(130);
  });
  // A question left waiting when the input ends is never settled by readline.
  const ended = new Promise((resolve) => lines.once("close", () => resolve("")));
  try {
    return await Promise.race([lines.question(question), ended]);
  } finally {
    lines.close();
  }
}

export { terminalAsk };
