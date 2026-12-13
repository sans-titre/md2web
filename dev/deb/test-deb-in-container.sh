#!/usr/bin/env bash
# Runs inside a clean container, called by test-deb.sh.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

trap 'echo "✗ line $LINENO: $BASH_COMMAND"' ERR

PORT=8000

# What must fail is asked with this: under set -e, `! command` never stops the
# script, and neither does a failed test in the middle of an `&&` chain.
fails() {
  if "$@"; then
    echo "✗ it should have failed: $*"
    return 1
  fi
}

echo "— installing"
apt-get update -qq > /dev/null
# As apt installs by default, with what the package recommends: the Java of
# the validator.
apt-get install -y -qq --install-recommends /tmp/md2web.deb > /dev/null 2>&1

# A clean machine has no Node of its own: what runs is the package's.
fails command -v node > /dev/null 2>&1
[ -x /usr/bin/md2web ]
[ -x /usr/lib/md2web/bin/node ]
NODE_PINNED=$(awk '{ print $2 }' /tmp/node.sha256)
NODE_PINNED=${NODE_PINNED#node-}
NODE_PINNED=${NODE_PINNED%%-linux*}
[ "$(/usr/lib/md2web/bin/node --version)" = "$NODE_PINNED" ]
# What Debian supplies, from the package's dependencies.
for tool in vips vipsheader vipsthumbnail avifenc lftp curl bsdtar ssh sshpass; do
  command -v "$tool" > /dev/null
done
echo "✓ The bundled Node, no other, and the tools of the dependencies"

[ -f /usr/share/doc/md2web/copyright ]
grep -q "^Upstream-Name: md2web$" /usr/share/doc/md2web/copyright
# Minimal Ubuntu images drop /usr/share/doc/* except copyright, so check the package itself.
# grep reads the whole listing: -q would stop early and break dpkg-deb's pipe.
for file in LICENSE THIRD-PARTY-NOTICES.md node-LICENSE; do
  dpkg-deb -c /tmp/md2web.deb | grep "/usr/share/doc/md2web/$file\$" > /dev/null
done
echo "✓ Copyright, licence and third-party notices"

# Minimal images drop /usr/share/man too: the package's listing says it ships.
dpkg-deb -c /tmp/md2web.deb | grep '/usr/share/man/man1/md2web.1.gz$' > /dev/null
# Asked for help or the version, md2web answers and touches nothing. The version
# is the package's: no git is on this machine to say another.
md2web --help | grep -q '^Usage: md2web'
[ "$(md2web --version)" = "md2web $(dpkg-query -W -f='${Version}' md2web)" ]
french=$(LC_ALL=fr_FR.UTF-8 md2web --help)
grep -q '^Usage : md2web' <<< "$french"
echo "✓ md2web's man page, --help and --version"

# Tab, at the prompt of each shell as the package sets it up: every option of
# every command the engine reads, typed but for its last letter, is finished.
apt-get install -y -qq --no-install-recommends bash-completion zsh > /dev/null 2>&1
/usr/lib/md2web/bin/node --input-type=module -e '
import { COMMANDS } from "/usr/lib/md2web/engine/lib/args.js";
for (const [command, { options }] of Object.entries(COMMANDS)) {
  console.log(`md2web ${command}`);
  for (const option of ["json", "verbose", "help", ...options]) console.log(`md2web ${command} --${option}`);
}' > /tmp/whole
sed 's/.$//' /tmp/whole | zsh -f /tmp/tab.zsh | sed 's/[ =]*$//' > /tmp/zsh.out
diff /tmp/whole /tmp/zsh.out
bash -c '
source /usr/share/bash-completion/bash_completion
if declare -F _comp_load > /dev/null; then _comp_load md2web; else __load_completion md2web; fi
complete -p md2web' | grep -q _md2web
# The system's list is the one a ~/.zshrc that calls compinit again finds: the
# cache zsh keeps of it is not made again at the next shell.
cat > /root/.zshrc <<'ZSHRC'
autoload -Uz compinit && compinit
ZSHRC
zsh -i -c 'whence -w _md2web' 2> /dev/null | grep -q function
touch -d '2001-01-01' /root/.zcompdump
zsh -i -c true 2> /dev/null
[ "$(date -r /root/.zcompdump +%Y)" = 2001 ]
echo "✓ Tab completes md2web in bash and in zsh, the zsh cache kept"

# A new site from a shipped example, with no engine, no git, no Makefile in it.
WORK=$(mktemp -d)
cd "$WORK"
md2web new site > /tmp/new.out
grep -q 'New site made in' /tmp/new.out
[ -f site/site.json ]
[ -d site/content ]
[ -d site/theme ]
for left_out in engine reader dev .git snapshot Makefile build.js; do
  [ ! -e "site/$left_out" ]
done
# An id of its own, not the example's.
example_id=$(sed -n 's/^ *"id": *"\([^"]*\)".*/\1/p' /usr/lib/md2web/examples/minimal/site.json)
site_id=$(sed -n 's/^ *"id": *"\([^"]*\)".*/\1/p' site/site.json)
[[ -n "$site_id" && "$site_id" != "$example_id" ]]
# A folder that exists is refused, and left alone.
status=0
md2web new site > /dev/null 2>&1 || status=$?
[ "$status" = 1 ]

# Built by the installed engine, by the Node it carries: pictures converted by
# vips and avifenc, kept in the site's .cache/.
cd site
md2web build > /tmp/build.out
grep -q 'Site built in public/' /tmp/build.out
[ -f public/index.html ]
[ -f public/sitemap.xml ]
[ -n "$(find public -name '*.avif' | head -1)" ]
[ -d .cache/avif ]
echo "✓ md2web new from a shipped example, then md2web build"

# The W3C's validator the package carries, on the Java it recommends, finds
# no error in the site a new one is made from.
md2web check > /tmp/check.out
[ "$(command -v java)" ]
echo "✓ md2web check validates the built site with the bundled validator"

cd "$WORK"
for example in blank quattro; do
  md2web new "$example-site" --from "$example" > /dev/null
  [ -f "$example-site/site.json" ]
done
echo "✓ Every shipped example makes a site"

# The preview: served by the package's own Node, answering on its port, then stopped.
cd "$WORK/site"
md2web preview --port "$PORT" > /tmp/preview.out
grep -q "http://localhost:$PORT" /tmp/preview.out
curl -fsS "http://localhost:$PORT/" | grep -q '<title>'
md2web status | grep -q "http://localhost:$PORT"
pid=$(sed -n 's/.*"pid":\([0-9]*\).*/\1/p' .cache/preview.json)
[ "$(readlink "/proc/$pid/exe")" = /usr/lib/md2web/bin/node ]
md2web stop > /dev/null
fails curl -fsS "http://localhost:$PORT/" > /dev/null 2>&1
[ ! -e .cache/preview.json ]
echo "✓ md2web preview answers on its port, by the bundled Node, then stops"

bash /tmp/test-send.sh

# A site with its own engine/ is built by its own: its --version is its own (no
# package file beside it, no git), and its build.js runs.
cd "$WORK"
mkdir own
cp -r site/content site/theme site/site.json own/
cp -r /usr/lib/md2web/engine /usr/lib/md2web/reader own/
cat > own/build.js <<'BUILD'
import fs from "node:fs";
import * as engine from "./engine/index.js";
fs.writeFileSync("own-build-ran", "");
const site = engine.prepare();
site.read();
site.write();
site.verify();
BUILD
cd own
[ "$(md2web --version)" = "md2web development" ]
md2web build > /dev/null
[ -f own-build-ran ]
[ -f public/index.html ]
echo "✓ A site with its own engine/ is built by its own"

# The user's sites, before the package goes: a fingerprint of every file they
# wrote, what a build leaves aside.
cd "$WORK"
fingerprint() { find site own -type f -not -path '*/public/*' -not -path '*/.cache/*' | sort | xargs sha256sum; }
fingerprint > /tmp/before.sums

echo "— uninstalling"
apt-get purge -y -qq md2web > /dev/null
hash -r
fails command -v md2web > /dev/null 2>&1
[ ! -e /usr/bin/md2web ]
[ ! -e /usr/lib/md2web ]
[ ! -e /usr/share/doc/md2web ]
fails dpkg -s md2web > /dev/null 2>&1
[ -z "$(find /usr -iname '*md2web*')" ]
echo "✓ Clean uninstall, nothing left under /usr"

fingerprint > /tmp/after.sums
cmp /tmp/before.sums /tmp/after.sums
[ -f site/public/index.html ]
[ -d site/.cache ]
echo "✓ The user's sites are untouched"
