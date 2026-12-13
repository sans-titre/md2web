# engine/make/validate.mk — the HTML of the built site (make validate). It reads
# the built site: make build first.
#
# make validate — every page of public/ through the W3C's own validator (Nu
# Html Checker, vnu), errors only, but what "w3cIgnore" in site.json leaves out
# (engine/lib/validate.js).
#
# md2web check, in the build image, which carries the validator
# (engine/docker/Dockerfile.build); the CLI refuses a site not built.

.PHONY: validate

validate: $(IMAGE_STAMP)
	$(DOCKER_RUN) $(BUILD_IMAGE) node engine/cli.js check $(if $(V),--verbose)
