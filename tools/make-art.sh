#!/bin/sh
# Rebuilds the app icon and store graphics. Needs Microsoft Edge (Windows, Git Bash).
cd "$(dirname "$0")/.." || exit 1
EDGE="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
RES=android/app/src/main/res; mkdir -p store "$RES/mipmap-xxxhdpi"
npx vite --port 5199 --strictPort >/dev/null 2>&1 & 
until curl -s -o /dev/null http://localhost:5199/; do sleep 0.3; done
P=$(mktemp -d)
shot() { "$EDGE" --headless --disable-gpu --no-first-run --user-data-dir="$(cygpath -w "$P/$1")" --hide-scrollbars --force-device-scale-factor=1 \
  --default-background-color=00000000 --virtual-time-budget=6000 --window-size="$2,$3" --screenshot="$(cygpath -w "$PWD/$4")" "http://localhost:5199/tools/art.html?kind=$1&w=$2&h=$3" >/dev/null 2>&1; }
shot fg 432 432 "$RES/mipmap-xxxhdpi/ic_launcher_foreground.png"
shot icon 512 512 store/icon-512.png
shot feature 1024 500 store/feature-1024x500.png
taskkill //F //T //PID "$(netstat -ano | grep ':5199 .*LISTENING' | awk '{print $NF}' | head -1)" >/dev/null 2>&1
rm -rf "$P"
