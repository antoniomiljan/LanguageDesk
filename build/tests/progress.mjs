// Saved progress names words by the word, the desks use places in the word list (core.js: toPositions, stored).
// Checks on each desk, in a headless browser on a scratch profile:
//   1. progress saved by 0.3.7 and older (places) loads onto the same words, and is saved again by word
//   2. progress saved by word loads onto each word's place in this word list, wherever that is
//   3. progress for a word this list doesn't have is kept as it was
//   4. a backup from 0.3.7 restores the same way
//   node build/tests/progress.mjs [scratch]
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '../../LanguageDesk/app');
const scratch = process.argv[2] || '/tmp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prof = mkdtempSync(join(scratch, 'prof-'));
const chrome = spawn('chromium', ['--headless=new', `--user-data-dir=${prof}`, '--remote-debugging-port=0', '--no-first-run',
  '--allow-file-access-from-files', '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
let port;
for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const waiting = new Map(), errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
};
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => {
  const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text);
  return d.result.result.value;
};
await send('Runtime.enable'); await send('Page.enable');
const open = async (lang) => {
  await send('Page.navigate', { url: `file://${app}/${lang}.html` });
  await sleep(300);
  for (let i = 0; i < 300; i++) { await sleep(100); if (await ev('!!(window.LD && LD.DATA && LD.S && document.querySelector(".stage .card"))').catch(() => false)) break; }
  await sleep(500);
};
// progress is put in place from a blank page: an open desk saves its own on the way out and would overwrite it
writeFileSync(join(prof, 'blank.html'), '<!doctype html><title>blank</title>');
const put = async (lang, obj) => {
  await send('Page.navigate', { url: `file://${prof}/blank.html` }); await sleep(400);
  await ev(`localStorage.setItem('ld-${lang}', ${JSON.stringify(JSON.stringify(obj))}); true`);
};
const card = (n) => ({ s: n, d: 5, reps: n, lapses: 0, step: -1, last: 1, due: 9e15, first: 1 });
let failed = 0;
const check = (lang, what, ok, info) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${lang}: ${what}${ok ? '' : '  ' + JSON.stringify(info)}`); if (!ok) failed++; };

for (const lang of ['zh', 'no', 'de', 'ja']) {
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
  for (let i = 0; i < 300; i++) { await sleep(100); if (await ev('!!(window.LD && LD.DATA && LD.S && document.querySelector(".stage .card"))').catch(() => false)) break; }
  await sleep(500);
  const mem3 = await ev('Object.keys(LD.S.cards).sort()');
  check(lang, 'an old backup restores onto the same places', [`w:${a}:listen`, `w:${a}:recall`, `w:${d}:listen`, 'g:x'].every((k) => mem3.includes(k)) && mem3.length === 4, mem3);
  await put(lang, null);
}
check('all', 'no errors on the pages', errors.length === 0, errors);
ws.close(); chrome.kill(); await sleep(300); rmSync(prof, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
