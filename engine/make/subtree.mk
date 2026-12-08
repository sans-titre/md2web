# engine/make/subtree.mk — the subtrees of md2web, split and pulled.
#
#   make subtree split                   in md2web, on main: engine-split and
#                                        reader-split, made again
#   make subtree pull                    in a site: engine/ and reader/
#                                        brought up to date, from ../02-md2web
#   make subtree pull FROM=<folder>      from that md2web folder instead
#
# md2web is where engine/ and reader/ are written; a site holds each as a git
# subtree (docs/architecture.md, "How a site gets the engine"). dev/, which
# tests the engine, stays in md2web. Split makes a branch of each folder's
# history alone, in md2web, from main only: a branch split from a chantier's
# would hold commits that a rebase rewrites, and no later split could follow
# it. Pull brings those
# branches into the site's own folders, squashed to one commit per folder,
# so its history stays its own. A site that has no reader/ yet gets it by
# git subtree add, the first time. The folders and the git commands are
# new-site.mk's: a new site is made with the same arguments.
#
# git runs on the host, as it does for whoever cloned md2web. It says nothing
# unless it fails, or V=1.

.PHONY: subtree-split subtree-pull

# The md2web folder a site pulls from, next to it by default.
FROM ?= ../02-md2web

# One target per folder: make does the looping, each recipe handles one (as
# docker.mk does). Never together: git keeps one index.
.NOTPARALLEL: subtree-split subtree-pull

# $(call git_or_say,command): command's output is kept, and shown only when
# it fails; V=1 shows it as it goes.
git_or_say = $(if $(V),$(1),out=$$($(1) 2>&1) || { echo "$$out" >&2; exit 1; })

# Is the folder, as it is now, in the site's repository? A subtree already
# there is pulled, otherwise it is added.
subtree_here = $(wildcard $(ROOT)/$(1))

# The branch md2web is on, the one split is made from.
current_branch = $(shell git -C "$(ROOT)" branch --show-current)

subtree-split: $$(addprefix split-subtree-,$$(SUBTREES))

split-subtree-%:
	$(call forbid,$(engine_pulled),this site pulls the engine$(comma) it has no history of it to split; run this in md2web)
	$(call require,$(filter main,$(current_branch)),split from main only$(comma) not from $(current_branch): merge the chantier first)
	$(call git_or_say,$(call subtree_split,$*,$*-split))
	echo "✓ $*-split: $$(git -C "$(ROOT)" rev-parse --short $*-split)"

# Every folder checked before any is pulled: a branch missing in md2web stops
# the pull before the site is half done.
subtree-pull: $$(addprefix pull-check-,$$(SUBTREES)) $$(addprefix pull-subtree-,$$(SUBTREES))
	$(if $(call subtree_here,dev),echo "dev/ stays in md2web now: git rm -r dev$(comma) then commit")

pull-check-%:
	$(call require,$(engine_pulled),this is md2web$(comma) where the engine is written; run this in a site)
	$(call require,$(wildcard $(FROM)/.git),$(FROM) is not md2web's folder: FROM=<its folder>)
	[ -n "$$(git -C "$(FROM)" branch --list $*-split)" ] || { echo "✗ $(FROM) has no $*-split branch: run make subtree split there" >&2; exit 1; }

pull-subtree-%:
	$(if $(call subtree_here,$*),$(call git_or_say,$(call subtree_pull,$*,$(ROOT),$(FROM))),$(call git_or_say,$(call subtree_add,$*,$(ROOT),$(FROM),$*-split)))
	echo "✓ $*: $(if $(call subtree_here,$*),brought up to date,added)"
