# deploy/targets.example.mk — the model for deploy/targets.mk, which says where
# this site goes (engine/make/deploy.mk sends it). Copy it, then fill it in:
#
#   cp deploy/targets.example.mk deploy/targets.mk
#
# site-id, in deploy/ too, is versioned: the site's id, which its first send
# makes and every send shows the host. Three others are not (see .gitignore):
#   targets.mk    the addresses, below
#   .env          the login, nothing else on a line:
#                   USER_production=your-login
#                   PASSWORD_production=your-password
#   known_hosts   over sftp only: the host's key, pinned (see below)
#
# known_hosts. Over sftp the engine does not trust a server on first contact,
# as a terminal would: it connects from a throwaway container with no memory,
# so "trust on first use" would protect against nothing. It accepts only the
# key written in deploy/known_hosts, and refuses to connect if the server shows
# another. Over ftp:// there is no such file (the server's certificate is
# checked instead).
#   1. Take the key, from a network you trust:
#        ssh-keyscan -t ed25519 ftp.example.org > deploy/known_hosts
#   2. Check it is the right one: compare the fingerprint with the one your
#      host publishes (its panel or documentation):
#        ssh-keygen -lf deploy/known_hosts
#   3. If a send stops with "Host key verification failed", the file is
#      missing, empty, or names another host than the URL below; or the server's
#      key has changed, which a host announces: find out why before replacing it.
#
# "make deploy production" is a dry run: what would be sent, and the files
# that would be removed. "make deploy production GO=1" sends, only what
# changed since the last send. The first one makes the folder
# the site's: whatever else it holds is removed.

# The host. The protocol is part of the address: sftp:// or ftp://.
URL_production    := sftp://ftp.example.org
# The web root there, relative to where the login lands: the site's files
# go in it.
TARGET_production := www
