#!/usr/bin/env bash
# The Crescent Lifestyle: Linux server installer (application, Node.js runtime and MariaDB setup).
# Needs 64-bit x86 Linux with systemd (Ubuntu, Debian, Fedora, RHEL, openSUSE, Arch or similar).
#
#   sudo bash CrescentServerSetup.sh              install, repair or upgrade (existing data is kept)
#   sudo bash CrescentServerSetup.sh --port 9000  use another web port (default 8080)
#   sudo bash CrescentServerSetup.sh --uninstall  remove the program (data is kept)
#
# Without a terminal, set CRESCENT_ADMIN_NAME, CRESCENT_ADMIN_EMAIL and CRESCENT_ADMIN_PASSWORD
# for a first install. MariaDB is installed from your distribution's packages if no database server is present.
set -euo pipefail

APP="The Crescent Lifestyle"
ID="crescent-lifestyle"
SVC_USER="crescent"
PROG="/opt/$ID"
DATA="/var/lib/$ID"
CONFIG="$DATA/config.json"
UNITS="/etc/systemd/system"
BACKUP_CMD="/usr/local/sbin/crescent-backup"
FIREWALL_STATE="$DATA/firewall"
LAN_RANGES="10.0.0.0/8 172.16.0.0/12 192.168.0.0/16"

port=""
uninstall=0
[ "$(basename "$0")" = uninstall.sh ] && uninstall=1

usage() { sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'; }
fail() { echo "Error: $*" >&2; exit 1; }
step() { echo "== $*"; }

while [ $# -gt 0 ]; do
  case "$1" in
    --port) [ $# -ge 2 ] || fail "--port needs a value"; port="$2"; shift 2 ;;
    --uninstall) uninstall=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; fail "unknown option: $1" ;;
  esac
done

[ "$(id -u)" -eq 0 ] || fail "run this with sudo"
command -v systemctl >/dev/null || fail "this installer needs a Linux system that uses systemd"

close_firewall() {
  [ -f "$FIREWALL_STATE" ] || return 0
  local tool old range
  read -r tool old < "$FIREWALL_STATE"
  for range in $LAN_RANGES; do
    case "$tool" in
      ufw) ufw delete allow from "$range" to any port "$old" proto tcp >/dev/null 2>&1 || true ;;
      firewalld) firewall-cmd --permanent --remove-rich-rule="rule family=ipv4 source address=$range port port=$old protocol=tcp accept" >/dev/null 2>&1 || true ;;
    esac
  done
  if [ "$tool" = firewalld ]; then firewall-cmd --reload >/dev/null 2>&1 || true; fi
  rm -f "$FIREWALL_STATE"
}

# Lets computers on a private network reach the application, never the internet at large
open_firewall() {
  local range tool=""
  if command -v ufw >/dev/null && LC_ALL=C ufw status 2>/dev/null | grep -q '^Status: active'; then
    tool=ufw
  elif command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then
    tool=firewalld
  fi
  [ -n "$tool" ] || return 0
  step "Opening port $port to the local network ($tool)"
  echo "$tool $port" > "$FIREWALL_STATE"
  for range in $LAN_RANGES; do
    case "$tool" in
      ufw) ufw allow from "$range" to any port "$port" proto tcp >/dev/null ;;
      firewalld) firewall-cmd --permanent --add-rich-rule="rule family=ipv4 source address=$range port port=$port protocol=tcp accept" >/dev/null ;;
    esac
  done
  if [ "$tool" = firewalld ]; then firewall-cmd --reload >/dev/null; fi
}

if [ "$uninstall" -eq 1 ]; then
  systemctl disable --now "$ID.service" "$ID-backup.timer" 2>/dev/null || true
  close_firewall
  rm -f "$UNITS/$ID.service" "$UNITS/$ID-backup.service" "$UNITS/$ID-backup.timer" "$BACKUP_CMD"
  systemctl daemon-reload
  rm -rf "$PROG"
  echo "$APP server removed."
  echo "Kept: settings and backups in $DATA, the 'crescent' database, and MariaDB itself."
  exit 0
fi

[ "$(uname -m)" = x86_64 ] || fail "only 64-bit x86 computers are supported"
for tool in tar xz ss ip runuser useradd od; do
  command -v "$tool" >/dev/null || fail "the '$tool' command is missing; install it and run this again"
