# engine/make/cli.mk — the md2web command (engine/md2web), installed for a
# developer who works from a checkout, and what it asks of make. Whoever only
# uses md2web installs the .deb (dev/deb/, docs/architecture.md).
#
#   make install     md2web in ~/.local/bin, its man page in ~/.local/share/man,
#                    what Tab gives after it in bash and in zsh
#   make uninstall   all removed
#
# ~/.local/bin is where a person's own commands go (XDG base directories);
# man finds ~/.local/share/man from it. A link, not a copy: the command stays
# the engine's, brought up to date with it. bash-completion finds its folder
# by itself; zsh reads no folder of a person's own until ~/.zshrc names it.

BIN_DIR := $(HOME)/.local/bin
MAN_DIR := $(HOME)/.local/share/man/man1
BASH_COMPLETIONS := $(HOME)/.local/share/bash-completion/completions
ZSH_COMPLETIONS := $(HOME)/.local/share/zsh/site-functions

.PHONY: install uninstall cli-engine

install:
	mkdir -p $(BIN_DIR) $(MAN_DIR) $(BASH_COMPLETIONS) $(ZSH_COMPLETIONS)
	ln -sf "$(ENGINE_HOME)/engine/md2web" $(BIN_DIR)/md2web
	gzip -9nc engine/md2web.1 > $(MAN_DIR)/md2web.1.gz
	ln -sf "$(ENGINE_HOME)/engine/completion/md2web.bash" $(BASH_COMPLETIONS)/md2web
	ln -sf "$(ENGINE_HOME)/engine/completion/_md2web" $(ZSH_COMPLETIONS)/_md2web
	echo "md2web installed: $(BIN_DIR)/md2web, man md2web"
	echo "Tab completes it in a new bash; in zsh, with this line in ~/.zshrc, before compinit:"
	echo "  fpath=($(ZSH_COMPLETIONS) \$$fpath)"

uninstall:
	rm -f $(BIN_DIR)/md2web $(MAN_DIR)/md2web.1.gz \
		$(BASH_COMPLETIONS)/md2web $(ZSH_COMPLETIONS)/_md2web
	echo "md2web removed"

# For engine/md2web, without Node on the machine: the engine container up on
# the current build image (site.mk), then its name on stdout, alone; what
# readying it prints goes to stderr.
cli-engine: $(IMAGE_STAMP)
	{
		$(engine_up)
	} >&2
	echo $(ENGINE)
