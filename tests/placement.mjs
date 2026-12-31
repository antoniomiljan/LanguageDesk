// Placement test check: a simulated learner who knows the first KNOW words of the desk (misreads a few) takes the
// level test on a fresh profile, and lands on a level. Random picks are seeded, so a run repeats exactly.
//   node tests/placement.mjs                  each desk at a few levels of knowledge, checked against EXPECT
//   node tests/placement.mjs <lang> <KNOW>    one run, printed (DEBUG=1 prints each question)
import { app, browser, check, failed, sleep } from './browser.mjs';

// measured 2026-12-30: the level a learner who knows the first N words starts at, which is the level after the last
// one they know nearly all of (zh: HSK 5 ends at word 4,189, so 4,000 known starts at HSK 6). A change to the level
// test or to a word list can move these; then check the new level makes sense for N, and update it here.
const EXPECT = {
  de: { 300: 'A1', 1500: 'B1', 4000: 'B2' },
  no: { 300: 'A1', 1500: 'B1', 4000: 'B2' },
  es: { 300: 'A1', 1500: 'B1', 4000: 'B2' },
  fr: { 300: 'A1', 1500: 'B1', 4000: 'B2' },
  zh: { 300: 'HSK 1', 1500: 'HSK 3', 4000: 'HSK 6' },
  ja: { 300: 'N5', 1500: 'N3', 4000: 'N2' },
};
const B = await browser({ width: 1920, height: 1080, seed: 7 });
const { ev, errors } = B;

async function place(lang, know) {
  // leave the last desk before clearing: it saves its progress as it unloads
  await B.send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  await B.send('Storage.clearDataForOrigin', { origin: 'file://', storageTypes: 'local_storage' });
  await B.send('Page.navigate', { url: `file://${app}/${lang}.html` });
  // the Japanese desk first asks whether the learner reads kana: these learners do
  for (let i = 0; i < 300; i++) {
    await sleep(100);
    if (await ev('!!document.querySelector(".levelpick .test")').catch(() => false)) break;
    await ev('document.querySelectorAll(".kanaask button")[1]?.click(); true').catch(() => {});
  }
  if (!(await ev('!!document.querySelector(".levelpick .test")'))) return { title: 'no level picker', asked: 0 };
  await ev('LD.S.settings.sound = false; document.querySelector(".levelpick .test").click(); true');
  let asked = 0;
  for (let n = 0; n < 200; n++) {
    await sleep(120);
    const r = await ev(`(() => {
      const c = document.querySelector('.stage .card:last-child');
      const kind = c?.querySelector('.kind')?.textContent || '';
      if (!kind.startsWith('Level test')) return { done: true, title: c?.querySelector('h2')?.textContent || '' };
      const btns = [...c.querySelectorAll('button.choice:not([disabled])')];
      if (!btns.length) return { wait: true };
      const pr = c.querySelector('.prompt').cloneNode(true); pr.querySelectorAll('rt').forEach((r) => r.remove());
      const prompt = pr.textContent.trim(), texts = btns.map((b) => b.textContent.slice(1));
      // the word asked: written as shown, and its meaning is one of the options
      const W = LD.DATA.words, i = W.findIndex((w) => texts.includes(w.m[0]) && [w.w, w.s, w.r].some((x) => x && prompt.replace(/^～/, '') === x));
      const knows = i >= 0 && i < ${know} ? Math.random() > 0.05 : Math.random() < 0.05;
      const right = btns.find((b) => b.textContent.slice(1) === W[i]?.m[0]);
      (knows && right ? right : btns[btns.length - 1]).click();
      return { asked: true, i, kind, prompt, knows, found: !!right, opts: btns.map((b) => b.textContent) };
    })()`);
    if (r.done) return { title: r.title, asked };
    if (r.asked) { asked++; if (process.env.DEBUG) console.log(JSON.stringify(r)); }
  }
  return { title: 'the test did not end', asked };
}
const level = (title) => (title.match(/Your level: (.+?)(?: after|$)/) || [, title])[1].trim();

const [one, KNOW] = process.argv.slice(2);
if (one) {
  const r = await place(one, +KNOW);
  console.log(`${one} KNOW ${KNOW}: ${r.title} after ${r.asked} questions; errors ${JSON.stringify(errors)}`);
} else {
  for (const [lang, cases] of Object.entries(EXPECT)) for (const [know, want] of Object.entries(cases)) {
    const before = errors.length, r = await place(lang, +know);
    check(`${lang}: knowing the first ${know} words places at ${want}`, level(r.title) === want && errors.length === before, { got: r.title, asked: r.asked, errors: errors.slice(before) });
  }
}
await B.close();
process.exit(failed() ? 1 : 0);
