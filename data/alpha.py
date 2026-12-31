"""Word data for the alphabetic desks (shared/alpha.js): builds LanguageDesk/app/<code>/data.js from

  kaikki-<Language>.jsonl.gz   the language's entries of English Wiktionary (kaikki.org / wiktextract): meanings,
                               gender, inflected forms, IPA
  <code>_50k.txt               OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords)
  <tatoeba>_sentences, <tatoeba>-eng_links, eng_sentences   Tatoeba: example, reading and listening sentences

A language is a Language subclass (data/build-<code>.py) setting the class attributes and overriding the hooks it
needs; build() runs the pipeline:

  1. lemmas      Wiktionary entries by (word, part of speech), with up to three card-sized meanings, the
                 inflections the desk drills (inflect) and every form that points back to the lemma
  2. frequency   each lemma counted through all its forms; a form shared by several lemmas is split between them
  3. words       one card per spelling, the top KEEP by frequency, with level bands from LEVELS
  4. sentences   Tatoeba sentences of 2-12 words with at most one word outside the list, tokens linked to words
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


class Language:
    code = ''                   # desk folder and frequency list prefix: de -> app/de/, de_50k.txt
    kaikki = ''                 # kaikki-<kaikki>.jsonl.gz
    tatoeba = ''                # Tatoeba language code: deu
    KEEP = 8000
    LEVELS = []                 # [(first index after the band, label)], the last cut equal to KEEP
    PER_WORD = None             # sentences kept per rarest word; None keeps all
    MIX_TATOEBA = False         # count frequency from subtitles and Tatoeba (case-aware), else subtitles alone
    NOUN_CAPS = False           # nouns are capitalized, so Tatoeba's capitals tell a noun from another word
    POS = {'noun', 'verb', 'adj', 'adv', 'prep', 'pron', 'conj', 'num', 'intj', 'particle', 'det', 'article'}
    FUNCTION = {'adv', 'prep', 'pron', 'conj', 'det', 'intj', 'particle'}
    PRIORITY = ['verb', 'noun', 'pron', 'det', 'prep', 'conj', 'adj', 'adv', 'intj', 'num', 'particle']
    BAD_TAGS = {'archaic', 'obsolete', 'dated', 'rare', 'historical', 'dialectal', 'vulgar', 'derogatory', 'offensive',
                'form-of', 'alt-of', 'abbreviation', 'misspelling', 'nonstandard', 'pejorative', 'ethnic', 'slur'}
    SKIP_GLOSS = re.compile(r'^(alternative|obsolete|archaic|plural of|inflection of|form of)', re.I)
    KEEP_CASE = re.compile(r'I\b')    # glosses that keep their capital
    # Crude or bodily senses, which Wiktionary often lists untagged after a word's everyday ones (Milch: "white semen
    # of a male fish"). Dropped when they aren't the word's first meaning; a word that means one of these keeps it.
    CRUDE = re.compile(r'\b(semen|sperm|milt|penis|vagina|vulva|clitoris|testicles?|scrotum|anus|arse|buttocks?|'
                       r'genitals?|genitalia|pubic|nipples?|intercourse|copulat\w*|ejaculat\w*|masturbat\w*|orgasm|'
                       r'erection|prostitutes?|whores?|brothel|fuck\w*|shit\w*|piss\w*|excrement|fa?eces|urin\w*|'
                       r'defecat\w*|farts?|farting|cunt|dick|cock|tits|boobs?|have sex|sexual)\b', re.I)
    OVERRIDE = {}               # word -> meanings, where Wiktionary's first sense would mislead a learner
    POS_OVERRIDE = {}           # word -> (pos, meanings), where the counts favour a rarer part of speech
    BAD_LEMMA = set()           # (word, pos) entries to ignore
    TOKEN = re.compile(r'\w+')

    # ---- hooks ----
    def entry_ok(self, word, pos):
        return ' ' not in word

    def sense_ok(self, s):
        return not set(s.get('tags', [])) & self.BAD_TAGS

    def clean_gloss(self, g):
        return g

    def gloss_ok(self, g):
        return g and not self.SKIP_GLOSS.match(g) and len(g) < 90

    def form_ok(self, word, pos, form):
        return True

    def inflect(self, e, d, forms, head):
        """fills e['forms'] (slot -> [form]) and lemma fields such as e['g'] from the entry d; forms is
        [(form, tags)] without table headers, head the headword line"""

    def prune(self, lemmas):
        """removes lemmas after reading (entries that only duplicate another)"""

    def head_start(self, key):
        """share of a shared form's count given up front to the lemma spelled that way (key = (word, pos)); function
        words get more, having no other forms to show their frequency"""
        return 0.5 if key[1] in self.FUNCTION else 0.1

    def lead(self, keys, count, lemmas):
        """the parts of speech of one spelling, the one that leads its card first"""
        return sorted(keys, key=lambda k: (-count[k], self.PRIORITY.index(k[1])))

    def adjust(self, e, n):
        """the frequency count of lemma e, after counting"""
        return n

    def card_ok(self, e):
        return True

    def fields(self, e, out):
        """language fields written before the forms (g, aux…)"""
        if e['g']:
            out['g'] = e['g']

    def tail(self, e, out):
        """language fields written after the IPA"""

    def cognate_key(self, w):
        return w.lower()

    def lookup(self, form_index, t, j):
        """the word index of token t (j = its position in the sentence), -1 when unknown"""
        return form_index.get(t.lower(), form_index.get(t, -1))

    # ---- shared ----
    def gloss(self, g):
        g = re.sub(r'\s*\([^)]*\)$', '', g).strip().rstrip('.')
        while len(g) > 30 and re.search(r'\([^()]*\)', g):     # bracketed explanations, nested ones too
            g = re.sub(r'\s*\([^()]*\)', '', g).strip()
        g = g.split('(')[0].strip() if g.count('(') != g.count(')') else g
        if len(g) > 45:                                         # "to be; to have a particular identity, …" -> "to be"
            g = re.split(r';', g)[0].strip()
        return self.clean_gloss(g)

    def cognate(self, w, glosses):
        """True when the word looks like one of its English meanings (Haus/house, telefon/telephone)"""
        a = self.cognate_key(w)
        if len(a) < 3:
            return False
        for g in glosses:
            for e in re.findall(r'[a-z]+', g.lower().replace('to ', '', 1)):
                e = e.replace('k', 'c')
                if len(e) >= 3 and SequenceMatcher(None, a, e).ratio() >= 0.75:
                    return True
        return False


def first(forms, need, avoid=('rare', 'archaic', 'obsolete', 'dated', 'alternative', 'formal', 'dialectal')):
    """the first form carrying all tags in need and none in avoid"""
    for f, ft in forms:
        if need <= ft and not ft & set(avoid):
            return f
    return None


class Romance(Language):
    """Shared by languages with lower-case nouns that carry a gender in their headword (Spanish, French). With no
    capitals to separate them, a noun or adjective keeps most of a form it is spelled as against the verb that has it
    as one inflection (casa: house / he marries), and Wiktionary's order decides between a noun and an adjective
    spelled alike, which share every form (rojo: adjective, perro: noun)."""
    LEAD = {}       # word -> part of speech that leads its card regardless of counts
    GENDER = {}     # word -> gender, where the headword's is wrong or uncommon
    order = None

    def head_start(self, key):
        # an interjection spelled like a verb form (mira, sabes) is mostly the verb
        return 0.1 if key[1] in ('verb', 'intj') else 2.0 if key[1] in self.FUNCTION | {'num'} else 1.0

    def lead(self, keys, count, lemmas):
        keys = super().lead(keys, count, lemmas)
        want = self.LEAD.get(keys[0][0], 'num')
        keys = sorted(keys, key=lambda k: k[1] != want)
        pair = [k for k in keys[:2] if k[1] in ('noun', 'adj')]
        if len(pair) == 2 and keys[0][0] not in self.LEAD:
            if self.order is None:
                self.order = {k: i for i, k in enumerate(lemmas)}
            pair.sort(key=self.order.get)
            keys = pair + keys[2:]
        return keys

    def gender(self, e, d):
        """the noun's gender from its headword (m, f, mf), else from its senses' tags; plural-only nouns are marked"""
        g = (d.get('head_templates') or [{}])[0].get('args', {}).get('1', '')
        if g in ('m', 'f'):
            e['g'] = g
        elif g in ('mf', 'mfbysense', 'mfequiv'):
            e['g'] = 'mf'
        elif g in ('m-p', 'f-p'):
            e['g'], e['plonly'] = g[0], 1
        else:
            tags = [t for s in d.get('senses', []) if self.sense_ok(s) for t in s.get('tags', [])]
            e['g'] = next(({'masculine': 'm', 'feminine': 'f'}[t] for t in tags if t in ('masculine', 'feminine')), '')

    def card_ok(self, e):
        return e['pos'] != 'noun' or e['g']

    def fields(self, e, out):
        if e['g']:
            out['g'] = self.GENDER.get(e['w'], e['g'])


def read_lemmas(P):
    lemmas = {}                 # (word, pos) -> entry
    form_of = defaultdict(set)  # form as written -> {(word, pos)}
    with gzip.open(f'{DICT}/kaikki-{P.kaikki}.jsonl.gz', 'rt', encoding='utf-8') as fh:
        for line in fh:
            d = json.loads(line)
            word, pos = d.get('word', ''), d.get('pos', '')
            pos = 'det' if pos == 'article' else pos
            if pos not in P.POS or not word or not P.entry_ok(word, pos):
                continue
            senses = [s for s in d.get('senses', []) if P.sense_ok(s) and not s.get('alt_of') and not s.get('form_of')]
            glosses = []
            for s in senses:
                for g in s.get('glosses', [])[:1]:
                    g = P.gloss(g)
                    if P.gloss_ok(g) and g not in glosses:
                        glosses.append(g if P.KEEP_CASE.match(g) else g[0].lower() + g[1:])
            if not glosses:
                continue
            key = (word, pos)
            if key in P.BAD_LEMMA:
                continue
            head = (d.get('head_templates') or [{}])[0].get('expansion', '')
            forms = [(f['form'], set(f.get('tags', []))) for f in d.get('forms', []) if f.get('form')
                     and 'table-tags' not in f.get('tags', []) and 'inflection-template' not in f.get('tags', [])
                     and P.form_ok(word, pos, f['form'])]
            e = lemmas.get(key)
            if e is None:
                e = lemmas[key] = {'w': word, 'pos': pos, 'm': [], 'forms': {}, 'ipa': '', 'g': ''}
            for g in glosses:
                crude = (e['m'] or glosses)[0] != g and P.CRUDE.search(g) and not P.CRUDE.search((e['m'] or glosses)[0])
                if g not in e['m'] and len(e['m']) < 3 and not crude:
                    e['m'].append(g)
            P.inflect(e, d, forms, head)
            for fm, _ in forms:
                if ' ' not in fm:    # "steht auf": the parts belong to other words
                    form_of[fm].add(key)
            for snd in d.get('sounds', []):
                if snd.get('ipa') and not e['ipa'] and snd['ipa'].startswith('/'):
                    e['ipa'] = snd['ipa']
    P.prune(lemmas)
    for key in lemmas:
        form_of[key[0]].add(key)
    form_of = {f: {k for k in ks if k in lemmas} for f, ks in form_of.items()}
    return lemmas, form_of


def read_tatoeba(P):
    sentences = {}
    with bz2.open(f'{DICT}/{P.tatoeba}_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
        for line in fh:
            sid, _, text = line.rstrip('\n').split('\t', 2)
            sentences[sid] = text.strip()
    return sentences


def spread(P, table, src, case_aware, mid=None):
    """frequency per lemma from form counts: a form shared by several lemmas is split by how much each is used
    through its other forms, plus a head start for the lemma spelled that way (P.head_start). case_aware: forms
    are compared ignoring case; with P.NOUN_CAPS a lower-case form shared by a noun and another word is split by
    how often Tatoeba capitalizes it mid-sentence (essen / das Essen)."""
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
        if case_aware:
            keys = sorted(keys)    # set order varies between runs; sorted, the float sums are reproducible
            weight = {k: base[k] + (n * P.head_start(k) if k[0].lower() == form.lower() else 0) + 1 for k in keys}
            if P.NOUN_CAPS and form.islower() and {k[1] == 'noun' for k in keys} == {True, False}:
                cap, low = mid[form[:1].upper() + form[1:]], mid[form]
                c = (cap + 0.1) / (cap + low + 0.2)
                weight = {k: w * (c if k[1] == 'noun' else 1 - c) for k, w in weight.items()}
        else:
            weight = {k: base[k] + (n * P.head_start(k) if k[0] == form else 0) + 1 for k in keys}
        total = sum(weight.values())
        for k in keys:
            out[k] += n * weight[k] / total
    return out


def frequency(P, lemmas, form_of, freq, tat_text):
    if not P.MIX_TATOEBA:
        count = spread(P, form_of, freq, False)
    else:
        # Subtitles are real speech but lower case and lean to crime drama; Tatoeba is everyday sentences and keeps
        # capitals. Half of each, as shares of their totals.
        lower_of = defaultdict(set)
        for f, ks in form_of.items():
            lower_of[f.lower()] |= ks
        tat, mid = Counter(), Counter()
        for text in tat_text.values():
            for j, m in enumerate(P.TOKEN.finditer(text)):
                t = m.group(0)
                inside = j and re.match(r'[\w,]', text[:m.start()].rstrip()[-1:] or ' ')    # not first, nor after a quote or colon
                tat[t if inside else (t if t in form_of and not t.lower() in form_of else t.lower())] += 1
                if inside:
                    mid[t] += 1
        sub, tt = spread(P, lower_of, freq, True, mid), spread(P, form_of, tat, True, mid)
        ns, nt = sum(sub.values()), sum(tt.values())
        count = Counter({k: sub[k] / ns + tt[k] / nt for k in sorted(set(sub) | set(tt))})
    for key in count:
        count[key] = P.adjust(lemmas[key], count[key])
    return count


def build(P):
    out_dir = os.path.abspath(f'{HERE}/../LanguageDesk/app/{P.code}')
    os.makedirs(out_dir, exist_ok=True)
    freq = {}
    for line in open(f'{DICT}/{P.code}_50k.txt', encoding='utf-8'):
        w, n = line.split()
        freq[w] = int(n)

    print('reading Wiktionary…')
    lemmas, form_of = read_lemmas(P)
    print('reading Tatoeba…')
    tat_text = read_tatoeba(P)
    count = frequency(P, lemmas, form_of, freq, tat_text)

    # one card per spelling: the most frequent part of speech leads, others' meanings follow
    by_word = defaultdict(list)
    for k in count:
        by_word[k[0]].append(k)
    cards = []
    for word, keys in by_word.items():
        keys = P.lead(keys, count, lemmas)
        lead = lemmas[keys[0]]
        others = [lemmas[k] for k in keys[1:] if count[k] > count[keys[0]] * 0.25 and k[1] != keys[0][1]][:2]
        cards.append((sum(count[k] for k in keys), lead, others))
    cards.sort(key=lambda c: -c[0])
    cards = [c for c in cards if P.card_ok(c[1])][:P.KEEP]

    words = []
    for i, (n, e, others) in enumerate(cards):
        level = next(l for cut, l in P.LEVELS if i < cut)
        out = {'w': e['w'], 'pos': e['pos'], 'm': P.OVERRIDE.get(e['w'], e['m']), 'l': level, 'i': i}
        if e['w'] in P.POS_OVERRIDE:
            out['pos'], out['m'] = P.POS_OVERRIDE[e['w']]
        P.fields(e, out)
        if e['forms']:
            out['f'] = e['forms']
        if e['ipa']:
            out['ipa'] = e['ipa']
        P.tail(e, out)
        if others:
            out['also'] = [{'pos': o['pos'], 'm': o['m'][:2], **({'g': o['g']} if o['g'] else {})} for o in others]
        if P.cognate(e['w'], e['m']):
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

    sentences = sentence_list(P, words, form_index, tat_text)
    print(len(sentences), 'sentences', Counter(s['l'] for s in sentences))
    for w in words:
        w['ex'] = -1
    for si, s in enumerate(sentences):
        for _, _, x in s['k']:
            if x >= 0 and words[x]['ex'] < 0:
                words[x]['ex'] = si

    data = {'words': words, 'sentences': sentences, 'levels': [l for _, l in P.LEVELS], 'cuts': [c for c, _ in P.LEVELS],
            'forms': {f: x for f, x in form_index.items() if f != words[x]['w']}}
    with open(f'{out_dir}/data.js', 'w', encoding='utf-8') as fh:
        fh.write('LD.data(' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ');\n')
    print('wrote', out_dir, os.path.getsize(f'{out_dir}/data.js') // 1024, 'KB')


def sentence_list(P, words, form_index, tat_text):
    text_of = {sid: t for sid, t in tat_text.items() if 2 <= len(P.TOKEN.findall(t)) <= 12}
    links = defaultdict(list)
    with bz2.open(f'{DICT}/{P.tatoeba}-eng_links.tsv.bz2', 'rt', encoding='utf-8') as fh:
        for line in fh:
            a, b = line.split()[:2]
            if a in text_of:
                links[a].append(b)
    need = {b for bs in links.values() for b in bs}
    eng = {}
    with bz2.open(f'{DICT}/eng_sentences.tsv.bz2', 'rt', encoding='utf-8') as fh:
        for line in fh:
            sid, _, text = line.rstrip('\n').split('\t', 2)
            if sid in need:
                eng[sid] = text
    LV = {l: i for i, (_, l) in enumerate(P.LEVELS)}
    found, seen = [], set()
    for sid, text in text_of.items():
        en = [eng[b] for b in links.get(sid, []) if b in eng]
        if not en or text in seen:
            continue
        toks, unknown = [], 0
        for j, m in enumerate(P.TOKEN.finditer(text)):
            t = m.group(0)
            x = P.lookup(form_index, t, j)
            if x < 0 and t[0].isupper() and j > 0:
                x = -2   # a name
            if x == -1:
                unknown += 1
            toks.append([m.start(), m.end(), x])
        if unknown > 1 or sum(1 for t in toks if t[2] >= 0) < 2:
            continue
        seen.add(text)
        top = max(t[2] for t in toks if t[2] >= 0)    # the rarest word, whose level the sentence takes
        found.append((top, {'n': text, 'e': min(en, key=len), 'k': toks, 'l': LV[words[top]['l']], 'sid': int(sid)}))
    if P.PER_WORD is None:
        sentences = [s for _, s in found]
    else:
        by_top = defaultdict(list)
        for top, s in found:
            by_top[top].append(s)
        sentences = []
        for lst in by_top.values():
            # Tatoeba's older sentences (low ids) are the most reviewed; prefer 4–9 words
            lst.sort(key=lambda s: (abs(len(s['k']) - 6) > 3, s['sid']))
            sentences += lst[:P.PER_WORD]
    for s in sentences:
        del s['sid']
    sentences.sort(key=lambda s: (s['l'], len(s['n'])))
    return sentences
