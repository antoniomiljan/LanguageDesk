// German desk. Same method as the Norwegian one, with what German adds:
//  1. Laute (sounds): ä ö ü, long vs short vowels, ch / sch / sp / st / z / w / ei / ie — heard, told apart, said.
//  2. Words by real use (subtitles + Tatoeba), 8,000 lemmas from A1 to C1, nouns always with der / die / das.
//     Each word has skills scheduled with FSRS: listen, recall, speak, and its forms.
//  3. The grammar that makes German German: cases after prepositions, adjective endings, verb second / verb last,
//     the perfect with haben or sein, Präteritum, Konjunktiv II, passive, relative clauses.
//  4. Graded input: reading, listening, dictation and shadowing with sentences built from words already met.
// A learner can start above A1 (at B1, say): the words of the levels below count as known, a few of them are
// spot-checked each day, and the ones they miss are taught like new words.
'use strict';
(async () => {
  const { h, $, shuffle, pick, sleep } = LD;
  const S = LD.load('de');
  for (const k of ['lessons', 'grammar', 'checked', 'gaps']) S.notes[k] = S.notes[k] || {};
  S.notes.wod = S.notes.wod || {};
  const CODE = 'de-DE';

  const ui = LD.frame({
    title: 'LanguageDesk · German', native: 'Deutsch', code: CODE, theme: 'de', wallpaper: '../wallpapers/german.jpg',
    modes: [
      { id: 'study', label: 'Lernen', en: 'Learn', hint: 'Study: reviews, new words and grammar, mixed' },
      { id: 'sounds', label: 'Laute', en: 'Sounds', hint: 'Sounds: tell similar words apart, say them' },
      { id: 'read', label: 'Lesen', en: 'Read', hint: 'Read sentences made of words you know' },
      { id: 'listen', label: 'Hören', en: 'Listen', hint: 'Listen: pick the meaning, or write what you hear' },
      { id: 'speak', label: 'Sprechen', en: 'Speak', hint: 'Speak: shadow sentences' },
      { id: 'forms', label: 'Formen', en: 'Forms & cases', hint: 'Forms: plurals, verb forms, der/die/das, cases and adjective endings' },
    ],
  });
  ui.stage.append(h('div', { class: 'notice' }, h('h2', {}, 'Einen Moment…'), h('p', {}, 'Loading 8,000 words')));
  const D = await LD.dataReady;
  const W = D.words, FORMS = D.forms, SEN = D.sentences, LEVELS = D.levels, CUTS = D.cuts;

  // ---------- words ----------
  const ART = { m: 'der', f: 'die', n: 'das', p: 'die' };
  const art = (w) => ART[w.g] || '';
  const head = (w) => (w.pos === 'noun' && w.g ? `${art(w)} ${w.w}` : w.w);
  const headHTML = (w) => (w.pos === 'noun' && w.g ? `<span class="g${w.g}">${art(w)}</span> ${w.w}` : w.w);
  const F = (w, k) => (w.f && w.f[k] ? w.f[k] : []);
  const wc = (i, skill) => LD.card(`w:${i}:${skill}`);
  const levelIndex = (l) => LEVELS.indexOf(l);
  // words below the starting level count as known, unless a quick check found a gap (levels.js)
  let LV;
  const startCut = () => LV.startCut(), assumed = (i) => LV.assumed(i);
  const introduced = (i) => !!wc(i, 'listen') || assumed(i);
  function currentLevel() {
    let lo = 0;
    for (let k = 0; k < CUTS.length; k++) {
      let n = 0;
      for (let i = lo; i < CUTS[k]; i++) if (introduced(i)) n++;
      if (n < (CUTS[k] - lo) * 0.9) return k;
      lo = CUTS[k];
    }
    return CUTS.length - 1;
  }
  const norm = (s) => s.toLowerCase().replace(/[.,!?;:"„“”«»]/g, '').replace(/\s+/g, ' ').trim();
  // typed without umlauts: ae oe ue ss count as ä ö ü ß (both sides are folded, so "Strasse" = "Straße")
  const fold = (s) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  function lev(a, b) {
    const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = dp[0]; dp[0] = i;
      for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
    }
    return dp[b.length];
  }
  // right if any accepted answer matches; one letter off = a typo, counted as hard
  function checkAgainst(given, accepted) {
    const g = fold(norm(given)), acc = accepted.map((a) => fold(norm(a)));
    if (acc.includes(g)) return { ok: true };
    const close = accepted.find((a) => { const f = fold(norm(a)); return f.length > 3 && lev(g, f) === 1; });
    if (close) return { ok: true, partial: true, message: `Almost — it’s spelled <b>${close}</b>.` };
    return { ok: false };
  }
  const acceptedFor = (w) => (w.pos === 'noun' && w.g ? [`${art(w)} ${w.w}`] : [w.w]);
  function distractors(w, n = 3) {
    const pool = W.filter((x) => x.i !== w.i && x.pos === w.pos && x.m[0] !== w.m[0] && Math.abs(x.i - w.i) < 600);
    return shuffle(pool.length >= n ? pool : W.filter((x) => x.i !== w.i && x.m[0] !== w.m[0]).slice(0, 400)).slice(0, n);
  }

  // ---------- sentences ----------
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function sentenceHTML(s, target = -1) {
    let out = '', at = 0;
    for (const [a, b, x] of s.k) {
      out += esc(s.n.slice(at, a));
      const cls = x === target ? 'tok hit' : x === -1 ? 'tok new' : x === -2 ? 'name' : 'tok';
      out += x === -2 ? esc(s.n.slice(a, b)) : `<span class="${cls}" data-i="${x}">${esc(s.n.slice(a, b))}</span>`;
      at = b;
    }
    return out + esc(s.n.slice(at));
  }
  function glossOnClick(el) {
    el.addEventListener('click', (e) => {
      const t = e.target.closest('.tok');
      if (!t) return;
      document.querySelectorAll('.gloss').forEach((g) => g.remove());
      const w = W[+t.dataset.i];
      LD.say(t.textContent, { force: true });
      if (!w) return;
      const box = h('div', { class: 'gloss' }, h('b', { html: headHTML(w) }), h('div', {}, w.m.slice(0, 2).join('; ')));
      t.append(box);
      setTimeout(() => box.remove(), 4000);
    });
  }
  function sentencesWith(pred, { maxUnknown = 1 } = {}) {
    const lvl = currentLevel(), out = [];
    for (let si = 0; si < SEN.length; si++) {
      const s = SEN[si];
      if (s.l > lvl) break;
      if (!pred(s, si)) continue;
      let unknown = 0;
      for (const [, , x] of s.k) if (x === -1 || (x >= 0 && !introduced(x))) unknown++;
      if (unknown <= maxUnknown) out.push(si);
    }
    return out;
  }

  // ---------- the stage ----------
  let gen = 0, mode = 'study';
  function clear() { ui.stage.innerHTML = ''; LD.keys(null); document.querySelectorAll('.gloss').forEach((g) => g.remove()); }
  const card = (...kids) => { const c = h('div', { class: 'card' }, ...kids); ui.stage.append(c); return c; };
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'r' && e.ctrlKey && !e.shiftKey) { e.preventDefault(); const b = ui.stage.querySelector('.speak'); if (b) b.click(); }
  });
  function done(ok) { LD.answered(ok); LD.active(); refresh(); }
  LV = LD.levels({ key: 'de', W, labels: LEVELS, cuts: CUTS, show: (w) => w.w, say: (w) => LD.say(head(w)), learned: (i) => !!wc(i, 'listen'),
    card, done, check: articleCheck, distractors, onStart: () => { S.notes.welcome = 0; LD.save(); if (mode === 'study') run('study'); else refresh(); } });
  const EXTRAS = ['ä', 'ö', 'ü', 'ß'];
  const feedback = (r, ...kids) => h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}` }, ...kids);

  // ---------- lessons: sounds ----------
  const hear = (t) => h('button', { class: 'ghost', onclick: () => LD.say(t, { force: true }) }, '🔊 ', t);
  const snd = (rows) => h('div', { class: 'sounds' }, rows.map(([l, ex, d]) => h('div', { class: 'snd' }, h('b', {}, l), hear(ex), h('span', { class: 'dim' }, d))));
  const LESSONS = [
    { id: 'vowels', title: 'Umlauts and vowel length', body: () => h('div', {},
        h('p', { html: 'German vowels are pure (no glide like English “go”), and every vowel is either long or short.' }),
        snd([
          ['ä', 'Käse, Männer', 'like the e in “bed”, longer when long'],
          ['ö', 'schön, können', 'say “ay” (long e) with rounded lips'],
          ['ü', 'für, müssen', 'say “ee” with tightly rounded lips'],
          ['ei · ie', 'mein, Wien, Bier', 'ei = “eye”, ie = “ee”: the second letter is how it sounds'],
          ['eu · äu', 'heute, Häuser', 'like “oy” in “boy”'],
          ['e at the end', 'bitte, Name', 'always said, like the a in “sofa”'],
          ['-er at the end', 'Vater, besser', 'a soft “uh”: the r turns into a vowel']]),
        h('p', { html: '<b>Long or short?</b> A double consonant after the vowel → short; an h after it, or one consonant → usually long. Hear the difference:' }),
        h('div', { class: 'row' }, ['Miete – Mitte', 'Stahl – Stall', 'Ofen – offen', 'schon – schön', 'Mutter – Mütter'].map(hear))) },
    { id: 'letters', title: 'Letters that sound different', body: () => h('div', {},
        snd([
          ['ch', 'ich, Milch · ach, Buch', 'soft (a loud whispered “h” in “huge”) after e i ä ö ü and consonants; throaty after a o u'],
          ['sch', 'Schule, Tisch', '“sh”'],
          ['sp, st', 'Sport, Straße', 'at the start of a word (or word part): “shp”, “sht”'],
          ['z, tz', 'Zeit, Katze', '“ts”'],
          ['w · v', 'Wasser · Vater', 'w is English v; v is usually f'],
          ['j', 'ja, jetzt', 'English y'],
          ['-ig', 'richtig, König', 'like ich: richtich'],
          ['b d g at the end', 'Hund, Tag, gelb', 'said p t k: Hunt, Tak'],
          ['r', 'rot, Brot', 'made at the back of the throat (or rolled in the south); after a vowel often almost silent']])) },
    { id: 'stress', title: 'Stress and melody', body: () => h('div', {},
        h('p', { html: 'Most words stress the <b>first</b> syllable. Prefixes <b>be-, ge-, er-, ver-, zer-, ent-, emp-</b> are never stressed (be<b>kom</b>men), separable ones always are (<b>an</b>kommen). Words from French and Latin often stress the end: Universi<b>tät</b>, Na<b>tion</b>, stu<b>die</b>ren.' }),
        h('div', { class: 'row' }, ['verstehen', 'ankommen', 'Universität', 'studieren'].map(hear)),
        h('p', { class: 'dim', html: 'A sentence falls at the end; yes/no questions rise.' })) },
    { id: 'speak', title: 'Say it — the desk listens', body: () => h('div', {},
        h('p', { html: 'In <b>Sprechen</b> and in the reviews, “say it” listens to you: press <b>● Speak</b> and say the word or sentence. The check runs on this PC, so nothing leaves it. Settings can switch to judging by ear instead (record, then hear the native voice and yourself).' }),
        h('p', { class: 'dim' }, 'Allow the microphone when Edge asks.')) },
  ];
  // from A1 the sound lessons come first; starting higher they wait in the Sounds tab
  const lessonsFirst = () => levelIndex(LV.start) <= 0;
  const lessonsDone = () => !lessonsFirst() || LESSONS.slice(0, 2).every((l) => S.notes.lessons[l.id]);
  async function lessonTask(l) {
    const c = card(h('div', { class: 'kind' }, 'Laute · sounds of German'), h('div', { class: 'lesson' }, h('h2', {}, l.title), l.body()));
    await LD.next(c, { label: 'Got it' });
    S.notes.lessons[l.id] = Date.now(); LD.save();
    if (l.id === 'vowels' || l.id === 'letters') for (let k = 0; k < 5; k++) { clear(); await pairTask(); }
  }

  // ---------- sounds: minimal pairs (words that differ by one vowel: schon / schön, Mutter / Mütter) ----------
  const VOW = 'aeiouäöü';
  const pairs = (() => {
    const groups = {};
    for (const w of W.slice(0, 4000)) {
      const s = w.w.toLowerCase();
      if (s.length < 2 || s.length > 7) continue;
      for (let k = 0; k < s.length; k++) {
        if (!VOW.includes(s[k])) continue;
        const key = s.slice(0, k) + '*' + s.slice(k + 1);
        (groups[key] = groups[key] || []).push(w);
      }
    }
    return Object.values(groups).filter((g) => g.length >= 2).sort((a, b) => Math.max(...a.map((w) => w.i)) - Math.max(...b.map((w) => w.i)));
  })();
  async function pairTask() {
    const g = pick(pairs.slice(0, 150)), opts = shuffle(g).slice(0, 4), w = pick(opts);
    const c = card(h('div', { class: 'kind' }, 'Which word did you hear?'), h('div', { class: 'prompt' }, LD.speakBtn(w.w)), h('div', { class: 'sub' }, 'Listen to the vowel'));
    LD.say(w.w, { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => h('span', {}, h('b', {}, x.w), h('span', { class: 'dim' }, `  ${x.m[0]}`)) });
    done(r.ok);
    c.append(feedback(r, ...opts.map((x) => h('button', { class: 'ghost', onclick: () => LD.say(x.w, { force: true }) }, '🔊 ', x.w, x.ipa ? h('small', { class: 'dim' }, ` ${x.ipa}`) : ''))));
    await LD.next(c, { auto: r.ok ? 1200 : 0 });
  }
  async function sayWordTask() {
    const pool = W.slice(0, Math.max(60, CUTS[currentLevel()])).filter((w) => introduced(w.i) && w.w.length > 2);
    const w = pick(pool.length > 10 ? pool : W.slice(20, 120));
    const c = card(h('div', { class: 'kind' }, 'Say it'), h('div', { class: 'prompt', html: headHTML(w) }), h('div', { class: 'sub' }, w.ipa || '', ' ', LD.speakBtn(head(w))));
    LD.say(head(w), { force: true });
    const r = await speakCheck(c, [w.w], { word: w });
    if (r) done(r.ok);
    await LD.next(c);
  }
  // SOUND-MATCH-START
  // build/mictest/run-de.mjs runs this block on its own, with W and FORMS
  // Whisper writes numbers as digits (80 for achtzig, 14 for vierzehn)
  const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fuenf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwoelf', 'dreizehn', 'vierzehn', 'fuenfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
  const TENS = ['', '', 'zwanzig', 'dreissig', 'vierzig', 'fuenfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
  function zahl(n) {
    if (n < 20) return ONES[n];
    if (n < 100) return (n % 10 ? (n % 10 === 1 ? 'ein' : ONES[n % 10]) + 'und' : '') + TENS[Math.floor(n / 10)];
    if (n < 1000) return (Math.floor(n / 100) === 1 ? 'ein' : ONES[Math.floor(n / 100)]) + 'hundert' + (n % 100 ? zahl(n % 100) : '');
    return String(n);
  }
  const said = (s) => fold(norm(String(s))).replace(/[-–]/g, ' ').replace(/\b\d{1,3}\b/g, (d) => zahl(+d)).replace(/\s+/g, ' ').trim();
  // what Whisper wrote is itself another word on the list (Schenken for Schinken, Stehen for Stern): then it heard
  // that word, and neither "close" nor the forced score may turn it into the one on the card
  let KNOWN = null;
  function otherWord(heard, targets) {
    KNOWN ??= new Set([...W.map((o) => said(o.w)), ...Object.keys(FORMS || {}).map(said)]);
    const mine = new Set(targets.map((t) => said(t).split(' ').filter((x) => !ARTS.has(x)).join('')));
    const toks = said(heard).split(' ').filter((t) => t && !ARTS.has(t));
    const whole = toks.join('');
    return !mine.has(whole) && (KNOWN.has(whole) || (toks.length === 1 && KNOWN.has(toks[0])));
  }
  const ARTS = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines']);
  // How a word sounds, roughly, so Whisper's spelling slips count (Zuppe for Suppe, Fernsehr, Wonung):
  // letters that sound alike in German become one, double letters and a silent h go.
  function klang(s) {
    let k = said(s).replace(/ /g, '');
    for (const [a, b] of [[/sch/g, 'S'], [/ch/g, 'X'], [/tz|ts|z/g, 'ts'], [/ck|c|q/g, 'k'], [/ph|v/g, 'f'], [/w/g, 'v'], [/th|dt/g, 't'],
      [/ie|y/g, 'i'], [/ei|ai|ay|ey/g, 'A'], [/eu|aeu|oi/g, 'O'], [/([aeiou])h(?![aeiou])/g, '$1'], [/^(ts|s)(?=[aeiouAO])/, 'z'], [/(.)\1+/g, '$1'],
      [/d$/, 't'], [/b$/, 'p'], [/g$/, 'k'], [/er$/, 'a']]) k = k.replace(a, b);
    return k;
  }
  // the word as said: article left out, a compound split into parts or joined, a capital or not
  function heardWord(heard, targets) {
    const toks = said(heard).split(' ').filter((t) => t && !ARTS.has(t));
    if (!toks.length) return false;
    const runs = new Set();
    for (let i = 0; i < toks.length; i++) for (let j = i + 1; j <= Math.min(toks.length, i + 3); j++) runs.add(toks.slice(i, j).join(''));
    return targets.some((t) => {
      const want = said(t).split(' ').filter((x) => !ARTS.has(x)).join('');
      return runs.has(want);
    });
  }
  // close by sound: the same klang, or one sound off on a long word
  function closeWord(heard, targets) {
    const toks = said(heard).split(' ').filter((t) => t && !ARTS.has(t));
    const runs = [];
    for (let i = 0; i < toks.length; i++) for (let j = i + 1; j <= Math.min(toks.length, i + 3); j++) runs.push(klang(toks.slice(i, j).join('')));
    return targets.some((t) => {
      const want = klang(said(t).split(' ').filter((x) => !ARTS.has(x)).join(''));
      return want.length >= 3 && runs.some((r) => r === want || (want.length >= CLOSE.long && lev(r, want) <= 1));
    });
  }
  // chosen 2026-12-28 on half the real speakers, confirmed on the other half (mictest run-de.mjs SWEEP=1)
  const CLOSE = { long: 7, sentence: 6 };
  // Word cards also ask Whisper how well the word itself fits the recording (whisper.js, forced scoring), next to
  // what it wrote and next to words one sound away (Rechnung / Richtung would not be, Hund / Hand is).
  // The margins are tuned on real speakers (build/mictest/run-de.mjs SWEEP=1).
  let BY_LEN = null;
  function wordRivals(w) {
    BY_LEN ??= W.reduce((m, o) => { const k = klang(o.w); (m[k.length] ??= []).push([k, o]); return m; }, {});
    const me = klang(w.w), out = [];
    for (const n of [me.length - 1, me.length, me.length + 1]) for (const [k, o] of BY_LEN[n] || []) {
      if (o !== w && k !== me && lev(k, me) === 1 && !out.some((x) => x.w.toLowerCase() === o.w.toLowerCase())) out.push(o);
    }
    return out.sort((a, b) => a.i - b.i).slice(0, 8);
  }
  function wordChecks(w) {
    const own = [...new Set([w.w, w.pos === 'noun' && ART[w.g] ? `${ART[w.g]} ${w.w}` : null].filter(Boolean))];
    return { texts: [...own, ...wordRivals(w).map((o) => o.w)], own: own.length };
  }
  const FIT = { free: 2, rival: 0.5 };   // same sweep
  const USE_FIT = true;
  // the forced score only counts when what Whisper wrote is near the word (Nähha is not near offensichtlich)
  function fitsWord(fit, own, heard = null, target = '') {
    if (!fit || !own) return false;
    if (heard != null) { const a = klang(heard), b = klang(target); if (lev(a, b) > Math.max(2, b.length / 2)) return false; }
    const me = Math.max(...fit.scores.slice(0, own)), rival = Math.max(-Infinity, ...fit.scores.slice(own));
    return me >= fit.free - FIT.free && me >= rival + FIT.rival;
  }
  const SMALL = new Set([...ARTS, 'ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'und', 'oder', 'aber', 'zu', 'in', 'im', 'an', 'am', 'auf', 'mit', 'von', 'vom', 'zum', 'zur', 'ist', 'bin', 'bist', 'sind', 'hat', 'habe', 'hast', 'nicht', 'so', 'da', 'ja', 'mal', 'doch', 'noch', 'schon', 'auch', 'man', 'mich', 'mir', 'dich', 'dir', 'sich', 'uns', 'euch']);
  // a sentence: each word heard as itself or close by sound; small words may slip, the others have to be there
  function shadowScore(heard, text) {
    const one = said(heard).split(' ').filter(Boolean), got = [...one, ...one.slice(1).map((t, i) => one[i] + t)], gotK = got.map(klang);
    const parts = said(text).split(' ').filter(Boolean).map((t) => {
      const k = klang(t);
      const hit = got.includes(t) || gotK.includes(k) || (k.length >= CLOSE.sentence && gotK.some((g) => lev(g, k) <= 1));
      return { tok: t, hit, small: SMALL.has(t) };
    });
    const score = parts.filter((p) => p.hit).length / (parts.length || 1);
    return { parts, score, ok: score >= SENT.share && parts.every((p) => p.hit || p.small) };
  }
  const SENT = { share: 0.75 };
  // SOUND-MATCH-END

  // Checks one spoken answer: automatically (offline Whisper, or Microsoft's recognition if they chose it), else by
  // ear (record and compare). Resolves {ok, heard?, grade?} or null if the mic can't be used.
  function speakCheck(c, targets, { sentence = false, word = null, native = targets[0], rate = 1, reveal = null } = {}) {
    if (!LD.canListen()) return LD.selfCheck(c, native, { rate, reveal, maxMs: sentence ? 12000 : 6000 });
    const status = h('div', { class: 'sub' }), talk = h('button', { class: 'primary' }, '● Speak');
    c.append(h('div', { class: 'row end' }, talk), status);
    return new Promise((res) => {
      const t0 = performance.now();
      LD.keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); talk.click(); } });
      talk.onclick = async () => {
        talk.disabled = true; status.textContent = 'Ich höre…';
        try {
          const chk = !sentence && word && USE_FIT ? wordChecks(word) : { texts: [], own: 0 };
          const got = await LD.hear(CODE, sentence ? 9000 : 5000, sentence ? targets[0] : targets[targets.length - 1], { texts: chk.texts, skip: (t) => heardWord(t, targets) });
          const alts = [...got].map(String);
          if (!alts.length) { LD.log({ kind: sentence ? 'sentence' : 'word', target: targets[0], heard: '', ok: null }); status.textContent = 'Didn’t catch that — try again.'; talk.disabled = false; return; }
          let ok, score = 1, close = false;
          if (sentence) {
            const best = alts.map((a) => ({ a, m: shadowScore(a, targets[0]) })).sort((x, y) => y.m.ok - x.m.ok || y.m.score - x.m.score)[0];
            ({ ok, score } = best.m);
            status.innerHTML = `Heard: <i>${esc(best.a)}</i><br>${best.m.parts.map((p) => `<span class="${p.hit ? 'good' : 'bad'}">${esc(p.tok)}</span>`).join(' ')} — ${Math.round(score * 100)}%`;
          } else {
            ok = alts.some((a) => heardWord(a, targets));
            if (!ok && !otherWord(alts[0], targets) && (alts.some((a) => closeWord(a, targets)) || (word && fitsWord(got.fit, chk.own, alts[0], word.w)))) ok = close = true;
            status.innerHTML = `Heard: <i>${esc(alts[0])}</i>${close ? ' — close' : ''}`;
          }
          LD.keys(null);
          const r = { ok, heard: alts[0], ms: performance.now() - t0 };
          const logId = LD.log({ kind: sentence ? 'sentence' : 'word', target: targets[0], accepted: targets, heard: alts[0], ok, score: Math.round(score * 100) / 100, close });
          if (!ok) status.append(h('button', { class: 'ghost', onclick: (e) => { r.ok = true; r.partial = true; e.target.disabled = true; logId.then((id) => LD.logUpdate(id, { overruled: true })); } }, 'I said it right'));
          res(r);
        } catch (e) { status.textContent = e.message; res(null); }
      };
    });
  }

  // ---------- new words ----------
  function formsTable(w) {
    let rows = [];
    if (w.pos === 'noun' && 'mfn'.includes(w.g || 'x')) rows = [['plural', F(w, 'pl')[0] && `die ${F(w, 'pl')[0]}`], ['whose', F(w, 'gen')[0] && `des / der ${F(w, 'gen')[0]}`.replace('des / der', w.g === 'f' ? 'der' : 'des')]];
    if (w.pos === 'verb') rows = [['now', F(w, 'pres')[0] && `er ${F(w, 'pres')[0]}`], ['du', irregularDu(w) && `du ${F(w, 'du')[0]}`],
      ['past', F(w, 'past')[0] && `er ${F(w, 'past')[0]}`], ['has done', F(w, 'perf')[0] && `er ${perfAux(w)} ${F(w, 'perf')[0]}`]];
    if (w.pos === 'adj') rows = [['more', F(w, 'comp')[0]], ['most', F(w, 'sup')[0]]];
    rows = rows.filter((r) => r[1]);
    if (rows.length < (w.pos === 'verb' ? 2 : 1)) return null;
    return h('table', { class: 'forms' }, rows.map((r) => h('tr', {}, h('th', {}, r[0]), h('td', {}, r[1]))));
  }
  const perfAux = (w) => ((w.aux || ['haben'])[0] === 'sein' ? 'ist' : 'hat');
  // du fährst, du siehst, du nimmst: only shown when the vowel changes
  function irregularDu(w) {
    const d = (F(w, 'du')[0] || '').split(' ')[0];
    const stem = w.w.slice(w.sep ? w.sep.length : 0).replace(/e?n$/, '');
    return !!d && !d.startsWith(stem);
  }
  async function introTask(w, quick, why = '') {
    const ex = w.ex >= 0 ? SEN[w.ex] : null;
    const c = card(
      h('div', { class: 'kind' }, why || `${quick ? 'Look-alike' : 'New word'} · ${w.l}`, w.cog ? h('span', { class: 'tag cog' }, 'looks like English') : ''),
      h('div', { class: 'prompt', html: headHTML(w) }),
      h('div', { class: 'sub' }, w.ipa ? h('span', { class: 'ipa' }, w.ipa) : '', LD.speakBtn(head(w))),
      h('div', { class: 'meaning' }, w.m.slice(0, 2).join(' · '), h('span', { class: 'tag' }, w.pos)),
      w.also ? h('div', { class: 'sub' }, 'also: ', w.also.map((a) => `${a.m[0]} (${a.pos})`).join(' · ')) : null,
      quick ? null : formsTable(w),
      ex ? h('div', { class: 'example' }, h('div', { class: 'desen', html: sentenceHTML(ex, w.i) }), h('div', { class: 'dim' }, ex.e), LD.speakBtn(ex.n, { rate: 0.9 })) : null,
    );
    if (ex) glossOnClick($('.desen', c));
    LD.say(head(w), { force: true }).then(() => ex && !quick && sleep(350).then(() => mode === 'study' && LD.say(ex.n, { rate: 0.9 })));
    await LD.next(c, { label: 'Got it' });
    LD.grade(`w:${w.i}:recall`, 3);
    clear();
    await listenTask(w, true);
  }
  async function listenTask(w, first) {
    const opts = shuffle([w, ...distractors(w)]);
    const c = card(h('div', { class: 'kind' }, first ? 'Check: what did you hear?' : 'Hören · listen'), h('div', { class: 'prompt' }, LD.speakBtn(head(w))), h('div', { class: 'sub' }, 'Pick the meaning'));
    LD.say(head(w), { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => x.m[0] });
    LD.grade(`w:${w.i}:listen`, LD.gradeOf(r, { fast: 3000 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}` }));
    if (!r.ok) LD.say(head(w), { force: true });
    await LD.next(c, { auto: r.ok ? 1100 : 0 });
  }
  async function recallTask(w) {
    // a word that has settled is asked inside a sentence half the time: the form the sentence needs, from its translation
    const rc = wc(w.i, 'recall');
    const sens = rc && rc.s >= 4 ? SEN.map((s, si) => si).filter((si) => SEN[si].l <= levelIndex(w.l) + 1 && SEN[si].k.some((t) => t[2] === w.i) && SEN[si].k.length >= 3).slice(0, 30) : [];
    if (sens.length && Math.random() < 0.5) return clozeTask(w, SEN[pick(sens)]);
    const c = card(h('div', { class: 'kind' }, 'Auf Deutsch · say it in German'), h('div', { class: 'prompt small' }, w.m[0]),
      h('div', { class: 'sub' }, w.m.slice(1, 2).join(''), h('span', { class: 'tag' }, w.pos), w.pos === 'noun' ? ' — with der / die / das' : ''));
    const r = await LD.typeIn(c, { placeholder: w.pos === 'noun' ? 'der / die / das …' : 'Deutsch', check: (g) => checkWord(g, w), extras: EXTRAS, lang: 'de' });
    LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 4500, slow: 14000 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m[0])}${r.message ? `<br>${r.message}` : ''}` }));
    LD.say(head(w));
    await LD.next(c, { auto: r.ok && !r.partial && !r.message ? 1400 : 0 });
  }
  function checkWord(g, w) {
    const r = checkAgainst(g, acceptedFor(w));
    if (w.pos !== 'noun') return r;
    if (r.ok) {
      const typed = g.trim().split(/\s+/).pop();
      // nouns take a capital: right, but say so
      if (typed[0] && typed[0] !== typed[0].toUpperCase()) return { ...r, message: `${r.message ? r.message + '<br>' : ''}Nouns are written with a capital: <b>${w.w}</b>.` };
      return r;
    }
    const bare = fold(norm(g)).split(' ').pop();
    if (bare === fold(norm(w.w))) return { ok: false, partial: true, message: `It’s a <b>${art(w)}</b>-word: <b>${art(w)} ${w.w}</b>.` };
    return r;
  }
  async function clozeTask(w, sen) {
    const tok = sen.k.find((t) => t[2] === w.i), form = sen.n.slice(tok[0], tok[1]);
    const shown = esc(sen.n.slice(0, tok[0])) + '<span class="gap">＿＿＿</span>' + esc(sen.n.slice(tok[1]));
    const stab = wc(w.i, 'recall').s;
    const c = card(h('div', { class: 'kind' }, 'Fill the gap'), h('div', { class: 'desen big', html: shown }), h('div', { class: 'sub' }, sen.e),
      h('div', { class: 'sub dim' }, stab < 10 ? `${w.w} — ${w.m[0]}` : `starts with “${form[0]}”`));
    const r = await LD.typeIn(c, { placeholder: 'the missing word', check: (g) => checkAgainst(g, [form]), extras: EXTRAS, lang: 'de' });
    LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 6000, slow: 18000 })); done(r.ok);
    c.append(feedback(r, h('div', { class: 'desen', html: sentenceHTML(sen, w.i) }), r.message ? h('div', { html: r.message }) : null));
    glossOnClick($('.feedback .desen', c));
    LD.say(sen.n, { rate: 0.95 });
    await LD.next(c, { auto: r.ok && !r.partial ? 2200 : 0 });
  }
  async function speakTask(w) {
    const c = card(h('div', { class: 'kind' }, 'Sprechen · say it'), h('div', { class: 'prompt small' }, w.m[0]), h('div', { class: 'sub' }, h('span', { class: 'tag' }, w.pos), w.pos === 'noun' ? ' — with der / die / das' : ''));
    const word = head(w);
    const answer = (cls) => h('div', { class: `feedback ${cls}`, html: `<b class="big">${headHTML(w)}</b> ${esc(w.ipa || '')}` });
    const r = await speakCheck(c, acceptedFor(w).concat([w.w]), { word: w, native: word, reveal: () => answer('') });
    if (!r) { LD.grade(`w:${w.i}:speak`, 3); return; }
    if (r.grade == null) {
      c.append(answer(r.ok ? 'ok' : 'no'));
      LD.say(word, { force: true });
    }
    await LD.next(c, { auto: r.ok && !r.partial ? 1400 : 0 });
    LD.grade(`w:${w.i}:speak`, r.grade ?? LD.gradeOf(r, { fast: 4000 })); done(r.ok);
  }
  // one form of a noun, verb or adjective, asked in a frame that shows why it has that form
  function formQuestion(w, slot) {
    const opts = [];
    if (w.pos === 'noun' && w.g && w.g !== 'p') {
      if (F(w, 'pl').length && F(w, 'pl')[0] !== w.w) opts.push({ slot: 'pl', q: `${art(w)} ${w.w} → zwei ___`, frame: 'plural', a: F(w, 'pl') });
      if (w.weak && F(w, 'dat').length) opts.push({ slot: 'weak', q: `mit dem ___ (${w.w})`, frame: 'adds -n in every case but the first', a: F(w, 'dat') });
    }
    if (w.pos === 'verb' && w.f) {
      const sep = w.sep ? ` … ${w.sep}` : '';
      if (F(w, 'pres').length) opts.push({ slot: 'pres', q: `er ___${sep}  (${w.w}, now)`, frame: 'present', a: F(w, 'pres').map((x) => x.split(' ')[0]), full: F(w, 'pres') });
      if (F(w, 'du').length && irregularDu(w)) opts.push({ slot: 'pres', q: `du ___${sep}  (${w.w})`, frame: 'present, du — the vowel changes', a: F(w, 'du').map((x) => x.split(' ')[0]), full: F(w, 'du') });
      if (F(w, 'past').length) opts.push({ slot: 'past', q: `gestern ___ er${sep}  (${w.w}, Präteritum)`, frame: 'simple past', a: F(w, 'past').map((x) => x.split(' ')[0]), full: F(w, 'past') });
      if (F(w, 'perf').length) opts.push({ slot: 'perf', q: `er ___ ___  (${w.w}, Perfekt: hat or ist?)`, frame: 'perfect: haben or sein', a: (w.aux || ['haben']).map((x) => `${x === 'sein' ? 'ist' : 'hat'} ${F(w, 'perf')[0]}`), full: (w.aux || ['haben']).map((x) => `${x === 'sein' ? 'ist' : 'hat'} ${F(w, 'perf')[0]}`) });
      if (F(w, 'k2').length && !/^würde/.test(F(w, 'k2')[0]) && currentLevel() >= 2) opts.push({ slot: 'k2', q: `wenn er nur ___${sep}  (${w.w}, Konjunktiv II)`, frame: 'Konjunktiv II', a: F(w, 'k2').map((x) => x.split(' ')[0]), full: F(w, 'k2') });
    }
    if (w.pos === 'adj' && w.f) {
      if (F(w, 'comp').length) opts.push({ slot: 'comp', q: `more ${w.m[0].split(/[,;]/)[0]}: ___ als  (${w.w})`, frame: 'comparative', a: F(w, 'comp') });
      if (F(w, 'sup').length) opts.push({ slot: 'sup', q: `the most ${w.m[0].split(/[,;]/)[0]}: am ___  (${w.w})`, frame: 'superlative', a: F(w, 'sup').map((x) => x.replace(/^am /, '')) });
    }
    const want = slot ? opts.filter((o) => o.slot === slot) : opts;
    return want.length ? pick(want) : null;
  }
  async function formsTask(w, slot) {
    const q = formQuestion(w, slot);
    if (!q) { LD.grade(`w:${w.i}:forms`, 3); return; }
    const c = card(h('div', { class: 'kind' }, `Formen · ${q.frame}`), h('div', { class: 'prompt small', html: headHTML(w) }), h('div', { class: 'meaning' }, q.q));
    const r = await LD.typeIn(c, { placeholder: '…', check: (g) => checkAgainst(g.replace(/^(er|du|gestern|zwei|am|mit dem|wenn er nur)\s+/i, '').replace(/\s+(er|als)$/i, ''), q.a), extras: EXTRAS, lang: 'de' });
    LD.grade(`w:${w.i}:forms`, LD.gradeOf(r, { fast: 5000 })); done(r.ok);
    c.append(feedback(r, h('b', {}, (q.full || q.a).join(' / ')), formsTable(w)));
    LD.say((q.full || q.a)[0]);
    await LD.next(c, { auto: r.ok && !r.partial ? 1300 : 0 });
  }
  const nounPool = (n = 80) => {
    const mine = W.filter((w) => w.pos === 'noun' && 'mfn'.includes(w.g || 'x') && !w.weak && introduced(w.i));
    return mine.length >= 5 ? mine : W.filter((x) => x.pos === 'noun' && 'mfn'.includes(x.g || 'x') && !x.weak).slice(0, n);
  };
  async function genderTask(w) {
    w = w || pick(nounPool());
    const c = card(h('div', { class: 'kind' }, 'der, die or das?'), h('div', { class: 'prompt' }, w.w), h('div', { class: 'sub' }, w.m[0]));
    const right = { m: 0, f: 1, n: 2 }[w.g];
    const r = await LD.choice(c, ['der', 'die', 'das'], right, { label: (x) => h('b', { class: `g${{ der: 'm', die: 'f', das: 'n' }[x]}` }, x) });
    LD.grade('g:gender', r.ok ? 3 : 1); done(r.ok);
    const pl = F(w, 'pl')[0];
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b>${pl ? ` · plural: <b>die ${pl}</b>` : ''}${genderHint(w)}` }));
    LD.say(head(w));
    await LD.next(c, { auto: r.ok ? 1100 : 0 });
    return r;
  }
  // the endings that give the gender away
  function genderHint(w) {
    const rules = [[/(ung|heit|keit|schaft|ion|tät|ik|ur|enz|anz)$/, 'f', '-ung, -heit, -keit, -schaft, -ion, -tät… are always die'],
      [/(chen|lein|ment|um)$/, 'n', '-chen, -lein, -ment, -um are das'], [/(ling|ismus|or)$/, 'm', '-ling, -ismus, -or are der']];
    const hit = rules.find(([re, g]) => re.test(w.w) && w.g === g);
    return hit ? `<br><span class="dim">${hit[2]}</span>` : '';
  }

  // ---------- cases and adjective endings, generated ----------
  const DEF = { nom: { m: 'der', f: 'die', n: 'das' }, akk: { m: 'den', f: 'die', n: 'das' }, dat: { m: 'dem', f: 'der', n: 'dem' } };
  const INDEF = { nom: { m: 'ein', f: 'eine', n: 'ein' }, akk: { m: 'einen', f: 'eine', n: 'ein' }, dat: { m: 'einem', f: 'einer', n: 'einem' } };
  // prepositions without a short form that would swallow the article (zum, im, vom…)
  const PREPS = [['mit', 'dat'], ['aus', 'dat'], ['nach', 'dat'], ['seit', 'dat'], ['gegenüber', 'dat'], ['außer', 'dat'],
    ['für', 'akk'], ['ohne', 'akk'], ['gegen', 'akk'], ['durch', 'akk']];
  const CASE_NAME = { nom: 'nominative', akk: 'accusative', dat: 'dative' };
  async function caseTask() {
    const w = pick(nounPool()), [prep, cs] = pick(PREPS), indef = Math.random() < 0.4;
    const a = (indef ? INDEF : DEF)[cs][w.g];
    const c = card(h('div', { class: 'kind' }, 'Which article?'), h('div', { class: 'prompt small' }, `${prep} ___ ${w.w}`),
      h('div', { class: 'sub', html: `${headHTML(w)} — ${esc(w.m[0])} · ${indef ? 'a / an' : 'the'}` }));
    const r = await LD.typeIn(c, { placeholder: indef ? 'ein…' : 'der / die / das / den / dem…', check: (g) => checkAgainst(g.replace(new RegExp(`^${prep}\\s+`, 'i'), '').split(' ')[0], [a]), lang: 'de' });
    LD.grade('g:cases', r.ok ? 3 : 1); done(r.ok);
    c.append(feedback(r, h('b', { class: 'big' }, `${prep} ${a} ${w.w}`), h('div', { class: 'dim' }, `${prep} + ${CASE_NAME[cs]}: ${Object.entries((indef ? INDEF : DEF)[cs]).map(([g, x]) => `${ART[g]} → ${x}`).join(', ')}`)));
    LD.say(`${prep} ${a} ${w.w}`);
    await LD.next(c, { auto: r.ok ? 1300 : 0 });
  }
  const ENDINGS = {   // [article set, case] -> ending by gender
    'def nom': { m: 'e', f: 'e', n: 'e' }, 'def akk': { m: 'en', f: 'e', n: 'e' }, 'def dat': { m: 'en', f: 'en', n: 'en' },
    'indef nom': { m: 'er', f: 'e', n: 'es' }, 'indef akk': { m: 'en', f: 'e', n: 'es' }, 'indef dat': { m: 'en', f: 'en', n: 'en' },
  };
  const FRAMES = { nom: ['Das ist', '.'], akk: ['Ich suche', '.'], dat: ['mit', ''] };
  const adjPool = () => {
    const ok = (w) => w.pos === 'adj' && F(w, 'comp').length && /^[a-zäöüß]+$/.test(w.w) && !/(el|er|e|hoch)$/.test(w.w) && w.w.length <= 9;
    const mine = W.filter((w) => ok(w) && introduced(w.i));
    return mine.length >= 8 ? mine : W.filter(ok).slice(0, 40);
  };
  async function adjEndingTask() {
    const w = pick(nounPool()), adj = pick(adjPool().slice(0, 150)), set = Math.random() < 0.5 ? 'def' : 'indef', cs = pick(['nom', 'akk', 'dat']);
    const a = (set === 'def' ? DEF : INDEF)[cs][w.g], end = ENDINGS[`${set} ${cs}`][w.g], [pre, post] = FRAMES[cs];
    const want = adj.w + end;
    const c = card(h('div', { class: 'kind' }, `Adjective endings · ${CASE_NAME[cs]}`),
      h('div', { class: 'prompt small' }, `${pre} ${a} ___ ${w.w}${post}`),
      h('div', { class: 'sub', html: `${esc(adj.w)} (${esc(adj.m[0].split(/[,;]/)[0])}) · ${headHTML(w)}` }));
    const r = await LD.typeIn(c, { placeholder: `${adj.w}…`, check: (g) => checkAgainst(g.split(' ').pop(), [want]), extras: EXTRAS, lang: 'de' });
    LD.grade('g:adjend', r.ok ? 3 : 1); done(r.ok);
    const why = set === 'def' ? (cs === 'nom' || (cs === 'akk' && w.g !== 'm') ? 'after der/die/das the article shows the case, so just -e' : '-en: after dem/der/den the ending is -en')
      : end === 'en' ? '-en: after einem/einer/einen' : `-${end}: “${a}” can’t show ${ART[w.g]}, so the adjective does`;
    c.append(feedback(r, h('b', { class: 'big' }, `${pre} ${a} ${want} ${w.w}${post}`), h('div', { class: 'dim' }, why)));
    LD.say(`${pre} ${a} ${want} ${w.w}`);
    await LD.next(c, { auto: r.ok ? 1500 : 0 });
  }

  // ---------- grammar ----------
  async function grammarIntro(g) {
    const c = card(h('div', { class: 'kind' }, `Grammatik · ${g.lvl}`),
      h('div', { class: 'lesson' }, h('h2', {}, g.title), h('div', { class: 'form' }, g.form), h('p', { html: g.note }),
        h('div', { class: 'ex' }, h('div', { class: 'desen' }, g.ex[0]), h('div', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0], { rate: 0.9 }))));
    LD.say(g.ex[0], { rate: 0.9 });
    await LD.next(c, { label: 'Try it' });
    S.notes.grammar[g.id] = Date.now();
    for (let k = 0; k < 3; k++) { clear(); await grammarDrill(g); }
  }
  async function grammarDrill(g) {
    if (g.drill === 'gender') { await genderTask(); return; }
    if (g.drill === 'case') { await caseTask(); LD.grade(`g:${g.id}`, 3); return; }
    if (g.drill === 'adjend') { await adjEndingTask(); LD.grade(`g:${g.id}`, 3); return; }
    if (g.drill) {
      const pool = W.filter((w) => w.pos === g.drill && w.f && formQuestion(w, g.slot) && (introduced(w.i) || w.i < 150));
      await formsTask(pick(pool.slice(0, 80)), g.slot);
      LD.grade(`g:${g.id}`, 3);
      return;
    }
    const pool = sentencesWith((s) => g.test.test(s.n) && s.k.length >= 3 && s.k.length <= 10);
    if (!pool.length) { LD.grade(`g:${g.id}`, 3); return; }
    const sen = SEN[pick(pool.slice(-60))];
    const pieces = sen.n.replace(/[.!?]$/, '').split(' ');
    const c = card(h('div', { class: 'kind' }, `Build the sentence · ${g.title}`), h('div', { class: 'prompt small' }, sen.e), h('div', { class: 'sub' }, g.form));
    const r = await LD.builder(c, pieces, { joiner: ' ' });
    const ok = r.ok || r.given.toLowerCase() === pieces.join(' ').toLowerCase();
    LD.grade(`g:${g.id}`, ok ? 3 : 1); done(ok);
    c.append(h('div', { class: `feedback ${ok ? 'ok' : 'no'}` }, h('div', { class: 'desen', html: sentenceHTML(sen) }), h('div', { class: 'dim' }, sen.e)));
    glossOnClick($('.feedback .desen', c));
    LD.say(sen.n, { rate: 0.95 });
    await LD.next(c);
  }
  const grammarSeen = (g) => !!S.notes.grammar[g.id] || levelIndex(g.lvl) < levelIndex(LV.start);
  function grammarDue() {
    const lvl = currentLevel();
    for (const g of DE_GRAMMAR) {
      if (grammarSeen(g)) continue;
      const gl = levelIndex(g.lvl);
      if (gl > lvl) return null;
      const same = DE_GRAMMAR.filter((x) => x.lvl === g.lvl), k = same.indexOf(g);
      const lo = gl ? CUTS[gl - 1] : 0, span = CUTS[gl] - lo;
      let met = 0;
      for (let i = lo; i < CUTS[gl]; i++) if (wc(i, 'listen')) met++;
      // spread a level's grammar over its first 60% of words; the first point comes after ~25 words
      if (gl < lvl || met >= Math.max(25, span * 0.6 * k / same.length)) return g;
      return null;
    }
    return null;
  }

  // ---------- quick checks of the levels below the start (levels.js): nouns by their article ----------
  async function articleCheck(w, c) {
    let r;
    if (w.pos === 'noun' && 'mfn'.includes(w.g || 'x')) {
      c.append(h('div', { class: 'sub' }, 'der, die or das — and do you know it?'));
      r = await LD.choice(c, ['der', 'die', 'das', 'don’t know it'], { m: 0, f: 1, n: 2 }[w.g], { label: (x) => h('b', { class: x.length === 3 ? `g${{ der: 'm', die: 'f', das: 'n' }[x]}` : 'dim' }, x) });
      c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}${genderHint(w)}` }));
    } else {
      const opts = shuffle([w, ...distractors(w)]);
      c.append(h('div', { class: 'sub' }, 'What does it mean?'));
      r = await LD.choice(c, [...opts, null], opts.indexOf(w), { label: (x) => (x ? x.m[0] : h('span', { class: 'dim' }, 'don’t know it')) });
      c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}` }));
    }
    return r;
  }
  async function welcomeTask() {
    const st = levelIndex(LV.start), below = LEVELS.slice(0, st).join(' and ');
    const c = card(h('div', { class: 'notice' }, h('h2', {}, `Willkommen! Starting at ${LV.start}`),
      h('p', { html: st ? `The ${startCut().toLocaleString('en')} most used words (${below}) count as known, and their grammar is in the <b>Grammar</b> tab to look up. New words start at ${LV.start}.` : 'Everything starts from the first words.' }),
      st ? h('p', { html: `To find gaps, a few <b>quick checks</b> from ${below} come each day (der/die/das, or the meaning). Anything you miss becomes a new word.` }) : null,
      h('p', { class: 'dim', html: 'Wrong level? Change it under <b>Path</b> (on the left, or below the card on a smaller screen).' })));
    await LD.next(c, { label: 'Los geht’s' });
    S.notes.welcome = 1; LD.save();
  }

  // ---------- graded input ----------
  function emptyNotice(text) { card(h('div', { class: 'notice' }, h('h2', {}, 'Noch nicht'), h('p', {}, text))); return sleep(1e9); }
  async function readingTask() {
    const pool = sentencesWith((s) => s.k.length >= 3);
    if (!pool.length) return emptyNotice('Reading starts after your first words.');
    const sen = SEN[pick(pool.slice(-300))];
    const c = card(h('div', { class: 'kind' }, 'Lesen · read'), h('div', { class: 'desen big', html: sentenceHTML(sen) }), h('div', { class: 'sub' }, 'Click a word for its meaning.'));
    glossOnClick($('.desen', c));
    const reveal = h('div', { class: 'feedback', style: { display: 'none' } }, sen.e, ' ', LD.speakBtn(sen.n));
    c.append(reveal);
    await LD.next(c, { label: 'Show the meaning' });
    reveal.style.display = '';
    LD.say(sen.n);
    const g = await LD.rate(c, ['Didn’t get it', 'Partly', 'Understood', 'Easy']);
    done(g >= 3);
  }
  async function listeningTask() {
    const pool = sentencesWith((s) => s.k.length >= 3, { maxUnknown: 0 });
    if (pool.length < 4) return emptyNotice('Listening starts after your first words.');
    const sen = SEN[pick(pool.slice(-250))];
    const opts = shuffle([sen, ...shuffle(pool.filter((x) => SEN[x].e !== sen.e)).slice(0, 3).map((x) => SEN[x])]);
    const c = card(h('div', { class: 'kind' }, 'Hören · listen'), h('div', { class: 'prompt' }, LD.speakBtn(sen.n)), h('div', { class: 'sub' }, 'What did you hear?'));
    LD.say(sen.n, { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(sen), { label: (x) => x.e });
    done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, h('div', { class: 'desen', html: sentenceHTML(sen) })));
    glossOnClick($('.feedback .desen', c));
    await LD.next(c);
  }
  async function dictationTask() {
    const pool = sentencesWith((s) => s.k.length >= 2 && s.k.length <= 7, { maxUnknown: 0 });
    if (!pool.length) return emptyNotice('Dictation starts after your first words.');
    const sen = SEN[pick(pool.slice(-250))];
    const c = card(h('div', { class: 'kind' }, 'Diktat · write what you hear'), h('div', { class: 'prompt' }, LD.speakBtn(sen.n), LD.speakBtn(sen.n, { rate: 0.7 })), h('div', { class: 'sub' }, 'Second button = slowly'));
    LD.say(sen.n, { force: true });
    const r = await LD.typeIn(c, { placeholder: 'type the sentence', check: (g) => {
      const a = fold(norm(g)), b = fold(norm(sen.n)), d = lev(a, b);
      return d === 0 ? { ok: true } : d <= Math.max(1, b.length / 15) ? { ok: true, partial: true, message: 'Close — compare the spelling.' } : { ok: false };
    }, extras: EXTRAS, lang: 'de' });
    done(r.ok);
    c.append(feedback(r, h('div', { class: 'desen', html: sentenceHTML(sen) }), h('div', { class: 'dim' }, sen.e)));
    glossOnClick($('.feedback .desen', c));
    await LD.next(c);
  }
  async function shadowTask() {
    const pool = sentencesWith((s) => s.k.length >= 3 && s.k.length <= 9, { maxUnknown: 0 });
    if (!pool.length) return emptyNotice('Speaking practice starts after your first words.');
    const sen = SEN[pick(pool.slice(-250))];
    const c = card(h('div', { class: 'kind' }, 'Sprechen · shadowing'), h('div', { class: 'desen big', html: sentenceHTML(sen) }), h('div', { class: 'sub' }, sen.e, ' ', LD.speakBtn(sen.n, { rate: 0.9 })));
    glossOnClick($('.desen', c));
    LD.say(sen.n, { rate: 0.9, force: true });
    const r = await speakCheck(c, [sen.n], { sentence: true, rate: 0.9 });
    if (r) done(r.ok);
    else { const g = await LD.rate(c, ['Couldn’t', 'Stumbled', 'Said it', 'Smooth']); done(g >= 3); }
    await LD.next(c);
  }

  // ---------- choosing what comes next ----------
  function nextNew() {
    const q = (S.notes.queue || []).find((i) => !wc(i, 'listen'));   // gaps from the checks, "learn it next"
    if (q != null) return W[q];
    S.notes.next = Math.max(S.notes.next || 0, startCut());
    while (S.notes.next < W.length && introduced(S.notes.next)) S.notes.next++;
    return W[S.notes.next];
  }
  function nextLookAlike() {
    const r = LD.dayRec();
    if ((r.cog || 0) >= 5) return null;
    const lim = CUTS[Math.min(CUTS.length - 1, currentLevel() + 1)];
    for (let i = Math.max(S.notes.next || 0, startCut()); i < lim; i++) if (W[i].cog && !introduced(i)) return W[i];
    return null;
  }
  function upgrades() {
    let n = 0;
    for (const [id, c] of Object.entries(S.cards)) if (/:(speak|forms)$/.test(id) && c.first >= Date.now() - 20 * 3600e3) n++;
    if (n >= 10) return null;
    for (const [id, c] of Object.entries(S.cards)) {
      const m = id.match(/^w:(\d+):recall$/);
      if (!m || c.step >= 0 || c.s < 3) continue;
      const w = W[+m[1]];
      if (!wc(w.i, 'forms') && formQuestion(w)) return () => formsTask(w);
      if (!wc(w.i, 'speak') && LD.canSpeak()) return () => speakTask(w);
    }
    return null;
  }
  function taskFor(id) {
    const [kind, key, skill] = id.split(':');
    if (kind === 'w') return { listen: listenTask, recall: recallTask, speak: speakTask, forms: formsTask }[skill].bind(null, W[+key]);
    if (kind === 'g') return { gender: () => genderTask(), cases: caseTask, adjend: adjEndingTask }[key] || (() => grammarDrill(DE_GRAMMAR.find((g) => g.id === key)));
  }
  let turn = 0, studyN = 0;
  function nextStudy() {
    if (LV.needsSetup()) return LV.setupTask;
    if (!S.notes.welcome) return welcomeTask;
    if (lessonsFirst()) {
      const lesson = LESSONS.slice(0, 3).find((l) => !S.notes.lessons[l.id]);
      if (lesson && (lesson.id !== 'stress' || Object.keys(S.cards).length > 40)) return () => lessonTask(lesson);
    }
    const due = LD.dueCards();
    if (due.length) return taskFor(due[0]);
    const g = grammarDue();
    if (g) return () => grammarIntro(g);
    const chk = studyN++ % 4 === 0 && LV.nextCheck();
    if (chk) return () => LV.checkTask(chk);
    const learning = Object.values(S.cards).filter((c) => c.s < 1 || c.step >= 0).length;
    if (learning < 25) {
      if (LD.newToday() < S.settings.newPerDay) {
        const w = nextNew();
        if (w) return () => introTask(w, !!w.cog && !S.notes.gaps[w.i], S.notes.gaps[w.i] ? `From the quick check · ${w.l}` : '');
      }
      const la = nextLookAlike();
      if (la) return async () => { LD.dayRec().cog = (LD.dayRec().cog || 0) + 1; await introTask(la, true); };
    }
    const up = upgrades();
    if (up) return up;
    const list = [readingTask, caseTask, listeningTask, adjEndingTask, dictationTask, () => genderTask(), LD.canSpeak() ? shadowTask : readingTask];
    return list[turn++ % list.length];
  }
  function nextFor(m) {
    if (m === 'study') return nextStudy();
    if (m === 'sounds') {
      if (!S.notes.lessons.speak && LD.canSpeak()) return () => lessonTask(LESSONS[3]);
      return Math.random() < 0.6 || !LD.canSpeak() ? pairTask : sayWordTask;
    }
    if (m === 'read') return readingTask;
    if (m === 'listen') return Math.random() < 0.5 ? listeningTask : dictationTask;
    if (m === 'speak') return shadowTask;
    if (m === 'forms') {
      const due = LD.dueCards().filter((id) => id.endsWith(':forms') || /^g:(gender|cases|adjend)$/.test(id));
      if (due.length) return taskFor(due[0]);
      const pool = W.filter((w) => introduced(w.i) && formQuestion(w));
      const x = Math.random();
      return x < 0.2 ? () => genderTask() : x < 0.4 ? caseTask : x < 0.6 ? adjEndingTask : () => formsTask(pick(pool.slice(-400)));
    }
  }
  async function run(m) {
    const my = ++gen;
    mode = m; LD.setMode(m);
    while (my === gen) {
      clear();
      try { await nextFor(m)(); } catch (e) { console.error(e); card(h('div', { class: 'notice' }, h('p', {}, 'Something went wrong: ' + e.message))); await sleep(1500); }
      if (my !== gen) return;
    }
  }
  LD.on('mode', (m) => run(m));

  // ---------- side panels ----------
  let leftTab = 'path';
  function refresh() {
    const lvl = currentLevel(), lo = lvl ? CUTS[lvl - 1] : 0;
    let met = 0;
    for (let i = lo; i < CUTS[lvl]; i++) if (introduced(i)) met++;
    LD.hud({ due: LD.dueCards().length, levelText: lessonsDone() ? LEVELS[lvl] : 'Sounds', levelPct: lessonsDone() ? met / (CUTS[lvl] - lo) : Object.keys(S.notes.lessons).length / 2 });
    renderLeft(); renderRight();
  }
  const LEVEL_NOTE = Object.fromEntries(LEVELS.map((l) => [l, LD.t(`cefr.${l}`)]));
  function renderLeft() {
    const L = ui.left; L.innerHTML = '';
    L.append(h('div', { class: 'subtabs' }, [['path', 'Path'], ['sounds', 'Sounds'], ['grammar', 'Grammar'], ['words', 'Words']]
      .map(([id, label]) => h('button', { class: leftTab === id ? 'on' : '', onclick: () => { leftTab = id; renderLeft(); } }, label))));
    if (leftTab === 'path') {
      const lvl = currentLevel(), st = levelIndex(LV.start);
      const steps = lessonsFirst() ? [h('div', { class: `step ${lessonsDone() ? 'done' : 'now'}` }, h('span', { class: 'dot' }, lessonsDone() ? '✓' : '·'), h('div', {}, 'Laute · sounds', h('small', {}, 'umlauts, ch / sch / z, stress')))] : [];
      LEVELS.forEach((l, k) => {
        const lo = k ? CUTS[k - 1] : 0;
        let met = 0, solid = 0;
        for (let i = lo; i < CUTS[k]; i++) {
          if (introduced(i)) met++;
          if (LD.level(wc(i, 'recall')) >= 3) solid++;
        }
        const gram = DE_GRAMMAR.filter((g) => g.lvl === l), gseen = gram.filter(grammarSeen).length;
        const state = met >= (CUTS[k] - lo) * 0.9 ? 'done' : k === lvl && lessonsDone() ? 'now' : k > lvl ? 'locked' : '';
        const info = k < st ? LV.bandInfo(k).text : `${met} / ${CUTS[k] - lo} words · ${solid} solid · grammar ${gseen}/${gram.length}`;
        steps.push(h('div', { class: `step ${state}` }, h('span', { class: 'dot' }, state === 'done' ? '✓' : l),
          h('div', {}, `${l} · ${LEVEL_NOTE[l]}`, h('small', {}, info), h('div', { class: 'bar' }, h('i', { style: { width: `${100 * met / (CUTS[k] - lo)}%` } })))));
      });
      L.append(LD.section('Vom Anfang bis fließend · start to fluent', h('div', { class: 'path' }, steps)),
        LV.startPicker(),
        LD.section('How it works', h('p', { class: 'dim small' }, 'Words come in the order Germans use them most, nouns always with der / die / das. Each is practised as hearing it, saying it from memory, in sentences, and its forms — each comes back just before you would forget it. Cases and adjective endings are drilled on words you know.')));
    } else if (leftTab === 'sounds') {
      L.append(LD.section('Sounds', LESSONS.map((l) => h('details', {}, h('summary', {}, l.title), l.body()))));
    } else if (leftTab === 'grammar') {
      L.append(LD.section('Grammar', h('div', { class: 'glist' }, DE_GRAMMAR.map((g) => h('details', { class: grammarSeen(g) ? '' : 'locked' },
        h('summary', {}, h('span', { class: 'tag' }, g.lvl), g.title), h('div', { class: 'form' }, g.form), h('p', { html: g.note }),
        h('div', { class: 'ex' }, g.ex[0], ' — ', h('span', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0])))))));
    } else {
      const mine = Object.entries(S.cards).filter(([id]) => /^w:\d+:listen$/.test(id)).sort((a, b) => b[1].first - a[1].first);
      L.append(LD.section(`Your words (${mine.length})`, h('div', { class: 'wlist' }, mine.slice(0, 80).map(([id]) => {
        const w = W[+id.split(':')[1]], lv = LD.level(wc(w.i, 'recall'));
        return h('div', { class: 'wl', onclick: () => LD.say(head(w), { force: true }) }, h('b', { html: headHTML(w) }), h('span', { class: 'dim' }, w.m[0]), h('i', { class: `lv l${lv}` }));
      }))));
    }
  }
  const BEYOND = {
    A1: 'Deutsche Welle’s free course “Nicos Weg” (learngerman.dw.com) goes well alongside the desk.',
    A2: 'Easy German on YouTube (street interviews with subtitles in both languages), and DW’s “Langsam gesprochene Nachrichten”: news read slowly.',
    B1: 'Easy German and DW’s slow news, then German series with German subtitles (Dark, How to Sell Drugs Online (Fast), Babylon Berlin). The Goethe-Zertifikat B1 has free practice tests.',
    B2: 'Tagesschau in 100 Sekunden, podcasts (Zeit Verbrechen, Fest & Flauschig), and books you would read in English. Write a little every week and get it corrected.',
    C1: 'Live in it: Die Zeit or Der Spiegel, talk radio, comedy (heute-show). Keep the desk for the rarer words that turn up.',
  };
  function renderRight() {
    const R = ui.right; R.innerHTML = '';
    const day = LD.today();
    if (S.notes.wod[day] == null) {
      const featured = new Set(Object.values(S.notes.wod));
      const lvl = currentLevel();
      // subtitles over-represent crime drama, so a few words never become the word of the day
      const grim = /^(schießen|töten|tot|Tod|sterben|Waffe|Pistole|Blut|Mord|Mörder|Leiche|Kugel|Schuss|Polizei|Gefängnis|Krieg|Bombe|Messer|vergewaltigen|Folter|umbringen)/;
      const pool = W.slice(Math.max(60, startCut()), CUTS[Math.min(CUTS.length - 1, lvl + 1)]).filter((w) => !featured.has(w.i) && ['noun', 'verb', 'adj'].includes(w.pos) && w.ex >= 0 && !grim.test(w.w));
      S.notes.wod[day] = (pick(pool) || W[100]).i;
      LD.save();
    }
    const w = W[S.notes.wod[day]], ex = w.ex >= 0 ? SEN[w.ex] : null;
    const learnBtn = wc(w.i, 'listen') ? h('span', { class: 'dim small' }, 'already yours') : h('button', { class: 'ghost small', onclick: (e) => { S.notes.queue = [w.i, ...(S.notes.queue || [])]; e.target.textContent = 'next up ✓'; LD.save(); } }, 'learn it next');
    R.append(LD.section('Wort des Tages · word of the day',
      h('div', { class: 'wod', html: headHTML(w) }), h('div', { class: 'sub' }, w.ipa || '', ' ', LD.speakBtn(head(w))),
      h('div', { class: 'meaning' }, w.m.slice(0, 2).join(' · ')), formsTable(w),
      ex ? h('div', { class: 'example' }, h('div', { class: 'desen' }, ex.n), h('div', { class: 'dim' }, ex.e)) : null, h('div', { class: 'row end' }, learnBtn)));
    const r = LD.dayRec();
    const met = Object.keys(S.cards).filter((id) => /^w:\d+:listen$/.test(id)).length;
    const solid = Object.entries(S.cards).filter(([id, c]) => /:recall$/.test(id) && LD.level(c) >= 3).length;
    R.append(LD.section('Heute · today',
      h('div', { class: 'stat' }, 'Answers', h('b', {}, `${r.answers}${r.answers ? ` · ${Math.round(100 * r.right / r.answers)}% right` : ''}`)),
      h('div', { class: 'stat' }, 'Study time', h('b', {}, `${Math.round(r.secs / 60)} min`)),
      h('div', { class: 'stat' }, 'New today', h('b', {}, `${r.new}${r.cog ? ` + ${r.cog} look-alikes` : ''}`)),
      startCut() ? h('div', { class: 'stat' }, 'Quick checks', h('b', {}, `${r.checks || 0} / ${LV.CHECKS_PER_DAY}`)) : null,
      h('div', { class: 'stat' }, 'Words learned · solid', h('b', {}, `${met} · ${solid}`))));
    R.append(LD.section('Last 18 weeks', LD.heatmap()));
    R.append(LD.section('Beyond the desk', h('p', { class: 'dim small' }, BEYOND[LEVELS[currentLevel()]])));
  }

  refresh();
  setInterval(refresh, 60e3);
  run('study');
})();
