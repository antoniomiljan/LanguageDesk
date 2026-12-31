// Rest days and the streak (shared/core.js), in a headless browser on a scratch profile:
//   1. a weekday off neither breaks the streak nor adds to it, unless studied to the goal
//   2. a change to the plan counts from the day it is made: a day missed before it still breaks the streak
//   3. a single day off, today or tomorrow, works the same way; the header says "rest day"
//   4. the settings dialog sets the plan, at most three weekdays
//   node tests/rest.mjs
import { browser, check, failed, sleep } from './browser.mjs';

const B = await browser({ width: 1600, height: 1000 });
const { ev, errors } = B;
await B.desk('no');
// days relative to today: day(0) is today, day(1) yesterday; each past day gets the goal unless listed as missed
const setup = (missed, extra = '') => ev(`(() => {
  const S = LD.S, day = (k) => LD.today(Date.now() - k * LD.DAY);
  S.days = {}; S.notes.rest = []; S.notes.daysOff = {}; S.settings.goal = 10;
  for (let k = 1; k <= 14; k++) if (!${JSON.stringify(missed)}.includes(k)) S.days[day(k)] = { answers: 10, right: 10, new: 0, secs: 0 };
  ${extra}
  return true;
})()`);
const streak = () => ev('LD.streak()');
const wd = (k) => `new Date(day(${k}) + 'T12:00:00').getDay()`;

await setup([3]);
check('a missed day breaks the streak', (await streak()) === 2);
await setup([3], `S.notes.rest = [{ from: day(20), days: [${wd(3)}] }];`);
check('a weekday off in the plan at the time keeps it, and does not add to it', (await streak()) === 13, await streak());
await setup([], `S.notes.rest = [{ from: day(20), days: [${wd(3)}] }];`);
check('a rest day studied to the goal still adds', (await streak()) === 14, await streak());
await setup([3], `S.notes.rest = [{ from: day(1), days: [${wd(3)}] }];`);
check('a plan made after the missed day does not save it', (await streak()) === 2, await streak());
await setup([3, 10], `S.notes.daysOff = { [day(3)]: 1 };`);
check('a single day off keeps the streak; another missed day still breaks it', (await streak()) === 8, await streak());
await setup([1], `S.notes.daysOff = { [day(0)]: 1, [day(1)]: 1 }; S.days[day(0)] = { answers: 2, right: 2, new: 0, secs: 0 };`);
await ev(`LD.save(); location.reload(); true`); await sleep(2500);
const head = await ev(`document.querySelector('.pill.streak').textContent`);
check('today off: the streak waits and the header says rest day', (await streak()) === 13 && /13\s*days streak · rest day/.test(head), { s: await streak(), head });

// the settings dialog
await setup([]);
await ev(`LD.settingsDialog(); true`);
await sleep(300);
const btns = await ev(`[...document.querySelectorAll('dialog.settings .restdays button')].map((b) => b.textContent)`);
check('the dialog lists the weekdays, Monday first', btns.join(' ') === 'Mon Tue Wed Thu Fri Sat Sun', btns);
await ev(`(() => { const b = [...document.querySelectorAll('dialog.settings .restdays button')]; [5, 6, 0, 1].forEach((i) => b[i].click()); return true; })()`);
const plan = await ev(`({ plan: LD.S.notes.rest.at(-1), on: [...document.querySelectorAll('dialog.settings .restdays button.on')].map((b) => b.textContent) })`);
check('at most three weekdays, saved as from today', plan.on.join(' ') === 'Mon Sat Sun' && plan.plan.days.length === 3 && plan.plan.from === await ev('LD.today()'), plan);
check('no errors on the page', errors.length === 0, errors);
await B.close();
process.exit(failed() ? 1 : 0);
