// The German speaking check's verdicts, replayed: heard-de.json holds what Whisper heard on real recordings of
// German speakers (Wiktionary and Lingua Libre; the recordings themselves aren't in this repository), each checked
// against what was said and against another word or sentence, with the verdict the desk gave. This judges them again
// with the desk's code as it is now: a change that moves a verdict shows here, without Whisper or audio.
//   node tests/speech/verdicts.mjs            check
//   node tests/speech/verdicts.mjs --update   take the verdicts as they are now (after a deliberate tuning change)
//   node tests/speech/verdicts.mjs --from <run-de.mjs output .json>   rebuild heard-de.json from a full rig run
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { judge } from './judge-de.mjs';
import { check, failed } from '../browser.mjs';

const here = dirname(fileURLToPath(import.meta.url)), file = join(here, 'heard-de.json');
const { verdict } = judge(join(here, '../../LanguageDesk/app'));
const save = (rows) => writeFileSync(file, '[\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]\n');
const from = process.argv.indexOf('--from');
if (from > 0) {
  const run = JSON.parse(readFileSync(process.argv[from + 1], 'utf8'));
  save(run.map((r) => ({ sentence: r.kind === 'sentence', said: r.say, target: r.target, expect: r.expect, alts: (r.heard || []).map(String),
    ...(r.fit ? { fit: r.fit } : {}), own: r.own, ok: r.ok })));
}
const rows = JSON.parse(readFileSync(file, 'utf8'));
const moved = [];
let right = 0;
for (const r of rows) {
  const ok = verdict(r).ok;
  if (ok !== r.ok) moved.push(`${r.sentence ? 'sentence' : 'word'} "${r.said}" checked as "${r.target}": was ${r.ok ? 'accepted' : 'refused'}, now ${ok ? 'accepted' : 'refused'}`);
  right += ok === r.expect;
  r.ok = ok;
}
if (process.argv.includes('--update')) { save(rows); console.log(`heard-de.json updated: ${moved.length} verdicts moved`); process.exit(0); }
check(`German speaking check: ${rows.length} recordings judged as before (${(100 * right / rows.length).toFixed(1)}% right)`, !moved.length, moved.slice(0, 20));
process.exit(failed() ? 1 : 0);
