#!/usr/bin/env python3
# Real-voice test set for an alphabet desk (real/cases-<lang>.json + real/audio/*.wav), only for testing on this PC:
#   words     — Lingua Libre on Wikimedia Commons, kept if they're in the desk's word list (words 300–5,000: A2–B2)
#   sentences — Tatoeba audio of sentences the desk has, a few per speaker
# Speakers are split in two: "tune" (margins are chosen on these) and "hold" (they only confirm).
# Wrong cases are made by the rig (run-de.mjs, run-alpha.mjs): another word, a word one letter away, another
# sentence, one word swapped. Tatoeba's sentences_with_audio.csv goes in real/ first.
#   python3 fetch-real-alpha.py de|es|fr
import bz2, hashlib, json, os, random, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
REAL = os.path.join(HERE, 'real')
AUDIO = os.path.join(REAL, 'audio')
DICT = os.path.join(HERE, '../../data/dict')
APP = os.path.join(HERE, '../../LanguageDesk/app')
UA = {'User-Agent': 'languagedesk-mictest/0.1 (local testing script)'}
random.seed(13)
os.makedirs(AUDIO, exist_ok=True)
PER_SPEAKER, SPEAKERS, SEN_SPEAKERS, PER_SEN_SPEAKER = 14, 18, 12, 6
# Lingua Libre files are named LL-<Wikidata id of the language> (<ISO 639-3>)-<speaker>-<word>.wav
LANGS = {'de': ('Q188', 'deu'), 'es': ('Q1321', 'spa'), 'fr': ('Q150', 'fra')}
LANG = sys.argv[1] if len(sys.argv) > 1 else 'de'
QID, ISO = LANGS[LANG]


def get(url, tries=10):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (403, 404) or i == tries - 1:
                raise
            wait = int(e.headers.get('Retry-After') or 0) or (60 if e.code == 429 else 5 * (i + 1))
            print(f'  {e.code}, waiting {wait}s', flush=True)
            time.sleep(wait)
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(5 * (i + 1))


def commons_url(title):
    name = title[5:].replace(' ', '_')
    h = hashlib.md5(name.encode('utf-8')).hexdigest()
    return f'https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(name)}'


def fetch(url, name, ext):
    out = os.path.join(AUDIO, name + '.wav')
    # OFFLINE=1: only what is downloaded so far; OFFLINE=commons: Tatoeba is still fetched
    if not os.path.exists(out) and os.environ.get('OFFLINE') and (os.environ['OFFLINE'] != 'commons' or 'wikimedia' in url):
        raise FileNotFoundError(name)
    if not os.path.exists(out):
        tmp = out + '.src' + ext
        open(tmp, 'wb').write(get(url))
        subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', tmp, '-af',
                        'adelay=400:all=1,apad=pad_dur=2.5,aresample=48000', '-ac', '1', out], check=True)
        os.remove(tmp)
        time.sleep(4 if 'wikimedia' in url else 0.5)
    return out


def half(spk):
    return 'tune' if int(hashlib.md5(spk.encode()).hexdigest(), 16) % 2 == 0 else 'hold'


data = json.loads(subprocess.run(['node', '-e', '''
global.LD={data:d=>console.log(JSON.stringify({w:d.words.map(w=>({w:w.w,i:w.i,pos:w.pos,g:w.g})),s:d.sentences.map(s=>s.n)}))};
require(process.argv[1])''', os.path.join(APP, f'{LANG}/data.js')], capture_output=True, text=True, check=True, env={**os.environ}).stdout)
words = {w['w']: w for w in data['w']}
desk_sentences = set(data['s'])
cases = []

# ---------- words: Lingua Libre ----------
tf = os.path.join(REAL, f'{ISO}-titles.txt')
if not os.path.exists(tf):
    titles, cont = [], {}
    while True:
        p = dict(action='query', list='categorymembers', cmtitle=f'Category:Lingua Libre pronunciation-{ISO}', cmtype='file',
                 cmlimit=500, format='json', **cont)
        r = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p)))
        titles += [m['title'] for m in r['query']['categorymembers']]
        print('titles', len(titles), flush=True)
        if 'continue' not in r:
            break
        cont = {'cmcontinue': r['continue']['cmcontinue']}
        time.sleep(1)
    open(tf, 'w', encoding='utf-8').write('\n'.join(titles))
titles = open(tf, encoding='utf-8').read().split('\n')
by_speaker = defaultdict(list)
for t in titles:
    m = re.match(rf'File:LL-{QID} \({ISO}\)-(.+)-([^-]+)\.wav$', t)
    if m and m.group(2) in words and 300 <= words[m.group(2)]['i'] < 5000:
        by_speaker[m.group(1)].append((t, m.group(2)))
spk = sorted(by_speaker, key=lambda s: -len(by_speaker[s]))
print('lingua libre speakers with desk words:', len(spk), {s: len(by_speaker[s]) for s in spk[:30]}, flush=True)
for s in [x for x in spk if len(by_speaker[x]) >= 6][:SPEAKERS]:
    items = by_speaker[s]
    random.shuffle(items)
    for t, word in items[:PER_SPEAKER]:
        name = f'll{LANG}-' + re.sub(r'\W', '_', s) + '-' + hashlib.md5(word.encode()).hexdigest()[:8]
        try:
            fetch(commons_url(t), name, '.wav')
        except Exception as e:
            print('skip', t, e, file=sys.stderr); continue
        cases.append({'file': name, 'lang': LANG, 'say': word, 'speaker': s, 'target': word, 'expect': True, 'set': half(s)})
    print(LANG, 'words', s, half(s), min(PER_SPEAKER, len(items)), flush=True)

# ---------- sentences: Tatoeba ----------
mine = {}
for line in bz2.open(os.path.join(DICT, f'{ISO}_sentences.tsv.bz2'), 'rt', encoding='utf-8'):
    i, _, t = line.rstrip('\n').split('\t', 2)
    if t.strip() in desk_sentences and 3 <= len(t.split()) <= 9:
        mine[i] = t.strip()
rows = defaultdict(list)
for line in open(os.path.join(REAL, 'sentences_with_audio.csv'), encoding='utf-8'):
    sid, aid, s, *_ = line.rstrip('\n').split('\t') + ['', '']
    if sid in mine and s:
        rows[s].append((aid, mine[sid]))
for s, items in sorted(rows.items(), key=lambda x: -len(x[1]))[:SEN_SPEAKERS]:
    random.shuffle(items)
    for aid, text in items[:PER_SEN_SPEAKER]:
        name = f'tt{LANG}-' + aid
        try:
            fetch(f'https://tatoeba.org/audio/download/{aid}', name, '.mp3')
        except Exception as e:
            print('skip', aid, e, file=sys.stderr); continue
        cases.append({'file': name, 'lang': LANG, 'say': text, 'speaker': s, 'target': text, 'sentence': True, 'expect': True, 'set': half(s)})
    print(LANG, 'sentences', s, half(s), min(PER_SEN_SPEAKER, len(items)), flush=True)

json.dump(cases, open(os.path.join(REAL, f'cases-{LANG}.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(cases), 'recordings:', sum(not c.get('sentence') for c in cases), 'words,', sum(bool(c.get('sentence')) for c in cases), 'sentences')
