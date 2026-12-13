# Deployment: what to refine

What the send does, what a rehearsal showed before it, and the directions
that rehearsal gave. Directions 1, 2, 4 and part of 5 are built (below,
"Sending only what changed"); 3 is left out on purpose; what is left is at
the end of each. The design brief this came from is in the git history
(`docs/incremental-deploy.md`, removed once built).

## What it does today

`make deploy local | production` (`engine/make/deploy.mk`) sends the site
through the engine's one send (`engine/lib/send.js`), the same for both stages,
so that what goes out is sent the way it was rehearsed. It sends only what
changed since the last send, as set out [below](#sending-only-what-changed).

- **`local` is the rehearsal**, the developer's (`node engine/cli.js rehearse`,
  `engine/lib/rehearse.js`): a local Apache with its FTP server and a decoy
  site, which make starts if it does not run (port 8001, `REHEARSAL_PORT`; its
  ports are open on this machine only) and keeps, so a second `make deploy
  local` is a second send to the same server. The site is built and sent to it
  as a host gets it, then the address is said. It is not the client's preview
  (`make site`), which is served by the CLI itself without Apache or FTP
  ([architecture.md](architecture.md)); the rehearsal is what proves a send.
  `make docker remove` stops that Apache.
- **`production`** calls the client's `send` (`node engine/cli.js send`), with
  `--go` when `GO=1`. Without `--go`, which is `send` alone, it is a dry run:
  the first session only, then how many files would be sent and removed, and
  the list of the removed ones; nothing is written.

There is no preview on the host any more: the local rehearsal sends the same
send, and one nested in production's folder would be erased by production's
first send.

Until this send, a deploy was one `lftp mirror --reverse --delete` of
`public/`, simulated unless `GO=1`. What follows is what that mirror showed,
and the directions it gave.

## What the rehearsal of a real site showed

A dry run of a real site, once to a preview folder, once to production:

- **Order.** The `.htaccess` goes first, then the pages in alphabetical order,
  the images last, the deletions at the very end.
- **Not atomic.** For as long as the upload lasts the site is half old, half
  new. With a new set of URLs it matters most: the new `.htaccess` redirects the
  old addresses to pages that have not arrived yet (the first of them was the
  105th file), so an address can answer 404 for a minute or two.
- **A file is removed, then sent.** The simulation prints `Removing old file`
  for each file that already exists, with `get -e`. What lftp does there (delete
  the target before the transfer?) is **to confirm** in its manual: if it does,
  each file is missing for the time of its own transfer, the `.htaccess`
  included.
- **Everything is sent again.** The build rewrites `public/` in full, so every
  date changes: 112 images that had not changed were in the list. Their names
  are content-hashed, so their size alone says they are the same (already noted
  in `deploy.mk`).
- **The dry run is long.** Hundreds of lines for a 225-file site, of which only
  the `rm` lines tell whether it is dangerous.
- **Two sites, one folder.** The example site and a real one can declare the
  same preview folder on the same host: sending one erases the other. The dry
  run shows it (the `rm` lines) but nothing stops it.

## Directions to look at

Written before the send of today, which answers most of them; each says
where it stands.

1. **Order.** Everything the new site can send without touching the old one
   goes first: fonts, hashed images, the pages at their new URLs. The `.htaccess`
   comes last, and the deletions after it. The switch is then a single file, and
   a visitor never meets a redirect to a page that is not there. **Built**:
   the plan's order.
2. **Speed.** Send only what changed: compare by size and not by date for the
   hashed files (`--ignore-time` or `--size-only`, **to check**), send the pages
   whole (small). Several transfers at once (`--parallel`) if the host allows
   it; a shared hosting limits sessions. **Built**: only what changed, by the
   manifest's sha256; parallel transfers left out.
3. **Atomicity.** Upload the new site next to the old one, then swap with a
   rename (cheap on a same filesystem), the old one kept for a rollback. What
   the host allows decides: a web root that is fixed, a preview folder nested in
   it, symlinks or not, a rename over sftp. Failing that, make the transition
   harmless rather than atomic (direction 1). **Left out**: a shared host's
   web root is fixed.
4. **No gap in a replaced file.** Send to a temporary name, then rename
   (lftp has an option for it), instead of deleting first. **Built**:
   `xfer:use-temp-file`.
5. **A seat belt.**
   - a file in the remote folder that says which site put it there: refuse to
     replace another site's, which would end the "two sites, one folder" case;
   - a ceiling on deletions: more than N needs a second word on the command line;
   - a summary of the dry run (sent, replaced, deleted, and the deleted ones
     listed), instead of the full transcript.

   **Built**: the site's id in the manifest, the dry run's summary. **Left**:
   the ceiling.
6. **Checking what is online.** The same questions as `make check`, asked of the
   real address after a send (pages answer, redirects, 404 per language),
   read-only. The part that needs a copy of the site inside the web root cannot
   be asked there. **Left.**
7. **Rollback.** Keep the previous build, or know how to rebuild it, and say how
   to put it back. **Left.**

## Sending only what changed

