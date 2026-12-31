// The kana course on the Japanese desk, in a headless browser on a scratch profile:
//   1. a new learner who can't read kana starts at N5 with the lesson on あ, and the kana come in order
//   2. a learner who answers right gets each kana graded, typed answers take the other spellings (si for し),
//      and a wrong answer goes on the mistakes list
//   3. before hiragana is done, words written only in kana the learner reads are practised; nothing else comes in.
//      Small っ is shown in a word and asked what it does
//   4. with hiragana done, katakana lessons come first and new words begin once the day's new kana are in
//   5. "I can read kana already" ends the course; learners from before the course never see the question
//   node tests/kana.mjs
import { browser, check, failed, sleep } from './browser.mjs';

const B = await browser({ width: 1600, height: 1000, seed: 3 });
const { ev, errors } = B;
const fresh = async () => {
  await B.send('Page.navigate', { url: 'about:blank' });
  await sleep(300);
  await B.send('Storage.clearDataForOrigin', { origin: 'file://', storageTypes: 'local_storage' });
};
// state written straight into the progress, then the desk opened again as a learner would
const reopen = async (js) => {
  await ev(`(() => { ${js}; LD.save(); return true; })()`);
  await sleep(300);
  await B.desk('ja');
  await ev('LD.S.settings.sound = false; true');
};
const kind = () => ev(`document.querySelector('.stage .card .kind')?.textContent || document.querySelector('.stage .card h2')?.textContent || ''`);
// answer the card on the stage the way a learner who knows every kana would (wrong = true answers wrong)
const answer = (wrong = false) => ev(`(() => {
  const st = document.querySelector('.stage'), K = JA.KANA_BY, wrong = ${wrong};
  const next = st.querySelector('button.next');
  const prompt = st.querySelector('.prompt')?.textContent.trim();
  const input = st.querySelector('input.answer:not([disabled])');
  const it = K[st.querySelector('.prompt b.mark')?.textContent] || K[prompt];
  if (input) {
    input.value = wrong ? 'qqq' : it ? (it.r[1] || it.r[0]) : JA.toKana ? '' : '';
    if (!it) { const w = JA.W.find((x) => (x.uk ? x.r : x.s) === prompt); input.value = wrong ? 'qqq' : w ? w.r : 'x'; }
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return 'typed';
  }
  const btns = [...st.querySelectorAll('button.choice:not([disabled])')];
  if (btns.length) {
    const want = it ? (it.kind === 'mark' ? LD.t('ja.kana.mark.' + it.r[0]) : it.r[0]) : JA.KANA.find((x) => x.r[0] === prompt)?.k;
    const i = btns.findIndex((b) => b.querySelector('span').textContent.trim() === want);
    (wrong ? btns[(i + 1) % btns.length] : btns[i] || btns[0]).click();
    return i >= 0 ? 'chose' : 'chose?';
  }
  if (next) { next.click(); return 'next'; }
  return 'none';
})()`);

// 1. a new learner who can't read kana
await fresh();
await B.desk('ja');
await ev('LD.S.settings.sound = false; true');
check('a new learner is asked whether they read kana', await ev(`!!document.querySelector('.kanaask')`));
await ev(`document.querySelector('.kanaask button').click(); true`);
await sleep(500);
const s1 = await ev(`({ kana: LD.S.notes.kana, start: LD.S.notes.levels?.start ?? LD.S.notes.start, kind: document.querySelector('.stage .kind')?.textContent, prompt: document.querySelector('.stage .prompt')?.textContent })`);
check('"not yet" starts the kana course with the lesson on あ', s1.kana === 'learn' && /New kana/.test(s1.kind) && s1.prompt === 'あ', s1);
const lessons = [], marks = [];
for (let n = 0; n < 60; n++) {
  const k = await kind(), p = await ev(`document.querySelector('.stage .prompt')?.textContent`);
  if (/New kana/.test(k) && !lessons.includes(p)) lessons.push(p);
  const r = await answer();
  marks.push(r);
  await sleep(r === 'next' ? 200 : 350);
  await ev(`document.querySelector('.stage button.next')?.click(); true`);
  await sleep(150);
}
check('the first kana come in order: あいうえお かきくけこ', lessons.slice(0, 10).join('') === 'あいうえおかきくけこ', lessons);
check('every answer found its right option', !marks.includes('chose?'), marks);

// 2. grading
const g = await ev(`(() => { const c = LD.S.cards; const ids = Object.keys(c).filter((id) => id.startsWith('kana:'));
  return { n: ids.length, missed: Object.keys(LD.S.notes.missed || {}).filter((id) => id.startsWith('kana:')).length, words: Object.keys(c).filter((id) => id.startsWith('w:')).length }; })()`);
