#!/usr/bin/env bash
# Builds dist/md2web_<version>_amd64.deb inside the build image (the one that
# builds the sites), called by `make -C dev package` (dev/make/package.mk).
# Run from md2web's root, as the user of the checkout.
set -euo pipefail

ROOT="$PWD"
BUILD="dist/build"
DEB="$BUILD/deb"
LIB="$DEB/usr/lib/md2web"

# The official Node, from nodejs.org. node.sha256 pins its archive, as md2pdf's
# python.sha256 pins its Python: the file name says the version.
NODE_SUMS="$ROOT/dev/deb/node.sha256"
NODE_TGZ=$(awk '{ print $2 }' "$NODE_SUMS")
NODE_VERSION=${NODE_TGZ#node-}
NODE_VERSION=${NODE_VERSION%%-linux*}
NODE_URL="https://nodejs.org/dist/${NODE_VERSION}/${NODE_TGZ}"
# The major of the `node:` the sites are built with: the package runs the same.
IMAGE_NODE_MAJOR=$(sed -n 's/^FROM node:\([0-9]*\)-.*/\1/p' engine/docker/Dockerfile.build)

# Of engine/, what the package leaves out: make's recipes, the Dockerfiles and
# the local Apache's own files, the developer's md2web script and the man
# page's source (which man gets compressed, below), the shells' completions
# (put where each shell looks, below). The .htaccess template of
# docker/apache stays: the build writes it into every site.
NOT_SHIPPED='^engine/(make/|docker/Dockerfile\.|docker/apache/(preexisting/|replica\.conf|vsftpd\.conf)|completion/|md2web(\.1)?$)'

# The version comes from the Git tag: v0.3.0-alpha.3 on a tagged commit,
# v0.3.0-alpha.3-5-gabc1234 five commits later.
# Before the first tag there is nothing to describe: count from version 0.
DESCRIBE=$(git describe --tags 2>/dev/null || echo "v0.0.0-$(git rev-list --count HEAD)-g$(git rev-parse --short HEAD)")
VERSION=${DESCRIBE#v}

# Debian ordering: "~" sorts before the final release, "+" sorts after the tag,
# so 0.3.0~alpha.3 < 0.3.0~alpha.3+5.gabc1234 < 0.3.0. The file name keeps the
# dashed form because GitHub rewrites "~" and "+" in asset names.
if [[ "$VERSION" =~ ^(.+)-([0-9]+)-(g[0-9a-f]+)$ ]]; then
  DEB_VERSION="$(printf '%s' "${BASH_REMATCH[1]}" | tr '-' '~')+${BASH_REMATCH[2]}.${BASH_REMATCH[3]}"
else
  DEB_VERSION="$(printf '%s' "$VERSION" | tr '-' '~')"
fi
echo "— md2web ${DEB_VERSION} / ${NODE_TGZ}"

case "$NODE_VERSION" in
  v[0-9]*.*) ;;
  *) echo "✗ no Node version in $NODE_SUMS"; exit 1 ;;
