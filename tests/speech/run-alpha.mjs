// Speaking checks for an alphabet desk on recordings of real people (fetch-real-alpha.py <lang>).
// Each recording is played into the microphone of the desk in headless Chromium, and the desk listens and judges
// with its own code (LD.speech: the profile's listen and judge), as a word card or a sentence card would. What
// Whisper heard is cached per recording, hint and whisper.js, so changing the judging re-runs quickly.
// German has its own rig (run-de.mjs), which also tunes the sound-fit margins.
//
//   node run-alpha.mjs <lang> [clean|noisy|quiet] [filter]     SET=tune|hold   FAILS=1 lists every failure
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, existsSync, cpSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kit = join(here, '../..');
const [lang, variant = 'clean', filter] = process.argv.slice(2);
if (!lang) { console.error('usage: node run-alpha.mjs <lang> [clean|noisy|quiet] [filter]'); process.exit(2); }
const md5 = (s) => createHash('md5').update(s).digest('hex').slice(0, 10);
const scratch = process.env.MICTEST_TMP || tmpdir();
const CODE = readFileSync(join(kit, `LanguageDesk/app/${lang}/desk.js`), 'utf8').match(/code: '([^']+)'/)[1];

const stage = join(scratch, `mictest-stage-${lang}`);
rmSync(stage, { recursive: true, force: true });
cpSync(join(kit, 'LanguageDesk'), stage, { recursive: true });
// comments don't change what Whisper hears, so a wording change keeps the cache
const code = (s) => s.replace(/^[ \t]*\/\/.*\n/gm, '');
const whisperVersion = md5(code(readFileSync(join(stage, 'app/whisper.js'), 'utf8')) + code(readFileSync(join(stage, 'app/shared/core.js'), 'utf8')).match(/function hear[\s\S]{0,4000}/)[0]
  + readFileSync(join(stage, 'app/shared/alpha.js'), 'utf8').match(/function listen\([^)]*\)\s*\{\s*(return LD\.hear[^\n]*)/)[1]);

