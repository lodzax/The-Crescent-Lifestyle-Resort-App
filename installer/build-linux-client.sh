#!/usr/bin/env bash
# Builds the Linux client installer (one self-contained script with the icon inside). Output: release/
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${VERSION:-1.0.0}"
OUT="release/CrescentClientSetup-$VERSION.sh"
mkdir -p release
{
  sed -n '/^@ICON@$/q;p' installer/client-linux.sh
  base64 installer/crescent.png
  sed '1,/^@ICON@$/d' installer/client-linux.sh
} > "$OUT"
chmod +x "$OUT"
echo "Built $OUT"
