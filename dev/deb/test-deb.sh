#!/usr/bin/env bash
# Installs the .deb on clean Debian and Ubuntu containers and runs the package
# tests, called by `make -C dev test-deb` (dev/make/package.mk).
set -euo pipefail
cd "$(dirname "$0")/../.."

DEB=$(ls -t dist/md2web_*_amd64.deb | head -1)
echo "Testing $DEB"

for IMAGE in debian:bookworm ubuntu:24.04; do
  echo ""
  echo "═══ $IMAGE ═══"
  docker run --rm \
    -v "$PWD/$DEB":/tmp/md2web.deb:ro \
    -v "$PWD/dev/deb/node.sha256":/tmp/node.sha256:ro \
    -v "$PWD/dev/deb/tab.zsh":/tmp/tab.zsh:ro \
    -v "$PWD/dev/deb/answers.zsh":/tmp/answers.zsh:ro \
    -v "$PWD/dev/deb/test-send.sh":/tmp/test-send.sh:ro \
    -v "$PWD/dev/deb/test-deb-in-container.sh":/tmp/test.sh:ro \
    "$IMAGE" \
    bash /tmp/test.sh
done

echo ""
echo "✓ test-deb: all images pass"
