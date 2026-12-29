#!/usr/bin/env python3
"""Builds LanguageDesk/app/no/data.js from the sources in build/dict/.

  kaikki-NorwegianBokmal.jsonl.gz   Norwegian Bokmål entries of English Wiktionary (kaikki.org / wiktextract, CC BY-SA):
                                    meanings, gender, noun/verb/adjective forms, IPA with pitch accent
  no_50k.txt                        OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords): everyday spoken words first
  nob_sentences, nob-eng_links, eng_sentences   Tatoeba (CC BY): example, reading and listening sentences

Frequencies of all forms count toward their lemma (bilen, biler -> bil), so the desk teaches lemmas by real use.
"""
import bz2
import gzip
import json
import os
import re
from collections import Counter, defaultdict
from difflib import SequenceMatcher

HERE = os.path.dirname(os.path.abspath(__file__))
DICT = f'{HERE}/dict'
OUT = os.path.abspath(f'{HERE}/../LanguageDesk/app/no')
os.makedirs(OUT, exist_ok=True)
KEEP = 8000
LEVELS = [(500, 'A1'), (1200, 'A2'), (2500, 'B1'), (5000, 'B2'), (KEEP, 'C1')]

POS = {'noun', 'verb', 'adj', 'adv', 'prep', 'pron', 'conj', 'num', 'intj', 'particle', 'det', 'article'}
FUNCTION = {'adv', 'prep', 'pron', 'conj', 'det', 'intj', 'particle'}
PRIORITY = ['verb', 'noun', 'pron', 'det', 'prep', 'conj', 'adj', 'adv', 'intj', 'num', 'particle']
BAD_TAGS = {'archaic', 'obsolete', 'dated', 'rare', 'historical', 'dialectal', 'vulgar', 'derogatory', 'offensive',
            'form-of', 'alt-of', 'abbreviation', 'misspelling', 'nonstandard', 'Nynorsk', 'pejorative', 'ethnic', 'slur'}
SKIP_GLOSS = re.compile(r'^(alternative|obsolete|archaic|plural of|inflection of|abbreviation|initialism|synonym of|'
                        r'definite|indefinite|imperative|past|present|simple past|neuter|masculine|feminine|'
                        r'singular|comparative|superlative|genitive|misspelling|clipping|nominalization|used |'
                        r'gerund|passive|form of|compound|contraction|form removed|.*superseded by|'
                        r'the (vowel|consonant|letter|name of the)|the name of the letter)', re.I)
# Everyday meaning first where Wiktionary's first sense would mislead a beginner
OVERRIDE = {'være': ['to be'], 'ha': ['to have'], 'men': ['but'], 'bare': ['only, just', 'if only'], 'jeg': ['I'], 'hele': ['the whole, all of'],
            'du': ['you (one person)'], 'dere': ['you (several people)'], 'det': ['it; that', 'there (det er = there is)'],
            'den': ['it; that (en/ei words)'], 'å': ['to (before a verb: å spise = to eat)', 'oh'],
            'bli': ['to become; to stay'], 'vare': ['to last', 'ta vare på = take care of'], 'ut': ['out'],
            'få': ['to get; to be allowed to', 'few'], 'så': ['so; then', 'saw (past of se)']}
TOKEN = re.compile(r"[A-Za-zÆØÅæøåéèêóòôü]+(?:-[A-Za-zÆØÅæøå]+)?")


def gloss_ok(g):
    return g and not SKIP_GLOSS.match(g) and len(g) < 90


freq = {}
for line in open(f'{DICT}/no_50k.txt', encoding='utf-8'):
    w, n = line.split()
    freq[w] = int(n)

