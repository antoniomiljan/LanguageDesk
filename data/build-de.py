#!/usr/bin/env python3
"""Builds LanguageDesk/app/de/data.js from the sources in data/dict/ (pipeline: data/alpha.py).

  kaikki-German.jsonl.gz      German entries of English Wiktionary (kaikki.org / wiktextract, CC BY-SA), cut down to the
                              fields used here: meanings, gender, noun/verb/adjective forms, IPA
  de_50k.txt                  OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords)
  deu_sentences, deu-eng_links, eng_sentences   Tatoeba (CC BY): example, reading and listening sentences

The subtitle list is lower case, so frequency also draws on Tatoeba, whose capitals tell nouns from other words.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from alpha import Language, build, first  # noqa: E402


class German(Language):
    code, kaikki, tatoeba = 'de', 'German', 'deu'
    # about the sizes of the Goethe-Institut word lists (A1 ~650, A2 ~1,300, B1 ~2,400 words)
    LEVELS = [(600, 'A1'), (1300, 'A2'), (2600, 'B1'), (5000, 'B2'), (8000, 'C1')]
    PER_WORD = 8          # enough variety without a 20 MB file
    MIX_TATOEBA = True
    NOUN_CAPS = True
    BAD_TAGS = Language.BAD_TAGS | {'Austria', 'Switzerland', 'Swiss', 'Austrian', 'regional', 'Southern-Germany',
                                    'Northern-Germany', 'nonce-word'}
    SKIP_GLOSS = re.compile(r'^(alternative|obsolete|archaic|plural of|inflection of|abbreviation|initialism|synonym of|'
                            r'imperative|past|present|simple past|neuter|masculine|feminine|singular|comparative|'
                            r'superlative|genitive|dative|accusative|nominative|misspelling|clipping|nominalization|used |'
                            r'gerund|passive|form of|compound|contraction|.*superseded by|first-person|second-person|'
                            r'third-person|participle|diminutive of|female equivalent|the (letter|name of the))', re.I)
    KEEP_CASE = re.compile(r'(I|January|February|March|April|May|June|July|August|September|October|November|December|'
                           r'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Easter|God|English|German)\b')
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
    POS_OVERRIDE = {'nur': ('adv', ['only, just']), 'noch': ('adv', ['still; yet', 'another, more (noch ein)']),
                    'so': ('adv', ['so, like this', 'such']), 'da': ('adv', ['there; here', 'then']),
                    'wie': ('adv', ['how', 'like, as']), 'wann': ('adv', ['when (questions)']), 'dann': ('adv', ['then']),
                    'auch': ('adv', ['also, too']), 'aber': ('conj', ['but']), 'als': ('conj', ['than; as', 'when (once, in the past)'])}
    BAD_LEMMA = {('lass', 'adj'), ('Lee', 'noun')}    # rare words spelled like common ones
    BAD_FORMS = {'Maria'}                             # plural of Mare (lunar plain), not the name
    TOKEN = re.compile(r"[A-Za-zÄÖÜäöüß]+(?:-[A-Za-zÄÖÜäöüß]+)?")

    def entry_ok(self, word, pos):
        if ' ' in word or word.isupper() and len(word) > 1:
            return False
        if word[0].isupper() and pos not in ('noun', 'pron'):
            return False
        return pos != 'noun' or word[0].isupper()

    def sense_ok(self, s):
        # "also neuter, rare" qualifies the gender, not the meaning (Herz)
        tags = set(s.get('tags', []))
        return not (tags - ({'rare'} if 'also' in tags else set())) & self.BAD_TAGS

    def clean_gloss(self, g):
        """card-sized: no [with dative] notes, no "causative of stehen:" lead-ins, at most three synonyms"""
        g = re.sub(r'\[[^\]]*\]\s*', '', g).strip()
        g = re.sub(r'^(causative of \w+|reciprocal pronoun [^:]*|[^:]{0,30} pronoun[^:]*):\s*', '', g)
        g = re.sub(r'(;\s*)?(specific uses include|or|e\.g\.[^,]*)?:?\s*$', '', g).strip(' ,;:')
        parts = [x.strip() for x in g.split(',')]
        if len(g) > 40 and len(parts) > 3:
            g = ', '.join(parts[:3])
        return g

    def gloss_ok(self, g):
        return super().gloss_ok(g) and not re.search(r'corresponding to|only used in|^providing ', g)

    def form_ok(self, word, pos, form):
        return pos != 'noun' or form[0] == word[0] and form not in self.BAD_FORMS

    def inflect(self, e, d, forms, head):
        f, word, pos = e['forms'], e['w'], e['pos']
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

    def prune(self, lemmas):
        # possessives are determiners; their -er pronoun entries (meiner) only duplicate them
        for x in ('mein', 'dein', 'sein', 'ihr', 'Ihr', 'unser', 'euer', 'kein', 'ein'):
            if (x, 'det') in lemmas or (x, 'pron') in lemmas:
                lemmas.pop((x + 'er', 'pron'), None)
        for key in [k for k in lemmas if k[1] == 'noun' and len(k[0]) < 2]:
            del lemmas[key]

    def adjust(self, e, n):
        # separable verbs are mostly split in speech (steht … auf), and the split forms count for stehen
        return n * 2.5 if e['pos'] == 'verb' and e.get('sep') else n

    def card_ok(self, e):
        return e['pos'] != 'noun' or e['g']

    def fields(self, e, out):
        for k in ('g', 'aux', 'sep', 'weak', 'weakv'):
            if e.get(k):
                out[k] = e[k]

    def cognate_key(self, w):
        a = w.lower().replace('ä', 'a').replace('ö', 'o').replace('ü', 'u').replace('ß', 'ss').replace('k', 'c').replace('z', 'c')
        return re.sub(r'(en|n)$', '', a) if len(a) > 4 else a

    def lookup(self, form_index, t, j):
        # capitals are meaningful except on the first word (Essen / essen)
        x = form_index.get(t, -1) if j else form_index.get(t, form_index.get(t.lower(), -1))
        if x < 0 and j == 0 and t.lower() in form_index:
            x = form_index[t.lower()]
        return x


if __name__ == '__main__':
    build(German())
