# engine/make/content.mk — a copy of the content alone, and the content
# restored from one (engine/lib/copy.js, through its CLI).
#
#   make content copy TO=<folder>          content/, as a .zip
#                                          in that folder
#   make content restore FROM=<file.zip>   the content replaced by the copy's,
#                                          after a copy of it, beside that file
#
# The CLI runs in a container: the folder is mounted at /copy, where it reads
# it. A folder that is not there is not mounted, since Docker would create it
# as root: the CLI is called without it, and says so. /etc/localtime: the
# time in a copy's name is the machine's, not the container's.

.PHONY: content-copy content-restore

# $(call copy_cli,command arguments), the folder in the shell's $folder.
copy_cli = $(DOCKER_RUN) -v "$$folder":/copy -v /etc/localtime:/etc/localtime:ro $(BUILD_IMAGE) node engine/cli.js $(1) $(if $(V),--verbose)
# $(call nowhere_cli,command): the same, with nothing to mount.
nowhere_cli = $(DOCKER_RUN) $(BUILD_IMAGE) node engine/cli.js $(1) $(if $(V),--verbose)

content-copy: $(IMAGE_STAMP)
	if [ -n "$(TO)" ] && folder=$$(cd -- "$(TO)" 2>/dev/null && pwd); then
		$(call copy_cli,copy /copy)
	else
		$(call nowhere_cli,copy)
	fi

content-restore: $(IMAGE_STAMP)
	if [ -f "$(FROM)" ]; then
		folder=$$(cd -- "$$(dirname -- "$(FROM)")" && pwd)
		$(call copy_cli,restore "/copy/$$(basename -- "$(FROM)")")
	else
		$(call nowhere_cli,restore)
	fi
