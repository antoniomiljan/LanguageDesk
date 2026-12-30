#!/usr/bin/env python3
# More Lingua Libre word recordings for tuning the word check (real/cases-words-ja.json): short words weighted,
# none already in cases-ja.json. Each case is tagged set "tune" or "hold" (held back to check the tuning).
import json, os, random, re, sys
sys.argv = sys.argv[:1]
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'fetch-real-ja.py'), encoding='utf-8').read()
exec(src.split('# ---------- words: Lingua Libre')[0].split("words = json.loads")[0])
random.seed(23)
words = json.loads(subprocess.run(['node', '-e', '''
global.LD={data:d=>console.log(JSON.stringify(d.words.map(w=>({s:w.s,r:w.r,alt:w.alt,l:w.l}))))};
require(process.argv[1])''', os.path.join(APP, 'ja/data.js')], capture_output=True, text=True, check=True).stdout)
by_form = {}
for w in words:
    for f in [w['s']] + (w.get('alt') or []):
        by_form.setdefault(f, w)
old = {c['file'] for c in json.load(open(os.path.join(REAL, 'cases-ja.json'), encoding='utf-8'))['speech']}
titles = open(os.path.join(REAL, 'jpn-titles.txt'), encoding='utf-8').read().split('\n')
by_speaker = defaultdict(list)
for t in titles:
    m = re.match(r'File:LL-Q\d+ \(jpn\)-(.+)-([^-]+)\.wav$', t)
    if m and m.group(2) in by_form:
        by_speaker[m.group(1)].append((t, m.group(2)))
quota = {'Fukujinzuke': 100, 'CKali': 25, '葵心': 25, 'Zsrtrgh': 25, 'I JethroBT': 25}
out_path = os.path.join(REAL, 'cases-words-ja.json')
cases = json.load(open(out_path, encoding='utf-8')) if os.path.exists(out_path) else []
have = {c['file'] for c in cases}
for spk, n in quota.items():
    items = by_speaker[spk][:]
    random.shuffle(items)
    short = [x for x in items if len(by_form[x[1]]['r']) <= 2]
    rest = [x for x in items if len(by_form[x[1]]['r']) > 2]
    pick = short[:n // 2] + rest[:n - min(len(short), n // 2)]
    for i, (t, form) in enumerate(pick):
        w = by_form[form]
        name = 'llja-' + re.sub(r'\W', '_', spk) + '-' + __import__('hashlib').md5(form.encode()).hexdigest()[:8]
        if name in old or name in have:
            continue
        try:
            fetch(commons_url(t), name, '.wav')
        except Exception as e:
            print('skip', t, e, file=sys.stderr); continue
        cases.append({'file': name, 'say': form, 'speaker': spk, 'target': w['s'], 'reading': w['r'], 'expect': True,
                      'set': 'tune' if random.random() < 0.5 else 'hold'})
        have.add(name)
        json.dump(cases, open(out_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    print('words', spk, len(pick), flush=True)
