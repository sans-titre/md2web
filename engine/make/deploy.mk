# engine/make/deploy.mk — sending the site to its host, and the rehearsal of it.
#
# Two stages, ONE send, the engine's (engine/lib/send.js, through its CLI):
# what goes out is sent exactly the way it was rehearsed locally, address
# aside. That is the whole point of putting an FTP server in the local image
# rather than a COPY.
#
# local is the rehearsal, the developer's: a local Apache with its FTP server
# and a decoy site, which the site is sent to the way OVH will get it. It is
# not the client's preview (make site, engine/make/site.mk), which is served
# by the CLI itself. The engine knows the local server (engine/lib/rehearse.js),
# nothing to declare. production belongs to the site: two lines in
# deploy/targets.mk (deploy/targets.example.mk is its model).
#
#   URL_production    := sftp://ftp.example.org    protocol included
#   TARGET_production := www                       the web root there
#
# Credentials have no place in the repo: USER_production= and
# PASSWORD_production= in deploy/.env (gitignored), and nothing else. It is
# read by make and not by a shell, so a line of prose makes it "missing
# separator" and breaks every target, "make build" included; a "#" in a
# password cuts the line silently.
#
# Without GO=1, production is only a dry run: what a send would send, and the
# files it would remove, read from the host and written nowhere. A word typed
# out of habit does not put a site online; the first send to a folder, which
# removes whatever else it holds, shows that list first. The CLI's send is the
# same: GO=1 is its --go.

-include deploy/targets.mk
-include deploy/.env

.PHONY: deploy-local deploy-production

# The rehearsal's ports: the local Apache's own, 8001 so that it never takes
# the preview's (make site, 8000), and its FTP server's.
REHEARSAL_PORT ?= 8001
FTP_PORT       ?= 2121

# Whether the local Apache runs: docker inspect names the container exactly,
# which a name filter of docker ps would not (the Apache of make check is
# another, its name followed by -check).
apache_running = [ "$$(docker inspect -f '{{.State.Running}}' $(APACHE) 2>/dev/null)" = true ]

# The local Apache, started if it does not run, and kept: a second rehearsal
# sends again to the same server. The container left over from an earlier
# one goes first, quietly.
# Every port is published on this machine only (127.0.0.1): the Apache and
# its FTP server answer to nobody else on the network, the FTP login being a
# well-known one. The passive port range is published one-to-one: vsftpd hands
# the client a port number, so the same number has to answer on the host — a
# mapping that shifts them would leave every transfer hanging (see
# engine/docker/apache/vsftpd.conf).
# docker run -d and docker rm print the container's id or name: dropped.
LOOPBACK := 127.0.0.1
define apache_up
	if ! $(apache_running); then
		docker rm -f $(APACHE) >/dev/null 2>&1 || true
		$(call docker_build,apache)
		docker run -d --name $(APACHE) \
			-p $(LOOPBACK):$(REHEARSAL_PORT):80 -p $(LOOPBACK):$(FTP_PORT):21 \
			-p $(LOOPBACK):30000-30009:30000-30009 \
			$(APACHE) >/dev/null
	fi
endef

# The site built and sent to the local Apache, as a host gets it, then said
# where it answers (engine/lib/rehearse.js). The CLI reaches the FTP server by
# the port Docker published on the host.
deploy-local: $$(build_image_unless_native)
	$(apache_up)
	$(call cli,rehearse --port $(REHEARSAL_PORT) --ftp-port $(FTP_PORT))

# Where the site goes, handed to the CLI in its environment and never on a
# command line: make exports each value to the recipe, and Docker takes it
# from there (-e with a name alone). private: the recipes of the
# prerequisites do not get them.
deploy-production: private export SEND_URL      = $(URL_production)
deploy-production: private export SEND_TARGET   = $(TARGET_production)
deploy-production: private export SEND_USER     = $(USER_production)
deploy-production: private export SEND_PASSWORD = $(PASSWORD_production)
deploy-production: SEND_GO := $(if $(GO),--go)

# The CLI builds the site, sends it and says so, in the site's language; V=1
# adds what the tools print. --name: Docker refuses a second container of the
# same name, so a second send started while one runs stops at once.
# Every check runs before anything is sent. An empty TARGET would send the
# site into the login's home directory.
deploy-production: $(IMAGE_STAMP)
	$(call require,$(URL_production),No production declared: URL_production and TARGET_production in deploy/targets.mk)
	$(call require,$(TARGET_production),No production declared: URL_production and TARGET_production in deploy/targets.mk)
	$(call require,$(USER_production),Credentials missing: USER_production= and PASSWORD_production= in deploy/.env)
	$(DOCKER_RUN) --name $(PROJECT)-deploy --network host \
		-e SEND_URL -e SEND_TARGET -e SEND_USER -e SEND_PASSWORD \
		$(BUILD_IMAGE) node engine/cli.js send $(if $(V),--verbose) $(SEND_GO)
	$(if $(GO),,echo "Dry run. To send: add GO=1")
