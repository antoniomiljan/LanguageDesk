// Scheduling checks on a desk, in a headless browser on a scratch profile:
//   1. with a backlog bigger than the day's review limit, reviews stop being due once the limit is reached,
//      and cards in their learning steps stay due
//   2. the limit counts reviews only: learning steps and new cards don't use it up
//   3. a limit of 0 means no limit
//   node tests/schedule.mjs
import { browser, check, failed } from './browser.mjs';

const B = await browser({ width: 1600, height: 1000 });
const { ev } = B;
await B.desk('de');

const r = await ev(`(() => {
  const S = LD.S, past = Date.now() - 3 * LD.DAY, old = past - 30 * LD.DAY;
  S.cards = {}; S.days = {};
  for (let i = 0; i < 300; i++) S.cards['w:' + i + ':recall'] = { s: 10, d: 5, reps: 3, lapses: 0, step: -1, last: old, due: past - i, first: old };
  for (let i = 300; i < 305; i++) S.cards['w:' + i + ':recall'] = { s: 0.5, d: 5, reps: 1, lapses: 0, step: 1, last: past, due: past, first: past };
  S.settings.reviewsPerDay = 50;
  const out = { start: LD.dueCards().length };
  for (let i = 300; i < 302; i++) LD.grade('w:' + i + ':recall', 3);
  LD.grade('w:900:recall', 3);
  out.afterLearning = LD.dayRec().rev || 0;
  for (let i = 0; i < 49; i++) LD.grade('w:' + i + ':recall', 3);
  out.at49 = LD.dueCards().filter((id) => S.cards[id].step < 0).length;
  LD.grade('w:49:recall', 3);
  const due = LD.dueCards();
  out.reviewsAt50 = due.filter((id) => S.cards[id].step < 0).length;
  out.learningAt50 = due.filter((id) => S.cards[id].step >= 0).length;
  S.settings.reviewsPerDay = 0;
  out.unlimited = LD.dueCards().filter((id) => S.cards[id].step < 0).length;
  return out;
})()`);
check('a backlog of 300 reviews is due to start with', r.start === 305, r);
check('learning steps and new cards do not count as reviews', r.afterLearning === 0, r);
check('reviews are due until the limit of 50 is reached', r.at49 === 251, r);
check('past the limit no review is due, cards in their learning steps still are', r.reviewsAt50 === 0 && r.learningAt50 > 0, r);
check('a limit of 0 means no limit', r.unlimited === 250, r);

await ev('localStorage.clear(); true');
await B.close();
process.exit(failed() ? 1 : 0);
