# dev/make/package.mk — the Debian package, at md2web's root, which is no site.
#
#   make package    build dist/md2web_<version>_amd64.deb, in the build image
#   make test-deb   install it on clean Debian 12 and Ubuntu 24.04, and check it
#   make release-notes TAG=v0.1.0
#                   the note its release page will show, read before tagging
#
# The build runs in the image the sites are built with: it carries the Node,
# git and curl the script needs, so the package has no image of its own. The
# scripts and what they pin are in dev/deb/; CI runs both on every push and
# publishes the package at a v* tag (.github/workflows/).

.PHONY: package test-deb release-notes

DEB_SCRIPTS := dev/deb

# Listed by make help, after the other developer's tools (a rule of two
# colons, manual §4.13), here only: an example has no package.
help::
	row() { printf '  %-18s %s\n' "$$1" "$$2"; }
	echo
	echo Dev: package
	row "package" "Build dist/md2web_<version>_amd64.deb, in the build image"
	row "test-deb" "Install it on clean Debian and Ubuntu, and check it"
	row "release-notes" "The note of a release page; TAG=<v0.1.0>"

package: $(IMAGE_STAMP)
	$(DOCKER_RUN) $(BUILD_IMAGE) bash $(DEB_SCRIPTS)/build-deb-in-container.sh
	echo "✓ Package: $$(ls dist/md2web_*_amd64.deb)"

test-deb:
	bash $(DEB_SCRIPTS)/test-deb.sh

release-notes:
	bash $(DEB_SCRIPTS)/release-notes.sh $(TAG)
