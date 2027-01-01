// The common desk for alphabetic languages (German, Norwegian). The method, beginner to fluent:
//  1. Sounds: the letters and vowels that aren't English, heard, told apart (minimal pairs) and said.
//  2. Words by real frequency, 8,000 lemmas from A1 to C1, nouns with their article. English look-alikes are
//     flagged and a few extra come each day. Each word has skills scheduled with FSRS: listen, recall, speak, forms.
//  3. The language's own grammar, drilled by generating forms and rebuilding real sentences.
//  4. Graded input: reading, listening, dictation and shadowing with sentences built from words already met.
// A learner can start above A1: words of lower levels count as known, a few are spot-checked each day, and misses
// are taught as new words (levels.js).
//
// A language is a profile, its folder's desk.js: LD.alphaDesk(P). P holds what doesn't need the word list (texts,
// sound lessons, tips); P.setup(X) gets the word list and the desk's tools and returns the rest (articles, forms,
// speech matching, its own drills). Its words, lessons and grammar.js stay in the language's folder.
'use strict';
(() => {
  // shared with the profiles (and tests/speech/run-de.mjs reads these two lines)
  const norm = (s) => s.toLowerCase().replace(/[.,!?;:"„“”«»¿¡]/g, '').replace(/\s+/g, ' ').trim();
  function lev(a, b) {
    const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = dp[0]; dp[0] = i;
      for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
    }
    return dp[b.length];
  }
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  // Speech judging for a profile, from what Whisper wrote. The profile gives said (its spelling made plain: case,
  // accents, numbers written out), sound (a key that letters sounding alike share), arts (articles a word may
  // carry) and small (words a sentence may lose). Words: heard as written, or close by sound unless what was
  // written is another word on the list. Sentences: every word that isn't small heard, and most of all of them.
  function speech({ W, FORMS, CODE, said, sound, arts, small, close = { long: 6, sentence: 6 }, share = 0.75 }) {
    const toks = (s) => said(s).split(' ').filter((t) => t && !arts.has(t));
    const bare = (t) => toks(t).join('');
    let known = null;
    function otherWord(heard, targets) {
      known ??= new Set([...W.map((o) => said(o.w)), ...Object.keys(FORMS || {}).map(said)]);
      const t = toks(heard), whole = t.join('');
      return !targets.some((x) => bare(x) === whole) && (known.has(whole) || (t.length === 1 && known.has(t[0])));
    }
    // the word split in two or run together with the next one
    function runs(heard) {
      const t = toks(heard), out = [];
      for (let i = 0; i < t.length; i++) for (let j = i + 1; j <= Math.min(t.length, i + 3); j++) out.push(t.slice(i, j).join(''));
      return out;
    }
    const heardWord = (heard, targets) => runs(heard).some((r) => targets.some((t) => r === bare(t)));
    function closeWord(heard, targets) {
      const got = runs(heard).map(sound);
      return targets.some((t) => { const k = sound(bare(t)); return k.length >= 3 && got.some((g) => g === k || (k.length >= close.long && lev(g, k) <= 1)); });
    }
    function shadowScore(heard, text) {
      const one = said(heard).split(' ').filter(Boolean), got = [...one, ...one.slice(1).map((t, i) => one[i] + t)], gotK = got.map(sound);
      const parts = said(text).split(' ').filter(Boolean).map((t) => {
        const k = sound(t);
        const hit = got.includes(t) || gotK.includes(k) || (k.length >= close.sentence && gotK.some((g) => lev(g, k) <= 1));
        return { tok: t, hit, small: small.has(t) };
      });
      const score = parts.filter((p) => p.hit).length / (parts.length || 1);
      return { parts, score, ok: score >= share && parts.every((p) => p.hit || p.small) };
    }
    // the card's text is Whisper's hint, for words and sentences alike
    function listen(targets, { ms }) {
      return LD.hear(CODE, ms, targets[0]).then((got) => ({ alts: [...got].map(String) }));
    }
    function judge({ alts }, targets, { sentence }) {
      if (sentence) {
        const best = alts.map((a) => shadowScore(a, targets[0])).sort((x, y) => (y.ok - x.ok) || y.score - x.score)[0];
        const ok = !!best && best.ok, score = best ? best.score : 0;
        return { ok, score, html: `${LD.t('desk.heard', { text: esc(alts[0] || '') })}<br>${(best ? best.parts : []).map((p) => `<span class="${p.hit ? 'good' : p.small ? 'dim' : 'bad'}">${esc(p.tok)}</span>`).join(' ')} — ${Math.round(score * 100)}%` };
      }
      let ok = alts.some((a) => heardWord(a, targets)), near = false;
      if (!ok && alts.length && !otherWord(alts[0], targets) && alts.some((a) => closeWord(a, targets))) ok = near = true;
      return { ok, close: near, html: LD.t('desk.heard', { text: esc(alts[0] || '') }) + (near ? LD.t('desk.close') : '') };
    }
    return { listen, judge };
  }
  LD.alpha = { norm, lev, esc, speech };

  LD.alphaDesk = async (P) => {
    const { h, $, shuffle, pick, sleep } = LD;
    const K = (k, v) => LD.t(`${P.id}.${k}`, v);
    const S = LD.load(P.id);
    for (const k of ['lessons', 'grammar', 'checked', 'gaps']) S.notes[k] = S.notes[k] || {};
    S.notes.wod = S.notes.wod || {};
    const CODE = P.code, GRAMMAR = P.grammar, T = P.tune;

    const ui = LD.frame({
      title: `LanguageDesk · ${LD.t(P.langName)}`, native: P.native, code: CODE, theme: P.id, wallpaper: P.wallpaper,
      modes: [
        { id: 'study', label: P.modes.study, en: LD.t('desk.mode.learn'), hint: LD.t('desk.hint.study') },
        { id: 'sounds', label: P.modes.sounds, en: LD.t('desk.mode.sounds'), hint: LD.t('desk.hint.sounds') },
        { id: 'read', label: P.modes.read, en: LD.t('desk.mode.read'), hint: LD.t('desk.hint.read') },
        { id: 'listen', label: P.modes.listen, en: LD.t('desk.mode.listen'), hint: LD.t('desk.hint.listen') },
        { id: 'speak', label: P.modes.speak, en: LD.t('desk.mode.speak'), hint: LD.t('desk.hint.speak') },
        { id: 'forms', label: P.modes.forms, en: K('mode.forms'), hint: K('hint.forms') },
      ],
    });
    document.body.classList.add('alpha');
    ui.stage.append(h('div', { class: 'notice' }, h('h2', {}, P.words.wait), h('p', {}, LD.t('desk.loading', { n: '8,000' }))));
    const D = await LD.dataReady;
    const W = D.words, FORMS = D.forms, SEN = D.sentences, LEVELS = D.levels, CUTS = D.cuts;

    // ---------- words ----------
    const wc = (i, skill) => LD.card(`w:${i}:${skill}`);
    const levelIndex = (l) => LEVELS.indexOf(l);
    let LV;
    const startCut = () => LV.startCut();
    const introduced = (i) => !!wc(i, 'listen') || LV.assumed(i);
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
    // right if any accepted answer matches (also typed without the special letters: P.fold); one letter off = a typo
    function checkAgainst(given, accepted) {
      const g = P.fold(norm(given)), acc = accepted.map((a) => P.fold(norm(a)));
      if (acc.includes(g)) return { ok: true };
      const close = accepted.find((a) => { const f = P.fold(norm(a)); return f.length > 3 && lev(g, f) === 1; });
      if (close) return { ok: true, partial: true, message: LD.t('desk.spelled', { word: close }) };
      return { ok: false };
    }
    function distractors(w, n = 3) {
      const pool = W.filter((x) => x.i !== w.i && x.pos === w.pos && x.m[0] !== w.m[0] && Math.abs(x.i - w.i) < 600);
      return shuffle(pool.length >= n ? pool : W.filter((x) => x.i !== w.i && x.m[0] !== w.m[0]).slice(0, 400)).slice(0, n);
    }

    // ---------- sentences ----------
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
        const box = h('div', { class: 'gloss' }, h('b', { html: L.headHTML(w) }), h('div', {}, w.m.slice(0, 2).join('; ')));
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
    const feedback = (r, ...kids) => h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}` }, ...kids);
    const typeIn = (c, o) => LD.typeIn(c, { extras: P.extras, lang: P.lang, ...o });

    // the language's part, with the tools it builds on
    const X = { W, FORMS, SEN, S, K, CODE, card, clear, done, feedback, typeIn, introduced, wc, distractors, currentLevel, checkAgainst,
      sentenceHTML, glossOnClick, norm, lev, esc, startCut: () => startCut(), levelIndex };
    const L = P.setup(X);
    LD.speech = { listen: L.listen, judge: L.judge };   // for tests/speech/run-alpha.mjs
    X.headHTML = L.headHTML; X.head = L.head;
    LV = LD.levels({ key: P.id, W, labels: LEVELS, cuts: CUTS, show: (w) => w.w, say: (w) => LD.say(L.head(w)), learned: (i) => !!wc(i, 'listen'),
      card, done, check: L.levelCheck, distractors, onStart: () => { S.notes.welcome = 0; LD.save(); if (mode === 'study') run('study'); else refresh(); } });
    X.LV = LV;

    // ---------- lessons: sounds ----------
    const hear = (t) => h('button', { class: 'ghost', onclick: () => LD.say(t, { force: true }) }, '🔊 ', t);
    const snd = (rows) => h('div', { class: 'sounds' }, rows.map(([l, ex, d]) => h('div', { class: 'snd' }, h('b', {}, l), hear(ex), h('span', { class: 'dim' }, d))));
    const LESSONS = P.lessons({ h, hear, snd });
    // from A1 the sound lessons come first; starting higher they wait in the Sounds tab
    const lessonsFirst = () => levelIndex(LV.start) <= 0;
    const lessonsDone = () => !lessonsFirst() || LESSONS.slice(0, 2).every((l) => S.notes.lessons[l.id]);
    async function lessonTask(l) {
      const c = card(h('div', { class: 'kind' }, K('lessonKind')), h('div', { class: 'lesson' }, h('h2', {}, l.title), l.body()));
      await LD.next(c, { label: LD.t('desk.gotIt') });
      S.notes.lessons[l.id] = Date.now(); LD.save();
      if (l === LESSONS[0] || l === LESSONS[1]) for (let k = 0; k < 5; k++) { clear(); await pairTask(); }
    }

    // ---------- sounds: minimal pairs (words that differ by one vowel) ----------
    const pairs = (() => {
      const groups = {};
      for (const w of W.slice(0, 4000)) {
        const s = w.w.toLowerCase();
        if (s.length < 2 || s.length > 7) continue;
        for (let k = 0; k < s.length; k++) {
          if (!P.vowels.includes(s[k])) continue;
          const key = s.slice(0, k) + '*' + s.slice(k + 1);
          (groups[key] = groups[key] || []).push(w);
        }
      }
      // common words first: a pair is only as easy as its rarest word
      return Object.values(groups).filter((g) => g.length >= 2).sort((a, b) => Math.max(...a.map((w) => w.i)) - Math.max(...b.map((w) => w.i)));
    })();
    async function pairTask() {
      const g = pick(pairs.slice(0, 150)), opts = shuffle(g).slice(0, 4), w = pick(opts);
      const c = card(h('div', { class: 'kind' }, LD.t('desk.whichWord')), h('div', { class: 'prompt' }, LD.speakBtn(w.w)), h('div', { class: 'sub' }, LD.t('desk.listenVowel')));
      LD.say(w.w, { force: true });
      const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => h('span', {}, h('b', {}, x.w), h('span', { class: 'dim' }, `  ${x.m[0]}`)) });
      done(r.ok);
      c.append(feedback(r, ...opts.map((x) => h('button', { class: 'ghost', onclick: () => LD.say(x.w, { force: true }) }, '🔊 ', x.w, x.ipa ? h('small', { class: 'dim' }, ` ${x.ipa}`) : ''))));
      await LD.next(c, { auto: r.ok ? 1200 : 0 });
    }
    async function sayWordTask() {
      const pool = W.slice(0, Math.max(60, CUTS[currentLevel()])).filter((w) => introduced(w.i) && w.w.length > 2);
      const w = pick(pool.length > 10 ? pool : W.slice(20, 120));
      const c = card(h('div', { class: 'kind' }, LD.t('desk.sayIt')), h('div', { class: 'prompt', html: L.headHTML(w) }), h('div', { class: 'sub' }, w.ipa || '', ' ', LD.speakBtn(L.say(w))));
      LD.say(L.say(w), { force: true });
      const r = await speakCheck(c, [w.w], { word: w });
      if (r) done(r.ok);
      await LD.next(c);
    }

    // Checks one spoken answer: automatically (offline Whisper or, if selected, Microsoft's recognition, judged by the
    // profile's L.listen and L.judge), else by ear (record and compare). Resolves {ok, heard?, grade?}, or null if the
    // microphone is unavailable.
    function speakCheck(c, targets, { sentence = false, word = null, native = targets[0], rate = 1, reveal = null } = {}) {
      if (!LD.canListen()) return LD.selfCheck(c, native, { rate, reveal, maxMs: sentence ? 12000 : 6000 });
      const status = h('div', { class: 'sub' }), talk = h('button', { class: 'primary' }, LD.t('desk.speak'));
      c.append(h('div', { class: 'row end' }, talk), status);
      return new Promise((res) => {
        const t0 = performance.now();
        LD.keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); talk.click(); } });
        talk.onclick = async () => {
          talk.disabled = true; status.textContent = P.words.listening;
          try {
            const got = await L.listen(targets, { sentence, word, ms: sentence ? 9000 : 5000 });
            if (!got.alts.length) { LD.log({ kind: sentence ? 'sentence' : 'word', target: targets[0], heard: '', ok: null }); status.textContent = LD.t('desk.didntCatch'); talk.disabled = false; return; }
            const { ok, score = 1, close = false, html } = L.judge(got, targets, { sentence, word });
            status.innerHTML = html;
            LD.keys(null);
            const r = { ok, heard: got.alts[0], ms: performance.now() - t0 };
            const logId = LD.log({ kind: sentence ? 'sentence' : 'word', target: targets[0], accepted: targets, heard: got.alts[0], ok, score: Math.round(score * 100) / 100, close });
            if (!ok) status.append(h('button', { class: 'ghost', onclick: (e) => { r.ok = true; r.partial = true; e.target.disabled = true; logId.then((id) => LD.logUpdate(id, { overruled: true })); } }, LD.t('desk.saidRight')));
            res(r);
          } catch (e) { status.textContent = e.message; res(null); }
        };
      });
    }

    // ---------- new words ----------
    async function introTask(w, quick, why = '') {
      const ex = w.ex >= 0 ? SEN[w.ex] : null;
      const c = card(
        h('div', { class: 'kind' }, why || `${LD.t(quick ? 'desk.lookAlike' : 'desk.newWord')} · ${w.l}`, w.cog ? h('span', { class: 'tag cog' }, LD.t('desk.looksEnglish')) : ''),
        h('div', { class: 'prompt', html: L.headHTML(w) }),
        h('div', { class: 'sub' }, w.ipa ? h('span', { class: 'ipa' }, L.ipa(w)) : '', ...(L.introTags ? L.introTags(w) : []), LD.speakBtn(L.say(w))),
        h('div', { class: 'meaning' }, w.m.slice(0, 2).join(' · '), h('span', { class: 'tag' }, w.pos)),
        w.also ? h('div', { class: 'sub' }, LD.t('desk.also'), w.also.map((a) => `${a.m[0]} (${a.pos})`).join(' · ')) : null,
        quick ? null : L.formsTable(w),
        ex ? h('div', { class: 'example' }, h('div', { class: 'sen', html: sentenceHTML(ex, w.i) }), h('div', { class: 'dim' }, ex.e), LD.speakBtn(ex.n, { rate: 0.9 })) : null,
      );
      if (ex) glossOnClick($('.sen', c));
      LD.say(L.sayFull(w, true), { force: true }).then(() => ex && !quick && sleep(350).then(() => mode === 'study' && LD.say(ex.n, { rate: 0.9 })));
      await LD.next(c, { label: LD.t('desk.gotIt') });
      LD.grade(`w:${w.i}:recall`, 3);
      clear();
      await listenTask(w, true);
    }
    async function listenTask(w, first) {
      const opts = shuffle([w, ...distractors(w)]);
      const c = card(h('div', { class: 'kind' }, first ? LD.t('desk.checkHeard') : K('listenKind')), h('div', { class: 'prompt' }, LD.speakBtn(L.say(w))), h('div', { class: 'sub' }, LD.t('desk.pickMeaning')));
      LD.say(L.say(w), { force: true });
      const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => x.m[0] });
      LD.grade(`w:${w.i}:listen`, LD.gradeOf(r, { fast: 3000 })); done(r.ok);
      c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${L.headHTML(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}` }));
      if (!r.ok) LD.say(L.say(w), { force: true });
      await LD.next(c, { auto: r.ok ? 1100 : 0 });
    }
    async function recallTask(w) {
      // a word that has settled is asked inside a sentence half the time: the form the sentence needs, from its translation
      const rc = wc(w.i, 'recall');
      const sens = rc && rc.s >= 4 ? SEN.map((s, si) => si).filter((si) => SEN[si].l <= levelIndex(w.l) + 1 && SEN[si].k.some((t) => t[2] === w.i) && SEN[si].k.length >= 3).slice(0, 30) : [];
      if (sens.length && Math.random() < 0.5) return clozeTask(w, SEN[pick(sens)]);
      const c = card(h('div', { class: 'kind' }, K('recallKind')), h('div', { class: 'prompt small' }, w.m[0]),
        h('div', { class: 'sub' }, w.m.slice(1, 2).join(''), h('span', { class: 'tag' }, w.pos), w.pos === 'noun' ? K('withArticle') : ''));
      const r = await typeIn(c, { placeholder: L.recallPlaceholder(w), check: (g) => L.checkWord(g, w) });
      LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 4500, slow: 14000 })); done(r.ok);
      c.append(h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}`, html: `<b class="big">${L.headHTML(w)}</b> — ${esc(w.m[0])}${r.message ? `<br>${r.message}` : ''}` }));
      LD.say(L.sayFull(w));
      await LD.next(c, { auto: r.ok && !r.partial && !r.message ? 1400 : 0 });
    }
    async function clozeTask(w, sen) {
      const tok = sen.k.find((t) => t[2] === w.i), form = sen.n.slice(tok[0], tok[1]);
      const shown = esc(sen.n.slice(0, tok[0])) + '<span class="gap">＿＿＿</span>' + esc(sen.n.slice(tok[1]));
      const stab = wc(w.i, 'recall').s;
      const c = card(h('div', { class: 'kind' }, LD.t('desk.fillGap')), h('div', { class: 'sen big', html: shown }), h('div', { class: 'sub' }, sen.e),
        h('div', { class: 'sub dim' }, stab < 10 ? `${w.w} — ${w.m[0]}` : LD.t('desk.startsWith', { letter: form[0] })));
      const r = await typeIn(c, { placeholder: LD.t('desk.missingWord'), check: (g) => checkAgainst(g, [form]) });
      LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 6000, slow: 18000 })); done(r.ok);
      c.append(feedback(r, h('div', { class: 'sen', html: sentenceHTML(sen, w.i) }), r.message ? h('div', { html: r.message }) : null));
      glossOnClick($('.feedback .sen', c));
      LD.say(sen.n, { rate: 0.95 });
      await LD.next(c, { auto: r.ok && !r.partial ? 2200 : 0 });
    }
    async function speakTask(w) {
      const c = card(h('div', { class: 'kind' }, K('speakKind')), h('div', { class: 'prompt small' }, w.m[0]), h('div', { class: 'sub' }, h('span', { class: 'tag' }, w.pos), w.pos === 'noun' ? K('withArticle') : ''));
      const word = L.sayFull(w);
      const answer = (cls) => h('div', { class: `feedback ${cls}`, html: `<b class="big">${L.headHTML(w)}</b> ${esc(w.ipa || '')}` });
      const r = await speakCheck(c, L.accepted(w).concat([w.w]), { word: w, native: word, reveal: () => answer('') });
      if (!r) { LD.grade(`w:${w.i}:speak`, 3); return; }
      if (r.grade == null) {      // checked automatically: show the answer now
        c.append(answer(r.ok ? 'ok' : 'no'));
        LD.say(word, { force: true });
      }
      await LD.next(c, { auto: r.ok && !r.partial ? 1400 : 0 });
      LD.grade(`w:${w.i}:speak`, r.grade ?? LD.gradeOf(r, { fast: 4000 })); done(r.ok);
    }
    // one form of a word (L.formQuestion), asked in a frame that shows why it has that form
    async function formsTask(w, slot) {
      const q = L.formQuestion(w, slot);
      if (!q) { LD.grade(`w:${w.i}:forms`, 3); return; }
      const c = card(h('div', { class: 'kind' }, `${P.modes.forms} · ${q.frame}`), h('div', { class: 'prompt small', html: L.headHTML(w) }), h('div', { class: 'meaning' }, q.q));
      const r = await typeIn(c, { placeholder: '…', check: (g) => checkAgainst(L.formTyped(g), q.a) });
      LD.grade(`w:${w.i}:forms`, LD.gradeOf(r, { fast: T.formsFast })); done(r.ok);
      c.append(feedback(r, h('b', {}, (q.full || q.a).join(' / ')), L.formsTable(w)));
      LD.say((q.full || q.a)[0]);
      await LD.next(c, { auto: r.ok && !r.partial ? 1300 : 0 });
    }

    // ---------- grammar (grammar.js) ----------
    async function grammarIntro(g) {
      const c = card(h('div', { class: 'kind' }, `${P.words.grammar} · ${g.lvl}`),
        h('div', { class: 'lesson' }, h('h2', {}, g.title), h('div', { class: 'form' }, g.form), h('p', { html: g.note }),
          h('div', { class: 'ex' }, h('div', { class: 'sen' }, g.ex[0]), h('div', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0], { rate: 0.9 }))));
      LD.say(g.ex[0], { rate: 0.9 });
      await LD.next(c, { label: LD.t('desk.tryIt') });
      S.notes.grammar[g.id] = Date.now();
      for (let k = 0; k < 3; k++) { clear(); await grammarDrill(g); }
    }
    async function grammarDrill(g) {
      // a drill of the language's own (articles, cases…); the article drill keeps only its own card (g:gender)
      if (g.drill && L.drills[g.drill]) { await L.drills[g.drill](); if (g.drill !== 'gender') LD.grade(`g:${g.id}`, 3); return; }
      if (g.drill) {
        const pool = W.filter((w) => w.pos === g.drill && w.f && L.formQuestion(w, g.slot) && (introduced(w.i) || w.i < 150));
        await formsTask(pick(pool.slice(0, T.formsPool)), g.slot);
        LD.grade(`g:${g.id}`, 3);
        return;
      }
      const pool = sentencesWith((s) => g.test.test(s.n) && s.k.length >= 3 && s.k.length <= T.build[0]);
      if (!pool.length) { LD.grade(`g:${g.id}`, 3); return; }
      const sen = SEN[pick(T.build[1] < 0 ? pool.slice(T.build[1]) : pool.slice(0, T.build[1]))];
      const pieces = sen.n.replace(/[.!?]$/, '').split(' ');
      const c = card(h('div', { class: 'kind' }, LD.t('desk.buildSentence', { title: g.title })), h('div', { class: 'prompt small' }, sen.e), h('div', { class: 'sub' }, g.form));
      const r = await LD.builder(c, pieces, { joiner: ' ' });
      // the first word's capital gives it away, so compare without case
      const ok = r.ok || r.given.toLowerCase() === pieces.join(' ').toLowerCase();
      LD.grade(`g:${g.id}`, ok ? 3 : 1); done(ok);
      c.append(h('div', { class: `feedback ${ok ? 'ok' : 'no'}` }, h('div', { class: 'sen', html: sentenceHTML(sen) }), h('div', { class: 'dim' }, sen.e)));
      glossOnClick($('.feedback .sen', c));
      LD.say(sen.n, { rate: 0.95 });
      await LD.next(c);
    }
    // grammar of the levels below the start is there to look up, not taught again
    const grammarSeen = (g) => !!S.notes.grammar[g.id] || levelIndex(g.lvl) < levelIndex(LV.start);
    function grammarDue() {
      const lvl = currentLevel();
      for (const g of GRAMMAR) {
        if (grammarSeen(g)) continue;
        const gl = levelIndex(g.lvl);
        if (gl > lvl) return null;
        const same = GRAMMAR.filter((x) => x.lvl === g.lvl), k = same.indexOf(g);
        const lo = gl ? CUTS[gl - 1] : 0, span = CUTS[gl] - lo;
        let met = 0;
        for (let i = lo; i < CUTS[gl]; i++) if (wc(i, 'listen')) met++;
        // spread a level's grammar over its first 60% of words; the first point comes after ~25 words
        if (gl < lvl || met >= Math.max(25, span * 0.6 * k / same.length)) return g;
        return null;
      }
      return null;
    }

    async function welcomeTask() {
      const st = levelIndex(LV.start), below = LEVELS.slice(0, st).join(LD.t('desk.and'));
      const c = card(h('div', { class: 'notice' }, h('h2', {}, K('welcome', { level: LV.start })),
        h('p', { html: st ? LD.t('desk.welcomeKnown', { n: startCut().toLocaleString('en'), below, level: LV.start }) : LD.t('desk.welcomeStart') }),
        st ? h('p', { html: K('welcomeChecks', { below }) }) : null,
        h('p', { class: 'dim', html: LD.t('desk.welcomeWrong') })));
      await LD.next(c, { label: P.words.letsGo });
      S.notes.welcome = 1; LD.save();
    }

    // ---------- graded input ----------
    function emptyNotice(text) { card(h('div', { class: 'notice' }, h('h2', {}, P.words.notYet), h('p', {}, text))); return sleep(1e9); }
    async function readingTask() {
      const pool = sentencesWith((s) => s.k.length >= 3);
      if (!pool.length) return emptyNotice(LD.t('desk.later.read'));
      const sen = SEN[pick(pool.slice(-T.read))];
      const c = card(h('div', { class: 'kind' }, K('readKind')), h('div', { class: 'sen big', html: sentenceHTML(sen) }), h('div', { class: 'sub' }, LD.t('desk.clickWord')));
      glossOnClick($('.sen', c));
      const reveal = h('div', { class: 'feedback', style: { display: 'none' } }, sen.e, ' ', LD.speakBtn(sen.n));
      c.append(reveal);
      await LD.next(c, { label: LD.t('desk.showMeaning') });
      reveal.style.display = '';
      LD.say(sen.n);
      const g = await LD.rate(c, [LD.t('desk.read1'), LD.t('desk.read2'), LD.t('desk.read3'), LD.t('desk.read4')]);
      done(g >= 3);
    }
    async function listeningTask() {
      const pool = sentencesWith((s) => s.k.length >= 3, { maxUnknown: 0 });
      if (pool.length < 4) return emptyNotice(LD.t('desk.later.listen'));
      const sen = SEN[pick(pool.slice(-T.listen))];
      const opts = shuffle([sen, ...shuffle(pool.filter((x) => SEN[x].e !== sen.e)).slice(0, 3).map((x) => SEN[x])]);
      const c = card(h('div', { class: 'kind' }, K('listenKind')), h('div', { class: 'prompt' }, LD.speakBtn(sen.n)), h('div', { class: 'sub' }, LD.t('desk.whatHeard')));
      LD.say(sen.n, { force: true });
      const r = await LD.choice(c, opts, opts.indexOf(sen), { label: (x) => x.e });
      done(r.ok);
      c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, h('div', { class: 'sen', html: sentenceHTML(sen) })));
      glossOnClick($('.feedback .sen', c));
      await LD.next(c);
    }
    async function dictationTask() {
      const pool = sentencesWith((s) => s.k.length >= 2 && s.k.length <= T.dictation[0], { maxUnknown: 0 });
      if (!pool.length) return emptyNotice(LD.t('desk.later.dictation'));
      const sen = SEN[pick(pool.slice(-T.dictation[1]))];
      const c = card(h('div', { class: 'kind' }, K('dictationKind')), h('div', { class: 'prompt' }, LD.speakBtn(sen.n), LD.speakBtn(sen.n, { rate: 0.7 })), h('div', { class: 'sub' }, LD.t('desk.slowly')));
      LD.say(sen.n, { force: true });
      const r = await typeIn(c, { placeholder: LD.t('desk.typeSentence'), check: (g) => {
        const a = P.fold(norm(g)), b = P.fold(norm(sen.n)), d = lev(a, b);
        return d === 0 ? { ok: true } : d <= Math.max(1, b.length / 15) ? { ok: true, partial: true, message: LD.t('desk.closeSpelling') } : { ok: false };
      } });
      done(r.ok);
      c.append(feedback(r, h('div', { class: 'sen', html: sentenceHTML(sen) }), h('div', { class: 'dim' }, sen.e)));
      glossOnClick($('.feedback .sen', c));
      await LD.next(c);
    }
    async function shadowTask() {
      const pool = sentencesWith((s) => s.k.length >= 3 && s.k.length <= T.shadow[0], { maxUnknown: 0 });
      if (!pool.length) return emptyNotice(LD.t('desk.later.speak'));
      const sen = SEN[pick(pool.slice(-T.shadow[1]))];
      const c = card(h('div', { class: 'kind' }, K('shadowKind')), h('div', { class: 'sen big', html: sentenceHTML(sen) }), h('div', { class: 'sub' }, sen.e, ' ', LD.speakBtn(sen.n, { rate: 0.9 })));
      glossOnClick($('.sen', c));
      LD.say(sen.n, { rate: 0.9, force: true });
      const r = await speakCheck(c, [sen.n], { sentence: true, rate: 0.9 });
      if (r) done(r.ok);
      else { const g = await LD.rate(c, [LD.t('desk.shadow1'), LD.t('desk.shadow2'), LD.t('desk.shadow3'), LD.t('desk.shadow4')]); done(g >= 3); }
      await LD.next(c);
    }
    Object.assign(X, { formsTask, readingTask, listeningTask, dictationTask, shadowTask, pairTask });

    // ---------- choosing what comes next ----------
    function nextNew() {
      const q = (S.notes.queue || []).find((i) => !wc(i, 'listen'));   // gaps from the checks, "learn it next"
      if (q != null) return W[q];
      S.notes.next = Math.max(S.notes.next || 0, startCut());
      while (S.notes.next < W.length && introduced(S.notes.next)) S.notes.next++;
      return W[S.notes.next];
    }
    // look-alikes ahead in the list, up to 5 a day on top of the normal new words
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
        if (!wc(w.i, 'forms') && L.formQuestion(w)) return () => formsTask(w);
        if (!wc(w.i, 'speak') && LD.canSpeak()) return () => speakTask(w);
      }
      return null;
    }
    function taskFor(id) {
      const [kind, key, skill] = id.split(':');
      if (kind === 'w') return { listen: listenTask, recall: recallTask, speak: speakTask, forms: formsTask }[skill].bind(null, W[+key]);
      if (kind === 'g') return L.drillCards[key] || (() => grammarDrill(GRAMMAR.find((g) => g.id === key)));
    }
    let turn = 0, studyN = 0;
    const KIND = new Map([[readingTask, 'read'], [listeningTask, 'listen'], [dictationTask, 'listen'], [pairTask, 'listen'], [shadowTask, 'speak']]);
    function nextStudy() {
      if (LV.needsSetup()) return LV.setupTask;
      if (P.welcome && !S.notes.welcome) return welcomeTask;
      if (lessonsFirst()) {
        // the third lesson (melody, stress) waits until there are some words to hear it in
        const lesson = LESSONS.slice(0, 3).find((l) => !S.notes.lessons[l.id]);
        if (lesson && (lesson !== LESSONS[2] || Object.keys(S.cards).length > 40)) return () => lessonTask(lesson);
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
          if (w) return () => introTask(w, !!w.cog && !S.notes.gaps[w.i], S.notes.gaps[w.i] ? LD.t('desk.fromCheck', { level: w.l }) : '');
        }
        const la = nextLookAlike();
        if (la) return async () => { LD.dayRec().cog = (LD.dayRec().cog || 0) + 1; await introTask(la, true); };
      }
      const up = upgrades();
      if (up) return up;
      const list = L.fillers().filter((f) => !KIND.has(f) || LD.practice(KIND.get(f)));
      if (!list.length) return L.formsNext();
      return list[turn++ % list.length];
    }
    function nextFor(m) {
      if (m === 'study') return nextStudy();
      if (m === 'mistakes') { const id = LD.nextMistake(); return id ? taskFor(id) || (() => LD.sleep(0)) : LD.roundDone; }
      if (m === 'sounds') {
        if (!S.notes.lessons.speak && LD.canSpeak()) return () => lessonTask(LESSONS[3]);
        return Math.random() < 0.6 || !LD.canSpeak() ? pairTask : sayWordTask;
      }
      if (m === 'read') return readingTask;
      if (m === 'listen') return Math.random() < 0.5 ? listeningTask : dictationTask;
      if (m === 'speak') return shadowTask;
      if (m === 'forms') {
        const due = LD.dueCards().filter((id) => id.endsWith(':forms') || (id.startsWith('g:') && L.drillCards[id.slice(2)]));
        if (due.length) return taskFor(due[0]);
        return L.formsNext();
      }
    }
    async function run(m) {
      const my = ++gen;
      mode = m; LD.setMode(m);
      while (my === gen) {
        await LD.roundBreak();
        if (my !== gen) return;
        clear();
        try { await nextFor(m)(); } catch (e) { console.error(e); card(h('div', { class: 'notice' }, h('p', {}, LD.t('desk.error', { error: e.message })))); await sleep(1500); }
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
      LD.hud({ due: LD.dueCards().length, levelText: lessonsDone() ? LEVELS[lvl] : LD.t('desk.tab.sounds'), levelPct: lessonsDone() ? met / (CUTS[lvl] - lo) : Object.keys(S.notes.lessons).length / 2 });
      renderLeft(); renderRight();
    }
    const LEVEL_NOTE = Object.fromEntries(LEVELS.map((l) => [l, LD.t(`${P.cefr}${l}`)]));
    function renderLeft() {
      const Lf = ui.left; Lf.innerHTML = '';
      Lf.append(h('div', { class: 'subtabs' }, [['path', LD.t('desk.tab.path')], ['sounds', LD.t('desk.tab.sounds')], ['grammar', LD.t('desk.tab.grammar')], ['words', LD.t('desk.tab.words')]]
        .map(([id, label]) => h('button', { class: leftTab === id ? 'on' : '', onclick: () => { leftTab = id; renderLeft(); } }, label))));
      if (leftTab === 'path') {
        const lvl = currentLevel(), st = levelIndex(LV.start);
        const steps = lessonsFirst() ? [h('div', { class: `step ${lessonsDone() ? 'done' : 'now'}` }, h('span', { class: 'dot' }, lessonsDone() ? '✓' : '·'), h('div', {}, K('pathSounds'), h('small', {}, K('pathSoundsSub'))))] : [];
        LEVELS.forEach((l, k) => {
          const lo = k ? CUTS[k - 1] : 0;
          let met = 0, solid = 0;
          for (let i = lo; i < CUTS[k]; i++) {
            if (introduced(i)) met++;
            if (LD.level(wc(i, 'recall')) >= 3) solid++;
          }
          const gram = GRAMMAR.filter((g) => g.lvl === l), gseen = gram.filter(grammarSeen).length;
          const state = met >= (CUTS[k] - lo) * 0.9 ? 'done' : k === lvl && lessonsDone() ? 'now' : k > lvl ? 'locked' : '';
          const info = k < st ? LV.bandInfo(k).text : LD.t('desk.levelInfo', { met, total: CUTS[k] - lo, solid, g: gseen, gt: gram.length });
          steps.push(h('div', { class: `step ${state}` }, h('span', { class: 'dot' }, state === 'done' ? '✓' : l),
            h('div', {}, `${l} · ${LEVEL_NOTE[l]}`, h('small', {}, info), h('div', { class: 'bar' }, h('i', { style: { width: `${100 * met / (CUTS[k] - lo)}%` } })))));
        });
        Lf.append(LD.section(K('pathTitle'), h('div', { class: 'path' }, steps)),
          LV.startPicker(),
          LD.section(LD.t('desk.howItWorks'), h('p', { class: 'dim small' }, K('howItWorks'))));
      } else if (leftTab === 'sounds') {
        Lf.append(LD.section(LD.t('desk.tab.sounds'), LESSONS.map((l) => h('details', {}, h('summary', {}, l.title), l.body()))));
      } else if (leftTab === 'grammar') {
        Lf.append(LD.section(LD.t('desk.tab.grammar'), h('div', { class: 'glist' }, GRAMMAR.map((g) => h('details', { class: grammarSeen(g) ? '' : 'locked' },
          h('summary', {}, h('span', { class: 'tag' }, g.lvl), g.title), h('div', { class: 'form' }, g.form), h('p', { html: g.note }),
          h('div', { class: 'ex' }, g.ex[0], ' — ', h('span', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0])))))));
      } else {
        const mine = Object.entries(S.cards).filter(([id]) => /^w:\d+:listen$/.test(id)).sort((a, b) => b[1].first - a[1].first);
        Lf.append(LD.section(LD.t('desk.yourWords', { n: mine.length }), h('div', { class: 'wlist' }, mine.slice(0, 80).map(([id]) => {
          const w = W[+id.split(':')[1]], lv = LD.level(wc(w.i, 'recall'));
          return h('div', { class: 'wl', onclick: () => LD.say(L.say(w), { force: true }) }, h('b', { html: L.headHTML(w) }), h('span', { class: 'dim' }, w.m[0]), h('i', { class: `lv l${lv}` }));
        }))));
      }
    }
    function renderRight() {
      const R = ui.right; R.innerHTML = '';
      const day = LD.today();
      if (S.notes.wod[day] == null) {
        const featured = new Set(Object.values(S.notes.wod));
        const lvl = currentLevel();
        // subtitles over-represent crime drama, so a few words (P.grim) never become the word of the day
        const pool = W.slice(Math.max(60, startCut()), CUTS[Math.min(CUTS.length - 1, lvl + 1)]).filter((w) => !featured.has(w.i) && ['noun', 'verb', 'adj'].includes(w.pos) && w.ex >= 0 && !P.grim.test(w.w));
        S.notes.wod[day] = (pick(pool) || W[100]).i;
        LD.save();
      }
      const w = W[S.notes.wod[day]], ex = w.ex >= 0 ? SEN[w.ex] : null;
      const learnBtn = wc(w.i, 'listen') ? h('span', { class: 'dim small' }, LD.t('desk.alreadyYours')) : h('button', { class: 'ghost small', onclick: (e) => { S.notes.queue = [w.i, ...(S.notes.queue || [])]; e.target.textContent = LD.t('desk.nextUp'); LD.save(); } }, LD.t('desk.learnNext'));
      R.append(LD.section(K('wordOfDay'),
        h('div', { class: 'wod', html: L.headHTML(w) }), h('div', { class: 'sub' }, w.ipa ? L.ipa(w) : '', ' ', LD.speakBtn(L.say(w))),
        h('div', { class: 'meaning' }, w.m.slice(0, 2).join(' · ')), L.formsTable(w),
        ex ? h('div', { class: 'example' }, h('div', { class: 'sen' }, ex.n), h('div', { class: 'dim' }, ex.e)) : null, h('div', { class: 'row end' }, learnBtn)));
      const r = LD.dayRec();
      const met = Object.keys(S.cards).filter((id) => /^w:\d+:listen$/.test(id)).length;
      const solid = Object.entries(S.cards).filter(([id, c]) => /:recall$/.test(id) && LD.level(c) >= 3).length;
      R.append(LD.section(K('today'),
        h('div', { class: 'stat' }, LD.t('desk.answers'), h('b', {}, `${r.answers}${r.answers ? LD.t('desk.right', { n: Math.round(100 * r.right / r.answers) }) : ''}`)),
        h('div', { class: 'stat' }, LD.t('desk.studyTime'), h('b', {}, LD.t('desk.min', { n: Math.round(r.secs / 60) }))),
        h('div', { class: 'stat' }, LD.t('desk.newToday'), h('b', {}, `${r.new}${r.cog ? LD.t('desk.lookAlikes', { n: r.cog }) : ''}`)),
        startCut() ? h('div', { class: 'stat' }, LD.t('desk.quickChecks'), h('b', {}, `${r.checks || 0} / ${LV.CHECKS_PER_DAY}`)) : null,
        h('div', { class: 'stat' }, LD.t('desk.wordsSolid'), h('b', {}, `${met} · ${solid}`))));
      const own = L.panel && L.panel();     // a section of the language's own (German: der/die/das by gender)
      if (own) R.append(own);
      R.append(LD.section(LD.t('desk.weeks'), LD.heatmap()));
      R.append(LD.section(LD.t('desk.beyond'), h('p', { class: 'dim small' }, P.beyond[LEVELS[currentLevel()]])));
    }

    refresh();
    setInterval(refresh, 60e3);
    run('study');
  };
})();
