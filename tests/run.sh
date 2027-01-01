#!/bin/bash
# All the quick tests, as GitHub Actions runs them on every push (.github/workflows/tests.yml), in about 5 minutes.
# Needs Node 22 or newer and Chromium or Chrome (CHROME=<program> to pick one), and the word lists in place
# (bash data/fetch-data.sh). The speech rig (tests/speech/run*.mjs, with Whisper and real recordings) is separate.
#   bash tests/run.sh
cd "$(dirname "$0")/.."
ls LanguageDesk/app/*/data.js >/dev/null 2>&1 || { echo "no word lists: run bash data/fetch-data.sh first" >&2; exit 1; }
bad=()
for t in tests/text.mjs tests/meanings.mjs tests/speech/verdicts.mjs tests/progress.mjs tests/schedule.mjs tests/rest.mjs tests/rounds.mjs tests/kana.mjs tests/gender.mjs tests/articles.mjs tests/lookback.mjs tests/placement.mjs tests/desks.mjs; do
  echo "== $t"
  node "$t" || bad+=("$t")
done
if [ ${#bad[@]} -gt 0 ]; then echo "failed: ${bad[*]}" >&2; exit 1; fi
echo "all passed"
