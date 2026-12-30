#!/usr/bin/env python3
# Japanese real-voice test set (real/cases-ja.json + real/audio/*.wav), only for testing on this PC:
#   words     — Lingua Libre on Wikimedia Commons, kept if they're in the desk's word list
#   sentences — Tatoeba audio, a few per speaker (the CVjpn* speakers are Common Voice volunteers)
# Wrong cases: a recording checked against another word, against a word one sound away, or another sentence.
import bz2, json, os, random, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import util
HERE = os.path.dirname(os.path.abspath(__file__))
REAL = os.path.join(HERE, 'real')
AUDIO = os.path.join(REAL, 'audio')
DICT = os.path.join(HERE, '../../data/dict')
APP = os.path.join(HERE, '../../LanguageDesk/app')
UA = {'User-Agent': 'languagedesk-mictest/0.1 (local testing script)'}
random.seed(11)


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
    import hashlib
    name = title[5:].replace(' ', '_')
    h = hashlib.md5(name.encode('utf-8')).hexdigest()
    return f'https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(name)}'


def fetch(url, name, ext):
    out = os.path.join(AUDIO, name + '.wav')
    if not os.path.exists(out) and os.environ.get('OFFLINE'):
        raise FileNotFoundError(name)   # OFFLINE=1: a case list from what is downloaded so far
    if not os.path.exists(out):
        tmp = out + '.src' + ext
        open(tmp, 'wb').write(get(url))
        subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', tmp, '-af',
                        'adelay=400:all=1,apad=pad_dur=2.5,aresample=48000', '-ac', '1', out], check=True)
        os.remove(tmp)
        time.sleep(20 if 'wikimedia' in url else 0.3)
    return out


words = json.loads(subprocess.run(['node', '-e', '''
global.LD={data:d=>console.log(JSON.stringify(d.words.map(w=>({s:w.s,r:w.r,alt:w.alt,l:w.l,uk:w.uk}))))};
require(process.argv[1])''', os.path.join(APP, 'ja/data.js')], capture_output=True, text=True, check=True).stdout)
by_form = {}
for w in words:
    for f in [w['s'], w['r']] + (w.get('alt') or []):
        by_form.setdefault(f, w)

cases = {'speech': []}

# ---------- sentences: Tatoeba ----------
jpn = {}
for line in bz2.open(os.path.join(DICT, 'jpn_sentences.tsv.bz2'), 'rt', encoding='utf-8'):
    i, _, t = line.rstrip('\n').split('\t')
    jpn[i] = t
rows = defaultdict(list)
for line in open(os.path.join(REAL, 'sentences_with_audio.csv'), encoding='utf-8'):
    sid, aid, spk, *_ = line.rstrip('\n').split('\t') + ['', '']
    t = jpn.get(sid)
    if t and 4 <= len(re.sub(r'[、。！？\s]', '', t)) <= 16 and not re.search(r'[A-Za-z0-9０-９]', t):
        rows[spk].append((aid, t))
for spk, items in sorted(rows.items(), key=lambda x: -len(x[1]))[:14]:
    random.shuffle(items)
    for aid, text in items[:8]:
        name = 'ttja-' + aid
        try:
            fetch(f'https://tatoeba.org/audio/download/{aid}', name, '.mp3')
        except Exception as e:
            print('skip', aid, e, file=sys.stderr); continue
        cases['speech'].append({'file': name, 'lang': 'ja', 'say': text, 'speaker': spk, 'target': text, 'sentence': True, 'expect': True})
    print('ja sentences', spk, min(8, len(items)), flush=True)

# ---------- words: Lingua Libre ----------
tf = os.path.join(REAL, 'jpn-titles.txt')
if not os.path.exists(tf):
    titles, cont = [], {}
    while True:
        p = dict(action='query', list='categorymembers', cmtitle='Category:Lingua Libre pronunciation-jpn', cmtype='file',
                 cmlimit=500, format='json', **cont)
        r = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(p)))
        titles += [m['title'] for m in r['query']['categorymembers']]
        if 'continue' not in r:
            break
        cont = {'cmcontinue': r['continue']['cmcontinue']}
        time.sleep(3)
    open(tf, 'w', encoding='utf-8').write('\n'.join(titles))
