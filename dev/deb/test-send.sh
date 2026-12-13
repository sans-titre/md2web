#!/usr/bin/env bash
# A client sends their site with the installed md2web alone, to an sftp and an
# ftp server of this very machine: what is asked the first time, what is kept,
# and what reaches the host. Run in the site's folder, inside the container, by
# test-deb-in-container.sh. Nothing leaves the machine.
set -euo pipefail
trap 'echo "✗ test-send, line $LINENO: $BASH_COMMAND"' ERR

# What a shell, make or lftp would each read its own way.
PASSWORD='a#b $c;"d'\''e\f'
SFTP=sftp://localhost:2222
FTP=ftp://localhost:2121
WWW=/home/marie/www

answers() { zsh -f /tmp/answers.zsh "$@"; }
has() { grep -qF -- "$1" <<< "$shown" || { echo "✗ not shown: $1"; echo "$shown"; return 1; }; }
has_not() { if grep -qF -- "$1" <<< "$shown"; then echo "✗ shown: $1"; return 1; fi; }
decoy() { rm -rf "$WWW"; install -d -o marie "$WWW"; echo old > "$WWW/old.html"; chown marie "$WWW/old.html"; }

echo "— the two servers"
apt-get install -y -qq --no-install-recommends openssh-server vsftpd openssl > /dev/null 2>&1
useradd -m -s /bin/sh marie
printf '%s' "marie:$PASSWORD" | chpasswd
mkdir -p /run/sshd /var/run/vsftpd/empty
/usr/sbin/sshd -p 2222 -o PasswordAuthentication=yes
# The certificate is checked, as a real host's is: this machine trusts it.
openssl req -x509 -nodes -days 2 -newkey rsa:2048 -subj /CN=localhost -addext subjectAltName=DNS:localhost \
  -keyout /etc/ssl/private/ftp.pem -out /usr/local/share/ca-certificates/ftp.crt 2> /dev/null
update-ca-certificates > /dev/null 2>&1
cat > /tmp/vsftpd.conf <<'CONF'
listen=YES
listen_ipv6=NO
listen_port=2121
local_enable=YES
write_enable=YES
local_umask=022
seccomp_sandbox=NO
secure_chroot_dir=/var/run/vsftpd/empty
pam_service_name=vsftpd
ssl_enable=YES
force_local_logins_ssl=YES
force_local_data_ssl=YES
require_ssl_reuse=NO
rsa_cert_file=/usr/local/share/ca-certificates/ftp.crt
rsa_private_key_file=/etc/ssl/private/ftp.pem
CONF
vsftpd /tmp/vsftpd.conf &

# Nobody to answer: what is missing is named, nothing is built.
status=0
md2web send --go < /dev/null > /tmp/send.out 2>&1 || status=$?
[ "$status" = 1 ]
grep -q 'URL_production, TARGET_production, USER_production' /tmp/send.out

decoy
shown=$(answers "md2web send --go" Address localhost "is no address" "$SFTP" Folder www Login marie Password wrong "yes/no" yes)
has "The host refused the connection"
[ ! -e deploy/.env ]
echo "✓ A wrong password is not kept"

shown=$(answers "md2web send --go" Address "$SFTP" Folder www Login marie Password "$PASSWORD")
has "Kept in deploy/.env"
has "old.html"
has "To send: md2web send --go"
has "EXIT=0"
has_not "$PASSWORD"
[ "$(stat -c %a deploy/.env)" = 600 ]
grep -qxF "PASSWORD_production=$PASSWORD" deploy/.env
[ -f "$WWW/old.html" ]
echo "✓ The first send asks, keeps, hides the password, and only says what it would do"

md2web send --go < /dev/null > /dev/null
cmp public/index.html "$WWW/index.html"
[ ! -e "$WWW/old.html" ]
md2web send < /dev/null | grep -q "already up to date"
echo "✓ The next one asks nothing and sends, over sftp"

rm /etc/ssh/ssh_host_*
ssh-keygen -A > /dev/null
pkill -x sshd -o || true
sleep 1
/usr/sbin/sshd -p 2222 -o PasswordAuthentication=yes 2> /dev/null || true
shown=$(md2web send --go 2>&1 < /dev/null || true)
has "no longer shows the key"
echo "✓ A server that shows another key is sent nothing"

# The login and the password alone, as sites had them for make.
decoy
sed -i '/^URL_\|^TARGET_/d' deploy/.env
shown=$(answers "md2web send" Address "$FTP" Folder www)
has "Kept in deploy/.env"
has_not "Password"
md2web send --go < /dev/null > /dev/null
cmp public/index.html "$WWW/index.html"
echo "✓ Only what is missing is asked; sent over ftp, its certificate checked"
rm -r deploy
