# engine/make/new-site.mk — a new site, made from one of md2web's examples.
#
#   make new-site FROM=minimal TO=../sans-titre
#
# FROM: blank, minimal or complete (examples/README.md), the size to start
# from. The new folder holds that example's theme, its content as an example
# to write over, its settings with an id of its own, and the engine and the
# reader as git subtrees of md2web
# (docs/architecture.md, "How a site gets the engine"). Nothing of the
# example's identity goes with it: not its id, not its snapshot/ or its
# history. Run from md2web, where the engine is written: a site that pulls
# the engine has no history of it to hand on.
#
# git runs on the host, as it does for whoever cloned md2web; the rest of
# the engine runs in Docker.

.PHONY: new-site

# What a new site is made of, as git tracks it in the example.
NEW_SITE_FILES := build.js Makefile site.json .gitignore content theme deploy/targets.example.mk
# The folders a site holds as subtrees, each pulled from the branch of its
# history alone, <folder>-split (engine/make/subtree.mk keeps them up to date).
# Not dev/: it tests the engine, and stays in md2web.
SUBTREES := engine reader
# The branch a new site's folder is split into, its own and removed once
# added: the shared <folder>-split are made from main alone (subtree.mk), and
# a new site may be made from a chantier's branch. One left by a new site
# that failed is removed first.
new_site_branch = new-site-$(1)
drop_new_site_branch = git -C "$(ROOT)" branch -D $(call new_site_branch,$(1))

new_site = $(abspath $(TO))
example  = $(ROOT)/examples/$(FROM)
# The examples there are, by name: each folder of examples/ with a site.json.
examples = $(patsubst $(ROOT)/examples/%/site.json,%,$(wildcard $(ROOT)/examples/*/site.json))

# A commit of this repository that pulled the engine in: git subtree writes
# "git-subtree-dir: engine" in its message. Empty in md2web.
engine_pulled = $(shell git -C "$(ROOT)" log -1 --format=%h --grep='^git-subtree-dir: engine$$')

# Who commits, as git signs a commit: empty when git does not know, which
# would stop the new site's first commit halfway. Asked outside any
# repository: the new one gets only what the machine's settings say.
committer = $(shell git -C / var GIT_COMMITTER_IDENT 2>/dev/null)

# A random id, as Linux gives one: who the new site is, for its host
# (site.json, "id").
new_id = $$(cat /proc/sys/kernel/random/uuid)

# The id line of site.json, "id": "<anything>", its value replaced by $$id.
# sed: \1 is what comes before the value, kept as written.
ID_LINE := s/^\([[:space:]]*"id":[[:space:]]*\)"[^"]*"/\1"'"$$id"'"/

# What git says of its work (a commit's hash, a fetch), shown with V=1 only.
git_quiet = $(if $(V),,>/dev/null 2>&1)

# The git commands of a subtree, as commands to run, the caller choosing what
# is said of them (git_quiet here, subtree.mk shows a failure).
# $(call subtree_split,engine,branch): that branch made again from the
# history of engine/ (the same commits each time for the same history).
subtree_split = git -C "$(ROOT)" subtree split --prefix=$(1) -b $(2)
# $(call subtree_add,engine,site,from,branch): engine/ in the site's folder,
# from that branch of the md2web folder `from`, squashed to one commit.
subtree_add = git -C "$(2)" subtree add --prefix=$(1) "$(3)" $(4) --squash
# $(call subtree_pull,engine,site,from): the same, engine/ already there:
# what is new on that branch, squashed to one commit. The merge is made with
# git's message, no editor.
subtree_pull = GIT_MERGE_AUTOEDIT=no git -C "$(2)" subtree pull --prefix=$(1) "$(3)" $(1)-split --squash

new-site:
	$(call require,$(TO),TO is the folder of the new site: make new-site FROM=minimal TO=../my-site)
	$(call require,$(wildcard $(example)/site.json),FROM is the example to start from: $(examples))
	$(call forbid,$(wildcard $(new_site)),$(TO) exists already: name a folder that does not)
	$(call forbid,$(engine_pulled),this site pulls the engine; make a new site from md2web)
	$(call require,$(committer),git does not know who you are; nothing was made. Tell it once: git config --global user.name "Your Name" and git config --global user.email you@example.org)
	mkdir -p "$(new_site)"
	cd "$(example)" && git ls-files -z -- $(NEW_SITE_FILES) | xargs -0 cp --parents -t "$(new_site)" && cd "$(ROOT)"
	id=$(new_id)
	sed -i '$(ID_LINE)' "$(new_site)/site.json"
	git -C "$(new_site)" init --quiet
	git -C "$(new_site)" add --all
	git -C "$(new_site)" commit --quiet -m "feat: a new site, made from md2web's example $(FROM)"
	$(foreach folder,$(SUBTREES),{ $(call drop_new_site_branch,$(folder)) || true; } $(git_quiet) && $(call subtree_split,$(folder),$(call new_site_branch,$(folder))) $(git_quiet) && $(call subtree_add,$(folder),$(new_site),$(ROOT),$(call new_site_branch,$(folder))) $(git_quiet) && $(call drop_new_site_branch,$(folder)) $(git_quiet)
	)
	echo "✓ $(TO): a new site, its own id; there: make build, then make site"