done
payload_line="$(awk '/^__PAYLOAD__$/ { print NR + 1; exit }' "$0")"
[ -n "$payload_line" ] && [ -n "$(tail -n "+$payload_line" "$0" | head -c 1 | tr -d '\0')" ] ||
  fail "this file has no application inside; use the CrescentServerSetup file from the release folder"

# ---- Settings ----
upgrade=0
[ -f "$DATA/installed" ] && upgrade=1
if [ -z "$port" ] && [ -f "$DATA/port" ]; then port="$(cat "$DATA/port")"; fi

admin_name="${CRESCENT_ADMIN_NAME:-}"
admin_email="${CRESCENT_ADMIN_EMAIL:-}"
admin_password="${CRESCENT_ADMIN_PASSWORD:-}"
unset CRESCENT_ADMIN_NAME CRESCENT_ADMIN_EMAIL CRESCENT_ADMIN_PASSWORD
email_pattern='^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'

if [ -t 0 ] && [ -z "$admin_email" ]; then
  echo "$APP server setup"
  if [ "$upgrade" -eq 1 ]; then
    echo "Existing data was found and will be kept."
    echo "Leave the email empty, or fill it in to reset an administrator's password."
  else
    echo "Create the account you will sign in with first. Add other staff later under User Management."
  fi
  while true; do
    read -r -p "Administrator email: " admin_email
    [ -z "$admin_email" ] && [ "$upgrade" -eq 1 ] && break
    [[ "$admin_email" =~ $email_pattern ]] && break
    echo "Enter a valid email address, such as manager@crescent.com."
  done
  if [ -n "$admin_email" ]; then
    read -r -p "Full name [Administrator]: " admin_name
    while true; do
      read -r -s -p "Password (8+ characters): " admin_password; echo
      read -r -s -p "Confirm password: " confirm; echo
      if [ "${#admin_password}" -lt 8 ]; then echo "The password must be at least 8 characters."
      elif [ "$admin_password" != "$confirm" ]; then echo "The passwords do not match."
      else break
      fi
    done
  fi
  if [ -z "$port" ]; then read -r -p "Web port [8080]: " port; fi
fi
port="${port:-8080}"

[[ "$port" =~ ^[0-9]{1,5}$ ]] && [ "$((10#$port))" -ge 1 ] && [ "$((10#$port))" -le 65535 ] || fail "the port must be a number from 1 to 65535"
port="$((10#$port))"
if [ -n "$admin_email" ]; then
  [[ "$admin_email" =~ $email_pattern ]] || fail "the administrator email is not valid"
  [ "${#admin_password}" -ge 8 ] || fail "the administrator password must be at least 8 characters"
elif [ "$upgrade" -eq 0 ]; then
  fail "a first install needs an administrator: run it in a terminal, or set CRESCENT_ADMIN_EMAIL and CRESCENT_ADMIN_PASSWORD"
fi

# ---- Unpack ----
step "Unpacking"
new="$PROG/.new"
rm -rf "$new"
mkdir -p "$new"
trap 'rm -rf "$new"' EXIT
chmod 755 "$PROG" "$new"
tail -n "+$payload_line" "$0" | tar -xJf - -C "$new" --no-same-owner
chmod -R u=rwX,go=rX "$new"
"$new/node/bin/node" --version >/dev/null || fail "the bundled Node.js does not run here (it needs glibc 2.28 or newer, for example Ubuntu 20.04, Debian 10 or RHEL 8)"

# ---- Database server ----
sql_client() { command -v mariadb || command -v mysql; }
# As root this signs in over the local socket; a password, if your server wants one, is read from /root/.my.cnf
sql() { "$(sql_client)" --protocol=socket --batch --skip-column-names "$@"; }
db_ready() { [ -n "$(sql_client)" ] && sql -e 'SELECT 1' >/dev/null 2>&1; }
db_binary() { command -v mariadbd || command -v mysqld || ls /usr/libexec/mariadbd /usr/libexec/mysqld /usr/sbin/mariadbd /usr/sbin/mysqld 2>/dev/null | head -n 1; }

start_database() {
  local unit
  for unit in mariadb mysql mysqld; do
    if systemctl cat "$unit.service" >/dev/null 2>&1; then
      systemctl enable --now "$unit.service" >/dev/null 2>&1 || return 1
      db_unit="$unit.service"
      return 0
    fi
  done
  return 1
}

