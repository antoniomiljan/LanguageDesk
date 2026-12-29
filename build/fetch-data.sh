#!/bin/bash
# Puts the files from build/data-bundle.sh in place: downloads the bundle named in build/data.txt, checks its
# SHA-256 and unpacks it into the repo. DATA_FILE=<path> uses a local copy instead of downloading.
set -e
cd "$(dirname "$0")/.."
url=$(sed -n 's/^url=//p' build/data.txt)
sha=$(sed -n 's/^sha256=//p' build/data.txt)
file=${DATA_FILE:-}
if [ -z "$file" ]; then
  file=$(mktemp)
  trap 'rm -f "$file"' EXIT
  curl -fsSL --retry 3 -o "$file" "$url"
fi
echo "$sha  $file" | sha256sum -c --quiet || { echo "the data bundle doesn't match build/data.txt" >&2; exit 1; }
tar -xzf "$file"
echo "data in place: $(ls LanguageDesk/app/*/data.js | wc -l) word lists, speech model $(du -sh build/whisper-extra/LanguageDesk/app/models | cut -f1)"