titles = open(tf, encoding='utf-8').read().split('\n')
by_speaker = defaultdict(list)
for t in titles:
    m = re.match(r'File:LL-Q\d+ \(jpn\)-(.+)-([^-]+)\.wav$', t)
    if m and m.group(2) in by_form:
        by_speaker[m.group(1)].append((t, m.group(2)))
print('lingua libre speakers with desk words:', {k: len(v) for k, v in by_speaker.items()}, flush=True)
for spk, items in sorted(by_speaker.items()):
    random.shuffle(items)
    # prefer words with kanji: that's where spelling and sound part ways
    items.sort(key=lambda x: not re.search(r'[\u4e00-\u9fff]', x[1]))
    for t, form in items[:15]:
        w = by_form[form]
        name = 'llja-' + re.sub(r'\W', '_', spk) + '-' + __import__('hashlib').md5(form.encode()).hexdigest()[:8]
        try:
            fetch(commons_url(t), name, '.wav')
        except Exception as e:
            print('skip', t, e, file=sys.stderr); continue
        cases['speech'].append({'file': name, 'lang': 'ja', 'say': form, 'speaker': spk, 'target': w['s'], 'reading': w['r'], 'expect': True})
    print('ja words', spk, min(15, len(items)), flush=True)

# ---------- wrong targets ----------
wc = [c for c in cases['speech'] if not c.get('sentence')]
sc = [c for c in cases['speech'] if c.get('sentence')]
for c in random.sample(wc, min(15, len(wc))):
    o = random.choice([x for x in wc if x['reading'] != c['reading']])
    cases['speech'].append({**c, 'target': o['target'], 'reading': o['reading'], 'expect': False, 'note': f'checked against {o["target"]}'})
# one sound away: same length, one kana different (はし vs はち) — the hard case for a lenient check
by_len = defaultdict(list)
for w in words:
    by_len[len(w['r'])].append(w)
near = 0
for c in random.sample(wc, len(wc)):
    r = c['reading']
    cands = [w for w in by_len[len(r)] if w['r'] != r and sum(a != b for a, b in zip(w['r'], r)) == 1 and w['l'] <= 3]
    if cands and near < 15:
        o = random.choice(cands)
        cases['speech'].append({**c, 'target': o['s'], 'reading': o['r'], 'expect': False, 'note': f'one sound off: {o["s"]} {o["r"]}'})
        near += 1
for c in random.sample(sc, min(12, len(sc))):
    o = random.choice([x for x in sc if x['target'] != c['target']])
    cases['speech'].append({**c, 'target': o['target'], 'expect': False, 'note': 'another sentence'})

# one word swapped (先生です said, 学生です expected): the case a sentence hint could let through
kanji_words = [w for w in words if re.fullmatch(r'[\u4e00-\u9fff]{2}', w['s']) and w['l'] <= 3]
swapped = 0
for c in random.sample(sc, len(sc)):
    hits = [w['s'] for w in kanji_words if w['s'] in c['target']]
    if hits and swapped < 25:
        old = hits[0]
        new = random.choice([w for w in kanji_words if w['s'] != old and w['r'][:1] != next(x['r'] for x in kanji_words if x['s'] == old)[:1]])
        cases['speech'].append({**c, 'target': c['target'].replace(old, new['s'], 1), 'expect': False, 'note': f'one word swapped: {old} → {new["s"]}'})
        swapped += 1
json.dump(cases, open(os.path.join(REAL, 'cases-ja.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(cases['speech']), 'cases:', sum(c['expect'] for c in cases['speech']), 'right,', sum(not c['expect'] for c in cases['speech']), 'wrong')
