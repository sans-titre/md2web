#!/usr/bin/env bash
# Writes on stdout the note of a release page, for the tag given (v0.1.0):
# the summary that opens the version's section of CHANGELOG.md, then how to
# install the package. Whoever gets the page's link reads what md2web is and
# does, not a list of commits. A tag with no section of its own is refused, so
# the release workflow stops before it builds anything. Called by
# `make -C dev release-notes TAG=v0.1.0` (dev/make/package.mk), to read it
# before tagging.
set -euo pipefail
cd "$(dirname "$0")/../.." > /dev/null

tag=${1:?usage: release-notes.sh <tag>, such as v0.1.0}
version=${tag#v}
repo=https://github.com/sans-titre/md2web

# The summary: the lines after "## [0.1.0] - <date>", up to the first
# "### Added" (or other heading) or the next version's "## [".
summary=$(awk -v heading="## [${version}]" '
  index($0, heading) == 1 { inside = 1; next }
  inside && /^##/         { exit }
  inside                  { print }
' CHANGELOG.md)

if [ -z "${summary//[[:space:]]/}" ]; then
  echo "✗ CHANGELOG.md has no summary under \"## [${version}]\": write one before tagging ${tag}" >&2
  exit 1
fi

cat <<EOF
${summary}

## Install (Debian / Ubuntu, amd64)

Download \`md2web_${version}_amd64.deb\` below, then:

\`\`\`bash
sudo apt install ./md2web_${version}_amd64.deb
md2web new my-site
cd my-site
md2web preview
\`\`\`

Your first page: [the client's guide](${repo}/blob/${tag}/docs/client-guide.md);
a designer starts at [their first hour](${repo}/blob/${tag}/docs/designer-guide.md).
EOF
