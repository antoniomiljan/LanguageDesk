// LanguageDesk core: progress storage, the study day, FSRS scheduling, speech synthesis and recognition, pitch
// tracking, the page frame and the exercise widgets. zh/desk.js and ja/desk.js build on this directly; German and
// Norwegian are profiles of shared/alpha.js.
'use strict';
const LD = (() => {
  const DAY = 864e5;
  const DAY_START_HOUR = 4;

  // ---------- tiny DOM helper ----------
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }
  const $ = (sel, root = document) => root.querySelector(sel);
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a) => a[Math.random() * a.length | 0];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- data loading (plain <script> files, so the desk works from file:// without a server) ----------
  let dataResolve, DATA = null;
  const dataReady = new Promise((r) => (dataResolve = r));
  const strokeData = {}, strokeWaiters = {}, strokeLoaded = {};
  function data(d) { DATA = d; toPositions(); dataResolve(d); }
  function strokes(map) { Object.assign(strokeData, map); for (const c of Object.keys(map)) (strokeWaiters[c] || []).forEach((f) => f(map[c])); }
  function loadScript(src) {
    return new Promise((res, rej) => { const s = h('script', { src }); s.onload = res; s.onerror = rej; document.head.append(s); });
  }
  function strokesFor(c, level) {
    if (strokeData[c]) return Promise.resolve(strokeData[c]);
    return new Promise((res) => {
      (strokeWaiters[c] = strokeWaiters[c] || []).push(res);
      if (!strokeLoaded[level]) { strokeLoaded[level] = true; loadScript(`${lang}/strokes-${level}.js`).catch(() => {}); }
    });
  }

  // ---------- progress ----------
  const hasWhisper = /[?&]whisper=1/.test(location.search);   // this copy has the offline recognizer
  let lang = '', S = null;
  const defaults = () => ({
    v: 1, cards: {}, days: {}, notes: {}, created: Date.now(),
    settings: { goal: 30, newPerDay: 8, reviewsPerDay: 200, sound: true, rate: 1, voicePick: '', mic: true, off: [], check: hasWhisper ? 'whisper' : 'self', glass: 0.42, zoom: 1, contrast: false, log: false, round: '' },
  });
  function load(l) {
    lang = l;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('ld-' + l)); } catch (e) {}
    S = Object.assign(defaults(), saved || {});
    S.settings = Object.assign(defaults().settings, S.settings);
    // the first start of a copy with the offline recognizer switches checking by ear to it, once
    if (hasWhisper && !S.notes.offlineCheck) { S.notes.offlineCheck = 1; if (S.settings.check === 'self') S.settings.check = 'whisper'; }
    toPositions();
    return S;
  }

  // Stored progress is keyed by word (w:Haus:recall) so that it survives reordered word lists; in memory, desks use
  // list positions (w:12:recall). Keys are converted when the word list loads and back on save. v1 data (0.3.7 and
  // older) is position-keyed against the lists of that time and is read as is. Entries for words missing from the
  // current list are carried through unchanged.
  const wordKey = (w) => (w.w != null ? w.w : `${w.s}|${w.p != null ? w.p : w.r}`);
  const PLACED = ['gaps', 'checked'], PLACED_BY_DAY = ['wod'];
  let placeOf = null, lost = {};
  function toPositions() {
    if (!S || !DATA || placeOf) return;
    placeOf = new Map(DATA.words.map((w, i) => [wordKey(w), i]));
    if (!(S.v >= 2)) return;
    const place = (k) => placeOf.get(String(k));
    const cards = {};
    for (const [id, c] of Object.entries(S.cards)) {
      if (!id.startsWith('w:')) { cards[id] = c; continue; }
      const j = id.lastIndexOf(':'), i = place(id.slice(2, j));
      if (i == null) lost[id] = c; else cards[`w:${i}${id.slice(j)}`] = c;
    }
    S.cards = cards;
    const N = S.notes;
    for (const f of PLACED) if (N[f]) N[f] = Object.fromEntries(Object.entries(N[f]).map(([k, t]) => [place(k), t]).filter(([i]) => i != null));
    for (const f of PLACED_BY_DAY) if (N[f]) N[f] = Object.fromEntries(Object.entries(N[f]).map(([d, k]) => [d, place(k)]).filter(([, i]) => i != null));
    if (N.queue) N.queue = N.queue.map(place).filter((i) => i != null);
    if (N.missed) N.missed = byId(N.missed, (id) => { const j = id.lastIndexOf(':'), i = place(id.slice(2, j)); return i == null ? null : `w:${i}${id.slice(j)}`; });
  }
  // a map keyed by card id, with word ids converted by f (null drops the entry)
  const byId = (o, f) => Object.fromEntries(Object.entries(o).map(([id, v]) => [id.startsWith('w:') ? f(id) : id, v]).filter(([id]) => id != null));
  function stored() {
    // before the word list has arrived, S is still as it was saved
    if (!placeOf) return JSON.stringify(S);
    const key = (i) => (DATA.words[i] ? wordKey(DATA.words[i]) : null);
    const cards = {};
    for (const [id, c] of Object.entries(S.cards)) {
      const m = id.match(/^w:(\d+)(:.+)$/);
      if (!m) cards[id] = c;
      else if (key(+m[1]) != null) cards[`w:${key(+m[1])}${m[2]}`] = c;
    }
    const N = Object.assign({}, S.notes);
    for (const f of PLACED) if (N[f]) N[f] = Object.fromEntries(Object.entries(N[f]).map(([i, t]) => [key(i), t]).filter(([k]) => k != null));
    for (const f of PLACED_BY_DAY) if (N[f]) N[f] = Object.fromEntries(Object.entries(N[f]).map(([d, i]) => [d, key(i)]).filter(([, k]) => k != null));
    if (N.queue) N.queue = N.queue.map(key).filter((k) => k != null);
    if (N.missed) N.missed = byId(N.missed, (id) => { const m = id.match(/^w:(\d+)(:.+)$/); return m && key(+m[1]) != null ? `w:${key(+m[1])}${m[2]}` : null; });
    delete N.next;    // only a shortcut past words already learned: worked out again from the start
    return JSON.stringify(Object.assign({}, S, { v: 2, cards: Object.assign({}, lost, cards), notes: N }));
  }
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { if (S) localStorage.setItem('ld-' + lang, stored()); } catch (e) {} }, 200);
  }
  // S is null while a backup is being restored: nothing may overwrite it before the reload
  window.addEventListener('beforeunload', () => { try { if (S) localStorage.setItem('ld-' + lang, stored()); } catch (e) {} });
  function exportProgress() {
    const blob = new Blob([stored()], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `languagedesk-${lang}-${today()}.json` });
    a.click();
  }
  // One row per practised item, for a spreadsheet. UTF-8 with a byte-order mark, which Excel needs to read it as such.
  function exportCSV() {
    const W = DATA ? DATA.words : [], day = (ms) => (ms > 0 && ms < 8.64e15 ? today(ms + DAY_START_HOUR * 3600e3) : '');   // local calendar date
    const cell = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    const status = t('ui.csv.status').split('|');
    const rows = [t('ui.csv.head').split('|')];
    for (const [id, c] of Object.entries(S.cards)) {
      const [kind, key, skill = ''] = id.split(':'), w = kind === 'w' ? W[+key] : null;
      rows.push([w ? (w.w ?? w.s) : key, w ? (w.r ?? w.p ?? w.ipa ?? '') : '', w ? w.m[0] : '', w ? skill : `${kind}${skill ? ' ' + skill : ''}`,
        status[level(c) - 1] || '', c.step < 0 ? Math.round(c.s) : '', day(c.due), c.reps, c.lapses, day(c.first)]);
    }
    const csv = '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
    h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `languagedesk-${lang}-${today()}.csv` }).click();
  }
  // Starts this language over: progress goes, settings stay. Other languages are stored separately and untouched.
  function resetProgress() {
    const fresh = Object.assign(defaults(), { v: 2, settings: S.settings });
    fresh.notes.offlineCheck = S.notes.offlineCheck;
    clearTimeout(saveTimer);
    localStorage.setItem('ld-' + lang, JSON.stringify(fresh));
    placeOf = null; S = null; location.reload();
  }
  function importProgress(file) {
    const r = new FileReader();
    r.onload = () => { try { const d = JSON.parse(r.result); if (d.cards) { clearTimeout(saveTimer); localStorage.setItem('ld-' + lang, r.result); placeOf = null; S = null; location.reload(); } } catch (e) { alert(t('ui.notBackup')); } };
    r.readAsText(file);
  }

  // The study day starts at 04:00, so a late evening session still counts for that day
  function today(t = Date.now()) {
    const d = new Date(t - DAY_START_HOUR * 3600e3);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function dayRec(d = today()) { return (S.days[d] = S.days[d] || { answers: 0, right: 0, new: 0, secs: 0 }); }
  // Rest days: weekdays off (S.notes.rest, each change dated, so a past day keeps the plan it had then) and single
  // days off (S.notes.daysOff). A rest day neither breaks the streak nor adds to it, unless studied to the goal.
  const REST_MAX = 3;
  const weekday = (d) => new Date(d + 'T12:00:00').getDay();
  function restPlan(d = today()) {
    let days = [];
    for (const e of S.notes.rest || []) if (e.from <= d) days = e.days;
    return days;
  }
  function setRestPlan(days) {
    const from = today();
    S.notes.rest = [...(S.notes.rest || []).filter((e) => e.from !== from), { from, days: days.slice(0, REST_MAX) }];
  }
  function dayOff(d, on) {
    const off = (S.notes.daysOff ||= {});
    if (on) off[d] = 1; else delete off[d];
    for (const k of Object.keys(off)) if (k < today(Date.now() - 400 * DAY)) delete off[k];
  }
  function resting(d = today()) { return !!S.notes.daysOff?.[d] || restPlan(d).includes(weekday(d)); }
  function streak() {
    const first = Object.keys(S.days).sort()[0];
    let n = 0, t = Date.now();
    if (!goalMet(today(t))) t -= DAY;     // today isn't over yet
    for (let d = today(t); first && d >= first; t -= DAY, d = today(t)) {
      if (goalMet(d)) n++;
      else if (!resting(d)) break;
    }
    return n;
  }
  function goalMet(d) { const r = S.days[d]; return !!r && r.answers >= S.settings.goal; }
  function answered(ok) {
    const r = dayRec(); r.answers++; if (ok) r.right++;
    shown.answers.push(ok);
    sess.answers++; if (ok) sess.right++; sess.last = Date.now(); roundInfo();
    save(); emit('progress');
  }
  // active study time: counted while the page is visible and something was answered in the last 2 minutes
  let lastActive = 0;
  setInterval(() => { if (!document.hidden && Date.now() - lastActive < 120e3 && S) { dayRec().secs += 5; sess.secs += 5; roundInfo(); save(); } }, 5000);
  function active() { lastActive = Date.now(); }

  // ---------- FSRS-4.5 scheduling ----------
  // Each card = one skill of one item ("w:12:read"). Grades: 1 again, 2 hard, 3 good, 4 easy.
  const W = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755];
  const FACTOR = 19 / 81, DECAY = -0.5;
  const STEPS = [60e3, 10 * 60e3];     // learning steps: 1 min, 10 min, then days
  const clampD = (d) => Math.min(10, Math.max(1, d));
  const retrievability = (days, s) => Math.pow(1 + FACTOR * days / s, DECAY);
  const initD = (g) => clampD(W[4] - (g - 3) * W[5]);
  function card(id) { return S.cards[id]; }
  function grade(id, g) {
    const now = Date.now();
    let c = S.cards[id];
    const rec = !fixing && !(round && round.cur === id) ? { id, g, before: c ? { ...c } : null, missedBefore: S.notes.missed?.[id] } : null;
    if (g === 1) missed(id);
    if (round && round.cur === id) {
      round.cur = null;
      if (g >= 3) { round.right++; delete S.notes.missed[id]; }
      // extra practice: a card that wasn't due keeps its schedule
      if (c && c.due > now) { save(); return c; }
    }
    if (!c) {
      c = S.cards[id] = { s: Math.min(W[g - 1], W[2]), d: initD(g), reps: 0, lapses: 0, step: 0, last: now, due: now, first: now };
      if (countsAsNew(id)) dayRec().new++;
    } else {
      if (c.step < 0) dayRec().rev = (dayRec().rev || 0) + 1;
      const days = Math.max(0, (now - c.last) / DAY);
      const r = retrievability(days, c.s);
      c.d = clampD(W[7] * initD(3) + (1 - W[7]) * (c.d - W[6] * (g - 3)));
      if (c.step < 0 && days >= 0.5) {
        if (g === 1) {
          c.s = Math.min(c.s, W[11] * Math.pow(c.d, -W[12]) * (Math.pow(c.s + 1, W[13]) - 1) * Math.exp(W[14] * (1 - r)));
          c.lapses++;
        } else {
          c.s = c.s * (1 + Math.exp(W[8]) * (11 - c.d) * Math.pow(c.s, -W[9]) * (Math.exp(W[10] * (1 - r)) - 1)
            * (g === 2 ? W[15] : 1) * (g === 4 ? W[16] : 1));
        }
      } else if (c.step < 0 && g === 1) {
        c.lapses++;
      }
    }
    c.reps++;
    c.last = now;
    if (g === 1) { c.step = c.step < 0 ? 1 : 0; c.due = now + STEPS[c.step]; }
    else if (c.step >= 0 && g < 4 && c.step + (g === 3 ? 1 : 0) < STEPS.length) {
      c.step += g === 3 ? 1 : 0;
      c.due = now + STEPS[c.step];
    } else {
      c.step = -1;
      const days = Math.max(1, Math.round(c.s * (0.95 + Math.random() * 0.1)));
      c.due = now + days * DAY - 2 * 3600e3;    // a little early so it is ready at the same time of day
    }
    if (rec) { rec.after = { ...c }; shown.grades.push(rec); }
    save();
    return c;
  }
  // ---------- look back ----------
  // The last cards stay viewable (← or the Back button): a lesson skipped with one Enter too many, or feedback that
  // moved on before it was read. A card answered wrong can be counted as right from there, for an answer sent by
  // accident; that puts its schedule back as it was before the answer and grades it again.
  // A card is kept when the stage is cleared for the next one, with what was graded while it was shown.
  let shown = { grades: [], answers: [] }, fixing = false;
  const past = [];
  function keepCard(node) {
    if (node.classList?.contains('card') && !node.classList.contains('rounddone') && node.querySelector('button.next')) past.push({ node, ...shown });
    if (past.length > 20) past.shift();
    shown = { grades: [], answers: [] };
  }
  // the grades of a kept card can be undone only while the card is as that answer left it
  const fixable = (e) => e.grades.some((r) => r.g === 1) && e.grades.every((r) => r.g !== 1 || (S.cards[r.id] && S.cards[r.id].reps === r.after.reps && S.cards[r.id].last === r.after.last));
  function countRight(e) {
    if (e.fixed || !fixable(e)) return;
    fixing = true;
    for (const r of e.grades.filter((x) => x.g === 1)) {
      if (r.before) S.cards[r.id] = { ...r.before };
      else { delete S.cards[r.id]; if (countsAsNew(r.id)) dayRec().new--; }
      if (r.missedBefore == null) delete S.notes.missed[r.id]; else S.notes.missed[r.id] = r.missedBefore;
      grade(r.id, 3);
    }
    fixing = false;
    if (e.answers.includes(false)) dayRec().right++;
    e.fixed = true;
    save(); missCount(); emit('progress');
  }
  function lookBack(center) {
    let at = -1;      // which kept card is on view, -1 = the live one
    const view = h('section', { class: 'stage lookback', hidden: true });
    const back = h('button', { class: 'ghost small lookbtn', hidden: true, title: t('ui.look.keys'), onclick: () => open() }, t('ui.look.back'));
    center.append(view, back);
    new MutationObserver((list) => {
      for (const m of list) m.removedNodes.forEach(keepCard);
      back.hidden = !past.length || at >= 0;
    }).observe(ui.stage, { childList: true });
    function show() {
      const e = past[at], ago = past.length - at;
      const fix = e.fixed ? h('span', { class: 'dim' }, t('ui.look.fixed'))
        : fixable(e) ? h('button', { class: 'ghost', onclick: () => { countRight(e); show(); } }, t('ui.look.fix'))
        : e.grades.some((r) => r.g === 1) ? h('span', { class: 'dim small' }, t('ui.look.changed')) : null;
      const card = e.node;
      card.inert = true;
      view.replaceChildren(...[
        h('div', { class: 'row lookbar' }, h('b', {}, t(ago === 1 ? 'ui.look.titleOne' : 'ui.look.title', { n: ago })), h('div', { class: 'grow' }),
          h('button', { class: 'ghost', disabled: at === 0, onclick: () => { at--; show(); } }, t('ui.look.older')),
          h('button', { class: 'primary', onclick: () => (at === past.length - 1 ? close() : (at++, show())) }, t(at === past.length - 1 ? 'ui.look.return' : 'ui.look.newer'))),
        card, fix ? h('div', { class: 'row end' }, fix) : null].filter(Boolean));
    }
    function open() {
      if (!past.length || at >= 0) return;
      at = past.length - 1;
      ui.stage.hidden = true; view.hidden = false; back.hidden = true;
      show();
    }
    function close() {
      at = -1;
      view.hidden = true; view.replaceChildren(); ui.stage.hidden = false; back.hidden = !past.length;
      const b = ui.stage.querySelector('button.next, input.answer:not([disabled])');
      if (b) b.focus({ preventScroll: true });
    }
    // capture: while looking back, the live card's own keys must not fire
    document.addEventListener('keydown', (e) => {
      if (e.target.closest?.('dialog')) return;
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target.isContentEditable;
      if (at < 0) {
        // Backspace only once the card is answered: before that it edits a sentence being built
        if (!typing && (e.key === 'ArrowLeft' || (e.key === 'Backspace' && ui.stage.querySelector('button.next'))) && past.length) { e.preventDefault(); e.stopImmediatePropagation(); open(); }
        return;
      }
      e.stopImmediatePropagation();
      if (e.key === 'ArrowLeft' || e.key === 'Backspace') { e.preventDefault(); if (at > 0) { at--; show(); } }
      else if (e.key === 'ArrowRight') { e.preventDefault(); if (at === past.length - 1) close(); else { at++; show(); } }
      else if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); close(); }
    }, true);
  }

  // ---------- mistakes ----------
  // Cards answered wrong in the last 7 days, newest first. A round plays each once; right in the round takes it
  // off the list, otherwise it leaves after a week.
  const WEEK = 7 * DAY;
  function missed(id) {
    const m = (S.notes.missed = S.notes.missed || {}), now = Date.now();
    m[id] = now;
    for (const [k, at] of Object.entries(m)) if (at < now - WEEK) delete m[k];
  }
  function mistakes() {
    const since = Date.now() - WEEK;
    return Object.entries(S.notes.missed || {}).filter(([id, at]) => at >= since && S.cards[id]).sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }
  let round = null;
  function nextMistake() {
    if (!round) return null;
    round.cur = round.queue.shift() || null;
    return round.cur;
  }
  async function roundDone() {
    const r = round || { right: 0, n: 0 };
    round = null;
    const c = h('div', { class: 'card' }, h('div', { class: 'kind' }, t('ui.mistakes.kind')),
      h('h2', {}, t('ui.mistakes.done', { right: r.right, n: r.n })), h('p', { class: 'dim' }, t('ui.mistakes.after')));
    ui.stage.append(c);
    await next(c, { label: t('ui.mistakes.back') });
    emit('mode', 'study');
  }

  // ---------- rounds ----------
  // settings.round: 'c20' = rounds of 20 answers, 'm10' = of 10 minutes of study time, '' = no rounds. The desks
  // call roundBreak() before each card; a round that is over ends with its numbers and "one more round". Half an
  // hour without an answer starts a new round.
  const ROUNDS = ['', 'c10', 'c20', 'c30', 'c50', 'm5', 'm10', 'm15', 'm20'];
  const newSess = () => ({ answers: 0, right: 0, secs: 0, last: Date.now() });
  let sess = newSess();
  function roundSize() {
    const m = /^([cm])(\d+)$/.exec(S.settings.round || '');
    return m ? { kind: m[1], n: +m[2] } : null;
  }
  function roundInfo() {
    const size = roundSize(), box = ui && ui.roundBox;
    if (!box) return;
    box.hidden = !size || mode === 'mistakes';
    if (size) box.textContent = size.kind === 'c' ? t('ui.round.cards', { n: Math.min(sess.answers, size.n), of: size.n })
      : t('ui.round.min', { n: Math.min(size.n, Math.floor(sess.secs / 60)), of: size.n });
  }
  async function roundBreak() {
    if (Date.now() - sess.last > 30 * 60e3) sess = newSess();
    const size = roundSize();
    roundInfo();
    if (!size || mode === 'mistakes' || (size.kind === 'c' ? sess.answers : sess.secs / 60) < size.n) return;
    const pct = sess.answers ? Math.round(100 * sess.right / sess.answers) : 0;
    const c = h('div', { class: 'card rounddone' }, h('div', { class: 'kind' }, t('ui.round.kind')),
      h('h2', {}, t('ui.round.done', { n: sess.answers, pct, min: Math.max(1, Math.round(sess.secs / 60)) })),
      h('p', { class: 'dim' }, t('ui.round.today', { n: dayRec().answers, goal: S.settings.goal })));
    ui.stage.replaceChildren(c);
    const stop = h('button', { class: 'ghost' }, t('ui.round.stop'));
    const more = next(c, { label: t('ui.round.more') });
    c.lastElementChild.prepend(stop);
    const stopped = await Promise.race([more.then(() => false), new Promise((r) => stop.addEventListener('click', () => r(true)))]);
    if (stopped) {
      keys(null);
      c.replaceChildren(h('div', { class: 'kind' }, t('ui.round.kind')), h('h2', {}, t('ui.round.rest')), h('p', { class: 'dim' }, t('ui.round.restNote')));
      await next(c, { label: t('ui.round.start') });
    }
    sess = newSess();
    roundInfo();
  }

  // only new vocabulary counts toward the daily limit (not drills like tone pairs or a word's second skill)
  let countsAsNew = (id) => /^w:\d+:(listen)$/.test(id) || /^w:[^:]+$/.test(id);
  function newRule(f) { countsAsNew = f; }
  const isDue = (c, now = Date.now()) => c && c.due <= now;
  // "known" means the memory lasts at least three weeks; "learning" means it has been seen
  const level = (c) => !c ? 0 : c.s >= 21 && c.step < 0 ? 3 : c.s >= 4 && c.step < 0 ? 2 : 1;
  // Past the day's review limit only cards still in their learning steps are due; the rest wait for the next days,
  // most overdue first, so a backlog after a break is worked off a day's worth at a time.
  const reviewsLeft = () => !S.settings.reviewsPerDay || (dayRec().rev || 0) < S.settings.reviewsPerDay;
  function dueCards(prefix) {
    const now = Date.now(), out = [], reviews = reviewsLeft();
    for (const [id, c] of Object.entries(S.cards)) if (c.due <= now && (reviews || c.step >= 0) && (!prefix || id.startsWith(prefix))) out.push(id);
    // learning steps first, then the most overdue relative to their interval
    return out.sort((a, b) => {
      const A = S.cards[a], B = S.cards[b];
      return (B.step >= 0) - (A.step >= 0) || (A.due - A.last) / Math.max(1, now - A.last) - (B.due - B.last) / Math.max(1, now - B.last);
    });
  }
  function newToday() { return dayRec().new; }

  // ---------- events ----------
  const listeners = {};
  function on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); }
  function emit(ev, x) { (listeners[ev] || []).forEach((f) => f(x)); }

  // ---------- speech out (installed Windows voices; Microsoft's online voices when none is installed) ----------
  let voiceList = [];
  function loadVoices() { voiceList = speechSynthesis.getVoices(); emit('voices'); }
  if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
  let onlineFailed = false;   // set when the online voices fail; the PC's own voices are used from then on
  function voices(code) {
    const want = code.toLowerCase(), tag = (v) => v.lang.toLowerCase().replace('_', '-');
    let list = voiceList.filter((v) => tag(v).startsWith(want));
    // speech-dispatcher (Chromium on Linux) labels voices with the language alone ("de"); another region is no match
    if (!list.length) list = voiceList.filter((v) => tag(v) === want.split('-')[0]);
    // eSpeak, the fallback synthesizer on Linux, last: it sounds robotic next to any other voice
    return list.sort((a, b) => isOnline(a) - isOnline(b) || /espeak/i.test(a.name) - /espeak/i.test(b.name)
      || /natural/i.test(b.name) - /natural/i.test(a.name));
  }
  // Local voices first: they work offline and never fail mid-session.
  const isOnline = (v) => !!v && (v.localService === false || /online/i.test(v.name));
  let speechCode = '', speaking = Promise.resolve();
  function say(text, opts = {}) {
    if (!S.settings.sound && !opts.force) return Promise.resolve();
    if (!('speechSynthesis' in window)) return Promise.resolve();
    const busy = speechSynthesis.speaking || speechSynthesis.pending;
    speechSynthesis.cancel();
    const u = (utterance = new SpeechSynthesisUtterance(text));   // kept referenced: Chromium drops the events of a collected utterance
    const list = voices(opts.code || speechCode);
    u.voice = (onlineFailed ? null : list.find((v) => v.name === S.settings.voicePick)) || list[0] || null;
    u.lang = opts.code || speechCode;
    u.rate = (opts.rate || 1) * S.settings.rate;
    if (!list.length && voiceList.length) toast(t('ui.noVoice'));
    return (speaking = new Promise((res) => {
      let started = false;
      u.onstart = () => (started = true);
      u.onend = () => res();
      u.onerror = (e) => {
        if (e.error === 'interrupted' || e.error === 'canceled') return res();
        if (isOnline(u.voice) && !onlineFailed) {
          onlineFailed = true;
          const local = voices(u.lang).find((v) => !isOnline(v));
          if (local) { toast(t('ui.onlineVoiceFallback', { voice: local.name.replace(/^Microsoft /, '') })); return say(text, opts).then(res); }
        }
        toast(isOnline(u.voice) || onlineFailed
          ? t('ui.onlineVoicesFailed', { lang: langName() })
          : t('ui.voiceError', { error: e.error }), 14000);
        res();
      };
      // speaking straight after cancel() is sometimes dropped by Chromium
      setTimeout(() => speechSynthesis.speak(u), busy ? 80 : 0);
      setTimeout(() => {
        if (started || utterance !== u) return;
        if (isOnline(u.voice) && !onlineFailed) return u.onerror({ error: 'no start' });
        toast(t('ui.voiceNoStart'));
      }, 4000);
      setTimeout(res, 2500 + text.length * 400);   // never hang if the voice never reports the end
    }));
  }
  let utterance = null, toastTimer = 0;
  // per language: Whisper's language, the date line, the voice sample; the display name is lang.<code> in text/en.js
  const LANGS = {
    zh: { whisper: 'chinese', hello: '你好，我们开始吧。' },
    ja: { whisper: 'japanese', hello: 'こんにちは。始めましょう。' },
    nb: { whisper: 'norwegian', hello: 'Hei! Skal vi begynne?', date: 'nb-NO' },
    de: { whisper: 'german', hello: 'Hallo! Wollen wir anfangen?', date: 'de-DE' },
    es: { whisper: 'spanish', hello: '¡Hola! ¿Empezamos?', date: 'es-ES' },
    fr: { whisper: 'french', hello: 'Bonjour ! On commence ?', date: 'fr-FR' },
  };
  const langOf = (code) => LANGS[code.slice(0, 2).toLowerCase()] || LANGS.nb;
  function langName() { const k = speechCode.slice(0, 2).toLowerCase(); return t('lang.' + (LANGS[k] ? k : 'nb')); }
  function toast(msg, ms = 6000) {
    let t = document.querySelector('.toast');
    if (!t) document.body.append((t = h('div', { class: 'toast panel' })));
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), ms);
  }

  // ---------- speech in ----------
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  // Automatic checking uses offline Whisper (the default when installed) or Microsoft's online recognition (audio
  // is sent to Microsoft). Without either, the learner records and compares by ear (selfCheck).
  function canListen() {
    if (!S.settings.mic) return false;
    return S.settings.check === 'cloud' ? !!Recognition : S.settings.check === 'whisper' && hasWhisper;
  }
  function canSpeak() { return S.settings.mic && !!navigator.mediaDevices; }
  // Practice kinds Learn may mix in; the tabs offer every kind regardless. Speaking follows the microphone setting.
  const practiceKinds = ['listen', 'read'];
  function offerPractice(kind) { if (!practiceKinds.includes(kind)) practiceKinds.push(kind); }
  function practice(kind) { return kind === 'speak' ? canSpeak() : !S.settings.off.includes(kind); }
  // check (offline only): texts to score against the recording, or { texts, skip }; the answer list then has .fit (whisper.js)
  function hear(code, ms = 6000, hint = '', check = []) {
    if (S.settings.check === 'whisper') return whisperHear(code, ms, hint, check);
    return new Promise((res, rej) => {
      if (!Recognition) return rej(new Error(t('ui.noRecognition')));
      const r = new Recognition();
      r.lang = code; r.interimResults = false; r.maxAlternatives = 5; r.continuous = false;
      let done = false;
      const finish = (v, err) => { if (done) return; done = true; try { r.stop(); } catch (e) {} err ? rej(err) : res(v); };
      r.onresult = (e) => finish(Array.from(e.results[0]).map((a) => a.transcript.trim()));
      r.onerror = (e) => finish(null, new Error(e.error === 'not-allowed' ? t('ui.micBlocked') : e.error === 'network' ? t('ui.recognitionOffline') : e.error));
      r.onend = () => finish([]);
      r.start();
      setTimeout(() => finish([]), ms);
    });
  }

  // ---------- speech in, offline: Whisper on this PC (whisper.js) ----------
  // Records until the speaker stops (or ms elapses), then transcribes. Resolves [text], or [] if nothing was said.
  let whisperMod = null;
  function whisperLoad() {
    if (!whisperMod) {
      toast(t('ui.whisperLoading'), 20000);
      whisperMod = import('../whisper.js').then(async (m) => { await m.load(); toast(t('ui.whisperReady'), 2500); return m; });
      whisperMod.catch((e) => { whisperMod = null; toast(t('ui.whisperFailed', { error: e.message }), 12000); });
    }
    return whisperMod;
  }
  async function whisperHear(code, ms, hint, check) {
    const W = whisperLoad();
    const { stream, ctx } = await mic();
    const rec = new MediaRecorder(stream), chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    const an = ctx.createAnalyser(); an.fftSize = 1024;
    const src = ctx.createMediaStreamSource(stream); src.connect(an);
    const buf = new Float32Array(an.fftSize);
    await new Promise((res) => {
      const t0 = performance.now();
      let spoke = false, quietSince = 0, floor = Infinity;
      rec.onstop = res;
      rec.start();
      // loud = well above the room's own noise (quiet voices and quiet mics too); 5 s to start talking
      const tick = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        const rms = rmsOf(buf);
        floor = Math.min(floor * 1.002, Math.max(rms, 1e-4));
        const loud = rms > Math.max(0.003, floor * 3), now = performance.now();
        if (loud) { spoke = true; quietSince = 0; } else if (spoke && !quietSince) quietSince = now;
        if (now - t0 > ms || (spoke && quietSince && now - quietSince > 900) || (!spoke && now - t0 > 5000)) { clearInterval(tick); rec.stop(); }
      }, 50);
    });
    src.disconnect();
    const blob = new Blob(chunks, { type: rec.mimeType });
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    if (decoded.duration < 0.3) return [];
    const off = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
    const b = off.createBufferSource(); b.buffer = decoded; b.connect(off.destination); b.start();
    const samples = (await off.startRendering()).getChannelData(0);
    const m = await W;
    const text = await m.transcribe(samples, langOf(code).whisper, hint, check);
    lastClip = { at: Date.now(), samples };
    const alts = text ? [String(text)] : [];
    if (text?.fit) alts.fit = text.fit;
    return alts;
  }

  // ---------- practice log (opt-in): prompt, transcription, verdict and recording per attempt ----------
  // Kept in the WebView2 profile until the learner exports it, e.g. to tune the checks to a voice.
  const LOG_MAX = 300;
  let lastClip = null, logDb = null;
  function logOpen() {
    if (!logDb) logDb = new Promise((res, rej) => {
      const r = indexedDB.open('ld-practice-log', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('e', { keyPath: 'id', autoIncrement: true });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return logDb;
  }
  function logTx(mode, fn) {
    return logOpen().then((db) => new Promise((res, rej) => {
      const tx = db.transaction('e', mode), st = tx.objectStore('e'), out = fn(st);
      tx.oncomplete = () => res(out && 'result' in out ? out.result : undefined); tx.onerror = () => rej(tx.error);
    }));
  }
  function wav16(samples) {
    const b = new DataView(new ArrayBuffer(44 + samples.length * 2)), str = (o, t) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); b.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true);
    b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 16000, true); b.setUint32(28, 32000, true);
    b.setUint16(32, 2, true); b.setUint16(34, 16, true); str(36, 'data'); b.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    return new Blob([b], { type: 'audio/wav' });
  }
  // e: { kind, target, heard, ok, ... }; pitch: recordPitch's points for tone tasks. Resolves the entry's id (or null).
  async function log(e, pitch = null) {
    if (!S.settings.log) return null;
    const clip = lastClip && Date.now() - lastClip.at < 60e3 ? lastClip.samples : null;
    lastClip = null;
    const entry = { t: new Date().toISOString(), lang, check: S.settings.check, ...e };
    if (clip) entry.wav = wav16(clip);
    if (pitch) entry.pitch = pitch.map((p) => [Math.round(p.t), Math.round(p.hz * 10) / 10, Math.round(p.rms * 1e5) / 1e5]);
    try {
      const id = await logTx('readwrite', (st) => st.add(entry));
      await logTx('readwrite', (st) => { const c = st.count(); c.onsuccess = () => { if (c.result > LOG_MAX) st.openCursor().onsuccess = (ev) => { const k = ev.target.result; if (k) k.delete(); }; }; });
      return id;
    } catch (err) { return null; }
  }
  async function logUpdate(id, patch) {
    if (id == null) return;
    try { await logTx('readwrite', (st) => { const g = st.get(id); g.onsuccess = () => g.result && st.put({ ...g.result, ...patch }); }); } catch (err) {}
  }
  const blobB64 = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
  async function exportLog() {
    let all = [];
    try { all = await logTx('readonly', (st) => st.getAll()); } catch (err) {}
    if (!all.length) return toast(t('ui.logEmpty'), 6000);
    for (const e of all) if (e.wav) e.wav = await blobB64(e.wav);
    const blob = new Blob([JSON.stringify({ v: 1, app: 'LanguageDesk', entries: all })], { type: 'application/json' });
    h('a', { href: URL.createObjectURL(blob), download: `languagedesk-practice-log-${today()}.json` }).click();
    toast(t('ui.logSaved', { n: all.length }), 6000);
  }
  async function clearLog() { try { await logTx('readwrite', (st) => st.clear()); toast(t('ui.logCleared'), 3000); } catch (err) {} }

  // ---------- pitch tracking (for Mandarin tones): YIN on the microphone, offline ----------
  let micStream = null, audioCtx = null;
  async function mic() {
    if (!micStream) micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    if (!audioCtx) audioCtx = new AudioContext();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    return { stream: micStream, ctx: audioCtx };
  }
  // pure code, also run on recordings by tests/speech/offline.mjs
  // PITCH-TRACKER-START
  function rmsOf(buf) {
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }
  // Pitch of one frame by YIN, compared over a short window (16 ms): a real voice glides through its tone, and
  // over a long window that glide looks like noise. Returns [hz, aperiodicity 0..1], hz 0 when there's no pitch.
  function yin(buf, rate, win = Math.round(rate * 0.016)) {
    const top = Math.min(buf.length - win - 1, Math.floor(rate / 70) + 2), d = new Float32Array(top + 1);
    for (let tau = 1; tau <= top; tau++) {
      let sum = 0;
      for (let i = 0; i < win; i++) { const x = buf[i] - buf[i + tau]; sum += x * x; }
      d[tau] = sum;
    }
    let run = 0;
    d[0] = 1;
    for (let tau = 1; tau <= top; tau++) { run += d[tau]; d[tau] = d[tau] * tau / (run || 1); }
    const lo = Math.floor(rate / 500), hi = top - 1;
    const at = (tau) => {
      while (tau + 1 < hi && d[tau + 1] < d[tau]) tau++;
      const a = d[tau - 1], b = d[tau], c = d[tau + 1];
      const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
      return [rate / (tau + (Number.isFinite(shift) ? shift : 0)), d[tau]];
    };
    let best = lo;
    for (let tau = lo; tau < hi; tau++) {
      if (d[tau] < 0.2) return at(tau);
      if (d[tau] < d[best]) best = tau;
    }
    return d[best] < 0.45 ? at(best) : [0, 1];
  }
  // Frame by frame: loudness against the room's own noise (quiet voices and mics work too), then pitch
  class Tracker {
    constructor(rate) { this.rate = rate; this.floor = Infinity; }
    frame(buf) {
      const rms = rmsOf(buf);
      this.floor = Math.min(this.floor * 1.002, Math.max(rms, 1e-4));   // slowly forgets, so a noise dip doesn't stick
      const hz = rms > Math.max(0.0025, this.floor * 2.5) ? yin(buf, this.rate)[0] : 0;
      return { hz, rms };
    }
  }
  // PITCH-TRACKER-END
  // Tracks the pitch of the voice, calling onFrame(pointsSoFar) per frame. Timing starts at voice onset (people pause
  // after pressing Record) and stops 0.6 s after the voice ends, after `ms` of speech, or after 5 s of silence.
  // Returns [{t, hz, rms}] (hz 0 = unvoiced), t in ms from the first frame. Frames are timer-driven rather than
  // requestAnimationFrame so the rate is independent of the display and continues while the desk is covered.
  async function recordPitch(ms, onFrame) {
    const { stream, ctx } = await mic();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    src.connect(an);
    const buf = new Float32Array(an.fftSize), out = [], t0 = performance.now(), tr = new Tracker(ctx.sampleRate);
    let onset = 0, last = 0;
    await new Promise((res) => {
      const tick = setInterval(() => {
        const t = performance.now() - t0;
        an.getFloatTimeDomainData(buf);
        const { hz, rms } = tr.frame(buf);
        out.push({ t, hz, rms });
        if (hz) { if (!onset) onset = t; last = t; }
        if (onFrame) onFrame(out);
        if ((!onset && t > 5000) || (onset && (t - last > 600 || t - onset > ms))) { clearInterval(tick); res(); }
      }, 12);
    });
    src.disconnect();
    return out;
  }

  // ---------- frame ----------
  let ui = {};
  function frame({ title, native, code, theme, wallpaper, left, right, modes }) {
    speechCode = code;
    document.body.classList.add(theme);
    // ?wall= (from LanguageDesk.exe, for packs without their own wallpaper): a chosen picture, the user's wallpaper
    // (making the desk appear transparent), or empty for a plain background
    const q = new URLSearchParams(location.search);
    if (q.has('wall')) wallpaper = q.get('wall');
    if (wallpaper) document.body.style.setProperty('--wall', `url("${wallpaper}")`);
    // ?pad=: the margin around the panels in px (default 18), for a host whose other desktop panels use another
    const pad = q.has('pad') ? Math.max(0, +q.get('pad') || 0) : 18;
    const tabs = h('nav', { class: 'modes' });
    ui = {
      title: h('div', { class: 'brand' }, h('b', {}, native)),
      streak: h('div', { class: 'pill streak' }), goal: h('div', { class: 'goalring' }),
      dueBox: h('div', { class: 'pill' }), lvl: h('div', { class: 'pill level' }),
      missBox: h('button', { class: 'pill miss', hidden: true, title: t('ui.mistakes.title'), onclick: () => emit('mode', 'mistakes') }),
      clock: h('div', { class: 'clock' }), tabs,
      stage: h('section', { class: 'stage' }),
      left: h('aside', { class: 'panel left' }), right: h('aside', { class: 'panel right' }),
    };
    const gear = h('button', { class: 'ghost gear', title: t('ui.settings'), onclick: () => settingsDialog() }, '⚙');
    document.body.append(
      h('header', { class: 'top panel' }, ui.title, ui.streak, ui.goal, ui.dueBox, ui.missBox, ui.lvl, h('div', { class: 'grow' }), ui.clock, gear),
      h('main', {}, ui.left, h('div', { class: 'center panel' }, tabs, ui.stage), ui.right),
    );
    lookBack(ui.stage.parentElement);
    ui.roundBox = h('span', { class: 'roundinfo', hidden: true });
    ui.stage.parentElement.append(ui.roundBox);
    document.title = title;
    applyGlass();
    applyLook();
    // Fullscreen on a monitor with a taskbar: keep the panels out from under it (the gap still shows the wallpaper)
    const fit = () => {
      // the window fills its monitor, so its position is the monitor's origin (Chromium has no screen.left/top)
      const full = innerHeight >= screen.height - 2, sc = screen;
      const top = full ? Math.max(0, (sc.availTop || 0) - screenY) : 0, left = full ? Math.max(0, (sc.availLeft || 0) - screenX) : 0;
      const bottom = full ? Math.max(0, sc.height - sc.availHeight - top) : 0, right = full ? Math.max(0, sc.width - sc.availWidth - left) : 0;
      const z = S.settings.zoom || 1, px = (n) => `${Math.round((pad + n) / z)}px`;   // the body is zoomed, the taskbar isn't
      document.body.style.padding = `${px(top)} ${px(right)} ${px(bottom)} ${px(left)}`;
      document.body.classList.toggle('narrow', innerWidth / z < 1300);
    };
    fit(); addEventListener('resize', fit); fitLayout = fit;
    (modes || []).forEach((m) => tabs.append(h('button', { 'data-mode': m.id, title: m.hint || '', onclick: () => emit('mode', m.id) }, m.label, m.en ? h('small', {}, m.en) : '')));
    const tick = () => {
      const d = new Date();
      ui.clock.innerHTML = `<b>${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}</b><span>${native === '中文' ? `${d.getMonth() + 1}月${d.getDate()}日 星期${'日一二三四五六'[d.getDay()]}` : native === '日本語' ? `${d.getMonth() + 1}月${d.getDate()}日（${'日月火水木金土'[d.getDay()]}）` : d.toLocaleDateString(langOf(speechCode).date, { weekday: 'long', day: 'numeric', month: 'long' })}</span>`;
    };
    tick(); setInterval(tick, 1000 * 15);
    return ui;
  }
  // How much of the wallpaper shows through the panels: 0.15 = mostly wallpaper, 0.8 = nearly solid
  function applyGlass() {
    const a = S.settings.contrast ? 0.95 : S.settings.glass;
    document.body.style.setProperty('--ga', a);
    document.body.style.setProperty('--blur', `${Math.round(2 + a * 18)}px`);
  }
  // Text size zooms the whole page, so the layout keeps its proportions; below 1300 px of zoomed width the side
  // columns go under the study area as on a small screen.
  let fitLayout = () => {};
  function applyLook() {
    const z = S.settings.zoom || 1;
    document.documentElement.style.zoom = z === 1 ? '' : String(z);
    document.documentElement.style.setProperty('--zoom', z);
    document.body.classList.toggle('contrast', !!S.settings.contrast);
    applyGlass();
    fitLayout();
  }
  let mode = '';
  function setMode(id) {
    // a mistakes round takes this week's list as it stands when it starts; leaving the round ends it
    if (id === 'mistakes' && mode !== 'mistakes') { const q = mistakes(); round = { queue: q, n: q.length, right: 0, cur: null }; }
    if (id !== 'mistakes') round = null;
    mode = id;
    if (id === 'mistakes') ui.missBox.hidden = true;
    ui.tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.mode === id));
  }
  function hud({ due, levelText, levelPct }) {
    const r = dayRec(), goal = S.settings.goal, pct = Math.min(1, r.answers / goal);
    const st = streak(), rest = resting() && !goalMet(today());
    ui.streak.innerHTML = `<b>${st}</b><span>${t(st === 1 ? 'ui.streak.one' : 'ui.streak')}${rest ? ` · ${t('ui.restDay')}` : ''}</span>`;
    ui.streak.classList.toggle('rest', rest);
    ui.goal.innerHTML = `<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" class="track"/><circle cx="22" cy="22" r="18" class="fill" style="stroke-dasharray:${(pct * 113.1).toFixed(1)} 113.1"/></svg><span><b>${r.answers}</b>/${goal}</span>`;
    ui.goal.classList.toggle('met', pct >= 1);
    ui.goal.title = t('ui.goalTitle', { n: r.answers, min: Math.round(r.secs / 60) });
    ui.dueBox.innerHTML = `<b>${due}</b><span>${t('ui.due')}</span>`;
    missCount();
    ui.lvl.innerHTML = `<b>${levelText}</b><span><i style="width:${Math.round(levelPct * 100)}%"></i></span>`;
  }

  function missCount() {
    const n = mistakes().length;
    ui.missBox.hidden = !n || mode === 'mistakes';
    ui.missBox.innerHTML = `<b>${n}</b><span>${t(n === 1 ? 'ui.mistakes.one' : 'ui.mistakes')}</span>`;
  }

  // ---------- widgets: each resolves when answered; the stage is cleared by the caller ----------
  let keyHandler = null;
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('dialog')) return;
    if (keyHandler) keyHandler(e);
  });
  function keys(f) { keyHandler = f; }

  function choice(container, options, correct, { label = (o) => o, onShow } = {}) {
    return new Promise((res) => {
      const t0 = performance.now();
      const grid = h('div', { class: 'choices' });
      const btns = options.map((o, i) => h('button', { class: 'choice', onclick: () => done(i) }, h('kbd', {}, i + 1), h('span', {}, label(o))));
      grid.append(...btns);
      container.append(grid);
      let over = false;
      function done(i) {
        if (over) return; over = true;
        btns.forEach((b, j) => { b.disabled = true; b.classList.toggle('right', j === correct); b.classList.toggle('wrong', j === i && i !== correct); });
        keys(null);
        res({ ok: i === correct, picked: i, ms: performance.now() - t0 });
      }
      keys((e) => { const n = Number(e.key); if (n >= 1 && n <= options.length) { e.preventDefault(); done(n - 1); } });
      if (onShow) onShow();
    });
  }
  // A text box; check(value) returns {ok, partial?, message?}. Extra buttons can insert characters (æ ø å, tone numbers).
  function typeIn(container, { placeholder = '', check, extras = [], lang: l } = {}) {
    return new Promise((res) => {
      const t0 = performance.now();
      const input = h('input', { class: 'answer', placeholder, autocomplete: 'off', spellcheck: 'false', lang: l || null });
      const row = h('div', { class: 'typerow' }, input, h('button', { class: 'primary', onclick: () => submit() }, t('ui.check')));
      const ex = extras.length ? h('div', { class: 'extras' }, extras.map((x) => h('button', { tabindex: -1, onclick: () => { insert(x); } }, x))) : null;
      container.append(...[row, ex].filter(Boolean));
      setTimeout(() => input.focus(), 30);
      function insert(x) { const s = input.selectionStart ?? input.value.length; input.value = input.value.slice(0, s) + x + input.value.slice(input.selectionEnd ?? s); input.focus(); input.selectionStart = input.selectionEnd = s + x.length; }
      let over = false;
      function submit() {
        if (over || !input.value.trim()) return; over = true;
        const r = check(input.value.trim());
        input.disabled = true;
        input.classList.add(r.ok ? 'right' : r.partial ? 'close' : 'wrong');
        keys(null);
        res({ ...r, given: input.value.trim(), ms: performance.now() - t0 });
      }
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } });
      keys(null);
    });
  }
  // Put the shuffled pieces in order. Returns {ok, given}.
  function builder(container, pieces, { joiner = ' ' } = {}) {
    return new Promise((res) => {
      const answer = h('div', { class: 'built' }), bank = h('div', { class: 'bank' });
      const order = shuffle(pieces.map((p, i) => i));
      if (order.every((v, i) => v === i) && pieces.length > 1) order.reverse();
      const chosen = [];
      const chips = order.map((i) => h('button', { class: 'chip', onclick: () => move(i) }, pieces[i]));
      bank.append(...chips);
      const check = h('button', { class: 'primary', disabled: true, onclick: () => done() }, t('ui.check'));
      container.append(answer, bank, h('div', { class: 'row end' }, h('button', { class: 'ghost', onclick: () => { while (chosen.length) move(chosen[chosen.length - 1]); } }, t('ui.clear')), check));
      function move(i) {
        const chip = chips[order.indexOf(i)];
        const at = chosen.indexOf(i);
        if (at >= 0) { chosen.splice(at, 1); bank.append(chip); } else { chosen.push(i); answer.append(chip); }
        check.disabled = chosen.length !== pieces.length;
      }
      function done() {
        if (chosen.length !== pieces.length) return;
        keys(null);
        const given = chosen.map((i) => pieces[i]).join(joiner);
        const ok = given === pieces.join(joiner);
        answer.classList.add(ok ? 'right' : 'wrong');
        chips.forEach((c) => (c.disabled = true));
        check.disabled = true;
        res({ ok, given });
      }
      keys((e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } else if (e.key === 'Backspace' && chosen.length) move(chosen[chosen.length - 1]); });
    });
  }
  // Continue button (Enter / Space / click); resolves when pressed or after `auto` ms
  function next(container, { auto = 0, label = t('continue') } = {}) {
    return new Promise((res) => {
      let over = false;
      const b = h('button', { class: 'primary next', onclick: () => go() }, `${label} ⏎`);
      container.append(h('div', { class: 'row end' }, b));
      setTimeout(() => b.focus({ preventScroll: true }), 30);
      const go = () => { if (over) return; over = true; keys(null); res(); };
      keys((e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); go(); } });
      if (auto) setTimeout(go, auto);
    });
  }
  // Self-rating for things the desk can't check (writing on paper, understanding a sentence)
  function rate(container, labels = [t('ui.rate1'), t('ui.rate2'), t('ui.rate3'), t('ui.rate4')]) {
    return new Promise((res) => {
      const row = h('div', { class: 'rates' }, labels.map((l, i) => h('button', { class: `rate r${i + 1}`, onclick: () => go(i + 1) }, h('kbd', {}, i + 1), l)));
      container.append(row);
      let over = false;
      const go = (g) => { if (over) return; over = true; keys(null); row.querySelectorAll('button').forEach((b) => (b.disabled = true)); res(g); };
      keys((e) => { const n = Number(e.key); if (n >= 1 && n <= 4) { e.preventDefault(); go(n); } });
    });
  }
  // Record and compare: the learner records, hears the reference voice and the recording, and grades themselves.
  // The recording is held in memory only until the next card.
  // reveal(): the answer to show after recording (for "say it in …" cards).
  // Resolves { ok, partial, grade, ms } or null if the microphone can't be used.
  function selfCheck(c, text, { rate: sp = 1, reveal = null, maxMs = 8000 } = {}) {
    if (!canSpeak()) return Promise.resolve(null);
    const status = h('div', { class: 'sub' }, t('ui.recordHow'));
    const rec = h('button', { class: 'primary' }, t('ui.record'));
    const row = h('div', { class: 'row end' }, rec);
    c.append(row, status);
    const t0 = performance.now();
    return new Promise((done) => {
      let recorder = null, chunks = [], timer = 0, mine = null, revealed = false;
      const playMine = () => new Promise((res) => { const a = new Audio(mine); a.onended = a.onerror = res; a.play().catch(res); });
      const both = async () => { await say(text, { rate: sp, force: true }); await sleep(250); await playMine(); };
      const stop = () => { clearTimeout(timer); if (recorder && recorder.state === 'recording') recorder.stop(); };
      const start = async () => {
        let m;
        try { m = await mic(); } catch (e) { status.textContent = t('ui.micSkipped'); keys(null); return done(null); }
        chunks = [];
        recorder = new MediaRecorder(m.stream);
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = async () => {
          if (mine) URL.revokeObjectURL(mine);
          mine = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
          rec.textContent = t('ui.recordAgain'); rec.className = '';
          if (reveal && !revealed) { revealed = true; const node = reveal(); if (node) c.insertBefore(node, row); }
          if (!row.querySelector('.cmp')) {
            row.prepend(h('button', { class: 'cmp', onclick: () => say(text, { rate: sp, force: true }) }, t('ui.playNative')),
              h('button', { class: 'cmp', onclick: playMine }, t('ui.playMine')), h('button', { class: 'cmp', onclick: both }, t('ui.playBoth')));
            status.textContent = t('ui.compareHow');
            rate(c, [t('ui.same1'), t('ui.same2'), t('ui.same3'), t('ui.same4')]).then((g) => {
              stop(); row.querySelectorAll('button').forEach((b) => (b.disabled = true));
              done({ ok: g >= 3, partial: g === 2, grade: g, ms: performance.now() - t0 });
            });
            // rate() took over the keys: keep Space for recording again and R for both
            const rateKeys = keyHandler;
            keys((e) => { if (e.key === ' ') { e.preventDefault(); rec.click(); } else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); both(); } else rateKeys && rateKeys(e); });
          }
          await both();
        };
        recorder.start();
        rec.textContent = t('ui.stop'); rec.className = 'primary';
        status.textContent = t('ui.recording');
        timer = setTimeout(stop, maxMs);
      };
      rec.onclick = () => (recorder && recorder.state === 'recording' ? stop() : start());
      keys((e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); rec.click(); } });
    });
  }
  function speakBtn(text, opts = {}) {
    return h('button', { class: 'ghost speak', title: t('ui.hearIt'), onclick: (e) => { e.stopPropagation(); say(text, { ...opts, force: true }); } }, '🔊');
  }
  // Grade from a result: wrong = 1, right but slow or with a hint = 2, right = 3, quick and sure = 4
  function gradeOf(r, { fast = 2500, slow = 12000 } = {}) {
    if (!r.ok) return 1;
    if (r.hinted || r.partial || r.ms > slow) return 2;
    return r.ms < fast ? 4 : 3;
  }

  // ---------- panels ----------
  function heatmap(weeks = 18) {
    const box = h('div', { class: 'heat' });
    const end = new Date(today() + 'T12:00:00');
    const start = new Date(end.getTime() - ((weeks - 1) * 7 + end.getDay()) * DAY);
    for (let ms = start.getTime(); ms <= end.getTime(); ms += DAY) {
      const d = today(ms + DAY_START_HOUR * 3600e3), r = S.days[d];
      const n = r ? r.answers : 0;
      const lvl = n === 0 ? 0 : n < S.settings.goal / 2 ? 1 : n < S.settings.goal ? 2 : n < S.settings.goal * 2 ? 3 : 4;
      const rest = !goalMet(d) && resting(d);
      box.append(h('i', { class: `h${lvl}${rest ? ' rest' : ''}`, title: t(r ? 'ui.dayTitle' : 'ui.dayTitleNone', { day: d, n, min: r ? Math.round(r.secs / 60) : 0 }) + (rest ? ` · ${t('ui.restDay')}` : '') }));
    }
    return box;
  }
  // interface text (shared/text/en.js): t('key', { name }) fills in {name}; an unknown key renders as the key
  const TEXT = {};
  function text(table) { Object.assign(TEXT, table); }
  function t(key, vars = {}) { return String(TEXT[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)); }
  function section(title, ...kids) { return h('div', { class: 'sec' }, h('h3', {}, title), ...kids); }

  // the weekdays, Monday first, named in the interface language; at most REST_MAX can be on
  function restPicker() {
    const plan = new Set(restPlan()), fmt = new Intl.DateTimeFormat('en', { weekday: 'short' });
    const row = h('div', { class: 'row restdays' });
    for (const wd of [1, 2, 3, 4, 5, 6, 0]) {
      const name = fmt.format(new Date(2024, 0, wd === 0 ? 7 : wd, 12));   // 2024-01-01 was a Monday
      row.append(h('button', { class: `small${plan.has(wd) ? ' on' : ''}`, 'aria-pressed': String(plan.has(wd)), onclick: (e) => {
        if (plan.has(wd)) plan.delete(wd); else if (plan.size < REST_MAX) plan.add(wd); else return;
        e.currentTarget.classList.toggle('on', plan.has(wd)); e.currentTarget.setAttribute('aria-pressed', String(plan.has(wd)));
        setRestPlan([...plan]);
      } }, name));
    }
    return row;
  }

  function settingsDialog() {
    const st = S.settings;
    const vs = voices(speechCode);
    const d = h('dialog', { class: 'settings' },
      h('h2', {}, t('ui.settings')),
      h('label', {}, t('ui.set.goal'), h('input', { type: 'number', min: 5, max: 300, value: st.goal, onchange: (e) => (st.goal = +e.target.value || 30) })),
      h('label', {}, t('ui.set.newPerDay'), h('input', { type: 'number', min: 0, max: 40, value: st.newPerDay, onchange: (e) => (st.newPerDay = +e.target.value) })),
      h('label', {}, t('ui.set.reviewsPerDay'), h('input', { type: 'number', min: 0, max: 2000, step: 10, value: st.reviewsPerDay, onchange: (e) => (st.reviewsPerDay = Math.max(0, +e.target.value || 0)) })),
      h('label', {}, t('ui.set.round'), h('select', { onchange: (e) => { st.round = e.target.value; sess = newSess(); roundInfo(); } },
        ROUNDS.map((r) => h('option', { value: r, selected: (st.round || '') === r }, r ? t(r[0] === 'c' ? 'ui.set.roundCards' : 'ui.set.roundMin', { n: r.slice(1) }) : t('ui.set.roundOff'))))),
      h('label', {}, t('ui.set.sound'), h('input', { type: 'checkbox', checked: st.sound, onchange: (e) => (st.sound = e.target.checked) })),
      h('h3', {}, t('ui.set.rest')),
      restPicker(),
      h('label', {}, t('ui.set.offToday'), h('input', { type: 'checkbox', checked: !!S.notes.daysOff?.[today()], disabled: goalMet(today()),
        onchange: (e) => dayOff(today(), e.target.checked) })),
      h('label', {}, t('ui.set.offTomorrow'), h('input', { type: 'checkbox', checked: !!S.notes.daysOff?.[today(Date.now() + DAY)],
        onchange: (e) => dayOff(today(Date.now() + DAY), e.target.checked) })),
      h('p', { class: 'dim' }, t('ui.set.restNote', { n: REST_MAX })),
      h('h3', {}, t('ui.set.practice')),
      h('label', {}, t('ui.set.mic'), h('input', { type: 'checkbox', checked: st.mic, onchange: (e) => (st.mic = e.target.checked) })),
      ...practiceKinds.map((k) => h('label', {}, t(`ui.set.practice.${k}`), h('input', { type: 'checkbox', checked: !st.off.includes(k),
        onchange: (e) => (st.off = e.target.checked ? st.off.filter((x) => x !== k) : [...st.off, k]) }))),
      h('p', { class: 'dim' }, t('ui.set.practiceNote')),
      h('label', {}, t('ui.set.check'), h('select', { onchange: (e) => { st.check = e.target.value; if (st.check === 'whisper') whisperLoad(); } },
        h('option', { value: 'self', selected: st.check !== 'cloud' && st.check !== 'whisper' }, t('ui.set.checkSelf')),
        hasWhisper ? h('option', { value: 'whisper', selected: st.check === 'whisper' }, t('ui.set.checkWhisper')) : '',
        h('option', { value: 'cloud', selected: st.check === 'cloud' }, t('ui.set.checkCloud')))),
      h('label', {}, t('ui.set.glass'), h('input', { type: 'range', min: 0.15, max: 0.8, step: 0.05, value: 0.95 - st.glass,
        oninput: (e) => { st.glass = Math.round((0.95 - +e.target.value) * 100) / 100; applyGlass(); save(); } })),
      h('label', {}, t('ui.set.zoom'), h('select', { onchange: (e) => { st.zoom = +e.target.value; applyLook(); save(); } },
        [1, 1.15, 1.3, 1.5].map((z) => h('option', { value: z, selected: (st.zoom || 1) === z }, `${Math.round(z * 100)}%`)))),
      h('label', {}, t('ui.set.contrast'), h('input', { type: 'checkbox', checked: st.contrast, onchange: (e) => { st.contrast = e.target.checked; applyLook(); save(); } })),
      h('label', {}, t('ui.set.rate'), h('input', { type: 'range', min: 0.6, max: 1.3, step: 0.05, value: st.rate, onchange: (e) => (st.rate = +e.target.value) })),
      h('label', {}, t('ui.set.voice'), h('select', { onchange: (e) => { st.voicePick = e.target.value; say(langOf(speechCode).hello, { force: true }); } },
        vs.length ? vs.map((v) => h('option', { value: v.name, selected: v.name === (st.voicePick || vs[0].name) }, v.name.replace(/^Microsoft /, ''))) : h('option', {}, t('ui.set.noVoice')))),
      h('p', { class: 'dim' }, t('ui.set.voiceNote')),
      h('div', { class: 'row' },
        h('button', { onclick: () => exportProgress() }, t('ui.set.backup')),
        h('label', { class: 'filebtn' }, t('ui.set.restore'), h('input', { type: 'file', accept: '.json', onchange: (e) => e.target.files[0] && importProgress(e.target.files[0]) })),
        h('button', { onclick: () => exportCSV() }, t('ui.set.csv'))),
      // no system dialogs on the desktop: a second click within 6 seconds confirms
      h('div', { class: 'row' }, h('button', { class: 'ghost danger', onclick: (e) => {
        const b = e.currentTarget;
        if (b.dataset.armed) return resetProgress();
        b.dataset.armed = '1'; b.textContent = t('ui.set.resetSure', { lang: langName() });
        setTimeout(() => { delete b.dataset.armed; b.textContent = t('ui.set.reset', { lang: langName() }); }, 6000);
      } }, t('ui.set.reset', { lang: langName() }))),
      h('label', {}, t('ui.set.log'), h('input', { type: 'checkbox', checked: st.log, onchange: (e) => (st.log = e.target.checked) })),
      h('p', { class: 'dim' }, t('ui.set.logNote')),
      h('div', { class: 'row' },
        h('button', { onclick: () => exportLog() }, t('ui.set.saveLog')),
        h('button', { class: 'ghost', onclick: () => clearLog() }, t('ui.set.clearLog'))),
      h('div', { class: 'row end' }, h('button', { class: 'primary', onclick: () => { save(); d.close(); d.remove(); emit('progress'); } }, t('ui.done'))),
    );
    document.body.append(d);
    d.showModal();
  }

  return {
    h, $, shuffle, pick, sleep, data, strokes, strokesFor, dataReady, get DATA() { return DATA; },
    load, save, get S() { return S; }, today, dayRec, streak, resting, answered, active, roundBreak, get round() { return sess; },
    grade, newRule, card, isDue, level, dueCards, newToday, retrievability, DAY,
    on, emit, say, voices, hear, canListen, canSpeak, offerPractice, practice, selfCheck, mic, recordPitch, log, logUpdate,
    frame, setMode, hud, keys, choice, typeIn, builder, next, rate, speakBtn, gradeOf,
    heatmap, section, settingsDialog, mistakes, nextMistake, roundDone, text, t, langName, get ui() { return ui; },
  };
})();
