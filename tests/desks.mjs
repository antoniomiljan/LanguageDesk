// Each desk (de, no, zh, ja), fresh, clicked through in a headless browser: ~45 study steps, every top tab with a few
// steps each, look back, every left-panel tab and the settings dialog. Fails on an error on the page, a "Something went wrong"
// card, or text that shows a raw key (desk.newWord), an unfilled {placeholder}, undefined, NaN or null.
// The German Forms tab is also picked 40 times on the fresh desk (it once had no word to ask about).
//   node tests/desks.mjs [de no es fr zh ja]      SEED=<n> other random picks (default 1)     SHOTS=<folder> screenshots
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { browser, check, failed, sleep } from './browser.mjs';

const langs = process.argv.slice(2).length ? process.argv.slice(2) : ['de', 'no', 'es', 'fr', 'zh', 'ja'];
const B = await browser({ seed: +(process.env.SEED || 1) });
const { ev, send, errors } = B;
const shot = async (name) => {
  if (!process.env.SHOTS) return;
  const d = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(process.env.SHOTS, name), Buffer.from(d.result.data, 'base64'));
};
const KEY = /\b(ui|desk|levels|cefr|hsk|jlpt|lang|de|no|zh|ja)\.[a-zA-Z][a-zA-Z0-9.]*\b/g;
const bad = new Map();
const scan = async (where) => {
  const text = await ev(`[document.body.innerText, ...[...document.querySelectorAll('[title],[placeholder]')].map((e) => (e.title || '') + ' ' + (e.placeholder || ''))].join('\\n')`) || '';
  for (const m of text.matchAll(KEY)) if (!/\.(com|no|de|jp|cn|org)\b/.test(m[0]) && !/^(de|no|zh|ja)\.(html|js)$/.test(m[0])) bad.set(m[0], where);
  for (const m of text.matchAll(/\{[a-z]+\}/gi)) bad.set(m[0], where);
  // "null" is also Norwegian for zero
  const u = text.match(where.startsWith('no ') ? /.{0,30}\b(undefined|NaN)\b.{0,30}/ : /.{0,30}\b(undefined|NaN|null)\b.{0,30}/);
  if (u) bad.set(u[0], where);
  if (/Something went wrong/.test(text)) bad.set('Something went wrong', where);
};
// one answer on the stage: a choice, a typed answer, Next, a rating, a piece of a sentence to build
const step = `(() => {
  const b = [...document.querySelectorAll('.stage button.next, .stage button.choice:not([disabled]), .stage .rates button:not([disabled]), .stage .bank .chip')].filter((x) => x.offsetParent);
  const inp = document.querySelector('.stage input.answer:not([disabled])');
  if (inp) { inp.value = 'xyz'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return 'typed'; }
  if (b.length) { b[0].click(); return 'click'; }
  const any = [...document.querySelectorAll('.stage button:not([disabled])')].filter((x) => x.offsetParent && !/speak|cmp/.test(x.className));
  if (any.length) { any[any.length - 1].click(); return 'other'; }
  return 'none';
})()`;

for (const lang of langs) {
  const before = errors.length, badBefore = bad.size;
  await B.desk(lang);
  await ev('LD.S.settings.sound = false; true');
  await scan(`${lang} start`); await shot(`${lang}-0.png`);
  for (let k = 0; k < 45; k++) { const r = await ev(step); await sleep(r === 'typed' ? 300 : 250); await scan(`${lang} study step ${k}`); }
  await shot(`${lang}-1.png`);
  // look back: the Back button shows the last card on its own, Enter returns
  const lb = await ev(`(() => { const b = document.querySelector('.lookbtn'); if (!b || b.hidden) return 'no button'; b.click();
    const v = document.querySelector('.lookback'); return v.hidden || !v.querySelector('.card') ? 'not shown' : 'ok'; })()`);
  await scan(`${lang} look back`);
  await ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); true`); await sleep(200);
  check(`${lang}: look back shows the last card and returns`, lb === 'ok' && await ev(`document.querySelector('.lookback').hidden`), lb);
  const modes = await ev(`[...document.querySelectorAll('nav.modes button')].map((b) => b.dataset.mode)`);
  for (const m of modes) {
    await ev(`document.querySelector('nav.modes button[data-mode="${m}"]').click()`); await sleep(500);
    await scan(`${lang} tab ${m}`);
    for (let k = 0; k < 6; k++) { await ev(step); await sleep(300); await scan(`${lang} tab ${m} step ${k}`); }
  }
  const sub = await ev(`document.querySelectorAll('.subtabs button').length`);
  for (let i = 0; i < sub; i++) { await ev(`document.querySelectorAll('.subtabs button')[${i}].click(); document.querySelectorAll('.left details').forEach((d) => (d.open = true))`); await sleep(300); await scan(`${lang} left tab ${i}`); }
  await shot(`${lang}-2.png`);
  await ev(`document.querySelector('header button.gear').click()`); await sleep(300); await scan(`${lang} settings`); await shot(`${lang}-3.png`);
  await ev(`document.querySelector('dialog.settings button.primary').click()`); await sleep(200);
  check(`${lang}: clicked through ${modes.length} tabs and ${sub} left tabs with no errors`, errors.length === before, errors.slice(before));
  check(`${lang}: no raw keys, placeholders, undefined or "Something went wrong" on screen`, bad.size === badBefore, [...bad].slice(badBefore));
  if (['de', 'no', 'es', 'fr'].includes(lang)) {
    await ev(`localStorage.removeItem('ld-${lang}'); true`);
    await B.desk(lang);
    let wrong = 0;
    for (let k = 0; k < 40; k++) {
      await ev(`document.querySelector('nav.modes button[data-mode="forms"]').click()`); await sleep(250);
      if (/Something went wrong/.test(await ev(`document.querySelector('.stage').innerText`))) wrong++;
    }
    check(`${lang}: the Forms tab on a fresh desk, 40 picks, always a card`, wrong === 0, { wrong });
  }
  await ev(`localStorage.clear(); true`);
}
await B.close();
process.exit(failed() ? 1 : 0);
