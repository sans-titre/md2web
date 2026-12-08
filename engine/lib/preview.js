/* preview.js — the preview: the site built, then answered by the server the
 * CLI starts itself (./serve.js), the way the host answers it. No Apache, no
 * FTP: nothing to install beyond what builds the site. Sending the site to
 * the local Apache, to prove a send, is the developer's rehearsal
 * (./rehearse.js).
 *
 * The server is started detached and let go: it lives on when the CLI ends,
 * so a client reloads the page between two commands. What the CLI knows of it
 * is .cache/preview.json, its pid and its port, written when it started; the
 * CLI does not trust the file alone, a machine restarted keeps it while the
 * number may now be another program's: the pid must be alive, named serve.js
 * where the system says what a process runs, and the port must answer. A file
 * that fails them is stale, and removed.
 *
 * What it prints is for whoever writes the site, as is: the address once the
 * site is up, the refusals of the build, its warnings. The build's progress is
 * the developer's: shown with verbose only.
 *
 * preview → 0 shown, 1 not done: the build stopped (a refusal, or the engine's
 * own error), or the server did not start. stop and status → 0.
 *
 * Watching (--watch, make site watch), it stays up: the server is started
 * first, so that it is there when the first build that stopped is fixed; the
 * site is built again whenever a file of content/ or theme/, site.json or
 * build.js is saved (./watch.js), each time told as the first, until Ctrl+C,
 * which leaves the server running. Nothing is sent, the server serves public/
 * as it is; a build that stops waits for the next save, which may be the one
 * that fixes it. Nothing is added to the pages: whoever writes the site
 * reloads the page, and sees it as it will be online
 * (docs/designer-workflow.md, 7). */

import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { build } from "./action.js";
import { firstLanguage } from "./config.js";
import { speak } from "./refusal.js";
import { notDone, progress, done as told } from "./tell.js";
import { watch } from "./watch.js";

// What a preview that stays up builds again on, in the site's folder.
const WATCHED = ["content", "theme", "site.json", "build.js"];

const SERVER = path.join(import.meta.dirname, "serve.js");
const DEFAULT_PORT = "8000";

// How long, in milliseconds, the server has to say its port, and a stopped
// one to be gone.
const STARTING = 5000;
const STOPPING = 2000;
const POLL = 50;

const address = (/** @type {number} */ port) => `http://localhost:${port}`;

/** @typedef {{ pid: number, port: number }} Server */

// What serve.js says on stderr when the port is held by another program, and
// the first line it prints once it listens: the port it got.
const PORT_BUSY = /^serve: EADDRINUSE/m;
const PORT_LINE = /^([0-9]+)\n/;

// The server of this site that .cache/preview.json names, as written: or null.
/** @param {import("./paths.js").SitePaths} paths @returns {Server | null} */
function recorded({ PREVIEW }) {
  try {
    const { pid, port } = JSON.parse(fs.readFileSync(PREVIEW, "utf8"));
    return Number.isInteger(pid) && Number.isInteger(port) ? { pid, port } : null;
  } catch {
    return null;
  }
}

// A process of this user that lives: signal 0 sends nothing, it only asks. A
// number held by another user's process is not our server.
/** @param {number} pid */
function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// Whether the process is serve.js: Linux says what each process runs. Where
// there is no /proc nothing can be told, and the answer of the port stands.
/** @param {number} pid */
function isServer(pid) {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").includes(path.basename(SERVER));
  } catch {
    return !fs.existsSync("/proc");
  }
}

// Whether something answers on the port, whatever it says: a page, a 404, a
// 503 while no build has written the table yet. No keep-alive: nothing is
// left open to hold the CLI up.
/** @param {number} port @returns {Promise<boolean>} */
function answers(port) {
  return new Promise((resolve) => {
    const request = http.get({ host: "127.0.0.1", port, path: "/", agent: false }, (response) => {
      response.resume();
      resolve(true);
    });
    request.setTimeout(1000, () => request.destroy());
    request.on("error", () => resolve(false));
  });
}

// The server this site's preview.json names while its process is ours and
// alive, answering or not; a file that names none is stale and removed.
/** @param {import("./paths.js").SitePaths} paths @returns {Server | null} */
function served(paths) {
  const server = recorded(paths);
  if (server && alive(server.pid) && isServer(server.pid)) return server;
  fs.rmSync(paths.PREVIEW, { force: true });
  return null;
}

// The server of this site that is up: served, and its port answers.
/** @param {import("./paths.js").SitePaths} paths @returns {Promise<Server | null>} */
async function running(paths) {
  const server = served(paths);
  return server && (await answers(server.port)) ? server : null;
}