check('each kana met has its own card, none missed, no word started yet', g.n >= 10 && g.missed === 0 && g.words === 0, g);
const typed = await ev(`(() => { const it = JA.KANA_BY['し']; return it.r.includes('si') && it.r[0] === 'shi'; })()`);
check('し is read shi and also takes si', typed);
await reopen(`const c = LD.S.cards['kana:あ']; c.due = Date.now() - 1000`);
const due = await ev(`document.querySelector('.stage .prompt')?.textContent`);
await answer(true); await sleep(400);
check('a due kana comes back, and a wrong answer goes on the mistakes list', (due === 'あ' || due === 'a') && await ev(`!!LD.S.notes.missed?.['kana:あ']`), due);

// 3. word reading before hiragana is done
const hiraBasic = 'あいうえおかきくけこさしすせそたちつてとなにぬねの';
await reopen(`const now = Date.now(); LD.S.cards = {};
  for (const k of '${hiraBasic}') LD.S.cards['kana:' + k] = { s: 5, d: 5, reps: 3, lapses: 0, step: -1, last: now, due: now + 5 * LD.DAY, first: now };`);
const seen = new Set(), words = [];
for (let n = 0; n < 40; n++) {
  const k = await kind();
  seen.add(k.replace(/ ·.*/, ''));
  if (/Read the word/.test(k)) words.push(await ev(`document.querySelector('.stage .prompt').textContent`));
  await answer(); await sleep(350);
  await ev(`document.querySelector('.stage button.next')?.click(); true`); await sleep(150);
}
const readable = new Set(hiraBasic);
check('kana practice and word reading only, before hiragana is done', [...seen].every((k) => /kana|Hiragana|Read the word/i.test(k)), [...seen]);
check('the words practised use only kana the learner reads', words.length > 0 && words.every((w) => [...w].every((c) => readable.has(c))), words);

// marks: っ, after the other 104 hiragana, is shown in a word and asked what it does
await reopen(`const now = Date.now(), old = now - 3 * LD.DAY; LD.S.cards = {};
  for (const it of JA.KANA.slice(0, 104)) LD.S.cards['kana:' + it.k] = { s: 5, d: 5, reps: 3, lapses: 0, step: -1, last: old, due: now + 5 * LD.DAY, first: old };`);
const m1 = await ev(`({ kind: document.querySelector('.stage .kind')?.textContent, mark: document.querySelector('.stage .prompt b.mark')?.textContent, word: document.querySelector('.stage .prompt')?.textContent })`);
await answer(); await sleep(300);
const m2 = await answer(); await sleep(400);
const m3 = await ev(`LD.S.cards['kana:っ'] && !LD.S.notes.missed?.['kana:っ']`);
check('っ is taught in a word (きって) and asked what it does', /New kana/.test(m1.kind) && m1.mark === 'っ' && m1.word === 'きって' && m2 === 'chose' && m3, { m1, m2, m3 });

// 4. hiragana done
await reopen(`const now = Date.now(), old = now - 3 * LD.DAY; LD.S.cards = {};
  for (const it of JA.KANA) if (it.script === 'h') LD.S.cards['kana:' + it.k] = { s: 5, d: 5, reps: 3, lapses: 0, step: -1, last: old, due: now + 5 * LD.DAY, first: old };`);
const s4a = await ev(`({ kind: document.querySelector('.stage .kind')?.textContent, prompt: document.querySelector('.stage .prompt')?.textContent })`);
check('with hiragana done, katakana starts with ア', /New kana · Katakana/.test(s4a.kind) && s4a.prompt === 'ア', s4a);
await reopen(`const now = Date.now(); for (const it of JA.KANA.filter((x) => x.script === 'k').slice(0, LD.S.settings.newPerDay * 2)) LD.S.cards['kana:' + it.k] = { s: 5, d: 5, reps: 3, lapses: 0, step: -1, last: now, due: now + 5 * LD.DAY, first: now };`);
const s4b = await kind();
check('once the day’s new kana are in, new words begin', /New word|New kanji/.test(s4b), s4b);

// 5. ending the course
await reopen(`LD.S.notes.kana = 'known'`);
check('"I can read kana already" ends the course', /New word|New kanji/.test(await kind()) && !(await ev(`[...document.querySelectorAll('.left button')].some((b) => /read kana already/.test(b.textContent))`)), await kind());
await fresh();
await B.desk('ja');
await reopen(`LD.S.cards = { 'w:0:listen': { s: 5, d: 5, reps: 3, lapses: 0, step: -1, last: Date.now(), due: Date.now() + 5 * LD.DAY, first: Date.now() } }; delete LD.S.notes.kana; LD.S.notes.levels = undefined`);
check('a learner from before the course is not asked about kana', !(await ev(`!!document.querySelector('.kanaask')`)), await kind());

check('no errors on the page', errors.length === 0, errors);
await B.close();
process.exit(failed() ? 1 : 0);