// ---------- cases: each recording as said, and checked against something else ----------
let D; globalThis.LD = { data: (d) => (D = d) };
new Function(readFileSync(join(stage, `app/${lang}/data.js`), 'utf8'))();
const byWord = new Map(D.words.map((w) => [w.w, w]));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pickOne = (a) => a[Math.floor(rnd() * a.length)];
// accents left out, as the desks compare (período / periodo is one word)
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0301\u0308]/g, '').normalize('NFC');
function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
  }
  return dp[b.length];
}
const recs = JSON.parse(readFileSync(join(here, `real/cases-${lang}.json`), 'utf8'));
const pool = D.words.filter((w) => w.i < 3000 && w.w.length > 2);
const sens = recs.filter((c) => c.sentence);
let cases = [];
for (const c of recs) {
  cases.push(c);
  if (!c.sentence) {
    const w = byWord.get(c.target);
    cases.push({ ...c, target: pickOne(pool.filter((o) => o !== w)).w, expect: false, note: 'another word' });
    const near = D.words.filter((o) => o !== w && o.w.length > 3 && lev(fold(o.w), fold(w.w)) === 1);
    if (near.length) { const o = pickOne(near); cases.push({ ...c, target: o.w, expect: false, note: `one letter away: ${o.w}` }); }
  } else {
    cases.push({ ...c, target: pickOne(sens.filter((o) => o.target !== c.target)).target, expect: false, note: 'another sentence' });
    const toks = c.target.split(' ');
    const at = toks.map((t, i) => [t.replace(/[.,!?;:"¿¡]/g, ''), i]).filter(([t]) => byWord.get(t.toLowerCase()) && t.length > 3 && byWord.get(t.toLowerCase()).pos !== 'pron');
    if (at.length) {
      const [t, i] = pickOne(at), w = byWord.get(t.toLowerCase());
      const o = pickOne(pool.filter((x) => x.pos === w.pos && x !== w && x.w[0] !== w.w[0]));
      const swapped = toks.slice(); swapped[i] = toks[i].replace(t, o.w);
      cases.push({ ...c, target: swapped.join(' '), expect: false, note: `one word swapped: ${t} → ${o.w}` });
    }
  }
}
cases = cases.filter((c) => (!filter || c.say.includes(filter) || (c.speaker || '').includes(filter)) && (!process.env.SET || process.env.SET.split(',').includes(c.set)));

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

// ---------- browser: the desk, with the recording played into its microphone ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function openBrowser() {
  const prof = mkdtempSync(join(scratch, 'mictest-prof-'));
  const chrome = spawn(process.env.CHROME || 'chromium', ['--headless=new', `--user-data-dir=${prof}`, '--remote-debugging-port=0', '--no-first-run',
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
  await send('Page.navigate', { url: `file://${stage}/app/${lang}.html?whisper=1` });
  for (let i = 0; i < 300; i++) { await sleep(100); if (await evaluate('typeof LD === "object" && !!LD.speech')) break; }
  await evaluate(`(() => {
    LD.S.settings.mic = true; LD.S.settings.check = 'whisper'; LD.S.settings.sound = false;
    const ctx = new AudioContext({ sampleRate: 48000 }), dest = ctx.createMediaStreamDestination();
    navigator.mediaDevices.getUserMedia = async () => dest.stream;
    window.__play = async (url) => {
      const data = await new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer'; x.onload = () => res(x.response); x.onerror = rej; x.send(); });
      const s = ctx.createBufferSource(); s.buffer = await ctx.decodeAudioData(data); s.connect(dest); await ctx.resume(); s.start();
    };
  })()`);
  return { evaluate, close: async () => { ws.close(); chrome.kill(); await sleep(200); rmSync(prof, { recursive: true, force: true }); } };
}
const browser = await openBrowser();
const cacheDir = join(here, 'cache');
mkdirSync(cacheDir, { recursive: true });
// what the desk's listen() returns for this recording on this card
async function heard(audio, target, sentence, ms = 9000) {
  const f = join(cacheDir, `${lang}-${md5(audio + '|' + (sentence ? 's|' : '') + target)}-${whisperVersion}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  const got = await browser.evaluate(`(async () => { const r = LD.speech.listen(${JSON.stringify([target])}, { sentence: ${!!sentence}, ms: ${ms} });
    await __play(${JSON.stringify('file://' + audio)}); return await r; })()`);
  writeFileSync(f, JSON.stringify(got));
  return got;
}

// ---------- run ----------
const rows = [], by = {};
for (const c of cases) {
  const audio = wav(c.file);
  if (!existsSync(audio)) continue;
  const kind = c.sentence ? 'sentence' : 'word';
  let got, detail = '';
  try { got = await heard(audio, c.target, c.sentence); } catch (e) { got = { alts: [] }; detail = 'ERROR ' + e.message.split('\n')[0]; }
  const v = got.alts.length ? await browser.evaluate(`LD.speech.judge(${JSON.stringify(got)}, ${JSON.stringify([c.target])}, { sentence: ${!!c.sentence} })`) : { ok: false };
  const pass = v.ok === c.expect;
  const k = `${kind} ${c.expect ? 'right' : 'wrong'}`;
  by[k] ??= [0, 0]; by[k][0] += pass; by[k][1]++;
  rows.push({ kind, set: c.set, say: c.say, target: c.target, speaker: c.speaker, expect: c.expect, heard: got.alts, ok: v.ok, close: !!v.close, score: v.score, pass, note: c.note, detail });
  if (!pass && process.env.FAILS) console.log(`FAIL ${kind} ${c.say} [${c.speaker}]${c.note ? ` (${c.note} → ${c.target})` : ''} → heard ${JSON.stringify(got.alts[0] || '')}${v.close ? ' close' : ''}${v.score != null ? ` ${Math.round(v.score * 100)}%` : ''} ${detail}`);
}
await browser.close();
console.log(Object.entries(by).sort().map(([k, [p, n]]) => `  ${lang} ${variant} ${k.padEnd(16)} ${String(p).padStart(3)}/${n}  ${Math.round(100 * p / n)}%`).join('\n'));
writeFileSync(join(here, `last-run-${lang}-${variant}${process.env.TAG ? '-' + process.env.TAG : ''}.json`), JSON.stringify(rows, null, 1));
