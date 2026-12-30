#!/bin/bash
# Makes the word data and stroke data (LanguageDesk/app/*/data.js, strokes-*.js) from data/dict/
# (bash data/fetch-sources.sh first). Japanese needs a tokenizer: a Python venv in data/.venv-ja is made for it once.
# Takes about 5 minutes. Languages can be named: bash data/build-data.sh de ja
set -e
cd "$(dirname "$0")/.."
langs=${*:-zh no de es fr ja}
for l in $langs; do
  echo "== $l"
  if [ "$l" = ja ]; then
    if [ ! -x data/.venv-ja/bin/python ]; then
      python3 -m venv data/.venv-ja
      data/.venv-ja/bin/pip install -q -r data/requirements-ja.txt
    fi
    data/.venv-ja/bin/python -I data/build-ja.py
  else
    python3 -I data/build-$l.py
  fi
done
