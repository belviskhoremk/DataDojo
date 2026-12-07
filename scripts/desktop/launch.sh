#!/usr/bin/env bash
# Opens DataDojo in its own browser window. Starts a local server on port 4173 if none is running and
# rebuilds first when the sources are newer than the last build. Progress is stored per address, so the
# app at http://localhost:4173 keeps its own progress, separate from `npm run dev` on port 5173.
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
PORT="${DOJO_PORT:-4173}"
URL="http://localhost:${PORT}/"
LOG_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/datadojo"
mkdir -p "$LOG_DIR"
cd "$DIR"

# Desktop launchers do not read shell profiles: load nvm if node is not on the PATH.
if ! command -v node >/dev/null 2>&1; then
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  # shellcheck disable=SC1091
  [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
fi
command -v node >/dev/null 2>&1 || { notify-send "DataDojo" "Node.js was not found." 2>/dev/null; exit 1; }

up() { curl -s -o /dev/null --max-time 1 "$URL"; }
stale() { [ ! -f dist/index.html ] || [ -n "$(find src content public index.html -newer dist/index.html -print -quit)" ]; }

# Rebuild when the sources changed since the last build, and restart a running server so it serves the new
# files (the preview server reads the list of files once, at start).
if stale; then
  notify-send "DataDojo" "Updating the app, this takes a few seconds." 2>/dev/null || true
  npm run build >"$LOG_DIR/build.log" 2>&1 || { notify-send "DataDojo" "Build failed, see $LOG_DIR/build.log" 2>/dev/null; exit 1; }
  pkill -f "vite preview --port $PORT" 2>/dev/null || true
  for _ in $(seq 1 25); do up || break; sleep 0.2; done
fi

if ! up; then
  nohup npx vite preview --port "$PORT" --strictPort >"$LOG_DIR/server.log" 2>&1 &
  for _ in $(seq 1 100); do up && break; sleep 0.2; done
fi

for b in google-chrome chromium chromium-browser microsoft-edge brave-browser; do
  if command -v "$b" >/dev/null 2>&1; then exec "$b" --app="$URL" --class=DataDojo; fi
done
exec xdg-open "$URL"
