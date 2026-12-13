/* lftp.js — a host reached over ftp, ftps or sftp: lftp speaks the three and
 * picks the one written in the host's address.
 *
 * Two sessions make a send (./send.js): the first looks at what the host
 * holds, the engine then decides what to do, the second does it. A file is
 * sent under a temporary name next to its own, then renamed: a visitor gets
 * the old one or the new one, never a half. A send that stops there leaves
 * that one temporary file, which the next send takes over. */

import { MANIFEST } from "./plan.js";

// What a send keeps in its working folder: the manifest the host had, or the
// list of its files when it had none.
const REMOTE = "remote.json";
const LISTING = "listing.txt";

// lftp exits with this when the target folder is not there (or the login was
// refused: it only logs in when first asked for something).
const NO_FOLDER = 3;

// A word as lftp reads it.
const quoted = (word) => `"${word.replace(/["\\]/g, "\\$&")}"`;

/** @param {{ url: string }} host */
const isSftp = ({ url }) => url.toLowerCase().startsWith("sftp://");

// What both sessions start with: the settings, the login, the folder.
/** @param {{ url: string, user: string, password: string, target: string, verifyCertificate: boolean }} host */
function opening(host) {
  return [
    // Over ftp, encrypted or not at all. lftp ignores what does not apply to
    // the protocol of the address.
    "set ftp:ssl-force true",
    "set ftp:ssl-protect-data true",
    `set ssl:verify-certificate ${host.verifyCertificate ? "yes" : "no"}`,
    // ssh takes a password from a terminal only: sshpass hands it over, from
    // the SSHPASS variable. The host's key is the one kept in
    // deploy/known_hosts (./host.js), never one ssh takes on first contact.
    "set sftp:connect-program 'sshpass -e ssh -a -x -o StrictHostKeyChecking=yes -o UserKnownHostsFile=deploy/known_hosts'",
    "set net:max-retries 5",
    "set net:reconnect-interval-base 1",
    "set xfer:use-temp-file true",
    `open -u ${quoted(`${host.user},${isSftp(host) ? "" : host.password}`)} ${quoted(host.url)}`,
    `cd ${quoted(host.target)} || exit ${NO_FOLDER}`,
  ];
}

/**
 * The first session: the manifest the last send left. With none, every file
 * of the folder, listed once: what a first send has to replace or remove.
 * list: the listing alone, for a manifest that could not be read.
 * @param {{ url: string, user: string, password: string, target: string, verifyCertificate: boolean }} host
 * @param {string} work the send's working folder
 * @param {{ list?: boolean }} [options]
 */
function look(host, work, { list = false } = {}) {
  const listing = `find . > ${quoted(`${work}/${LISTING}`)}`;
  const fetch = `get ${MANIFEST} -o ${quoted(`${work}/${REMOTE}`)}`;
  return [...opening(host), list ? listing : `${fetch} || ${listing}`, ""].join("\n");
}

// What `find` printed → the files, named as the host names them: "./" first,
// a folder ending in "/".
/** @param {string} text @returns {string[]} */
function listed(text) {
  return text
    .split("\n")
    .filter((line) => line.startsWith("./") && !line.endsWith("/"))
    .map((line) => line.slice(2));
}

/**
 * The second session: the commands of commands(), below. The first failure
 * ends it, the manifest left as the send left it first: what was about to
 * change, unknown.
 * @param {{ url: string, user: string, password: string, target: string, verifyCertificate: boolean }} host
 * @param {string[]} todo
 */
function run(host, todo) {
  return [...opening(host), "set cmd:fail-exit true", ...todo, ""].join("\n");
}

/**
 * A plan (./plan.js) in lftp's words, between the two manifests. -f: a folder
 * already there, a file already gone and a folder that still holds something
 * are no failure.
 * @param {{ folders: string[], add: string[], replace: string[], remove: string[], emptied: string[] }} steps
 * @param {string} from the folder of the built site
 * @param {{ before: string, after: string }} manifests the manifests to
 *   leave on the host, local files
 */
function commands(steps, from, manifests) {
  const put = (file) => `put ${quoted(`${from}/${file}`)} -o ${quoted(file)}`;
  const leave = (manifest) => `put ${quoted(manifest)} -o ${MANIFEST}`;
  return [
    leave(manifests.before),
    ...steps.folders.map((folder) => `mkdir -f ${quoted(folder)}`),
    ...steps.add.map(put),
    ...steps.replace.map(put),
    ...steps.remove.map((file) => `rm -f ${quoted(file)}`),
    ...steps.emptied.map((folder) => `rmdir -f ${quoted(folder)}`),
    leave(manifests.after),
  ];
}

export { commands, LISTING, listed, look, REMOTE, run };
