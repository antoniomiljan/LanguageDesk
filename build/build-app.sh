#!/bin/bash
# Builds LanguageDesk.exe (.NET 10, WinForms + WebView2) and Setup.exe (.NET Framework 4.8) into build/out/.
#   build/out/app/       LanguageDesk's own files
#   build/out/runtime/   the .NET runtime it carries (self-contained), shipped as its own pack: it only changes
#                        with a .NET update, so Setup downloads it once
#   build/out/Setup.exe
# The .NET SDK builds these Windows programs on any OS (EnableWindowsTargeting); they run on Windows only.
set -e
cd "$(dirname "$0")/.."
out=build/out
rm -rf "$out" && mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
dotnet publish src/LanguageDesk -c Release -o "$tmp/sc" --nologo -v q
# the same app without the runtime, to tell its own files from the runtime's
dotnet publish src/LanguageDesk -c Release -p:SelfContained=false -o "$tmp/fd" --nologo -v q
mkdir -p "$out/app" "$out/runtime"
(cd "$tmp/sc" && find . -type f) | while read -r f; do
  if [ -e "$tmp/fd/$f" ]; then dest="$out/app/$f"; else dest="$out/runtime/$f"; fi
  mkdir -p "$(dirname "$dest")" && cp "$tmp/sc/$f" "$dest"
done
# the WebView2 package's API docs (for editors)
find "$out/app" -name '*.xml' -delete
# licences of what is redistributed: the WebView2 SDK with the program, .NET with the runtime pack
nuget=${NUGET_PACKAGES:-$HOME/.nuget/packages}
wv=$(sed -n 's:.*Microsoft.Web.WebView2" Version="\([^"]*\)".*:\1:p' src/LanguageDesk/LanguageDesk.csproj)
rt=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["runtimeOptions"]["includedFrameworks"][0]["version"])' "$tmp/sc/LanguageDesk.runtimeconfig.json")
mkdir -p "$out/app/licenses" "$out/runtime/licenses"
cp "$nuget/microsoft.web.webview2/$wv/LICENSE.txt" "$out/app/licenses/WebView2-LICENSE.txt"
cp "$nuget/microsoft.web.webview2/$wv/NOTICE.txt" "$out/app/licenses/WebView2-NOTICE.txt"
cp "$nuget/microsoft.netcore.app.runtime.win-x64/$rt/LICENSE.TXT" "$out/runtime/licenses/dotnet-LICENSE.txt"
cp "$nuget/microsoft.netcore.app.runtime.win-x64/$rt/THIRD-PARTY-NOTICES.TXT" "$out/runtime/licenses/dotnet-THIRD-PARTY-NOTICES.txt"
cp "$nuget/microsoft.windowsdesktop.app.runtime.win-x64/$rt/LICENSE" "$out/runtime/licenses/windowsdesktop-LICENSE.txt"
dotnet build src/Setup -c Release -o "$tmp/setup" --nologo -v q
cp "$tmp/setup/Setup.exe" "$out/"
sed -n 's:.*<Version>\(.*\)</Version>.*:\1:p' src/Directory.Build.props > "$out/version.txt"
echo "app $(du -sh $out/app | cut -f1), runtime $(du -sh $out/runtime | cut -f1), Setup $(du -h $out/Setup.exe | cut -f1), version $(cat $out/version.txt)"
