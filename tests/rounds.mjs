// Rounds (shared/core.js roundBreak), in a headless browser on a scratch profile, on the Spanish and Chinese desks:
//   1. with no round length set, study goes on without a break
//   2. a round of 10 answers ends after the 10th with its numbers; "One more round" starts the next one
//   3. "Done for now" shows a resting card, and its button starts a new round
//   4. a round in minutes ends once that much study time has passed
//   node tests/rounds.mjs
import { browser, check, failed, sleep } from './browser.mjs';

const B = await browser({ width: 1600, height: 1000, seed: 5 });
const { ev, errors } = B;
// answers whatever card is up, rightly where the card offers a choice it can tell, and moves on
async function step() {
  await ev(`(() => {
    const st = document.querySelector('.stage:not(.lookback)');
    const ch = st.querySelector('button.choice:not([disabled]), .rates button:not([disabled])');
    if (ch) { ch.click(); return 1; }
    const inp = st.querySelector('input:not([disabled])');
    if (inp) { inp.value = 'x'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return 2; }
    st.querySelector('button.next, button.primary')?.click(); return 3;
  })()`);
  await sleep(120);
  await ev(`(() => { const n = document.querySelector('.stage:not(.lookback) .card:not(.rounddone) button.next'); n?.click(); return 1; })()`);
  await sleep(150);
}
const doneCard = () => ev(`document.querySelector('.stage .rounddone')?.textContent || ''`);

for (const lang of ['es', 'zh']) {
  await B.desk(lang);
  await ev(`LD.S.settings.sound = false; LD.S.settings.mic = false; LD.S.notes.welcome = 0; LD.save(); true`);
  await B.desk(lang);
  let answers = 0;
  for (let i = 0; i < 40 && answers < 12; i++) { await step(); answers = await ev('LD.dayRec().answers'); if (await doneCard()) break; }
  check(`${lang}: no rounds by default`, answers >= 12 && !(await doneCard()) && await ev(`document.querySelector('.roundinfo').hidden`), answers);
  await ev(`LD.S.settings.round = 'c10'; LD.save(); true`);
  await B.desk(lang);
  const start = await ev('LD.dayRec().answers');
  for (let i = 0; i < 80 && !(await doneCard()); i++) await step();
  const done = await doneCard(), n = (await ev('LD.dayRec().answers')) - start;
  check(`${lang}: a round of 10 answers ends after the 10th, with its numbers`, n === 10 && /10 answers · \d+% right · \d+ min/.test(done), { n, done });
  const info = await ev(`document.querySelector('.roundinfo').textContent`);
  check(`${lang}: the counter shows the round`, /Round: 10 \/ 10/.test(info), info);
  await ev(`document.querySelector('.rounddone button.next').click(); true`); await sleep(400);
  check(`${lang}: one more round starts a new one`, !(await doneCard()) && /Round: 0 \/ 10/.test(await ev(`document.querySelector('.roundinfo').textContent`)));
  for (let i = 0; i < 80 && !(await doneCard()); i++) await step();
  await ev(`document.querySelector('.rounddone button.ghost').click(); true`); await sleep(200);
  const rest = await doneCard();
  check(`${lang}: done for now shows a resting card`, /The desk waits here/.test(rest), rest);
  await ev(`document.querySelector('.rounddone button.next').click(); true`); await sleep(400);
  check(`${lang}: its button starts a new round`, !(await doneCard()));
}
// minutes: five minutes of study time, set directly, end the round at the next card
await B.desk('es');
await ev(`LD.S.settings.round = 'm5'; LD.save(); true`);
await B.desk('es');
for (let i = 0; i < 3; i++) await step();
const before = await ev(`document.querySelector('.roundinfo').textContent`);
await ev(`LD.round.secs = 300; true`);
for (let i = 0; i < 6 && !(await doneCard()); i++) await step();
check('a round in minutes counts minutes and ends when they are up', /Round: 0 \/ 5 min/.test(before) && /\d+ answers · \d+% right · 5 min/.test(await doneCard()), { before, done: await doneCard() });
check('no errors on the page', errors.length === 0, errors);
await B.close();
process.exit(failed() ? 1 : 0);
