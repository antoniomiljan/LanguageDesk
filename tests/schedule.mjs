// Scheduling checks on a desk, in a headless browser on a scratch profile:
//   1. with a backlog bigger than the day's review limit, reviews stop being due once the limit is reached,
//      and cards in their learning steps stay due
//   2. the limit counts reviews only: learning steps and new cards don't use it up
//   3. a limit of 0 means no limit
//   4. wrong answers are kept for a week; a mistakes round plays each once, takes off the ones answered right,
//      and leaves the schedule of cards that weren't due as it was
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

const m = await ev(`(() => {
  const S = LD.S, now = Date.now();
  S.cards = {}; S.notes.missed = {};
  let out0;
  const mk = (due) => ({ s: 5, d: 5, reps: 3, lapses: 0, step: -1, last: now - 2 * LD.DAY, due, first: now - 20 * LD.DAY });
  S.cards['w:1:recall'] = mk(now + 3 * LD.DAY); S.cards['w:2:recall'] = mk(now + 3 * LD.DAY); S.cards['w:3:recall'] = mk(now - 1000);
  LD.grade('w:1:recall', 1); LD.grade('w:2:recall', 1);
  S.cards['w:1:recall'] = mk(now + 3 * LD.DAY); S.cards['w:2:recall'] = mk(now + 3 * LD.DAY);
  out0 = Object.keys(S.notes.missed).sort().join();
  S.notes.missed['w:1:recall'] = now - 60e3; S.notes.missed['w:2:recall'] = now - 30e3; S.notes.missed['w:3:recall'] = now - 3600e3; S.notes.missed['w:4:recall'] = now - 8 * LD.DAY; S.cards['w:4:recall'] = mk(now);
  const out = { recorded: out0, list: LD.mistakes() };
  LD.setMode('mistakes');
  const seen = [];
  for (let id; (id = LD.nextMistake()); ) { seen.push(id); LD.grade(id, id === 'w:2:recall' ? 1 : 3); }
  out.seen = seen;
  out.left = LD.mistakes();
  out.kept = S.cards['w:1:recall'].due === now + 3 * LD.DAY && S.cards['w:2:recall'].due === now + 3 * LD.DAY;
  out.dueMoved = S.cards['w:3:recall'].due > now;
  LD.setMode('study');
  return out;
})()`);
check('mistakes: a wrong answer is recorded', m.recorded === 'w:1:recall,w:2:recall', m);
check('mistakes: only the last 7 days, newest first', JSON.stringify(m.list) === JSON.stringify(['w:2:recall', 'w:1:recall', 'w:3:recall']), m);
check('mistakes: a round plays each once', m.seen.length === 3, m);
check('mistakes: right in the round takes a card off the list, wrong keeps it', JSON.stringify(m.left) === JSON.stringify(['w:2:recall']), m);
check('mistakes: cards that were not due keep their schedule, a due card is scheduled as usual', m.kept && m.dueMoved, m);

await ev('localStorage.clear(); true');
await B.close();
process.exit(failed() ? 1 : 0);
