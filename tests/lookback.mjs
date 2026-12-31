// Look back, on the Japanese desk's kana course in a headless browser on a scratch profile:
//   1. ← shows the last card again, read-only, and older ones before it; Enter returns to the live card as it was
//   2. a card answered wrong can be counted as right from there: its schedule is graded again as right, it leaves
//      the mistakes list and the day counts one more right answer, once; a card answered again since can't be
//   3. ← and Backspace in a text box edit the text, as always
//   node tests/lookback.mjs
import { browser, check, failed, sleep } from './browser.mjs';

const B = await browser({ width: 1600, height: 1000, seed: 2 });
const { ev, errors } = B;
const key = (k) => ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true, cancelable: true })); true`);
await B.desk('ja');
await ev('LD.S.settings.sound = false; document.querySelector(".kanaask button").click(); true');
await sleep(500);
check('no Back button before any card is done', await ev(`document.querySelector('.lookbtn').hidden`));
await ev(`document.querySelector('.stage button.next').click(); true`);          // the lesson on あ
await sleep(400);
const wrongPick = await ev(`(() => { const b = [...document.querySelectorAll('.stage button.choice')].find((x) => x.textContent.trim().slice(1) !== 'a'); b.click(); return b.textContent; })()`);
await sleep(300);
const before = await ev(`({ card: { ...LD.S.cards['kana:あ'] }, missed: !!LD.S.notes.missed['kana:あ'], right: LD.dayRec().right, answers: LD.dayRec().answers })`);
await ev(`document.querySelector('.stage button.next').click(); true`);
await sleep(500);
const live = await ev(`document.querySelector('.stage .prompt')?.textContent`);
await key('ArrowLeft'); await sleep(200);
const v1 = await ev(`({ open: !document.querySelector('.lookback').hidden, stageHidden: document.querySelector('.stage:not(.lookback)').hidden,
  title: document.querySelector('.lookbar b')?.textContent, prompt: document.querySelector('.lookback .prompt')?.textContent,
  inert: document.querySelector('.lookback .card').inert, fix: [...document.querySelectorAll('.lookback button')].some((b) => /count it as right/.test(b.textContent)) })`);
check('← shows the last card (the wrong answer on あ), read-only, with the live card hidden', v1.open && v1.stageHidden && /the last card/.test(v1.title) && v1.prompt === 'あ' && v1.inert, v1);
check('a wrong answer can be counted as right', v1.fix && before.missed && before.card.reps === 1, { v1, before });
await ev(`[...document.querySelectorAll('.lookback button')].find((b) => /count it as right/.test(b.textContent)).click(); true`);
await sleep(200);
const after = await ev(`({ card: { ...LD.S.cards['kana:あ'] }, missed: !!LD.S.notes.missed['kana:あ'], right: LD.dayRec().right, answers: LD.dayRec().answers, note: document.querySelector('.lookback')?.textContent, header: document.querySelector('.pill.miss').hidden })`);
check('counted as right: graded right, off the mistakes list (and the header), one more right answer today, same number of answers',
  after.card.due - after.card.last >= 10 * 60e3 - 50 && before.card.due - before.card.last <= 60e3 + 50 && !after.missed && after.right === before.right + 1 && after.answers === before.answers && /Counted as right/.test(after.note) && after.header, { before, after });
await key('ArrowLeft'); await sleep(200);
const v2 = await ev(`({ title: document.querySelector('.lookbar b')?.textContent, kind: document.querySelector('.lookback .kind')?.textContent, fix: !!document.querySelector('.lookback > .row.end') })`);
check('← again shows the lesson before it, with nothing to correct', /2 cards ago/.test(v2.title) && /New kana/.test(v2.kind) && !v2.fix, v2);
await key('Enter'); await sleep(300);
const back = await ev(`({ open: !document.querySelector('.lookback').hidden, prompt: document.querySelector('.stage:not(.lookback) .prompt')?.textContent, btn: !document.querySelector('.lookbtn').hidden })`);
check('Enter returns to the live card as it was, and the Back button shows', !back.open && back.prompt === live && back.btn, { back, live });
await ev(`document.querySelector('.stage button.next')?.click(); true`); await sleep(400);
const typing = await ev(`(() => { const i = document.createElement('input'); i.className = 'answer'; document.querySelector('.stage .card').append(i); i.focus(); return true; })()`);
await key('ArrowLeft'); await key('Backspace'); await sleep(200);
check('← and Backspace in a text box stay in the text box', typing && await ev(`document.querySelector('.lookback').hidden`));
await ev(`document.querySelector('.stage input.answer').remove(); true`);
await ev(`document.querySelector('.lookbtn').click(); true`); await sleep(200);
check('the Back button opens the view too', !(await ev(`document.querySelector('.lookback').hidden`)));
await key('Escape'); await sleep(100);
// a card answered again since can't be changed from the older view
await ev(`LD.S.cards['kana:あ'].reps += 1; LD.S.notes.missed['kana:あ'] = Date.now(); true`);
const entry = await ev(`(() => { document.querySelector('.lookbtn').click(); return true; })()`);
for (let i = 0; i < 6; i++) { if (await ev(`document.querySelector('.lookback .prompt')?.textContent === 'あ' && !!document.querySelector('.lookback .feedback')`)) break; await key('ArrowLeft'); await sleep(150); }
check('a card already counted as right stays counted', entry && /Counted as right/.test(await ev(`document.querySelector('.lookback').textContent`)));
await key('Escape');
// a wrong answer whose card was answered again since can't be counted as right any more
let wrongOn = '';
for (let i = 0; i < 8 && !wrongOn; i++) {
  if (await ev(`!!document.querySelector('.stage button.choice:not([disabled])')`)) {
    wrongOn = await ev(`(() => { const k = document.querySelector('.stage .prompt').textContent.trim(), it = JA.KANA_BY[k];
      [...document.querySelectorAll('.stage button.choice')].find((b) => b.querySelector('span').textContent.trim() !== it.r[0]).click(); return k; })()`);
    await sleep(300);
  }
  await ev(`document.querySelector('.stage button.next')?.click(); true`); await sleep(400);
}
await ev(`LD.S.cards[${JSON.stringify('kana:' + wrongOn)}].reps += 1; true`);
await ev(`document.querySelector('.lookbtn').click(); true`); await sleep(200);
const stale = await ev(`document.querySelector('.lookback').textContent`);
check(`a card answered again since stays as it was (${wrongOn})`, !!wrongOn && /Answered again since/.test(stale) && !/count it as right/.test(stale), stale.slice(0, 200));
await key('Escape');
check('no errors on the page', errors.length === 0, errors);
await B.close();
process.exit(failed() ? 1 : 0);
