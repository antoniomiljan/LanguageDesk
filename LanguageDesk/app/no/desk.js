// Norwegian desk. The method, beginner to fluent:
//  1. Lyder (sounds): spelling ↔ sound is regular but not English — vowels æ ø å y u o, silent letters, kj/skj/rs,
//     long vs short vowels, and the two word melodies. Heard, told apart (minimal pairs), and said into the mic.
//  2. Words by real frequency (subtitles: everyday speech), 8,000 lemmas from A1 to C1. English look-alikes
//     (hus, bok, finne…) are flagged and a few extra come each day as a cheap head start. Each word has skills
//     scheduled with FSRS: listen, recall (type it, nouns with en/ei/et), speak, and its forms.
//  3. The grammar that makes Norwegian Norwegian — "the" as an ending, en/et, verb second, where ikke goes,
//     past tense classes, adjective agreement — drilled by generating forms and rebuilding real sentences.
//  4. Graded input: reading, listening, dictation and shadowing with sentences built from words already met.
'use strict';
(async () => {
  const { h, $, shuffle, pick, sleep } = LD;
  const S = LD.load('no');
  for (const k of ['lessons', 'grammar']) S.notes[k] = S.notes[k] || {};
  S.notes.wod = S.notes.wod || {};
  const CODE = 'nb-NO';

  const ui = LD.frame({
    title: `LanguageDesk · ${LD.t('lang.nb')}`, native: 'Norsk', code: CODE, theme: 'no', wallpaper: '../wallpapers/norwegian.jpg',
    modes: [
      { id: 'study', label: 'Lær', en: LD.t('desk.mode.learn'), hint: LD.t('desk.hint.study') },
      { id: 'sounds', label: 'Lyder', en: LD.t('desk.mode.sounds'), hint: LD.t('desk.hint.sounds') },
      { id: 'read', label: 'Les', en: LD.t('desk.mode.read'), hint: LD.t('desk.hint.read') },
      { id: 'listen', label: 'Lytt', en: LD.t('desk.mode.listen'), hint: LD.t('desk.hint.listen') },
      { id: 'speak', label: 'Snakk', en: LD.t('desk.mode.speak'), hint: LD.t('desk.hint.speak') },
      { id: 'forms', label: 'Former', en: LD.t('no.mode.forms'), hint: LD.t('no.hint.forms') },
    ],
  });
  ui.stage.append(h('div', { class: 'notice' }, h('h2', {}, 'Et øyeblikk…'), h('p', {}, LD.t('desk.loading', { n: '8,000' }))));
  const D = await LD.dataReady;
  const W = D.words, SEN = D.sentences, LEVELS = D.levels, CUTS = D.cuts;

  // ---------- words ----------
  const ART = { m: 'en', f: 'ei', n: 'et' };
  const art = (w) => (w.g === 'f' ? 'ei/en' : ART[w.g] || '');
  const head = (w) => (w.pos === 'noun' && w.g ? `${art(w)} ${w.w}` : w.pos === 'verb' ? `å ${w.w}` : w.w);
  const headHTML = (w) => (w.pos === 'noun' && w.g ? `<span class="g${w.g}">${art(w)}</span> ${w.w}` : w.pos === 'verb' ? `<span class="dim">å</span> ${w.w}` : w.w);
  const F = (w, k) => (w.f && w.f[k] ? w.f[k] : []);
  const wc = (i, skill) => LD.card(`w:${i}:${skill}`);
  // words below the starting level count as known, unless a quick check found a gap (levels.js)
  let LV;
  const introduced = (i) => !!wc(i, 'listen') || LV.assumed(i);
  const levelIndex = (l) => LEVELS.indexOf(l);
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
  const norm = (s) => s.toLowerCase().replace(/[.,!?;:"«»“”]/g, '').replace(/\s+/g, ' ').trim();
  const asciiFold = (s) => s.replace(/aa/g, 'å').replace(/ae/g, 'æ').replace(/oe/g, 'ø');
  function lev(a, b) {
    const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      let prev = dp[0]; dp[0] = i;
      for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
    }
    return dp[b.length];
  }
  // right if any accepted answer matches (also with aa/ae/oe for å/æ/ø); one letter off = a typo, counted as hard
  function checkAgainst(given, accepted) {
    const g = norm(given), cands = [g, asciiFold(g)];
    const acc = accepted.map(norm);
    if (cands.some((c) => acc.includes(c))) return { ok: true };
    const close = acc.find((a) => cands.some((c) => a.length > 3 && lev(c, a) === 1));
    if (close) return { ok: true, partial: true, message: LD.t('desk.spelled', { word: close }) };
    return { ok: false };
  }
  function acceptedFor(w) {
    if (w.pos !== 'noun' || !w.g) return [w.w, w.pos === 'verb' ? `å ${w.w}` : null].filter(Boolean);
    const arts = w.g === 'f' ? ['ei', 'en'] : [ART[w.g]];
    return arts.map((a) => `${a} ${w.w}`);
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
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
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
  LV = LD.levels({ key: 'no', W, labels: LEVELS, cuts: CUTS, show: (w) => w.w, say: (w) => LD.say(head(w)), learned: (i) => !!wc(i, 'listen'),
    card, done, distractors, onStart: () => { if (mode === 'study') run('study'); else refresh(); } });
  // grammar of the levels below the start is there to look up, not taught again
  const grammarSeen = (g) => !!S.notes.grammar[g.id] || levelIndex(g.lvl) < levelIndex(LV.start);
  const EXTRAS = ['æ', 'ø', 'å'];

  // ---------- lessons: sounds ----------
  const hear = (t) => h('button', { class: 'ghost', onclick: () => LD.say(t, { force: true }) }, '🔊 ', t);
  const LESSONS = [
    { id: 'vowels', title: 'Nine vowels', body: () => h('div', {},
        h('p', { html: 'Norwegian has nine vowels, and three of them are letters English doesn’t have. The surprises:' }),
        h('div', { class: 'sounds' }, [
          ['o', 'bok, sol, to', 'usually like English “oo” — bok sounds like “book” with a long oo'],
          ['u', 'hus, du, ut', 'a rounded sound between “oo” and “ee”, lips pushed forward'],
          ['y', 'by, ny, syv', 'say “ee” with tightly rounded lips'],
          ['æ', 'være, lære, her', 'like the “a” in “bad” (and e before r often sounds like æ)'],
          ['ø', 'søster, bøker, øl', 'like the “u” in “burn”, without the r'],
          ['å', 'på, gå, år', 'like “aw” in “saw”']]
          .map(([l, ex, d]) => h('div', { class: 'snd' }, h('b', {}, l), hear(ex), h('span', { class: 'dim' }, d)))),
        h('p', { html: '<b>Long or short?</b> One consonant after the vowel → long; two → short. Hear the difference:' }),
        h('div', { class: 'row' }, ['tak – takk', 'mat – matt', 'vin – vinn', 'tak og takk'].map(hear))) },
    { id: 'letters', title: 'Letters that change or go quiet', body: () => h('div', {},
        h('div', { class: 'sounds' }, [
          ['kj', 'kjøpe, kjenne, kino', 'a soft “ch” made with the tongue flat (like German ich); k before i/y does the same'],
          ['skj, sj, sk+i/y', 'skje, sjø, ski', '“sh”'],
          ['rs', 'norsk, person, kurs', 'also “sh”: nor-sh'],
          ['hv, hj', 'hva, hvor, hjem', 'the h is silent: va, vor, jem'],
          ['gj, g+i/y', 'gjøre, gi, gyllen', 'like English y: jøre, ji'],
          ['-ig, -lig', 'hyggelig, deilig', 'the g is silent: hyggeli'],
          ['-d', 'god, med, land', 'often silent at the end: go, me, lan'],
          ['jeg', 'jeg, meg, deg', 'said “yai”, “mai”, “dai”'],
          ['e at the end', 'jente, snakke', 'always said, like the “a” in “sofa”']]
          .map(([l, ex, d]) => h('div', { class: 'snd' }, h('b', {}, l), hear(ex), h('span', { class: 'dim' }, d))))) },
    { id: 'melody', title: 'The two melodies', body: () => h('div', {},
        h('p', { html: 'Norwegian sounds “sing-song” because words carry one of two melodies (<i>tonelag</i>). Most one-syllable words have melody 1; many two-syllable words have melody 2, which falls and rises again. A few words are told apart only by it:' }),
        h('div', { class: 'row' }, ['bønder – bønner', 'tanken – tanken', 'Jeg har to bønner.'].map(hear)),
        h('p', { class: 'dim', html: 'You don’t need to study this — just copy the voice. The word list marks melody 2 with a small <b>²</b>.' })) },
    { id: 'speak', title: 'Say it — the desk listens', body: () => h('div', {},
        h('p', { html: 'In <b>Snakk</b> and in the reviews, “say it” records you: press <b>● Record</b>, speak, press again, then hear the native voice and yourself one after the other. Judge honestly: the ear you train doing this is what makes your accent better. Nothing leaves this PC. (Settings can switch on automatic checking instead, which sends your voice to Microsoft.)' }),
        h('p', { class: 'dim' }, 'Allow the microphone when Edge asks.')) },
  ];
  const lessonsDone = () => LESSONS.slice(0, 2).every((l) => S.notes.lessons[l.id]);
  async function lessonTask(l) {
    const c = card(h('div', { class: 'kind' }, LD.t('no.lessonKind')), h('div', { class: 'lesson' }, h('h2', {}, l.title), l.body()));
    await LD.next(c, { label: LD.t('desk.gotIt') });
    S.notes.lessons[l.id] = Date.now(); LD.save();
    if (l.id === 'vowels' || l.id === 'letters') for (let k = 0; k < 5; k++) { clear(); await pairTask(); }
  }

  // ---------- sounds: minimal pairs (words that differ by one vowel or one letter) ----------
  const VOW = 'aeiouyæøå';
  const pairs = (() => {
    const groups = {};
    for (const w of W.slice(0, 4000)) {
      if (w.w.length < 2 || w.w.length > 7) continue;
      for (let k = 0; k < w.w.length; k++) {
        if (!VOW.includes(w.w[k])) continue;
        const key = w.w.slice(0, k) + '*' + w.w.slice(k + 1);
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
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, opts.map((x) => h('button', { class: 'ghost', onclick: () => LD.say(x.w, { force: true }) }, '🔊 ', x.w, x.ipa ? h('small', { class: 'dim' }, ` ${x.ipa}`) : ''))));
    await LD.next(c, { auto: r.ok ? 1200 : 0 });
  }
  async function sayWordTask() {
    const pool = W.slice(0, Math.max(60, CUTS[currentLevel()])).filter((w) => introduced(w.i) && w.w.length > 2);
    const w = pick(pool.length > 10 ? pool : W.slice(20, 120));
    const c = card(h('div', { class: 'kind' }, LD.t('desk.sayIt')), h('div', { class: 'prompt', html: headHTML(w) }), h('div', { class: 'sub' }, w.ipa || '', ' ', LD.speakBtn(w.w)));
    LD.say(w.w, { force: true });
    const r = await speakCheck(c, [w.w]);
    if (r) done(r.ok);
    await LD.next(c);
  }
  // Checks one spoken answer: by Edge speech recognition if they turned it on, else by ear (record and compare,
  // native = what the voice says for comparison). Resolves {ok, heard?, grade?} or null if the mic can't be used.
  function speakCheck(c, targets, { sentence = false, native = targets[0], rate = 1, reveal = null } = {}) {
    if (!LD.canListen()) return LD.selfCheck(c, native, { rate, reveal, maxMs: sentence ? 12000 : 6000 });
    const status = h('div', { class: 'sub' }), talk = h('button', { class: 'primary' }, LD.t('desk.speak'));
    c.append(h('div', { class: 'row end' }, talk), status);
    return new Promise((res) => {
      const t0 = performance.now();
      LD.keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); talk.click(); } });
      talk.onclick = async () => {
        talk.disabled = true; status.textContent = 'Lytter…';
        try {
          const alts = (await LD.hear(CODE, sentence ? 9000 : 5000, sentence ? '' : targets[0])).map(norm);
          if (!alts.length) { LD.log({ kind: sentence ? 'sentence' : 'word', target: targets[0], heard: '', ok: null }); status.textContent = LD.t('desk.didntCatch'); talk.disabled = false; return; }
          const T = targets.map(norm);
          let ok, score = 1, close = false;
          if (sentence) {
            const want = T[0].split(' '), got = alts[0].split(' ');
            score = want.filter((x) => got.includes(x)).length / want.length;
            ok = score >= 0.8;
            status.innerHTML = `${LD.t('desk.heard', { text: esc(alts[0]) })}<br>${want.map((x) => `<span class="${got.includes(x) ? 'good' : 'bad'}">${esc(x)}</span>`).join(' ')} — ${Math.round(score * 100)}%`;
          } else {
            ok = alts.some((a) => T.some((t) => a === t || a.split(' ').includes(t.split(' ').pop())));
            status.innerHTML = LD.t('desk.heard', { text: esc(alts[0]) });
            // the recognizer often writes a short word one letter off (hals → håls); count it as close
            const near = !ok && alts.some((a) => T.some((t) => { const w = t.split(' ').pop(); return a.split(' ').some((g) => w.length >= 4 && lev(g, w) <= (w.length >= 8 ? 2 : 1)); }));
            if (near) { ok = close = true; status.innerHTML += LD.t('desk.close'); }
          }
          LD.keys(null);
          const r = { ok, heard: alts[0], ms: performance.now() - t0 };
          const logId = LD.log({ kind: sentence ? 'sentence' : 'word', target: targets[0], accepted: targets, heard: alts[0], ok, score: Math.round(score * 100) / 100, close });
          if (!ok) status.append(h('button', { class: 'ghost', onclick: (e) => { r.ok = true; r.partial = true; e.target.disabled = true; logId.then((id) => LD.logUpdate(id, { overruled: true })); } }, LD.t('desk.saidRight')));
          res(r);
        } catch (e) { status.textContent = e.message; res(null); }
      };
    });
  }

  // ---------- new words ----------
  function formsTable(w) {
    const rows = [];
    if (w.pos === 'noun' && w.f) rows.push(['', LD.t('no.f.one'), LD.t('no.f.several')], [LD.t('no.f.indef'), `${art(w)} ${w.w}`, F(w, 'ip').join(' / ')], [LD.t('no.f.def'), F(w, 'ds').join(' / '), F(w, 'dp').join(' / ')]);
    if (w.pos === 'verb' && w.f) rows.push([LD.t('no.f.now'), F(w, 'pres')[0] || ''], [LD.t('no.f.past'), F(w, 'past')[0] || ''], [LD.t('no.f.hasDone'), `har ${F(w, 'perf')[0] || ''}`]);
    if (w.pos === 'adj' && w.f) rows.push([LD.t('no.f.enWord'), w.w], [LD.t('no.f.etWord'), F(w, 'n')[0] || w.w], [LD.t('no.f.pluralDef'), F(w, 'pl')[0] || ''], [LD.t('no.f.moreMost'), `${F(w, 'comp')[0] || ''} · ${F(w, 'sup')[0] || ''}`]);
    const full = rows.filter((r) => r.slice(1).every((x) => x && x.trim() && x.trim() !== 'har' && x.trim() !== '·'));
    if (full.length < 2) return null;
    return h('table', { class: 'forms' }, full.map((r, i) => h('tr', {}, r.map((x, j) => h(r[0] === '' || j === 0 ? 'th' : 'td', {}, x)))));
  }
  async function introTask(w, quick) {
    const ex = w.ex >= 0 ? SEN[w.ex] : null;
    const c = card(
      h('div', { class: 'kind' }, `${LD.t(quick ? 'desk.lookAlike' : 'desk.newWord')} · ${w.l}`, w.cog ? h('span', { class: 'tag cog' }, LD.t('desk.looksEnglish')) : ''),
      h('div', { class: 'prompt', html: headHTML(w) }),
      h('div', { class: 'sub' }, w.ipa ? h('span', { class: 'ipa' }, w.ipa.replace(/[²¹]/g, '')) : '', w.acc === 2 ? h('span', { class: 'tag', title: LD.t('no.melodyTitle') }, LD.t('no.melody')) : '', LD.speakBtn(w.w)),
      h('div', { class: 'meaning' }, w.m.slice(0, 2).join(' · '), h('span', { class: 'tag' }, w.pos)),
      w.also ? h('div', { class: 'sub' }, LD.t('desk.also'), w.also.map((a) => `${a.m[0]} (${a.pos})`).join(' · ')) : null,
      quick ? null : formsTable(w),
      ex ? h('div', { class: 'example' }, h('div', { class: 'nosen', html: sentenceHTML(ex, w.i) }), h('div', { class: 'dim' }, ex.e), LD.speakBtn(ex.n, { rate: 0.9 })) : null,
    );
    if (ex) glossOnClick($('.nosen', c));
    LD.say(head(w).replace('ei/en', w.g === 'f' ? 'ei' : 'en'), { force: true }).then(() => ex && !quick && sleep(350).then(() => mode === 'study' && LD.say(ex.n, { rate: 0.9 })));
    await LD.next(c, { label: LD.t('desk.gotIt') });
    LD.grade(`w:${w.i}:recall`, 3);
    clear();
    await listenTask(w, true);
  }
  async function listenTask(w, first) {
    const opts = shuffle([w, ...distractors(w)]);
    const c = card(h('div', { class: 'kind' }, LD.t(first ? 'desk.checkHeard' : 'no.listenKind')), h('div', { class: 'prompt' }, LD.speakBtn(w.w)), h('div', { class: 'sub' }, LD.t('desk.pickMeaning')));
    LD.say(w.w, { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(w), { label: (x) => x.m[0] });
    LD.grade(`w:${w.i}:listen`, LD.gradeOf(r, { fast: 3000 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}` }));
    if (!r.ok) LD.say(w.w, { force: true });
    await LD.next(c, { auto: r.ok ? 1100 : 0 });
  }
  async function recallTask(w) {
    // a word that has settled is asked inside a sentence half the time: the form the sentence needs, from its translation
    const rc = wc(w.i, 'recall');
    const sens = rc && rc.s >= 4 ? SEN.map((s, si) => si).filter((si) => SEN[si].l <= levelIndex(w.l) + 1 && SEN[si].k.some((t) => t[2] === w.i) && SEN[si].k.length >= 3).slice(0, 30) : [];
    if (sens.length && Math.random() < 0.5) return clozeTask(w, SEN[pick(sens)]);
    const c = card(h('div', { class: 'kind' }, LD.t('no.recallKind')), h('div', { class: 'prompt small' }, w.m[0]),
      h('div', { class: 'sub' }, w.m.slice(1, 2).join(''), h('span', { class: 'tag' }, w.pos), w.pos === 'noun' ? LD.t('no.withArticle') : ''));
    const r = await LD.typeIn(c, { placeholder: w.pos === 'noun' ? 'en …  /  et …' : 'norsk', check: (g) => checkWord(g, w), extras: EXTRAS, lang: 'nb' });
    LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 4500, slow: 14000 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m[0])}${r.message ? `<br>${r.message}` : ''}` }));
    LD.say(head(w).replace('ei/en', 'en'));
    await LD.next(c, { auto: r.ok && !r.partial ? 1400 : 0 });
  }
  function checkWord(g, w) {
    const r = checkAgainst(g, acceptedFor(w));
    if (r.ok || w.pos !== 'noun') return r;
    // right word, wrong or missing article
    const bare = norm(g).split(' ').pop();
    if (asciiFold(bare) === w.w || bare === w.w) return { ok: false, partial: true, message: LD.t('no.articleWord', { art: art(w), word: w.w }) };
    return r;
  }
  async function clozeTask(w, sen) {
    const tok = sen.k.find((t) => t[2] === w.i), form = sen.n.slice(tok[0], tok[1]);
    const shown = sen.n.slice(0, tok[0]) + '<span class="gap">＿＿＿</span>' + sen.n.slice(tok[1]);
    const stab = wc(w.i, 'recall').s;
    const c = card(h('div', { class: 'kind' }, LD.t('desk.fillGap')), h('div', { class: 'nosen big', html: shown }), h('div', { class: 'sub' }, sen.e),
      h('div', { class: 'sub dim' }, stab < 10 ? `${w.w} — ${w.m[0]}` : LD.t('desk.startsWith', { letter: form[0] })));
    const r = await LD.typeIn(c, { placeholder: LD.t('desk.missingWord'), check: (g) => checkAgainst(g, [form]), extras: EXTRAS, lang: 'nb' });
    LD.grade(`w:${w.i}:recall`, LD.gradeOf(r, { fast: 6000, slow: 18000 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}` }, h('div', { class: 'nosen', html: sentenceHTML(sen, w.i) }), r.message ? h('div', { html: r.message }) : null));
    glossOnClick($('.feedback .nosen', c));
    LD.say(sen.n, { rate: 0.95 });
    await LD.next(c, { auto: r.ok && !r.partial ? 2200 : 0 });
  }
  async function speakTask(w) {
    const c = card(h('div', { class: 'kind' }, LD.t('no.speakKind')), h('div', { class: 'prompt small' }, w.m[0]), h('div', { class: 'sub' }, h('span', { class: 'tag' }, w.pos)));
    const word = head(w).replace('ei/en', 'en');
    const answer = (cls) => h('div', { class: `feedback ${cls}`, html: `<b class="big">${headHTML(w)}</b> ${esc(w.ipa || '')}` });
    const r = await speakCheck(c, acceptedFor(w).concat([w.w]), { native: word, reveal: () => answer('') });
    if (!r) { LD.grade(`w:${w.i}:speak`, 3); return; }
    if (r.grade == null) {      // checked automatically: show the answer now
      c.append(answer(r.ok ? 'ok' : 'no'));
      LD.say(word, { force: true });
    }
    await LD.next(c, { auto: r.ok && !r.partial ? 1400 : 0 });
    LD.grade(`w:${w.i}:speak`, r.grade ?? LD.gradeOf(r, { fast: 4000 })); done(r.ok);
  }
  // one form of a noun, verb or adjective, asked in a frame that shows why it has that form
  function formQuestion(w) {
    const opts = [];
    if (w.pos === 'noun' && w.f) {
      if (F(w, 'ds').length) opts.push({ q: LD.t('no.q.the', { m: w.m[0].replace(/^(a|an|the) /, '') }), frame: `${art(w)} ${w.w} → ___`, a: F(w, 'ds') });
      if (F(w, 'ip').length) opts.push({ q: LD.t('no.q.several', { word: `${art(w)} ${w.w}` }), frame: LD.t('no.q.plural'), a: F(w, 'ip') });
      if (F(w, 'dp').length) opts.push({ q: LD.t('no.q.theOnes', { word: `${art(w)} ${w.w}` }), frame: LD.t('no.q.defPlural'), a: F(w, 'dp') });
    }
    if (w.pos === 'verb' && w.f) {
      if (F(w, 'past').length) opts.push({ q: `I går ___ jeg… (${w.w})`, frame: LD.t('no.q.past'), a: F(w, 'past') });
      if (F(w, 'perf').length) opts.push({ q: `Jeg har ___ (${w.w})`, frame: LD.t('no.q.perfect'), a: F(w, 'perf') });
      if (F(w, 'pres').length) opts.push({ q: `Hun ___ … (${w.w}, ${LD.t('no.f.now')})`, frame: LD.t('no.q.present'), a: F(w, 'pres') });
    }
    if (w.pos === 'adj' && w.f) {
      if (F(w, 'n').length) opts.push({ q: `et ___ hus (${w.w})`, frame: LD.t('no.q.etWord'), a: F(w, 'n') });
      if (F(w, 'pl').length) opts.push({ q: `to ___ biler (${w.w})`, frame: LD.t('no.q.plural'), a: F(w, 'pl') });
      if (F(w, 'comp').length) opts.push({ q: `${LD.t('no.q.more', { m: w.m[0].split(/[,;]/)[0] })}: ___ (${w.w})`, frame: LD.t('no.q.comparative'), a: F(w, 'comp') });
    }
    return opts.length ? pick(opts) : null;
  }
  async function formsTask(w) {
    const q = formQuestion(w);
    if (!q) { LD.grade(`w:${w.i}:forms`, 3); return; }
    const c = card(h('div', { class: 'kind' }, `Former · ${q.frame}`), h('div', { class: 'prompt small', html: headHTML(w) }), h('div', { class: 'meaning' }, q.q));
    const r = await LD.typeIn(c, { placeholder: '…', check: (g) => checkAgainst(g.replace(/^(har|i går|jeg|to|et|the)\s+/i, ''), q.a), extras: EXTRAS, lang: 'nb' });
    LD.grade(`w:${w.i}:forms`, LD.gradeOf(r, { fast: 4000 })); done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}` }, h('b', {}, q.a.join(' / ')), formsTable(w)));
    LD.say(q.a[0]);
    await LD.next(c, { auto: r.ok && !r.partial ? 1300 : 0 });
  }
  async function genderTask() {
    const pool = W.filter((w) => w.pos === 'noun' && w.g && introduced(w.i));
    const w = pick(pool.length >= 5 ? pool : W.filter((x) => x.pos === 'noun' && x.g).slice(0, 80));
    const c = card(h('div', { class: 'kind' }, LD.t('no.gender')), h('div', { class: 'prompt' }, w.w), h('div', { class: 'sub' }, w.m[0]));
    const right = w.g === 'n' ? 2 : w.g === 'f' ? 1 : 0;
    const r = await LD.choice(c, ['en', 'ei', 'et'], right, { label: (x) => h('b', { class: `g${x === 'en' ? 'm' : x === 'ei' ? 'f' : 'n'}` }, x) });
    const ok = r.ok || (w.g === 'f' && r.picked === 0);
    LD.grade('g:gender', ok ? 3 : 1); done(ok);
    c.append(h('div', { class: `feedback ${ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b>${w.g === 'f' ? LD.t('no.eiEn') : ''} · ${LD.t('no.q.the', { m: w.m[0].replace(/^(a|an|the) /, '') })}: <b>${F(w, 'ds').join(' / ')}</b>` }));
    LD.say(`${w.g === 'n' ? 'et' : w.g === 'f' ? 'ei' : 'en'} ${w.w}`);
    await LD.next(c, { auto: ok ? 1100 : 0 });
  }

  // ---------- grammar ----------
  async function grammarIntro(g) {
    const c = card(h('div', { class: 'kind' }, `Grammatikk · ${g.lvl}`),
      h('div', { class: 'lesson' }, h('h2', {}, g.title), h('div', { class: 'form' }, g.form), h('p', { html: g.note }),
        h('div', { class: 'ex' }, h('div', { class: 'nosen' }, g.ex[0]), h('div', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0], { rate: 0.9 }))));
    LD.say(g.ex[0], { rate: 0.9 });
    await LD.next(c, { label: LD.t('desk.tryIt') });
    S.notes.grammar[g.id] = Date.now();
    for (let k = 0; k < 3; k++) { clear(); await grammarDrill(g); }
  }
  async function grammarDrill(g) {
    if (g.drill === 'gender') return genderTask();
    if (g.drill) {
      const pos = { noun: 'noun', verb: 'verb', adj: 'adj' }[g.drill];
      const pool = W.filter((w) => w.pos === pos && w.f && formQuestion(w) && (introduced(w.i) || w.i < 150));
      const w = pick(pool.slice(0, 60));
      await formsTask(w);
      LD.grade(`g:${g.id}`, 3);
      return;
    }
    const pool = sentencesWith((s) => g.test.test(s.n) && s.k.length >= 3 && s.k.length <= 9);
    if (!pool.length) { LD.grade(`g:${g.id}`, 3); return; }
    const sen = SEN[pick(pool.slice(0, 40))];
    const pieces = sen.n.replace(/[.!?]$/, '').split(' ');
    const c = card(h('div', { class: 'kind' }, LD.t('desk.buildSentence', { title: g.title })), h('div', { class: 'prompt small' }, sen.e), h('div', { class: 'sub' }, g.form));
    const r = await LD.builder(c, pieces, { joiner: ' ' });
    // the first word's capital gives it away, so compare without case
    const ok = r.ok || r.given.toLowerCase() === pieces.join(' ').toLowerCase();
    LD.grade(`g:${g.id}`, ok ? 3 : 1); done(ok);
    c.append(h('div', { class: `feedback ${ok ? 'ok' : 'no'}` }, h('div', { class: 'nosen', html: sentenceHTML(sen) }), h('div', { class: 'dim' }, sen.e)));
    glossOnClick($('.feedback .nosen', c));
    LD.say(sen.n, { rate: 0.95 });
    await LD.next(c);
  }
  function grammarDue() {
    const lvl = currentLevel();
    for (const g of NO_GRAMMAR) {
      if (grammarSeen(g)) continue;
      const gl = levelIndex(g.lvl);
      if (gl > lvl) return null;
      const same = NO_GRAMMAR.filter((x) => x.lvl === g.lvl), k = same.indexOf(g);
      const lo = gl ? CUTS[gl - 1] : 0, span = CUTS[gl] - lo;
      let met = 0;
      for (let i = lo; i < CUTS[gl]; i++) if (introduced(i)) met++;
      // spread a level's grammar over its first 60% of words; the first point comes after ~25 words
      if (gl < lvl || met >= Math.max(25, span * 0.6 * k / same.length)) return g;
      return null;
    }
    return null;
  }

  // ---------- graded input ----------
  function emptyNotice(text) { card(h('div', { class: 'notice' }, h('h2', {}, 'Ikke ennå'), h('p', {}, text))); return sleep(1e9); }
  async function readingTask() {
    const pool = sentencesWith((s) => s.k.length >= 3);
    if (!pool.length) return emptyNotice(LD.t('desk.later.read'));
    const sen = SEN[pick(pool.slice(-200))];
    const c = card(h('div', { class: 'kind' }, LD.t('no.readKind')), h('div', { class: 'nosen big', html: sentenceHTML(sen) }), h('div', { class: 'sub' }, LD.t('desk.clickWord')));
    glossOnClick($('.nosen', c));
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
    const sen = SEN[pick(pool.slice(-150))];
    const opts = shuffle([sen, ...shuffle(pool.filter((x) => SEN[x].e !== sen.e)).slice(0, 3).map((x) => SEN[x])]);
    const c = card(h('div', { class: 'kind' }, LD.t('no.listenKind')), h('div', { class: 'prompt' }, LD.speakBtn(sen.n)), h('div', { class: 'sub' }, LD.t('desk.whatHeard')));
    LD.say(sen.n, { force: true });
    const r = await LD.choice(c, opts, opts.indexOf(sen), { label: (x) => x.e });
    done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}` }, h('div', { class: 'nosen', html: sentenceHTML(sen) })));
    glossOnClick($('.feedback .nosen', c));
    await LD.next(c);
  }
  async function dictationTask() {
    const pool = sentencesWith((s) => s.k.length >= 2 && s.k.length <= 6, { maxUnknown: 0 });
    if (!pool.length) return emptyNotice(LD.t('desk.later.dictation'));
    const sen = SEN[pick(pool.slice(-150))];
    const c = card(h('div', { class: 'kind' }, LD.t('no.dictationKind')), h('div', { class: 'prompt' }, LD.speakBtn(sen.n), LD.speakBtn(sen.n, { rate: 0.7 })), h('div', { class: 'sub' }, LD.t('desk.slowly')));
    LD.say(sen.n, { force: true });
    const r = await LD.typeIn(c, { placeholder: LD.t('desk.typeSentence'), check: (g) => {
      const a = norm(asciiFold(norm(g))), b = norm(sen.n), d = lev(a, b);
      return d === 0 ? { ok: true } : d <= Math.max(1, b.length / 15) ? { ok: true, partial: true, message: LD.t('desk.closeSpelling') } : { ok: false };
    }, extras: EXTRAS, lang: 'nb' });
    done(r.ok);
    c.append(h('div', { class: `feedback ${r.ok ? (r.partial ? 'close' : 'ok') : 'no'}` }, h('div', { class: 'nosen', html: sentenceHTML(sen) }), h('div', { class: 'dim' }, sen.e)));
    glossOnClick($('.feedback .nosen', c));
    await LD.next(c);
  }
  async function shadowTask() {
    const pool = sentencesWith((s) => s.k.length >= 3 && s.k.length <= 8, { maxUnknown: 0 });
    if (!pool.length) return emptyNotice(LD.t('desk.later.speak'));
    const sen = SEN[pick(pool.slice(-150))];
    const c = card(h('div', { class: 'kind' }, LD.t('no.shadowKind')), h('div', { class: 'nosen big', html: sentenceHTML(sen) }), h('div', { class: 'sub' }, sen.e, ' ', LD.speakBtn(sen.n, { rate: 0.9 })));
    glossOnClick($('.nosen', c));
    LD.say(sen.n, { rate: 0.9, force: true });
    const r = await speakCheck(c, [sen.n], { sentence: true, rate: 0.9 });
    if (r) done(r.ok);
    else { const g = await LD.rate(c, [LD.t('desk.shadow1'), LD.t('desk.shadow2'), LD.t('desk.shadow3'), LD.t('desk.shadow4')]); done(g >= 3); }
    await LD.next(c);
  }

  // ---------- choosing what comes next ----------
  function nextNew() {
    const q = (S.notes.queue || []).find((i) => !introduced(i));   // "learn it next" from the word of the day
    if (q != null) return W[q];
    S.notes.next = Math.max(S.notes.next || 0, LV.startCut());
    while (S.notes.next < W.length && introduced(S.notes.next)) S.notes.next++;
    return W[S.notes.next];
  }
  // look-alikes ahead in the list, up to 5 a day on top of the normal new words
  function nextLookAlike() {
    const r = LD.dayRec();
    if ((r.cog || 0) >= 5) return null;
    const lim = CUTS[Math.min(CUTS.length - 1, currentLevel() + 1)];
    for (let i = S.notes.next || 0; i < lim; i++) if (W[i].cog && !introduced(i)) return W[i];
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
    if (kind === 'g') return key === 'gender' ? genderTask : () => grammarDrill(NO_GRAMMAR.find((g) => g.id === key));
  }
  let turn = 0, studyN = 0;
  function nextStudy() {
    if (LV.needsSetup()) return LV.setupTask;
    // the sound lessons come first for a beginner; starting higher they're in the Sounds tab
    const lesson = levelIndex(LV.start) <= 0 && LESSONS.slice(0, 3).find((l) => !S.notes.lessons[l.id]);
    if (lesson && (lesson.id !== 'melody' || Object.keys(S.cards).length > 40)) return () => lessonTask(lesson);
    const due = LD.dueCards();
    if (due.length) return taskFor(due[0]);
    const g = grammarDue();
    if (g) return () => grammarIntro(g);
    const chk = studyN++ % 4 === 0 && LV.nextCheck();
    if (chk) return () => LV.checkTask(chk);
    const learning = Object.values(S.cards).filter((c) => c.s < 1 || c.step >= 0).length;
    if (learning < 25) {
      if (LD.newToday() < S.settings.newPerDay) { const w = nextNew(); if (w) return () => introTask(w, !!w.cog && !S.notes.gaps[w.i], S.notes.gaps[w.i] ? LD.t('desk.fromCheck', { level: w.l }) : ''); }
      const la = nextLookAlike();
      if (la) return async () => { LD.dayRec().cog = (LD.dayRec().cog || 0) + 1; await introTask(la, true); };
    }
    const up = upgrades();
    if (up) return up;
    const list = [readingTask, listeningTask, dictationTask, pairTask, LD.canSpeak() ? shadowTask : readingTask];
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
      const due = LD.dueCards().filter((id) => id.endsWith(':forms') || id === 'g:gender');
      if (due.length) return taskFor(due[0]);
      const pool = W.filter((w) => (introduced(w.i) || w.i < 120) && formQuestion(w));
      return Math.random() < 0.25 ? genderTask : () => formsTask(pick(pool.slice(0, 200)));
    }
  }
  async function run(m) {
    const my = ++gen;
    mode = m; LD.setMode(m);
    while (my === gen) {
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
  const LEVEL_NOTE = Object.fromEntries(LEVELS.map((l) => [l, LD.t(`no.cefr.${l}`)]));
  function renderLeft() {
    const L = ui.left; L.innerHTML = '';
    L.append(h('div', { class: 'subtabs' }, [['path', LD.t('desk.tab.path')], ['sounds', LD.t('desk.tab.sounds')], ['grammar', LD.t('desk.tab.grammar')], ['words', LD.t('desk.tab.words')]]
      .map(([id, label]) => h('button', { class: leftTab === id ? 'on' : '', onclick: () => { leftTab = id; renderLeft(); } }, label))));
    if (leftTab === 'path') {
      const lvl = currentLevel();
      const steps = [h('div', { class: `step ${lessonsDone() ? 'done' : 'now'}` }, h('span', { class: 'dot' }, lessonsDone() ? '✓' : '·'), h('div', {}, LD.t('no.pathSounds'), h('small', {}, LD.t('no.pathSoundsSub'))))];
      LEVELS.forEach((l, k) => {
        const lo = k ? CUTS[k - 1] : 0;
        let met = 0, solid = 0;
        for (let i = lo; i < CUTS[k]; i++) { if (introduced(i)) met++; if (LD.level(wc(i, 'recall')) >= 3) solid++; }
        const gram = NO_GRAMMAR.filter((g) => g.lvl === l), gseen = gram.filter(grammarSeen).length;
        const state = met >= (CUTS[k] - lo) * 0.9 ? 'done' : k === lvl && lessonsDone() ? 'now' : k > lvl ? 'locked' : '';
        steps.push(h('div', { class: `step ${state}` }, h('span', { class: 'dot' }, state === 'done' ? '✓' : l),
          h('div', {}, `${l} · ${LEVEL_NOTE[l]}`, h('small', {}, k < levelIndex(LV.start) ? LV.bandInfo(k).text : LD.t('desk.levelInfo', { met, total: CUTS[k] - lo, solid, g: gseen, gt: gram.length })), h('div', { class: 'bar' }, h('i', { style: { width: `${100 * met / (CUTS[k] - lo)}%` } })))));
      });
      L.append(LD.section(LD.t('no.pathTitle'), h('div', { class: 'path' }, steps)), LV.startPicker(),
        LD.section(LD.t('desk.howItWorks'), h('p', { class: 'dim small' }, LD.t('no.howItWorks'))));
    } else if (leftTab === 'sounds') {
      L.append(LD.section(LD.t('desk.tab.sounds'), LESSONS.map((l) => h('details', {}, h('summary', {}, l.title), l.body()))));
    } else if (leftTab === 'grammar') {
      L.append(LD.section(LD.t('desk.tab.grammar'), h('div', { class: 'glist' }, NO_GRAMMAR.map((g) => h('details', { class: grammarSeen(g) ? '' : 'locked' },
        h('summary', {}, h('span', { class: 'tag' }, g.lvl), g.title), h('div', { class: 'form' }, g.form), h('p', { html: g.note }),
        h('div', { class: 'ex' }, g.ex[0], ' — ', h('span', { class: 'dim' }, g.ex[1]), LD.speakBtn(g.ex[0])))))));
    } else {
      const mine = Object.entries(S.cards).filter(([id]) => /^w:\d+:listen$/.test(id)).sort((a, b) => b[1].first - a[1].first);
      L.append(LD.section(LD.t('desk.yourWords', { n: mine.length }), h('div', { class: 'wlist' }, mine.slice(0, 80).map(([id]) => {
        const w = W[+id.split(':')[1]], lv = LD.level(wc(w.i, 'recall'));
        return h('div', { class: 'wl', onclick: () => LD.say(w.w, { force: true }) }, h('b', { html: headHTML(w) }), h('span', { class: 'dim' }, w.m[0]), h('i', { class: `lv l${lv}` }));
      }))));
    }
  }
  const BEYOND = {
    A1: 'LearnNoW — a free beginner course from NTNU (learnnow.no) — goes well alongside the desk. Listen to Norwegian music with the lyrics open.',
    A2: 'NRK Super (children’s TV) and Klar Tale — news in easy Norwegian (klartale.no). Talk to someone for 15 minutes a week, even about simple things.',
    B1: 'Series on NRK TV with Norwegian subtitles (Skam, Heimebane). Try the official Norskprøven sample tests for your level.',
    B2: 'NRK and Aftenposten news, Norwegian podcasts, and books you would read in English. Start listening to other dialects — real Norway rarely speaks pure Bokmål.',
    C1: 'Live in it: debates, comedy, dialect TV. Keep the desk for the rarer words that turn up.',
  };
  function renderRight() {
    const R = ui.right; R.innerHTML = '';
    const day = LD.today();
    if (S.notes.wod[day] == null) {
      const featured = new Set(Object.values(S.notes.wod));
      const lvl = currentLevel();
      // subtitles over-represent crime drama, so a few words never become the word of the day
      const grim = /^(skyte|drepe|død|døde|dø|våpen|pistol|blod|mord|morder|lik|kule|skudd|politi|fengsel|krig|bombe|kniv|voldta|tortur)/;
      const pool = W.slice(60, CUTS[Math.min(CUTS.length - 1, lvl + 1)]).filter((w) => !featured.has(w.i) && ['noun', 'verb', 'adj'].includes(w.pos) && w.ex >= 0 && !grim.test(w.w));
      S.notes.wod[day] = (pick(pool) || W[100]).i;
      LD.save();
    }
    const w = W[S.notes.wod[day]], ex = w.ex >= 0 ? SEN[w.ex] : null;
    const learnBtn = introduced(w.i) ? h('span', { class: 'dim small' }, LD.t('desk.alreadyYours')) : h('button', { class: 'ghost small', onclick: (e) => { S.notes.queue = [w.i]; e.target.textContent = LD.t('desk.nextUp'); LD.save(); } }, LD.t('desk.learnNext'));
    R.append(LD.section(LD.t('no.wordOfDay'),
      h('div', { class: 'wod', html: headHTML(w) }), h('div', { class: 'sub' }, w.ipa ? w.ipa.replace(/[²¹]/g, '') : '', ' ', LD.speakBtn(w.w)),
      h('div', { class: 'meaning' }, w.m.slice(0, 2).join(' · ')), formsTable(w),
      ex ? h('div', { class: 'example' }, h('div', { class: 'nosen' }, ex.n), h('div', { class: 'dim' }, ex.e)) : null, h('div', { class: 'row end' }, learnBtn)));
    const r = LD.dayRec();
    const met = Object.keys(S.cards).filter((id) => /^w:\d+:listen$/.test(id)).length;
    const solid = Object.entries(S.cards).filter(([id, c]) => /:recall$/.test(id) && LD.level(c) >= 3).length;
    R.append(LD.section(LD.t('no.today'),
      h('div', { class: 'stat' }, LD.t('desk.answers'), h('b', {}, `${r.answers}${r.answers ? LD.t('desk.right', { n: Math.round(100 * r.right / r.answers) }) : ''}`)),
      h('div', { class: 'stat' }, LD.t('desk.studyTime'), h('b', {}, LD.t('desk.min', { n: Math.round(r.secs / 60) }))),
      h('div', { class: 'stat' }, LD.t('desk.newToday'), h('b', {}, `${r.new}${r.cog ? LD.t('desk.lookAlikes', { n: r.cog }) : ''}`)),
      h('div', { class: 'stat' }, LD.t('desk.wordsSolid'), h('b', {}, `${met} · ${solid}`))));
    R.append(LD.section(LD.t('desk.weeks'), LD.heatmap()));
    R.append(LD.section(LD.t('desk.beyond'), h('p', { class: 'dim small' }, BEYOND[LEVELS[currentLevel()]])));
  }

  refresh();
  setInterval(refresh, 60e3);
  run('study');
})();
