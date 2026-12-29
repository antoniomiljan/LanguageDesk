#!/usr/bin/env python3
"""Builds LanguageDesk/app/ja/data.js and strokes-N.js from the sources in build/dict/.
Run with the build venv, which has the tokenizer:  build/.venv-ja/bin/python -I build/build-ja.py

  ja-vocab-n5..n1.csv     JLPT vocabulary (jamsinclair/open-anki-jlpt-decks, MIT; from Jonathan Waller's lists)
  ja-kanji.json           kanji meanings, readings, JLPT level, frequency (davidluzgouveia/kanji-data, MIT; KANJIDIC2)
  animcjk-graphicsJa.txt  stroke outlines + medians in Japanese stroke order (animCJK, Arphic PL / LGPL)
  jpn_sentences, jpn-eng_links, eng_sentences   Tatoeba (CC BY): example and reading sentences
  fugashi + unidic-lite   tokenizer, for readings (furigana) and matching sentence words to the list
"""
import bz2
import csv
import json
import os
import re
from collections import defaultdict

import fugashi

HERE = os.path.dirname(os.path.abspath(__file__))
DICT = f'{HERE}/dict'
OUT = os.path.abspath(f'{HERE}/../LanguageDesk/app/ja')
os.makedirs(OUT, exist_ok=True)

KANJI = re.compile(r'[\u4e00-\u9fff\u3005]')        # 々 repeats the kanji before it
hira = lambda s: ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for s_ in [s] for c in s_)
has_kanji = lambda s: bool(KANJI.search(s))

# ---- vocabulary, N5 first ----
print('reading the JLPT lists…')
words, seen = [], {}
for band, n in enumerate([5, 4, 3, 2, 1], 1):
    for r in csv.DictReader(open(f'{DICT}/ja-vocab-n{n}.csv', encoding='utf-8')):
        forms = [f.strip() for f in r['expression'].split(';') if f.strip()]
        reads = [f.strip() for f in r['reading'].split(';') if f.strip()]
        suru = any('(する)' in x for x in reads + forms)
        clean = lambda x: re.sub(r'\s*\(する\)\s*', '', x).strip()
        forms, reads = [clean(f) for f in forms], [clean(x) for x in reads]
        affix = forms[0].startswith(('～', '〜')) or forms[0].endswith(('～', '〜'))
        bare = lambda x: x.strip('～〜')
        s, rd = bare(forms[0]), bare(reads[0]) if reads else bare(forms[0])
        if not s:
            continue
        key = (s, rd)
        if key in seen:
            continue
        meanings = [m.strip() for m in re.split(r';|, (?![^()]*\))', r['meaning']) if m.strip()]
        w = {'i': len(words), 's': s, 'r': rd, 'm': meanings[:5], 'l': band}
        alt = [bare(f) for f in forms[1:] if bare(f) and bare(f) != s]
        ra = [bare(x) for x in reads[1:] if bare(x) and bare(x) != rd]
        if alt: w['alt'] = alt
        if ra: w['ra'] = ra
        if affix: w['x'] = 1
        if suru: w['sv'] = 1
        seen[key] = w['i']
        words.append(w)
print(f'  {len(words)} words')

by_form, by_reading = defaultdict(list), defaultdict(list)
for w in words:
    for f in [w['s']] + w.get('alt', []):
        by_form[f].append(w['i'])
    if not has_kanji(w['s']):
        for x in [w['r']] + w.get('ra', []):
            by_reading[hira(x)].append(w['i'])

# ---- kanji ----
print('reading kanji data…')
src = json.load(open(f'{DICT}/ja-kanji.json', encoding='utf-8'))
in_words = {c for w in words for c in w['s'] if KANJI.match(c) and c != '々'}
kanji = {}
for c, d in src.items():
    lvl = d.get('jlpt_new')
    if not lvl and c not in in_words:
        continue
    band = 6 - lvl if lvl else 6
    means = [m.lstrip('^!') for m in (d.get('wk_meanings') or d.get('meanings') or []) if 'radical' not in m.lower()] or d.get('meanings') or []
    kanji[c] = {'m': means[:3], 'on': d.get('readings_on') or [], 'kun': d.get('readings_kun') or [], 'l': band,
                'st': d.get('strokes') or 0, 'f': d.get('freq') or 9999}
