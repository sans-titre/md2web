# dev/make/check.mk — the URL contract (make check), checked against servers
# of their own. It reads the built site: make build first.
#
# The .htaccess is what makes the site's URLs answer (a language for "/", the
# old addresses, a 404 in each language, brotli): the one thing a build cannot
# prove. So a throwaway Apache, the image site.mk runs, is handed the built site
# and asked, with curl, every question the .htaccess answers
# (dev/make/check.sh). The file tested is the one that will be deployed:
# nothing is rewritten, nothing that runs is touched, no port is fixed, and
# make site up is not needed: make build, then make check.
#
# The preview server (engine/lib/serve.js) answers the same questions from the
# table of addresses the build wrote beside public/. It is handed the same
# public/ and asked the same questions, so a rule the host has and the preview
# does not, or the other way round, fails the check. Both are asked even if the
# first fails: the check says every server that is wrong.

.PHONY: check

CHECK_APACHE := $(APACHE)-check
WEB_ROOT     := /usr/local/apache2/htdocs

# On the real hosting, TLS ends at a proxy: the .htaccess does not ask Apache
# whether the request is secure, it reads this variable (see its HTTPS rule).
# Set, the server answers as it does behind that proxy, with no redirect to https.
behind_proxy = -e HTTPS=on

# What the server holds, copied into its web root when it starts: the site, and
# a second copy in a subfolder, a preview kept inside production, which the
# .htaccess must refuse to serve. The web root starts empty (a tmpfs, gone with
# the container), so the image's decoy site is not there.
stage = cp -r /site/. htdocs/ && mkdir htdocs/nested && cp -r /site/. htdocs/nested/ && exec httpd-foreground

# The port Docker gave the server on this host.
published_port = docker port $(CHECK_APACHE) 80/tcp | head -1 | sed 's/.*://'

# The questions, put to each server from the build image, which has curl.
#   ask_host         the Apache, by the port Docker gave it.
#   start_preview    the preview server, started as the CLI starts it, on any
#                    free port (0). The port is the first line it prints, read
#                    from a named pipe, so that nothing polls for it; the
#                    server ends with the container.
#   ask_preview      the questions, put to that server in the same container.
ask_host      = $(DOCKER_RUN) --network host $(BUILD_IMAGE) sh dev/make/check.sh 127.0.0.1:$$($(published_port)) host
start_preview = mkfifo /tmp/port; node engine/lib/serve.js 0 public >/tmp/port & read -r port </tmp/port
ask_preview   = $(DOCKER_RUN) $(BUILD_IMAGE) sh -c '$(start_preview); sh dev/make/check.sh 127.0.0.1:$$port preview'

check:
	$(call require,$(wildcard public/sitemap.xml),public/ has no site: make build first)
	$(call docker_build,apache)
	trap 'docker rm -f $(CHECK_APACHE) >/dev/null 2>&1' EXIT
	docker run -d --rm --name $(CHECK_APACHE) $(behind_proxy) \
		--tmpfs $(WEB_ROOT) -v "$(ROOT)/public":/site:ro \
		-p 127.0.0.1::80 $(APACHE) sh -c '$(stage)' >/dev/null
	failed=0
	$(ask_host) || failed=1
	$(ask_preview) || failed=1
	exit $$failed
