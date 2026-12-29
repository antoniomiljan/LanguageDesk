#!/usr/bin/env python3
"""Builds LanguageDesk/app/de/data.js from the sources in build/dict/.

  kaikki-German.jsonl.gz      German entries of English Wiktionary (kaikki.org / wiktextract, CC BY-SA), cut down to the
                              fields used here: meanings, gender, noun/verb/adjective forms, IPA
  de_50k.txt                  OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords): everyday spoken words first
  deu_sentences, deu-eng_links, eng_sentences   Tatoeba (CC BY): example, reading and listening sentences

Frequencies of all forms count toward their lemma (Häuser, Hauses -> Haus), so the desk teaches lemmas by real use.
The subtitle list is lower case, so forms are matched lower case too.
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
OUT = os.path.abspath(f'{HERE}/../LanguageDesk/app/de')
os.makedirs(OUT, exist_ok=True)
KEEP = 8000
# about the sizes of the Goethe-Institut word lists (A1 ~650, A2 ~1,300, B1 ~2,400 words)
LEVELS = [(600, 'A1'), (1300, 'A2'), (2600, 'B1'), (5000, 'B2'), (KEEP, 'C1')]
PER_WORD = 8          # sentences kept per word they introduce: enough variety without a 20 MB file

POS = {'noun', 'verb', 'adj', 'adv', 'prep', 'pron', 'conj', 'num', 'intj', 'particle', 'det', 'article'}
FUNCTION = {'adv', 'prep', 'pron', 'conj', 'det', 'intj', 'particle'}
PRIORITY = ['verb', 'noun', 'pron', 'det', 'prep', 'conj', 'adj', 'adv', 'intj', 'num', 'particle']
BAD_TAGS = {'archaic', 'obsolete', 'dated', 'rare', 'historical', 'dialectal', 'vulgar', 'derogatory', 'offensive',
            'form-of', 'alt-of', 'abbreviation', 'misspelling', 'nonstandard', 'pejorative', 'ethnic', 'slur',
            'Austria', 'Switzerland', 'Swiss', 'Austrian', 'regional', 'Southern-Germany', 'Northern-Germany', 'nonce-word'}
SKIP_GLOSS = re.compile(r'^(alternative|obsolete|archaic|plural of|inflection of|abbreviation|initialism|synonym of|'
                        r'imperative|past|present|simple past|neuter|masculine|feminine|singular|comparative|'
                        r'superlative|genitive|dative|accusative|nominative|misspelling|clipping|nominalization|used |'
                        r'gerund|passive|form of|compound|contraction|.*superseded by|first-person|second-person|'
                        r'third-person|participle|diminutive of|female equivalent|the (letter|name of the))', re.I)
# Everyday meaning first where Wiktionary's first sense would mislead a learner
OVERRIDE = {'sein': ['to be'], 'haben': ['to have'], 'werden': ['to become; will (future); passive'], 'ich': ['I'],
            'sie': ['she; they'], 'Sie': ['you (polite)'], 'es': ['it'], 'man': ['one, you, people (in general)'],
            'doch': ['but, yet; yes (contradicting a no)', 'do (stress: komm doch!)'], 'mal': ['once; just (softens a request)', 'times (3 mal 4)'],
            'schon': ['already', 'surely, for sure'], 'gern': ['gladly; like to (ich lese gern = I like reading)'],
            'gerne': ['gladly; like to'], 'eben': ['just now; just, simply', 'flat, even'], 'halt': ['just, simply (it is what it is)', 'stop!'],
            'ja': ['yes', 'after all, you know (ich komme ja)'], 'denn': ['because', 'then (in questions: was denn?)'],
            'also': ['so, therefore, well'], 'bekommen': ['to get, to receive'], 'Handy': ['mobile phone'],
            'du': ['you (one person, informal)'], 'ihr': ['you (several people, informal)', 'her; their'], 'er': ['he; it (der-words)'],
            'was': ['what', 'something (colloquial)'], 'für': ['for'], 'zu': ['to; too (zu groß = too big)', 'closed, shut'],
            'in': ['in; into (+ accusative)'], 'auf': ['on; onto (+ accusative)', 'open'], 'von': ['from; of; by'],
            'mit': ['with'], 'dieser': ['this, this one'], 'erledigen': ['to deal with, to get done', 'to finish off'],
            'nicht': ['not'], 'Mannschaft': ['team; crew'], 'sich': ['oneself, himself, herself, itself, themselves', 'each other'],
            'am': ['at the, on the (an dem)', 'most (am besten = best)'], 'Arbeit': ['work; job'], 'Hoffnung': ['hope'],
            'pflegen': ['to look after, to care for', 'to be in the habit of'], 'laden': ['to load', 'to charge (a battery)'],
            'wenden': ['to turn'], 'putzen': ['to clean'], 'schlau': ['clever, smart'], 'binden': ['to tie, to bind'], 'eigen': ['own'],
            'anlügen': ['to lie to (someone)'], 'belügen': ['to lie to (someone)'], 'betreffen': ['to concern, to affect'],
            'überlassen': ['to leave (something) to someone'], 'entdecken': ['to discover'], 'verhaften': ['to arrest'], 'Tisch': ['table'],
            'stellen': ['to put, to place (upright)', 'to ask (eine Frage stellen)'], 'eins': ['one (counting)'],
            'fehlen': ['to be missing; to be lacking', 'du fehlst mir = I miss you'], 'Schrank': ['cupboard, wardrobe'], 'wo': ['where'], 'mehr': ['more', 'no longer (nicht mehr)']}
# the part of speech a learner meets first, where the counts lean the other way
POS_OVERRIDE = {'nur': ('adv', ['only, just']), 'noch': ('adv', ['still; yet', 'another, more (noch ein)']),
                'so': ('adv', ['so, like this', 'such']), 'da': ('adv', ['there; here', 'then']),
                'wie': ('adv', ['how', 'like, as']), 'wann': ('adv', ['when (questions)']), 'dann': ('adv', ['then']),
                'auch': ('adv', ['also, too']), 'aber': ('conj', ['but']), 'als': ('conj', ['than; as', 'when (once, in the past)'])}
BAD_FORMS = {'Maria'}
BAD_LEMMA = {('lass', 'adj'), ('Lee', 'noun')}    # rare words spelled like common ones (lass = let!, Lee)    # Mare (lunar plain), plural Maria: not the name
TOKEN = re.compile(r"[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)?")


def gloss_ok(g):
    return g and not SKIP_GLOSS.match(g) and len(g) < 90 and not re.search(r'corresponding to|only used in|^providing ', g)


def tidy(g):
    """Wiktionary glosses made card-sized: no [with dative] notes, no "causative of stehen:" lead-ins, at most
    three synonyms (bedeuten: "to imply, to mean, to signify, to indicate…" -> "to imply, to mean, to signify")"""
    g = re.sub(r'\[[^\]]*\]\s*', '', g).strip()
    g = re.sub(r'^(causative of \w+|reciprocal pronoun [^:]*|[^:]{0,30} pronoun[^:]*):\s*', '', g)
    g = re.sub(r'(;\s*)?(specific uses include|or|e\.g\.[^,]*)?:?\s*$', '', g).strip(' ,;:')
    parts = [x.strip() for x in g.split(',')]
    if len(g) > 40 and len(parts) > 3:
        g = ', '.join(parts[:3])
    return g


freq = {}
for line in open(f'{DICT}/de_50k.txt', encoding='utf-8'):
    w, n = line.split()
    freq[w] = int(n)


def first(forms, need, avoid=('rare', 'archaic', 'obsolete', 'dated', 'alternative', 'formal', 'dialectal')):
    for f, ft in forms:
        if need <= ft and not ft & set(avoid):
            return f
    return None


print('reading Wiktionary…')
lemmas = {}                 # (word, pos) -> entry
form_of = defaultdict(set)  # form as written -> {(word, pos)}
with gzip.open(f'{DICT}/kaikki-German.jsonl.gz', 'rt', encoding='utf-8') as fh:
    for line in fh:
        d = json.loads(line)
        word, pos = d.get('word', ''), d.get('pos', '')
        pos = 'det' if pos == 'article' else pos
        if pos not in POS or not word or ' ' in word or word.isupper() and len(word) > 1:
            continue
        if word[0].isupper() and pos not in ('noun', 'pron'):
            continue
        if pos == 'noun' and not word[0].isupper():
            continue
        # "also neuter, rare" is about the gender, not the meaning (Herz)
        senses = [s for s in d.get('senses', []) if not (set(s.get('tags', [])) - ({'rare'} if 'also' in s.get('tags', []) else set())) & BAD_TAGS
                  and not s.get('alt_of') and not s.get('form_of')]
        glosses = []
        for s in senses:
            for g in s.get('glosses', [])[:1]:
                g = re.sub(r'\s*\([^)]*\)$', '', g).strip().rstrip('.')
                while len(g) > 30 and re.search(r'\([^()]*\)', g):
                    g = re.sub(r'\s*\([^()]*\)', '', g).strip()
                g = g.split('(')[0].strip() if g.count('(') != g.count(')') else g
                if len(g) > 45:
                    g = re.split(r';', g)[0].strip()
                g = tidy(g)
                if gloss_ok(g) and g not in glosses:
                    glosses.append(g if re.match(r'(I|January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Easter|God|English|German)\b', g) else g[0].lower() + g[1:])
        if not glosses:
            continue
        key = (word, pos)
        if key in BAD_LEMMA:
            continue
        head = (d.get('head_templates') or [{}])[0].get('expansion', '')
        forms = [(f['form'], set(f['tags'])) for f in d.get('forms', []) if f.get('form')
                 and 'table-tags' not in f['tags'] and 'inflection-template' not in f['tags']
                 and (pos != 'noun' or f['form'][0] == word[0] and f['form'] not in BAD_FORMS)]
        e = lemmas.get(key)
        if e is None:
            e = lemmas[key] = {'w': word, 'pos': pos, 'm': [], 'forms': {}, 'ipa': '', 'g': ''}
        for g in glosses:
            if g not in e['m'] and len(e['m']) < 3:
                e['m'].append(g)
        f = e['forms']
        if pos == 'noun' and not e['g']:
            m = re.match(rf'^{re.escape(word)} ([mfn])\b(?! or)', head)
            if m:
                e['g'] = m.group(1)
            elif re.match(rf'^{re.escape(word)} p\b', head):
                e['g'] = 'p'
            if '(weak' in head or 'mixed' in head and e['g'] == 'm':
                e['weak'] = 1
            pl = first(forms, {'nominative', 'plural'}) or first(forms, {'plural'})
            gen = first(forms, {'genitive', 'singular'}) or first(forms, {'genitive'})
            dat = first(forms, {'dative', 'singular'})
            if pl and e['g'] != 'p' and 'no-plural' not in head and pl != '-':
                f['pl'] = [pl]
            if gen:
                f['gen'] = [gen]
            dpl = first(forms, {'dative', 'plural'})
            if dpl:
                f['dpl'] = [dpl]
            if e.get('weak') and dat:
                f['dat'] = [dat]
        elif pos == 'verb' and 'pres' not in f:
            for slot, need in (('pres', {'present', 'singular', 'third-person'}), ('du', {'present', 'second-person', 'singular', 'indicative'}),
                               ('past', {'preterite', 'singular', 'third-person'}), ('perf', {'participle', 'past'}),
                               ('k2', {'subjunctive-ii', 'singular', 'third-person'}), ('imp', {'imperative', 'second-person', 'singular'}),
                               ('zu', {'infinitive-zu'})):
                x = first(forms, need) or (first(forms, {'past'}) if slot == 'past' else None)
                if x:
                    f[slot] = [x]
            aux = [a for a in ('haben', 'sein') if any(fm == a and 'auxiliary' in ft for fm, ft in forms)]
            if aux:
                e['aux'] = aux
            if re.search(r'^\w+ \(.*\bweak\b', head) and 'strong' not in head:
                e['weakv'] = 1
            if 'present' in f and ' ' in f['pres'][0]:
                e['sep'] = f['pres'][0].split(' ')[-1]
        elif pos == 'adj' and 'comp' not in f:
            c, s = first(forms, {'comparative'}), first(forms, {'superlative'})
            if c:
                f['comp'] = [c]
            if s:
                f['sup'] = [s]
        for fm, ft in forms:
            if ' ' not in fm:    # "steht auf", "sputet sich": the parts belong to other words
                form_of[fm].add(key)
        for snd in d.get('sounds', []):
            if snd.get('ipa') and not e['ipa'] and snd['ipa'].startswith('/'):
                e['ipa'] = snd['ipa']
for x in ('mein', 'dein', 'sein', 'ihr', 'Ihr', 'unser', 'euer', 'kein', 'ein'):
    if (x, 'det') in lemmas or (x, 'pron') in lemmas:
        lemmas.pop((x + 'er', 'pron'), None)
for key in [k for k in lemmas if k[1] == 'noun' and len(k[0]) < 2]:
    del lemmas[key]
for key in lemmas:
    form_of[key[0]].add(key)
form_of = {f: {k for k in ks if k in lemmas} for f, ks in form_of.items()}
lower_of = defaultdict(set)    # the subtitle list is lower case: haus -> Haus, essen -> essen and Essen
for f, ks in form_of.items():
    lower_of[f.lower()] |= ks

print('reading Tatoeba…')
deu = {}
with bz2.open(f'{DICT}/deu_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        sid, _, text = line.rstrip('\n').split('\t', 2)
        deu[sid] = text.strip()
# Tatoeba keeps capitals, so outside the first word it tells nouns (Essen) from other words (essen)
tat, mid = Counter(), Counter()
for text in deu.values():
    for j, m in enumerate(TOKEN.finditer(text)):
        t = m.group(0)
        inside = j and re.match(r'[\w,]', text[:m.start()].rstrip()[-1:] or ' ')    # not first, nor after a quote or colon
        tat[t if inside else (t if t in form_of and not t.lower() in form_of else t.lower())] += 1
        if inside:
            mid[t] += 1


def capital_share(form):
    """how often Tatoeba writes a lower-case subtitle form with a capital inside a sentence (essen 0.3: das Essen)"""
    cap, low = mid[form[:1].upper() + form[1:]], mid[form]
    return (cap + 0.1) / (cap + low + 0.2)


def spread(table, src):
    """frequency per lemma: a form shared by several lemmas is split by how much each is used through its other forms,
    plus a head start for the lemma spelled that way (bigger for function words, which have no other forms)"""
    base = Counter()
    for form, n in src.items():
        keys = table.get(form)
        if keys and len(keys) == 1:
            base[next(iter(keys))] += n
    out = Counter()
    for form, n in src.items():
        keys = table.get(form)
        if not keys:
            continue
        if len(keys) == 1:
            out[next(iter(keys))] += n
            continue
        keys = sorted(keys)    # sets change order every run: sorted, so the sums (and the build) are the same each time
        weight = {k: base[k] + (n * (0.5 if k[1] in FUNCTION else 0.1) if k[0].lower() == form.lower() else 0) + 1 for k in keys}
        if form.islower() and {k[1] == 'noun' for k in keys} == {True, False}:
            c = capital_share(form)
            weight = {k: w * (c if k[1] == 'noun' else 1 - c) for k, w in weight.items()}
        total = sum(weight.values())
        for k in keys:
            out[k] += n * weight[k] / total
    return out


# Subtitles are real speech but lean to crime drama and can't see capitals; Tatoeba is everyday sentences.
# Half of each, as shares of their totals.
sub, tt = spread(lower_of, freq), spread(form_of, tat)
ns, nt = sum(sub.values()), sum(tt.values())
count = Counter({k: sub[k] / ns + tt[k] / nt for k in sorted(set(sub) | set(tt))})
# separable verbs are mostly split in speech (steht … auf), and the split forms count for stehen: make up for it
for key in count:
    if key[1] == 'verb' and lemmas[key].get('sep'):
        count[key] *= 2.5

by_word = defaultdict(list)
for k in count:
    by_word[k[0]].append(k)
cards = []
for word, keys in by_word.items():
    keys.sort(key=lambda k: (-count[k], PRIORITY.index(k[1])))
    lead = lemmas[keys[0]]
    others = [lemmas[k] for k in keys[1:] if count[k] > count[keys[0]] * 0.25 and k[1] != keys[0][1]][:2]
    cards.append((sum(count[k] for k in keys), lead, others))
cards.sort(key=lambda c: -c[0])
cards = [c for c in cards if c[1]['pos'] != 'noun' or c[1]['g']][:KEEP]


def cognate(w, glosses):
    """True when the word looks like an English meaning (Haus/house, Buch/book, trinken/drink)"""
    a = w.lower().replace('ä', 'a').replace('ö', 'o').replace('ü', 'u').replace('ß', 'ss').replace('k', 'c').replace('z', 'c')
    a = re.sub(r'(en|n)$', '', a) if len(a) > 4 else a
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
    out = {'w': e['w'], 'pos': e['pos'], 'm': OVERRIDE.get(e['w'], e['m']), 'l': level, 'i': i}
    if e['w'] in POS_OVERRIDE:
        out['pos'], out['m'] = POS_OVERRIDE[e['w']]
    for k in ('g', 'aux', 'sep', 'weak', 'weakv'):
        if e.get(k):
            out[k] = e[k]
    if e['forms']:
        out['f'] = e['forms']
    if e['ipa']:
        out['ipa'] = e['ipa']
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

# ---- sentences ----
deu = {sid: t for sid, t in deu.items() if 2 <= len(TOKEN.findall(t)) <= 12}
links = defaultdict(list)
with bz2.open(f'{DICT}/deu-eng_links.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        a, b = line.split()[:2]
        if a in deu:
            links[a].append(b)
need = {b for bs in links.values() for b in bs}
eng = {}
with bz2.open(f'{DICT}/eng_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
    for line in fh:
        sid, _, text = line.rstrip('\n').split('\t', 2)
        if sid in need:
            eng[sid] = text
LV = {l: i for i, (_, l) in enumerate(LEVELS)}
cands, seen = defaultdict(list), set()
for sid, text in deu.items():
    en = [eng[b] for b in links.get(sid, []) if b in eng]
    if not en or text in seen:
        continue
    toks, unknown = [], 0
    for j, m in enumerate(TOKEN.finditer(text)):
        t = m.group(0)
        x = form_index.get(t, -1) if j else form_index.get(t, form_index.get(t.lower(), -1))
        if x < 0 and j == 0 and t.lower() in form_index:
            x = form_index[t.lower()]
        if x < 0 and t[0].isupper() and j > 0:
            x = -2   # a name
        if x == -1:
            unknown += 1
        toks.append([m.start(), m.end(), x])
    if unknown > 1 or sum(1 for t in toks if t[2] >= 0) < 2:
        continue
    seen.add(text)
    top = max(t[2] for t in toks if t[2] >= 0)    # the rarest word: the sentence is "for" it
    cands[top].append({'n': text, 'e': min(en, key=len), 'k': toks, 'l': LV[words[top]['l']], 'sid': int(sid)})
sentences = []
for top, lst in cands.items():
    # Tatoeba's older sentences (low ids) are the most reviewed; prefer 4–9 words
    lst.sort(key=lambda s: (abs(len(s['k']) - 6) > 3, s['sid']))
    sentences += lst[:PER_WORD]
for s in sentences:
    del s['sid']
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
