#!/usr/bin/env bash
# Builds the Windows and Linux server and client installers, on Linux. Output: release/
# Needs: node, npm, curl, unzip, 7z. Third-party packages are downloaded once into installer/cache.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${VERSION:-$(node -p "require('./package.json').version")}"
NODE_VERSION=22.23.5
MYSQL_VERSION=8.4.11
CACHE=installer/cache
STAGE=installer/stage
OUT=release
mkdir -p "$CACHE" "$OUT"

fetch() { # url file sha256
  [ -f "$CACHE/$2" ] || curl -fL --retry 3 -o "$CACHE/$2" "$1"
  if [ -n "${3:-}" ]; then echo "$3  $CACHE/$2" | sha256sum -c --quiet; fi
}
fetch "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-win-x64.zip" "node-v$NODE_VERSION-win-x64.zip" \
  4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3
fetch "https://cdn.mysql.com/Downloads/MySQL-8.4/mysql-$MYSQL_VERSION-winx64.zip" "mysql-$MYSQL_VERSION-winx64.zip" \
  a492371d687d2bab088b0062581144a0044b8964baefdf4faa579292b423d25c
fetch "https://github.com/electron-userland/electron-builder-binaries/releases/download/nsis-3.0.4.1/nsis-3.0.4.1.7z" nsis-3.0.4.1.7z \
  9877df902530f96357d13a7a31ae2b9df67f48b11ffc9a1700a7c961574ec5fa
# Microsoft updates this file in place, so it has no fixed checksum
fetch "https://aka.ms/vs/17/release/vc_redist.x64.exe" vc_redist.x64.exe

echo "== Building the application"
npm run lint
npm run build
rm -rf "$STAGE"
mkdir -p "$STAGE/app" "$STAGE/node" "$STAGE/mysql" "$STAGE/redist"
cp -r dist "$STAGE/app/dist"
npx esbuild server/main.ts --bundle --platform=node --target=node22 --legal-comments=eof --outfile="$STAGE/app/server.cjs"

echo "== Adding Node.js and MySQL"
unzip -q -j "$CACHE/node-v$NODE_VERSION-win-x64.zip" "node-v$NODE_VERSION-win-x64/node.exe" "node-v$NODE_VERSION-win-x64/LICENSE" -d "$STAGE/node"
TMP="$(mktemp -d)"
M="mysql-$MYSQL_VERSION-winx64"
# Only what the server needs: no debug builds, headers, symbols or test tools
unzip -q "$CACHE/$M.zip" "$M/bin/mysqld.exe" "$M/bin/mysql.exe" "$M/bin/mysqladmin.exe" "$M/bin/mysqldump.exe" "$M/bin/*.dll" \
  "$M/share/*" "$M/lib/plugin/*" "$M/LICENSE" "$M/README" -x '*-debug.dll' '*/debug/*' '*.pdb' -d "$TMP"
mv "$TMP/$M"/* "$STAGE/mysql/"
rm -rf "$TMP"
cp "$CACHE/vc_redist.x64.exe" "$STAGE/redist/"

echo "== Building the client (offline agent and Node.js)"
CSTAGE=installer/stage-client
rm -rf "$CSTAGE"; mkdir -p "$CSTAGE"
npx esbuild client/agent.ts --bundle --platform=node --target=node22 --legal-comments=eof \
  --define:process.env.CRESCENT_CLIENT_VERSION="\"$VERSION\"" --outfile="$CSTAGE/agent.cjs"
unzip -q -j "$CACHE/node-v$NODE_VERSION-win-x64.zip" "node-v$NODE_VERSION-win-x64/node.exe" "node-v$NODE_VERSION-win-x64/LICENSE" -d "$CSTAGE"
mv "$CSTAGE/node.exe" "$CSTAGE/crescent-client.exe" # its own name, so removing the client stops only this program

echo "== Compiling the installers"
rm -rf "$CACHE/nsis" && 7z x -y -o"$CACHE/nsis" "$CACHE/nsis-3.0.4.1.7z" >/dev/null
chmod +x "$CACHE/nsis/linux/makensis"
export NSISDIR="$PWD/$CACHE/nsis"
"$NSISDIR/linux/makensis" -V2 -DVERSION="$VERSION" -DSTAGE="$PWD/$STAGE" -DOUTFILE="$PWD/$OUT/CrescentServerSetup-$VERSION.exe" installer/server.nsi
"$NSISDIR/linux/makensis" -V2 -DVERSION="$VERSION" -DSTAGE="$PWD/$CSTAGE" -DOUTFILE="$PWD/$OUT/CrescentClientSetup-$VERSION.exe" installer/client.nsi
VERSION="$VERSION" bash installer/build-linux-client.sh
SKIP_BUILD=1 VERSION="$VERSION" bash installer/build-linux-server.sh
# Only this version's installers, so the file can be attached to the release as it is
(cd "$OUT" && sha256sum ./Crescent*Setup-"$VERSION".exe ./Crescent*Setup-"$VERSION".sh > SHA256SUMS.txt && ls -lh ./*-"$VERSION".*)
