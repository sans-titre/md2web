import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, before, beforeEach, describe, test } from "node:test";
import {
  askHost,
  isAddress,
  keepHost,
  keepKey,
  knownHost,
  serverKey,
} from "../../engine/lib/host.js";
import { sitePaths } from "../../engine/lib/paths.js";
import { speak } from "../../engine/lib/refusal.js";
import { withTools } from "./support.js";

/** @type {ReturnType<typeof sitePaths>} */
let paths;
beforeEach(() => {
  paths = sitePaths(fs.mkdtempSync(path.join(os.tmpdir(), "md2web-host-")));
  speak("en");
});
afterEach(() => {
  fs.rmSync(paths.ROOT, { recursive: true, force: true });
  for (const name of ["SEND_URL", "SEND_TARGET", "SEND_USER", "SEND_PASSWORD"])
    delete process.env[name];
});

/** @param {string} text @param {number} [mode] */
function env(text, mode = 0o600) {
  fs.mkdirSync(path.dirname(paths.HOST), { recursive: true });
  fs.writeFileSync(paths.HOST, text, { mode });
}
const modeOf = (/** @type {string} */ file) => fs.statSync(file).mode & 0o777;

// Answers given one after the other, and the questions they answer.
/** @param {string[]} answers */
function person(answers) {
  /** @type {{ question: string, hidden: boolean }[]} */
  const questions = [];
  return {
    questions,
    ask: async (/** @type {string} */ question, { hidden = false } = {}) => {
      questions.push({ question, hidden });
      return answers.shift() ?? "";
    },
  };
}

const HOST = { url: "sftp://ftp.example.org", target: "www", user: "marie", password: "secret" };

describe("what deploy/.env says of the host", () => {
  test("the four values, with nothing missing", () => {
    env(
      "URL_production=sftp://ftp.example.org\nTARGET_production=www\nUSER_production=marie\nPASSWORD_production=secret\n",
    );
    assert.deepEqual(knownHost(paths), { known: HOST, missing: [] });
  });

  test("a password is read as it was typed, whatever it holds", () => {
    const password = `a#b$c$$d "e" 'f' \\g=h`;
    env(`PASSWORD_production=${password}\n`);
    assert.equal(knownHost(paths).known.password, password);
  });

  test("a login and a password alone: the address and the folder are missing, by name", () => {
    env("USER_production=marie\nPASSWORD_production=secret\n");
    assert.deepEqual(knownHost(paths).missing, ["URL_production", "TARGET_production"]);
  });

  test("a comment is no value, and a line written as make writes it is one", () => {
    env("# URL_production=sftp://old.example.org\nURL_production := ftp://ftp.example.org\r\n");
    assert.equal(knownHost(paths).known.url, "ftp://ftp.example.org");
  });

  test("a host handed over in the environment is never given the file's password", () => {
    env("USER_production=marie\nPASSWORD_production=secret\n");
    process.env.SEND_URL = "ftp://other.example.org";
    const { known, missing } = knownHost(paths);
    assert.deepEqual(known, { url: "ftp://other.example.org" });
    assert.deepEqual(missing, ["SEND_TARGET", "SEND_USER"]);
  });
});

