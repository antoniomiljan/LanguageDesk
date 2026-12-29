#!/usr/bin/env python3
"""Builds LanguageDesk/app/zh/data.js and strokes-N.js from the sources in build/dict/.

  hsk30.csv              HSK 3.0 word list (ivankra/hsk30, MIT): 11,092 words in bands 1-6 and 7-9, CEDICT keys
  cedict.txt.gz          CC-CEDICT (CC BY-SA): English meanings, classifiers, readings for words outside HSK
  mmah-dictionary.txt    Make Me a Hanzi (Arphic / LGPL): character decomposition, etymology hints, radicals
  mmah-graphics.txt      Make Me a Hanzi stroke outlines + medians (what hanzi-writer draws and quizzes)
  zh_cn_50k.txt          OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords): order inside a band
  cmn_sentences, cmn-eng_links, eng_sentences   Tatoeba (CC BY): example and reading sentences
"""
import bz2
import csv
import gzip
import json
import os
import re
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
DICT = f'{HERE}/dict'
OUT = os.path.abspath(f'{HERE}/../LanguageDesk/app/zh')
os.makedirs(OUT, exist_ok=True)

TONE_MARKS = {'a': 'āáǎàa', 'e': 'ēéěèe', 'i': 'īíǐìi', 'o': 'ōóǒòo', 'u': 'ūúǔùu', 'ü': 'ǖǘǚǜü'}
MARKED = {m: (v, i + 1) for v, ms in TONE_MARKS.items() for i, m in enumerate(ms[:4])}


def mark(syl):
    """ni3 -> nǐ, lu:4 -> lǜ, ma5 -> ma"""
    m = re.fullmatch(r'([a-zü:]+?)([1-5])', syl.lower().replace('u:', 'ü').replace('v', 'ü'))
    if not m:
        return syl
    s, t = m.group(1), int(m.group(2))
    if t == 5:
        return s
    for v in ('a', 'e'):
        if v in s:
            return s.replace(v, TONE_MARKS[v][t - 1], 1)
    if 'ou' in s:
        return s.replace('o', TONE_MARKS['o'][t - 1], 1)
    for i in range(len(s) - 1, -1, -1):
        if s[i] in TONE_MARKS:
            return s[:i] + TONE_MARKS[s[i]][t - 1] + s[i + 1:]
    return s


def plain(syl):
    """ni3 -> ni, lu:4 -> lü"""
    return re.sub(r'[1-5]$', '', syl.lower().replace('u:', 'ü').replace('v', 'ü'))


# ---- CC-CEDICT ----
print('reading CC-CEDICT…')
LINE = re.compile(r'^(\S+) (\S+) \[([^\]]*)\] /(.*)/$')
cedict = defaultdict(list)      # simplified -> [(pinyin numbered, defs, classifiers, traditional)]
trad_only = set()               # characters that only appear as traditional forms
for line in gzip.open(f'{DICT}/cedict.txt.gz', 'rt', encoding='utf-8'):
    if line.startswith('#'):
        continue
    m = LINE.match(line.strip())
    if not m:
        continue
    trad, simp, py, defs = m.groups()
    cls, keep = [], []
    for d in defs.split('/'):
        if d.startswith('CL:'):
            for c in d[3:].split(','):
                cm = re.match(r'(?:[^|\[]+\|)?([^\[]+)\[([^\]]+)\]', c)
                if cm:
                    cls.append(cm.group(1))
        else:
            keep.append(d)
    cedict[simp].append((py, keep, cls, trad))
    if len(trad) == 1 and trad != simp:
        trad_only.add(trad)
trad_only -= set(''.join(cedict))   # some characters are both

SKIP_DEF = re.compile(r'^(variant of|old variant|surname |\(old\)|\(archaic\)|\(dialect\)|\(Tw\)|see also|abbr\. for|used in |\(bound form\)|\(literary\)|\(Taiwan pr)', re.I)


def clean_defs(defs, n=3):
    out = []
    for d in defs:
        d = re.sub(r'\s*\[[^\]]*\]', '', d)               # drop pinyin in cross-refs
        d = re.sub(r'([^\s|]+)\|([^\s|]+)', r'\2', d)     # 個|个 -> 个
        if not d or SKIP_DEF.match(d) or len(d) > 70:
            continue
        if d not in out:
            out.append(d)
        if len(out) == n:
            break
    return out


# ---- frequencies ----
freq = {}
for i, line in enumerate(open(f'{DICT}/zh_cn_50k.txt', encoding='utf-8')):
    w = line.split()[0]
    freq.setdefault(w, i)

