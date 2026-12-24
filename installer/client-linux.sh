#!/usr/bin/env bash
# The Crescent Lifestyle: Linux client installer (application menu entry, desktop shortcut and the offline agent).
# The client keeps working when the resort server cannot be reached: sales and till closing are saved on this
# computer and sent to the server when it is back.
#
#   bash CrescentClientSetup.sh                          asks for the server
#   bash CrescentClientSetup.sh --server 192.168.1.10    no questions (--port N if not 8080)
#   bash CrescentClientSetup.sh --server https://resort.example.com    a server on the internet
#   bash CrescentClientSetup.sh --uninstall              (--purge also deletes unsent sales: only if you are sure)
#
# Run normally to install for yourself, or with sudo to install for every user of this computer.
# Open the app once while the server is on, so this computer can save a copy of it.
set -euo pipefail

APP="The Crescent Lifestyle"
ID="crescent-lifestyle"
VERSION="@VERSION@"
server=""
port=""
agent_port=8787
uninstall=0
purge=0

usage() { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; }
fail() { echo "Error: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --server) [ $# -ge 2 ] || fail "--server needs a value"; server="$2"; shift 2 ;;
    --port) [ $# -ge 2 ] || fail "--port needs a value"; port="$2"; shift 2 ;;
    --agent-port) [ $# -ge 2 ] || fail "--agent-port needs a value"; agent_port="$2"; shift 2 ;;
    --uninstall) uninstall=1; shift ;;
    --purge) purge=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; fail "unknown option: $1" ;;
  esac
done

if [ "$(id -u)" -eq 0 ]; then
  share=/usr/local/share
  prog=/opt/crescent-client
  autostart=/etc/xdg/autostart
  desktop=""
else
  share="${XDG_DATA_HOME:-$HOME/.local/share}"
  prog="$share/crescent-client/program"
  autostart="${XDG_CONFIG_HOME:-$HOME/.config}/autostart"
  desktop="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
  [ -n "$desktop" ] && [ "$desktop" != "$HOME" ] || desktop="$HOME/Desktop"
fi
entry="$share/applications/$ID.desktop"
icon="$share/icons/hicolor/256x256/apps/$ID.png"
auto_entry="$autostart/$ID-agent.desktop"
data="${XDG_DATA_HOME:-$HOME/.local/share}/crescent-client/data" # saved copy and unsent sales, for whoever runs this

refresh_menus() {
  if command -v update-desktop-database >/dev/null; then update-desktop-database "$share/applications" 2>/dev/null || true; fi
}

stop_agent() { pkill -f "$prog/node/bin/node $prog/agent.cjs" 2>/dev/null || true; sleep 0.5; }

if [ "$uninstall" -eq 1 ]; then
  stop_agent
  rm -rf "$prog"
  rm -f "$entry" "$icon" "$auto_entry"
  if [ -n "$desktop" ]; then rm -f "$desktop/$ID.desktop"; fi
  refresh_menus
  echo "$APP client removed."
  if [ -s "$data/outbox.json" ] && [ "$(tr -d '[:space:]' < "$data/outbox.json")" != "[]" ]; then
    if [ "$purge" -eq 1 ]; then
      rm -rf "$data"; echo "The unsent sales were deleted."
    else
      echo "Warning: this computer still holds sales that were never sent to the server. They are kept in $data."
      echo "Install the client again and connect to the server to send them, or delete them with --uninstall --purge."
    fi
  elif [ "$purge" -eq 1 ]; then rm -rf "$data"
  fi
  exit 0
fi

if [ -z "$server" ]; then
  [ -t 0 ] || fail "no terminal to ask on; pass --server NAME-OR-IP"
  echo "$APP client setup"
  echo "The server's name or IP address is listed in 'Client addresses' on the server."
  read -r -p "Server name or IP: " server
  if [ -z "$port" ]; then read -r -p "Port [8080]: " port; fi
fi
port="${port:-8080}"

