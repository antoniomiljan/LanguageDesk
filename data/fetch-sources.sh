#!/bin/bash
# Fills data/dict/ with the sources data/build-*.py make the word data from (data/build-data.sh runs them all).
#   bash data/fetch-sources.sh            the exact sources the current word data was built from: the snapshot named
#                                          in data/sources.txt (from data/data-bundle.sh), checked by its SHA-256
#   bash data/fetch-sources.sh --latest   today's versions from each project instead, to update the word lists.
#                                          Tatoeba, Wiktionary and CC-CEDICT change every week, so the words and
#                                          sentences will differ a little from the release data.
# SOURCES_FILE=<path> unpacks a local copy of the snapshot. The licences are in build/public/NOTICE.txt.
set -e
cd "$(dirname "$0")/.."
mkdir -p data/dict

if [ "${1:-}" != --latest ]; then
  url=$(sed -n 's/^url=//p' data/sources.txt)
  sha=$(sed -n 's/^sha256=//p' data/sources.txt)
  file=${SOURCES_FILE:-}
  if [ -z "$file" ]; then
    file=$(mktemp)
    trap 'rm -f "$file"' EXIT
    curl -fsSL --retry 3 -o "$file" "$url"
  fi
  echo "$sha  $file" | sha256sum -c --quiet || { echo "the sources snapshot doesn't match data/sources.txt" >&2; exit 1; }
  # snapshots made before 2026-12-30 hold build/dict/…
  tar -xzf "$file" --transform 's#^build/dict/#data/dict/#'
  echo "sources in place: $(ls data/dict | wc -l) files, $(du -sh data/dict | cut -f1)"
  exit 0
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
get() {    # get <file in data/dict> <url>: downloads to a temporary file first, so a failed download leaves no half file
  echo "  $1"
  curl -fsSL --retry 3 -o "$tmp/$1" "$2"
  mv "$tmp/$1" "data/dict/$1"
}
# kaikki <Language> <lang_code> <note>: a kaikki.org dump cut down to the entries in that language and the fields
# data/alpha.py reads (the full dumps also hold other languages' entries and run past 1 GB)
kaikki() {
  echo "  kaikki-$1.jsonl.gz ($3)"
  curl -fsSL --retry 3 "https://kaikki.org/dictionary/$1/kaikki.org-dictionary-$1.jsonl" | python3 -I -c '
import gzip, json, sys
out = gzip.GzipFile(sys.argv[1], "wb", 9, mtime=0)
for line in sys.stdin:
    d = json.loads(line)
    if d.get("lang_code") != sys.argv[2]:
        continue
    keep = {k: d[k] for k in ("word", "pos") if k in d}
    keep["senses"] = [{k: s[k] for k in ("glosses", "tags", "form_of", "alt_of") if k in s} for s in d.get("senses", [])]
    keep["forms"] = [{"form": f.get("form", ""), "tags": f.get("tags", [])} for f in d.get("forms", [])]
    keep["sounds"] = [{"ipa": s["ipa"]} for s in d.get("sounds", []) if s.get("ipa")][:2]
    keep["head_templates"] = [{"args": t.get("args", {}), "expansion": t.get("expansion", "")} for t in d.get("head_templates", [])[:1]]
    out.write((json.dumps(keep, ensure_ascii=False) + "\n").encode("utf-8"))
out.close()
' "$tmp/$2.jsonl.gz" "$2"
  mv "$tmp/$2.jsonl.gz" "data/dict/kaikki-$1.jsonl.gz"
}
gh=https://raw.githubusercontent.com
freq=$gh/hermitdave/FrequencyWords/master/content/2018
tatoeba=https://downloads.tatoeba.org/exports/per_language

echo "Chinese"
get hsk30.csv $gh/ivankra/hsk30/master/hsk30.csv
get cedict.txt.gz https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz
get mmah-dictionary.txt $gh/skishore/makemeahanzi/master/dictionary.txt
get mmah-graphics.txt $gh/skishore/makemeahanzi/master/graphics.txt
get zh_cn_50k.txt $freq/zh_cn/zh_cn_50k.txt
get cmn_sentences.tsv.bz2 $tatoeba/cmn/cmn_sentences.tsv.bz2
get cmn-eng_links.tsv.bz2 $tatoeba/cmn/cmn-eng_links.tsv.bz2

echo "Norwegian"
echo "  kaikki-NorwegianBokmal.jsonl.gz (90 MB)"
curl -fsSL --retry 3 "https://kaikki.org/dictionary/Norwegian%20Bokm%C3%A5l/kaikki.org-dictionary-NorwegianBokm%C3%A5l.jsonl" \
  | gzip -9n > "$tmp/no.jsonl.gz"
mv "$tmp/no.jsonl.gz" data/dict/kaikki-NorwegianBokmal.jsonl.gz
get no_50k.txt $freq/no/no_50k.txt
get nob_sentences.tsv.bz2 $tatoeba/nob/nob_sentences.tsv.bz2
get nob-eng_links.tsv.bz2 $tatoeba/nob/nob-eng_links.tsv.bz2

echo "German"
kaikki German de "1.1 GB download, kept: 33 MB"
get de_50k.txt $freq/de/de_50k.txt
get deu_sentences.tsv.bz2 $tatoeba/deu/deu_sentences.tsv.bz2
get deu-eng_links.tsv.bz2 $tatoeba/deu/deu-eng_links.tsv.bz2

echo "Spanish"
kaikki Spanish es "1.1 GB download, kept: 29 MB"
get es_50k.txt $freq/es/es_50k.txt
get spa_sentences.tsv.bz2 $tatoeba/spa/spa_sentences.tsv.bz2
get spa-eng_links.tsv.bz2 $tatoeba/spa/spa-eng_links.tsv.bz2

echo "French"
kaikki French fr "590 MB download"
get fr_50k.txt $freq/fr/fr_50k.txt
get fra_sentences.tsv.bz2 $tatoeba/fra/fra_sentences.tsv.bz2
get fra-eng_links.tsv.bz2 $tatoeba/fra/fra-eng_links.tsv.bz2

echo "Japanese"
for n in 5 4 3 2 1; do get ja-vocab-n$n.csv $gh/jamsinclair/open-anki-jlpt-decks/main/src/n$n.csv; done
get ja-kanji.json $gh/davidluzgouveia/kanji-data/master/kanji.json
get animcjk-graphicsJa.txt $gh/parsimonhi/animCJK/master/graphicsJa.txt
get jpn_sentences.tsv.bz2 $tatoeba/jpn/jpn_sentences.tsv.bz2
get jpn-eng_links.tsv.bz2 $tatoeba/jpn/jpn-eng_links.tsv.bz2

echo "English (the translations of the example sentences)"
get eng_sentences.tsv.bz2 $tatoeba/eng/eng_sentences.tsv.bz2
echo "sources in place: $(ls data/dict | wc -l) files, $(du -sh data/dict | cut -f1)"
