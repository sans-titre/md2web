/* host.js — where a site is sent: its host's address, the folder there, the
 * login and its password, and over sftp the key the server is known by.
 *
 * All four are in the site's deploy/.env, whoever sends, the command or make,
 * one NAME=value per line:
 *
 *   URL_production=sftp://ftp.example.org
 *   TARGET_production=www
 *   USER_production=marie
 *   PASSWORD_production=…
 *
 * A value is the rest of its line, as it is typed: a "#", a "$" or a quote in
 * a password is the password's. An interface that keeps them itself hands them
 * over in the environment (SEND_URL, SEND_TARGET, SEND_USER, SEND_PASSWORD),
 * never on a command line; one of them there and the file is not read, so that
 * a password never goes to the host of another.
 *
 * What is missing is asked at a terminal (./ask.js), and kept by whoever
 * called once the host has let them in: a password mistyped is asked again.
 *
 * Over sftp a server is recognised by its key, kept in the site's
 * deploy/known_hosts. One seen for the first time is shown by its
 * fingerprint, the one a host publishes, and kept on a yes only. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { readText } from "./files.js";
import { say } from "./refusal.js";

/** @typedef {{ url: string, target: string, user: string, password: string }} Host */
/** @typedef {Partial<Host>} Known */
/** @typedef {(question: string, how?: { hidden?: boolean }) => Promise<string>} Ask */
/** @typedef {import("./paths.js").SitePaths} SitePaths */

const IN_FILE = {
  url: "URL_production",
  target: "TARGET_production",
  user: "USER_production",
  password: "PASSWORD_production",
};
const IN_ENVIRONMENT = {
  url: "SEND_URL",
  target: "SEND_TARGET",
  user: "SEND_USER",
  password: "SEND_PASSWORD",
};
const FIELDS = /** @type {(keyof Host)[]} */ (Object.keys(IN_FILE));
const QUESTIONS = {
  url: "send-ask-url",
  target: "send-ask-target",
  user: "send-ask-user",
  password: "send-ask-password",
};
// A login may have no password; the rest is needed.
const NEEDED = /** @type {const} */ (["url", "target", "user"]);

// A line that gives a value: NAME=value, or make's NAME := value.
const LINE = /^\s*(\w+)\s*:?=(.*)$/;
// An address the engine can send to: the protocol is part of it.
const ADDRESS = /^(?:sftp|ftps?):\/\/[^\s/-][^\s/]*(?:\/\S*)?$/i;
// Read and written by its owner alone.
const PRIVATE = 0o600;

/** @param {string} text @returns {Record<string, string>} */
const valuesOf = (text) =>
  Object.fromEntries(
    text.split(/\r?\n/).flatMap((line) => {
      const [, name, value] = line.match(LINE) ?? [];
      return name ? [[name, value.trim()]] : [];
    }),
  );

/**
 * What is known of the host, before anything is asked.
 * @param {SitePaths} paths
 * @returns {{ known: Known, missing: string[] }} missing: what a send cannot do
 *   without, by the names they are given under
 */
function knownHost(paths) {
  const environment = Object.values(IN_ENVIRONMENT).some((name) => process.env[name]);
  const names = environment ? IN_ENVIRONMENT : IN_FILE;
  const given = environment
    ? process.env
    : fs.existsSync(paths.HOST)
      ? valuesOf(readText(paths.HOST))
      : {};
  /** @type {Known} */
  const known = {};
  for (const field of FIELDS) {
    const value = given[names[field]];
    if (value || (field === "password" && value !== undefined)) known[field] = value;
  }
  return { known, missing: NEEDED.filter((field) => !known[field]).map((field) => names[field]) };
}

/** @param {string} url */
const isAddress = (url) => ADDRESS.test(url) && URL.canParse(url);

/**
 * What is missing, asked: nothing typed for something a send needs is giving up.
 * @param {Ask} ask @param {Known} known
 * @returns {Promise<{ host: Host, answers: Known } | undefined>} answers: what
 *   was asked, for keepHost
 */
