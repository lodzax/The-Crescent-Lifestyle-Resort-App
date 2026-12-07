#!/usr/bin/env bash
# The Crescent Lifestyle: Linux client installer.
# Adds an application-menu entry and desktop shortcut that open the app on your resort server.
#
#   bash CrescentClientSetup.sh                          asks for the server
#   bash CrescentClientSetup.sh --server 192.168.1.10    no questions (--port N if not 8080)
#   bash CrescentClientSetup.sh --uninstall
#
# Run normally to install for yourself, or with sudo to install for every user of this computer.
set -euo pipefail

APP="The Crescent Lifestyle"
ID="crescent-lifestyle"
server=""
port=""
uninstall=0

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; }
fail() { echo "Error: $*" >&2; exit 1; }

while [ $# -gt 0 ]; do
  case "$1" in
    --server) [ $# -ge 2 ] || fail "--server needs a value"; server="$2"; shift 2 ;;
    --port) [ $# -ge 2 ] || fail "--port needs a value"; port="$2"; shift 2 ;;
    --uninstall) uninstall=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) usage; fail "unknown option: $1" ;;
  esac
done

if [ "$(id -u)" -eq 0 ]; then
  share=/usr/local/share
  desktop=""
else
  share="${XDG_DATA_HOME:-$HOME/.local/share}"
  desktop="$(xdg-user-dir DESKTOP 2>/dev/null || true)"
  [ -n "$desktop" ] && [ "$desktop" != "$HOME" ] || desktop="$HOME/Desktop"
fi
entry="$share/applications/$ID.desktop"
icon="$share/icons/hicolor/256x256/apps/$ID.png"

refresh_menus() {
  if command -v update-desktop-database >/dev/null; then update-desktop-database "$share/applications" 2>/dev/null || true; fi
}

if [ "$uninstall" -eq 1 ]; then
  rm -f "$entry" "$icon"
  if [ -n "$desktop" ]; then rm -f "$desktop/$ID.desktop"; fi
  refresh_menus
  echo "$APP client removed."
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

# only a plain host name or address, so the value is safe inside the launcher
[[ "$server" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || fail "enter just the server name or IP address, for example 192.168.1.10"
[[ "$port" =~ ^[0-9]{1,5}$ ]] && [ "$((10#$port))" -ge 1 ] && [ "$((10#$port))" -le 65535 ] || fail "the port must be a number from 1 to 65535"
url="http://$server:$port"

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
launch="xdg-open $url"
default="$(xdg-settings get default-web-browser 2>/dev/null || true)"
default="${default%.desktop}"
case "$default" in
  google-chrome*|chromium*|microsoft-edge*|brave*|vivaldi*) ;;
  *) default="" ;;
esac
for browser in $default google-chrome-stable google-chrome chromium chromium-browser microsoft-edge-stable microsoft-edge \
  brave-browser brave brave-browser-beta vivaldi-stable vivaldi; do
  if path="$(find_browser "$browser")"; then launch="\"$path\" --app=$url"; break; fi
done

mkdir -p "$(dirname "$entry")" "$(dirname "$icon")"
base64 -d > "$icon" <<'ICON'
@ICON@
ICON

cat > "$entry" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=$APP
Comment=Resort management system on $server
Exec=$launch
Icon=$icon
Terminal=false
Categories=Office;
EOF
chmod 644 "$entry" "$icon"

if [ -n "$desktop" ] && [ -d "$desktop" ]; then
  cp "$entry" "$desktop/$ID.desktop"
  chmod 755 "$desktop/$ID.desktop"
  # GNOME asks before running a new desktop file unless it is marked trusted
  if command -v gio >/dev/null; then gio set "$desktop/$ID.desktop" metadata::trusted true 2>/dev/null || true; fi
fi
refresh_menus

echo "Installed. Open \"$APP\" from the application menu or desktop. Address: $url"
if command -v curl >/dev/null && ! curl -fsS --max-time 5 "$url/api/health" >/dev/null 2>&1; then
  echo "Warning: the server did not answer just now. Check that it is switched on and the address is correct."
fi