/** @param {number} ms */
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The server stopped, and gone, so that its port can be asked for again at
// once.
/** @param {import("./paths.js").SitePaths} paths @param {Server} server */
async function halt(paths, { pid }) {
  process.kill(pid, "SIGTERM");
  for (let waited = 0; alive(pid) && waited < STOPPING; waited += POLL) await pause(POLL);
  fs.rmSync(paths.PREVIEW, { force: true });
}

// A server started on `port` (0: any free one), serving `output`, then let
// go: detached, in a session of its own, so that neither the CLI's end nor
// Ctrl+C reaches it. The CLI reads its first line, the port it bound, and
// closes the pipes. → the server, or why not: the port held by another
// program, or no port said in time.
/** @param {string} output @param {string} port @returns {Promise<Server | "busy" | "failed">} */
function start(output, port) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SERVER, port, output], {
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let said = "";
    let complained = "";
    let ended = false;
    /** @param {Server | "busy" | "failed"} result */
    const end = (result) => {
      if (ended) return;
      ended = true;
      clearTimeout(late);
      child.stdout.destroy();
      child.stderr.destroy();
      child.unref();
      resolve(result);
    };
    const late = setTimeout(() => {
      child.kill();
      end("failed");
    }, STARTING);

    child.stdout.on("data", (chunk) => {
      said += chunk;
      const bound = said.match(PORT_LINE);
      if (bound && child.pid) end({ pid: child.pid, port: Number(bound[1]) });
    });
    child.stderr.on("data", (chunk) => {
      complained += chunk;
    });
    // Gone before it said a port.
    child.on("close", () => end(PORT_BUSY.test(complained) ? "busy" : "failed"));
    child.on("error", () => end("failed"));
  });
}

// The server of this site on `port` (0: whichever is up, else any free one),
// started if none is. A server up on another port than the one asked for is
// stopped first: a site has one preview. → the server, or null once the
// reason is told.
/** @param {{ paths: import("./paths.js").SitePaths, port?: string }} options @returns {Promise<Server | null>} */
async function serving({ paths, port = DEFAULT_PORT }) {
  const up = await running(paths);
  if (up && (Number(port) === 0 || Number(port) === up.port)) return up;
  if (up) await halt(paths, up);

  const started = await start(paths.OUTPUT, port);
  if (started === "busy") {
    notDone("preview-port-busy", { port });
    return null;
  }
  if (started === "failed") {
    notDone("preview-not-started");
    return null;
  }
  fs.mkdirSync(paths.CACHE, { recursive: true });
  fs.writeFileSync(paths.PREVIEW, JSON.stringify(started));
  return started;
}

// → the exit status, or with watching a promise of it, once Ctrl+C stops it.
/** @param {{ paths: import("./paths.js").SitePaths, port?: string, verbose: boolean, watching?: boolean }} options */
async function preview(options) {
  const { paths, verbose, watching } = options;
  speak(firstLanguage(paths));

  if (!watching) {
    if (!build(verbose, paths)) return 1;
    const server = await serving(options);
    if (!server) return 1;
    told("preview-ready", { url: address(server.port) });
    return 0;
  }

  const server = await serving(options);
  if (!server) return 1;
  const url = address(server.port);
  // A build that stops waits for the next save.
  const shown = () => {
    if (build(verbose, paths)) told("preview-ready", { url });
  };
  shown();

  progress("preview-watching");
  return new Promise((resolve) => {
    const stop = watch(paths.ROOT, WATCHED, shown);
    // Ctrl+C, or the container stopped.
    const end = () => {
      stop();
      told("preview-watch-stopped", { url });
      resolve(0);
    };
    process.once("SIGINT", end);
    process.once("SIGTERM", end);
  });
}

// What the preview is, said in the site's language.
/** @param {{ paths: import("./paths.js").SitePaths }} options */
async function status({ paths }) {
  speak(firstLanguage(paths));
  const server = await running(paths);
  if (server) told("preview-running", { url: address(server.port) });
  else told("preview-none");
  return 0;
}

// The preview stopped: its process, then its file. A file of a preview that
// is gone is removed, and nothing is said but that none ran.
/** @param {{ paths: import("./paths.js").SitePaths }} options */
async function stop({ paths }) {
  speak(firstLanguage(paths));
  const server = served(paths);
  if (!server) {
    told("preview-none");
    return 0;
  }
  await halt(paths, server);
  told("preview-stopped");
  return 0;
}

export { preview, status, stop };
