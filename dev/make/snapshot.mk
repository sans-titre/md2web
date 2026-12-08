# dev/make/snapshot.mk — the site built, and compared with the build last
# approved (snapshot/). The unit tests pin each module; this pins what the
# engine makes of a whole site, whatever moves inside it.
#
#   make snapshot          build, then compare public/ with snapshot/: every
#                          difference is shown, and any one fails
#   make snapshot-update   build, then write snapshot/ from public/, to commit
#                          with the change that moves it
#
# A site with no snapshot/ is not compared: a real site's content changes with
# every text, and would fail every time. The example site, kept as a fixture,
# has one.

.PHONY: snapshot snapshot-update

snapshot: build
	$(DOCKER_RUN) $(BUILD_IMAGE) sh dev/make/snapshot.sh compare

snapshot-update: build
	$(DOCKER_RUN) $(BUILD_IMAGE) sh dev/make/snapshot.sh update
