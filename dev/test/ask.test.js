import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { describe, test } from "node:test";
import { terminalAsk } from "../../engine/lib/ask.js";

// A terminal that is two streams: what is typed, and what is shown.
function terminal() {
  const input = new PassThrough();
  const output = new PassThrough();
  let shown = "";
  output.on("data", (chunk) => {
    shown += chunk;
  });
  return { input, output, shown: () => shown };
}

describe("a question put at the terminal", () => {
  test("is shown, and the line typed is the answer", async () => {
    const { input, output, shown } = terminal();
    const asked = terminalAsk("Numbers? ", { input, output });
    setImmediate(() => input.write("1 3\n"));
    assert.equal(await asked, "1 3");
    assert.match(shown(), /Numbers\? /);
  });

  test("nothing typed is an empty answer", async () => {
    const { input, output } = terminal();
    const asked = terminalAsk("Numbers? ", { input, output });
    setImmediate(() => input.write("\n"));
    assert.equal(await asked, "");
  });

  test("the end of the input is an empty answer, not a question left waiting", async () => {
    const { input, output } = terminal();
    const asked = terminalAsk("Numbers? ", { input, output });
    setImmediate(() => input.end());
    assert.equal(await asked, "");
  });

  test("a second question after the first is answered by the next line", async () => {
    const { input, output } = terminal();
    const first = terminalAsk("First? ", { input, output });
    setImmediate(() => input.write("x\n"));
    assert.equal(await first, "x");
    const second = terminalAsk("Second? ", { input, output });
    setImmediate(() => input.write("2\n"));
    assert.equal(await second, "2");
  });

  test("a password is taken without being shown", async () => {
    const { input, output, shown } = terminal();
    const asked = terminalAsk("Password: ", { input, output, hidden: true });
    setImmediate(() => input.write("s3cret#$\n"));
    assert.equal(await asked, "s3cret#$");
    assert.equal(shown(), "Password: \n");
  });
});