installed_database=0
if [ -z "$(db_binary)" ]; then
  step "Installing MariaDB (needs an internet connection)"
  if command -v apt-get >/dev/null; then
    apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y mariadb-server
  elif command -v dnf >/dev/null; then
    dnf install -y mariadb-server
  elif command -v zypper >/dev/null; then
    zypper --non-interactive install mariadb mariadb-client
  elif command -v pacman >/dev/null; then
    pacman -S --needed --noconfirm mariadb || fail "MariaDB could not be installed; update the system (pacman -Syu) and run this again"
  else
    fail "install MariaDB with your package manager, then run this again"
  fi
  installed_database=1
fi

# Arch leaves the data folder for the administrator to create
if command -v pacman >/dev/null && command -v mariadb-install-db >/dev/null && [ ! -d /var/lib/mysql/mysql ]; then
  mariadb-install-db --user=mysql --basedir=/usr --datadir=/var/lib/mysql >/dev/null
fi

# A database server this installer added only listens on this computer. An existing one is left as it is.
if [ "$installed_database" -eq 1 ]; then
  for dir in /etc/mysql/mariadb.conf.d /etc/my.cnf.d; do
    if [ -d "$dir" ]; then
      printf '[mysqld]\nbind-address=127.0.0.1\n' > "$dir/zz-$ID.cnf"
      break
    fi
  done
fi

step "Starting the database"
db_unit=""
start_database || fail "the database service could not be started; see: journalctl -u mariadb"
if [ "$installed_database" -eq 1 ]; then systemctl restart "$db_unit"; fi
for _ in $(seq 60); do db_ready && break; sleep 1; done
db_ready || fail "cannot sign in to the database as root. If it has a root password, put it in /root/.my.cnf and run this again"
[ "$(sql -e 'SELECT @@skip_networking')" = 0 ] || fail "the database has networking switched off (skip-networking); allow connections from 127.0.0.1 and run this again"
db_port="$(sql -e 'SELECT @@port')"
[ "$port" != "$db_port" ] || fail "port $port is used by the database; choose another web port"

# ---- Account, folders and files ----
id "$SVC_USER" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --home-dir "$DATA" --shell "$(command -v nologin || echo /bin/false)" "$SVC_USER"
install -d -m 750 -o root -g "$SVC_USER" "$DATA"
install -d -m 700 -o root -g root "$DATA/backups"

systemctl stop "$ID.service" 2>/dev/null || true
if [ -n "$(ss -Hltn "sport = :$port")" ]; then
  systemctl start "$ID.service" 2>/dev/null || true
  fail "port $port is already used by another program; run this again with --port and a different number"
fi

# ---- Database and settings ----
if [ -f "$CONFIG" ]; then
  db_password="$("$new/node/bin/node" -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).db.password)' "$CONFIG")"
else
  # Never take over a database that some other program put there
  tables="$(sql -e "SELECT table_name FROM information_schema.tables WHERE table_schema = 'crescent'")"
  if [ -n "$tables" ] && ! grep -qx records <<<"$tables"; then
    fail "a database called 'crescent' already exists and belongs to something else"
  fi
  db_password="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
fi

step "Preparing the database"
# Sent on standard input so the password never appears on a command line
sql <<SQL
CREATE DATABASE IF NOT EXISTS crescent CHARACTER SET utf8mb4;
CREATE USER IF NOT EXISTS 'crescent'@'localhost' IDENTIFIED BY '$db_password';
CREATE USER IF NOT EXISTS 'crescent'@'127.0.0.1' IDENTIFIED BY '$db_password';
ALTER USER 'crescent'@'localhost' IDENTIFIED BY '$db_password';
ALTER USER 'crescent'@'127.0.0.1' IDENTIFIED BY '$db_password';
GRANT ALL PRIVILEGES ON crescent.* TO 'crescent'@'localhost';
GRANT ALL PRIVILEGES ON crescent.* TO 'crescent'@'127.0.0.1';
SQL

# Replace the program folders completely so no old files linger. Data is not touched.
rm -rf "$PROG/app" "$PROG/node"
mv "$new/app" "$new/node" "$PROG/"
rm -rf "$new"
sed '/^__PAYLOAD__$/q' "$0" > "$PROG/uninstall.sh"
chmod 755 "$PROG/uninstall.sh"

