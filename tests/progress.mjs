// Saved progress names words by the word, the desks use places in the word list (core.js: toPositions, stored).
// Checks on each desk, in a headless browser on a scratch profile:
//   1. progress saved by 0.3.7 and older (places) loads onto the same words, and is saved again by word
//   2. progress saved by word loads onto each word's place in this word list, wherever that is
//   3. progress for a word this list doesn't have is kept as it was
//   4. a backup from 0.3.7 restores the same way
//   5. the spreadsheet export has a row per card with the word and its meaning
//   6. starting one language over clears its progress, keeps its settings and leaves the other languages alone
//   node tests/progress.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browser, check as report, failed, sleep } from './browser.mjs';

const B = await browser({ width: 1920, height: 1080 });
const { send, ev, errors } = B, prof = B.prof;
const open = (lang) => B.desk(lang);
// progress is put in place from a blank page: an open desk saves its own on the way out and would overwrite it
writeFileSync(join(prof, 'blank.html'), '<!doctype html><title>blank</title>');
const put = async (lang, obj) => {
  await send('Page.navigate', { url: `file://${prof}/blank.html` }); await sleep(400);
  await ev(`localStorage.setItem('ld-${lang}', ${JSON.stringify(JSON.stringify(obj))}); true`);
};
const card = (n) => ({ s: n, d: 5, reps: n, lapses: 0, step: -1, last: 1, due: 9e15, first: 1 });
const check = (lang, what, ok, info) => report(`${lang}: ${what}`, ok, info);

for (const lang of ['zh', 'no', 'de', 'es', 'fr', 'ja']) {
  await open(lang);
  // word keys as core.js makes them, and a few places spread over the list
  const W = await ev(`LD.DATA.words.map((w) => w.w != null ? w.w : w.s + '|' + (w.p != null ? w.p : w.r))`);
  const at = [3, 40, 777, W.length - 2], [a, b, c, d] = at, day = '2026-12-01';
  // 1. old-style progress (places)
  const v1 = { v: 1, days: {}, created: 1, settings: { sound: false },
    cards: { [`w:${a}:listen`]: card(1), [`w:${a}:recall`]: card(2), [`w:${d}:listen`]: card(3), 'g:x': card(4) },
    notes: { gaps: { [b]: 5 }, checked: { [c]: 6 }, queue: [b], wod: { [day]: c }, next: a + 1, start: null } };
  await put(lang, v1);
  await open(lang);
  const mem = await ev('JSON.parse(JSON.stringify({ cards: Object.keys(LD.S.cards).sort(), notes: LD.S.notes }))');
  check(lang, 'old progress loads onto the same places', [`w:${a}:listen`, `w:${a}:recall`, `w:${d}:listen`, 'g:x'].every((k) => mem.cards.includes(k))
    && mem.notes.gaps[b] === 5 && mem.notes.checked[c] === 6 && mem.notes.queue[0] === b && mem.notes.wod[day] === c, mem);
  await ev('LD.save(); new Promise((r) => setTimeout(r, 400))');
  const st = JSON.parse(await ev(`localStorage.getItem('ld-${lang}')`));
  check(lang, 'saved again by word', st.v === 2 && st.cards[`w:${W[a]}:listen`]?.s === 1 && st.cards[`w:${W[a]}:recall`]?.s === 2
    && st.cards[`w:${W[d]}:listen`]?.s === 3 && st.cards['g:x']?.s === 4 && st.notes.gaps[W[b]] === 5 && st.notes.checked[W[c]] === 6
    && st.notes.queue[0] === W[b] && st.notes.wod[day] === W[c] && st.notes.next === undefined, st);

  // 2 and 3. progress by word, as a newer word list would see it: words given at other places, and one it lacks
  const v2 = { v: 2, days: {}, created: 1, settings: { sound: false },
    cards: { [`w:${W[c]}:recall`]: card(7), [`w:${W[b]}:listen`]: card(8), 'w:no-such-word:recall': card(9) },
    notes: { gaps: { [W[a]]: 10, 'no-such-word': 11 }, checked: {}, queue: [W[d], 'no-such-word'], wod: { [day]: W[b] } } };
  await put(lang, v2);
  await open(lang);
  const mem2 = await ev('JSON.parse(JSON.stringify({ cards: LD.S.cards, notes: LD.S.notes }))');
  check(lang, 'progress by word lands on each word\'s place', mem2.cards[`w:${c}:recall`]?.s === 7 && mem2.cards[`w:${b}:listen`]?.s === 8
    && mem2.notes.gaps[a] === 10 && Object.keys(mem2.notes.gaps).length === 1 && mem2.notes.queue.length === 1 && mem2.notes.queue[0] === d
    && !Object.keys(mem2.cards).some((k) => k.includes('no-such-word')), mem2);
  await ev('LD.save(); new Promise((r) => setTimeout(r, 400))');
  const st2 = JSON.parse(await ev(`localStorage.getItem('ld-${lang}')`));
  check(lang, 'a word the list lacks keeps its progress', st2.cards['w:no-such-word:recall']?.s === 9 && st2.cards[`w:${W[c]}:recall`]?.s === 7, st2.cards);

  // 4. restoring an 0.3.7 backup
  await ev(`(() => {
    document.querySelector('button[title="Settings"]').click();
    const input = document.querySelector('dialog.settings input[type=file]'), dt = new DataTransfer();
    dt.items.add(new File([${JSON.stringify(JSON.stringify(v1))}], 'backup.json'));
    input.files = dt.files; input.dispatchEvent(new Event('change'));
    return true; })()`);
  await sleep(1500);
  for (let i = 0; i < 300; i++) { await sleep(100); if (await ev('typeof LD === "object" && !!(LD.DATA && LD.S && document.querySelector(".stage .card"))').catch(() => false)) break; }
  await sleep(500);
  const mem3 = await ev('Object.keys(LD.S.cards).sort()');
  check(lang, 'an old backup restores onto the same places', [`w:${a}:listen`, `w:${a}:recall`, `w:${d}:listen`, 'g:x'].every((k) => mem3.includes(k)) && mem3.length === 4, mem3);
  await put(lang, null);
}
// 5 and 6, on German with Spanish progress beside it
const es = { v: 2, days: {}, created: 1, settings: { sound: false }, cards: { 'w:casa:recall': card(5) }, notes: {} };
const de = { v: 2, days: { '2026-12-01': { answers: 9, right: 7, new: 2, secs: 60 } }, created: 1, settings: { sound: false, goal: 55 },
  cards: { 'w:Haus:recall': card(3), 'w:gehen:listen': card(2) }, notes: {} };
