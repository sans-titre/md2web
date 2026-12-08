#!/bin/sh
# dev/make/snapshot.sh compare|update — run by make snapshot, in the build
# image. public/ as snapshot/ keeps it: the texts as they are (pages, Markdown
# copies, robots.txt, llms.txt, sitemap, .htaccess, SVG), and files.txt, every
# file's path, so an image added, lost or renamed shows. An image itself is not
# kept: its name already holds a hash of what it is made from. Nor is a .br:
# made from its page, a new compressor would change its bytes and nothing else.

set -eu
fresh=.cache/snapshot
rm -rf "$fresh"
mkdir -p "$fresh/public"
trap 'rm -rf "$fresh"' EXIT

(
  cd public
  find . -type f ! -name '*.br' | LC_ALL=C sort > "../$fresh/files.txt"
  find . -type f \( -name '*.html' -o -name '*.md' -o -name '*.txt' -o -name '*.xml' \
    -o -name '*.svg' -o -name '.htaccess' \) -exec cp --parents {} "../$fresh/public/" \;
)

case $1 in
  compare)
    if [ ! -d snapshot ]; then
      echo "snapshot: no snapshot/, nothing to compare"
    elif diff -ru snapshot "$fresh"; then
      echo "✓ snapshot: public/ is the build last approved"
    else
      echo "✗ snapshot: public/ differs from snapshot/. If that is meant: make snapshot-update, then commit snapshot/ with the change."
      exit 1
    fi
    ;;
  update)
    rm -rf snapshot
    mv "$fresh" snapshot
    echo "✓ snapshot/ written: $(wc -l < snapshot/files.txt) files listed"
    ;;
esac