for c in in_words - set(kanji):
    kanji[c] = {'m': [], 'on': [], 'kun': [], 'l': 6, 'st': 0, 'f': 9999}
# a kanji's first band is the earliest word that uses it, if that comes before its own JLPT level
for w in words:
    for c in w['s']:
        if c in kanji and w['l'] < kanji[c]['l']:
            kanji[c]['l'] = w['l']
print(f'  {len(kanji)} kanji')

# ---- stroke data (Japanese stroke order), split by band so the desk loads what it needs ----
print('reading stroke data…')
strokes = defaultdict(dict)
for line in open(f'{DICT}/animcjk-graphicsJa.txt', encoding='utf-8'):
    d = json.loads(line)
    c = d['character']
    if c in kanji:
        strokes[kanji[c]['l']][c] = {'strokes': d['strokes'], 'medians': d['medians']}
        kanji[c]['n'] = 1
for band, m in strokes.items():
    with open(f'{OUT}/strokes-{band}.js', 'w', encoding='utf-8') as f:
        f.write('LD.strokes(' + json.dumps(m, ensure_ascii=False, separators=(',', ':')) + ');\n')
print('  strokes for', sum(len(m) for m in strokes.values()), 'kanji')

# ---- sentences ----
print('reading Tatoeba…')
jpn = {}
for line in bz2.open(f'{DICT}/jpn_sentences.tsv.bz2', 'rt', encoding='utf-8'):
    p = line.rstrip('\n').split('\t')
    # one sentence each, modern spelling (Tatoeba has some pre-war kana: いふ, ゐ, ゑ)
    if (len(p) >= 3 and 4 <= len(p[2]) <= 32 and not re.search(r'[A-Za-zＡ-Ｚａ-ｚ0-9０-９「」『』（）()\s ゐゑ]|いふ', p[2])
            and not re.search(r'[。！？!?].', p[2])):
        jpn[p[0]] = p[2]
links = defaultdict(list)
for line in bz2.open(f'{DICT}/jpn-eng_links.tsv.bz2', 'rt', encoding='utf-8'):
    a, b = line.split()[:2]
    if a in jpn:
        links[a].append(b)
want = {b for bs in links.values() for b in bs}
eng = {}
for line in bz2.open(f'{DICT}/eng_sentences.tsv.bz2', 'rt', encoding='utf-8'):
    p = line.rstrip('\n').split('\t')
    if len(p) >= 3 and p[0] in want:
        eng[p[0]] = p[2]
print(f'  {len(jpn)} short Japanese sentences, {sum(1 for a in links if any(b in eng for b in links[a]))} with English')

tagger = fugashi.Tagger()
FUNCTION = {'助詞', '助動詞', '補助記号', '記号', '空白'}


def lookup(tok):
    f = tok.feature
    for cand in (f.orthBase, tok.surface, f.lemma):
        if cand and cand in by_form:
            return by_form[cand][0]
    if f.kanaBase and hira(f.kanaBase) in by_reading:
        return by_reading[hira(f.kanaBase)][0]
    if f.pos1 == '名詞' and f.orthBase and f.orthBase + 'する' in by_form:
        return by_form[f.orthBase + 'する'][0]
    return -1


