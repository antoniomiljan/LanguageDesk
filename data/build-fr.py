#!/usr/bin/env python3
"""Builds LanguageDesk/app/fr/data.js from the sources in data/dict/ (pipeline: data/alpha.py).

  kaikki-French.jsonl.gz      French entries of English Wiktionary (kaikki.org / wiktextract, CC BY-SA), cut down to the
                              fields used here: meanings, gender, noun/verb/adjective forms, IPA
  fr_50k.txt                  OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords)
  fra_sentences, fra-eng_links, eng_sentences   Tatoeba (CC BY): example, reading and listening sentences

Senses tagged for a single country or region other than France are left out. Elided words (l', j', qu') are
tokens of their own and count as the full word (le, je, que).
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from alpha import Romance, build, first  # noqa: E402

PERSONS = [{'first-person', 'singular'}, {'second-person', 'singular'}, {'third-person', 'singular'},
           {'first-person', 'plural'}, {'second-person', 'plural'}, {'third-person', 'plural'}]
TENSES = {'pres': {'indicative', 'present'}, 'impf': {'indicative', 'imperfect'}, 'fut': {'indicative', 'future'},
          'cond': {'conditional'}, 'subj': {'subjunctive', 'present'}}
AVOID = ('rare', 'archaic', 'obsolete', 'dated', 'formal', 'historic', 'multiword-construction')
LETTERS = 'A-Za-zÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸàâæçéèêëîïôœùûüÿ'
ELIDED = {"l'": 'le', "j'": 'je', "c'": 'ce', "qu'": 'que', "n'": 'ne', "d'": 'de', "s'": 'se', "m'": 'me', "t'": 'te',
          "jusqu'": 'jusque', "lorsqu'": 'lorsque', "puisqu'": 'puisque', "quoiqu'": 'quoique'}
# the h is "aspirated": no l' and no liaison before it (le haricot, les | héros). Wiktionary's IPA doesn't mark it.
H_ASPIRE = {'hache', 'haine', 'haïr', 'hall', 'hamac', 'hamburger', 'hameau', 'hamster', 'hanche', 'handicap', 'hangar',
            'hanter', 'harceler', 'hardi', 'hareng', 'haricot', 'harpe', 'hasard', 'hâte', 'hausse', 'haut', 'hauteur',
            'hérisson', 'héros', 'hibou', 'hiérarchie', 'hockey', 'homard', 'honte', 'honteux', 'hors', 'hublot', 'huit',
            'huitième', 'hurler', 'hutte', 'hollandais', 'hongrois', 'housse', 'heurter', 'hisser', 'hocher', 'halte',
            'hachis', 'handball', 'haleter', 'hanneton', 'harnais', 'hargne', 'haie', 'haillon', 'halle', 'hasarder', 'hérisser'}


class French(Romance):
    code, kaikki, tatoeba = 'fr', 'French', 'fra'
    # close to the German bands; no official French list gives word counts per level
    LEVELS = [(600, 'A1'), (1300, 'A2'), (2500, 'B1'), (5000, 'B2'), (8000, 'C1')]
    PER_WORD = 8
    MIX_TATOEBA = True
    SKIP_GLOSS = re.compile(r'^(alternative|obsolete|archaic|plural of|feminine of|masculine of|inflection of|'
                            r'abbreviation|initialism|synonym of|diminutive|superlative of|female equivalent|'
                            r'misspelling|clipping|form of|contraction|eye dialect|elided form|.*superseded by|'
                            r'the (letter|name of the))', re.I)
    KEEP_CASE = re.compile(r'(I|January|February|March|April|May|June|July|August|September|October|November|December|'
                           r'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Easter|God|English|French|TV)\b')
    OVERRIDE = {'de': ['of; from', 'some (de l’eau)'], 'pas': ['not (ne… pas)', 'step'], 'la': ['the (feminine)', 'her, it (object)'],
                'le': ['the (masculine)', 'him, it (object)'], 'que': ['that; which; what', 'than'], 'vous': ['you (several people, or polite)'],
                'nous': ['we; us'], 'du': ['some (du pain); of the'], 'en': ['in; to', 'some, of it (j’en veux)'],
                'se': ['oneself, himself, herself, themselves'], 'plus': ['more; most', 'no more (ne… plus)'], 'là': ['there; here'],
                'ce': ['it, this, that (c’est = it is)'], 'fois': ['time (une fois = once)'], 'fait': ['fact (en fait = in fact)'],
                'seul': ['alone', 'only; single'], 'accord': ['agreement (d’accord = OK)'], 'argent': ['money', 'silver'],
                'parce': ['because (parce que)'], 'près': ['near (près de)'], 'mieux': ['better'], 'chambre': ['bedroom; room'],
                'fête': ['party; celebration', 'holiday'], 'suite': ['continuation (tout de suite = right away)', 'result'],
                'voler': ['to fly', 'to steal'], 'changer': ['to change'], 'importer': ['to matter (n’importe = no matter)', 'to import'],
                'essayer': ['to try'], 'sentir': ['to feel', 'to smell'], 'tenir': ['to hold', 'to keep'],
                'rendre': ['to give back', 'to make (rendre heureux)'], 'pays': ['country'], 'ouais': ['yeah'],
                'falloir': ['to be necessary (il faut = one must)'], 'plaire': ['to please (s’il vous plaît = please)'], 'vie': ['life'],
                'prier': ['to pray', 'to beg (je vous en prie = you’re welcome)'], 'poser': ['to put down', 'to ask (a question)'],
                'bureau': ['desk', 'office'], 'assez': ['enough', 'quite, fairly'], 'peine': ['trouble (pas la peine = not worth it)', 'sorrow; punishment'],
                'œil': ['eye'], 'dieu': ['god'], 'juste': ['just, fair', 'just, exactly'], 'que': ['that; which; what', 'than'],
                'droit': ['right (a right)', 'law', 'straight'], 'me': ['me; to me; myself'], 'te': ['you; to you (informal)'],
                'dès': ['from; as soon as (dès que)'], 'cheveu': ['a hair (les cheveux = hair)'], 'travers': ['à travers = through'],
                'tour': ['turn; tour', 'tower (la tour)'], 'rapport': ['report', 'relationship'], 'prix': ['price', 'prize'],
                'attraper': ['to catch'], 'amoureux': ['in love'], 'génial': ['great, brilliant'], 'dépêcher': ['to hurry (se dépêcher)'],
                'roman': ['novel'], 'élever': ['to raise; to bring up'], 'causer': ['to cause', 'to chat'],
                'enfuir': ['to run away (s’enfuir)'], 'propos': ['about (à propos de)', 'remark'], 'compte': ['account', 'count'],
                'mademoiselle': ['miss']}
    POS_OVERRIDE = {'un': ('det', ['a, an; one']), 'non': ('adv', ['no; not']), 'comme': ('adv', ['like, as', 'how (comme c’est beau)']),
                    'aussi': ('adv', ['also, too', 'as (aussi… que)']), 'merci': ('intj', ['thank you']), 'puis': ('adv', ['then']),
                    'salut': ('intj', ['hi; bye']), 'bonjour': ('intj', ['hello; good morning']), 'voilà': ('adv', ['there is; there you go']),
                    'voici': ('adv', ['here is, here are']), 'moins': ('adv', ['less; minus']),
                    'bienvenue': ('intj', ['welcome'])}
    BAD_LEMMA = {('est', 'adj'), ('est', 'noun'), ('une', 'noun'), ('bonne', 'noun'), ('belle', 'noun'), ('première', 'noun'),
                 ('vu', 'prep'), ('quelle', 'adj'), ('dit', 'verb'), ('côté', 'prep'), ('genre', 'adv'), ('fini', 'noun'),
                 ('trouvé', 'adj'), ('donné', 'adj'), ('as', 'noun'), ('oki', 'intj'), ('kabyle', 'adj'), ('coucher', 'noun'),
                 ('ci', 'adv'), ('dan', 'noun'), ('minuter', 'verb'), ('connaitre', 'verb'), ('reçu', 'adj'), ('parti', 'adj'),
                 ('grosse', 'noun'), ('disparu', 'noun'), ('passe', 'noun')}
    GENDER = {'tour': 'm'}
    LEAD = {'meilleur': 'adj', 'premier': 'adj', 'droit': 'noun', 'sujet': 'noun', 'vert': 'adj', 'japonais': 'adj',
            'allemand': 'adj', 'rapide': 'adj', 'roman': 'noun', 'voisin': 'noun', 'normal': 'adj'}
    TOKEN = re.compile(rf"aujourd['’]hui|[{LETTERS}]+['’]?")

    def entry_ok(self, word, pos):
        return (' ' not in word and not word.endswith(("'", '’')) and (len(word) > 1 or word in 'aày') and (not word[0].isupper() or pos == 'pron')
                and not word.isupper())

    def sense_ok(self, s):
        tags = set(s.get('tags', []))
        if tags & self.BAD_TAGS:
            return False
        places = {t for t in tags if t[:1].isupper() and t not in ('Internet',)}
        return not places or 'France' in places

    def form_ok(self, word, pos, form):
        return bool(re.fullmatch(rf"[{LETTERS}'’ -]+", form))

    def clean_gloss(self, g):
        g = re.sub(r'\[[^\]]*\]\s*', '', g).strip()
        g = re.sub(r'^(said of [^:]*|of [^:]{0,20}):\s*', '', g)
        g = re.sub(r'^(a|an) (?=\w)', '', g)
        g = re.sub(r';?\s*female equivalent of \w+$', '', g).strip(' ;,')
        parts = [x.strip() for x in g.split(';')]
        g = '; '.join(parts[:2]) if len(g) > 30 and len(parts) > 2 else g
        # long definitions keep their first clause (eau: "water, a liquid that is transparent, …")
        return g.split(', a ')[0] if len(g) > 60 else g

    def gloss_ok(self, g):
        return super().gloss_ok(g) and not re.search(r'^(first|second|third)-person|^(plural|singular) of|^audio\b', g)

    def inflect(self, e, d, forms, head):
        f, pos = e['forms'], e['pos']
        if pos == 'noun' and not e['g']:
            self.gender(e, d)
            pl = first(forms, {'plural'}, AVOID + ('alternative',))
            if pl and not e.get('plonly'):
                f['pl'] = [pl]
            fem = first(forms, {'feminine'}, AVOID + ('alternative',))
            if fem and fem != e['w'] and e['g'] == 'm':
                f['fem'] = [fem]
        elif pos == 'verb' and 'pres' not in f:
            for slot, need in TENSES.items():
                row = [first(forms, need | p, AVOID) or '' for p in PERSONS]
                if any(row):
                    f[slot] = row
            part = next((fm for fm, ft in forms if ft == {'participle', 'past'}), None)
            if part:
                f['part'] = [part]
            # Wiktionary also marks a few verbs with être that take it only as reflexives (s'allumer)
            if e['w'] not in ('allumer', 'déguiser', 'paralyser') and any(
                    x.get('form', '').startswith('être + ') and 'infinitive' in x.get('tags', []) for x in d.get('forms', [])):
                e['aux'] = 'être'
        elif pos == 'adj' and not f:
            fs = first(forms, {'feminine'}, AVOID + ('plural',))
            mp = first(forms, {'masculine', 'plural'}, AVOID) or first(forms, {'plural'}, AVOID)
            fp = first(forms, {'feminine', 'plural'}, AVOID)
            mv = first(forms, {'before-vowel'}, AVOID)
            if fs and fs != e['w']:
                f['fs'] = [fs]
            if mp:
                f['mp'] = [mp]
            if fp and fp != mp:
                f['fp'] = [fp]
            if mv:
                f['mv'] = [mv]

    def fields(self, e, out):
        super().fields(e, out)
        if e.get('aux'):
            out['aux'] = e['aux']
        if e['w'] in H_ASPIRE:
            out['ha'] = 1

    def cognate_key(self, w):
        a = w.lower().translate(str.maketrans('àâçéèêëîïôùûü', 'aaceeeeiiouuu')).replace('k', 'c')
        return re.sub(r'(er|ir|re|e)$', '', a) if len(a) > 4 else a

    def lookup(self, form_index, t, j):
        t = t.replace('’', "'")
        t = ELIDED.get(t.lower(), t)
        x = form_index.get(t, -1)
        return x if x >= 0 or j else form_index.get(t.lower(), -1)


if __name__ == '__main__':
    build(French())
