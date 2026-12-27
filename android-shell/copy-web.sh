#!/bin/sh
# Put the built web app (web/dist) inside the Android app.
set -e
cd "$(dirname "$0")"
test -f ../web/dist/index.html || { echo "Build the web app first: (cd web && npm run build)"; exit 1; }
rm -rf app/src/main/assets/web
mkdir -p app/src/main/assets
cp -r ../web/dist app/src/main/assets/web
# The Android packager unpacks files ending in .gz, so store them under another name.
find app/src/main/assets/web -name '*.gz' -exec sh -c 'mv "$1" "$1.bin"' _ {} \;
