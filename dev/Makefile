# dev/Makefile — the engine's developer's way in: "make" from dev/ (or
# make -C dev) lists everything, the developer's tools and the site's
# commands; from the site's folder, only the site's.
#
# Every command runs from the site's folder, so the paths stay the site's:
# this file hands the goals over to it, all at once (so "site down" keeps its
# meaning), with DEV=1, which adds dev/make/main.mk. A variable given here,
# GO=1 or TO=…, reaches it as well.

.SILENT:
MAKEFLAGS += --no-print-directory

GOALS := $(or $(MAKECMDGOALS),help)

$(firstword $(GOALS)):
	$(MAKE) -C .. DEV=1 $(GOALS)

# The other goals are done by the call above.
$(wordlist 2,$(words $(GOALS)),$(GOALS)):
	:

.PHONY: $(GOALS)
