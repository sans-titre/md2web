# dev/make/test.mk — the tests: the unit tests of the engine and of the
# reader (dev/test/*.test.js), run by Node's own test runner inside the build
# image, and the integration tests, which are the checks of the built site and,
# at md2web's root, the process tests (dev/test/process/, docs/tests.md).
#
#   make test          unit, then integration
#   make unit          the unit tests, with their coverage of engine/lib/ and reader/;
#                      TESTS=<files> runs those alone, without coverage, while working;
#                      TEST_CONCURRENCY=<n> files at once at most, here and in integration
#   make integration   build and compare with the snapshot, check, validate;
#                      at md2web's root, then the process tests
#   make new-site-test a new site made in a throwaway folder, and checked

.PHONY: test unit integration new-site-test

# The coverage counts every file of engine/lib and of reader/ (reader/vendor/,
# copied as published, left out), loaded by a test or not. It is a report, with
# no floor: a test is written for a case, never for the figure (docs/tests.md).

test: unit integration new-site-test

# TESTS: the test files to run alone (dev/test/font-add.test.js), the loop of
# whoever works on one module; the coverage, which counts every file, is the
# whole run's.
COVERAGE := --experimental-test-coverage --test-coverage-include-all \
	--test-coverage-include='engine/lib/**/*.js' \
	--test-coverage-include='reader/**/*.js' \
	--test-coverage-exclude='reader/vendor/**'

# The unit tests are dev/test/*.test.js, the engine's modules called in the
# test's own process. The tests that start the engine as a process are
# dev/test/process/ (dev/make/examples.mk runs them): no coverage there, what
# they leave out is covered here.
UNIT_TESTS := 'dev/test/*.test.js'
PROCESS_TESTS := 'dev/test/process/*.test.js'

# How many test files run at once: Node's own, the cores less one, which
# measured the fastest for both suites while each stays far below a laptop's
# memory (docs/tests.md), so no ceiling is set. A machine short of memory
# lowers it: make unit TEST_CONCURRENCY=2.
CONCURRENCY := $(if $(TEST_CONCURRENCY),--test-concurrency=$(TEST_CONCURRENCY))

unit: $(IMAGE_STAMP)
	$(DOCKER_RUN) $(BUILD_IMAGE) node --test $(CONCURRENCY) \
		$(if $(TESTS),$(TESTS),$(COVERAGE) $(UNIT_TESTS))

# In a site, its own build; at md2web's root, every example's
# (dev/make/examples.mk).
ifneq ($(wildcard site.json),)
integration:
	$(MAKE) snapshot
	$(MAKE) check
	$(MAKE) validate
endif

# What make new-site makes (engine/make/new-site.mk) from the smallest
# example, in a throwaway folder:
# an id of its own, no snapshot/, engine/ and reader/ pulled as subtrees, no
# dev/, and md2web's shared *-split branches left as they were. Not
# in CI: a checkout of one commit has no history to split. The new site is
# not built: its build is this one's, the files being the same.
#   id_of,site.json   its "id" line
#   pulled,folder,dir the commit of dir/ that pulled folder/ in, if any
#   split_branches    the shared *-split branches, each with its commit
id_of  = grep '"id"' $(1)
pulled = git -C $(2) log -1 --format=%h --grep='^git-subtree-dir: $(1)$$'
split_branches = git for-each-ref --format='%(refname:short) %(objectname)' 'refs/heads/*-split'

new-site-test:
	work=$$(mktemp -d)
	trap 'rm -rf "$$work"' EXIT
	before=$$($(split_branches))
	$(MAKE) new-site FROM=blank TO="$$work/site" >/dev/null
	[ "$$($(call id_of,examples/blank/site.json))" != "$$($(call id_of,"$$work/site/site.json"))" ] || { echo "✗ new site: it kept this site's id"; exit 1; }
	[ ! -e "$$work/site/snapshot" ] || { echo "✗ new site: it holds a snapshot/"; exit 1; }
	[ -n "$$($(call pulled,engine,"$$work/site"))" ] || { echo "✗ new site: engine/ is not a subtree"; exit 1; }
	[ -n "$$($(call pulled,reader,"$$work/site"))" ] || { echo "✗ new site: reader/ is not a subtree"; exit 1; }
	[ ! -e "$$work/site/dev" ] || { echo "✗ new site: it holds dev/"; exit 1; }
	[ "$$before" = "$$($(split_branches))" ] || { echo "✗ new site: it changed the shared *-split branches"; exit 1; }
	[ -z "$$(git branch --list 'new-site-*')" ] || { echo "✗ new site: it left a new-site-* branch"; exit 1; }
	echo "✓ new site: its own id, no snapshot, the engine as subtrees"
