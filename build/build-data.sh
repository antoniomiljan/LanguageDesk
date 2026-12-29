#!/bin/bash
# Makes the word data and stroke data (LanguageDesk/app/*/data.js, strokes-*.js) from build/dict/
# (bash build/fetch-sources.sh first). Japanese needs a tokenizer: a Python venv in build/.venv-ja is made for it once.
# Takes about 5 minutes. Languages can be named: bash build/build-data.sh de ja
set -e
cd "$(dirname "$0")/.."
langs=${*:-zh no de ja}
for l in $langs; do
  echo "== $l"
  if [ "$l" = ja ]; then
    if [ ! -x build/.venv-ja/bin/python ]; then
      python3 -m venv build/.venv-ja
      build/.venv-ja/bin/pip install -q -r build/requirements-ja.txt
    fi
    build/.venv-ja/bin/python -I build/build-ja.py
  else
    python3 -I build/build-$l.py
  fi
done
