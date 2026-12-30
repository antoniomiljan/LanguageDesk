#!/usr/bin/env python3
# Builds the real-voice test set (real/cases.json + real/audio/*.wav) from recordings of real people:
#   Chinese words  — Lingua Libre on Wikimedia Commons (many speakers), tones from CC-CEDICT
#   Chinese sentences — Tatoeba audio
#   Norwegian words — Wiktionary's Nb-*.ogg files on Commons, kept if they're in the 8,000 most used words
# Only for testing on this PC; nothing here is shipped in the kit.
import urllib.error, bz2, gzip, json, os, random, re, subprocess, sys, time, urllib.parse, urllib.request
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
REAL = os.path.join(HERE, 'real')
DICT = os.path.join(HERE, '..', 'dict')
AUDIO = os.path.join(REAL, 'audio')
UA = {'User-Agent': 'languagedesk-mictest/0.1 (local testing script)'}
random.seed(7)
os.makedirs(AUDIO, exist_ok=True)


def get(url, tries=8):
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


def api(**params):
    params.update(format='json')
    return json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(params)))


def commons_url(title):
    import hashlib
    name = title[5:].replace(' ', '_')
    h = hashlib.md5(name.encode('utf-8')).hexdigest()
    return f'https://upload.wikimedia.org/wikipedia/commons/{h[0]}/{h[:2]}/{urllib.parse.quote(name)}'


def to_wav(data, out, ext):
    tmp = out + '.src' + ext
    open(tmp, 'wb').write(data)
    subprocess.run(['ffmpeg', '-nostdin', '-loglevel', 'error', '-y', '-i', tmp, '-af',
                    'adelay=400:all=1,apad=pad_dur=2.5,aresample=48000', '-ac', '1', out], check=True)
    os.remove(tmp)


def fetch(url, name, ext):
    out = os.path.join(AUDIO, name + '.wav')
    if not os.path.exists(out):
        to_wav(get(url), out, ext)
        time.sleep(6 if 'wikimedia' in url else 0.3)
    return out


# ---------- CC-CEDICT: tones per simplified word (only words with one reading, no neutral tone) ----------
readings = defaultdict(set)
with gzip.open(os.path.join(DICT, 'cedict.txt.gz'), 'rt', encoding='utf-8') as f:
    for line in f:
        m = re.match(r'(\S+) (\S+) \[([^\]]+)\]', line)
        if m:
            readings[m.group(2)].add(m.group(3).lower())


def tones_of(word):
    r = readings.get(word)
    if not r or len(r) != 1:
        return None
    syl = next(iter(r)).split()
    if len(syl) != len(word):
        return None
    t = [int(s[-1]) if s[-1].isdigit() else 5 for s in syl]
    return None if 5 in t else t


T2S = json.load(open(os.path.join(HERE, '..', 'whisper-extra/LanguageDesk/app/models/t2s.json'), encoding='utf-8'))
cases = {'tones': [], 'speech': []}

# ---------- Chinese sentences from Tatoeba ----------
rows = defaultdict(list)
for line in open(os.path.join(REAL, 'tatoeba-cmn.tsv'), encoding='utf-8'):
    sid, text, aid, spk, *_ = line.rstrip('\n').split('\t') + ['']
    text = ''.join(T2S.get(c, c) for c in text)   # some are written in traditional characters
    if 4 <= len(re.sub(r'[，。！？、\s]', '', text)) <= 12:
        rows[spk].append((aid, text))
for spk, items in rows.items():
    random.shuffle(items)
    for sid, text in items[:12]:
        name = 'tt-' + sid
        try:
            fetch(f'https://tatoeba.org/audio/download/{sid}', name, '.mp3')
        except Exception as e:
            print('skip', sid, e, file=sys.stderr); continue
        cases['speech'].append({'file': name, 'lang': 'zh', 'say': text, 'speaker': spk, 'target': text, 'expect': True})
    print('zh sentences', spk, min(12, len(items)), flush=True)

# ---------- Chinese words from Lingua Libre ----------
titles = open(os.path.join(REAL, 'cmn-titles.txt'), encoding='utf-8').read().split('\n')
by_speaker = defaultdict(list)
for t in titles:
    m = re.match(r'File:LL-Q9192 \(cmn\)-(.+)-([^-]+)\.wav$', t)
    if m and 1 <= len(m.group(2)) <= 2 and tones_of(m.group(2)):
        by_speaker[m.group(1)].append((t, m.group(2)))
for spk, items in sorted(by_speaker.items()):
    random.shuffle(items)
    for t, word in items[:8]:
        name = 'll-' + re.sub(r'\W', '_', spk) + '-' + word
        try:
            fetch(commons_url(t), name, '.wav')
        except Exception as e:
            print('skip', t, e, file=sys.stderr); continue
        target = tones_of(word)
        cases['tones'].append({'file': name, 'say': word, 'speaker': spk, 'target': target, 'expect': True})
        # the same recording against a wrong target: one syllable's tone changed — must be rejected
        i = random.randrange(len(target))
        wrong = target[:]
        wrong[i] = random.choice([x for x in (1, 2, 3, 4) if x != target[i] and not (target[i] == 3 and x == 2)])
        cases['tones'].append({'file': name, 'say': word, 'speaker': spk, 'target': wrong, 'expect': False,
                               'note': f'wrong target {"".join(map(str, wrong))}'})
        if len(word) <= 2:
            cases['speech'].append({'file': name, 'lang': 'zh', 'say': word, 'speaker': spk, 'target': word, 'expect': True})
    print('zh words', spk, min(8, len(items)), flush=True)

# ---------- Norwegian words from Wiktionary (Nb-*.ogg) ----------
common = []
for line in open(os.path.join(DICT, 'no_50k.txt'), encoding='utf-8'):
    common.append(line.split()[0])
    if len(common) >= 8000:
        break
common = set(common)
nb, off = [], 0
while True:
    r = api(action='query', list='search', srsearch='intitle:/^Nb-/', srnamespace=6, srlimit=500, sroffset=off)
    nb += [s['title'] for s in r['query']['search']]
    if 'continue' not in r:
        break
    off = r['continue']['sroffset']
    time.sleep(2)
words = {}
for t in nb:
    m = re.match(r'File:Nb-([^.0-9]+?)\d?\.ogg$', t)
    if m and m.group(1).lower() in common and m.group(1).lower() not in words:
        words[m.group(1).lower()] = t
picked = random.sample(sorted(words), min(30, len(words)))
for w in picked:
    name = 'nb-' + w
    try:
        fetch(commons_url(words[w]), name, '.ogg')
    except Exception as e:
        print('skip', w, e, file=sys.stderr); continue
    cases['speech'].append({'file': name, 'lang': 'no', 'say': w, 'speaker': 'wiktionary', 'target': w, 'expect': True})
print('no words', len(picked), 'of', len(words), flush=True)

# A few deliberately wrong answers for speech: a recording checked against another word
zh = [c for c in cases['speech'] if c['lang'] == 'zh' and len(c['say']) <= 2]
no = [c for c in cases['speech'] if c['lang'] == 'no']
for pool in (zh, no):
    for c in random.sample(pool, min(10, len(pool))):
        other = random.choice([x for x in pool if x['say'] != c['say']])
        cases['speech'].append({**c, 'target': other['say'], 'expect': False, 'note': f'checked against {other["say"]}'})

json.dump(cases, open(os.path.join(REAL, 'cases.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(cases['tones']), 'tone cases,', len(cases['speech']), 'speech cases')
