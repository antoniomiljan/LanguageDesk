// Levels, the same for every desk. On the first day you say where you are, or take a short placement test.
// Words below the starting level then count as known, and a few quick checks a day from those levels find the
// gaps: a miss becomes a new word. The desk passes in its word list (in learning order) and its level bands.
//
//   const L = LD.levels({ W, labels, cuts, notes, show, say, learned, card, done, check?, distractors? })
//   L.assumed(i)  L.startCut()  L.nextCheck()  L.checkTask(w)  L.setupTask()  L.needsSetup()  L.bandInfo(k)  L.startPicker()
// cuts[k]: index of the first word after band k. learned(i): the desk has taught word i. check(w, c): the desk's own
// quick-check question in card c (resolves {ok}); without it the check asks the meaning.
LD.levels = function ({ key = '', W, labels, cuts, notes = {}, show = (w) => w.w ?? w.s, say = () => {}, learned, card, done = () => {}, check = null, distractors = null, onStart = () => {} }) {
  const { h, shuffle, pick } = LD, t = LD.t;
  const N = LD.S.notes;
  N.gaps ??= {}; N.checked ??= {};
  // someone who was already learning before levels existed started at the beginning
  if (N.start == null && Object.keys(LD.S.cards).length) N.start = labels[0];
  // a build made for one person can set the start (preset.js: LD_PRESET = { de: { start: 'B1' } })
  if (N.start == null && window.LD_PRESET?.[key]?.start) { N.start = LD_PRESET[key].start; LD.save(); }
  const idx = (l) => labels.indexOf(l);
  const band = (k) => [k ? cuts[k - 1] : 0, cuts[k]];
  const startCut = () => { const k = idx(N.start); return k > 0 ? cuts[k - 1] : 0; };
  const assumed = (i) => i < startCut() && !N.gaps[i];
  const CHECKS_PER_DAY = 12;
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

  const others = distractors || ((w, n = 3) => {
    const i = W.indexOf(w);
    const near = W.filter((x, j) => x !== w && x.pos === w.pos && x.m[0] !== w.m[0] && Math.abs(j - i) < 600);
    return shuffle(near.length >= n ? near : W.filter((x) => x !== w && x.m[0] !== w.m[0]).slice(0, 400)).slice(0, n);
  });
  async function meaning(w, c) {
    const opts = shuffle([w, ...others(w)]);
    return LD.choice(c, [...opts, null], opts.indexOf(w), { label: (x) => (x ? x.m[0] : h('span', { class: 'dim' }, t('levels.dontKnow'))) });
  }

  // ---------- quick checks of the levels taken as known, rarest first (the likeliest gaps) ----------
  function nextCheck() {
    const cut = startCut();
    if (!cut || (LD.dayRec().checks || 0) >= CHECKS_PER_DAY) return null;
    const open = [];
    for (let i = cut - 1; i >= 0 && open.length < 120; i--) if (!N.checked[i] && !N.gaps[i] && !learned(i)) open.push(i);
    return open.length ? W[pick(open.slice(0, 60))] : null;
  }
  const levelOf = (i) => labels[cuts.findIndex((c) => i < c)] || labels[labels.length - 1];
  async function checkTask(w) {
    const i = W.indexOf(w), rec = LD.dayRec();
    rec.checks = (rec.checks || 0) + 1;
    const c = card(h('div', { class: 'kind' }, t('levels.quickCheck', { level: levelOf(i) })), h('div', { class: 'prompt', html: show(w) }));
    const r = check ? await check(w, c) : (c.append(h('div', { class: 'sub' }, t('levels.whatMeans'))), await meaning(w, c));
    if (!check) c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${show(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}` }));
    say(w);
    if (!r.ok) { N.gaps[i] = Date.now(); (N.queue ??= []).push(i); } else N.checked[i] = Date.now();
    LD.save(); done(r.ok);
    await LD.next(LD.ui.stage.lastChild, { auto: r.ok ? 1100 : 0, label: r.ok ? t('continue') : t('levels.learnIt') });
  }

  // ---------- placement test: band by band, from the first ----------
  // Eight words from across each band, asked for their meaning, with "don't know" offered so guessing isn't needed.
  // Three misses end the band and the test: you start at that band (knowing 6 in 8 passes it, so a slip or two
  // doesn't drop you a level; the gaps it leaves are what the daily quick checks find). About 1 minute per band.
  const PER_BAND = 8, MISSES = 3;
  async function placement() {
    const asked = [];
    let k = 0;
    for (; k < labels.length; k++) {
      const [lo, hi] = band(k), step = (hi - lo) / PER_BAND;
      let misses = 0;
      for (let j = 0; j < PER_BAND && misses < MISSES; j++) {
        const from = Math.floor(lo + j * step), to = Math.max(from + 1, Math.floor(lo + (j + 1) * step));
        const cand = W.slice(from, to).filter((w) => w.m && w.m[0]);
        const w = pick(cand.length ? cand : W.slice(from, to));
        LD.ui.stage.innerHTML = '';
        const c = card(h('div', { class: 'kind' }, t('levels.testKind', { level: labels[k], n: j + 1, of: PER_BAND })),
          h('div', { class: 'prompt', html: show(w) }), h('div', { class: 'sub' }, t('levels.testSub')));
        const r = await meaning(w, c);
        asked.push([W.indexOf(w), k, r.ok]);
        if (!r.ok) misses++;
        await LD.sleep(r.ok ? 350 : 900);
      }
      if (misses >= MISSES) break;
    }
    // what the test saw below the result is kept: known words are checked, missed ones become new words
    for (const [i, b, ok] of asked) if (b < k) { if (ok) N.checked[i] = Date.now(); else { N.gaps[i] = Date.now(); (N.queue ??= []).push(i); } }
    return Math.min(k, labels.length - 1);
  }

  // ---------- first day: where are you? ----------
  const needsSetup = () => N.start == null;
  function setStart(l) { N.start = l; N.next = 0; LD.save(); onStart(l); }
  async function setupTask() {
    LD.ui.stage.innerHTML = '';
    const pickLevel = await new Promise((res) => {
      const c = card(h('div', { class: 'notice' }, h('h2', {}, t('levels.whereTitle', { lang: LD.langName() })), h('p', {}, t('levels.whereText'))));
      // keys 1–n pick a level, the next one takes the test
      const go = (x) => { LD.keys(null); res(x); };
      const list = h('div', { class: 'levelpick' },
        ...labels.map((l, k) => h('button', { class: 'choice', onclick: () => go(l) }, h('kbd', {}, k + 1), h('b', {}, k ? l : t('levels.beginner')), h('span', { class: 'dim' }, ` ${k ? notes[l] || t(`cefr.${l}`) : `${l} · ${t('levels.fromStart')}`}`))),
        h('button', { class: 'choice test', onclick: () => go(null) }, h('kbd', {}, labels.length + 1), h('b', {}, t('levels.notSure')), h('span', { class: 'dim' }, ` ${t('levels.testLength')}`)));
      c.append(list);
      LD.keys((e) => { const n = Number(e.key); if (n >= 1 && n <= labels.length + 1) { e.preventDefault(); go(n <= labels.length ? labels[n - 1] : null); } });
    });
    let l = pickLevel;
    if (l == null) {
      const k = await placement();
      LD.ui.stage.innerHTML = '';
      l = await new Promise((res) => {
        const below = labels.slice(0, k).join(', ');
        const c = card(h('div', { class: 'notice' }, h('h2', {}, t('levels.resultTitle', { level: labels[k] })),
          h('p', {}, k ? t('levels.resultText', { below }) : t('levels.resultBeginner'))));
        const sel = h('select', {}, labels.map((x) => h('option', { value: x, selected: x === labels[k] }, x)));
        c.append(h('div', { class: 'row end' }, h('label', { class: 'startlvl' }, t('levels.orChoose'), ' ', sel),
          h('button', { class: 'primary', onclick: () => res(sel.value) }, t('levels.go'), ' ⏎')));
        LD.keys((e) => { if (e.key === 'Enter') { e.preventDefault(); LD.keys(null); res(sel.value); } });
      });
    }
    setStart(l);
  }

  // ---------- for the Path panel ----------
  function bandInfo(k) {
    const [lo, hi] = band(k);
    let checked = 0, gaps = 0;
    for (let i = lo; i < hi; i++) { if (N.checked[i]) checked++; if (N.gaps[i]) gaps++; }
    return { below: k < idx(N.start), checked, gaps, text: t('levels.takenAsKnown', { checked, gaps }) };
  }
  function startPicker() {
    return LD.section(t('levels.startingLevel'),
      h('label', { class: 'startlvl' }, t('levels.startFrom'), ' ',
        h('select', { onchange: (e) => setStart(e.target.value) }, labels.map((l) => h('option', { value: l, selected: l === N.start }, l)))),
      h('p', { class: 'dim small' }, t('levels.startNote')),
      h('button', { class: 'ghost small', onclick: () => { N.start = null; LD.save(); onStart(null); } }, t('levels.retest')));
  }
  return { assumed, startCut, nextCheck, checkTask, setupTask, needsSetup, setStart, bandInfo, startPicker, placement, CHECKS_PER_DAY, get start() { return N.start; } };
};
