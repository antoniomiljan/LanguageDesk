#!/usr/bin/env python3
"""Builds LanguageDesk/app/es/data.js from the sources in data/dict/ (pipeline: data/alpha.py).

  kaikki-Spanish.jsonl.gz     Spanish entries of English Wiktionary (kaikki.org / wiktextract, CC BY-SA), cut down to the
                              fields used here: meanings, gender, noun/verb/adjective forms, IPA
  es_50k.txt                  OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords)
  spa_sentences, spa-eng_links, eng_sentences   Tatoeba (CC BY): example, reading and listening sentences

Senses tagged for a single country or region are left out; Spain, Latin America and Mexico are kept.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from alpha import Language, build, first  # noqa: E402

PERSONS = [{'first-person', 'singular'}, {'second-person', 'singular'}, {'third-person', 'singular'},
           {'first-person', 'plural'}, {'second-person', 'plural'}, {'third-person', 'plural'}]
TENSES = {'pres': {'indicative', 'present'}, 'pret': {'indicative', 'preterite'}, 'impf': {'indicative', 'imperfect'},
          'fut': {'indicative', 'future'}, 'subj': {'subjunctive', 'present'}}
AVOID = ('rare', 'archaic', 'obsolete', 'dated', 'vos-form', 'formal')
WIDE = {'Spain', 'Latin-America', 'Mexico'}


class Spanish(Language):
    code, kaikki, tatoeba = 'es', 'Spanish', 'spa'
    # close to the German bands; no official Spanish list gives word counts per level
    LEVELS = [(600, 'A1'), (1300, 'A2'), (2500, 'B1'), (5000, 'B2'), (8000, 'C1')]
    PER_WORD = 8
    MIX_TATOEBA = True
    SKIP_GLOSS = re.compile(r'^(alternative|obsolete|archaic|plural of|feminine of|masculine of|inflection of|'
                            r'abbreviation|initialism|synonym of|apocopic|augmentative|diminutive|superlative of|'
                            r'female equivalent|misspelling|clipping|form of|compound|contraction|eye dialect|'
                            r'.*superseded by|the (letter|name of the)|senses relating)', re.I)
    KEEP_CASE = re.compile(r'(I|January|February|March|April|May|June|July|August|September|October|November|December|'
                           r'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Easter|God|English|Spanish)\b')
    OVERRIDE = {'ser': ['to be (what something is)'], 'estar': ['to be (where, how something is now)'], 'haber': ['to have (auxiliary); there is (hay)'],
                'tener': ['to have'], 'yo': ['I'], 'tú': ['you (one person, informal)'], 'usted': ['you (polite)'],
                'vosotros': ['you (several people, informal; Spain)'], 'ustedes': ['you (several people)'], 'él': ['he'], 'ella': ['she'],
                'lo': ['it; him (object)', 'the (lo bueno = the good thing)'], 'la': ['the (feminine)', 'her; it (object)'],
                'el': ['the (masculine)'], 'que': ['that; which; who', 'than'], 'de': ['of; from'], 'a': ['to; at'], 'en': ['in; on; at'],
                'se': ['oneself, himself, herself, themselves', 'each other'], 'por': ['by; through; because of', 'for (in exchange)'],
                'para': ['for; in order to'], 'con': ['with'], 'no': ['no; not'], 'sí': ['yes'], 'si': ['if; whether'],
                'qué': ['what', 'how (¡qué bonito!)'], 'muy': ['very'], 'ya': ['already; now', 'any more (ya no)'],
                'bien': ['well; fine'], 'aquí': ['here'], 'hay': ['there is, there are'], 'vale': ['OK (Spain)'],
                'bueno': ['good', 'well… (bueno, …)'], 'gracias': ['thank you'], 'hola': ['hello'],
                'policía': ['police', 'police officer'], 'me': ['me; to me; myself'], 'te': ['you; to you (informal)', 'yourself'],
                'los': ['the (masculine plural)', 'them (masculine)'], 'las': ['the (feminine plural)', 'them (feminine)'],
                'esto': ['this (thing)'], 'gustar': ['to please (me gusta = I like it)'], 'venir': ['to come'],
                'otro': ['other; another'], 'sus': ['his, her, its, their', 'your (polite)'], 'esperar': ['to wait (for)', 'to hope', 'to expect'],
                'deber': ['must, should', 'to owe'], 'encontrar': ['to find', 'to meet'], 'callar': ['to be quiet', 'to silence'],
                'fácil': ['easy'], 'fuerte': ['strong', 'loud', 'hard'], 'clase': ['class; lesson', 'kind, type'], 'chica': ['girl'],
                'probar': ['to try; to taste', 'to prove'], 'siquiera': ['even (ni siquiera = not even)'], 'tan': ['so; as (tan… como)'],
                'llamar': ['to call', 'to be called (llamarse)'], 'contar': ['to count', 'to tell'], 'ganar': ['to win', 'to earn'],
                'tratar': ['to try (tratar de)', 'to treat', 'to be about (se trata de)'], 'mí': ['me (after a preposition)'],
                'señora': ['lady; Mrs; madam'], 'ni': ['nor; not even'], 'genial': ['great, brilliant'], 'próximo': ['next', 'near'],
                'capaz': ['capable, able', 'maybe (Latin America)'], 'noticia': ['piece of news (las noticias = the news)'],
                'pena': ['sorrow; pity (¡qué pena! = what a shame)', 'punishment, sentence'], 'extraño': ['strange', 'foreign'],
                'raro': ['strange, odd', 'rare'], 'dedo': ['finger; toe'], 'cámara': ['camera', 'chamber'],
                'tienda': ['shop, store', 'tent'], 'acaso': ['perhaps; by any chance'], 'parir': ['to give birth']}
    POS_OVERRIDE = {'vale': ('intj', ['OK (Spain)']), 'adiós': ('intj', ['goodbye']), 'ahora': ('adv', ['now']), 'ya': ('adv', ['already; now', 'any more (ya no)']),
                    'luego': ('adv', ['later; then', 'so, therefore']), 'como': ('adv', ['as, like; how']), 'más': ('adv', ['more; most']), 'cuando': ('conj', ['when']),
                    'pero': ('conj', ['but']), 'porque': ('conj', ['because']), 'donde': ('adv', ['where'])}
    order = None
    TOKEN = re.compile(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+")

    BAD_LEMMA = {('mi', 'noun'), ('yo', 'noun'), ('tu', 'noun'), ('si', 'noun'), ('huevar', 'verb'), ('noche', 'adv'),
                 ('verdad', 'intj'), ('vamos', 'intj'), ('puede', 'intj'), ('he', 'adv'), ('les', 'det'), ('be', 'noun'),
                 ('he', 'noun'), ('ox', 'intj'), ('tipo', 'pron'), ('primera', 'noun'), ('gracias', 'noun'),
                 ('tipo', 'particle'), ('mira', 'noun'), ('pasa', 'noun'), ('mala', 'noun'), ('son', 'noun'), ('veces', 'pron'),
                 ('maría', 'noun'), ('Padre', 'pron'), ('elle', 'pron'), ('tuya', 'noun'), ('había', 'verb'), ('hope', 'verb'),
                 ('adir', 'verb'), ('carajo', 'noun'), ('alta', 'noun'), ('nueva', 'noun'), ('través', 'noun'), ('cuántas', 'pron')}
    GENDER = {'calor': 'm', 'color': 'm', 'mar': 'm', 'arte': 'm', 'azúcar': 'm', 'final': 'm'}
    LEAD = {'café': 'noun', 'chico': 'noun', 'par': 'noun', 'negro': 'adj', 'normal': 'adj', 'computador': 'noun', 'naranja': 'noun'}

    def entry_ok(self, word, pos):
        return ' ' not in word and (len(word) > 1 or word in 'aeouy') and (not word[0].isupper() or pos == 'pron') and not word.isupper()

    def sense_ok(self, s):
        tags = set(s.get('tags', []))
        if tags & self.BAD_TAGS:
            return False
        places = {t for t in tags if t[:1].isupper() and t not in ('Internet',)}
        return not places or bool(places & WIDE)

    def clean_gloss(self, g):
        g = re.sub(r'\[[^\]]*\]\s*', '', g).strip()
        g = re.sub(r'^(said of [^:]*|of [^:]{0,20}):\s*', '', g)
        g = re.sub(r';?\s*female equivalent of \w+$', '', g).strip(' ;,')
        parts = [x.strip() for x in g.split(';')]
        return '; '.join(parts[:2]) if len(g) > 30 and len(parts) > 2 else g

    def head_start(self, key):
        # no capitals to separate them, so a noun or adjective keeps most of the form it is spelled as against the
        # verb that has it as one inflection (casa: house / he marries; trabajo: work / I work)
        # an interjection spelled like a verb form (mira, sabes) is mostly the verb
        return 0.1 if key[1] in ('verb', 'intj') else 2.0 if key[1] in self.FUNCTION | {'num'} else 1.0

    def lead(self, keys, count, lemmas):
        # a noun and an adjective spelled alike share every form, so their counts can't separate them; Wiktionary
        # lists the main use first (rojo: adjective, perro: noun)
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

    def gloss_ok(self, g):
        return super().gloss_ok(g) and not re.search(r'^(first|second|third)-person|^(plural|singular) of', g)

    def inflect(self, e, d, forms, head):
        f, pos = e['forms'], e['pos']
        if pos == 'noun' and not e['g']:
            args = (d.get('head_templates') or [{}])[0].get('args', {})
            g = args.get('1', '')
            if g in ('m', 'f'):
                e['g'] = g
            elif g in ('mf', 'mfbysense', 'mfequiv'):
                e['g'] = 'mf'
            elif g in ('m-p', 'f-p'):
                e['g'], e['plonly'] = g[0], 1
            else:
                tags = [t for s in d.get('senses', []) if self.sense_ok(s) for t in s.get('tags', [])]
                e['g'] = next(({'masculine': 'm', 'feminine': 'f'}[t] for t in tags if t in ('masculine', 'feminine')), '')
            pl = first(forms, {'plural'}, AVOID + ('alternative',))
            if pl and not e.get('plonly'):
                f['pl'] = [pl]
            fem = first(forms, {'feminine'}, AVOID + ('alternative',))
            if fem and e['g'] == 'm':
                f['fem'] = [fem]
        elif pos == 'verb' and 'pres' not in f:
            for slot, need in TENSES.items():
                row = [first(forms, need | p, AVOID) or '' for p in PERSONS]
                if any(row):
                    f[slot] = row
            part = next((fm for fm, ft in forms if ft == {'participle', 'past'}), None)
            ger = first(forms, {'gerund'}, AVOID)
            if part:
                f['part'] = [part]
            if ger:
                f['ger'] = [ger]
        elif pos == 'adj' and not f:
            fs = first(forms, {'feminine'}, AVOID + ('plural',))
            pl = first(forms, {'masculine', 'plural'}, AVOID) or first(forms, {'plural'}, AVOID)
            fp = first(forms, {'feminine', 'plural'}, AVOID)
            if fs and fs != e['w']:
                f['fs'] = [fs]
            if pl:
                f['mp'] = [pl]
            if fp and fp != pl:
                f['fp'] = [fp]

    def card_ok(self, e):
        return e['pos'] != 'noun' or e['g']

    def fields(self, e, out):
        if e['g']:
            out['g'] = self.GENDER.get(e['w'], e['g'])

    def cognate_key(self, w):
        a = w.lower().translate(str.maketrans('áéíóúüñ', 'aeiouun')).replace('k', 'c')
        return re.sub(r'(ar|er|ir|o|a)$', '', a) if len(a) > 4 else a

    def lookup(self, form_index, t, j):
        x = form_index.get(t, -1)
        return x if x >= 0 or j else form_index.get(t.lower(), -1)


if __name__ == '__main__':
    build(Spanish())
