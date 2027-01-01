// Japanese desk. The method:
//  0. Learners who can't read kana yet start with the kana course: hiragana first, then words begin while katakana
//     carries on (ja/kana.js has the kana and their memory hints).
//  1. Words in JLPT order (N5 → N1, ~8,000), each a set of skills scheduled separately: listen (sound → meaning),
//     read (kanji → reading, typed in romaji or kana), and recall (meaning → say it).
//  2. Each kanji is taught just before the first word that uses it: meaning, readings and stroke order, then
//     practised as its own card (kanji → meaning) and, for N5–N3, written stroke by stroke.
//  3. Graded input: reading, listening and shadowing use only sentences made of words already met (at most one new).
//     Furigana show only over words that aren't solid yet.
'use strict';
(async () => {
  const { h, $, shuffle, pick, sleep } = LD;
  const S = LD.load('ja');
  LD.offerPractice('write');
  S.notes.kod = S.notes.kod || {};
  // the light theme needs a denser glass than the dark desks to keep text readable over dark wallpapers (set once)
  if (!S.notes.lightGlass) { S.notes.lightGlass = 1; S.settings.glass = 0.5; }
  const BANDS = ['', 'N5', 'N4', 'N3', 'N2', 'N1', LD.t('ja.other')];
  const CODE = 'ja-JP';
  const params = new URLSearchParams(location.search);
  const inDaydesk = params.get('host') === 'daydesk';
  const TITLE = `${inDaydesk ? 'Daydesk' : 'LanguageDesk'} · ${LD.t('lang.ja')}`;

  const ui = LD.frame({
    title: TITLE, native: '日本語', code: CODE, theme: 'ja', wallpaper: window.DAYDESK_FEED?.wall?.file || '../wallpapers/japanese.jpg',
    modes: [
      { id: 'study', label: `学 ${LD.t('desk.mode.study')}`, hint: LD.t('ja.hint.study') },
      { id: 'kanji', label: `漢字 ${LD.t('ja.mode.kanji')}`, hint: LD.t('ja.hint.kanji') },
      { id: 'read', label: `読 ${LD.t('desk.mode.read')}`, hint: LD.t('zh.hint.read') },
      { id: 'listen', label: `聞 ${LD.t('desk.mode.listen')}`, hint: LD.t('zh.hint.listen') },
      { id: 'speak', label: `話 ${LD.t('desk.mode.speak')}`, hint: LD.t('zh.hint.speak') },
      { id: 'write', label: `書 ${LD.t('desk.mode.write')}`, hint: LD.t('ja.hint.write') },
    ],
  });
  ui.stage.append(h('div', { class: 'notice' }, h('h2', {}, '読み込み中…'), h('p', {}, LD.t('desk.loading', { n: '8,000' }))));
  const D = await LD.dataReady;
  const W = D.words, K = D.kanji, SEN = D.sentences;

  // ---------- Daydesk (?host=daydesk): its wallpaper feed, and a button back to its home page ----------
  // Commands reach Daydesk.exe through the document title (its DeskForm watches for "##<seq> <cmd> <arg>").
  let seq = 0;
  function toDaydesk(cmd, arg = '') {
    document.title = `${TITLE} ##${++seq} ${cmd} ${arg}`;
    setTimeout(() => { document.title = TITLE; }, 600);
  }
  if (inDaydesk) {
    let wall = '';
    const poll = () => {
      const s = h('script', { src: `feed.js?t=${Date.now()}` });
      s.onload = s.onerror = () => {
        s.remove();
        const w = window.DAYDESK_FEED?.wall;
        if (w && w.file && w.file !== wall) { wall = w.file; document.body.style.setProperty('--wall', `url("${w.file}")`); }
      };
      document.head.append(s);
    };
    poll(); setInterval(poll, 30000);
    // in the top bar, so it is in sight on any screen size
    const gear = document.querySelector('header.top button.gear');
    gear.before(h('button', { class: 'ghost home', title: LD.t('ja.homeTitle'), onclick: () => toDaydesk('profile', 'home') }, LD.t('ja.home')));
  }

  // ---------- kana ----------
  // SOUND-MATCH-START
  const hasKanji = (s) => /[\u4e00-\u9fff々]/.test(s);
  // tests/speech/run-ja.mjs runs this block on its own, with W and K
  const hira = (s) => String(s).replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const kata = (s) => String(s).replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const VOWEL = {};
  'あかさたなはまやらわがざだばぱぁゃ'.split('').forEach((c) => (VOWEL[c] = 'あ'));
  'いきしちにひみりぎじぢびぴぃ'.split('').forEach((c) => (VOWEL[c] = 'い'));
  'うくすつぬふむゆるぐずづぶぷぅゅ'.split('').forEach((c) => (VOWEL[c] = 'う'));
  'えけせてねへめれげぜでべぺぇ'.split('').forEach((c) => (VOWEL[c] = 'え'));
  'おこそとのほもよろをごぞどぼぽぉょ'.split('').forEach((c) => (VOWEL[c] = 'お'));
  // コーヒー and こおひい are the same sounds: the long mark becomes the vowel before it
  const longOut = (s) => [...s].reduce((o, c) => o + (c === 'ー' && o ? (VOWEL[o[o.length - 1]] || '') : c), '');
  const norm = (s) => longOut(hira(String(s).normalize('NFKC'))).replace(/[\s・、。！？!?.,'’"「」~～〜()（）]/g, '');
  const readings = (w) => [w.r, ...(w.ra || [])];
  const forms = (w) => [w.s, ...(w.alt || [])];
  // Compared by sound: Whisper writes what it hears in kanji or kana, whichever it guesses, and its kanji can be
  // other ones with the same sound (橋 for 箸, 会う for 合う). So what it wrote is read back as kana in every way
  // the word list and the kanji readings allow, and the answer counts when one of those readings has the word.
  const VOICED = { か: 'が', き: 'ぎ', く: 'ぐ', け: 'げ', こ: 'ご', さ: 'ざ', し: 'じ', す: 'ず', せ: 'ぜ', そ: 'ぞ', た: 'だ', ち: 'ぢ', つ: 'づ', て: 'で', と: 'ど', は: 'ば', ひ: 'び', ふ: 'ぶ', へ: 'べ', ほ: 'ぼ' };
  const HALF = { は: 'ぱ', ひ: 'ぴ', ふ: 'ぷ', へ: 'ぺ', ほ: 'ぽ' };
  const DIGITS = { 0: ['ぜろ', 'れい'], 1: ['いち', 'いっ'], 2: ['に'], 3: ['さん'], 4: ['よん', 'よ', 'し'], 5: ['ご'], 6: ['ろく', 'ろっ'], 7: ['なな', 'しち'], 8: ['はち', 'はっ'], 9: ['きゅう', 'く'] };
  let SOUNDS = null;
  function soundIndex() {
    const m = new Map();
    const add = (surface, rd) => {
      const k = norm(surface), r = norm(rd);
      if (!k || !r || !/[^\u3041-\u3096]/.test(k)) return;      // kana are matched as they are
      if (!m.has(k)) m.set(k, new Set());
      m.get(k).add(r);
    };
    for (const w of W) for (const f of [w.s, ...(w.alt || [])]) for (const r of [w.r, ...(w.ra || [])]) add(f, r);
    for (const [c, k] of Object.entries(K)) {
      for (const r of [...(k.on || []), ...(k.kun || [])]) {
        const [stem, oku] = r.replace(/-/g, '').split('.');
        add(c, stem);
        if (oku) add(c + oku, stem + oku);
        // sound changes inside compounds: 学校 がっこう (く→っ), 三本 さんぼん (rendaku and handakuten)
        if (/[くちつき]$/.test(stem)) add(c, stem.slice(0, -1) + 'っ');
        if (VOICED[stem[0]]) add(c, VOICED[stem[0]] + stem.slice(1));
        if (HALF[stem[0]]) add(c, HALF[stem[0]] + stem.slice(1));
      }
    }
    m.set('々', new Set());          // repeats the kanji before it: handled in soundHas
    let longest = 1;
    for (const k of m.keys()) longest = Math.max(longest, k.length);
    return { m, longest };
  }
  // loose: voicing and vowel length don't count (バッグ/バック, ふりたて/ふりだて, てめえ/てめ), which Whisper often
  // gets wrong on real voices. Used for whole sentences only; a word card asks for the word exactly.
  const fold = (s) => [...s.normalize('NFD').replace(/[\u3099\u309a]/g, '').normalize('NFC')].filter((c, i, a) => !(i && VOWEL[a[i - 1]] === c && 'あいうえお'.includes(c))).join('');
  // Does some reading of `heard` contain `reading` (kana)? A walk over heard text and reading together.
  function soundHas(heard, reading, loose = false) {
    SOUNDS ??= soundIndex();
    const f = loose ? fold : (x) => x;
    const h = [...norm(heard)], r = f(norm(reading));
    if (!h.length || !r) return false;
    const seen = new Set(), todo = [];
    for (let i = 0; i < h.length; i++) todo.push([i, 0]);
    while (todo.length) {
      const [i, j] = todo.pop();
      if (j === r.length) return true;
      if (i >= h.length) continue;
      const key = i * 1000 + j;
      if (seen.has(key)) continue;
      seen.add(key);
      const c = h[i];
      const fc = f(c);
      if (!fc && loose) todo.push([i + 1, j]);
      else if (fc === r.slice(j, j + fc.length)) todo.push([i + 1, j + fc.length]);
      for (const d of DIGITS[c] || []) if (r.startsWith(f(d), j)) todo.push([i + 1, j + f(d).length]);
      for (let len = Math.min(SOUNDS.longest, h.length - i); len >= 1; len--) {
        let sub = h.slice(i, i + len).join('');
        if (sub[0] === '々' && i > 0) sub = h[i - 1] + sub.slice(1);
        for (const rd of SOUNDS.m.get(sub) || []) { const fr = f(rd); if (r.startsWith(fr, j)) todo.push([i + len, j + fr.length]); }
      }
    }
    return false;
  }
  // スモー, すもう and すもお are one spelling of the same long vowel; so are ええ and えい
  const longSame = (s) => [...s].map((c, i, a) => (i && 'うい'.includes(c) && VOWEL[a[i - 1]] === (c === 'う' ? 'お' : 'え') ? VOWEL[a[i - 1]] : c)).join('');
  function heardWord(heard, w) {
    // Whisper sometimes answers in romaji (Rainichi): read it as kana
    if (/[a-z]/i.test(heard)) heard = toKana(heard.replace(/[^a-z' -]/gi, ' ').replace(/\s+/g, ''));
    const hn = norm(heard);
    if (!hn) return false;
    if (forms(w).some((f) => hn.includes(norm(f)))) return true;
    if (readings(w).some((r) => soundHas(heard, r))) return true;
    return readings(w).some((r) => longSame(hn).includes(longSame(norm(r))));
  }
  // Each word counts as said when the text has it in either spelling (食べる or たべる) or by sound
  function shadowScore(heard, sen) {
    const hn = norm(heard);
    const parts = sen.k.filter(([tok]) => norm(tok)).map(([tok, rd, x]) => {
      const spell = [norm(tok), x >= 0 ? norm(W[x].s) : null].filter(Boolean);
      const sound = rd ? norm(rd) : /[^\u3041-\u3096]/.test(norm(tok)) ? null : norm(tok);
      // 良い said as いい: the word's other readings count when the token is the word as listed
      const sounds = [sound, ...(x >= 0 && forms(W[x]).some((f) => norm(f) === norm(tok)) ? readings(W[x]).map(norm) : [])].filter(Boolean);
      return { tok, hit: spell.some((o) => hn.includes(o)) || sounds.some((o) => soundHas(heard, o, true)), n: norm(tok).length, content: x >= 0 || hasKanji(tok) };
    });
    const total = parts.reduce((a, p) => a + p.n, 0) || 1;
    const score = parts.reduce((a, p) => a + (p.hit ? p.n : 0), 0) / total;
    // a particle or ending may slip, but every word has to be there: 80 % of 先生です is still the wrong word
    return { parts, score, ok: score >= 0.75 && parts.every((p) => p.hit || !p.content) };
  }

  const ROMA = {
    a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お', ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ', sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ',
    ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と', na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の', ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ',
    ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も', ya: 'や', yu: 'ゆ', yo: 'よ', ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ', la: 'ら', li: 'り', lu: 'る', le: 'れ', lo: 'ろ',
    wa: 'わ', wi: 'うぃ', we: 'うぇ', wo: 'を', ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご', za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
    da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど', ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ', pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
    va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ', ja: 'じゃ', ju: 'じゅ', je: 'じぇ', jo: 'じょ',
    sha: 'しゃ', shu: 'しゅ', she: 'しぇ', sho: 'しょ', cha: 'ちゃ', chu: 'ちゅ', che: 'ちぇ', cho: 'ちょ', tsa: 'つぁ', thi: 'てぃ', dhi: 'でぃ', twu: 'とぅ',
    xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ', xtu: 'っ', xtsu: 'っ', xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', nn: 'ん', "n'": 'ん', '-': 'ー',
  };
  for (const [c, k] of Object.entries({ k: 'き', s: 'し', t: 'ち', n: 'に', h: 'ひ', m: 'み', r: 'り', g: 'ぎ', z: 'じ', d: 'ぢ', b: 'び', p: 'ぴ', j: 'じ', c: 'ち' })) {
    ROMA[`${c}ya`] = `${k}ゃ`; ROMA[`${c}yu`] = `${k}ゅ`; ROMA[`${c}yo`] = `${k}ょ`;
  }
  // romaji as typed on an English keyboard: kyou, gakkou, konnichiwa, sen'en, ra-men
  function toKana(input) {
    const s = input.toLowerCase().normalize('NFKC');
    let out = '', i = 0;
    while (i < s.length) {
      const c = s[i];
      if (!/[a-z'\-]/.test(c)) { out += c; i++; continue; }
      if (c !== 'n' && /[bcdfghjklmpqrstvwxyz]/.test(c) && s[i + 1] === c) { out += 'っ'; i++; continue; }
      if (c === 'n' && (i + 1 >= s.length || !/[aiueoy'n]/.test(s[i + 1]))) { out += 'ん'; i++; continue; }
      // konnichiwa: learners write one n for ん before a syllable that starts with n (an IME wants konnnichiwa)
      if (c === 'n' && s[i + 1] === 'n' && /[aiueoy]/.test(s[i + 2] || '')) { out += 'ん'; i++; continue; }
      let hit = false;
      for (let len = 4; len >= 1; len--) {
        const k = ROMA[s.slice(i, i + len)];
        if (k) { out += k; i += len; hit = true; break; }
      }
      if (!hit) { out += c; i++; }
    }
    return out;
  }
  // Word cards also ask Whisper how well the word itself fits the recording (whisper.js, forced scoring), next to
  // what it wrote and next to words one sound away. A short word said right often comes out as a near-homophone
  // (二 as み, 十 as 2) but still scores close to that; said as はし, はち scores lower than はし does.
  const wordTexts = (w) => [...new Set([...forms(w), ...readings(w)])];
  function wordRivals(w) {
    const mine = new Set(readings(w).map(norm)), out = [];
    for (const r of mine) {
      for (const o of W) {
        const ro = norm(o.r);
        if (o.x || mine.has(ro) || ro.length !== r.length || out.includes(o)) continue;
        let diff = 0;
        for (let i = 0; i < r.length && diff < 2; i++) diff += r[i] !== ro[i];
        if (diff === 1) out.push(o);
      }
    }
    return out.sort((a, b) => a.l - b.l || a.i - b.i).slice(0, 8);
  }
  // what LD.hear scores: the word's own texts first, then each rival's reading
  function wordChecks(w) {
    const own = wordTexts(w);
    return { texts: [...own, ...wordRivals(w).map((o) => o.r)], own: own.length };
  }
  // tuned on 90 real recordings, confirmed on 87 others (tests/speech/run-ja.mjs SWEEP=1)
  const FIT = { free: 2, rival: 0.5 };
  const USE_FIT = true;
  function fitsWord(fit, own) {
    if (!fit) return false;
    const me = Math.max(...fit.scores.slice(0, own)), rival = Math.max(-Infinity, ...fit.scores.slice(own));
    return me >= fit.free - FIT.free && me >= rival + FIT.rival;
  }
  // SOUND-MATCH-END
  const answerKana = (given) => norm(/[a-z]/i.test(given) ? toKana(given) : given);

  // ---------- words ----------
  const wordCard = (i, skill) => LD.card(`w:${i}:${skill}`);
  // words below the starting level count as known, unless a quick check found a gap (levels.js)
  let LV;
  const introduced = (i) => !!wordCard(i, 'listen') || LV.assumed(i);
  const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];
  const CUTS = LEVELS.map((_, k) => W.filter((w) => w.l <= k + 1).length);
  const kanjiCard = (c, skill) => LD.card(`k:${c}:${skill}`);
  const kanjiMet = (c) => !!kanjiCard(c, 'meaning');
  const kanjiOf = (s) => [...new Set([...s].filter((c) => K[c] && c !== '々'))];
  const written = (w) => (w.uk ? w.r : w.s);          // usually-kana words are shown (and checked) in kana
  const show = (w) => (w.x ? `～${written(w)}` : written(w));

  // furigana: the kana in the word line up with the kana in its reading, so only the kanji runs get ruby
  function ruby(surface, reading) {
    if (!reading || !hasKanji(surface)) return esc(surface);
    const runs = surface.match(/[\u4e00-\u9fff々ヶ]+|[^\u4e00-\u9fff々ヶ]+/g);
    const re = new RegExp(`^${runs.map((r) => (hasKanji(r) ? '(.+?)' : `(${hira(r).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`)).join('')}$`);
    const m = re.exec(hira(reading));
    if (!m) return `<ruby>${esc(surface)}<rt>${esc(reading)}</rt></ruby>`;
    return runs.map((r, i) => (hasKanji(r) ? `<ruby>${esc(r)}<rt>${esc(m[i + 1])}</rt></ruby>` : esc(r))).join('');
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const solid = (i) => LD.level(wordCard(i, 'read')) >= 2;
  const wordHTML = (w, furi = true) => (furi && !w.uk ? ruby(show(w), w.r) : esc(show(w)));

  function currentBand() {
    for (let b = 1; b <= 5; b++) {
      const ws = W.filter((w) => w.l === b);
      if (ws.filter((w) => introduced(w.i)).length < ws.length * 0.9) return b;
    }
    return 5;
  }
  function nextNewWord() {
    const q = (S.notes.queue || []).find((i) => !wordCard(i, 'listen'));   // gaps from the quick checks
    if (q != null) return W[q];
    S.notes.next = Math.max(S.notes.next || 0, LV.startCut());
    while (S.notes.next < W.length && introduced(S.notes.next)) S.notes.next++;
    return W[S.notes.next];
  }
  function distractors(w, n = 3) {
    const pool = W.filter((x) => x.i !== w.i && Math.abs(x.l - w.l) <= 1 && x.m[0] !== w.m[0] && x.s !== w.s);
    const near = pool.filter((x) => Math.abs(x.i - w.i) < 500);
    return shuffle(near.length >= n ? near : pool).slice(0, n);
  }

  // ---------- sentences ----------
  function sentenceHTML(sen, { furi = 'weak', target = -1 } = {}) {
    return sen.k.map(([tok, rd, x]) => {
      const want = rd && (furi === 'all' || (furi === 'weak' && (x < 0 || !solid(x))));
      const inner = want ? ruby(tok, rd) : esc(tok);
      if (x === -2) return inner;
      const cls = x === target ? 'tok hit' : x === -1 || (x >= 0 && !introduced(x)) ? 'tok new' : 'tok';
      return `<span class="${cls}" data-i="${x}" data-t="${esc(tok)}" data-r="${esc(rd)}">${inner}</span>`;
    }).join('');
  }
  const sentenceReading = (sen) => sen.k.map(([tok, rd]) => rd || tok).join('');
  function glossOnClick(el) {
    el.addEventListener('click', (e) => {
      const t = e.target.closest('.tok');
      if (!t) return;
      document.querySelectorAll('.gloss').forEach((g) => g.remove());
      const i = +t.dataset.i, w = i >= 0 ? W[i] : null;
      LD.say(w ? w.s : t.dataset.t, { force: true });
      const box = h('div', { class: 'gloss' }, h('b', { html: w ? wordHTML(w) : ruby(t.dataset.t, t.dataset.r) }), ' ',
        h('div', {}, w ? `${w.m.slice(0, 3).join('; ')} · ${BANDS[w.l]}` : LD.t('ja.notInList')));
      t.append(box);
      setTimeout(() => box.remove(), 4500);
    });
  }
  function sentencesWith(pred, { maxUnknown = 1 } = {}) {
    const band = currentBand(), out = [];
    for (let si = 0; si < SEN.length; si++) {
      const s = SEN[si];
      if (s.l > band) break;
      if (!pred(s, si)) continue;
      let unknown = 0;
      for (const [, , x] of s.k) if (x === -1 || (x >= 0 && !introduced(x))) unknown++;
      if (unknown <= maxUnknown) out.push(si);
    }
    return out;
  }

  // ---------- kanji ----------
  // KANJIDIC writes okurigana after a dot (ひと.つ) and affixes with a dash (-び)
  const kun = (r) => r.replace(/^-|-$/g, '…').replace(/\.(.+)$/, '($1)');
  function kanjiInfo(c, { words: nWords = 4 } = {}) {
    const d = K[c];
    if (!d) return null;
    const uses = (d.w || []).map((i) => W[i]).filter(Boolean).slice(0, nWords);
    return h('div', { class: 'kinfo' },
      h('div', { class: 'big' }, c),
      h('div', {},
        h('div', { class: 'km' }, d.m.join(', ') || '—', h('span', { class: 'tag' }, BANDS[d.l] || ''), d.st ? h('span', { class: 'dim small' }, ` ${LD.t(d.st === 1 ? 'ja.strokes.one' : 'ja.strokes', { n: d.st })}`) : ''),
        d.on.length ? h('div', { class: 'kr' }, h('small', {}, 'ON'), ' ', d.on.map(kata).join('、')) : null,
        d.kun.length ? h('div', { class: 'kr' }, h('small', {}, 'kun'), ' ', d.kun.map(kun).join('、')) : null,
        uses.length ? h('div', { class: 'uses' }, uses.map((w) => h('span', { class: 'use', onclick: () => LD.say(w.s, { force: true }), title: w.m[0], html: `${wordHTML(w)} <small>${esc(w.m[0])}</small>` }))) : null));
  }
  function strokeAnim(box, c, size = 150, loop = true) {
    if (!window.HanziWriter || !K[c] || !K[c].n) return null;
    const css = getComputedStyle(document.body);
    const hw = HanziWriter.create(box, c, {
      width: size, height: size, padding: 6, strokeColor: css.getPropertyValue('--ink').trim(), outlineColor: css.getPropertyValue('--faint').trim(),
      strokeAnimationSpeed: 0.9, delayBetweenStrokes: 200, delayBetweenLoops: 2500, charDataLoader: (c2, onLoad) => LD.strokesFor(c2, K[c2].l).then(onLoad),
    });
    if (loop) hw.loopCharacterAnimation(); else hw.animateCharacter();
    return hw;
  }
  function kanjiDistractors(c, n = 3) {
    const d = K[c];
    const pool = Object.keys(K).filter((x) => x !== c && K[x].m.length && Math.abs(K[x].l - d.l) <= 1 && K[x].m[0] !== d.m[0]);
    const met = pool.filter(kanjiMet);
    return shuffle(met.length >= n * 2 ? met : pool).slice(0, n);
  }

  // ---------- the stage ----------
  let gen = 0, mode = 'study';
  function clear() { ui.stage.innerHTML = ''; LD.keys(null); document.querySelectorAll('.gloss').forEach((g) => g.remove()); }
  const card = (...kids) => { const c = h('div', { class: 'card' }, ...kids); ui.stage.append(c); return c; };
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r' && !(e.target instanceof HTMLInputElement)) { const b = ui.stage.querySelector('.speak'); if (b) b.click(); }
  });
  function done(ok) { LD.answered(ok); LD.active(); refresh(); }
  LV = LD.levels({ key: 'ja', W, labels: LEVELS, cuts: CUTS, notes: Object.fromEntries(LEVELS.map((l, k) => [l, LD.t(`jlpt.${k + 1}`)])),
    show: (w) => wordHTML(w), say: (w) => LD.say(w.r), learned: (i) => !!wordCard(i, 'listen'), card, done, distractors: (w) => distractors(w),
    onStart: () => { if (mode === 'study') run('study'); else refresh(); } });
  function feedback(r, html) { return h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : r.partial ? 'close' : 'no'}`, html }); }
  const wordLine = (w) => `<span class="big">${wordHTML(w)}</span> ${esc(w.m.slice(0, 3).join('; '))}`;

  // ---------- kanji tasks ----------
  async function kanjiIntro(c, forWord = null) {
    const anim = h('div', { class: 'kanim' });
    const k = card(h('div', { class: 'kind' }, `${LD.t('ja.newKanji')} · ${BANDS[K[c].l]}`), h('div', { class: 'kintro' }, anim, kanjiInfo(c, { words: 5 })),
      forWord ? h('div', { class: 'sub' }, LD.t('ja.comingUp'), h('b', { html: wordHTML(forWord) }), ` (${forWord.m[0]})`) : null);
    strokeAnim(anim, c, 200);
    await LD.next(k, { label: LD.t('desk.gotIt') });
    LD.grade(`k:${c}:meaning`, 3);
  }
  async function kanjiMeaningTask(c) {
    const opts = shuffle([c, ...kanjiDistractors(c)]);
    const k = card(h('div', { class: 'kind' }, LD.t('ja.kanjiMeaning')), h('div', { class: 'prompt jabig' }, c));
    const r = await LD.choice(k, opts, opts.indexOf(c), { label: (x) => K[x].m.slice(0, 2).join(', ') });
    LD.grade(`k:${c}:meaning`, LD.gradeOf(r, { fast: 3000 })); done(r.ok);
    k.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, kanjiInfo(c, { words: 3 })));
    await LD.next(k, { auto: r.ok ? 1800 : 0 });
  }
  async function writeTask(c) {
    const d = K[c];
    const w = (d.w || []).map((i) => W[i]).find((x) => introduced(x.i)) || W[(d.w || [])[0]];
    const box = h('div', { class: 'writer' });
    const status = h('span', { class: 'sub' }, LD.t('desk.drawHow'));
    let hinted = false, writer;
    const outline = h('button', { class: 'ghost', onclick: () => { hinted = true; writer.showOutline(); } }, LD.t('desk.showOutline'));
    const k = card(h('div', { class: 'kind' }, LD.t('desk.writeIt')),
      h('div', { class: 'meaning' }, h('b', {}, d.m.join(', ')), d.on.length ? h('span', { class: 'dim' }, `  ${d.on.map(kata).join('、')}`) : ''),
      w ? h('div', { class: 'sub' }, LD.t('desk.asIn'), h('span', { html: ruby(w.s, w.r).replace(c, `<b class="blank">＿</b>`) }), ` (${w.m[0]})`) : null,
      box, h('div', { class: 'wtools' }, status, outline));
    const css = getComputedStyle(document.body);
    const accent = css.getPropertyValue('--accent').trim();
    // the pad takes the room left on screen (up to 300 px), so the instruction under it and "Show outline" stay in
    // view on short screens too (125 % scaling on a laptop): 56 is the stage's own padding, 20 to spare
    const stage = k.closest('.stage');
    const size = Math.round(Math.max(140, Math.min(300, stage ? stage.clientHeight - 56 - k.offsetHeight - 20 : 300)));
    writer = HanziWriter.create(box, c, {
      width: size, height: size, padding: 10, showCharacter: false, showOutline: false, strokeColor: css.getPropertyValue('--ink').trim(), drawingColor: accent,
      highlightColor: accent, outlineColor: css.getPropertyValue('--faint').trim(), drawingWidth: Math.round(22 * size / 300), showHintAfterMisses: 2,
      charDataLoader: (c2, onLoad) => LD.strokesFor(c2, K[c2].l).then(onLoad),
    });
    const r = await new Promise((res) => {
      const t0 = performance.now();
      writer.quiz({ onComplete: ({ totalMistakes }) => res({ ok: totalMistakes <= 3, hinted: hinted || totalMistakes > 0, mistakes: totalMistakes, ms: performance.now() - t0 }) });
    });
    status.textContent = r.mistakes ? LD.t(r.mistakes === 1 ? 'desk.slips.one' : 'desk.slips', { n: r.mistakes }) : LD.t('desk.perfect');
    LD.grade(`k:${c}:write`, r.ok ? (r.hinted ? 2 : 3) : 1); done(r.ok);
    if (w) LD.say(w.s);
    await LD.next(k, { auto: r.ok ? 1200 : 0 });
  }

  // ---------- word tasks ----------
  async function introTask(w) {
    for (const c of w.uk ? [] : kanjiOf(w.s)) {
      if (!kanjiMet(c) && K[c].m.length) { await kanjiIntro(c, w); clear(); }
    }
    const ex = w.ex >= 0 ? SEN[w.ex] : null;
    const c = card(
      h('div', { class: 'kind' }, `${LD.t('desk.newWord')} · ${BANDS[w.l]}`),
      h('div', { class: 'prompt jabig', html: wordHTML(w) }),
      h('div', { class: 'sub' }, h('span', { class: 'reading' }, w.r), ' ', LD.speakBtn(w.s), w.sv ? h('span', { class: 'tag' }, LD.t('ja.suruVerb')) : ''),
      h('div', { class: 'meaning' }, w.m.slice(0, 3).join(' · ')),
      w.uk ? h('div', { class: 'sub' }, LD.t('ja.usuallyKana'), w.s) : w.alt ? h('div', { class: 'sub' }, LD.t('ja.alsoWritten'), w.alt.join('、')) : null,
      !w.uk && kanjiOf(w.s).length ? h('div', { class: 'kchips' }, kanjiOf(w.s).map((k) => h('span', { class: 'kchip', title: K[k].m.join(', ') }, h('b', {}, k), h('small', {}, K[k].m[0] || '')))) : null,
      ex ? h('div', { class: 'example' }, h('div', { class: 'jasen', html: sentenceHTML(ex, { furi: 'all', target: w.i }) }), h('div', { class: 'dim' }, ex.e), LD.speakBtn(ex.j, { rate: 0.85 })) : null,
    );
    if (ex) glossOnClick($('.jasen', c));
    LD.say(w.s, { force: true }).then(() => ex && sleep(400).then(() => mode === 'study' && LD.say(ex.j, { rate: 0.85 })));
    await LD.next(c, { label: LD.t('desk.gotIt') });
    LD.grade(`w:${w.i}:read`, 3);
    clear();
    await listenTask(w, true);
  }
  async function listenTask(w, first) {
    const opts = shuffle([w, ...distractors(w)]);
    const c = card(h('div', { class: 'kind' }, LD.t(first ? 'desk.checkHeard' : 'desk.mode.listen')), h('div', { class: 'prompt' }, LD.speakBtn(w.s)), h('div', { class: 'sub' }, LD.t('desk.pickMeaning')));
    LD.say(w.s, { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => x.m[0] });
    LD.grade(`w:${w.i}:listen`, LD.gradeOf(r, { fast: 3500 })); done(r.ok);
    c.append(feedback(r, wordLine(w)));
    if (!r.ok) LD.say(w.s, { force: true });
    await LD.next(c, { auto: r.ok ? 1200 : 0 });
  }
  function checkReading(given, w) {
    const g = answerKana(given), want = readings(w).map(norm);
    if (want.includes(g)) return { ok: true };
    // the usual slips: a missing small っ, or a long vowel typed short (きょう / きょ)
    const loose = (s) => s.replace(/っ/g, '').replace(/([あいうえお])\1/g, '$1').replace(/([おこそとのほもよろごぞどぼぽょ])う/g, '$1').replace(/([えけせてねへめれげぜでべぺ])い/g, '$1');
    if (want.some((x) => loose(x) === loose(g))) return { ok: true, partial: true, message: LD.t('ja.nearly', { reading: readings(w)[0] }) };
    return { ok: false, message: g !== given ? LD.t('ja.youWrote', { text: g }) : '' };
  }
  async function readTask(w) {
    if (!hasKanji(written(w))) return meaningTask(w);
    const c = card(h('div', { class: 'kind' }, LD.t('desk.readIt')), h('div', { class: 'prompt jabig' }, show(w)), h('div', { class: 'sub' }, LD.t('ja.readHow')));
    const r = await LD.typeIn(c, { placeholder: LD.t('ja.readPlaceholder'), check: (g) => checkReading(g, w), lang: 'ja' });
    LD.grade(`w:${w.i}:read`, LD.gradeOf(r, { fast: 5000, slow: 15000 })); done(r.ok);
    c.append(feedback(r, `${wordLine(w)}${r.message ? `<br>${esc(r.message)}` : ''}`));
    LD.say(w.s);
    await LD.next(c, { auto: r.ok && !r.partial ? 1500 : 0 });
  }
  async function meaningTask(w) {
    const opts = shuffle([w, ...distractors(w)]);
    const c = card(h('div', { class: 'kind' }, LD.t('levels.whatMeans')), h('div', { class: 'prompt jabig' }, show(w)));
    const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => x.m[0] });
    LD.grade(`w:${w.i}:read`, LD.gradeOf(r, { fast: 3500 })); done(r.ok);
    c.append(feedback(r, wordLine(w)));
    LD.say(w.s);
    await LD.next(c, { auto: r.ok ? 1200 : 0 });
  }
  async function recallTask(w) {
    const c = card(h('div', { class: 'kind' }, LD.t('ja.recallKind')), h('div', { class: 'prompt small' }, w.m[0]),
      h('div', { class: 'sub' }, w.m.slice(1, 3).join(' · '), w.sv ? LD.t('ja.aSuruVerb') : ''));
    let r;
    const typeIt = () => LD.typeIn(c, { placeholder: LD.t('ja.recallPlaceholder'), check: (g) => checkReading(g, w), lang: 'ja' });
    if (LD.canListen()) {
      const status = h('div', { class: 'sub' });
      const typeInstead = h('button', { class: 'ghost' }, LD.t('ja.typeInstead'));
      const talk = h('button', { class: 'primary' }, LD.t('desk.speak'));
      c.append(h('div', { class: 'row end' }, typeInstead, talk), status);
      r = await new Promise((res) => {
        const t0 = performance.now();
        LD.keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); talk.click(); } });
        talk.onclick = async () => {
          talk.disabled = true; status.textContent = LD.t('desk.listening');
          try {
            const chk = USE_FIT ? wordChecks(w) : { texts: [], own: 0 };
            // the scoring only runs when the written answer isn't already the word: most right answers skip it
            const alts = await LD.hear(CODE, 6000, w.s, { texts: chk.texts, skip: (t) => heardWord(t, w) });
            const hit = alts.some((a) => heardWord(a, w)) || (USE_FIT && fitsWord(alts.fit, chk.own));
            status.textContent = alts.length ? LD.t('desk.heardPlain', { text: alts[0] }) : LD.t('desk.didntCatchShort');
            if (!alts.length) { talk.disabled = false; return; }
            const logId = LD.log({ kind: 'word', target: w.s, reading: w.r, heard: alts[0], ok: hit });
            res(hit ? { ok: true, ms: performance.now() - t0 } : { ok: false, heard: alts[0], ms: performance.now() - t0, logId });
          } catch (e) { status.textContent = e.message + LD.t('desk.typeItInstead'); typeInstead.click(); }
        };
        typeInstead.onclick = async () => { talk.remove(); typeInstead.remove(); res(await typeIt()); };
      });
    } else {
      r = await typeIt();
    }
    const fb = feedback(r, `${wordLine(w)}${r.message ? `<br>${esc(r.message)}` : ''}`);
    c.append(fb);
    LD.say(w.s, { force: true });
    if (!r.ok && r.heard) {
      // recognition can mishear a learner, so the verdict can be overruled after listening
      fb.append(h('div', { class: 'row' }, h('button', { class: 'ghost', onclick: (e) => { r.ok = true; r.partial = true; e.target.disabled = true; fb.className = 'feedback close'; r.logId?.then((id) => LD.logUpdate(id, { overruled: true })); } }, LD.t('desk.saidRight'))));
    }
    await LD.next(c, { auto: r.ok && !r.partial ? 1500 : 0 });
    LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 5000, slow: 15000 })); done(r.ok);
  }

  // ---------- graded input ----------
  async function readingTask() {
    const pool = sentencesWith((s) => s.k.length >= 3);
    if (!pool.length) return emptyNotice(LD.t('desk.later.read'));
    const sen = SEN[pick(pool.slice(-200))];
    const c = card(h('div', { class: 'kind' }, LD.t('desk.mode.read')), h('div', { class: 'jasen big', html: sentenceHTML(sen) }),
      h('div', { class: 'sub' }, LD.t('ja.clickWord')));
    glossOnClick($('.jasen', c));
    const reveal = h('div', { class: 'feedback', style: { display: 'none' } }, sen.e, ' ', LD.speakBtn(sen.j, { rate: 0.9 }));
    c.append(reveal);
    await LD.next(c, { label: LD.t('desk.showMeaning') });
    reveal.style.display = '';
    LD.say(sen.j, { rate: 0.9 });
    const g = await LD.rate(c, [LD.t('desk.read1'), LD.t('desk.read2'), LD.t('desk.read3'), LD.t('desk.read4')]);
    done(g >= 3);
  }
  async function listeningTask() {
    const pool = sentencesWith((s) => s.k.length >= 3, { maxUnknown: 0 });
    if (pool.length < 4) return emptyNotice(LD.t('desk.later.listen'));
    const sen = SEN[pick(pool.slice(-150))];
    const opts = shuffle([sen, ...shuffle(pool.filter((x) => SEN[x].e !== sen.e)).slice(0, 3).map((x) => SEN[x])]);
    const c = card(h('div', { class: 'kind' }, LD.t('desk.mode.listen')), h('div', { class: 'prompt' }, LD.speakBtn(sen.j, { rate: 0.9 })), h('div', { class: 'sub' }, LD.t('desk.whatHeard')));
    LD.say(sen.j, { rate: 0.9, force: true });
    const r = await LD.choice(c, opts, opts.indexOf(sen), { label: (x) => x.e });
    done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, h('div', { class: 'jasen', html: sentenceHTML(sen, { furi: 'all' }) })));
    glossOnClick($('.feedback .jasen', c));
    await LD.next(c);
  }
  async function shadowTask() {
    const pool = sentencesWith((s) => s.k.length >= 3 && s.j.length <= 16, { maxUnknown: 0 });
    if (!pool.length) return emptyNotice(LD.t('desk.later.speak'));
    const sen = SEN[pick(pool.slice(-150))];
    const status = h('div', { class: 'sub' }, LD.t('desk.shadowHow'));
    const c = card(h('div', { class: 'kind' }, LD.t('desk.shadowing')), h('div', { class: 'jasen big', html: sentenceHTML(sen, { furi: 'all' }) }),
      h('div', { class: 'sub' }, sen.e, ' ', LD.speakBtn(sen.j, { rate: 0.85 })), status);
    glossOnClick($('.jasen', c));
    LD.say(sen.j, { rate: 0.85, force: true });
    if (!LD.canListen()) {
      const r = await LD.selfCheck(c, sen.j, { rate: 0.85, maxMs: 12000 });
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
          // the sentence as Whisper's hint: tested on real voices, it writes what was said, not the hint
          const alts = await LD.hear(CODE, 9000, sen.j);
          const best = alts.map((a) => ({ a, m: shadowScore(a, sen) })).sort((x, y) => y.m.ok - x.m.ok || y.m.score - x.m.score)[0] || { a: '', m: shadowScore('', sen) };
          const marked = best.m.parts.map((p) => `<span class="${p.hit ? 'good' : 'bad'}">${esc(p.tok)}</span>`).join('');
          status.innerHTML = `${LD.t('desk.heardPlain', { text: esc(best.a || '…') })}<br><span class="jasen">${marked}</span> — ${Math.round(100 * best.m.score)}%`;
          LD.log({ kind: 'sentence', target: sen.j, heard: alts[0] || '', score: Math.round(100 * best.m.score) / 100, ok: alts.length > 0 && best.m.ok });
          if (!alts.length) { talk.disabled = false; return; }
          res(best.m.ok);
        } catch (e) { status.textContent = e.message; res(null); }
      };
    });
    if (ok != null) done(ok);
    await LD.next(c);
  }
  function emptyNotice(text) {
    card(h('div', { class: 'notice' }, h('h2', {}, 'まだです'), h('p', {}, text)));
    return LD.sleep(1e9);
  }

  // ---------- kana course ----------
  // S.notes.kana: 'learn' (taking the course), 'known' (reads kana), unset for learners from before the course
  // (they read kana). Each kana is one card, kana:<kana>, asked as kana → sound.
  const KANA = [], KANA_BY = {};
  for (const row of LD.kana.rows) {
    for (const [k, r, hint, note, from] of row.items) KANA_BY[k] = KANA[KANA.push({ k, r, hint, note, from, script: row.script, kind: row.kind }) - 1];
  }
  const ALIKE = {};
  const alike = (a, b) => { (ALIKE[a] = ALIKE[a] || new Set()).add(b); (ALIKE[b] = ALIKE[b] || new Set()).add(a); };
  for (const g of LD.kana.alike) for (const a of g) for (const b of g) if (a !== b) alike(a, b);
  for (const it of KANA) if (it.from && it.kind !== 'blend') alike(it.k, it.from);     // が looks like か
  const MARKS = ['double', 'long', 'silent', 'soft'];
  // a small っ looks like つ on its own, so marks are shown in a word, marked in the accent colour
  const MARK_WORD = { っ: 'きって', ッ: 'ベッド', ー: 'コーヒー' };
  const kanaPrompt = (it) => (it.kind === 'mark'
    ? h('div', { class: 'prompt jabig', html: [...MARK_WORD[it.k]].map((ch) => (ch === it.k ? `<b class="mark">${ch}</b>` : ch)).join('') })
    : h('div', { class: 'prompt jabig' }, it.k));
  const kanaOn = () => S.notes.kana === 'learn';
  const kanaCard = (k) => LD.card(`kana:${k}`);
  const kanaMet = (it) => !!kanaCard(it.k);
  // readable: past its first minutes of learning steps
  const kanaRead = (k) => { const c = kanaCard(k); return !!c && c.step < 0; };
  const hiraDone = () => KANA.every((it) => it.script === 'k' || kanaMet(it));
  const kanaNewToday = () => KANA.filter((it) => { const c = kanaCard(it.k); return c && LD.today(c.first) === LD.today(); }).length;
  const kanaSound = (it) => (it.kind === 'mark' ? LD.t(`ja.kana.mark.${it.r[0]}`) : it.r[0]);
  const scriptName = (it) => LD.t(it.script === 'h' ? 'ja.kana.hira' : 'ja.kana.kata');
  function kanaHint(it) {
    if (it.hint) return it.hint;
    if (it.kind === 'mark') return LD.t(`ja.kana.markHint.${it.k}`);
    const base = KANA_BY[it.from];
    if (it.kind === 'blend') return LD.t('ja.kana.blendHint', { base: it.from, small: it.k.slice(1), from: base.r[0], y: `y${it.r[0].slice(-1)}`, to: it.r[0] });
    return LD.t(it.kind === 'round' ? 'ja.kana.roundHint' : 'ja.kana.voicedHint', { base: it.from, from: base.r[0], to: it.r[0] });
  }
  // three wrong options: look-alikes first, then kana already met, never two with the same sound (お / を)
  function kanaOptions(it) {
    const pool = KANA.filter((x) => x.script === it.script && x.kind !== 'mark' && (x.kind === 'blend') === (it.kind === 'blend') && x.k !== it.k);
    const ranked = [...shuffle(pool.filter((x) => ALIKE[it.k]?.has(x.k))), ...shuffle(pool.filter(kanaMet)), ...shuffle(pool)];
    const out = [], sounds = new Set([it.r[0]]);
    for (const x of ranked) if (!sounds.has(x.r[0]) && out.length < 3) { out.push(x); sounds.add(x.r[0]); }
    return shuffle([it, ...out]);
  }
  const sameSound = (it) => KANA.some((x) => x !== it && x.script === it.script && x.r[0] === it.r[0]);
  async function kanaLesson(it, { again = false } = {}) {
    const c = card(h('div', { class: 'kind' }, `${LD.t('ja.kana.new')} · ${scriptName(it)}`), kanaPrompt(it),
      h('div', { class: 'sub' }, h('span', { class: 'reading' }, kanaSound(it)), ' ', it.kind === 'mark' ? '' : LD.speakBtn(it.k)),
      h('div', { class: 'meaning' }, kanaHint(it)), it.note ? h('div', { class: 'sub' }, it.note) : null,
      it.script === 'k' && it.kind !== 'mark' ? h('div', { class: 'sub' }, LD.t('ja.kana.inHira', { k: hira(it.k) })) : null);
    if (it.kind !== 'mark') LD.say(it.k, { force: true });
    await LD.next(c, { label: LD.t('desk.gotIt') });
    clear();
    // from the chart: a kana already met, or a learner not taking the course, gets a question that leaves the
    // schedule alone; on the course, a kana not met yet is learned as usual
    await kanaTask(it, { first: true, practice: again && (kanaMet(it) || !kanaOn()) });
  }
  // practice: extra rounds on kana that aren't due, which leave their schedule alone
  // no peeking: the kana chart hides its readings while a kana question waits for its answer
  const asking = (on) => document.body.classList.toggle('kanaq', on);
  async function kanaTask(it, { first = false, practice = false } = {}) {
    const lv = LD.level(kanaCard(it.k));
    asking(true);
    const kind = h('div', { class: 'kind' }, `${scriptName(it)} · ${LD.t(practice ? 'ja.kana.practice' : first ? 'ja.kana.check' : 'ja.kana.review')}`);
    let c, r;
    if (it.kind === 'mark') {
      const opts = shuffle(MARKS);
      c = card(kind, kanaPrompt(it), h('div', { class: 'sub' }, LD.t('ja.kana.whatDoes', { k: it.k })));
      r = await LD.choice(c, opts, opts.indexOf(it.r[0]), { label: (m) => LD.t(`ja.kana.mark.${m}`) });
    } else if (first || lv < 1 || Math.random() < 0.15) {
      const opts = kanaOptions(it);
      // the other way round, sound → kana, unless another kana has the same sound
      if (!first && !sameSound(it) && Math.random() < 0.5) {
        c = card(kind, h('div', { class: 'prompt' }, it.r[0]), h('div', { class: 'sub' }, LD.t('ja.kana.whichKana', { script: scriptName(it) })));
        r = await LD.choice(c, opts, opts.indexOf(it), { label: (x) => h('span', { class: 'jachoice' }, x.k) });
      } else {
        c = card(kind, h('div', { class: 'prompt jabig' }, it.k), h('div', { class: 'sub' }, LD.t('ja.kana.whatSound')));
        r = await LD.choice(c, opts, opts.indexOf(it), { label: (x) => x.r[0] });
      }
    } else {
      c = card(kind, h('div', { class: 'prompt jabig' }, it.k), h('div', { class: 'sub' }, LD.t('ja.kana.typeSound')));
      r = await LD.typeIn(c, { placeholder: LD.t('ja.kana.typePlaceholder'), check: (g) => ({ ok: it.r.includes(g.toLowerCase().replace(/\s+/g, '').replace(/^n'$/, 'n')) }) });
    }
    asking(false);
    if (!practice) LD.grade(`kana:${it.k}`, LD.gradeOf(r, { fast: 2500, slow: 8000 }));
    done(r.ok);
    c.append(feedback(r, `<span class="big">${it.k}</span> ${esc(kanaSound(it))}${r.ok ? '' : `<br>${esc(kanaHint(it))}`}`));
    if (it.kind !== 'mark') LD.say(it.k, { force: !r.ok });
    await LD.next(c, { auto: r.ok ? 1100 : 0 });
  }
  // a word written only in kana the learner can read; the most common words first, ones not yet read right first
  const kanaUnits = (s) => s.match(/.[ゃゅょャュョ]?/gu) || [];
  function kanaWord() {
    const seen = (S.notes.kanaWords = S.notes.kanaWords || {});
    const ok = W.filter((w) => !w.x && !hasKanji(written(w)) && kanaUnits(written(w)).every((u) => KANA_BY[u] && kanaRead(u))).slice(0, 80);
    if (ok.length < 3) return null;
    return ok.find((w) => !seen[w.i]) || ok.sort((a, b) => seen[a.i] - seen[b.i])[0];
  }
  async function kanaWordTask(w) {
    const c = card(h('div', { class: 'kind' }, LD.t('ja.kana.readWord')), h('div', { class: 'prompt jabig' }, written(w)), h('div', { class: 'sub' }, LD.t('ja.kana.readWordHow')));
    asking(true);
    const r = await LD.typeIn(c, { placeholder: LD.t('ja.kana.typePlaceholder'), check: (g) => checkReading(g, w), lang: 'ja' });
    asking(false);
    if (r.ok) S.notes.kanaWords[w.i] = Date.now();
    done(r.ok);
    c.append(feedback(r, `<span class="big">${esc(written(w))}</span> ${esc(toRomaji(w.r))} · ${esc(w.m.slice(0, 2).join('; '))}${r.message ? `<br>${esc(r.message)}` : ''}`));
    LD.say(w.s, { force: true });
    await LD.next(c, { auto: r.ok && !r.partial ? 1500 : 0 });
  }
  // romaji for the feedback line, from the kana list (って → tte, こーひー → koohii)
  function toRomaji(s) {
    let out = '';
    const u = kanaUnits(hira(s));
    u.forEach((x, i) => {
      if (x === 'っ') { const n = KANA_BY[u[i + 1]]; out += n ? n.r[0][0] : ''; }
      else if (x === 'ー') out += out.slice(-1);
      else out += KANA_BY[x] ? KANA_BY[x].r[0] : x;
    });
    return out;
  }
  // what the course offers next, or null once the day's new kana are in and hiragana is done
  function nextKana() {
    const it = KANA.find((x) => !kanaMet(x));
    const learning = KANA.filter((x) => { const c = kanaCard(x.k); return c && c.step >= 0; }).length;
    if (it && kanaNewToday() < S.settings.newPerDay * 2 && learning < 15) return () => kanaLesson(it);
    if (hiraDone()) return null;
    const w = KANA.filter((x) => kanaRead(x.k)).length >= 15 && Math.random() < 0.6 && kanaWord();
    if (w) return () => kanaWordTask(w);
    const met = KANA.filter(kanaMet);
    if (!met.length) return it ? () => kanaLesson(it) : null;
    // weaker kana come up more often
    const weight = (x) => 1 / (1 + LD.level(kanaCard(x.k)));
    let roll = Math.random() * met.reduce((a, x) => a + weight(x), 0);
    const pickIt = met.find((x) => (roll -= weight(x)) <= 0) || met[0];
    return () => kanaTask(pickIt, { practice: true });
  }
  // new learners: can they read kana? Not yet → the course, from N5
  const kanaAsk = () => S.notes.kana == null && LV.needsSetup();
  async function kanaSetupTask() {
    const c = card(h('div', { class: 'notice' }, h('h2', {}, LD.t('ja.kana.askTitle')), h('p', {}, LD.t('ja.kana.askText'))));
    const learn = await new Promise((res) => {
      const go = (x) => { LD.keys(null); res(x); };
      c.append(h('div', { class: 'levelpick kanaask' },
        h('button', { class: 'choice', onclick: () => go(true) }, h('kbd', {}, 1), h('b', {}, LD.t('ja.kana.askLearn')), h('span', { class: 'dim' }, ` ${LD.t('ja.kana.askLearnSub')}`)),
        h('button', { class: 'choice', onclick: () => go(false) }, h('kbd', {}, 2), h('b', {}, LD.t('ja.kana.askKnown')), h('span', { class: 'dim' }, ` ${LD.t('ja.kana.askKnownSub')}`))));
      LD.keys((e) => { if (e.key === '1' || e.key === '2') { e.preventDefault(); go(e.key === '1'); } });
    });
    S.notes.kana = learn ? 'learn' : 'known';
    LD.save();
    if (learn) LV.setStart('N5');
  }

  // ---------- choosing what comes next ----------
  // kanji to write: N5–N3 kanji whose meaning card is solid
  const writeKanji = () => Object.keys(S.cards).map((id) => id.match(/^k:(.):meaning$/)).filter(Boolean).map((m) => m[1])
    .filter((c) => K[c] && K[c].n && K[c].l <= 3 && !kanjiCard(c, 'write') && LD.level(kanjiCard(c, 'meaning')) >= 2);
  function upgrades() {
    let n = 0;
    for (const id of Object.keys(S.cards)) if (id.endsWith(':recall') || id.endsWith(':write')) if (S.cards[id].first >= Date.now() - 20 * 3600e3) n++;
    if (n >= 10) return null;
    for (const [id, c] of Object.entries(S.cards)) {
      const m = id.match(/^w:(\d+):read$/);
      if (m && c.step < 0 && c.s >= 3 && !wordCard(+m[1], 'recall')) return () => recallTask(W[+m[1]]);
    }
    const c = LD.practice('write') && writeKanji()[0];
    return c ? () => writeTask(c) : null;
  }
  function taskFor(id) {
    const [kind, key, skill] = id.split(':');
    if (kind === 'w') return { listen: listenTask, read: readTask, recall: recallTask }[skill].bind(null, W[+key]);
    if (kind === 'k') return skill === 'write' ? () => writeTask(key) : () => kanjiMeaningTask(key);
    if (kind === 'kana' && KANA_BY[key]) return () => kanaTask(KANA_BY[key]);
    return () => sleep(0);
  }
  let practiceTurn = 0;
  let studyN = 0;
  const KIND = new Map([[readingTask, 'read'], [listeningTask, 'listen'], [shadowTask, 'speak']]);
  let relearn = null;     // a kana clicked in the chart
  function nextStudy() {
    if (relearn) { const it = relearn; relearn = null; return () => kanaLesson(it, { again: true }); }
    if (kanaAsk()) return kanaSetupTask;
    if (LV.needsSetup()) return LV.setupTask;
    const due = LD.dueCards().filter((id) => !id.endsWith(':write') || LD.practice('write'));
    if (due.length) return taskFor(due[0]);
    if (kanaOn()) { const k = nextKana(); if (k) return k; }
    const chk = studyN++ % 4 === 0 && LV.nextCheck();
    if (chk) return () => LV.checkTask(chk);
    const learning = Object.values(S.cards).filter((c) => c.s < 1 || c.step >= 0).length;
    if (LD.newToday() < S.settings.newPerDay && learning < 25) {
      const w = nextNewWord();
      if (w) return () => introTask(w);
    }
    const up = upgrades();
    if (up) return up;
    const list = [readingTask, listeningTask, readingTask, shadowTask].filter((f) => LD.practice(KIND.get(f)));
    if (!list.length) return () => emptyNotice(LD.t('ui.practiceOff'));
    return list[practiceTurn++ % list.length];
  }
  // kanji mode: due kanji first, then kanji from words already met, then the next kanji of the current band
  function nextKanji() {
    const due = LD.dueCards('k:');
    if (due.length) return taskFor(due[0]);
    const fromWords = W.filter((w) => introduced(w.i) && !w.uk).flatMap((w) => kanjiOf(w.s)).find((c) => !kanjiMet(c) && K[c].m.length);
    const band = currentBand();
    const next = fromWords || Object.keys(K).filter((c) => K[c].l <= band && !kanjiMet(c) && K[c].m.length).sort((a, b) => K[a].l - K[b].l || K[a].f - K[b].f)[0];
    if (next && LD.newToday() < S.settings.newPerDay * 2) return () => kanjiIntro(next);
    const met = Object.keys(K).filter(kanjiMet);
    if (met.length >= 4) return () => kanjiMeaningTask(pick(met));
    return next ? () => kanjiIntro(next) : () => emptyNotice(LD.t('ja.kanjiDone'));
  }
  function nextFor(m) {
    if (m === 'study') return nextStudy();
    if (m === 'mistakes') { const id = LD.nextMistake(); return id ? taskFor(id) || (() => LD.sleep(0)) : LD.roundDone; }
    if (m === 'kanji') return nextKanji();
    if (m === 'read') return readingTask;
    if (m === 'listen') return listeningTask;
    if (m === 'speak') return shadowTask;
    if (m === 'write') {
      const due = LD.dueCards('k:').filter((id) => id.endsWith(':write'));
      if (due.length) return taskFor(due[0]);
      const c = writeKanji()[0] || Object.keys(K).find((x) => kanjiMet(x) && K[x].n && !LD.isDue(kanjiCard(x, 'write')) && !kanjiCard(x, 'write'));
      if (c) return () => writeTask(c);
      return () => emptyNotice(LD.t('ja.writeLater'));
    }
  }
  async function run(m) {
    const my = ++gen;
    mode = m; LD.setMode(m);
    asking(false);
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
    const band = currentBand();
    const ws = W.filter((w) => w.l === band);
    if (kanaOn() && !hiraDone()) {
      const hk = KANA.filter((it) => it.script === 'h');
      LD.hud({ due: LD.dueCards().length, levelText: 'かな', levelPct: hk.filter(kanaMet).length / hk.length });
    } else {
      LD.hud({ due: LD.dueCards().length, levelText: BANDS[band], levelPct: ws.filter((w) => introduced(w.i)).length / ws.length });
    }
    renderLeft(); renderRight();
  }
  // The chart, in gojūon order: one row per consonant, the い / う / お gaps of the や and わ rows kept
  let chartScript = 'h';
  const GAPS = { y: [0, null, 1, null, 2], w: [0, null, 1, null, 2] };
  function kanaChart() {
    const course = kanaOn() || KANA.some(kanaMet);
    const cell = (it) => {
      if (!it) return h('span');
      const lv = course ? (kanaMet(it) ? Math.max(1, LD.level(kanaCard(it.k))) : 0) : 'x';
      const other = it.kind === 'mark' ? '' : chartScript === 'h' ? kata(it.k) : hira(it.k);
      return h('button', { class: `kc l${lv}`, title: other, onclick: () => { relearn = it; run('study'); } }, h('b', {}, it.k), h('small', {}, kanaSound(it).replace(/ .*/, '…')));
    };
    const rows = LD.kana.rows.filter((r) => r.script === chartScript);
    const grid = (list, n) => h('div', { class: `krow k${n}` }, list.map(cell));
    const out = [];
    for (const r of rows) {
      const key = r.id.replace(/^K/, '').toLowerCase();
      if (r.kind === 'basic' && GAPS[key] && r.items.length === 3) out.push(grid(GAPS[key].map((j) => (j == null ? null : KANA_BY[r.items[j][0]])), 5));
      else if (r.kind === 'blend') for (let i = 0; i < r.items.length; i += 3) out.push(grid(r.items.slice(i, i + 3).map((x) => KANA_BY[x[0]]), 3));
      else if (r.kind === 'mark') out.push(grid(r.items.map((x) => KANA_BY[x[0]]), 3));
      else out.push(grid(r.items.map((x) => KANA_BY[x[0]]), 5));
    }
    const pick = (sc) => h('button', { class: chartScript === sc ? 'on' : '', onclick: () => { chartScript = sc; renderLeft(); } }, LD.t(sc === 'h' ? 'ja.kana.hira' : 'ja.kana.kata'));
    return LD.section(LD.t('ja.tab.kana'), h('div', { class: 'subtabs small' }, pick('h'), pick('k')), h('p', { class: 'dim small' }, LD.t(course ? 'ja.kanaHowCourse' : 'ja.kanaHow')),
      h('div', { class: 'kana' }, out));
  }
  function renderLeft() {
    const L = ui.left; L.innerHTML = '';
    L.append(h('div', { class: 'subtabs' }, [['path', LD.t('desk.tab.path')], ['kanji', LD.t('ja.mode.kanji')], ['kana', LD.t('ja.tab.kana')], ['words', LD.t('desk.tab.words')]]
      .map(([id, label]) => h('button', { class: leftTab === id ? 'on' : '', onclick: () => { leftTab = id; renderLeft(); } }, label))));
    if (leftTab === 'path') {
      const band = currentBand(), steps = [];
      if (kanaOn() || KANA.some(kanaMet)) {
        const count = (sc) => { const xs = KANA.filter((it) => it.script === sc); return [xs.filter(kanaMet).length, xs.length]; };
        const [hm, ht] = count('h'), [km, kt] = count('k'), state = hm + km === ht + kt ? 'done' : kanaOn() ? 'now' : '';
        steps.push(h('div', { class: `step ${state}` }, h('span', { class: 'dot' }, state === 'done' ? '✓' : 'あ'),
          h('div', {}, LD.t('ja.kana.pathTitle'), ' ', h('small', {}, LD.t('ja.kana.pathInfo', { hm, ht, km, kt })),
            h('div', { class: 'bar' }, h('i', { style: { width: `${100 * (hm + km) / (ht + kt)}%` } })))));
      }
      for (let b = 1; b <= 5; b++) {
        const ws = W.filter((w) => w.l === b), ks = Object.keys(K).filter((c) => K[c].l === b);
        const intro = ws.filter((w) => introduced(w.i)).length, kmet = ks.filter(kanjiMet).length;
        const state = intro >= ws.length * 0.9 ? 'done' : b === band ? (kanaOn() && !hiraDone() ? '' : 'now') : b > band ? 'locked' : '';
        steps.push(h('div', { class: `step ${state}` }, h('span', { class: 'dot' }, state === 'done' ? '✓' : BANDS[b]),
          h('div', {}, `JLPT ${BANDS[b]} `, h('small', {}, b - 1 < LEVELS.indexOf(LV.start) ? LV.bandInfo(b - 1).text : LD.t('ja.bandInfo', { met: intro, total: ws.length, kmet, ktotal: ks.length })),
            h('div', { class: 'bar' }, h('i', { style: { width: `${100 * intro / ws.length}%` } })))));
      }
      const kanaSwitch = h('button', { class: 'ghost small', onclick: () => { S.notes.kana = kanaOn() ? 'known' : 'learn'; LD.save(); if (mode === 'study') run('study'); else refresh(); } },
        LD.t(kanaOn() ? 'ja.kana.iCanRead' : 'ja.kana.teachMe'));
      L.append(LD.section(LD.t('ja.pathTitle'), h('div', { class: 'path' }, steps)), LV.startPicker(), h('div', { class: 'row' }, kanaSwitch),
        LD.section(LD.t('desk.howItWorks'), h('p', { class: 'dim small' }, LD.t('ja.howItWorks'))));
    } else if (leftTab === 'kanji') {
      const band = currentBand();
      const ks = Object.keys(K).filter((c) => K[c].l === band).sort((a, b) => K[a].f - K[b].f);
      L.append(LD.section(LD.t('ja.kanjiList', { band: BANDS[band], met: ks.filter(kanjiMet).length, total: ks.length }), h('p', { class: 'dim small' }, LD.t('ja.kanjiListHow')),
        h('div', { class: 'kgrid' }, ks.map((c) => {
          const lv = LD.level(kanjiCard(c, 'meaning'));
          return h('button', { class: `kg l${kanjiMet(c) ? lv : 0}`, title: K[c].m.join(', '), onclick: () => showKanji(c) }, c);
        }))));
    } else if (leftTab === 'kana') {
      L.append(kanaChart());
    } else {
      const recent = Object.entries(S.cards).filter(([id]) => /^w:\d+:listen$/.test(id)).sort((a, b) => b[1].first - a[1].first).slice(0, 60);
      L.append(LD.section(LD.t('desk.yourWords', { n: Object.keys(S.cards).filter((id) => /^w:\d+:listen$/.test(id)).length }),
        h('div', { class: 'wlist' }, recent.map(([id]) => {
          const w = W[+id.split(':')[1]];
          return h('div', { class: 'wl', onclick: () => LD.say(w.s, { force: true }) }, h('b', { html: wordHTML(w, !solid(w.i)) }), h('span', { class: 'dim' }, w.m[0]), h('i', { class: `lv l${LD.level(wordCard(w.i, 'read'))}` }));
        }))));
    }
  }
  function showKanji(c) {
    const d = h('dialog', { class: 'settings kdialog' });
    const anim = h('div', { class: 'kanim' });
    d.append(h('div', { class: 'kintro' }, anim, kanjiInfo(c, { words: 6 })), h('div', { class: 'row end' }, h('button', { class: 'primary', onclick: () => d.close() }, LD.t('ja.close'))));
    d.addEventListener('close', () => d.remove());
    document.body.append(d);
    d.showModal();
    strokeAnim(anim, c, 180);
  }
  const BEYOND = [
    '',
    'N5: watch Comprehensible Japanese (YouTube) and read Tadoku free graded readers, level 0–1. Say every new word out loud.',
    'N4: NHK News Web Easy for a few minutes a day, and a language partner on HelloTalk or a tutor on italki once a week.',
    'N3: Satori Reader or graded readers level 2–3, slice-of-life anime with Japanese subtitles, and Bunpro for grammar.',
    'N2: native YouTube, podcasts and manga with furigana; write a short diary in Japanese and have it corrected.',
    'N1: novels, news and dramas without subtitles; keep the desk for the rare words and kanji it brings up.',
  ];
  function renderRight() {
    const R = ui.right; R.innerHTML = '';
    // kanji of the day: the next kanji from words already met that hasn't been featured
    const day = LD.today();
    if (!S.notes.kod[day]) {
      const featured = new Set(Object.values(S.notes.kod));
      const met = W.filter((w) => introduced(w.i) && !w.uk).flatMap((w) => kanjiOf(w.s));
      S.notes.kod[day] = met.find((c) => K[c].m.length && !featured.has(c)) || Object.keys(K).filter((c) => K[c].l === 1).find((c) => !featured.has(c)) || '日';
      LD.save();
    }
    const kc = S.notes.kod[day];
    const anim = h('div', { class: 'cod' });
    R.append(LD.section(LD.t('ja.kanjiOfDay'), anim, kanjiInfo(kc) || ''));
    strokeAnim(anim, kc, 150);
    const r = LD.dayRec(), words = Object.keys(S.cards).filter((id) => /^w:\d+:listen$/.test(id)).length;
    const solidN = Object.entries(S.cards).filter(([id, c]) => /:read$/.test(id) && LD.level(c) >= 3).length;
    R.append(LD.section(LD.t('desk.today'),
      h('div', { class: 'stat' }, LD.t('desk.answers'), h('b', {}, `${r.answers}${r.answers ? LD.t('desk.right', { n: Math.round(100 * r.right / r.answers) }) : ''}`)),
      h('div', { class: 'stat' }, LD.t('desk.studyTime'), h('b', {}, LD.t('desk.min', { n: Math.round(r.secs / 60) }))),
      h('div', { class: 'stat' }, LD.t('desk.newToday'), h('b', {}, `${r.new}`)),
      h('div', { class: 'stat' }, LD.t('desk.wordsSolid'), h('b', {}, `${words} · ${solidN}`)),
      h('div', { class: 'stat' }, LD.t('ja.kanjiMet'), h('b', {}, `${Object.keys(S.cards).filter((id) => /^k:.:meaning$/.test(id)).length}`))));
    R.append(LD.section(LD.t('desk.weeks'), LD.heatmap()));
    R.append(LD.section(LD.t('desk.beyond'), h('p', { class: 'dim small' }, BEYOND[currentBand()])));
  }

  refresh();
  setInterval(refresh, 60e3);
  run('study');
  window.JA = { toKana, norm, checkReading, heardWord, shadowScore, ruby, W, K, SEN, KANA, KANA_BY };
})();