What is built answers directions 1, 2, 4 and the first point of 5. The local
rehearsal uses it, and so does the client's `send` (`node engine/cli.js send`),
which `make deploy` calls.

- **A manifest instead of a listing.** A send leaves `.ht-site-manifest.json`
  at the root of the target: the site's id, its address (`url` of
  `site.json`) and every file with the sha256 of its bytes. The next send reads that one file
  and compares it with `public/`: nothing depends on dates, and the cost no
  longer grows with the site. Apache refuses to serve a `.ht*` name; what the
  file holds is no secret anyway.
- **The plan** (`engine/lib/plan.js`), the same for any host: the folders the
  host lacks, the files it lacks (what pages point to, then the pages), the
  files that changed with `.htaccess` last, what the site no longer has, the
  folders left empty.
- **The manifest frames the plan.** It is left a first time before anything is
  touched, the files about to be written or removed marked as of unknown
  content, and a last time as the site is. A send that stops halfway leaves the
  first: the next send writes those files again or removes them, whatever the
  site has become in between.
- **A folder with no manifest is mirrored**, as `mirror --delete` did: it is
  listed once (`find`), every file there replaced, and every file the site
  does not have removed, a preview nested in it included. Likewise for a
  manifest that cannot be read.
- **Another site's manifest**: nothing is sent, and the client is told so,
  with that site's address. A site is known by its id, not its address: the
  `"id"` of its `site.json`, made once for the site (a `site.json` without
  one stops the build and gives one to write), so
  a site that changes its domain is still itself. A manifest of the format
  before ids counts for none: the folder is listed and mirrored.
- **The transport** (`engine/lib/lftp.js`): ftp, ftps and sftp through lftp,
  the protocol being the one written in the address, in two sessions: the
  first fetches the manifest (or lists the folder when there is none), the
  engine decides, the second does it. The second login costs about a second;
  in return each session is a plain script. Each
  file goes under a temporary name next to its own, then is renamed
  (`xfer:use-temp-file`). Another kind of host needs three operations: read a
  file, write one in place of the old, remove one.
- **What the client reads** (`engine/lib/publish.js`): that the site is sent
  and where, that the site online is already up to date, that it could not be
  sent and is worth another try, that the host refuses the connection or lacks
  the folder (the installer's to fix), or that the folder holds another site.
  A dry run says how many files would be sent and removed, and which would be
  removed. Before that, a line as each wait starts: the build, the
  connection, the files going.
- **Where it goes** is in the site's `deploy/.env`, the one place, read by the
  CLI (`engine/lib/host.js`) whether it is typed or `make` calls it:
  `URL_production`, `TARGET_production` (the folder there), `USER_production`,
  `PASSWORD_production`, each value the rest of its line as it is typed. What
  is missing is asked at a terminal, the password hidden, and kept once the
  host has let the site in, the file its owner's alone. A host just given is
  only looked at, `--go` or not: what its folder holds is shown before a first
  send removes it. An interface that keeps them itself hands them over in the
  environment (`SEND_URL`, `SEND_TARGET`, `SEND_USER`, `SEND_PASSWORD`), and the
  file is then not read. No credential is on a command line, and lftp's output
  is not shown.
- **The server's key**, over sftp, is in `deploy/known_hosts`. A server never
  met shows its key's fingerprint, to compare with the one the host publishes,
  and it is kept on a yes only (an interface hands the fingerprint back in
  `SEND_KEY`). A server that shows another key later is sent nothing.

After a rebuild with no change, the mirror sent everything again; the plan
sends only the changed files, and logging in is most of what a small update
costs. The build before it takes longer than the send. Seen once and not
explained: a page asked for the very second after a send still came as the
one before, and as the new one seconds later.

What lftp does, checked in its manual and against servers:

- `mirror` removes a file before sending it again (`mirror:overwrite` is off):
  the `get -e` of a dry run is real.
- Over ftp, a file sent under a temporary name is renamed over the old one.
  Over sftp (protocol 3), lftp removes the old one then renames, the two orders
  sent together: a gap of the server's own time, not of a round trip.
- `cat` of a file that is not there never returns in a script: the manifest is
  fetched with `get`.
- `put` creates no folder, and `mkdir -p` asks for every level again: only the
  folders the manifest shows as new are created.
- `mkdir -f`, `rm -f` and `rmdir -f` do not end a session on a folder already
  there, a file already gone, a folder that still holds something.
- A send that stops leaves one temporary file (`.in.<name>`), which the next
  send takes over.
- `mirror` alone sends only what changed if the build keeps the date of an
  unchanged file, but lists every folder each time, and gives neither the
  order, nor the site's identity, nor another kind of host.

Left to do: a wrong password is tried several times before the send gives up,
as any other failure is.

Deliberately left out: swapping the whole site in one rename (a shared host's
web root is fixed), parallel transfers (a first send only, and hosts limit
sessions), and object storage, which needs signed requests.

## Where it matters

The first deployment of a site that changes its URLs (such as the move to one
URL per language) is the delicate one: old addresses, new addresses, a
`.htaccess` that links them. An ordinary update, with the same URLs and hashed
files, is much less so. Directions 1 and 5 are worth most for the first;
2 and 3 for the daily use.
