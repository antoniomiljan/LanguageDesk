// Japanese speaking checks on recordings of real people (fetch-real-ja.py, then prep-ja.py).
// Each recording is played into the microphone of the Japanese desk in headless Chromium and offline Whisper
// listens (LD.hear, as the desk calls it: the word as a hint on word cards, none for sentences). What Whisper
// heard is cached per recording, hint and whisper.js, so changing the judging re-runs in seconds.
// Judging is the desk's own SOUND-MATCH block from ja/desk.js.
//
//   node run-ja.mjs [clean|noisy|quiet] [filter]      BEFORE=1: judge with ja-desk.js.before   NOHINT=1: no hint on words
//   FAILS=1 lists every failure   NOSENTHINT=1: no hint on sentences (the desk gives one)
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, existsSync, cpSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kit = join(here, '../..');
const [variant = 'clean', filter] = process.argv.slice(2);
let cases = JSON.parse(readFileSync(join(here, 'real/cases-ja.json'), 'utf8')).speech.map((c) => ({ ...c, set: 'orig' }));
const md5 = (s) => createHash('md5').update(s).digest('hex').slice(0, 10);
const scratch = process.env.MICTEST_TMP || tmpdir();

const stage = join(scratch, 'mictest-stage-ja');
rmSync(stage, { recursive: true, force: true });
cpSync(join(kit, 'LanguageDesk'), stage, { recursive: true });
cpSync(join(kit, 'build/whisper-extra/LanguageDesk'), stage, { recursive: true });
// comments don't change what Whisper hears, so a wording change keeps the cache
const code = (s) => s.replace(/^[ \t]*\/\/.*\n/gm, '');
const whisperVersion = md5(code(readFileSync(join(stage, 'app/whisper.js'), 'utf8')) + code(readFileSync(join(stage, 'app/core.js'), 'utf8')).match(/hear[\s\S]{0,4000}/)[0]);

// ---------- judging: the desk's block, with its data ----------
let D; globalThis.LD = { data: (d) => (D = d) };
new Function(readFileSync(join(stage, 'app/ja/data.js'), 'utf8'))();
const deskSrc = process.env.BEFORE ? readFileSync(join(here, 'ja-desk.js.before'), 'utf8') : readFileSync(join(stage, 'app/ja/desk.js'), 'utf8');
let block;
if (deskSrc.includes('// SOUND-MATCH-START')) block = deskSrc.split('// SOUND-MATCH-START')[1].split('// SOUND-MATCH-END')[0];
else {   // the copy from before the block existed
  const grab = (re) => deskSrc.match(re)[0];
  block = [grab(/  const hira = [\s\S]*?const norm = .*\n/), grab(/  const readings = .*\n  const forms = .*\n/),
    grab(/  function heardWord[\s\S]*?\n  \}\n/), grab(/  function shadowScore[\s\S]*?\n  \}\n/)].join('');
}
const J = new Function("W", "K", `${block}; return { heardWord, shadowScore, norm, wordChecks: typeof wordChecks === 'function' ? wordChecks : null,
  fitsWord: typeof fitsWord === 'function' ? fitsWord : () => false, FIT: typeof FIT === 'object' ? FIT : {} };`)(D.words, D.kanji);

