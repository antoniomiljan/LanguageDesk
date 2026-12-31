// German gender hints (de/desk.js ENDING_RULES), on the word list in a headless browser:
//   1. each ending rule is as sure as it says, counted over the nouns of the word list with the most specific rule
//      first: always 98%, mostly 85%, often 70%
//   2. the der/die/das card names the ending after the answer, and calls a noun that breaks a sure rule an exception
//   node tests/gender.mjs
import { browser, check, failed, sleep } from './browser.mjs';

const B = await browser({ width: 1600, height: 1000, seed: 3 });
const { ev, errors } = B;
await B.desk('de');
const rules = await ev(`(() => {
  const nouns = LD.DATA.words.filter((w) => w.pos === 'noun' && 'mfn'.includes(w.g || 'x')), out = {};
  for (const w of nouns) { const r = DE.endingRule(w.w); if (!r) continue; const o = out[r[0]] ??= { n: 0, ok: 0, how: r[3] }; o.n++; if (w.g === r[2]) o.ok++; }
  return { rules: DE.ENDING_RULES.length, out };
})()`);
const need = { always: 0.98, mostly: 0.85, often: 0.7 };
const weak = Object.entries(rules.out || {}).filter(([, o]) => o.ok / o.n < need[o.how]).map(([e, o]) => `${e} ${o.how} ${o.ok}/${o.n}`);
check('every ending rule is as sure as it says on the word list', rules.out && !weak.length, weak.length ? weak : Object.keys(rules.out || {}).length + ' rules');
const ex = await ev(`['Zeitung', 'Mädchen', 'Kuchen', 'Lehrling', 'Lampe', 'Junge', 'Computer'].map((w) => (DE.endingRule(w) || ['none'])[0]).join(' ')`);
check('endings are matched most specific first', ex === '-ung -chen none -ling -e -e -er', ex);
const hints = await ev(`[['Zeitung', 'f'], ['Junge', 'm'], ['Computer', 'm'], ['Mutter', 'f'], ['Kuchen', 'm']].map(([w, g]) => DE.genderHint({ w, g }).replace(/<[^>]+>/g, ''))`);
check('hints: a sure rule, an exception to one, a rule that is only often right (and silent when broken), no rule',
  hints[0] === 'Nouns in -ung are always die.' && hints[1] === 'An exception: nouns in -e are almost always die.' && hints[2] === 'Nouns in -er are often der.' && hints[3] === '' && hints[4] === '', hints);

// the card: the Forms tab until a der/die/das card comes up
await ev(`LD.S.settings.sound = false; document.querySelector('nav.modes [data-mode=forms]').click(); true`);
let seen = 0, hint = '', last = '';
for (let i = 0; i < 60 && !hint; i++) {
  await sleep(150);
  const kind = await ev(`document.querySelector('.stage .kind')?.textContent || ''`);
  if (/der, die or das/.test(kind)) {
    seen++;
    const fb = await ev(`(() => { [...document.querySelectorAll('.stage button.choice')][0].click(); return new Promise((r) => setTimeout(() => r(document.querySelector('.stage .feedback')?.textContent || ''), 150)); })()`);
    if (/Nouns in -\S+ are (always|almost always|often) (der|die|das)\./.test(fb) && !/exception/.test(fb)) hint ||= fb;
    last = fb; if (seen > 30) break;
  } else if (await ev(`!!document.querySelector('.stage button.choice:not([disabled])')`)) await ev(`document.querySelector('.stage button.choice').click(); true`);
  else if (await ev(`!!document.querySelector('.stage input:not([disabled])')`)) await ev(`(() => { const i = document.querySelector('.stage input'); i.value = 'x'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true; })()`);
  await sleep(100);
  await ev(`document.querySelector('.stage button.next')?.click(); true`);
}
check('the der/die/das card names the ending after the answer', !!hint, { seen, hint, last });
check('no errors on the page', errors.length === 0, errors);
await B.close();
process.exit(failed() ? 1 : 0);