sentences, seen_j = [], set()
for sid, text in jpn.items():
    ens = [eng[b] for b in links.get(sid, []) if b in eng]
    if not ens or text in seen_j:
        continue
    seen_j.add(text)
    toks, level, unknown, content = [], 1, 0, 0
    for t in tagger(text):
        f = t.feature
        pos = f.pos1 or ''
        reading = hira(f.kana) if has_kanji(t.surface) and f.kana else ''
        if pos in FUNCTION or f.pos2 in ('固有名詞', '数詞'):
            x = -2 if not has_kanji(t.surface) or f.pos2 != '固有名詞' else -3
        elif pos in ('接尾辞', '接頭辞') and not has_kanji(t.surface):
            x = -2
        else:
            x = lookup(t)
            content += 1
        if x == -3:
            unknown = 99         # names in kanji can't be read from the list: leave those sentences out
        elif x == -1:
            unknown += 1
        elif x >= 0:
            level = max(level, words[x]['l'])
        toks.append([t.surface, reading, x if x != -3 else -1])
    if unknown or content < 2:
        continue
    # a particle stuck to the token before reads as one piece in the sentence builder later, so keep -2 for them
    sentences.append({'j': text, 'e': min(ens, key=len), 'k': toks, 'l': level})
# how common each word is: counted over every tokenized sentence (graded or not), to order words inside a band
print('  ordering words by how common they are…')
freq, in_kana = defaultdict(int), defaultdict(int)
for sid, text in jpn.items():
    for t in tagger(text):
        if (t.feature.pos1 or '') not in FUNCTION:
            x = lookup(t)
            if x >= 0:
                freq[x] += 1
                if not has_kanji(t.surface):
                    in_kana[x] += 1
# usually written in kana (いる, ある, する, 物 as もの): the desk shows the kana and teaches no kanji for it
for i, w in enumerate(words):
    if has_kanji(w['s']) and freq[i] >= 5 and in_kana[i] > 0.6 * freq[i]:
        w['uk'] = 1
order = sorted(range(len(words)), key=lambda i: (words[i]['l'], -freq[i], i))
remap = {old: new for new, old in enumerate(order)}
words = [words[i] for i in order]
for new, w in enumerate(words):
    w['i'] = new
for s in sentences:
    s['k'] = [[a, b, remap[x] if x >= 0 else x] for a, b, x in s['k']]
for w in words:
    for c in ([] if w.get('uk') else dict.fromkeys(w['s'])):
        if c in kanji:
            ex = kanji[c].setdefault('w', [])
            if len(ex) < 6:
                ex.append(w['i'])
sentences.sort(key=lambda s: (s['l'], len(s['j'])))
print(f'  {len(sentences)} sentences made only of listed words')
# keep the shortest few for each word at its own band (that is where it gets practised), dropping near-duplicates
per_word, keep, shapes = defaultdict(int), [], set()
for s in sentences:
    shape = re.sub(r'[。、！？!?\s]', '', s['j'])
    if shape in shapes:
        continue
    gain = [x for _, _, x in s['k'] if x >= 0 and words[x]['l'] == s['l'] and per_word[x] < 3]
    if gain or (s['l'] == 1 and len(keep) < 400):
        for x in set(gain):
            per_word[x] += 1
        keep.append(s)
        shapes.add(shape)
sentences = keep
print(f'  kept {len(sentences)}')

# example sentence for each word: a short one from its own band or earlier
for si, s in enumerate(sentences):
    for _, _, x in s['k']:
        if x >= 0 and 'ex' not in words[x] and s['l'] <= words[x]['l'] and len(s['j']) >= 5:
            words[x]['ex'] = si
for w in words:
    w.setdefault('ex', -1)

data = {'words': words, 'kanji': kanji, 'sentences': sentences}
with open(f'{OUT}/data.js', 'w', encoding='utf-8') as f:
    f.write('LD.data(' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ');\n')
print('wrote', f'{OUT}/data.js', os.path.getsize(f'{OUT}/data.js') // 1024, 'KB')
with_ex = sum(1 for w in words if w['ex'] >= 0)
print(f'  {with_ex}/{len(words)} words have an example; by band:', [sum(1 for s in sentences if s['l'] == b) for b in range(1, 6)])