await put('es', es); await put('de', de);
await open('de');
const csv = await ev(`new Promise((res) => {
  setTimeout(() => res(''), 5000);
  URL.createObjectURL = (blob) => { blob.text().then(res); return 'blob:x'; };
  document.querySelector('button[title="Settings"]').click();
  [...document.querySelectorAll('dialog.settings button')].find((b) => b.textContent === LD.t('ui.set.csv')).click();
})`);
const lines = csv.replace(/^\ufeff/, '').trim().split(/\r\n/);
check('de', 'the spreadsheet has a header and a row per card', lines.length === 3 && lines[0].startsWith('item,') && lines.some((l) => l.startsWith('Haus,') && l.includes(',recall,')), lines);
await ev(`(() => { const b = document.querySelector('dialog.settings button.danger'); b.click(); b.click(); return true; })()`);
for (let i = 0; i < 300; i++) { await sleep(100); if (await ev('typeof LD === "object" && !!(LD.DATA && LD.S && document.querySelector(".stage .card"))').catch(() => false)) break; }
await sleep(600);
const after = await ev(`JSON.stringify({ cards: Object.keys(LD.S.cards).length, days: Object.keys(LD.S.days).length, goal: LD.S.settings.goal, es: JSON.parse(localStorage.getItem('ld-es')) })`).then(JSON.parse);
check('de', 'starting over clears the progress and keeps the settings', after.cards === 0 && after.days <= 1 && after.goal === 55, after);
check('es', 'starting German over leaves Spanish as it was', after.es.cards['w:casa:recall']?.s === 5, after.es);
await put('de', null); await put('es', null);

check('all', 'no errors on the pages', errors.length === 0, errors);
await B.close();
process.exit(failed() ? 1 : 0);
