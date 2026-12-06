#!/usr/bin/env bash
# Adds DataDojo to the application menu (Linux desktops that follow the freedesktop standard).
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APPS="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$APPS"
chmod +x "$DIR/scripts/desktop/launch.sh"
cat >"$APPS/datadojo.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=DataDojo
Comment=Daily data science practice in R, Python and SQL
Exec="$DIR/scripts/desktop/launch.sh"
Icon=$DIR/public/icon-512.png
Terminal=false
Categories=Education;
StartupWMClass=DataDojo
DESKTOP
update-desktop-database "$APPS" >/dev/null 2>&1 || true
echo "Installed: $APPS/datadojo.desktop. Find DataDojo in your applications and pin it to the dock."
