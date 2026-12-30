#!/bin/bash
# The public build, for a GitHub release (dist/public/). Nothing personal: no wallpapers, no presets, no dev tools.
#   Setup.exe                   picks the languages and downloads only those
#   LanguageDesk-core.zip       LanguageDesk.exe, the shared desk code, tools, README and licences
#   LanguageDesk-runtime.zip    the .NET runtime LanguageDesk carries (changes only with a .NET update)
#   LanguageDesk-<code>.zip     one per language pack (app/<code>/, <code>.html and what that pack needs)
#   LanguageDesk-speech.zip     offline speech checking (Whisper), for any pack
#   LanguageDesk-full.zip       all of the above in one folder, to unzip and run without Setup
#   packs.json                  what Setup offers: each part's file, size and SHA-256 (format 2, Setup/Manifest.cs)
# Each zip unpacks into the same LanguageDesk\ folder, so installing a pack is unzipping it over the core.
set -e
cd "$(dirname "$0")/.."
# zip stores file times in local time: UTC everywhere, so this PC and GitHub's runner make the same bytes
export TZ=UTC
# PREBUILT=1: use build/out/ as it is (the release workflow puts the signed exes there first)
[ -n "${PREBUILT:-}" ] || bash build/build-app.sh
out=dist/public
rm -rf "$out" && mkdir -p "$out"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
L=LanguageDesk
version=$(cat build/out/version.txt)

# fixed file dates, so a part that didn't change zips to the same bytes (and Setup skips it on an update)
zipdir() {   # zipdir <staging folder holding LanguageDesk/> <zip name>
  (cd "$1" && find $L -exec touch -d '2000-01-01 00:00:00 UTC' {} + && find $L -type f | LC_ALL=C sort | zip -qX "$OLDPWD/$out/$2" -@)
}

mkdir -p "$stage/core/$L"
(cd $L && cp -r --parents tools app/core.js app/core.css app/levels.js app/alpha.js app/alpha.css app/text "$stage/core/$L/")
cp -r build/out/app/. "$stage/core/$L/"
cp build/public/README.txt LICENSE.txt build/public/NOTICE.txt "$stage/core/$L/"
zipdir "$stage/core" LanguageDesk-core.zip

mkdir -p "$stage/runtime/$L"
cp -r build/out/runtime/. "$stage/runtime/$L/"
zipdir "$stage/runtime" LanguageDesk-runtime.zip

packs=()
for pack in $L/app/*/pack.ini; do
  dir=$(dirname "$pack"); code=$(basename "$dir")
  page=$(sed -n 's/^page=//p' "$pack")
  rm -rf "$stage/p" && mkdir -p "$stage/p/$L/app"
  cp -r "$dir" "$stage/p/$L/app/" && cp "$L/app/$page" "$stage/p/$L/app/"
  rm -f "$stage/p/$L/app/$code/preset.js"
  case $code in zh|ja) cp $L/app/hanzi-writer.min.js "$stage/p/$L/app/" ;; esac
  zipdir "$stage/p" "LanguageDesk-$code.zip"
  packs+=("$code")
done
# the offline speaking check: whisper.js and the model and library it loads
rm -rf "$stage/s" && mkdir -p "$stage/s/$L/app/vendor"
cp -r $L/app/whisper.js $L/app/models "$stage/s/$L/app/" && cp -r $L/app/vendor/whisper "$stage/s/$L/app/vendor/"
zipdir "$stage/s" LanguageDesk-speech.zip
cp build/out/Setup.exe "$out/"

python3 - "$out" "$version" "${packs[@]}" <<'PY'
import hashlib, json, os, sys
out, version, codes = sys.argv[1], sys.argv[2], sys.argv[3:]
def part(f, **extra):
    p = os.path.join(out, f)
    return {**extra, 'file': f, 'bytes': os.path.getsize(p), 'sha256': hashlib.sha256(open(p, 'rb').read()).hexdigest()}
packs = []
for code in codes:
    ini = dict(l.strip().split('=', 1) for l in open(f'LanguageDesk/app/{code}/pack.ini', encoding='utf-8') if '=' in l)
    packs.append((int(ini.get('order', 99)), part(f'LanguageDesk-{code}.zip', code=code, name=ini['lang'], label=ini['label'])))
m = {'format': 2, 'version': version, 'setup': part('Setup.exe'), 'core': part('LanguageDesk-core.zip'),
     'runtime': part('LanguageDesk-runtime.zip'), 'speech': part('LanguageDesk-speech.zip'), 'packs': [p for _, p in sorted(packs, key=lambda x: x[0])]}
json.dump(m, open(os.path.join(out, 'packs.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
PY

mkdir -p "$stage/full"
for z in "$out"/LanguageDesk-*.zip; do unzip -qo "$z" -d "$stage/full"; done
zipdir "$stage/full" LanguageDesk-full.zip
(cd "$out" && sha256sum Setup.exe LanguageDesk-*.zip packs.json > SHA256SUMS.txt)
# nothing personal or dev-only may slip in
if unzip -l "$out/LanguageDesk-full.zip" | grep -Ei 'wallpapers/|preset\.js|dev-sync|settings\.ini|README-de|\.ahk$'; then
  echo "personal or test file in the public build" >&2; exit 1
fi
ls -la "$out" | awk 'NR>1 && $9 != "" && $9 != "." && $9 != ".." {printf "  %-28s %7.1f MB\n", $9, $5/1048576}'
