#!/bin/bash
# Packs the files a release needs that aren't in git into dist/LanguageDesk-data-<date>.tar.gz, and writes
# build/data.txt (where it will be downloaded from, and its SHA-256) for build/fetch-data.sh and the release workflow:
#   the word data and stroke data (LanguageDesk/app/*/data.js, strokes-*.js; build/build-data.sh makes them from build/dict/)
#   the offline speech model and its scripts (build/whisper-extra/LanguageDesk/app/models, vendor)
# and the sources that word data is made from (build/dict/) into LanguageDesk-sources-<date>.tar.gz, with
# build/sources.txt for build/fetch-sources.sh, so anyone can rebuild the word data and get the same files.
# Upload both as a GitHub release of their own (the command is printed), then commit build/data.txt and build/sources.txt.
# TAG=data-<date><letter> if that day's tag is taken.
set -e
cd "$(dirname "$0")/.."
repo=${REPO:-antoniomiljan/LanguageDesk}
tag=${TAG:-data-$(date -u +%Y-%m-%d)}
file=LanguageDesk-data-${tag#data-}.tar.gz
src=LanguageDesk-sources-${tag#data-}.tar.gz
mkdir -p dist
files=$(ls LanguageDesk/app/*/data.js LanguageDesk/app/*/strokes-*.js; echo build/whisper-extra/LanguageDesk/app/models build/whisper-extra/LanguageDesk/app/vendor)
pack() {    # pack <tarball> <its .txt in build/> <files...>
  local out=$1 txt=$2 sha
  shift 2
  # fixed owner, dates and order, so the same files always give the same bytes
  tar --sort=name --mtime='2000-01-01 00:00:00 UTC' --owner=0 --group=0 --numeric-owner -cf - "$@" | gzip -9n > "dist/$out"
  sha=$(sha256sum "dist/$out" | cut -d' ' -f1)
  printf 'url=https://github.com/%s/releases/download/%s/%s\nsha256=%s\n' "$repo" "$tag" "$out" "$sha" > "build/$txt"
  echo "dist/$out  $(du -h "dist/$out" | cut -f1)  sha256 $sha"
}
pack "$file" data.txt $files
pack "$src" sources.txt $(ls build/dict/* | grep -v hanzi-writer.min.js)
echo
echo "Upload them (a pre-release, so it never counts as the latest LanguageDesk release), then commit build/data.txt and build/sources.txt:"
echo "  gh release create $tag dist/$file dist/$src --repo $repo --prerelease --title \"Data ${tag#data-}\" --notes \"Word data and speech model for the release builds, and the sources the word data is made from (build/data-bundle.sh).\""
