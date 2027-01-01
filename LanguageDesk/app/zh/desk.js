// Chinese desk. The method, beginner to fluent:
//  1. Sounds first: the four tones, tone pairs (tones change in context) and pinyin spelling traps — heard,
//     identified, typed and said into the microphone with a pitch trace. Tone drills stay in the mix afterwards.
//  2. Words in HSK 3.0 order (bands 1 → 7-9, ~11,000 words), each a set of skills scheduled separately with FSRS:
//     listen (sound → meaning), read (characters → pinyin with tones), recall (meaning → say it), and writing for
//     the characters of the first three bands. Characters are taught through their components (meaning + sound parts).
//  3. Grammar patterns arrive with their band and are drilled by rebuilding real sentences (word order is the grammar).
//  4. Graded input: reading, listening and shadowing use only sentences made of words already met (at most one new).
'use strict';
(async () => {
  const { h, $, shuffle, pick, sleep } = LD;
  const S = LD.load('zh');
  LD.offerPractice('write');
  S.notes.lessons = S.notes.lessons || {};
  S.notes.toneHist = S.notes.toneHist || [];
  S.notes.cod = S.notes.cod || {};
  S.notes.grammar = S.notes.grammar || {};
  const BAND_NO = ['', '1', '2', '3', '4', '5', '6', '7–9'];
  const BANDS = BAND_NO.map((n, b) => (b === 0 ? LD.t('desk.tab.sounds') : LD.t(b === 7 ? 'zh.bands' : 'zh.band', { n })));
  const CODE = 'zh-CN';

  const ui = LD.frame({
    title: `LanguageDesk · ${LD.t('lang.zh')}`, native: '中文', code: CODE, theme: 'zh', wallpaper: '../wallpapers/chinese.jpg',
    modes: [
      { id: 'study', label: `学 ${LD.t('desk.mode.study')}`, hint: LD.t('zh.hint.study') },
      { id: 'tones', label: `声调 ${LD.t('zh.mode.tones')}`, hint: LD.t('zh.hint.tones') },
      { id: 'read', label: `读 ${LD.t('desk.mode.read')}`, hint: LD.t('zh.hint.read') },
      { id: 'listen', label: `听 ${LD.t('desk.mode.listen')}`, hint: LD.t('zh.hint.listen') },
      { id: 'speak', label: `说 ${LD.t('desk.mode.speak')}`, hint: LD.t('zh.hint.speak') },
      { id: 'write', label: `写 ${LD.t('desk.mode.write')}`, hint: LD.t('zh.hint.write') },
    ],
  });
  ui.stage.append(h('div', { class: 'notice' }, h('h2', {}, '加载中…'), h('p', {}, LD.t('desk.loading', { n: '11,000' }))));
  const D = await LD.dataReady;
  const W = D.words, C = D.chars, SEN = D.sentences, SY = D.syllables;

  // ---------- spoken answers are compared by sound (also run on recordings by tests/speech/run.mjs) ----------
  // SOUND-MATCH-START
  // A recognizer writes what it hears as characters, and Chinese has many characters per sound (她/他 tā,
  // 教室/教师 jiàoshì, 食物/十五 shíwù). So both sides become toneless pinyin, syllable by syllable: HSK words
  // give the reading in context (行 in 银行 is háng), single characters their readings, digits are read out.
  // Anything unknown is compared as the character itself.
  function soundIndex(words, chars) {
    const bare = (p) => p.toLowerCase().replace(/[üǖǘǚǜ]|u:/g, 'v').normalize('NFD').replace(/[\u0300-\u036f]|\d/g, '');
    const byWord = new Map(), byChar = new Map();
    const addChar = (c, p) => { if (!byChar.has(c)) byChar.set(c, new Set()); byChar.get(c).add(bare(p)); };
    for (const w of words) {
      if (!w.n) continue;
      const syl = w.n.split(' ');
      if (syl.length !== w.s.length) continue;
      if (w.s.length > 1) byWord.set(w.s, syl.map((p) => new Set([bare(p)])));
      else addChar(w.s, syl[0]);
    }
    for (const [c, d] of Object.entries(chars)) for (const p of d.p || []) addChar(c, p);
    return { byWord, byChar };
  }
  const DIGIT = '零一二三四五六七八九';
  function readNumber(n) {
    if (n.length > 4) return [...n].map((d) => DIGIT[d]).join('');
    let v = Number(n), out = '';
    if (v === 0) return '零';
    [[1000, '千'], [100, '百'], [10, '十']].forEach(([u, ch]) => {
      const d = Math.floor(v / u); v %= u;
      if (d) out += (d === 1 && u === 10 && !out ? '' : DIGIT[d]) + ch; else if (out && v && !out.endsWith('零')) out += '零';
    });
    return out + (v ? DIGIT[v] : '');
  }
  // text → [Set of possible syllables] per character (punctuation dropped)
  function toSounds(text, idx) {
    const t = text.replace(/\d+/g, readNumber).replace(/[^\p{Script=Han}a-zA-Z]/gu, '');
    const out = [];
    for (let i = 0; i < t.length;) {
      let n = Math.min(4, t.length - i);
      for (; n > 1 && !idx.byWord.has(t.slice(i, i + n)); n--);
      if (n > 1) { out.push(...idx.byWord.get(t.slice(i, i + n))); i += n; continue; }
      out.push(idx.byChar.get(t[i]) || new Set([t[i]]));
      i++;
    }
    return out;
  }
  const same = (a, b) => [...a].some((x) => b.has(x));
  // How much of the target was said: { score 0..1, hit: [true/false per target character] } (longest common run)
  function soundMatch(heard, target, idx) {
    const a = toSounds(heard, idx), b = toSounds(target, idx);
    const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = 1; i <= a.length; i++)
      for (let j = 1; j <= b.length; j++)
        dp[i][j] = same(a[i - 1], b[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    const hit = new Array(b.length).fill(false);
    for (let i = a.length, j = b.length; i && j;) {
      if (same(a[i - 1], b[j - 1]) && dp[i][j] === dp[i - 1][j - 1] + 1) { hit[j - 1] = true; i--; j--; }
      else if (dp[i - 1][j] >= dp[i][j - 1]) i--; else j--;
    }
    return { score: b.length ? dp[a.length][b.length] / b.length : 0, hit };
  }
  // Was the whole word said, in one piece, somewhere in what was heard?
  function soundHas(heard, word, idx) {
    const a = toSounds(heard, idx), b = toSounds(word, idx);
    for (let i = 0; i + b.length <= a.length; i++) if (b.every((x, j) => same(a[i + j], x))) return true;
    return false;
  }
  // SOUND-MATCH-END
  const SOUNDS = soundIndex(W, C);

  // ---------- pinyin ----------
  const MARKS = { ā: 'a1', á: 'a2', ǎ: 'a3', à: 'a4', ē: 'e1', é: 'e2', ě: 'e3', è: 'e4', ī: 'i1', í: 'i2', ǐ: 'i3', ì: 'i4',
    ō: 'o1', ó: 'o2', ǒ: 'o3', ò: 'o4', ū: 'u1', ú: 'u2', ǔ: 'u3', ù: 'u4', ǖ: 'v1', ǘ: 'v2', ǚ: 'v3', ǜ: 'v4' };
  const syls = (n) => n.split(' ');
  const tonesOf = (n) => syls(n).map((s) => +(s.match(/\d$/) || [5])[0]);
  const lettersOf = (n) => syls(n).map((s) => s.replace(/\d$/, '')).join('');
  const toneMark = (syl) => {
    const m = syl.match(/^([a-zv]+)(\d)$/);
    if (!m) return syl;
    let [, s, t] = m; t = +t; s = s.replace(/v/g, 'ü');
    if (t === 5) return s;
    const V = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
    const at = /a|e/.test(s) ? s.search(/a|e/) : s.includes('ou') ? s.indexOf('o') : Math.max(...[...s].map((c, i) => (V[c] ? i : -1)));
    return at < 0 ? s : s.slice(0, at) + V[s[at]][t - 1] + s.slice(at + 1);
  };
  const pinyinHTML = (n) => syls(n).map((s) => `<span class="t${tonesOf(s)[0]}">${toneMark(s)}</span>`).join(' ');
  // Accepts "ni3hao3", "ni3 hao3", "nǐhǎo", "nǐ hǎo"; the neutral tone may be 5, 0 or nothing
  function checkPinyin(given, n) {
    let g = given.toLowerCase().replace(/ü|u:/g, 'v'), tones = [];
    g = [...g].map((c) => (MARKS[c] ? (tones.push(+MARKS[c][1]), MARKS[c][0]) : c)).join('');
    g = g.replace(/[1-50]/g, (d) => { if (d !== '5' && d !== '0') tones.push(+d); return ''; }).replace(/[^a-zv]/g, '');
    const want = tonesOf(n).filter((t) => t !== 5);
    const lettersOk = g === lettersOf(n).replace(/[^a-zv]/g, '');
    const tonesOk = tones.length === want.length && tones.every((t, i) => t === want[i]);
    if (lettersOk && tonesOk) return { ok: true };
    if (lettersOk) return { ok: false, partial: true, message: tones.length ? LD.t('zh.tonesTyped', { typed: tones.join('–'), want: want.join('–') || LD.t('zh.neutral') }) : LD.t('zh.addTones') };
    return { ok: false };
  }
  const TONE_NAME = { 1: LD.t('zh.tone1'), 2: LD.t('zh.tone2'), 3: LD.t('zh.tone3'), 4: LD.t('zh.tone4'), 5: LD.t('zh.tone5') };
  // Pitch shapes on Chao's 1–5 scale, used for the drawn guides
  const SHAPE = { 1: [5, 5], 2: [3, 5], 3: [2, 1, 1, 4], 4: [5, 1], 5: [3, 2] };
  function contour(tones, { w = 120, h = 46, cls = 'contour' } = {}) {
    const seg = w / tones.length, pts = [];
    const svg = [`<svg class="${cls}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`];
    tones.forEach((t, i) => {
      const s = SHAPE[t], x0 = i * seg + 6, x1 = (i + 1) * seg - 6;
      const p = s.map((v, j) => `${(x0 + (x1 - x0) * j / (s.length - 1)).toFixed(1)},${(h - 4 - (v - 1) / 4 * (h - 8)).toFixed(1)}`);
      svg.push(`<polyline class="t${t}" points="${p.join(' ')}"/>`);
      pts.push(p);
    });
    return svg.join('') + '</svg>';
  }

  // ---------- helpers ----------
  const wordCard = (i, skill) => LD.card(`w:${i}:${skill}`);
  const bandOf = (l) => (l >= 7 ? 7 : l);
  // words below the starting band count as known, unless a quick check found a gap (levels.js)
  let LV;
  const introduced = (i) => !!wordCard(i, 'listen') || LV.assumed(i);
  const LEVELS = ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6', 'HSK 7–9'];
  const CUTS = LEVELS.map((_, k) => { let n = 0; for (const w of W) if (bandOf(w.l) <= k + 1) n++; return n; });
  function currentBand() {
    for (let b = 1; b <= 7; b++) {
      const ws = W.filter((w) => bandOf(w.l) === b);
      const intro = ws.filter((w) => introduced(w.i)).length;
      if (intro < ws.length * 0.9) return b;
    }
    return 7;
  }
  function nextNewWord() {
    S.notes.next = Math.max(S.notes.next || 0, LV.startCut());
    while (S.notes.next < W.length && introduced(S.notes.next)) S.notes.next++;
    if (S.notes.queue && S.notes.queue.length) {
      const q = S.notes.queue.find((i) => !introduced(i));
      if (q != null) return W[q];
    }
    return W[S.notes.next];
  }
  function distractors(w, n = 3, field = (x) => x.m[0]) {
    const pool = W.filter((x) => x.i !== w.i && Math.abs(x.l - w.l) <= 1 && x.pos.split('/')[0] === w.pos.split('/')[0] && field(x) !== field(w) && x.s !== w.s);
    const near = pool.filter((x) => Math.abs(x.i - w.i) < 400);
    return shuffle(near.length >= n ? near : pool).slice(0, n);
  }
  const charsHTML = (s, n) => {
    const t = tonesOf(n);
    return [...s].map((c, i) => `<span class="t${t[i] || 5}">${c}</span>`).join('');
  };
  function sentenceHTML(sen, { pinyin = 'weak', target = -1 } = {}) {
    return sen.k.map(([tok, x, py]) => {
      const show = py && (pinyin === 'all' || (pinyin === 'weak' && (x < 0 || LD.level(wordCard(x, 'read')) < 2)));
      const cls = x === target ? 'tok hit' : x === -1 ? 'tok new' : 'tok';
      const inner = show ? [...tok].map((c, i) => `<ruby>${c}<rt>${toneMark(syls(py)[i] || '')}</rt></ruby>`).join('') : tok;
      return x === -2 ? tok : `<span class="${cls}" data-i="${x}" data-t="${tok}">${inner}</span>`;
    }).join('');
  }
  function glossOnClick(el) {
    el.addEventListener('click', (e) => {
      const t = e.target.closest('.tok');
      if (!t) return;
      document.querySelectorAll('.gloss').forEach((g) => g.remove());
      const i = +t.dataset.i;
      const w = i >= 0 ? W[i] : null;
      const tok = t.dataset.t;
      LD.say(tok, { force: true });
      const box = h('div', { class: 'gloss' }, h('b', {}, tok), ' ', w ? h('span', { html: pinyinHTML(w.n) }) : '', h('div', {}, w ? w.m.join('; ') : LD.t('zh.notInList')));
      t.append(box);
      setTimeout(() => box.remove(), 4000);
    });
  }
  function sentencesWith(pred, { maxUnknown = 1 } = {}) {
    const band = currentBand();
    const out = [];
    for (let si = 0; si < SEN.length; si++) {
      const s = SEN[si];
      if (s.l > band) break;
      if (!pred(s, si)) continue;
      let unknown = 0;
      for (const [, x] of s.k) if (x === -1 || (x >= 0 && !introduced(x))) unknown++;
      if (unknown <= maxUnknown) out.push(si);
    }
    return out;
  }
  function charBreakdown(c) {
    const d = C[c];
    if (!d) return null;
    const parts = [...(d.dc || '')].filter((p) => !'⿰⿱⿲⿳⿴⿵⿶⿷⿸⿹⿺⿻？'.includes(p));
    let why = '';
    if (d.et === 'pictophonetic' && (d.sem || d.ph)) {
      why = `${d.sem ? LD.t('zh.givesMeaning', { part: d.sem }) + (C[d.sem] ? ` (${C[d.sem].d})` : '') : ''}${d.sem && d.ph ? ', ' : ''}${d.ph ? LD.t('zh.givesSound', { part: d.ph }) + (C[d.ph] && C[d.ph].p[0] ? ` (${C[d.ph].p[0]})` : '') : ''}.`;
    } else if (d.h) why = d.h + '.';
    // a character that is a word itself is described by the word (的 = possessive, not its rare reading “aim”)
    const own = d.w >= 0 ? W[d.w] : null;
    return h('div', { class: 'char' },
      h('div', { class: 'big' }, c),
      h('div', {},
        h('div', {}, own ? h('b', { html: pinyinHTML(own.n) }) : h('b', {}, (d.p || []).join(', ')), ' ', h('span', { class: 'dim' }, own ? own.m[0] : d.d)),
        parts.length ? h('div', { class: 'parts' }, parts.map((p) => h('span', { class: 'part' }, p, h('small', {}, C[p] ? C[p].d.split(',')[0] : '')))) : null,
        why ? h('div', { class: 'why', html: why }) : null));
  }

  // ---------- the stage ----------
  let gen = 0, mode = 'study';
  function clear() { ui.stage.innerHTML = ''; LD.keys(null); document.querySelectorAll('.gloss').forEach((g) => g.remove()); }
  const card = (...kids) => { const c = h('div', { class: 'card' }, ...kids); ui.stage.append(c); return c; };
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r' && !(e.target instanceof HTMLInputElement)) { const b = ui.stage.querySelector('.speak'); if (b) b.click(); }
  });
  function done(ok) { LD.answered(ok); LD.active(); refresh(); }
  LV = LD.levels({ key: 'zh', W, labels: LEVELS, cuts: CUTS, notes: Object.fromEntries(LEVELS.map((l, k) => [l, LD.t(`hsk.${k + 1}`)])),
    show: (w) => w.s, say: (w) => LD.say(w.s), learned: (i) => !!wordCard(i, 'listen'), card, done, distractors: (w) => distractors(w),
    onStart: () => { if (mode === 'study') run('study'); else refresh(); } });
  const beginner = () => LV.startCut() === 0;

  // ---------- sounds: lessons ----------
  const LESSONS = [
    { id: 'tones', title: 'The four tones', body: () => h('div', {},
        h('p', { html: 'Every syllable has a pitch shape, and the shape changes the word: <b>mā</b> mother, <b>má</b> hemp, <b>mǎ</b> horse, <b>mà</b> to scold. Listen, then copy each one out loud.' }),
        h('div', { class: 'tonegrid' }, [1, 2, 3, 4].map((t) => h('button', { class: 'toneb', onclick: () => LD.say('妈麻马骂'[t - 1], { force: true }) },
          h('span', { html: contour([t], { w: 90, h: 50 }) }), h('b', { class: `t${t}` }, ['mā', 'má', 'mǎ', 'mà'][t - 1]), h('small', {}, `${t} · ${TONE_NAME[t]}`)))),
        h('p', { class: 'dim', html: 'Tip: say tone 1 as if singing a high note, tone 2 like a surprised “what?”, tone 3 low and creaky, tone 4 like a firm “No!”' })) },
    { id: 'pairs', title: 'Tones in pairs', body: () => h('div', {},
        h('p', { html: 'Words are mostly two syllables, and tones sound different next to each other — so the desk trains <b>pairs</b>, not single tones. Three rules change tones in speech:' }),
        h('ul', {},
          h('li', { html: '<b>3 + 3 → 2 + 3</b>: 你好 is written nǐ hǎo but said <i>ní hǎo</i>.' }),
          h('li', { html: '<b>不 bù</b> becomes <i>bú</i> before a 4th tone: 不是 <i>bú shì</i>.' }),
          h('li', { html: '<b>一 yī</b> becomes <i>yí</i> before a 4th tone and <i>yì</i> before the others: 一个 <i>yí ge</i>, 一天 <i>yì tiān</i>.' }),
          h('li', { html: 'A 3rd tone before any other tone is only the low half — no rise: 很好 <i>hěn hǎo</i> starts low.' }),
          h('li', { html: 'The <b>neutral tone</b> is short and light: 妈妈 <i>māma</i>, 你们 <i>nǐmen</i>.' })),
        h('div', { class: 'row' }, ['你好', '不是', '一个', '妈妈', '谢谢'].map((x) => h('button', { onclick: () => LD.say(x, { force: true }) }, '🔊 ', x)))) },
    { id: 'spelling', title: 'Pinyin is not English spelling', body: () => h('div', { class: 'traps' },
        h('p', {}, 'Pinyin uses Latin letters for different sounds. The ones that trip up English speakers:'),
        [['q', '七 qī', 'like “ch” in cheese, lips spread'], ['x', '西 xī', 'like “sh” with a smile'], ['j', '鸡 jī', 'like “j” in jeep, tongue down'],
          ['zh / ch / sh / r', '中 zhōng · 吃 chī · 是 shì · 热 rè', 'tongue curled back'], ['z / c', '在 zài · 菜 cài', 'z = “ds” in reads, c = “ts” in cats'],
          ['e', '喝 hē', 'like “uh”, not “eh”'], ['-i after z c s zh ch sh r', '是 shì · 字 zì', 'a buzz, not “ee”'],
          ['ü (ju, qu, xu, yu)', '去 qù · 女 nǚ', 'say “ee” with rounded lips; after j q x y the dots are dropped'],
          ['ian', '天 tiān', 'sounds like “tyen”'], ['ui / iu / un', '对 duì · 六 liù · 春 chūn', 'short for uei / iou / uen']]
          .map(([k, ex, d]) => h('div', { class: 'trap' }, h('b', {}, k), h('button', { class: 'ghost', onclick: () => LD.say(ex.split(' ')[0], { force: true }) }, '🔊 ', ex), h('span', { class: 'dim' }, d)))) },
    { id: 'speak', title: 'Say it — and see your pitch', body: () => h('div', {},
        h('p', { html: 'In the <b>声调 Tones</b> tab, “say it” draws your voice’s pitch over the target shape. Aim for the shape, not the exact height: everyone’s voice has its own range.' }),
        h('p', { class: 'dim' }, 'Allow the microphone when Edge asks. Nothing is recorded or sent anywhere for this — the pitch is measured on this PC.')) },
  ];
  const lessonsDone = () => !beginner() || LESSONS.slice(0, 3).every((l) => S.notes.lessons[l.id]);
  async function lessonTask(l) {
    const c = card(h('div', { class: 'kind' }, LD.t('zh.lessonKind')), h('div', { class: 'lesson' }, h('h2', {}, l.title), l.body()));
    await LD.next(c, { label: LD.t('desk.gotIt') });
    S.notes.lessons[l.id] = Date.now(); LD.save();
    // straight into a few drills on what the lesson showed
    if (l.id === 'tones') for (let k = 0; k < 6; k++) { clear(); await toneIdTask(); }
    if (l.id === 'pairs') for (let k = 0; k < 6; k++) { clear(); await tonePairTask(); }
    if (l.id === 'spelling') for (let k = 0; k < 5; k++) { clear(); await dictationTask(); }
  }

  // ---------- tone drills ----------
  const FULL = Object.keys(SY).map((k) => k.replace(/\d/, '')).filter((s, i, a) => a.indexOf(s) === i && [1, 2, 3, 4].every((t) => SY[s + t]));
  const PAIRS = [];
  for (const a of [1, 2, 3, 4]) for (const b of [1, 2, 3, 4, 5]) PAIRS.push(`${a}${b}`);
  const pairWords = {};
  for (const w of W) {
    if (w.l > 3 || w.s.length !== 2 || /[一不]/.test(w.s)) continue;
    const t = tonesOf(w.n);
    if (t.length !== 2 || t[0] === 5) continue;
    (pairWords[`${t[0]}${t[1]}`] = pairWords[`${t[0]}${t[1]}`] || []).push(w);
  }
  function weakest(ids) {
    // the due one, else the one with the lowest stability, else a new one
    const due = ids.filter((id) => LD.isDue(LD.card(id)));
    if (due.length) return pick(due);
    const fresh = ids.filter((id) => !LD.card(id));
    if (fresh.length) return pick(fresh);
    return ids.slice().sort((a, b) => LD.card(a).s - LD.card(b).s)[Math.random() * 3 | 0];
  }
  function toneHist(ok) { S.notes.toneHist.push(ok ? 1 : 0); if (S.notes.toneHist.length > 60) S.notes.toneHist.shift(); }
  const toneAccuracy = () => { const h2 = S.notes.toneHist.slice(-40); return h2.length ? h2.reduce((a, b) => a + b, 0) / h2.length : 0; };

  async function toneIdTask() {
    const id = weakest([1, 2, 3, 4].map((t) => `tone:${t}`));
    const t = +id.split(':')[1];
    const syl = pick(FULL.slice(0, 120));
    const [ch, gloss] = SY[syl + t];
    const c = card(h('div', { class: 'kind' }, LD.t('zh.whichTone')), h('div', { class: 'prompt' }, LD.speakBtn(ch)), h('div', { class: 'sub' }, LD.t('zh.pickShape', { syl })));
    LD.say(ch, { force: true });
    const r = await LD.choice(c, [1, 2, 3, 4], t - 1, { label: (x) => h('span', { class: 'toneopt' }, h('span', { html: contour([x], { w: 60, h: 30 }) }), ` ${x} · ${TONE_NAME[x]}`) });
    LD.grade(id, LD.gradeOf(r, { fast: 3000 })); toneHist(r.ok); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big t${t}">${ch}</b> ${pinyinHTML(syl + t)} — ${gloss}${r.ok ? '' : `<br>${LD.t('zh.wasTone', { t, name: TONE_NAME[t] })}`}` }));
    if (!r.ok) LD.say(ch, { force: true });
    await LD.next(c, { auto: r.ok ? 1100 : 0 });
  }
  async function tonePairTask() {
    const key = weakest(PAIRS.map((p) => `tp:${p}`)).split(':')[1];
    const w = pick(pairWords[key] || pairWords['11']);
    const opts = shuffle([key, ...shuffle(PAIRS.filter((p) => p !== key && !(key === '33' && p === '23') && !(key === '23' && p === '33'))).slice(0, 3)]);
    const c = card(h('div', { class: 'kind' }, LD.t('zh.tonePair')), h('div', { class: 'prompt' }, LD.speakBtn(w.s)), h('div', { class: 'sub' }, LD.t('zh.whichTwo')));
    LD.say(w.s, { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(key), { label: (p) => h('span', { class: 'toneopt' }, h('span', { html: contour([+p[0], +p[1]], { w: 76, h: 30 }) }), ` ${p[0]}–${p[1]}${p === '33' ? LD.t('zh.said23') : ''}`) });
    LD.grade(`tp:${key}`, LD.gradeOf(r, { fast: 3500 })); toneHist(r.ok); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<span class="big">${charsHTML(w.s, w.n)}</span> ${pinyinHTML(w.n)} — ${w.m[0]}` }));
    if (!r.ok) LD.say(w.s, { force: true });
    await LD.next(c, { auto: r.ok ? 1300 : 0 });
  }
  async function dictationTask() {
    const syl = pick(FULL.slice(0, 160)), t = 1 + (Math.random() * 4 | 0);
    const [ch, gloss] = SY[syl + t];
    const c = card(h('div', { class: 'kind' }, LD.t('zh.dictation')), h('div', { class: 'prompt' }, LD.speakBtn(ch)), h('div', { class: 'sub' }, LD.t('zh.dictationHow')));
    LD.say(ch, { force: true });
    const r = await LD.typeIn(c, { placeholder: LD.t('zh.pinyinTone'), check: (g) => checkPinyin(g, syl + t), extras: ['1', '2', '3', '4', 'ü'] });
    toneHist(r.ok); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : r.partial ? 'close' : 'no'}`, html: `<b class="big t${t}">${ch}</b> ${pinyinHTML(syl + t)} — ${gloss}${r.message ? `<br>${r.message}` : ''}` }));
    await LD.next(c, { auto: r.ok ? 1100 : 0 });
  }
  // ---------- tone analysis: pure functions, also run on real recordings by tests/speech/run.mjs ----------
  // TONE-ANALYSIS-START
  const semis = (hz) => 12 * Math.log2(hz / 100);
  const avgOf = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const medianOf = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
  // Voiced frames in semitones, cleaned the way a listener hears them: the pitch tracker now and then lands an
  // octave too high or low (creaky or breathy voice), so each frame takes the octave nearest the frames before it,
  // and a lone frame that still jumps away from both neighbours is dropped.
  function voicedSemis(points) {
    const v = points.filter((p) => p.hz > 0).map((p) => ({ t: p.t, s: semis(p.hz), rms: p.rms == null ? 1 : p.rms }));
    if (v.length < 3) return v;
    let prev = medianOf(v.map((p) => p.s));
    const recent = [];
    for (const p of v) {
      if (recent.length) prev = medianOf(recent);
      while (p.s - prev > 7) p.s -= 12;
      while (prev - p.s > 7) p.s += 12;
      recent.push(p.s); if (recent.length > 5) recent.shift();
    }
    return v.filter((p, i) => {
      const a = v[i - 1], b = v[i + 1];
      return !(a && b && Math.abs(p.s - a.s) > 3 && Math.abs(p.s - b.s) > 3 && Math.abs(a.s - b.s) < 3);
    });
  }
  // Where the voice sits in a recording: [low, high] in semitones (10th and 90th percentile of its pitch)
  function voiceSpan(points) {
    const v = voicedSemis(points).map((p) => p.s);
    return v.length >= 8 ? [pct(v, 0.1), pct(v, 0.9)] : null;
  }
  // Splits the voiced stretch into n syllables: at the pause nearest each even split, else at the quietest moment
  // (syllables differ in length, and consonants like sh, x, f leave a pause between them)
  function syllables(v, n) {
    if (n === 1) return [v];
    const t0 = v[0].t, len = (v[v.length - 1].t - t0) / n, loud = Math.max(...v.map((p) => p.rms));
    const cuts = [0];
    for (let k = 1; k < n; k++) {
      const want = t0 + k * len;
      let best = -1, score = Infinity;
      for (let i = cuts[cuts.length - 1] + 1; i < v.length; i++) {
        const mid = (v[i - 1].t + v[i].t) / 2, off = Math.abs(mid - want) / len;
        if (off > 0.45) continue;
        const gap = v[i].t - v[i - 1].t;
        const sc = gap > 45 ? -gap / 1000 : Math.min(v[i - 1].rms, v[i].rms) / loud + off * 0.6;
        if (sc < score) { score = sc; best = i; }
      }
      cuts.push(best > 0 ? best : v.findIndex((p) => p.t >= want));
    }
    cuts.push(v.length);
    return cuts.slice(0, -1).map((c, i) => v.slice(c, cuts[i + 1]));
  }
  // Tone shapes on Chao's 1–5 scale (1 = bottom of the voice, 5 = top), five points across the syllable, with the
  // forms real speakers use besides the textbook ones: tone 1 sagging a little; tone 2 dipping early before it
  // rises (most people do); tone 3 as the full dip, as the low fall most people say, or just low; tone 4 short,
  // and from a lower voice falling only part of the way.
  const TEMPLATES = [
    [1, [5, 5, 5, 5, 5]], [1, [5, 5, 4.6, 4.3, 4]],
    [2, [3, 3, 3.6, 4.4, 5]], [2, [3, 2.6, 2.8, 3.8, 5]], [2, [3, 2.3, 2.4, 3.3, 4.6]],
    [3, [2, 1.4, 1, 1.6, 3.4]], [3, [2.4, 2, 1.6, 1.2, 1]], [3, [1.6, 1.4, 1.2, 1, 1]],
    [4, [5, 4.4, 3.4, 2.4, 1.2]], [4, [4.6, 4.2, 3.6, 2.8, 2.2]], [4, [4.2, 3.8, 3.2, 2.6, 2]],
  ];
  // How well one syllable fits each tone: { 1: d, 2: d, 3: d, 4: d }, smaller is closer (mean squared distance on
  // Chao's scale to the nearest shape of that tone). span = [low, high] of the voice in semitones; null before it's
  // known: then an ordinary speaking range is assumed and only the shape counts.
  function toneFit(seg, span = null) {
    if (seg.length < 5) return null;
    let v = seg.map((p) => p.s);
    v = v.map((_, i) => medianOf(v.slice(Math.max(0, i - 2), i + 3)));
    v = v.slice(Math.floor(v.length * 0.1), Math.ceil(v.length * 0.9));   // the glide in and out of the syllable
    const five = [0, 1, 2, 3, 4].map((k) => {
      const a = Math.floor(k * v.length / 5), b = Math.max(a + 1, Math.floor((k + 1) * v.length / 5));
      return avgOf(v.slice(a, b));
    });
    const lo = span ? span[0] : 0, range = span ? Math.max(5, span[1] - span[0]) : TONE_RANGE;
    const chao = five.map((s) => 1 + 4 * (s - lo) / range);
    const fit = {};
    for (const [tone, tpl] of TEMPLATES) {
      // a known voice may sit a little higher or lower today; an unknown one: shape only
      let off = avgOf(chao.map((x, i) => x - tpl[i]));
      if (span) off = Math.max(-0.8, Math.min(0.8, off));
      const d = avgOf(chao.map((x, i) => (x - off - tpl[i]) ** 2));
      if (!(tone in fit) || d < fit[tone]) fit[tone] = d;
    }
    return fit;
  }
  const TONE_RANGE = 8;    // semitones, a typical speaking range, used until the speaker's own is known
  const TONE_MARGIN = 1.6; // a syllable passes when its target tone fits within this factor of the closest other tone
  // Judges a recording against the target tones (e.g. [3, 1]), with the tone changes of connected speech:
  // 3 before 3 is said as 2, 不 before a 4th tone as 2, 一 as 2 before a 4th tone and as 4 before the others.
  // Each syllable passes if one of its accepted tones fits about as well as the best other tone: a clearly
  // different tone fails, a borderline one doesn't. span: [low, high] of the speaker's voice (voiceSpan of earlier
  // recordings), or null. Returns { ok, heard: [closest tone or null per syllable] }, or null for no voice.
  function judgeTones(points, target, { span = null, text = '', margin = TONE_MARGIN } = {}) {
    const v = voicedSemis(points);
    if (v.length < 8) return null;
    // a word of several syllables shows their range itself when nothing better is known
    if (!span && target.length > 1) { const s = v.map((p) => p.s); if (pct(s, 0.9) - pct(s, 0.1) >= 4) span = [pct(s, 0.1), pct(s, 0.9)]; }
    const fits = syllables(v, target.length).map((sg) => toneFit(sg, span));
    const heard = fits.map((f) => (f ? +Object.keys(f).sort((a, b) => f[a] - f[b])[0] : null));
    const ch = [...text];
    const ok = target.every((t, i) => {
      const next = target[i + 1], f = fits[i];
      if (t === 5) return true;
      if (!f) return false;
      let allow = [t];
      if (ch[i] === '不' && next === 4) allow = [2, 4];
      else if (ch[i] === '一' && next && next !== 5) allow = [next === 4 ? 2 : 4, 1];
      else if (t === 3 && next === 3) allow = [2, 3];
      // without the speaker's range a low tone 3 can't be told from a level one by shape
      else if (t === 3 && !span) allow = [3, 1];
      const mine = Math.min(...allow.map((x) => f[x])), other = Math.min(...[1, 2, 3, 4].filter((x) => !allow.includes(x)).map((x) => f[x]));
      return mine <= other * margin + 0.02;
    });
    return { ok, heard };
  }
  // TONE-ANALYSIS-END
  // The speaker's range, from recent recordings (needs a few before it's trusted)
  S.notes.voiceSpan = S.notes.voiceSpan || [];
  delete S.notes.voice;
  const voiceRange = () => (S.notes.voiceSpan.length >= 3
    ? [medianOf(S.notes.voiceSpan.map((x) => x[0])), medianOf(S.notes.voiceSpan.map((x) => x[1]))] : null);
  function learnVoice(points) {
    const sp = voiceSpan(points);
    if (!sp) return;
    S.notes.voiceSpan.push(sp.map((x) => Math.round(x * 10) / 10));
    if (S.notes.voiceSpan.length > 30) S.notes.voiceSpan.shift();
  }

  async function sayToneTask() {
    const two = Math.random() < 0.5;
    let text, n, gloss;
    if (two) { const key = pick(PAIRS.filter((p) => p[1] !== '5' && p !== '33')); const w = pick(pairWords[key]); text = w.s; n = w.n; gloss = w.m[0]; }
    else { const syl = pick(FULL.slice(0, 80)), t = 1 + (Math.random() * 4 | 0); [text, gloss] = SY[syl + t]; n = syl + t; }
    const target = tonesOf(n);
    const canvas = h('canvas', { width: 640, height: 220, class: 'pitch' });
    const status = h('div', { class: 'sub' }, LD.t('zh.sayToneHow'));
    const rec = h('button', { class: 'primary' }, LD.t('ui.record'));
    const c = card(h('div', { class: 'kind' }, LD.t('zh.sayTones')),
      h('div', { class: 'prompt' }, h('span', { html: charsHTML(text, n) }), LD.speakBtn(text)),
      h('div', { class: 'sub', html: `${pinyinHTML(n)} — ${gloss}` }), canvas, status, h('div', { class: 'row end' }, rec));
    LD.say(text, { force: true });
    drawPitch(canvas, target, []);
    // The tone check rejects many correct tones from real voices, so a miss only prompts a retry and is never graded
    // wrong: a pass counts, and moving on without one counts as nothing.
    const skip = h('button', { class: 'ghost', style: { display: 'none' } }, LD.t('desk.next'));
    rec.after(skip);
    const result = await new Promise((res) => {
      skip.onclick = () => res(null);
      rec.onclick = async () => {
        rec.disabled = true; status.textContent = LD.t('desk.listening');
        try {
          const pts = await LD.recordPitch(target.length * 900 + 800, (p) => drawPitch(canvas, target, p));
          drawPitch(canvas, target, pts);
          const r = judgeTones(pts, target, { span: voiceRange(), text });
          LD.log({ kind: 'tones', target: text, pinyin: n, tones: target, heard: r ? r.heard : null, ok: r ? r.ok : null, span: voiceRange() }, pts);
          if (!r) { status.textContent = LD.t('zh.noVoiceHeard'); rec.disabled = false; return; }
          learnVoice(pts);
          const { ok, heard } = r;
          if (ok) { status.innerHTML = `${target.map((t) => (t === 5 ? LD.t('zh.neutral') : LD.t('zh.toneN', { t }))).join(' + ')} — <b class="good">${LD.t('zh.nice')}</b>`; return res(true); }
          const off = target.map((t, i) => (heard[i] && heard[i] !== t && t !== 5 ? `${target.length > 1 ? LD.t('zh.syllable', { n: i + 1 }) : ''}${LD.t('zh.soundedLike', { heard: heard[i], t })}` : null)).filter(Boolean);
          status.innerHTML = LD.t('zh.tryAgainHow', { what: off.length ? off.join('; ') : LD.t('zh.notClear') });
          rec.disabled = false; rec.textContent = LD.t('zh.tryAgain'); skip.style.display = '';
        } catch (e) { status.textContent = LD.t('zh.noMic', { error: e.message }); res(null); }
      };
    });
    if (result != null) { toneHist(result); done(result); }
    await LD.next(c);
  }
  function drawPitch(canvas, target, pts) {
    const g = canvas.getContext('2d'), W2 = canvas.width, H = canvas.height;
    g.clearRect(0, 0, W2, H);
    const css = getComputedStyle(document.body);
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(0, H * k / 5); g.lineTo(W2, H * k / 5); g.stroke(); }
    const seg = W2 / target.length;
    target.forEach((t, i) => {
      const s = SHAPE[t];
      g.strokeStyle = css.getPropertyValue(`--t${t}`) || '#888'; g.globalAlpha = 0.35; g.lineWidth = 14; g.lineCap = 'round';
      g.beginPath();
      s.forEach((v, j) => { const x = i * seg + 20 + (seg - 40) * j / (s.length - 1), y = H - 16 - (v - 1) / 4 * (H - 32); j ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke(); g.globalAlpha = 1;
    });
    const voiced = pts.filter((p) => p.hz > 0);
    if (voiced.length < 2) return;
    const st = voiced.map((p) => 12 * Math.log2(p.hz));
    const sorted = st.slice().sort((a, b) => a - b);
    const lo = Math.min(sorted[Math.floor(sorted.length * 0.05)], sorted[sorted.length >> 1] - 4), hi = Math.max(sorted[Math.floor(sorted.length * 0.95)], lo + 8);
    const t0 = voiced[0].t, t1 = Math.max(voiced[voiced.length - 1].t, t0 + 1);
    g.strokeStyle = css.getPropertyValue('--ink'); g.lineWidth = 3; g.beginPath();
    voiced.forEach((p, i) => {
      const x = 20 + (W2 - 40) * (p.t - t0) / (t1 - t0), y = H - 16 - (H - 32) * (st[i] - lo) / (hi - lo);
      i && p.t - voiced[i - 1].t < 120 ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.stroke();
  }

  // ---------- words ----------
  async function introTask(w) {
    const ex = w.ex >= 0 ? SEN[w.ex] : null;
    const chars = [...new Set(w.s)].map(charBreakdown).filter(Boolean);
    const c = card(
      h('div', { class: 'kind' }, `${LD.t('desk.newWord')} · ${BANDS[bandOf(w.l)]}`),
      h('div', { class: 'prompt zhbig', html: charsHTML(w.s, w.n) }),
      h('div', { class: 'sub' }, h('span', { html: pinyinHTML(w.n) }), ' ', LD.speakBtn(w.s), h('span', { html: contour(tonesOf(w.n), { w: 30 * w.s.length + 20, h: 26 }) })),
      h('div', { class: 'meaning' }, w.m.slice(0, 2).join(' · '), h('span', { class: 'tag' }, w.pos)),
      w.cl.length ? h('div', { class: 'sub' }, LD.t('zh.measureWord'), w.cl.map((x) => h('b', {}, `一${x} `)), ` ${w.s}`) : null,
      chars.length ? h('div', { class: 'chars' }, chars) : null,
      ex ? h('div', { class: 'example' }, h('div', { class: 'zhsen', html: sentenceHTML(ex, { pinyin: 'all', target: w.i }) }), h('div', { class: 'dim' }, ex.e), LD.speakBtn(ex.z, { rate: 0.85 })) : null,
    );
    if (ex) glossOnClick($('.zhsen', c));
    LD.say(w.s, { force: true }).then(() => ex && sleep(400).then(() => mode === 'study' && LD.say(ex.z, { rate: 0.85 })));
    await LD.next(c, { label: LD.t('desk.gotIt') });
    LD.grade(`w:${w.i}:read`, 3);       // the read skill starts now and comes back in ten minutes
    clear();
    await listenTask(w, true);
    if (S.notes.queue) S.notes.queue = S.notes.queue.filter((x) => x !== w.i);
  }
  async function listenTask(w, first) {
    const opts = shuffle([w, ...distractors(w)]);
    const c = card(h('div', { class: 'kind' }, LD.t(first ? 'desk.checkHeard' : 'desk.mode.listen')), h('div', { class: 'prompt' }, LD.speakBtn(w.s)), h('div', { class: 'sub' }, LD.t('desk.pickMeaning')));
    LD.say(w.s, { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => x.m[0] });
    LD.grade(`w:${w.i}:listen`, LD.gradeOf(r, { fast: 3500 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<span class="big">${charsHTML(w.s, w.n)}</span> ${pinyinHTML(w.n)} — ${w.m.join('; ')}` }));
    if (!r.ok) LD.say(w.s, { force: true });
    await LD.next(c, { auto: r.ok ? 1200 : 0 });
  }
  async function readTask(w) {
    const c = card(h('div', { class: 'kind' }, LD.t('desk.readIt')), h('div', { class: 'prompt zhbig' }, w.s), h('div', { class: 'sub' }, LD.t('zh.readHow')));
    const r = await LD.typeIn(c, { placeholder: LD.t('zh.readPlaceholder'), check: (g) => checkPinyin(g, w.n), extras: ['1', '2', '3', '4', 'ü'] });
    LD.grade(`w:${w.i}:read`, LD.gradeOf(r, { fast: 5000, slow: 15000 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : r.partial ? 'close' : 'no'}`, html: `<span class="big">${charsHTML(w.s, w.n)}</span> ${pinyinHTML(w.n)} — ${w.m.join('; ')}${r.message ? `<br>${r.message}` : ''}` }));
    LD.say(w.s);
    await LD.next(c, { auto: r.ok ? 1500 : 0 });
  }
  async function recallTask(w) {
    const c = card(h('div', { class: 'kind' }, LD.t('zh.recallKind')), h('div', { class: 'prompt small' }, w.m[0]),
      h('div', { class: 'sub' }, w.m.slice(1).join(' · '), w.cl.length ? LD.t('zh.countedWith', { cl: w.cl[0] }) : '', h('span', { class: 'tag' }, w.pos)));
    let r;
    if (LD.canListen()) {
      const status = h('div', { class: 'sub' });
      const typeInstead = h('button', { class: 'ghost' }, LD.t('zh.typeInstead'));
      const talk = h('button', { class: 'primary' }, LD.t('desk.speak'));
      c.append(h('div', { class: 'row end' }, typeInstead, talk), status);
      r = await new Promise((res) => {
        const t0 = performance.now();
        LD.keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); talk.click(); } });
        talk.onclick = async () => {
          talk.disabled = true; status.textContent = LD.t('desk.listening');
          try {
            const alts = await LD.hear(CODE, 6000, w.s);
            const hit = alts.some((a) => soundHas(a, w.s, SOUNDS));
            status.textContent = alts.length ? LD.t('desk.heardPlain', { text: alts[0] }) : LD.t('desk.didntCatchShort');
            if (!alts.length) { talk.disabled = false; return; }
            const logId = LD.log({ kind: 'word', target: w.s, pinyin: w.n, heard: alts[0], ok: hit });
            res(hit ? { ok: true, ms: performance.now() - t0 } : { ok: false, heard: alts[0], ms: performance.now() - t0, logId });
          } catch (e) { status.textContent = e.message + LD.t('desk.typeItInstead'); typeInstead.click(); }
        };
        typeInstead.onclick = async () => { talk.remove(); typeInstead.remove(); res(await LD.typeIn(c, { placeholder: LD.t('zh.pinyinTones'), check: (g) => checkPinyin(g, w.n), extras: ['1', '2', '3', '4', 'ü'] })); };
      });
    } else {
      r = await LD.typeIn(c, { placeholder: LD.t('zh.pinyinTones'), check: (g) => checkPinyin(g, w.n), extras: ['1', '2', '3', '4', 'ü'] });
    }
    const fb = h('div', { class: `feedback ${r.ok ? 'ok' : r.partial ? 'close' : 'no'}`, html: `<span class="big">${charsHTML(w.s, w.n)}</span> ${pinyinHTML(w.n)}${r.message ? `<br>${r.message}` : ''}` });
    c.append(fb);
    LD.say(w.s, { force: true });
    if (!r.ok && r.heard) {
      // recognition can mishear a learner, so the verdict can be overruled after listening
      fb.append(h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: (e) => { r.ok = true; r.partial = true; e.target.disabled = true; fb.className = 'feedback close'; r.logId?.then((id) => LD.logUpdate(id, { overruled: true })); } }, LD.t('desk.saidRight'))));
    }
    await LD.next(c, { auto: r.ok && !r.partial ? 1500 : 0 });
    LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 5000, slow: 15000 })); done(r.ok);
  }
  async function writeTask(ch) {
    const d = C[ch], own = d.w >= 0 ? W[d.w] : null;
    const w = own || W.find((x) => x.s.includes(ch) && introduced(x.i)) || W.find((x) => x.s.includes(ch));
    const box = h('div', { class: 'writer' });
    const status = h('span', { class: 'sub' }, LD.t('desk.drawHow'));
    let hinted = false, writer;
    const show = h('button', { class: 'ghost', onclick: () => { hinted = true; writer.showOutline(); } }, LD.t('desk.showOutline'));
    const c = card(h('div', { class: 'kind' }, LD.t('desk.writeIt')),
      own ? h('div', { class: 'meaning' }, h('b', { html: pinyinHTML(own.n) }), ' — ', own.m[0])
        : h('div', { class: 'meaning' }, h('b', {}, (d.p || []).join(', ')), ' — ', d.d),
      !own && w ? h('div', { class: 'sub' }, LD.t('desk.asIn'), h('span', { html: w.s.replace(ch, '<b>＿</b>') }), ` ${w.p} (${w.m[0]})`) : null,
      box, h('div', { class: 'wtools' }, status, show));
    const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
    // the pad takes the room left on screen (up to 300 px), so the instruction and "Show outline" under it stay in
    // view on short screens too (125 % scaling on a laptop): 56 is the stage's own padding, 20 to spare
    const stage = c.closest('.stage');
    box.style.height = '0px';            // desk.css gives the pad 300 px: measure the card without it
    const size = Math.round(Math.max(140, Math.min(300, stage ? stage.clientHeight - 56 - c.offsetHeight - 20 : 300)));
    box.style.width = box.style.height = `${size}px`;
    writer = HanziWriter.create(box, ch, {
      width: size, height: size, padding: 10, showCharacter: false, showOutline: false, strokeColor: '#f3efe8', drawingColor: accent,
      highlightColor: accent, outlineColor: 'rgba(255,255,255,.12)', drawingWidth: Math.round(22 * size / 300), showHintAfterMisses: 2,
      charDataLoader: (c2, onLoad) => LD.strokesFor(c2, d.l).then(onLoad),
    });
    const r = await new Promise((res) => {
      const t0 = performance.now();
      writer.quiz({ onComplete: ({ totalMistakes }) => res({ ok: totalMistakes <= 3, hinted: hinted || totalMistakes > 0, mistakes: totalMistakes, ms: performance.now() - t0 }) });
    });
    status.textContent = r.mistakes ? LD.t(r.mistakes === 1 ? 'desk.slips.one' : 'desk.slips', { n: r.mistakes }) : LD.t('desk.perfect');
    LD.grade(`c:${ch}:write`, r.ok ? (r.hinted ? 2 : 3) : 1); done(r.ok);
    LD.say(ch);
    await LD.next(c, { auto: r.ok ? 1200 : 0 });
  }

  // ---------- grammar ----------
  const tokensOf = (sen) => {
    const out = [];
    for (const [tok, x] of sen.k) { if (x === -2 && out.length) out[out.length - 1] += tok; else out.push(tok); }
    return out;
  };
  async function grammarIntro(g) {
    const c = card(h('div', { class: 'kind' }, `${LD.t('desk.tab.grammar')} · ${BANDS[g.band]}`),
      h('div', { class: 'lesson' }, h('h2', {}, g.title), h('div', { class: 'form' }, g.form), h('p', { html: g.note }),
        h('div', { class: 'ex' }, h('div', { class: 'zhsen' }, g.ex[0]), h('div', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0], { rate: 0.85 }))));
    LD.say(g.ex[0], { rate: 0.85 });
    await LD.next(c, { label: LD.t('desk.tryIt') });
    S.notes.grammar[g.id] = Date.now();
    clear();
    await grammarDrill(g);
  }
  async function grammarDrill(g) {
    const pool = sentencesWith((s) => g.test.test(s.z) && s.k.filter((t) => t[1] !== -2).length >= 3 && s.k.length <= 9);
    if (!pool.length) { LD.grade(`g:${g.id}`, 3); return; }
    const sen = SEN[pick(pool.slice(0, 40))];
    const pieces = tokensOf(sen);
    const c = card(h('div', { class: 'kind' }, LD.t('desk.buildSentence', { title: g.title })), h('div', { class: 'prompt small' }, sen.e), h('div', { class: 'sub' }, g.form));
    const r = await LD.builder(c, pieces, { joiner: '' });
    LD.grade(`g:${g.id}`, r.ok ? 3 : 1); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, h('div', { class: 'zhsen', html: sentenceHTML(sen, { pinyin: 'all' }) }), h('div', { class: 'dim' }, sen.e)));
    glossOnClick($('.feedback .zhsen', c));
    LD.say(sen.z, { rate: 0.9 });
    await LD.next(c, { auto: 0 });
  }
  function grammarDue() {
    const band = currentBand();
    for (const g of ZH_GRAMMAR) {
      if (S.notes.grammar[g.id] || g.band > band || g.band <= LEVELS.indexOf(LV.start)) continue;
      const ws = W.filter((w) => bandOf(w.l) === g.band);
      const intro = ws.filter((w) => introduced(w.i)).length;
      // a band's patterns are spread over the first half of its words
      const order = ZH_GRAMMAR.filter((x) => x.band === g.band).indexOf(g), count = ZH_GRAMMAR.filter((x) => x.band === g.band).length;
      if (intro >= ws.length * 0.5 * (order + 1) / count || g.band < band) return g;
    }
    return null;
  }

  // ---------- graded input ----------
  async function readingTask() {
    const pool = sentencesWith((s) => s.k.length >= 3);
    if (!pool.length) return emptyNotice(LD.t('desk.later.read'));
    const sen = SEN[pick(pool.slice(-200))];
    const c = card(h('div', { class: 'kind' }, LD.t('desk.mode.read')), h('div', { class: 'zhsen big', html: sentenceHTML(sen, { pinyin: 'weak' }) }),
      h('div', { class: 'sub' }, LD.t('zh.clickWord')));
    glossOnClick($('.zhsen', c));
    const reveal = h('div', { class: 'feedback', style: { display: 'none' } }, sen.e, ' ', LD.speakBtn(sen.z, { rate: 0.9 }));
    c.append(reveal);
    await LD.next(c, { label: LD.t('desk.showMeaning') });
    reveal.style.display = '';
    LD.say(sen.z, { rate: 0.9 });
    const g = await LD.rate(c, [LD.t('desk.read1'), LD.t('desk.read2'), LD.t('desk.read3'), LD.t('desk.read4')]);
    done(g >= 3);
  }
  async function listeningTask() {
    const pool = sentencesWith((s) => s.k.length >= 3, { maxUnknown: 0 });
    if (pool.length < 4) return emptyNotice(LD.t('desk.later.listen'));
    const sen = SEN[pick(pool.slice(-150))];
    const opts = shuffle([sen, ...shuffle(pool.filter((x) => SEN[x].e !== sen.e)).slice(0, 3).map((x) => SEN[x])]);
    const c = card(h('div', { class: 'kind' }, LD.t('desk.mode.listen')), h('div', { class: 'prompt' }, LD.speakBtn(sen.z, { rate: 0.9 })), h('div', { class: 'sub' }, LD.t('desk.whatHeard')));
    LD.say(sen.z, { rate: 0.9, force: true });
    const r = await LD.choice(c, opts, opts.indexOf(sen), { label: (x) => x.e });
    done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, h('div', { class: 'zhsen', html: sentenceHTML(sen, { pinyin: 'all' }) })));
    glossOnClick($('.feedback .zhsen', c));
    await LD.next(c);
  }
  async function shadowTask() {
    const pool = sentencesWith((s) => s.k.length >= 3 && s.z.length <= 12, { maxUnknown: 0 });
    if (!pool.length) return emptyNotice(LD.t('desk.later.speak'));
    const sen = SEN[pick(pool.slice(-150))];
    const status = h('div', { class: 'sub' }, LD.t('desk.shadowHow'));
    const c = card(h('div', { class: 'kind' }, LD.t('desk.shadowing')), h('div', { class: 'zhsen big', html: sentenceHTML(sen, { pinyin: 'all' }) }),
      h('div', { class: 'sub' }, sen.e, ' ', LD.speakBtn(sen.z, { rate: 0.85 })), status);
    glossOnClick($('.zhsen', c));
    LD.say(sen.z, { rate: 0.85, force: true });
    if (!LD.canListen()) {
      const r = await LD.selfCheck(c, sen.z, { rate: 0.85, maxMs: 12000 });
      if (r) { done(r.ok); return LD.next(c); }
      status.textContent = LD.t('desk.shadowSelf');
      const g = await LD.rate(c, [LD.t('desk.shadow1'), LD.t('desk.shadow2'), LD.t('desk.shadow3'), LD.t('desk.shadow4')]);
      return done(g >= 3);
    }
    const talk = h('button', { class: 'primary' }, LD.t('desk.speak'));
    c.append(h('div', { class: 'row end' }, talk));
    const ok = await new Promise((res) => {
      LD.keys((e) => { if (e.key === ' ') { e.preventDefault(); talk.click(); } });
      talk.onclick = async () => {
        talk.disabled = true; status.textContent = LD.t('desk.listening');
        try {
          const alts = await LD.hear(CODE, 9000);
          const target = sen.z.replace(/[^\p{Script=Han}]/gu, '');
          const scored = alts.map((a) => ({ a, m: soundMatch(a, target, SOUNDS) })).sort((x, y) => y.m.score - x.m.score);
          const best = scored[0] || { a: '', m: soundMatch('', target, SOUNDS) };
          const marked = [...target].map((ch, i) => `<span class="${best.m.hit[i] ? 'good' : 'bad'}">${ch}</span>`).join('');
          status.innerHTML = `${LD.t('desk.heardPlain', { text: best.a || '…' })}<br><span class="zhsen">${marked}</span> — ${Math.round(100 * best.m.score)}%`;
          LD.log({ kind: 'sentence', target: sen.z, heard: alts[0] || '', score: Math.round(100 * best.m.score) / 100, ok: alts.length > 0 && best.m.score >= 0.8 });
          if (!alts.length) { talk.disabled = false; return; }
          res(best.m.score >= 0.8);
        } catch (e) { status.textContent = e.message; res(null); }
      };
    });
    if (ok != null) done(ok);
    await LD.next(c);
  }
  function emptyNotice(text) {
    card(h('div', { class: 'notice' }, h('h2', {}, '还没有'), h('p', {}, text)));
    return LD.sleep(1e9);
  }

  // ---------- choosing what comes next ----------
  const writeChars = () => {
    const out = [];
    for (const w of W) {
      if (w.l > 3) break;
      const rc = wordCard(w.i, 'recall');
      if (!rc || rc.s < 3) continue;
      for (const ch of w.s) if (C[ch] && C[ch].n && !LD.card(`c:${ch}:write`) && !out.includes(ch)) out.push(ch);
    }
    return out;
  };
  function upgrades() {
    let n = 0;
    for (const id of Object.keys(S.cards)) if (id.endsWith(':recall') || id.endsWith(':write')) if (S.cards[id].first >= Date.now() - 20 * 3600e3) n++;
    if (n >= 10) return null;
    for (const [id, c] of Object.entries(S.cards)) {
      const m = id.match(/^w:(\d+):read$/);
      if (m && c.step < 0 && c.s >= 3 && !wordCard(+m[1], 'recall')) return () => recallTask(W[+m[1]]);
    }
    const ch = LD.practice('write') && writeChars()[0];
    return ch ? () => writeTask(ch) : null;
  }
  function taskFor(id) {
    const [kind, key, skill] = id.split(':');
    if (kind === 'w') return { listen: listenTask, read: readTask, recall: recallTask }[skill].bind(null, W[+key]);
    if (kind === 'c') return () => writeTask(key);
    if (kind === 'g') return () => grammarDrill(ZH_GRAMMAR.find((g) => g.id === key));
    if (kind === 'tone') return toneIdTask;
    if (kind === 'tp') return tonePairTask;
  }
  let practiceTurn = 0;
  let studyN = 0;
  const KIND = new Map([[readingTask, 'read'], [listeningTask, 'listen'], [tonePairTask, 'listen'], [shadowTask, 'speak']]);
  function nextStudy() {
    if (LV.needsSetup()) return LV.setupTask;
    // the tone lessons come first for a beginner; starting higher they're in the Tones tab
    const lesson = beginner() && LESSONS.slice(0, 3).find((l) => !S.notes.lessons[l.id]);
    if (lesson) return () => lessonTask(lesson);
    const due = LD.dueCards().filter((id) => !id.endsWith(':write') || LD.practice('write'));
    if (due.length) return taskFor(due[0]);
    const g = grammarDue();
    if (g) return () => grammarIntro(g);
    const chk = studyN++ % 4 === 0 && LV.nextCheck();
    if (chk) return () => LV.checkTask(chk);
    const learning = Object.values(S.cards).filter((c) => c.s < 1 || c.step >= 0).length;
    if (LD.newToday() < S.settings.newPerDay && learning < 25) {
      const w = nextNewWord();
      if (w) return () => introTask(w);
    }
    const up = upgrades();
    if (up) return up;
    const list = [readingTask, listeningTask, tonePairTask, readingTask, shadowTask].filter((f) => LD.practice(KIND.get(f)));
    if (!list.length) return () => emptyNotice(LD.t('ui.practiceOff'));
    return list[practiceTurn++ % list.length];
  }
  function nextFor(m) {
    if (m === 'study') return nextStudy();
    if (m === 'mistakes') { const id = LD.nextMistake(); return id ? taskFor(id) || (() => LD.sleep(0)) : LD.roundDone; }
    if (m === 'tones') {
      if (!S.notes.lessons.speak) return () => lessonTask(LESSONS[3]);
      const r = Math.random();
      return r < 0.3 ? toneIdTask : r < 0.6 ? tonePairTask : r < 0.8 && S.settings.mic ? sayToneTask : dictationTask;
    }
    if (m === 'read') return readingTask;
    if (m === 'listen') return listeningTask;
    if (m === 'speak') return shadowTask;
    if (m === 'write') {
      const due = LD.dueCards('c:');
      if (due.length) return taskFor(due[0]);
      const ch = writeChars()[0] || [...new Set(W.filter((w) => introduced(w.i) && w.l <= 3).map((w) => w.s).join(''))].find((c) => C[c] && C[c].n && !LD.isDue(LD.card(`c:${c}:write`)) && !LD.card(`c:${c}:write`));
      if (ch) return () => writeTask(ch);
      return () => emptyNotice(LD.t('zh.writeLater'));
    }
  }
  async function run(m) {
    const my = ++gen;
    mode = m; LD.setMode(m);
    while (my === gen) {
      await LD.roundBreak();
      if (my !== gen) return;
      clear();
      const task = nextFor(m);
      try { await task(); } catch (e) { console.error(e); card(h('div', { class: 'notice' }, h('p', {}, LD.t('desk.error', { error: e.message })))); await sleep(1500); }
      if (my !== gen) return;
    }
  }
  LD.on('mode', (m) => run(m));

  // ---------- side panels ----------
  let leftTab = 'path';
  function refresh() {
    const due = LD.dueCards().length;
    const band = lessonsDone() ? currentBand() : 0;
    const ws = band ? W.filter((w) => bandOf(w.l) === band) : [];
    const pct = band ? ws.filter((w) => introduced(w.i)).length / ws.length : (Object.keys(S.notes.lessons).length / 3);
    LD.hud({ due, levelText: band ? `HSK ${BAND_NO[band]}` : '声调', levelPct: pct });
    renderLeft(); renderRight();
  }
  function renderLeft() {
    const L = ui.left; L.innerHTML = '';
    const tabs = h('div', { class: 'subtabs' }, [['path', LD.t('desk.tab.path')], ['tones', LD.t('zh.mode.tones')], ['pinyin', LD.t('zh.tab.pinyin')], ['grammar', LD.t('desk.tab.grammar')], ['words', LD.t('desk.tab.words')]]
      .map(([id, label]) => h('button', { class: leftTab === id ? 'on' : '', onclick: () => { leftTab = id; renderLeft(); } }, label)));
    L.append(tabs);
    if (leftTab === 'path') {
      const band = currentBand();
      const steps = [h('div', { class: `step ${lessonsDone() ? 'done' : 'now'}` }, h('span', { class: 'dot' }, lessonsDone() ? '✓' : '·'),
        h('div', {}, LD.t('zh.pathSounds'), h('small', {}, LD.t('zh.toneAccuracy', { n: Math.round(toneAccuracy() * 100) })), h('div', { class: 'bar' }, h('i', { style: { width: `${toneAccuracy() * 100}%` } }))), h('span', {}, ''))];
      for (let b = 1; b <= 7; b++) {
        const ws = W.filter((w) => bandOf(w.l) === b);
        const intro = ws.filter((w) => introduced(w.i)).length;
        const known = ws.filter((w) => LD.level(wordCard(w.i, 'read')) >= 3).length;
        const state = intro >= ws.length * 0.9 ? 'done' : b === band && lessonsDone() ? 'now' : b > band ? 'locked' : '';
        steps.push(h('div', { class: `step ${state}` }, h('span', { class: 'dot' }, state === 'done' ? '✓' : b),
          h('div', {}, `${BANDS[b]} `, h('small', {}, b - 1 < LEVELS.indexOf(LV.start) ? LV.bandInfo(b - 1).text : LD.t('zh.bandInfo', { met: intro, total: ws.length, solid: known }) + (b === 7 ? LD.t('zh.fluent') : '')), h('div', { class: 'bar' }, h('i', { style: { width: `${100 * intro / ws.length}%` } })))));
      }
      L.append(LD.section(LD.t('zh.pathTitle'), h('div', { class: 'path' }, steps)), LV.startPicker(),
        LD.section(LD.t('desk.howItWorks'), h('p', { class: 'dim small' }, LD.t('zh.howItWorks'))));
    } else if (leftTab === 'tones') {
      L.append(LD.section(LD.t('zh.tonePairs'), h('p', { class: 'dim small' }, LD.t('zh.tonePairsHow')),
        h('div', { class: 'pairgrid' }, PAIRS.map((p) => {
          const c = LD.card(`tp:${p}`), w = (pairWords[p] || [])[0];
          return h('button', { class: `pair ${c ? (c.s >= 4 ? 'good' : c.lapses ? 'weak' : '') : ''}`, onclick: () => w && LD.say(w.s, { force: true }), title: w ? `${w.s} ${w.p} — ${w.m[0]}` : '' },
            h('span', { html: contour([+p[0], +p[1]], { w: 54, h: 24 }) }), h('small', {}, `${p[0]}–${p[1]}`), w ? h('b', {}, w.s) : null);
        }))));
    } else if (leftTab === 'pinyin') {
      const groups = {};
      for (const s of FULL) { const ini = (s.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/) || ['∅'])[0]; (groups[ini] = groups[ini] || []).push(s); }
      L.append(LD.section(LD.t('zh.pinyinChart'), h('p', { class: 'dim small' }, LD.t('zh.pinyinChartHow')),
        h('div', { class: 'pychart' }, Object.entries(groups).map(([ini, list]) => h('div', { class: 'pyrow' }, h('b', {}, ini), list.map((s) => h('button', { onclick: async () => { for (let t = 1; t <= 4; t++) { await LD.say(SY[s + t][0], { force: true }); await sleep(150); } } }, s)))))));
    } else if (leftTab === 'grammar') {
      L.append(LD.section(LD.t('zh.grammarPatterns'), h('div', { class: 'glist' }, ZH_GRAMMAR.map((g) => {
        const seen = S.notes.grammar[g.id];
        return h('details', { class: seen ? '' : 'locked' }, h('summary', {}, h('span', { class: 'tag' }, `B${BAND_NO[g.band]}`), g.title),
          h('div', { class: 'form' }, g.form), h('p', { html: g.note }), h('div', { class: 'ex' }, g.ex[0], ' — ', h('span', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0])));
      }))));
    } else {
      const recent = Object.entries(S.cards).filter(([id]) => /^w:\d+:listen$/.test(id)).sort((a, b) => b[1].first - a[1].first).slice(0, 60);
      L.append(LD.section(LD.t('desk.yourWords', { n: Object.keys(S.cards).filter((id) => /^w:\d+:listen$/.test(id)).length }),
        h('div', { class: 'wlist' }, recent.map(([id]) => {
          const w = W[+id.split(':')[1]];
          const lv = LD.level(wordCard(w.i, 'read'));
          return h('div', { class: 'wl', onclick: () => LD.say(w.s, { force: true }) }, h('b', { html: charsHTML(w.s, w.n) }), h('span', { html: pinyinHTML(w.n) }), h('span', { class: 'dim' }, w.m[0]), h('i', { class: `lv l${lv}` }));
        }))));
    }
  }
  const BEYOND = [
    'Get the tones into your ears: listen to slow Mandarin for a few minutes a day (Mandarin Corner and Comprehensible Chinese on YouTube have beginner videos) and copy the melody out loud.',
    'Band 1: a language partner on HelloTalk, or a teacher on italki for 30 minutes a week, to use your first 500 words out loud.',
    'Band 2: graded readers — Mandarin Companion level 0 and Du Chinese “Newbie” stories use only words around this level.',
    'Band 3: Du Chinese Elementary, Mandarin Corner’s beginner interviews, and a weekly conversation lesson. Try a mock HSK 3 test.',
    'Band 4: Mandarin Companion level 1–2, the sitcom 家有儿女 (Home with Kids) with Chinese subtitles, and the Slow Chinese (慢速中文) podcast.',
    'Band 5: TV shows with Chinese subtitles, The Chairman’s Bao news, and longer graded novels. Speak in Chinese only, one lesson a week.',
    'Band 6: native podcasts and dramas without English subtitles; write a short diary in Chinese and have it corrected.',
    'Bands 7–9: you are reading and listening to native material — keep the desk for the rare words it surfaces and live in the language.',
  ];
  function renderRight() {
    const R = ui.right; R.innerHTML = '';
    // character of the day: the next not-yet-featured character from words already met
    const day = LD.today();
    if (!S.notes.cod[day]) {
      const featured = new Set(Object.values(S.notes.cod));
      const met = W.filter((w) => introduced(w.i)).map((w) => w.s).join('') || W.slice(0, 30).map((w) => w.s).join('');
      S.notes.cod[day] = [...met].find((c) => C[c] && C[c].n && !featured.has(c)) || '人';
      LD.save();
    }
    const ch = S.notes.cod[day], d = C[ch] || {};
    const anim = h('div', { class: 'cod' });
    const uses = W.filter((w) => w.s.includes(ch) && (introduced(w.i) || w.l <= 2)).slice(0, 4);
    R.append(LD.section(LD.t('zh.charOfDay'), anim, charBreakdown(ch) || '',
      h('div', { class: 'uses' }, uses.map((w) => h('div', { class: 'wl', onclick: () => LD.say(w.s, { force: true }) }, h('b', {}, w.s), h('span', { html: pinyinHTML(w.n) }), h('span', { class: 'dim' }, w.m[0]))))));
    if (window.HanziWriter && d.n) {
      const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
      const hw = HanziWriter.create(anim, ch, { width: 150, height: 150, padding: 6, strokeColor: '#f3efe8', radicalColor: accent, outlineColor: 'rgba(255,255,255,.1)',
        strokeAnimationSpeed: 0.8, delayBetweenStrokes: 220, delayBetweenLoops: 2500, charDataLoader: (c2, onLoad) => LD.strokesFor(c2, d.l).then(onLoad) });
      hw.loopCharacterAnimation();
    }
    const r = LD.dayRec(), words = Object.keys(S.cards).filter((id) => /^w:\d+:listen$/.test(id)).length;
    const solid = Object.entries(S.cards).filter(([id, c]) => /:read$/.test(id) && LD.level(c) >= 3).length;
    R.append(LD.section(LD.t('desk.today'),
      h('div', { class: 'stat' }, LD.t('desk.answers'), h('b', {}, `${r.answers}${r.answers ? LD.t('desk.right', { n: Math.round(100 * r.right / r.answers) }) : ''}`)),
      h('div', { class: 'stat' }, LD.t('desk.studyTime'), h('b', {}, LD.t('desk.min', { n: Math.round(r.secs / 60) }))),
      h('div', { class: 'stat' }, LD.t('desk.newToday'), h('b', {}, `${r.new}`)),
      h('div', { class: 'stat' }, LD.t('desk.wordsSolid'), h('b', {}, `${words} · ${solid}`)),
      h('div', { class: 'stat' }, LD.t('zh.charsWritten'), h('b', {}, `${Object.keys(S.cards).filter((id) => id.startsWith('c:')).length}`))));
    R.append(LD.section(LD.t('desk.weeks'), LD.heatmap()));
    R.append(LD.section(LD.t('desk.beyond'), h('p', { class: 'dim small' }, BEYOND[lessonsDone() ? currentBand() : 0])));
  }

  refresh();
  setInterval(refresh, 60e3);
  run('study');
})();