print('reading Wiktionary…')
lemmas = {}                 # (word, pos) -> entry
form_of = defaultdict(set)  # form -> {(word, pos)}
with gzip.open(f'{DICT}/kaikki-NorwegianBokmal.jsonl.gz', 'rt', encoding='utf-8') as fh:
    for line in fh:
        d = json.loads(line)
        word, pos = d.get('word', ''), d.get('pos', '')
        pos = 'det' if pos == 'article' else pos
        if pos not in POS or not word or word[0].isupper() and pos != 'pron' or ' ' in word:
            continue
        senses = [s for s in d.get('senses', []) if not (set(s.get('tags', [])) & BAD_TAGS)
                  and not s.get('alt_of') and not s.get('form_of')]
        glosses = []
        for s in senses:
            for g in s.get('glosses', [])[:1]:
                g = re.sub(r'\s*\([^)]*\)$', '', g).strip().rstrip('.')
                while len(g) > 30 and re.search(r'\([^()]*\)', g):   # drop explanations in brackets, nested ones too
                    g = re.sub(r'\s*\([^()]*\)', '', g).strip()
                g = g.split('(')[0].strip() if g.count('(') != g.count(')') else g
                if len(g) > 45:   # "to be; to have a particular identity, …" -> "to be"
                    g = re.split(r';', g)[0].strip()
                if gloss_ok(g) and g not in glosses:
                    glosses.append(g if re.match(r'I\b', g) else g[0].lower() + g[1:])
        if not glosses:
            continue
        key = (word, pos)
        tags = {t for s in d.get('senses', []) for t in s.get('tags', [])}
        e = lemmas.get(key)
        if e is None:
            e = lemmas[key] = {'w': word, 'pos': pos, 'm': [], 'forms': {}, 'ipa': '', 'g': ''}
        for g in glosses:
            if g not in e['m'] and len(e['m']) < 3:
                e['m'].append(g)
        if pos == 'noun' and not e['g']:
            e['g'] = 'f' if 'feminine' in tags else 'm' if 'masculine' in tags else 'n' if 'neuter' in tags else ''
        for f in d.get('forms', []):
            form, ft = f.get('form', ''), set(f.get('tags', []))
            if not form or ' ' in form or 'table-tags' in ft or 'inflection-template' in ft:
                continue
            form_of[form].add(key)
            slot = None
            if pos == 'noun':
                slot = ('ds' if {'definite', 'singular'} <= ft else 'ip' if {'indefinite', 'plural'} <= ft
                        else 'dp' if {'definite', 'plural'} <= ft else None)
            elif pos == 'verb':
                slot = ('pres' if ft == {'present'} else 'past' if ft == {'past'} else
                        'perf' if ft == {'participle', 'past'} else 'imp' if ft == {'imperative'} else None)
            elif pos == 'adj':
                slot = ('n' if {'neuter', 'singular'} <= ft else 'pl' if {'definite', 'plural'} <= ft or 'plural' in ft
                        else 'comp' if ft == {'comparative'} else 'sup' if {'indefinite', 'superlative'} <= ft else None)
            if slot:
                e['forms'].setdefault(slot, [])
                if form not in e['forms'][slot]:
                    e['forms'][slot].append(form)
        for snd in d.get('sounds', []):
            if snd.get('ipa') and not e['ipa'] and snd['ipa'].startswith('/'):
                e['ipa'] = snd['ipa']
for key in lemmas:
    form_of[key[0]].add(key)

# ---- frequency per lemma ----
# Unambiguous forms count fully. A form shared by several lemmas (mine: min / en mine, så: so / to sow) is split by
# how much each lemma is used through its other forms, plus a head start for the lemma spelled that way —
# a bigger one for function words, which have no other forms to show how common they are.
form_of = {f: {k for k in ks if k in lemmas} for f, ks in form_of.items()}
base = Counter()
for form, n in freq.items():
    keys = form_of.get(form)
    if keys and len(keys) == 1:
        base[next(iter(keys))] += n
count = Counter()
for form, n in freq.items():
    keys = form_of.get(form)
    if not keys:
        continue
    if len(keys) == 1:
        count[next(iter(keys))] += n
        continue
    weight = {k: base[k] + (n * (0.5 if k[1] in FUNCTION else 0.1) if k[0] == form else 0) + 1 for k in keys}
    total = sum(weight.values())
    for k in keys:
        count[k] += n * weight[k] / total

# one card per spelling: the most important part of speech leads, the others' meanings follow
by_word = defaultdict(list)
for k, n in count.items():
    by_word[k[0]].append(k)
cards = []
for word, keys in by_word.items():
    keys.sort(key=lambda k: (-count[k], PRIORITY.index(k[1])))
    lead = lemmas[keys[0]]
    others = [lemmas[k] for k in keys[1:] if count[k] > count[keys[0]] * 0.25 and k[1] != keys[0][1]][:2]
    cards.append((sum(count[k] for k in keys), lead, others))
