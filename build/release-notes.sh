#!/bin/bash
# Prints the release notes for a version: its section of CHANGELOG.md ("## 0.3.8" or "## 0.3.8 (date)"), then how to
# install. Fails if CHANGELOG.md has no section for it. The release workflow uses it; to see the notes before tagging:
#   bash build/release-notes.sh 0.3.8
set -e
cd "$(dirname "$0")/.."
v=${1:?usage: release-notes.sh <version>}
body=$(awk -v v="$v" '
  /^## / { on = ($2 == v); next }
  on' CHANGELOG.md)
if [ -z "$(printf '%s' "$body" | tr -d '[:space:]')" ]; then
  echo "CHANGELOG.md has no section \"## $v\": rename \"## Unreleased\" to \"## $v ($(date -u +%Y-%m-%d))\"" >&2
  exit 1
fi
# CHANGELOG.md wraps at 120 columns; GitHub shows every line break in release notes, so wrapped lines are joined
printf '%s\n' "$body" | sed -e '/./,$!d' | sed -e ':a' -e '/^\n*$/{$d;N;ba' -e '}' | awk '
  /^$/ || /^- / || /^#/ { if (line != "") print line; line = $0; if ($0 == "") { print ""; line = "" } next }
  { sub(/^ +/, ""); line = (line == "") ? $0 : line " " $0 }
  END { if (line != "") print line }'
cat <<'EOF'

### Install

Run `Setup.exe` and pick your languages, or unzip `LanguageDesk-full.zip` and run `LanguageDesk.exe`. It needs Windows 10 (version 1903 or newer) or Windows 11, 64-bit. `SHA256SUMS.txt` lists each file's checksum.
EOF
