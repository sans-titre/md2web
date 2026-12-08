# engine/make/validate.mk — the HTML of the built site (make validate). It reads
# the built site: make build first.
#
# make validate — every page of public/ through the W3C's own validator (Nu
# Html Checker, vnu), errors only. A site that writes CSS the validator does
# not know yet says what to leave out in W3C_IGNORE, a regular expression
# found in a message to drop it, in its Makefile before the include:
#   W3C_IGNORE := container-type|Parse Error
#
# md2web check, in the build image, which carries the validator
# (engine/docker/Dockerfile.build); the CLI refuses a site not built.

.PHONY: validate

W3C_IGNORE ?=

validate: $(IMAGE_STAMP)
	$(DOCKER_RUN) -e W3C_IGNORE='$(W3C_IGNORE)' $(BUILD_IMAGE) node engine/cli.js check $(if $(V),--verbose)
