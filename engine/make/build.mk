# engine/make/build.mk — builds public/, ALWAYS inside the build container
# (Node + avifenc + vips), never on the host. The repo is mounted as a volume:
# public/ and the .cache/avif cache land back on the host (persistent content cache).

.PHONY: build clean summary FORCE

# Build image (toolchain). It is built only when needed, and make decides.
# The stamp is an empty file whose date records the last build (manual §4.8):
# make rebuilds when the Dockerfile is newer, and FORCE (§4.7) adds the case
# make cannot see, an image missing or not labelled for this folder.
# $$(…): expanded only when the stamp is checked (.SECONDEXPANSION), so
# "make help" never asks Docker.
#
# When the build fails, make stops: an image left over from an older
# Dockerfile would build the site with other tools, and say nothing. The stamp
# is left alone, so the next run tries again.
IMAGE_STAMP   := .cache/build-image.stamp
DOCKERFILE    := engine/docker/Dockerfile.build

image_is_ours = $(filter $(ROOT),$(shell $(call label_of,$(BUILD_IMAGE))))

$(IMAGE_STAMP): $(DOCKERFILE) $$(if $$(image_is_ours),,FORCE)
	$(call docker_build,build) || {
		echo "build image: ✗ failed; the older image is not used" >&2
		exit 1
	}
	mkdir -p $(@D)
	touch $@
	echo "build image: rebuilt" >&2

FORCE:

# The CLI's build (md2web build): the site's build.js, or the engine's. V=1:
# a designer's error comes with Node's stack (engine/index.js).
build: $(IMAGE_STAMP)
	$(DOCKER_RUN) $(BUILD_IMAGE) node engine/cli.js build $(if $(V),--verbose)

clean:
	rm -rf public

# make summary — writes summary.md: the one line each page says about itself
# (search result, link preview card). Read back out of the built HTML rather
# than recomputed, so the file holds what is shipped; hence the build first.
# summary.md is gitignored. It holds for a text that opens on a sentence
# standing alone: the site's writing convention to keep.
summary: build
	$(DOCKER_RUN) -e W3C_IGNORE='$(W3C_IGNORE)' $(BUILD_IMAGE) node engine/cli.js check --summary $(if $(V),--verbose)
