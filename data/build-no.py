#!/usr/bin/env python3
"""Builds LanguageDesk/app/no/data.js from the sources in data/dict/ (pipeline: data/alpha.py).

  kaikki-NorwegianBokmal.jsonl.gz   Norwegian Bokmål entries of English Wiktionary (kaikki.org / wiktextract, CC BY-SA):
                                    meanings, gender, noun/verb/adjective forms, IPA with pitch accent
  no_50k.txt                        OpenSubtitles 2018 frequencies (hermitdave/FrequencyWords)
  nob_sentences, nob-eng_links, eng_sentences   Tatoeba (CC BY): example, reading and listening sentences
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from alpha import Language, build  # noqa: E402


class Norwegian(Language):
    code, kaikki, tatoeba = 'no', 'NorwegianBokmal', 'nob'
    LEVELS = [(500, 'A1'), (1200, 'A2'), (2500, 'B1'), (5000, 'B2'), (8000, 'C1')]
    BAD_TAGS = Language.BAD_TAGS | {'Nynorsk'}
    SKIP_GLOSS = re.compile(r'^(alternative|obsolete|archaic|plural of|inflection of|abbreviation|initialism|synonym of|'
                            r'definite|indefinite|imperative|past|present|simple past|neuter|masculine|feminine|'
                            r'singular|comparative|superlative|genitive|misspelling|clipping|nominalization|used |'
                            r'gerund|passive|form of|compound|contraction|form removed|.*superseded by|'
                            r'the (vowel|consonant|letter|name of the)|the name of the letter)', re.I)
    OVERRIDE = {'være': ['to be'], 'ha': ['to have'], 'men': ['but'], 'bare': ['only, just', 'if only'], 'jeg': ['I'], 'hele': ['the whole, all of'],
                'du': ['you (one person)'], 'dere': ['you (several people)'], 'det': ['it; that', 'there (det er = there is)'],
                'den': ['it; that (en/ei words)'], 'å': ['to (before a verb: å spise = to eat)', 'oh'],
                'bli': ['to become; to stay'], 'vare': ['to last', 'ta vare på = take care of'], 'ut': ['out'],
                'få': ['to get; to be allowed to', 'few'], 'så': ['so; then', 'saw (past of se)']}
    TOKEN = re.compile(r"[A-Za-zÆØÅæøåéèêóòôü]+(?:-[A-Za-zÆØÅæøå]+)?")

    def entry_ok(self, word, pos):
        return ' ' not in word and (not word[0].isupper() or pos == 'pron')

    def inflect(self, e, d, forms, head):
        if e['pos'] == 'noun' and not e['g']:
            tags = {t for s in d.get('senses', []) for t in s.get('tags', [])}
            e['g'] = 'f' if 'feminine' in tags else 'm' if 'masculine' in tags else 'n' if 'neuter' in tags else ''
        for form, ft in forms:
            if ' ' in form:
                continue
            slot = None
            if e['pos'] == 'noun':
                slot = ('ds' if {'definite', 'singular'} <= ft else 'ip' if {'indefinite', 'plural'} <= ft
                        else 'dp' if {'definite', 'plural'} <= ft else None)
            elif e['pos'] == 'verb':
                slot = ('pres' if ft == {'present'} else 'past' if ft == {'past'} else
                        'perf' if ft == {'participle', 'past'} else 'imp' if ft == {'imperative'} else None)
            elif e['pos'] == 'adj':
                slot = ('n' if {'neuter', 'singular'} <= ft else 'pl' if {'definite', 'plural'} <= ft or 'plural' in ft
                        else 'comp' if ft == {'comparative'} else 'sup' if {'indefinite', 'superlative'} <= ft else None)
            if slot:
                e['forms'].setdefault(slot, [])
                if form not in e['forms'][slot]:
                    e['forms'][slot].append(form)

    def tail(self, e, out):
        acc = 2 if '²' in e['ipa'] else 1 if '¹' in e['ipa'] else 0    # word melody (tonal accent 1 or 2)
        if acc:
            out['acc'] = acc

    def cognate_key(self, w):
        return w.lower().replace('æ', 'ae').replace('ø', 'o').replace('å', 'a').replace('k', 'c')


if __name__ == '__main__':
    build(Norwegian())