cards.sort(key=lambda c: -c[0])
cards = cards[:KEEP]


def cognate(w, glosses):
    """True when the word looks like an English meaning (hus/house, telefon/telephone)"""
    a = w.lower().replace('æ', 'ae').replace('ø', 'o').replace('å', 'a').replace('k', 'c')
    if len(a) < 3:
        return False
    for g in glosses:
        for e in re.findall(r'[a-z]+', g.lower().replace('to ', '', 1)):
            e = e.replace('k', 'c')
            if len(e) >= 3 and SequenceMatcher(None, a, e).ratio() >= 0.75:
                return True
    return False


words = []
for i, (n, e, others) in enumerate(cards):
    level = next(l for cut, l in LEVELS if i < cut)
    ipa = e['ipa']
    acc = 2 if '²' in ipa else 1 if '¹' in ipa else 0
    out = {'w': e['w'], 'pos': e['pos'], 'm': OVERRIDE.get(e['w'], e['m']), 'l': level, 'i': i}
    if e['g']:
        out['g'] = e['g']
    if e['forms']:
        out['f'] = e['forms']
    if ipa:
        out['ipa'] = ipa
    if acc:
        out['acc'] = acc
    if others:
        out['also'] = [{'pos': o['pos'], 'm': o['m'][:2], **({'g': o['g']} if o['g'] else {})} for o in others]
    if cognate(e['w'], e['m']):
        out['cog'] = 1
    words.append(out)
index = {w['w']: w['i'] for w in words}
form_index = {}
for form, keys in form_of.items():
    ids = sorted({index[k[0]] for k in keys if k[0] in index})
    if ids:
        form_index[form] = ids[0]
for w in words:
    form_index[w['w']] = w['i']
print(len(words), 'words', Counter(w['l'] for w in words), sum('cog' in w for w in words), 'cognates')

# ---- Tatoeba ----
print('reading Tatoeba…')
nob = {}
with bz2.open(f'{DICT}/nob_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        sid, _, text = line.rstrip('\n').split('\t', 2)
        if 2 <= len(TOKEN.findall(text)) <= 12:
            nob[sid] = text.strip()
links = defaultdict(list)
with bz2.open(f'{DICT}/nob-eng_links.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        a, b = line.split()[:2]
        if a in nob:
            links[a].append(b)
need = {b for bs in links.values() for b in bs}
eng = {}
with bz2.open(f'{DICT}/eng_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        sid, _, text = line.rstrip('\n').split('\t', 2)
        if sid in need:
            eng[sid] = text
LV = {l: i for i, (_, l) in enumerate(LEVELS)}
sentences, seen = [], set()
for sid, text in nob.items():
    en = [eng[b] for b in links.get(sid, []) if b in eng]
    if not en or text in seen:
        continue
    toks, unknown = [], 0
    for j, m in enumerate(TOKEN.finditer(text)):
        t = m.group(0)
        x = form_index.get(t.lower(), form_index.get(t, -1))
        if x < 0 and t[0].isupper() and j > 0:
            x = -2   # a name
        if x == -1:
            unknown += 1
        toks.append([m.start(), m.end(), x])
    if unknown > 1 or sum(1 for t in toks if t[2] >= 0) < 2:
        continue
    seen.add(text)
    level = max(LV[words[t[2]]['l']] for t in toks if t[2] >= 0)
    sentences.append({'n': text, 'e': min(en, key=len), 'k': toks, 'l': level})
sentences.sort(key=lambda s: (s['l'], len(s['n'])))
print(len(sentences), 'sentences', Counter(s['l'] for s in sentences))
for w in words:
    w['ex'] = -1
for si, s in enumerate(sentences):
    for _, _, x in s['k']:
        if x >= 0 and words[x]['ex'] < 0:
            words[x]['ex'] = si

data = {'words': words, 'sentences': sentences, 'levels': [l for _, l in LEVELS], 'cuts': [c for c, _ in LEVELS],
        'forms': {f: x for f, x in form_index.items() if f != words[x]['w']}}
with open(f'{OUT}/data.js', 'w', encoding='utf-8') as fh:
    fh.write('LD.data(' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ');\n')
print('wrote', OUT, os.path.getsize(f'{OUT}/data.js') // 1024, 'KB')
