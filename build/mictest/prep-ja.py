#!/usr/bin/env python3
# Adds the desk's sentence tokens (surface, reading if it has kanji, word index) to the sentence cases in
# real/cases-ja.json, the way build-ja.py makes them. Run with build/.venv-ja/bin/python.
import json, os, re, subprocess
import fugashi

HERE = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(HERE, '../../LanguageDesk/app')
path = os.path.join(HERE, 'real/cases-ja.json')
words = json.loads(subprocess.run(['node', '-e', 'global.LD={data:d=>console.log(JSON.stringify(d.words))};require(process.argv[1])',
                                   os.path.join(APP, 'ja/data.js')], capture_output=True, text=True, check=True).stdout)
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)
has_kanji = lambda s: bool(re.search(r'[\u4e00-\u9fff々]', s))
by_form, by_reading = {}, {}
for w in words:
    for f in [w['s']] + (w.get('alt') or []):
        by_form.setdefault(f, w['i'])
    by_reading.setdefault(w['r'], w['i'])
FUNCTION = {'助詞', '助動詞', '補助記号', '記号', '空白'}
tagger = fugashi.Tagger()


def lookup(t):
    f = t.feature
    for c in (f.orthBase, t.surface, f.lemma):
        if c and c in by_form:
            return by_form[c]
    if f.kanaBase and hira(f.kanaBase) in by_reading:
        return by_reading[hira(f.kanaBase)]
    return -1


cases = json.load(open(path, encoding='utf-8'))
for c in cases['speech']:
    if c.get('sentence'):
        k = []
        for t in tagger(c['target']):
            f = t.feature
            rd = hira(f.kana) if has_kanji(t.surface) and f.kana else ''
            x = -2 if (f.pos1 or '') in FUNCTION or f.pos2 in ('固有名詞', '数詞') else lookup(t)
            k.append([t.surface, rd, x])
        c['k'] = k
json.dump(cases, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('tokens added to', sum(1 for c in cases['speech'] if c.get('sentence')), 'sentence cases')
