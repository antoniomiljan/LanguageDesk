// The German desk's speech judging, outside the browser: the SOUND-MATCH block of de/desk.js with the profile's ART
// and fold and the shared desk's norm and lev (alpha.js), and verdict(), which is what the desk decides about what
// Whisper heard. Used by run-de.mjs (real recordings through Whisper) and verdicts.mjs (what Whisper heard, replayed).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export function judge(app) {
  let D; globalThis.LD = { data: (d) => (D = d) };
  new Function(readFileSync(join(app, 'de/data.js'), 'utf8'))();
  const deskSrc = readFileSync(join(app, 'de/desk.js'), 'utf8'), alphaSrc = readFileSync(join(app, 'shared/alpha.js'), 'utf8');
  const grab = (src, re) => src.match(re)[0];
  const helpers = [grab(deskSrc, /  const ART = .*\n/), grab(alphaSrc, /  const norm = .*\n/), grab(deskSrc, /  const fold = .*\n/), grab(alphaSrc, /  function lev\(a, b\) \{[\s\S]*?\n  \}\n/)].join('');
  const block = deskSrc.split('// SOUND-MATCH-START')[1].split('// SOUND-MATCH-END')[0];
  const J = new Function('W', 'FORMS', `${helpers}${block}; return { heardWord, closeWord, otherWord, shadowScore, wordChecks, wordRivals, fitsWord, klang, FIT, CLOSE, SENT };`)(D.words, D.forms);
  const byWord = new Map(D.words.map((w) => [w.w, w]));
  // sentence: the best of Whisper's guesses; word: heard as written, else not another word, else close, else the
  // sound fit (own = how many of fit.scores are the word's own spellings)
  const verdict = ({ sentence, target, alts, fit, own }) => {
    if (sentence) {
      const best = alts.map((a) => J.shadowScore(a, target)).sort((x, y) => (y.ok - x.ok) || y.score - x.score)[0];
      return { ok: alts.length > 0 && best.ok, best };
    }
    const targets = [target];
    let how = '';
    if (alts.some((a) => J.heardWord(a, targets))) how = 'text';
    else if (alts.length && J.otherWord(alts[0], targets)) how = '';
    else if (alts.some((a) => J.closeWord(a, targets))) how = 'close';
    else if (J.fitsWord(fit, own, alts[0] || '', target)) how = 'fit';
    return { ok: !!how, how };
  };
  return { D, J, byWord, verdict };
}
