// The meanings in the word lists of the alphabet desks (data/alpha.py): crude or bodily senses that Wiktionary lists
// after a word's everyday ones are left out, and everyday senses that only look like them are kept.
//   node tests/meanings.mjs
import { readFileSync } from 'node:fs';
import { check, failed } from './browser.mjs';

const load = (l) => { let d; globalThis.LD = { data: (x) => (d = x) }; (0, eval)(readFileSync(new URL(`../LanguageDesk/app/${l}/data.js`, import.meta.url), 'utf8')); return d; };
const words = {};
for (const l of ['de', 'no', 'es', 'fr']) words[l] = new Map(load(l).words.map((w) => [w.w, w]));
const m = (l, w) => (words[l].get(w)?.m || []).join(' · ');
const gone = [['de', 'Milch', /semen/], ['de', 'Stuhl', /feces/], ['de', 'Ei', /testicle/], ['no', 'flaggermus', /vulva/],
  ['no', 'skjede', /vagina/], ['es', 'pájaro', /penis/], ['es', 'bola', /testicle/], ['fr', 'abricot', /vulva/], ['fr', 'fille', /prostitute/]];
for (const [l, w, re] of gone) check(`${l} ${w}: no crude sense after the everyday ones`, words[l].has(w) && !re.test(m(l, w)), m(l, w));
const kept = [['de', 'weiterhin', /farther/], ['de', 'stechen', /prick/], ['es', 'mito', /tit/], ['de', 'spitzen', /prick up/]];
for (const [l, w, re] of kept) check(`${l} ${w}: an everyday sense that only looks crude is kept`, re.test(m(l, w)), m(l, w));
process.exit(failed() ? 1 : 0);