// real/cases-words-ja.json (fetch-words-ja.py): more word recordings, each also checked against another word and,
// when there is one, a word one sound away (はし / はち)
{
  const more = existsSync(join(here, 'real/cases-words-ja.json')) ? JSON.parse(readFileSync(join(here, 'real/cases-words-ja.json'), 'utf8')) : [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pool = D.words.filter((w) => w.l <= 3);
  for (const c of more) {
    cases.push(c);
    const other = pool.filter((w) => w.r !== c.reading)[Math.floor(rnd() * (pool.length - 1))];
    cases.push({ ...c, target: other.s, reading: other.r, expect: false, note: `checked against ${other.s}` });
    const near = pool.filter((w) => w.r !== c.reading && w.r.length === c.reading.length && [...w.r].filter((x, i) => x !== c.reading[i]).length === 1);
    if (near.length) { const o = near[Math.floor(rnd() * near.length)]; cases.push({ ...c, target: o.s, reading: o.r, expect: false, note: `one sound away: ${o.s} ${o.r}` }); }
  }
}
cases = cases.filter((c) => (!filter || c.say.includes(filter) || (c.speaker || '').includes(filter)) && (!process.env.SET || process.env.SET.split(',').includes(c.set)) && !(process.env.WORDS && c.sentence));
const wordOf = (c) => D.words.find((w) => w.s === c.target && w.r === c.reading) || D.words.find((w) => w.s === c.target);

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
  await send('Page.navigate', { url: `file://${stage}/app/ja.html?whisper=1` });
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
async function hear(audio, hint, check = []) {
  const f = join(cacheDir, `ja-${md5(audio + '|' + hint + (check.length ? '|' + check.join(',') : ''))}-${whisperVersion}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  browser ??= await openBrowser();
  const alts = await browser.evaluate(`(async () => { LD.S.settings.mic = true; LD.S.settings.check = 'whisper';
    const r = LD.hear('ja-JP', 9000, ${JSON.stringify(hint)}, ${JSON.stringify(check)}); await __play(${JSON.stringify('file://' + audio)}); const a = await r; return a.fit ? { alts: [...a], fit: a.fit } : a; })()`);
  writeFileSync(f, JSON.stringify(alts));
  return alts;
}

// ---------- run ----------
const rows = [], by = {};
for (const c of cases) {
  const audio = wav(c.file);
  if (!existsSync(audio)) continue;
  const kind = c.sentence ? 'sentence' : 'word';
  // the hint is always the word on the card, which for a wrong case is the other word
  const cardHint = c.sentence ? (process.env.NOSENTHINT ? '' : c.target) : !process.env.NOHINT ? (wordOf(c)?.s || c.target) : '';
  let alts, fit, ok, detail = '';
  const chk = !c.sentence && J.wordChecks && !process.env.NOFIT ? J.wordChecks(wordOf(c) || { s: c.target, r: c.reading }) : { texts: [], own: 0 };
  try { alts = await hear(audio, cardHint, chk.texts); } catch (e) { alts = []; detail = 'ERROR ' + e.message.split('\n')[0]; }
  if (alts && !Array.isArray(alts)) ({ alts, fit } = alts);
  if (c.sentence) {
    const best = alts.map((a) => J.shadowScore(a, c)).sort((x, y) => (y.ok - x.ok) || y.score - x.score)[0];
    ok = alts.length > 0 && (best.ok ?? best.score >= 0.75);
    detail ||= `${Math.round(100 * (best?.score || 0))}% ${best ? best.parts.filter((p) => !p.hit).map((p) => p.tok).join(' ') : ''}`;
  } else {
    const w = wordOf(c);
    const byText = !!w && alts.some((a) => J.heardWord(a, w));
    ok = byText || (!!w && J.fitsWord(fit, chk.own));
    if (fit) { const me = Math.max(...fit.scores.slice(0, chk.own)), rv = Math.max(-99, ...fit.scores.slice(chk.own));
      detail = `vs heard ${(me - fit.free).toFixed(1)} vs rival ${(me - rv).toFixed(1)}${byText ? ' text' : ''}`; fit.own = chk.own; }
  }
  const pass = ok === c.expect;
  const k = `${kind} ${c.expect ? 'right' : 'wrong'}`;
  by[k] ??= [0, 0]; by[k][0] += pass; by[k][1]++;
  rows.push({ kind, set: c.set, say: c.say, target: c.target, reading: c.reading, speaker: c.speaker, expect: c.expect, heard: alts, fit, byText: !c.sentence && ok && !(fit && !detail.includes('text')) , ok, pass, note: c.note, detail });
  if (!pass && process.env.FAILS) console.log(`FAIL ${kind} ${c.say} [${c.speaker}]${c.note ? ` (${c.note})` : ''} → heard ${JSON.stringify(alts[0] || '')} ${detail}`);
}
if (browser) await browser.close();
// SWEEP=1: word results for other margins (same cached hearing), per set
if (process.env.SWEEP) for (const set of [...new Set(rows.map((r) => r.set))]) {
  const ws = rows.filter((r) => r.kind === 'word' && r.set === set);
  const tally = (judge) => { const t = { right: [0, 0], wrong: [0, 0] }; for (const r of ws) { const ok = r.detail.includes('text') || judge(r); const k = r.expect ? 'right' : 'wrong'; t[k][0] += ok === r.expect; t[k][1]++; } return t; };
  const line = (label, t) => console.log(`  ${set.padEnd(5)} ${label.padEnd(22)} said right, accepted ${t.right[0]}/${t.right[1]} ${Math.round(100 * t.right[0] / t.right[1])}%   wrong word, caught ${t.wrong[0]}/${t.wrong[1]} ${Math.round(100 * t.wrong[0] / t.wrong[1])}%`);
  line('text only', tally(() => false));
  for (const fr of [0, 1, 2, 3, 4]) for (const rv of [-1, 0, 0.5, 1, 2]) {
    Object.assign(J.FIT, { free: fr, rival: rv });
    line(`heard ${fr} rival ${rv}`, tally((r) => J.fitsWord(r.fit, r.fit?.own)));
  }
}
console.log(Object.entries(by).sort().map(([k, [p, n]]) => `  ${variant} ${k.padEnd(16)} ${String(p).padStart(3)}/${n}  ${Math.round(100 * p / n)}%`).join('\n'));
writeFileSync(join(here, `last-run-ja-${variant}${process.env.BEFORE ? '-before' : ''}${process.env.TAG ? '-' + process.env.TAG : ''}.json`), JSON.stringify(rows, null, 1));
