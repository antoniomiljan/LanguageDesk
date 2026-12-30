// German speaking checks on recordings of real people (fetch-real-de.py).
// Each recording is played into the microphone of the German desk in headless Chromium and offline Whisper
// listens (LD.hear, as the desk calls it: the word as a hint on word cards, the sentence on sentence cards). What
// Whisper heard is cached per recording, hint and whisper.js, so changing the judging re-runs in seconds.
// Judging is the desk's own SOUND-MATCH block from de/desk.js.
//
//   node run-de.mjs [clean|noisy|quiet] [filter]     SET=tune|hold   NOHINT=1: no hint on words
//   NOSENTHINT=1: no hint on sentences   NOFIT=1: no forced scoring   FAILS=1 lists every failure   SWEEP=1 margins
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, existsSync, cpSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kit = join(here, '../..');
const [variant = 'clean', filter] = process.argv.slice(2);
const md5 = (s) => createHash('md5').update(s).digest('hex').slice(0, 10);
const scratch = process.env.MICTEST_TMP || tmpdir();

const stage = join(scratch, 'mictest-stage-de');
rmSync(stage, { recursive: true, force: true });
cpSync(join(kit, 'LanguageDesk'), stage, { recursive: true });
cpSync(join(kit, 'build/whisper-extra/LanguageDesk'), stage, { recursive: true });
// comments don't change what Whisper hears, so a wording change keeps the cache
const code = (s) => s.replace(/^[ \t]*\/\/.*\n/gm, '');
const whisperVersion = md5(code(readFileSync(join(stage, 'app/whisper.js'), 'utf8')) + code(readFileSync(join(stage, 'app/core.js'), 'utf8')).match(/function hear[\s\S]{0,4000}/)[0]);

// ---------- judging: the desk's block, with its data ----------
let D; globalThis.LD = { data: (d) => (D = d) };
new Function(readFileSync(join(stage, 'app/de/data.js'), 'utf8'))();
const deskSrc = readFileSync(join(stage, 'app/de/desk.js'), 'utf8');
// the profile's ART and fold, and the shared desk's norm and lev (alpha.js)
const alphaSrc = readFileSync(join(stage, 'app/alpha.js'), 'utf8');
const grab = (src, re) => src.match(re)[0];
const helpers = [grab(deskSrc, /  const ART = .*\n/), grab(alphaSrc, /  const norm = .*\n/), grab(deskSrc, /  const fold = .*\n/), grab(alphaSrc, /  function lev\(a, b\) \{[\s\S]*?\n  \}\n/)].join('');
const block = deskSrc.split('// SOUND-MATCH-START')[1].split('// SOUND-MATCH-END')[0];
const J = new Function('W', 'FORMS', `${helpers}${block}; return { heardWord, closeWord, otherWord, shadowScore, wordChecks, wordRivals, fitsWord, klang, FIT, CLOSE, SENT };`)(D.words, D.forms);
const byWord = new Map(D.words.map((w) => [w.w, w]));

