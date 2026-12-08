/* errors.js — what a failure says. A catch gets whatever was thrown: for a
 * tool the engine ran (vips, ffmpeg, lftp), its stderr is the useful part,
 * for anything else the error's message. */

// → the text to show for a thrown value.
/** @param {unknown} error */
function messageOf(error) {
  const failure = /** @type {{ stderr?: unknown, message?: unknown } | null} */ (error);
  return String(failure?.stderr || failure?.message || error);
}

export { messageOf };
