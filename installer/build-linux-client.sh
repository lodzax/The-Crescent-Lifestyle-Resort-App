#!/usr/bin/env bash
# Builds the Linux client installer (one self-extracting script with Node.js and the offline agent inside).
# Output: release/. Needs: node, npm, curl, tar, xz. Node.js is downloaded once into installer/cache.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${VERSION:-$(node -p "require('./package.json').version")}"
NODE_VERSION=22.23.5
NODE_SHA256=cdeb8670a0c81f51b4dc4ac61919f9b1ad917b304bf8221eb939570663d240f8
CACHE=installer/cache
STAGE=installer/stage-linux-client
OUT="release/CrescentClientSetup-$VERSION.sh"
N="node-v$NODE_VERSION-linux-x64"
mkdir -p "$CACHE" release

[ -f "$CACHE/$N.tar.xz" ] || curl -fL --retry 3 -o "$CACHE/$N.tar.xz" "https://nodejs.org/dist/v$NODE_VERSION/$N.tar.xz"
echo "$NODE_SHA256  $CACHE/$N.tar.xz" | sha256sum -c --quiet

rm -rf "$STAGE"
mkdir -p "$STAGE/node"
npx esbuild client/agent.ts --bundle --platform=node --target=node22 --legal-comments=eof \
  --define:process.env.CRESCENT_CLIENT_VERSION="\"$VERSION\"" --outfile="$STAGE/agent.cjs"
tar -xJf "$CACHE/$N.tar.xz" -C "$STAGE/node" --strip-components=1 "$N/bin/node" "$N/LICENSE"
cp installer/crescent.png "$STAGE/crescent.png"

{
  sed "s/^VERSION=\"@VERSION@\"/VERSION=\"$VERSION\"/" installer/client-linux.sh
  tar -C "$STAGE" --owner=0 --group=0 --sort=name -cf - . | xz -T0 -6
} > "$OUT"
chmod +x "$OUT"
echo "Built $OUT"
