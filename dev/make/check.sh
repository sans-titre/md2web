#!/bin/sh
# dev/make/check.sh <host:port> <host|preview> — run by make check, in the build
# image. Asks the server at host:port, as the site's own host (read from the
# sitemap, curl is pointed at the server whatever the name), the questions its
# .htaccess answers, and says which answers are not the right ones.
#
# Two servers are asked the same questions: the throwaway Apache, which reads
# the .htaccess (host), and the preview server, which answers as it does from
# the table the build wrote (engine/lib/serve.js, preview). What only a host
# does, the one name of the site and the refusal of a copy in a subfolder, is
# asked of the Apache alone. A rule that one answers and the other does not
# fails the check.

target=$1 kind=$2 n=0 failed=0
case $kind in
host | preview) ;;
*) echo "Usage: sh dev/make/check.sh <host:port> host|preview" >&2; exit 2 ;;
esac
pages=$(sed -n 's|.*<loc>[a-z]*://[^/]*\(/[^<]*\)</loc>.*|\1|p' public/sitemap.xml)
host=$(sed -n 's|.*<loc>[a-z]*://\([^/<]*\)/.*|\1|p' public/sitemap.xml | sed -n 1p)
base=http://$host

# curl <args> <path>, as $host: "$host:80" is where the page is asked for,
# $target where the server is.
ask() { curl -s -o /dev/null --connect-to "$host:80:$target" -H 'Accept-Encoding: br' "$@"; }

# expect <path> <curl -w format> <expected> [curl args…]
expect() {
	path=$1 format=$2 want=$3; shift 3
	got=$(ask -w "$format" "$@" "$base$path")
	n=$((n + 1))
	[ "$got" = "$want" ] || { echo "  ✗ $path $*: expected '$want', got '$got'"; failed=$((failed + 1)); }
}

# The server was started a moment ago: ask until it answers.
tries=0
until ask "$base/"; do
	tries=$((tries + 1))
	[ $tries -lt 50 ] || { echo "The server does not answer."; exit 1; }
	sleep 0.2
done

# Every page of the sitemap: found, in brotli, open to search engines.
for page in $pages; do
	expect "$page" '%{http_code} %header{content-encoding} [%header{x-robots-tag}]' '200 br []'
done

# A page asked for under any other host is not meant to be found (a preview).
# page: one other than the root, or the root on a site of one page.
page=$(echo "$pages" | sed -n 2p)
[ -n "$page" ] || page=/
expect "$page" '%header{x-robots-tag}' 'noindex, nofollow' -H "Host: preview.$host"

