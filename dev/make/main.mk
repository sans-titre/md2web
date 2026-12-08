# dev/make/main.mk — the engine's developer tools, included by
# engine/make/main.mk when make is run from dev/ (dev/Makefile). They test the
# engine, not a site.

help::
	row() { printf '  %-18s %s\n' "$$1" "$$2"; }
	echo
	echo Dev: checks
	row "check" "Ask a throwaway Apache and the preview server the same URL questions"
	row "snapshot" "Build and compare public/ with snapshot/"
	row "snapshot-update" "Build and write snapshot/ from public/"
	row "" "from md2web: every example's, EXAMPLE=<name> for one"
	echo
	echo Dev: quality
	row "lint" "Check the engine's code: Biome, then the types"
	row "format" "Apply Biome's fixes and formatting"
	echo
	echo Dev: tests
	row "test" "Unit, integration, then new-site-test"
	row "unit" "The engine's unit tests, with their coverage; TESTS=<files> for some"
	row "integration" "Snapshot, check and validate; from md2web: every example's, then the process tests; EXAMPLE=<name> for one example"
	row "new-site-test" "Make a new site in a throwaway folder, and check it"

include dev/make/lint.mk dev/make/test.mk
# In an example, its own build is checked; at md2web's root, which is no site,
# every example of examples/ is (dev/make/examples.mk).
ifneq ($(wildcard site.json),)
include dev/make/check.mk dev/make/snapshot.mk
else
include dev/make/examples.mk dev/make/package.mk
endif