# ---- HSK 3.0 words ----
print('reading HSK 3.0…')
words, seen = [], set()
for row in csv.DictReader(open(f'{DICT}/hsk30.csv', encoding='utf-8')):
    simp = row['Simplified'].split('|')[0]
    level = 7 if row['Level'].startswith('7') else int(row['Level'])
    key = (row['CEDICT'] or '').split(';')[0]
    km = re.match(r'[^|]*\|?([^\[]*)\[([^\]]+)\]', key)
    py_num = km.group(2) if km else ''
    entries = cedict.get(simp, [])
    entry = next((e for e in entries if e[0].lower() == py_num.lower()), None) or (entries[0] if entries else None)
    if not py_num and entry:
        py_num = entry[0]
    if not entry or (simp, py_num) in seen:
        continue
    seen.add((simp, py_num))
    defs = clean_defs(entry[1]) or clean_defs([d for e in entries for d in e[1]])
    if not defs:
        continue
    syls = py_num.split()
    if len(syls) != len(simp):     # erhua, letters, odd entries
        if not all(re.fullmatch(r'[a-zA-Z:]+[1-5]', s) for s in syls):
            continue
    words.append({
        's': simp, 't': entry[3] if entry[3] != simp else '',
        'n': ' '.join(s.lower().replace('u:', 'v') for s in syls),
        'p': ''.join(mark(s) for s in syls) if len(syls) < 2 else ' '.join(mark(s) for s in syls),
        'm': defs, 'pos': row['POS'], 'l': level,
        'cl': list(dict.fromkeys(entry[2]))[:3],
        'f': freq.get(simp, 99999),
    })

# Inside a band: everyday words first, and a word's characters before the word when they are words themselves
words.sort(key=lambda w: (w['l'], w['f']))
for i, w in enumerate(words):
    w['i'] = i
print(len(words), 'words')
by_level = Counter(w['l'] for w in words)
print(dict(sorted(by_level.items())))

# ---- characters ----
print('reading Make Me a Hanzi…')
mmah = {}
for line in open(f'{DICT}/mmah-dictionary.txt', encoding='utf-8'):
    d = json.loads(line)
    mmah[d['character']] = d
graphics = {}
for line in open(f'{DICT}/mmah-graphics.txt', encoding='utf-8'):
    d = json.loads(line)
    graphics[d['character']] = d

char_level = {}
for w in words:
    for c in w['s']:
        if c in mmah:
            char_level.setdefault(c, w['l'])
# components of those characters (one level down is enough for the breakdowns)
IDC = set('⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻？')


def parts(c):
    d = mmah.get(c)
    return [p for p in (d['decomposition'] if d else '') if p not in IDC] if d else []


comp_only = set()
for c in list(char_level):
    for p in parts(c):
        if p not in char_level and p in mmah:
            comp_only.add(p)

word_of = {}
for w in words:
    if len(w['s']) == 1:
        word_of.setdefault(w['s'], w['i'])

chars = {}
for c in list(char_level) + sorted(comp_only):
    d = mmah[c]
    ety = d.get('etymology') or {}
    chars[c] = {
        'd': (d.get('definition') or '').split(';')[0][:60],
        'p': d.get('pinyin') or [],
        'r': d.get('radical', ''),
        'dc': d.get('decomposition', ''),
        'et': ety.get('type', ''),
        'h': ety.get('hint', ''),
        'sem': ety.get('semantic', ''),
        'ph': ety.get('phonetic', ''),
        'l': char_level.get(c, 0),
        'w': word_of.get(c, -1),
        'n': len(graphics[c]['strokes']) if c in graphics else 0,
    }
print(len(char_level), 'characters,', len(comp_only), 'extra components')

# Stroke data per band, loaded on demand by the desk (hanzi-writer format)
for lvl in range(0, 8):
    part = {c: {'strokes': graphics[c]['strokes'], 'medians': graphics[c]['medians']}
            for c in chars if chars[c]['l'] == lvl and c in graphics}
    with open(f'{OUT}/strokes-{lvl}.js', 'w', encoding='utf-8') as fh:
        fh.write('LD.strokes(' + json.dumps(part, ensure_ascii=False, separators=(',', ':')) + ');\n')

# ---- segmentation (longest match over HSK words, then CEDICT) ----
hsk_index = {}
for w in words:
    hsk_index.setdefault(w['s'], w['i'])
lex = set(cedict) | set(hsk_index)
MAXLEN = 6
PUNCT = set('，。！？、；：“”‘’（）《》…—·「」『』,.!?;:"\'()- 　')


