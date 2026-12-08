# dev/make/examples.mk — at md2web's root, which is no site: the integration
# tests and the snapshots of the examples of examples/, each run in its own
# folder as in a site of its own (examples/README.md).
#
#   make integration                    every example: snapshot, check, validate,
#                                       then the process tests (dev/test/process/)
#   make integration EXAMPLE=minimal    that example alone
#   make snapshot-update [EXAMPLE=…]    snapshot/ written again, every example's or one's

.PHONY: integration snapshot-update

# The examples: each folder of examples/ that holds a site.json, or the one
# EXAMPLE names.
EXAMPLES := $(or $(EXAMPLE),$(patsubst examples/%/site.json,%,$(wildcard examples/*/site.json)))
$(foreach name,$(EXAMPLES),$(if $(wildcard examples/$(name)/site.json),,$(error EXAMPLE=$(name): no examples/$(name)/site.json)))

# The process tests run once the examples are checked, and not for one example
# alone.
integration: $(addprefix integration-,$(EXAMPLES))
ifeq ($(EXAMPLE),)
integration: $(IMAGE_STAMP)
	$(DOCKER_RUN) $(BUILD_IMAGE) node --test $(CONCURRENCY) $(PROCESS_TESTS)
endif

snapshot-update: $(addprefix snapshot-update-,$(EXAMPLES))

# $(MAKE) -C, so that the example's Makefile is read, and DEV=1, so that its
# developer's tools are.
integration-%:
	echo "== examples/$*"
	$(MAKE) -C examples/$* DEV=1 integration

snapshot-update-%:
	$(MAKE) -C examples/$* DEV=1 snapshot-update
