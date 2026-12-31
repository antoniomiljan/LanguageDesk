// The der/die/das panel on the German desk, in a headless browser on a scratch profile:
//   1. answers in the der/die/das card and typed nouns with an article are counted by the noun's gender, the
//      last 40 of each
//   2. the right panel shows each gender's share right once there are a few answers, and names the gender most
//      missed when it stands out
//   node tests/articles.mjs
import { browser, check, failed, sleep } from './browser.mjs';

const B = await browser({ width: 1600, height: 1000, seed: 4 });
const { ev, errors } = B;
await B.desk('de');
await ev('LD.S.settings.sound = false; true');
check('no panel before any article answer', !(await ev(`!!document.querySelector('.artstat')`)));
// the der/die/das card, from the Forms tab
await ev(`document.querySelector('nav.modes [data-mode=forms]').click(); true`);
let got = null;
for (let i = 0; i < 80 && !got; i++) {
  await sleep(150);
  if (/der, die or das/.test(await ev(`document.querySelector('.stage .kind')?.textContent || ''`))) {
    const before = await ev(`JSON.stringify(LD.S.notes.articles || {})`);
    await ev(`document.querySelectorAll('.stage button.choice')[1].click(); true`); await sleep(150);
    got = { before: JSON.parse(before), after: await ev(`LD.S.notes.articles`), g: await ev(`document.querySelector('.stage .feedback b').textContent.split(' ')[0]`) };
  } else if (await ev(`!!document.querySelector('.stage button.choice:not([disabled])')`)) await ev(`document.querySelector('.stage button.choice').click(); true`);
  else if (await ev(`!!document.querySelector('.stage input:not([disabled])')`)) await ev(`(() => { const i = document.querySelector('.stage input'); i.value = 'x'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true; })()`);
  await sleep(80);
  if (!got) await ev(`document.querySelector('.stage button.next')?.click(); true`);
}
const g = got && { der: 'm', die: 'f', das: 'n' }[got.g];
check('a der/die/das card answer is counted under the noun\'s gender (picked die)', !!got && (got.after[g] || '').length === (got.before[g] || '').length + 1
  && (got.after[g] || '').endsWith(g === 'f' ? '1' : '0'), got);
// typed nouns, through the German desk's answer check
const typed = await ev(`(() => {
  LD.S.notes.articles = {};
  const tisch = LD.DATA.words.find((w) => w.w === 'Tisch' && w.pos === 'noun');
  const a = DE.checkWord('der Tisch', tisch), b = DE.checkWord('das Tisch', tisch), c = DE.checkWord('Tisch', tisch);
  return { a: a.ok, b: b.partial, log: LD.S.notes.articles.m };
})()`);
check('a typed noun counts when an article is typed: right, wrong, and not at all without one', typed.a && typed.b && typed.log === '10', typed);
// many answers: das nouns mostly wrong, the others right
await ev(`(() => { for (let i = 0; i < 45; i++) { DE.articleAnswer('m', true); DE.articleAnswer('f', i % 10 !== 0); DE.articleAnswer('n', i % 2 === 0); } DE.articleAnswer('p', false); return true; })()`);
const log = await ev(`LD.S.notes.articles`);
check('the last 40 of each gender are kept, plurals not counted', log.m.length === 40 && log.f.length === 40 && log.n.length === 40 && !log.p, log);
await ev(`LD.save(); location.reload(); true`); await sleep(2500);
const panel = await ev(`(() => { const rows = [...document.querySelectorAll('.artstat')]; return { rows: rows.map((r) => r.textContent), weak: document.querySelector('.artstat.weak')?.textContent, note: rows[0]?.parentElement.querySelector('p')?.textContent }; })()`);
check('the panel shows der, die and das with the share right, and names das as most missed',
  panel.rows.length === 3 && /^der.*100%$/.test(panel.rows[0]) && /^das.*50%$/.test(panel.rows[2]) && /^das/.test(panel.weak || '') && /on das nouns/.test(panel.note || ''), panel);
check('no errors on the page', errors.length === 0, errors);
await B.close();
process.exit(failed() ? 1 : 0);
