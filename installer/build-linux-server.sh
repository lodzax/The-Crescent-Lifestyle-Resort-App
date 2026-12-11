#!/usr/bin/env bash
# Builds the Linux server installer (one self-extracting script). Output: release/
# Needs: node, npm, curl, tar, xz. Node.js is downloaded once into installer/cache.
# SKIP_BUILD=1 reuses the application already built in dist/ (build.sh does this).
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${VERSION:-$(node -p "require('./package.json').version")}"
NODE_VERSION=22.23.5
NODE_SHA256=cdeb8670a0c81f51b4dc4ac61919f9b1ad917b304bf8221eb939570663d240f8
CACHE=installer/cache
STAGE=installer/stage-linux
OUT="release/CrescentServerSetup-$VERSION.sh"
N="node-v$NODE_VERSION-linux-x64"
mkdir -p "$CACHE" release

[ -f "$CACHE/$N.tar.xz" ] || curl -fL --retry 3 -o "$CACHE/$N.tar.xz" "https://nodejs.org/dist/v$NODE_VERSION/$N.tar.xz"
echo "$NODE_SHA256  $CACHE/$N.tar.xz" | sha256sum -c --quiet

if [ "${SKIP_BUILD:-0}" != 1 ]; then
  echo "== Building the application"
  npm run lint
  npm run build
fi
rm -rf "$STAGE"
mkdir -p "$STAGE/app" "$STAGE/node"
cp -r dist "$STAGE/app/dist"
npx esbuild server/main.ts --bundle --platform=node --target=node22 --legal-comments=eof --outfile="$STAGE/app/server.cjs"
tar -xJf "$CACHE/$N.tar.xz" -C "$STAGE/node" --strip-components=1 "$N/bin/node" "$N/LICENSE"

echo "== Packing the Linux server installer"
{
  cat installer/server-linux.sh
  tar -C "$STAGE" --owner=0 --group=0 --sort=name -cf - app node | xz -T0 -6
} > "$OUT"
chmod +x "$OUT"
echo "Built $OUT"
