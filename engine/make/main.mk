# engine/make/main.mk — every command, included by the site's Makefile. "make"
# lists them, README.md says what each does. Everything runs in Docker: the
# host needs only Docker and make (NATIVE=1 runs the preview without Docker, on
# a machine that has the tools: engine/make/site.mk).

# Recipes are not echoed (make -n shows them): some carry credentials, and
# the output stays the commands' own. Each recipe runs as ONE shell script,
# so it reads as one: no "; \" at line ends. -e: the first failing line stops
# it, as make does line by line without .ONESHELL.
.SILENT:
.ONESHELL:
.SHELLFLAGS := -ec
MAKEFLAGS   += --no-print-directory
# A "$$" in a prerequisite list is expanded only when make checks that target:
# what asks Docker runs only for the targets that need it.
.SECONDEXPANSION:

ROOT := $(CURDIR)

# $(call slug,Some Name) → some-name: lowercased, every run of characters
# Docker refuses in a name squeezed into one dash, none left at either end.
slug = $(shell printf '%s' '$(1)' | tr 'A-Z' 'a-z' | tr -cs 'a-z0-9' '-' | sed 's/^-//; s/-$$//')

# Docker names come from the site's folder (My-Site → my-site). No setup
# step, a fresh clone works as is; set PROJECT before the include to choose another.
PROJECT     := $(or $(PROJECT),$(call slug,$(notdir $(ROOT))))
BUILD_IMAGE := $(PROJECT)-build
APACHE      := $(PROJECT)-apache
ENGINE      := $(PROJECT)-engine

# Every image carries the site's folder as a label: docker.mk finds them by it.
LABEL := engine.site

# $(call docker_build,apache) builds engine/docker/Dockerfile.apache into
# <project>-apache. --quiet still prints the new image's id: dropped.
docker_build = docker build --quiet -f engine/docker/Dockerfile.$(1) --label "$(LABEL)=$(ROOT)" -t $(PROJECT)-$(1) engine/docker/ >/dev/null
# $(call label_of,image) prints the folder it was built for; nothing (and no
# "No such image" error) if it was not built by the engine or does not exist.
label_of     = docker image inspect -f '{{index .Config.Labels "$(LABEL)"}}' $(1) 2>/dev/null

# -u: files owned by the current user (not root). HOME=/tmp: nothing written
# outside /app. --init: a process running as the container's PID 1 ignores
# Ctrl+C; with a small init in front of it, Ctrl+C stops it. Docker is given
# the folder that holds the engine and starts in the site: the site's own
# folder, or md2web's for one of its examples, whose engine/ is a link to
# md2web's (examples/README.md).
ENGINE_HOME := $(patsubst %/,%,$(dir $(realpath $(ROOT)/engine)))
IN_HOME     := $(patsubst $(ENGINE_HOME)%,%,$(ROOT))
DOCKER_RUN = docker run --rm --init -u $$(id -u):$$(id -g) -e HOME=/tmp -v "$(ENGINE_HOME)":/app -w /app$(IN_HOME)

# Checks that stop make with a message, before the recipe runs a single line
# (make expands a whole recipe first). A comma in the message is written $(comma).
#   $(call require,value,message)  stops when value is empty
#   $(call forbid,value,message)   stops when it is not
require = $(if $(strip $(1)),,$(error $(2)))
forbid  = $(if $(strip $(1)),$(error $(2)))
comma  := ,

# make <noun> <action> runs <noun>-<action> (site-up, deploy-local…). No action
# takes the first, the harmless one; a word of another family is ignored, so
# "make site production" can't mean anything.
NOUNS           := site deploy content docker subtree
ACTIONS_site    := up down status watch
ACTIONS_deploy  := local production
ACTIONS_content := copy restore
ACTIONS_docker  := list remove
ACTIONS_subtree := split pull
ACTIONS         := $(foreach noun,$(NOUNS),$(ACTIONS_$(noun)))

# $(call action_of,site) → the action asked for site on the command line, or its first.
action_of = $(or $(filter $(ACTIONS_$(1)),$(MAKECMDGOALS)),$(firstword $(ACTIONS_$(1))))

.DEFAULT_GOAL := help
# deploy/ is a directory: without .PHONY make would call the target up to
# date and do nothing.
.PHONY: help $(NOUNS) $(ACTIONS)

# Written by hand, not generated: each line says what the target is for.
# Client: what the client's interface calls (docs/interface.md), the client
# never types make. Designer: the rest of the site's work. A rule of two
# colons: dev/make/main.mk, from dev/, adds its own lines after these
# (manual §4.13).
help::
	row() { printf '  %-18s %s\n' "$$1" "$$2"; }
	echo Client
	row "site [up]" "Preview the site at its local address; NATIVE=1 without Docker"
	row "site down" "Stop the preview"
	row "site status" "Say whether the preview runs, and where"
	row "deploy production" "Say what a send would change; GO=1 sends it"
	row "content copy" "The content alone, as a .zip: TO=<folder>"
	row "content restore" "The content from a copy, after a copy of it: FROM=<file.zip>"
	echo
	echo Designer
	row "site watch" "Preview the site, built again at every save; Ctrl+C stops"
	row "deploy [local]" "Rehearse a send: the site sent to a local Apache, port 8001"
	row "build" "Build the site into public/"
	row "validate" "Validate the HTML of the built site"
	row "summary" "Write summary.md: the line each page says about itself"
	row "clean" "Remove public/"
	row "new-site" "A new site made from this one, its own id: TO=<folder>"
	row "docker [list]" "Every image the engine built on this host"
	row "docker remove" "This site's images and the orphans; IMAGE=<name> for one"
	row "subtree split" "In md2web, on main: the branches of engine/ and reader/, made again"
	row "subtree pull" "In a site: those two brought up to date; FROM=<md2web's folder>"
	row "install" "The md2web command in ~/.local/bin, and its man page"
	row "uninstall" "Both removed"

$(NOUNS):
	$(MAKE) $@-$(call action_of,$@)

# The action words are goals too: they must exist, and do nothing.
$(ACTIONS):
	:

include engine/make/build.mk engine/make/site.mk engine/make/deploy.mk engine/make/content.mk engine/make/docker.mk engine/make/validate.mk engine/make/new-site.mk engine/make/subtree.mk engine/make/cli.mk

# The engine's developer tools, only when make is run from dev/ (dev/Makefile
# sets DEV): from the site's folder, only the site's commands.
ifdef DEV
include dev/make/main.mk
endif