# only a plain host name or address, or an http(s) address, so the value is safe inside the launcher
if [[ "$server" =~ ^https?://[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]{1,5})?$ ]]; then
  base="$server"
elif [[ "$server" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]]; then
  base="http://$server:$((10#$port))"
else
  fail "enter the server name or IP address, for example 192.168.1.10, or an address such as https://resort.example.com"
fi
for n in "$port" "$agent_port"; do
  [[ "$n" =~ ^[0-9]{1,5}$ ]] && [ "$((10#$n))" -ge 1 ] && [ "$((10#$n))" -le 65535 ] || fail "ports must be numbers from 1 to 65535"
done
port="$((10#$port))"; agent_port="$((10#$agent_port))"
url="http://127.0.0.1:$agent_port"

# ---- Unpack ----
payload_line="$(awk '/^__PAYLOAD__$/ { print NR + 1; exit }' "$0")"
new="$(mktemp -d)"
trap 'rm -rf "$new"' EXIT
tail -n "+$payload_line" "$0" | tar -xJf - -C "$new" --no-same-owner
chmod -R u=rwX,go=rX "$new"
"$new/node/bin/node" --version >/dev/null || fail "the bundled Node.js does not run here (it needs glibc 2.28 or newer, for example Ubuntu 20.04, Debian 10 or RHEL 8)"

stop_agent
rm -rf "$prog"
mkdir -p "$(dirname "$prog")" "$data"
mv "$new" "$prog"
trap - EXIT
chmod 755 "$prog"
printf '{ "server": "%s", "port": %s }\n' "$base" "$agent_port" > "$prog/agent.json"
chmod 644 "$prog/agent.json"
icon_src="$prog/crescent.png"

# Some distributions (BigLinux) keep a wrapper script for browsers that are not installed. The wrapper
# runs /usr/bin/<same name>, so it only counts when that program exists.
find_browser() {
  local found
  found="$(command -v "$1")" || return 1
  case "$(readlink -f "$found")" in
    */browser-tweaks*) [ -x "/usr/bin/$1" ] || return 1 ;;
  esac
  printf '%s' "$found"
}

# Prefer a window without browser toolbars: your default browser if it can do that, then any other that can.
# Otherwise use the default browser.
open_app="xdg-open $url"
default="$(xdg-settings get default-web-browser 2>/dev/null || true)"
default="${default%.desktop}"
case "$default" in
  google-chrome*|chromium*|microsoft-edge*|brave*|vivaldi*) ;;
  *) default="" ;;
esac
for browser in $default google-chrome-stable google-chrome chromium chromium-browser microsoft-edge-stable microsoft-edge \
  brave-browser brave brave-browser-beta vivaldi-stable vivaldi; do
  if path="$(find_browser "$browser")"; then open_app="\"$path\" --app=$url"; break; fi
done

# The launcher starts the agent if it is not running, then opens the app through it
cat > "$prog/launch.sh" <<EOF
#!/bin/sh
# Starts the Crescent client agent if it is not running, then opens the app (--agent-only skips opening it).
PROG="$prog"
LOG="$data/agent.log"
alive() { "\$PROG/node/bin/node" -e 'fetch(process.argv[1]).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))' "$url/agent/status"; }
if ! alive; then
  mkdir -p "$data"
  CRESCENT_CLIENT_VERSION="$VERSION" setsid "\$PROG/node/bin/node" "\$PROG/agent.cjs" --config "\$PROG/agent.json" >>"\$LOG" 2>&1 < /dev/null &
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do alive && break; sleep 0.3; done
fi
[ "\${1:-}" = "--agent-only" ] && exit 0
exec $open_app
EOF
chmod 755 "$prog/launch.sh"

mkdir -p "$(dirname "$entry")" "$(dirname "$icon")" "$autostart"
cp "$icon_src" "$icon"

cat > "$entry" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=$APP
Comment=Resort management system on $base (works offline)
Exec="$prog/launch.sh"
Icon=$icon
Terminal=false
Categories=Office;
EOF
chmod 644 "$entry" "$icon"

# Starts the agent at login, so offline sales are sent as soon as the server is reachable, even before the app is opened
cat > "$auto_entry" <<EOF
[Desktop Entry]
Type=Application
Name=$APP (background)
Exec="$prog/launch.sh" --agent-only
Terminal=false
NoDisplay=true
EOF
chmod 644 "$auto_entry"

if [ -n "$desktop" ] && [ -d "$desktop" ]; then
  cp "$entry" "$desktop/$ID.desktop"
  chmod 755 "$desktop/$ID.desktop"
  # GNOME asks before running a new desktop file unless it is marked trusted
  if command -v gio >/dev/null; then gio set "$desktop/$ID.desktop" metadata::trusted true 2>/dev/null || true; fi
fi
refresh_menus

"$prog/launch.sh" --agent-only || true
echo "Installed. Open \"$APP\" from the application menu or desktop. Server: $base"
if ! "$prog/node/bin/node" -e 'fetch(process.argv[1]).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))' "$base/api/health"; then
  echo "Warning: the server did not answer just now. Check that it is switched on and the address is correct."
  echo "Open the app once while the server is on, so this computer can save a copy for working offline."
fi
exit 0
__PAYLOAD__
