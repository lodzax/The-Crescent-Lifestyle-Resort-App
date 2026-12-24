#!/usr/bin/env bash
# Attaches the installers in release/ (and INSTALL.md) to the GitHub release for this version, replacing whatever is there.
# Run installer/build.sh first. Needs: gh (GitHub CLI) signed in with `gh auth login`, and 7z.
# Each file is checked to be the installer its name says before anything is uploaded.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="${VERSION:-$(node -p "require('./package.json').version")}"
TAG="v$VERSION"
REPO="${REPO:-lodzax/The-Crescent-Lifestyle-Resort-App}"
fail() { echo "Error: $*" >&2; exit 1; }

SERVER_EXE="release/CrescentServerSetup-$VERSION.exe"
CLIENT_EXE="release/CrescentClientSetup-$VERSION.exe"
SERVER_SH="release/CrescentServerSetup-$VERSION.sh"
CLIENT_SH="release/CrescentClientSetup-$VERSION.sh"
SUMS="release/SHA256SUMS.txt"
GUIDE="INSTALL.md" # the install guide, attached so a release carries the instructions that match it
FILES=("$SERVER_EXE" "$CLIENT_EXE" "$SERVER_SH" "$CLIENT_SH" "$SUMS" "$GUIDE")

for f in "${FILES[@]}"; do [ -f "$f" ] || fail "$f is missing; run installer/build.sh first"; done
(cd release && sha256sum -c --quiet SHA256SUMS.txt) || fail "SHA256SUMS.txt does not match the files; rebuild"
[ "$(wc -l < "$SUMS")" -eq 4 ] || fail "SHA256SUMS.txt should list exactly the four $VERSION installers"

# A Windows installer is a PE file; the server one carries MySQL, the client one does not
is_exe() { [ "$(head -c 2 "$1")" = MZ ]; }
has_mysql() { 7z l "$1" 2>/dev/null | grep 'mysqld\.exe' >/dev/null; }
is_exe "$SERVER_EXE" && has_mysql "$SERVER_EXE" || fail "$SERVER_EXE is not the Windows server installer"
is_exe "$CLIENT_EXE" && ! has_mysql "$CLIENT_EXE" || fail "$CLIENT_EXE is not the Windows client installer"
# A Linux installer is a bash script that says what it is on its second line
sed -n '2{p;q}' "$SERVER_SH" | grep -q 'Linux server installer' && grep -aqx '__PAYLOAD__' "$SERVER_SH" ||
  fail "$SERVER_SH is not the Linux server installer"
sed -n '2{p;q}' "$CLIENT_SH" | grep -q 'Linux client installer' || fail "$CLIENT_SH is not the Linux client installer"

command -v gh >/dev/null || fail "install the GitHub CLI (gh) and sign in with: gh auth login"
gh release view "$TAG" --repo "$REPO" >/dev/null || fail "there is no release $TAG on $REPO"

echo "== Uploading to $REPO $TAG"
gh release upload "$TAG" --repo "$REPO" --clobber "${FILES[@]}"

# Remove anything else still attached, such as files uploaded earlier under other names
keep=" $(for f in "${FILES[@]}"; do printf '%s ' "$(basename "$f")"; done)"
gh release view "$TAG" --repo "$REPO" --json assets --jq '.assets[].name' | while read -r name; do
  case "$keep" in
    *" $name "*) ;;
    *) echo "Removing $name"; gh release delete-asset "$TAG" "$name" --repo "$REPO" --yes ;;
  esac
done

echo "== Checking what GitHub now serves"
gh api "repos/$REPO/releases/tags/$TAG" --jq '.assets[] | select(.name != "SHA256SUMS.txt" and .name != "INSTALL.md") | "\(.digest | sub("^sha256:"; ""))  ./\(.name)"' |
  sort > "release/.published-$VERSION.txt"
if sort "$SUMS" | diff -u - "release/.published-$VERSION.txt"; then
  rm -f "release/.published-$VERSION.txt"
  echo "Release $TAG now has exactly these files, and their checksums match:"
  cat "$SUMS"
else
  fail "the files on GitHub do not match release/SHA256SUMS.txt (see the difference above)"
fi
