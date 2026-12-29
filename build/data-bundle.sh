#!/bin/bash
# Packs the files a release needs that aren't in git into dist/LanguageDesk-data-<date>.tar.gz, and writes
# build/data.txt (where it will be downloaded from, and its SHA-256) for build/fetch-data.sh and the release workflow:
#   the word data and stroke data (LanguageDesk/app/*/data.js, strokes-*.js; build/build-*.py makes them from build/dict/)
#   the offline speech model and its scripts (build/whisper-extra/LanguageDesk/app/models, vendor)
# Upload the tarball as a GitHub release of its own (the commands are printed), then commit build/data.txt.
set -e
cd "$(dirname "$0")/.."
repo=${REPO:-antoniomiljan/LanguageDesk}
tag=data-$(date -u +%Y-%m-%d)
file=LanguageDesk-data-${tag#data-}.tar.gz
mkdir -p dist
files=$(ls LanguageDesk/app/*/data.js LanguageDesk/app/*/strokes-*.js; echo build/whisper-extra/LanguageDesk/app/models build/whisper-extra/LanguageDesk/app/vendor)
# fixed owner, dates and order, so the same files always give the same bytes
tar --sort=name --mtime='2000-01-01 00:00:00 UTC' --owner=0 --group=0 --numeric-owner -cf - $files | gzip -9n > "dist/$file"
sha=$(sha256sum "dist/$file" | cut -d' ' -f1)
printf 'url=https://github.com/%s/releases/download/%s/%s\nsha256=%s\n' "$repo" "$tag" "$file" "$sha" > build/data.txt
echo "dist/$file  $(du -h "dist/$file" | cut -f1)  sha256 $sha"
echo
echo "Upload it (a pre-release, so it never counts as the latest LanguageDesk release), then commit build/data.txt:"
echo "  gh release create $tag dist/$file --repo $repo --prerelease --title \"Data $tag\" --notes \"Word data and speech model for the release builds (build/data-bundle.sh).\""