// ---------- cases: each recording as said, and checked against something else ----------
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pickOne = (a) => a[Math.floor(rnd() * a.length)];
const recs = JSON.parse(readFileSync(join(here, 'real/cases-de.json'), 'utf8'));
let cases = [];
const pool = D.words.filter((w) => w.i < 3000 && w.w.length > 2);
const sens = recs.filter((c) => c.sentence);
for (const c of recs) {
  cases.push(c);
  if (!c.sentence) {
    const w = byWord.get(c.target);
    cases.push({ ...c, target: pickOne(pool.filter((o) => o !== w)).w, expect: false, note: 'another word' });
    const near = J.wordRivals(w);
    if (near.length) { const o = pickOne(near); cases.push({ ...c, target: o.w, expect: false, note: `one sound away: ${o.w}` }); }
  } else {
    cases.push({ ...c, target: pickOne(sens.filter((o) => o.target !== c.target)).target, expect: false, note: 'another sentence' });
    // one content word swapped for another of the same kind: what a sentence hint could let through
    const toks = c.target.split(' ');
    const at = toks.map((t, i) => [t.replace(/[.,!?;:"„“]/g, ''), i]).filter(([t]) => byWord.get(t) && t.length > 3 && byWord.get(t).pos !== 'pron');
    if (at.length) {
      const [t, i] = pickOne(at), w = byWord.get(t);
      const o = pickOne(pool.filter((x) => x.pos === w.pos && x !== w && x.w[0] !== w.w[0] && (x.pos !== 'noun' || x.g === w.g)));
      const swapped = toks.slice(); swapped[i] = toks[i].replace(t, o.w);
      cases.push({ ...c, target: swapped.join(' '), expect: false, note: `one word swapped: ${t} → ${o.w}` });
    }
  }
}
cases = cases.filter((c) => (!filter || c.say.includes(filter) || (c.speaker || '').includes(filter)) && (!process.env.SET || process.env.SET.split(',').includes(c.set)) && !(process.env.WORDS && c.sentence));

// ---------- audio ----------
function wav(file) {
  const clean = join(here, 'real/audio', file + '.wav');
  if (variant === 'clean') return clean;
  const out = join(here, 'real/audio', `${file}.${variant}.wav`);
  if (!existsSync(out) && existsSync(clean)) {
    const args = variant === 'noisy'
      ? ['-i', clean, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.06:r=48000', '-filter_complex', '[0][1]amix=inputs=2:duration=first:normalize=0']
      : ['-i', clean, '-af', 'volume=-24dB'];
    execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', ...args, out]);
  }
  return out;
}

// ---------- browser: one page, the recording played into its microphone ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let browser;
async function openBrowser() {
  const prof = mkdtempSync(join(scratch, 'mictest-prof-'));
  const chrome = spawn('chromium', ['--headless=new', `--user-data-dir=${prof}`, '--remote-debugging-port=0', '--no-first-run',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--allow-file-access-from-files',
    '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  let port;
  for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0; const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expr) => {
    const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text);
    return d.result.result.value;
  };
  await send('Page.enable');
  await send('Page.navigate', { url: `file://${stage}/app/de.html?whisper=1` });
  for (let i = 0; i < 100; i++) { await sleep(100); if (await evaluate('typeof LD === "object" && document.readyState === "complete"')) break; }
  await evaluate(`(() => {
    const ctx = new AudioContext({ sampleRate: 48000 }), dest = ctx.createMediaStreamDestination();
    navigator.mediaDevices.getUserMedia = async () => dest.stream;
    window.__play = async (url) => {
      const data = await new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer'; x.onload = () => res(x.response); x.onerror = rej; x.send(); });
      const s = ctx.createBufferSource(); s.buffer = await ctx.decodeAudioData(data); s.connect(dest); await ctx.resume(); s.start();
    };
  })()`);
  return { evaluate, close: async () => { ws.close(); chrome.kill(); await sleep(200); rmSync(prof, { recursive: true, force: true }); } };
}
const cacheDir = join(here, 'cache');
mkdirSync(cacheDir, { recursive: true });
async function hear(audio, hint, check = [], ms = 9000) {
  const f = join(cacheDir, `de-${md5(audio + '|' + hint + (check.length ? '|' + check.join(',') : ''))}-${whisperVersion}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  browser ??= await openBrowser();
  const alts = await browser.evaluate(`(async () => { LD.S.settings.mic = true; LD.S.settings.check = 'whisper';
    const r = LD.hear('de-DE', ${ms}, ${JSON.stringify(hint)}, ${JSON.stringify(check)}); await __play(${JSON.stringify('file://' + audio)}); const a = await r; return a.fit ? { alts: [...a], fit: a.fit } : a; })()`);
  writeFileSync(f, JSON.stringify(alts));
  return alts;
}

// ---------- run ----------
const rows = [], by = {};
for (const c of cases) {
  const audio = wav(c.file);
  if (!existsSync(audio)) continue;
  const kind = c.sentence ? 'sentence' : 'word';
  const w = byWord.get(c.target);
  const hint = c.sentence ? (process.env.NOSENTHINT ? '' : c.target) : process.env.NOHINT ? '' : c.target;
  const chk = !c.sentence && w && !process.env.NOFIT ? J.wordChecks(w) : { texts: [], own: 0 };
  let alts, fit, ok, detail = '', how = '';
  try { alts = await hear(audio, hint, chk.texts); } catch (e) { alts = []; detail = 'ERROR ' + e.message.split('\n')[0]; }
  if (alts && !Array.isArray(alts)) ({ alts, fit } = alts);
  if (c.sentence) {
    const best = alts.map((a) => J.shadowScore(a, c.target)).sort((x, y) => (y.ok - x.ok) || y.score - x.score)[0];
    ok = alts.length > 0 && best.ok;
    detail ||= `${Math.round(100 * (best?.score || 0))}% missing: ${best ? best.parts.filter((p) => !p.hit).map((p) => p.tok).join(' ') : ''}`;
  } else {
    const targets = [c.target];
    if (alts.some((a) => J.heardWord(a, targets))) how = 'text';
    else if (alts.length && J.otherWord(alts[0], targets)) how = '';
    else if (alts.some((a) => J.closeWord(a, targets))) how = 'close';
    else if (J.fitsWord(fit, chk.own, alts[0] || '', c.target)) how = 'fit';
    ok = !!how;
    if (fit) { const me = Math.max(...fit.scores.slice(0, chk.own)), rv = Math.max(-99, ...fit.scores.slice(chk.own));
      detail = `vs heard ${(me - fit.free).toFixed(1)} vs rival ${(me - rv).toFixed(1)}`; }
  }
  const pass = ok === c.expect;
  const k = `${kind} ${c.expect ? 'right' : 'wrong'}`;
  by[k] ??= [0, 0]; by[k][0] += pass; by[k][1]++;
  rows.push({ kind, set: c.set, say: c.say, target: c.target, speaker: c.speaker, expect: c.expect, heard: alts, fit, own: chk.own, how, ok, pass, note: c.note, detail });
  if (!pass && process.env.FAILS) console.log(`FAIL ${kind} ${c.say} [${c.speaker}]${c.note ? ` (${c.note} → ${c.target})` : ''} → heard ${JSON.stringify(alts[0] || '')} ${how} ${detail}`);
}
if (browser) await browser.close();
// SWEEP=1: word results for other margins (same cached hearing), per set
if (process.env.SWEEP) for (const set of [...new Set(rows.map((r) => r.set))]) {
  const ws = rows.filter((r) => r.kind === 'word' && r.set === set);
  const tally = (judge) => { const t = { right: [0, 0], wrong: [0, 0] }; for (const r of ws) { const ok = r.how === 'text' || judge(r); const k = r.expect ? 'right' : 'wrong'; t[k][0] += ok === r.expect; t[k][1]++; } return t; };
  const line = (label, t) => console.log(`  ${set.padEnd(5)} ${label.padEnd(26)} said right, accepted ${t.right[0]}/${t.right[1]} ${Math.round(100 * t.right[0] / t.right[1])}%   wrong word, caught ${t.wrong[0]}/${t.wrong[1]} ${Math.round(100 * t.wrong[0] / t.wrong[1])}%`);
  line('text only', tally(() => false));
  const blocked = (r) => r.heard.length && J.otherWord(r.heard[0], [r.target]);
  const close = (r) => !blocked(r) && r.heard.some((a) => J.closeWord(a, [r.target]));
  for (const L of [5, 6, 7, 8, 99]) {
    J.CLOSE.long = L;
    line(`close ${L}`, tally(close));
    for (const fr of [1, 2, 3]) for (const rv of [0, 0.5, 1, 2]) {
      Object.assign(J.FIT, { free: fr, rival: rv });
      line(`close ${L} + heard ${fr} rival ${rv}`, tally((r) => close(r) || (!blocked(r) && J.fitsWord(r.fit, r.own, r.heard[0] || '', r.target))));
    }
  }
  const ss = rows.filter((r) => r.kind === 'sentence' && r.set === set);
  for (const L of [6, 7, 99]) for (const sh of [0.6, 0.7, 0.75, 0.8, 0.9]) {
    Object.assign(J.CLOSE, { sentence: L }); Object.assign(J.SENT, { share: sh });
    const t = { right: [0, 0], wrong: [0, 0] };
    for (const r of ss) { const ok = r.heard.some((a) => J.shadowScore(a, r.target).ok); const k = r.expect ? 'right' : 'wrong'; t[k][0] += ok === r.expect; t[k][1]++; }
    console.log(`  ${set.padEnd(5)} sentences close ${L} share ${sh}`.padEnd(42), `said right, accepted ${t.right[0]}/${t.right[1]}   wrong, caught ${t.wrong[0]}/${t.wrong[1]}`);
  }
}
console.log(Object.entries(by).sort().map(([k, [p, n]]) => `  ${variant} ${k.padEnd(16)} ${String(p).padStart(3)}/${n}  ${Math.round(100 * p / n)}%`).join('\n'));
writeFileSync(join(here, `last-run-de-${variant}${process.env.TAG ? '-' + process.env.TAG : ''}.json`), JSON.stringify(rows, null, 1));