async function askHost(ask, known) {
  /** @type {Known} */
  const answers = {};
  let before = `${say("send-ask")}\n`;
  for (const field of FIELDS) {
    if (known[field] !== undefined) continue;
    const hidden = field === "password";
    let answer = (await ask(before + say(QUESTIONS[field]), { hidden })).trim();
    while (field === "url" && answer && !isAddress(answer))
      answer = (await ask(say("send-ask-url-again", { answer }))).trim();
    if (!answer && !hidden) return undefined;
    answers[field] = answer;
    before = "";
  }
  return { host: /** @type {Host} */ ({ password: "", ...known, ...answers }), answers };
}

// The answers, written in deploy/.env: the line of each name replaced where
// there is one, the other lines as they were.
/** @param {SitePaths} paths @param {Known} answers */
function keepHost(paths, answers) {
  const there = fs.existsSync(paths.HOST) ? readText(paths.HOST).trimEnd() : "";
  const lines = there ? there.split("\n") : [];
  for (const field of FIELDS) {
    if (answers[field] === undefined) continue;
    const name = IN_FILE[field];
    const line = `${name}=${answers[field]}`;
    const at = lines.findIndex((one) => one.match(LINE)?.[1] === name);
    if (at === -1) lines.push(line);
    else lines[at] = line;
  }
  writePrivate(paths.HOST, `${lines.join("\n")}\n`);
}

// Closed to the others before anything is written in it: the mode given to
// writeFileSync is a new file's only.
/** @param {string} file @param {string} text */
function writePrivate(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.chmodSync(file, PRIVATE);
  fs.writeFileSync(file, text, { mode: PRIVATE });
}

// A server's keys, the one ssh prefers first.
const KEY_TYPES = ["ssh-ed25519", "ecdsa-sha2-nistp256", "ssh-rsa"];

/** @param {string} command @param {string[]} args @param {string} [input] */
const asks = (command, args, input) => spawnSync(command, args, { input, encoding: "utf8" });

/**
 * The key of a server this site has never been sent to over sftp.
 * @param {SitePaths} paths @param {string} url
 * @returns {{ known: true } | { known: false, name: string, line?: string, fingerprint?: string }}
 *   line: what known_hosts keeps of it, none when the server does not answer
 */
function serverKey(paths, url) {
  const { protocol, hostname, port } = new URL(url);
  if (protocol !== "sftp:") return { known: true };
  // As known_hosts names a server that is not on ssh's own port.
  const name = port && port !== "22" ? `[${hostname}]:${port}` : hostname;
  if (
    fs.existsSync(paths.KNOWN_HOSTS) &&
    asks("ssh-keygen", ["-F", name, "-f", paths.KNOWN_HOSTS]).status === 0
  )
    return { known: true };
  const scanned = asks("ssh-keyscan", ["-T", "10", "-p", port || "22", hostname]).stdout ?? "";
  const lines = scanned.split("\n").filter((line) => line && !line.startsWith("#"));
  const line = KEY_TYPES.flatMap((type) => lines.filter((one) => one.split(" ")[1] === type))[0];
  if (!line) return { known: false, name };
  const fingerprint = asks("ssh-keygen", ["-l", "-f", "-"], line).stdout?.split(" ")[1];
  return { known: false, name, line, fingerprint };
}

/** @param {SitePaths} paths @param {string} line */
function keepKey(paths, line) {
  const there = fs.existsSync(paths.KNOWN_HOSTS) ? readText(paths.KNOWN_HOSTS).trimEnd() : "";
  fs.mkdirSync(path.dirname(paths.KNOWN_HOSTS), { recursive: true });
  fs.writeFileSync(paths.KNOWN_HOSTS, `${there ? `${there}\n` : ""}${line}\n`);
}

export { askHost, isAddress, keepHost, keepKey, knownHost, serverKey };
