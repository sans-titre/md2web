# engine/make/site.mk — the site's preview: built, then served by the CLI's own
# server (engine/lib/preview.js), answering as the host does. Nothing else runs
# for it, no Apache.
#
#   make site [up]    build the site and serve it, at http://localhost:8000
#   make site watch   the same, then built again at every save; Ctrl+C stops
#                     watching, the preview stays up
#   make site status  say whether it runs, and where
#   make site down    stop it
#
#   PORT=<n>   the port, 8000 by default (0: any free one)
#   NATIVE=1   run the CLI on this machine, with its own Node, vips and
#              avifenc: no Docker. Without it the CLI runs in the build image.
#
# What is printed is the CLI's, for whoever writes the site, in its language;
# V=1 adds what the tools print. make only chooses where the CLI runs.
#
# In Docker the CLI starts the preview server, which has to live on after the
# call that started it. So the CLI does not run in a container made for one
# call (DOCKER_RUN) but in one that stays up for the site, the engine
# container, and each call is a docker exec into it: the server it started is
# still there at the next. The container shares the host's network, so the
# preview answers on the host's own port. It is made again when the build image
# changed: the tools it holds are the new image's.

PORT ?= 8000

.PHONY: site-up site-down site-status site-watch

# What the CLI needs in Docker, and no more: the build image, which natively
# there is none of. Expanded when the target is checked (.SECONDEXPANSION).
build_image_unless_native = $(if $(NATIVE),,$(IMAGE_STAMP))

# Whether the engine container runs on the build image as it is now. Asked of
# Docker in one call each, the two answers compared as text: the container's
# image id and whether it runs, against the build image's id and "true". A
# container that does not exist answers nothing, and a stopped one "false".
# The {{…}} are Go templates of docker inspect.
#   engine_state     the container's image id and whether it runs
#   build_image_id   the build image's id
engine_state   = docker inspect -f '{{.Image}} {{.State.Running}}' $(ENGINE) 2>/dev/null
build_image_id = docker image inspect -f '{{.Id}}' $(BUILD_IMAGE)
engine_current = [ "$$($(engine_state))" = "$$($(build_image_id)) true" ]

# The engine container, started when there is none or when the build image is
# newer. DOCKER_RUN's --rm: one that stops leaves nothing to clean up.
# sleep infinity: its one process is only there to keep the container up; the
# CLI's server is started by each docker exec, and --init is what reaps it
# when it ends.
define engine_up
	if ! $(engine_current); then
		docker rm -f $(ENGINE) >/dev/null 2>&1 || true
		$(DOCKER_RUN) -d --name $(ENGINE) --network host $(BUILD_IMAGE) sleep infinity >/dev/null
	fi
endef

# NATIVE=1 needs Node on the machine. It is the one tool the CLI cannot say is
# missing, being what runs it: make says it. The CLI says every other.
node_present = command -v node >/dev/null || { echo "NATIVE=1: Node is missing on this machine"; exit 1; }

# $(call cli,command and options[,flags of docker exec]): the CLI's command,
# run in the engine container, or on this machine with NATIVE=1.
define cli
	$(if $(NATIVE),$(node_present),$(engine_up))
	$(if $(NATIVE),node engine/cli.js,docker exec $(2) $(ENGINE) node engine/cli.js) $(1) $(if $(V),--verbose)
endef

site-up: $$(build_image_unless_native)
	$(call cli,preview --port $(PORT))

# -it: Ctrl+C goes through docker exec to the CLI, which stops watching; the
# server it started goes on.
site-watch: $$(build_image_unless_native)
	$(call cli,preview --port $(PORT) --watch,-it)

site-down: $$(build_image_unless_native)
	$(call cli,stop)

site-status: $$(build_image_unless_native)
	$(call cli,status)