# What a file is, as the template says it: a page is utf-8, a font, an image
# and the Markdown copy of a page have their types, nothing is sniffed.
font=$(cd public && ls fonts/*.woff2 2>/dev/null | sed -n 1p)
image=$(cd public && find medias -name '*.avif' 2>/dev/null | sed -n 1p)
markdown=$(cd public && find . -name '*.md' | sed -n 1p | sed 's|^\./||')
expect "$page" '%header{content-type} %header{x-content-type-options}' 'text/html; charset=utf-8 nosniff'
[ -z "$font" ] || expect "/$font" '%header{content-type}' font/woff2
[ -z "$image" ] || expect "/$image" '%header{content-type}' image/avif
[ -z "$markdown" ] || expect "/$markdown" '%header{content-type}' 'text/markdown; charset=utf-8'
expect /favicon.svg '%header{content-type}' image/svg+xml

# Only a host has these two questions. A copy of the site in a subfolder is
# never served: a second public copy. One name for the site: the same host with
# "www." put on, or taken off, leads to it, in https, in one hop, whatever the
# address (and its query).
if [ "$kind" = host ]; then
	expect "/nested$page" '%{http_code}' 404
	expect /nested '%{http_code}' 404
	case $host in www.*) alias=${host#www.} ;; *) alias=www.$host ;; esac
	expect "$page" '%{http_code} %{redirect_url}' "301 https://$host$page" -H "Host: $alias"
	expect "$page?a=1" '%{http_code} %{redirect_url}' "301 https://$host$page?a=1" -H "Host: $alias"
fi

# One address for a page: the other forms lead to it, and keep the query.
expect /index.html '%{http_code} %{redirect_url}' "301 $base/"
expect /index '%{http_code} %{redirect_url}' "301 $base/"
expect '/index.html?a=1' '%{http_code} %{redirect_url}' "301 $base/?a=1"
if [ "$page" != / ]; then
	expect "$page/" '%{http_code} %{redirect_url}' "301 $base$page"
	expect "$page.html" '%{http_code} %{redirect_url}' "301 $base$page"
	expect "$page.html?a=1" '%{http_code} %{redirect_url}' "301 $base$page?a=1"
fi

# A site of one language has no language in its addresses: its root is its
# home page, which the sitemap lists (the root of a site of several, which
# sends each reader to theirs, never is). Nothing answers with a language in
# front. default: the language index.html is written in.
single=$(echo "$pages" | grep -x /)
default=$(sed -n 's|.*<html lang="\([a-z]*\)".*|\1|p' public/index.html)

if [ -n "$single" ]; then
	expect / '%{http_code} %{redirect_url}' '200 '
	expect "/$default${page%/}" '%{http_code}' 404
	# The theme's 404 page if it has one, else the server's own.
	if [ -f public/404.html.br ]; then
		expect /no-such-page '%{http_code} %{size_download}' "404 $(wc -c < public/404.html.br | tr -d ' ')"
	else
		expect /no-such-page '%{http_code}' 404
	fi
else
	# The root has no language: the browser's first, if the site has it, else the
	# default (the one index.html is written in), and told to the caches. Only the
	# first of the list counts. langs: the site's, the root pages of the sitemap.
	langs=$(echo "$pages" | sed -n 's|^/\([a-z][a-z]*\)$|\1|p')
	other=$(echo "$langs" | grep -v "^$default$" | sed -n 1p)
	expect / '%{http_code} %{redirect_url}' "302 $base/$default"
	expect / '%{http_code} %{redirect_url}' "302 $base/$default" -H 'Accept-Language: ja, zz;q=0.5'
	expect / '%{http_code} %{redirect_url}' "302 $base/$other" -H "Accept-Language: $other-CH, $default;q=0.5"
	expect / '%{http_code} %{redirect_url}' "302 $base/$default" -H "Accept-Language: $default, $other;q=0.9"
	expect / '%{http_code} %{redirect_url}' "302 $base/$default" -H "Accept-Language: ja, $other;q=0.8"
	expect / '%header{vary}' 'Accept-Language'

	# An address with no language leads for good to its page: /projekte/nachtlinien
	# to /de/projekte/nachtlinien. Worked out here from the sitemap, not read from
	# the .htaccess: a rule that is wrong or gone must be seen. A name several
	# languages share goes to the default language's page, else the first's.
	old=$(echo "$pages" | sed -n 's|^/\([a-z][a-z]*\)\(/.*\)$|\2 \1 &|p' |
		awk -v preferred="$default" '!($1 in url) || $2 == preferred { url[$1] = $3 } END { for (a in url) print a, url[a] }')
	while read -r from to; do
		expect "$from" '%{http_code} %{redirect_url}' "301 $base$to"
	done <<-EOF
	$old
	EOF

	# The 404 of each language: an unknown page under /xx/ shows that language's
	# 404 page (told by its size, brotli), any other address the default's.
	for lang in $langs; do
		expect "/$lang/no-such-page" '%{http_code} %{size_download}' "404 $(wc -c < "public/$lang/404.html.br" | tr -d ' ')"
	done
	expect /no-such-page '%{http_code} %{size_download}' "404 $(wc -c < "public/$default/404.html.br" | tr -d ' ')"
fi

# What never changes is cached for a year: the fonts, and an image.
for asset in $(cd public && ls fonts/* 2>/dev/null; find medias -name '*.avif' 2>/dev/null | head -1); do
	expect "/$asset" '%{http_code} %header{cache-control}' '200 public, max-age=31536000, immutable'
done

[ $failed = 0 ] && echo "✓ $kind: $n checks" || { echo "✗ $kind: $failed of $n checks failed"; exit 1; }
