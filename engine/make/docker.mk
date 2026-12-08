# engine/make/docker.mk — what the engine leaves in Docker, and taking it back.
#
#   make docker list                 every image the engine built on this host
#   make docker remove               this site's images, and the orphans
#   make docker remove IMAGE=<name>  that one only
#
# Found by their label, the site folder they were built for, not by name: a
# renamed or deleted folder leaves orphans. The base images (node, httpd) carry
# no label and are never touched: other projects may use them.

.PHONY: docker-list docker-remove remove-own-containers

# Asked of Docker only when a recipe or a prerequisite list below is expanded.
#   engine_images        every image the engine built, by id
#   folder_of,id         the site folder it was built for
#   users_of,id          the containers created from it
#   line_of,id           its line in docker image ls: name, id, size
#   owner_of,id          "this site", another site's folder, or "orphan (was …)"
#   removable            this site's images and the orphans
engine_images = $(sort $(shell docker image ls -q --filter label=$(LABEL)))
folder_of     = $(shell $(call label_of,$(1)))
line_of       = docker image ls --filter label=$(LABEL) --format '{{printf "%-28s" .Repository}} {{.ID}} {{printf "%8s" .Size}}' | grep -F $(1)
users_of      = $(shell docker ps -a --filter ancestor=$(1) --format '{{.Names}}')
owner_of      = $(call owner,$(call folder_of,$(1)))
owner         = $(if $(filter $(ROOT),$(1)),this site,$(if $(wildcard $(1)),$(1),orphan (was $(1))))
removable     = $(foreach id,$(engine_images),$(if $(filter this orphan,$(firstword $(call owner_of,$(id)))),$(id)))

# One target per image: make does the looping, each recipe handles one.
docker-list: $$(addprefix list-image-,$$(engine_images))
	$(if $^,,echo "No image built by the engine.")
	docker ps -a --filter label=$(LABEL) --format 'container {{.Names}}: {{.Status}}'

list-image-%:
	echo "$$($(call line_of,$*))  $(call owner_of,$*)"

# A container still on an image is removed if it is this site's own: the local
# Apache of a rehearsal (deploy.mk), the engine's long-lived container
# (site.mk), which takes the preview's server with it. Any other (another
# site's, a deploy in progress) blocks the removal.
# $(call free,id,containers): call's arguments are expanded once, so Docker
# is asked once per image.
free = $(call forbid,$(filter-out $(APACHE) $(ENGINE),$(2)),$(1): used by container $(2)$(comma) stop it first)$(if $(2),$(MAKE) remove-own-containers)

# $(call remove_container,name): that container, stopped if it runs, when
# there is one; none is not an error, a failure of Docker is.
remove_container = if docker container inspect $(1) >/dev/null 2>&1; then docker rm -f $(1) >/dev/null; fi

remove-own-containers:
	$(call remove_container,$(APACHE))
	$(call remove_container,$(ENGINE))

docker-remove: $$(addprefix remove-image-,$$(or $$(IMAGE),$$(removable)))
	$(if $^,,echo "Nothing to remove.")

remove-image-%:
	$(call require,$(call folder_of,$*),$*: not built by the engine$(comma) left alone)
	$(call free,$*,$(call users_of,$*))
	docker rmi $*