def segment(text):
    out, i = [], 0
    while i < len(text):
        if text[i] in PUNCT or text[i].isascii():
            j = i
            while j < len(text) and (text[j] in PUNCT or text[j].isascii()):
                j += 1
            out.append(text[i:j])
            i = j
            continue
        for L in range(min(MAXLEN, len(text) - i), 0, -1):
            if text[i:i + L] in lex or L == 1:
                out.append(text[i:i + L])
                i += L
                break
    return out


def reading(tok):
    if tok in hsk_index:
        return words[hsk_index[tok]]['n']
    e = cedict.get(tok)
    if e:
        lower = [x for x in e if x[0][:1].islower()] or e
        return ' '.join(s.lower().replace('u:', 'v') for s in lower[0][0].split())
    return ''


# ---- Tatoeba ----
print('reading Tatoeba…')
cmn = {}
with bz2.open(f'{DICT}/cmn_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        sid, _, text = line.rstrip('\n').split('\t', 2)
        text = text.strip()
        if 3 <= len(text) <= 22 and not any(c in trad_only for c in text) and not re.search(r'[A-Za-z0-9]', text):
            cmn[sid] = text
links = defaultdict(list)
with bz2.open(f'{DICT}/cmn-eng_links.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        a, b = line.split()[:2]
        if a in cmn:
            links[a].append(b)
need = {b for bs in links.values() for b in bs}
eng = {}
with bz2.open(f'{DICT}/eng_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        sid, _, text = line.rstrip('\n').split('\t', 2)
        if sid in need:
            eng[sid] = text
sentences, seen_text = [], set()
for sid, text in cmn.items():
    en = [eng[b] for b in links.get(sid, []) if b in eng]
    if not en or text in seen_text:
        continue
    toks = segment(text)
    ids = [hsk_index.get(t, -2 if (t[0] in PUNCT or t.isascii()) else -1) for t in toks]
    unknown = sum(1 for x in ids if x == -1)
    if unknown > 1 or sum(1 for x in ids if x >= 0) < 2:
        continue
    seen_text.add(text)
    level = max(words[x]['l'] for x in ids if x >= 0)
    sentences.append({'z': text, 'e': min(en, key=len), 'k': [[t, x, reading(t) if x != -2 else ''] for t, x in zip(toks, ids)],
                      'l': level})
sentences.sort(key=lambda s: (s['l'], len(s['z'])))
print(len(sentences), 'sentences', Counter(s['l'] for s in sentences))

# first example for each word: short, its band or easier
for w in words:
    w['ex'] = -1
for si, s in enumerate(sentences):
    for t, x, _ in s['k']:
        if x >= 0 and words[x]['ex'] < 0 and s['l'] <= words[x]['l']:
            words[x]['ex'] = si
# words that share their spelling with another HSK word (过 guò / guo) find theirs by text
for w in words:
    if w['ex'] < 0:
        w['ex'] = next((si for si, s in enumerate(sentences)
                        if s['l'] <= w['l'] and any(t == w['s'] for t, _, _ in s['k'])), -1)

# ---- syllables (pinyin chart + tone drills): the most frequent character for each syllable + tone ----
syll = {}
char_rank = {}
for i, line in enumerate(open(f'{DICT}/zh_cn_50k.txt', encoding='utf-8')):
    w = line.split()[0]
    for c in w:
        char_rank.setdefault(c, i)
# characters with a single reading first, so the speech voice can't pick another one
for simp, es in cedict.items():
    if len(simp) != 1 or simp not in char_rank:
        continue
    readings = {e[0].lower() for e in es if not e[0][:1].isupper()}
    for py, defs, _, _ in es:
        if py[:1].isupper() or not re.fullmatch(r'[a-z:]+[1-4]', py):
            continue
        key = py.replace('u:', 'v')
        rank = (len(readings) > 1, char_rank[simp])
        if key not in syll or rank < syll[key][2]:
            syll[key] = (simp, (clean_defs(defs, 1) or [''])[0], rank)
syll = {k: v[:2] for k, v in syll.items()}
syllables = {k: list(v) for k, v in sorted(syll.items())}
print(len(syllables), 'syllable+tone examples')

for w in words:
    del w['f']
data = {'words': words, 'chars': chars, 'sentences': sentences, 'syllables': syllables}
with open(f'{OUT}/data.js', 'w', encoding='utf-8') as fh:
    fh.write('LD.data(' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ');\n')
print('wrote', OUT, os.path.getsize(f'{OUT}/data.js') // 1024, 'KB')
