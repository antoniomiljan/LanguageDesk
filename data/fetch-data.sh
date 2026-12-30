#!/bin/bash
# Puts the files from data/data-bundle.sh in place: downloads the bundle named in data/data.txt, checks its
# SHA-256 and unpacks it into the repo. DATA_FILE=<path> uses a local copy instead of downloading.
set -e
cd "$(dirname "$0")/.."
url=$(sed -n 's/^url=//p' data/data.txt)
sha=$(sed -n 's/^sha256=//p' data/data.txt)
file=${DATA_FILE:-}
if [ -z "$file" ]; then
  file=$(mktemp)
  trap 'rm -f "$file"' EXIT
  curl -fsSL --retry 3 -o "$file" "$url"
fi
echo "$sha  $file" | sha256sum -c --quiet || { echo "the data bundle doesn't match data/data.txt" >&2; exit 1; }
# bundles made before 2026-12-30 hold the speech model under build/whisper-extra/
tar -xzf "$file" --transform 's#^build/whisper-extra/LanguageDesk/app/#LanguageDesk/app/#'
echo "data in place: $(ls LanguageDesk/app/*/data.js | wc -l) word lists, speech model $(du -sh LanguageDesk/app/models | cut -f1)"