(
  umask 077
  cat > "$CONFIG" <<EOF
{
  "port": $port,
  "staticDir": "$PROG/app/dist",
  "db": { "host": "127.0.0.1", "port": $db_port, "user": "crescent", "password": "$db_password", "database": "crescent" }
}
EOF
)
chown "root:$SVC_USER" "$CONFIG"
chmod 640 "$CONFIG"
echo "$port" > "$DATA/port"

if [ -n "$admin_email" ]; then
  step "Creating the administrator account"
  # Passed in the environment so the password never appears on a command line
  CRESCENT_ADMIN_NAME="${admin_name:-Administrator}" CRESCENT_ADMIN_EMAIL="$admin_email" CRESCENT_ADMIN_PASSWORD="$admin_password" \
    runuser -u "$SVC_USER" -- "$PROG/node/bin/node" "$PROG/app/server.cjs" admin "$CONFIG" || fail "could not create the administrator account"
fi

# ---- Backup command ----
cat > "$BACKUP_CMD" <<EOF
#!/usr/bin/env bash
# Saves a copy of the database to $DATA/backups and keeps the newest 30.
set -euo pipefail
[ "\$(id -u)" -eq 0 ] || { echo "Run this with sudo." >&2; exit 1; }
umask 077
dir="$DATA/backups"
file="\$dir/crescent-\$(date +%Y%m%d-%H%M%S).sql"
dump="\$(command -v mariadb-dump || command -v mysqldump)"
"\$dump" --protocol=socket --single-transaction --databases crescent > "\$file.part" || { rm -f "\$file.part"; echo "Backup failed." >&2; exit 1; }
mv "\$file.part" "\$file"
ls -1 "\$dir"/crescent-*.sql | sort -r | tail -n +31 | xargs -r rm -f --
echo "Backup saved to \$file"
EOF
chmod 755 "$BACKUP_CMD"

# ---- Services ----
step "Registering the application"
low_port=""
[ "$port" -lt 1024 ] && low_port="AmbientCapabilities=CAP_NET_BIND_SERVICE"
cat > "$UNITS/$ID.service" <<EOF
[Unit]
Description=$APP server
After=network.target $db_unit
Wants=$db_unit

[Service]
User=$SVC_USER
Group=$SVC_USER
WorkingDirectory=$PROG/app
ExecStart=$PROG/node/bin/node $PROG/app/server.cjs serve $CONFIG
Restart=always
RestartSec=5
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
$low_port

[Install]
WantedBy=multi-user.target
EOF
cat > "$UNITS/$ID-backup.service" <<EOF
[Unit]
Description=$APP database backup
After=$db_unit
Requires=$db_unit

[Service]
Type=oneshot
ExecStart=$BACKUP_CMD
EOF
cat > "$UNITS/$ID-backup.timer" <<EOF
[Unit]
Description=Daily $APP database backup

[Timer]
OnCalendar=*-*-* 02:00:00
Persistent=true

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable "$ID.service" >/dev/null 2>&1
systemctl restart "$ID.service"
systemctl enable --now "$ID-backup.timer" >/dev/null 2>&1

close_firewall
open_firewall

up=0
for _ in $(seq 60); do
  if "$PROG/node/bin/node" -e 'fetch(process.argv[1]).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))' "http://127.0.0.1:$port/api/health"; then up=1; break; fi
  sleep 2
done
if [ "$up" -ne 1 ]; then
  journalctl -u "$ID.service" -n 30 --no-pager || true
  fail "the application did not start; see: journalctl -u $ID"
fi

# Tells a later run that it is an upgrade
date -Iseconds > "$DATA/installed"

addresses="$(
  echo "Open one of these addresses in the web browser on each client computer:"
  echo
  echo "  http://$(uname -n):$port"
  ip -4 -o addr show scope global | awk -v p="$port" '$2 !~ /^(docker|br-|veth|virbr)/ { split($4, a, "/"); print "  http://" a[1] ":" p }'
  echo
  echo "Or run the Crescent client installer on each computer and enter the server name or address."
  echo "Give this server a fixed IP address (a DHCP reservation on the router) so the address does not change,"
  echo "and set it never to sleep."
)"
echo "$addresses" > "$PROG/Client addresses.txt"

echo
echo "Setup finished."
echo
echo "$addresses"
echo
echo "Back up now:  sudo crescent-backup"
echo "Uninstall:    sudo bash $PROG/uninstall.sh"
exit 0
__PAYLOAD__