esac
NODE_MAJOR=${NODE_VERSION#v}
NODE_MAJOR=${NODE_MAJOR%%.*}
if [ "$NODE_MAJOR" != "$IMAGE_NODE_MAJOR" ]; then
  echo "✗ node.sha256 pins Node ${NODE_MAJOR}, the build image has Node ${IMAGE_NODE_MAJOR}: one major for both"
  exit 1
fi

echo "— fetching Node"
mkdir -p dist/cache
if [ ! -f "dist/cache/$NODE_TGZ" ]; then
  curl -fL --progress-bar -o "dist/cache/$NODE_TGZ" "$NODE_URL"
fi
(cd dist/cache && sha256sum --quiet -c "$NODE_SUMS")

echo "— assembling the package"
rm -rf "$BUILD"
rm -f dist/md2web_*_amd64.deb
mkdir -p "$DEB/DEBIAN" "$DEB/usr/bin" "$LIB/bin" "$DEB/usr/share/doc/md2web" "$DEB/usr/share/man/man1"

# Only the binary and the licence of Node's archive: its npm and headers are
# not what runs the engine.
NODE_DIR=${NODE_TGZ%.tar.gz}
tar -xzf "dist/cache/$NODE_TGZ" -C "$BUILD" --strip-components=2 "$NODE_DIR/bin/node"
tar -xzf "dist/cache/$NODE_TGZ" -C "$BUILD" --strip-components=1 "$NODE_DIR/LICENSE"
mv "$BUILD/node" "$LIB/bin/node"
mv "$BUILD/LICENSE" "$DEB/usr/share/doc/md2web/node-LICENSE"

# The W3C's validator, for md2web check: the build image's vnu.jar, pinned by
# its digest in engine/docker/Dockerfile.build, so the package checks a site as
# Docker does. It runs on the system's Java, which the package recommends. Its
# launcher lives in tools/, which /usr/bin/md2web puts first on PATH, where
# engine/lib/tools.js looks for it.
mkdir -p "$LIB/vnu" "$LIB/tools"
cp /vnu.jar "$LIB/vnu/vnu.jar"
cat > "$LIB/tools/vnu" <<'VNU'
#!/bin/sh
exec java -jar /usr/lib/md2web/vnu/vnu.jar "$@"
VNU
chmod 755 "$LIB/tools/vnu"

# What git tracks, so that nothing a build or an editor left comes along.
git ls-files -z engine reader | grep -zEv "$NOT_SHIPPED" | xargs -0 cp --parents -t "$LIB"

# The examples a new site is made from: of each, the files that make a site
# with no engine, as new-site.js names them (OWN_FILES, EXAMPLES): no snapshot,
# no link to an engine.
mapfile -t OWN_FILES < <(node --input-type=module -e 'import { OWN_FILES } from "./engine/lib/new-site.js"; console.log(OWN_FILES.join("\n"))')
mapfile -t EXAMPLE_FOLDERS < <(node --input-type=module -e 'import { EXAMPLES } from "./engine/lib/new-site.js"; console.log(Object.values(EXAMPLES).join("\n"))')
for example in "${EXAMPLE_FOLDERS[@]}"; do
  mkdir -p "$LIB/examples/$example"
  (cd "examples/$example" && git ls-files -z -- "${OWN_FILES[@]}" | xargs -0 cp --parents -t "$ROOT/$LIB/examples/$example")
done

# What md2web --version says (engine/lib/version.js), beside the engine.
printf '%s\n' "$DEB_VERSION" > "$LIB/package-version"

# The command runs the engine of the site it is typed in when the site holds
# its own, the installed one when not (docs/architecture.md, "The installed
# engine"), always by the Node it carries, with the package's own tools first.
cat > "$DEB/usr/bin/md2web" <<'LAUNCHER'
#!/bin/sh
PATH="/usr/lib/md2web/tools:$PATH"
export PATH
if [ -f engine/cli.js ]; then
  engine=engine/cli.js
else
  engine=/usr/lib/md2web/engine/cli.js
fi
exec /usr/lib/md2web/bin/node "$engine" "$@"
LAUNCHER
chmod 755 "$DEB/usr/bin/md2web"

cp dev/deb/copyright "$DEB/usr/share/doc/md2web/copyright"
cp LICENSE THIRD-PARTY-NOTICES.md "$DEB/usr/share/doc/md2web/"

# md2web's man page, compressed as Debian's policy asks. -n: no name or date
# in the archive, so that the same page gives the same bytes.
gzip -9n < engine/md2web.1 > "$DEB/usr/share/man/man1/md2web.1.gz"

# What Tab gives after md2web, where bash-completion and Debian's zsh look.
install -D engine/completion/md2web.bash "$DEB/usr/share/bash-completion/completions/md2web"
install -D -t "$DEB/usr/share/zsh/vendor-completions" engine/completion/_md2web
chmod a-x "$DEB/usr/share/bash-completion/completions/md2web" "$DEB/usr/share/zsh/vendor-completions/_md2web"

# Debian's policy: files readable by all, writable by their owner only.
chmod -R u=rwX,go=rX "$DEB/usr"

# Depends: the libraries Node links (ldd of its binary), then the tools the
# engine calls (engine/lib/tools.js; sshpass for an sftp send), never bundled.
# Recommends: the Java the bundled validator runs on, installed by default;
# without it, check says java is missing and every other command works.
INSTALLED_SIZE_KB=$(du -sk "$DEB/usr" | cut -f1)
cat > "$DEB/DEBIAN/control" <<CONTROL
Package: md2web
Version: ${DEB_VERSION}
Section: web
Priority: optional
Architecture: amd64
Installed-Size: ${INSTALLED_SIZE_KB}
Depends: libc6, libgcc-s1, libstdc++6, libatomic1, libvips-tools, libavif-bin, lftp, curl, ca-certificates, libarchive-tools, openssh-client, sshpass
Recommends: default-jre-headless
Maintainer: Baptiste Laporte <contact@baptistelaporte.fr>
Description: Markdown to a light website, built and shown on this machine
 md2web turns a folder of Markdown texts and a theme in CSS into a light
 static website: it builds the site, shows it while it is written, and sends
 it to its host.
 Self-contained: ships the engine with its own Node, and the W3C's validator
 for md2web check, which runs on the recommended Java. The tools it calls
 (vips, avifenc, lftp, curl, bsdtar, ssh) are the packages it depends on.
CONTROL

dpkg-deb -Zxz --build --root-owner-group "$DEB" "dist/md2web_${VERSION}_amd64.deb" > /dev/null