describe("what is asked", () => {
  test("the four, once, the password hidden", async () => {
    const { ask, questions } = person(["sftp://ftp.example.org", "www", "marie", "secret"]);
    assert.deepEqual((await askHost(ask, {}))?.host, HOST);
    assert.match(questions[0].question, /^Where does your site go\?.*\nAddress/);
    assert.deepEqual(
      questions.map(({ hidden }) => hidden),
      [false, false, false, true],
    );
  });

  test("only what is missing", async () => {
    const { ask, questions } = person(["sftp://ftp.example.org", "www"]);
    const asked = await askHost(ask, { user: "marie", password: "secret" });
    assert.deepEqual(asked?.host, HOST);
    assert.deepEqual(asked?.answers, { url: "sftp://ftp.example.org", target: "www" });
    assert.equal(questions.length, 2);
  });

  test("an address with no sftp:// or ftp:// is asked again", async () => {
    const { ask, questions } = person(["ftp.example.org", "ftp://ftp.example.org", "www", "m", ""]);
    assert.equal((await askHost(ask, {}))?.host.url, "ftp://ftp.example.org");
    assert.match(questions[1].question, /^"ftp\.example\.org" is no address/);
  });

  test("nothing typed is giving up; a login may have no password", async () => {
    assert.equal(await askHost(person(["sftp://ftp.example.org", ""]).ask, {}), undefined);
    const { ask } = person(["ftp://ftp.example.org", "www", "marie", ""]);
    assert.equal((await askHost(ask, {}))?.host.password, "");
  });

  test("an address is a protocol and a host, no option of a tool", () => {
    for (const url of ["sftp://h.example", "FTP://h.example", "ftps://h.example:990/"])
      assert.equal(isAddress(url), true, url);
    for (const url of ["h.example", "https://h.example", "sftp://", "sftp://-oX=1", "sftp://a b"])
      assert.equal(isAddress(url), false, url);
  });
});

describe("what is kept", () => {
  test("a new file, read and written by its owner alone, gives the same host back", () => {
    keepHost(paths, HOST);
    assert.equal(modeOf(paths.HOST), 0o600);
    assert.deepEqual(knownHost(paths), { known: HOST, missing: [] });
  });

  test("beside what the file holds already, and the file closed to the others", () => {
    env("# mine\nUSER_production=marie\nPASSWORD_production=a#b", 0o664);
    keepHost(paths, { url: "sftp://ftp.example.org", target: "www" });
    assert.equal(
      fs.readFileSync(paths.HOST, "utf8"),
      "# mine\nUSER_production=marie\nPASSWORD_production=a#b\nURL_production=sftp://ftp.example.org\nTARGET_production=www\n",
    );
    assert.equal(modeOf(paths.HOST), 0o600);
  });
});

describe("the server's key", () => {
  const SCAN = `# ftp.example.org:22 SSH-2.0\nftp.example.org ssh-rsa AAAArsa\nftp.example.org ssh-ed25519 AAAAed\n`;
  /** @type {() => void} */
  let restore;
  before(() => {
    restore = withTools({
      "ssh-keyscan": `process.stdout.write(process.argv.includes("silent.example.org") ? "" : ${JSON.stringify(SCAN)});`,
      "ssh-keygen": `const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "-F") process.exit(fs.readFileSync(args[3], "utf8").split("\\n").some((line) => line.split(" ")[0] === args[1]) ? 0 : 1);
console.log("256 SHA256:" + fs.readFileSync(0, "utf8").trim().split(" ")[2] + " ftp.example.org (ED25519)");`,
    });
  });
  after(() => restore());

  test("ftp has none to keep", () => {
    assert.deepEqual(serverKey(paths, "ftp://ftp.example.org"), { known: true });
  });

  test("a server never seen shows its key; once kept, it is known", () => {
    const key = serverKey(paths, "sftp://ftp.example.org");
    assert.deepEqual(key, {
      known: false,
      name: "ftp.example.org",
      line: "ftp.example.org ssh-ed25519 AAAAed",
      fingerprint: "SHA256:AAAAed",
    });
    keepKey(paths, "other.example.org ssh-ed25519 AAAAother");
    keepKey(paths, "ftp.example.org ssh-ed25519 AAAAed");
    assert.deepEqual(serverKey(paths, "sftp://ftp.example.org"), { known: true });
    assert.equal(fs.readFileSync(paths.KNOWN_HOSTS, "utf8").split("\n").length, 3);
  });

  test("a server that does not answer shows nothing", () => {
    assert.deepEqual(serverKey(paths, "sftp://silent.example.org"), {
      known: false,
      name: "silent.example.org",
    });
  });
});
