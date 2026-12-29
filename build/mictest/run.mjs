// Mic-free test of LanguageDesk's speaking features. Each recording is fed to headless Chromium as its
// microphone and the desk's own code listens: LD.recordPitch for the tone trace, LD.hear with offline Whisper
// for speech. Tone recordings are judged by judgeTones() taken from zh/desk.js itself.
//
//   node run.mjs [tones|speech] [clean|noisy|quiet] [filter text]
//   SET=real    use recordings of real people (fetch-real.py) instead of the Piper voices (make-audio.sh)
//   BEFORE=1    test the desk as it was before the 2026-12-21 changes (*.before files)
//   CASES=path  another case list (e.g. real/cases-sentences.json while the download is still going)
//   CURVE=1     print each pitch curve (semitones above 100 Hz)
//
// Pitch points are cached in cache/ (per recording, variant and core.js version), so judging changes to the
// tone checker re-runs in seconds; a change to core.js records again.
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync, existsSync, cpSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kit = join(here, '../..');
const SET = process.env.SET || 'tts', BEFORE = !!process.env.BEFORE;
const cases = JSON.parse(readFileSync(process.env.CASES || join(here, SET === 'real' ? 'real/cases.json' : 'cases.json'), 'utf8'));
const [onlyKind, onlyVariant, filter] = process.argv.slice(2).map((a) => a || undefined);
const variants = onlyVariant ? [onlyVariant] : ['clean', 'noisy', 'quiet'];
const scratch = process.env.MICTEST_TMP || tmpdir();
const md5 = (s) => createHash('md5').update(s).digest('hex').slice(0, 10);

// The desk with the VM-only Whisper extra laid over it, like the VM's copy
const stage = join(scratch, 'mictest-stage');
rmSync(stage, { recursive: true, force: true });
cpSync(join(kit, 'LanguageDesk'), stage, { recursive: true });
cpSync(join(kit, 'build/whisper-extra/LanguageDesk'), stage, { recursive: true });
if (BEFORE) {
  cpSync(join(here, 'core.js.before'), join(stage, 'app/core.js'));
  cpSync(join(here, 'zh-desk.js.before'), join(stage, 'app/zh/desk.js'));
  cpSync(join(here, 'whisper.js.before'), join(stage, 'app/whisper.js'));
}
if (process.env.WHISPER) cpSync(process.env.WHISPER, join(stage, 'app/whisper.js'));   // compare another whisper.js
// whisper.js too: a change there can change what's heard
// comments don't change what Whisper hears, so a wording change keeps the cache
const code = (s) => s.replace(/^[ \t]*\/\/.*\n/gm, '');
const coreVersion = md5(code(readFileSync(join(stage, 'app/core.js'), 'utf8')) + code(readFileSync(join(stage, 'app/whisper.js'), 'utf8')));

// ---------- tone judging, from the Chinese desk itself ----------
const zhDesk = readFileSync(join(stage, 'app/zh/desk.js'), 'utf8');
let judge;
if (BEFORE) {
  const src = zhDesk.match(/  function classify\(points\) \{[\s\S]*?\n  \}\n/)[0];
  const classify = new Function(`${src}; return classify;`)();
  judge = (pts, target) => {   // the old inline rule from sayToneTask()
    const voiced = pts.filter((p) => p.hz > 0);
    if (voiced.length < 8) return null;
    const t0 = voiced[0].t, seg = (voiced[voiced.length - 1].t - t0) / target.length;
    const heard = target.map((_, i) => classify(voiced.filter((p) => p.t >= t0 + i * seg && p.t <= t0 + (i + 1) * seg)));
    return { ok: heard.every((x, i) => x === target[i] || (target[i] === 3 && i < target.length - 1 && (x === 1 || x === 3))), heard };
  };
} else {
  const block = zhDesk.split('// TONE-ANALYSIS-START')[1].split('// TONE-ANALYSIS-END')[0];
  judge = new Function(`${block}; return judgeTones;`)();
}
const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
const voiceMid = (pts) => { const v = pts.filter((p) => p.hz > 0).map((p) => 12 * Math.log2(p.hz / 100)); return v.length ? median(v) : null; };

// ---------- speech scoring: as the desks do it ----------
// Chinese sentence: LCS >= 80 %; Norwegian: words >= 80 %, a single word must be among the words heard
function lcs(a, b) {
  const dp = Array(b.length + 1).fill(0);
  for (const x of a) { let prev = 0; for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = x === b[j - 1] ? prev + 1 : Math.max(dp[j], dp[j - 1]); prev = tmp; } }
  return dp[b.length];
}
const norm = (s) => s.toLowerCase().replace(/[.,!?;:"«»“”]/g, '').replace(/\s+/g, ' ').trim();
// The new Chinese desk compares by sound: its SOUND-MATCH block, run here with the desk's own data
let zhSound = null;
if (!BEFORE) {
  let D; globalThis.LD = { data: (d) => (D = d) };
  new Function(readFileSync(join(stage, 'app/zh/data.js'), 'utf8'))();
  const block = zhDesk.split('// SOUND-MATCH-START')[1].split('// SOUND-MATCH-END')[0];
  const f = new Function(`${block}; return { soundIndex, soundMatch, soundHas };`)();
  zhSound = { ...f, idx: f.soundIndex(D.words, D.chars) };
}
// NEAR=1: a Norwegian word card also passes when what was heard is one letter off (two for long words)
function lev(a, b) {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) { const tmp = dp[j]; dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
  }
  return dp[b.length];
}
const nearWord = (g, t) => t.length >= 4 && lev(g, t) <= (t.length >= 8 ? 2 : 1);
function judgeSpeech(lang, heard, target) {
  if (!heard) return false;
  if (lang === 'zh' && zhSound) {
    const t = target.replace(/[^\p{Script=Han}]/gu, '');
    return t.length <= 2 ? zhSound.soundHas(heard, t, zhSound.idx) : zhSound.soundMatch(heard, t, zhSound.idx).score >= 0.8;
  }
  if (lang === 'zh') {
    const c = (s) => s.replace(/[，。！？、\s,.!?]/g, '');
    if (c(target).length <= 2) return c(heard).includes(c(target));   // word cards: the word must be in it
    return lcs(c(heard), c(target)) / c(target).length >= 0.8;
  }
  const want = norm(target).split(' '), got = norm(heard).split(' ');
  if (want.length === 1 && process.env.NEAR) return got.some((g) => g === want[0] || nearWord(g, want[0]));
  if (want.length === 1) return got.includes(want[0]);
  return want.filter((x) => got.includes(x)).length / want.length >= 0.8;
}

// ---------- audio ----------
function realWav(file, v) {
  const clean = join(here, 'real/audio', file + '.wav');
  if (v === 'clean') return clean;
  const out = join(here, 'real/audio', `${file}.${v}.wav`);
  if (!existsSync(out) && existsSync(clean)) {
    const args = v === 'noisy'
      ? ['-i', clean, '-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.06:r=48000', '-filter_complex', '[0][1]amix=inputs=2:duration=first:normalize=0']
      : ['-i', clean, '-af', 'volume=-24dB'];
    execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-y', ...args, out]);
  }
  return out;
}
const wav = (c, v) => c.file ? realWav(c.file, v) : join(here, 'audio', md5(`${c.lang || 'zh'}|${c.say}`) + `.${v}.wav`);

// ---------- browser ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// audio: a WAV used as Chromium's fake microphone device; or null for a page whose microphone is replaced by
// a stream that __play(url) feeds (one browser, with Whisper loaded once, takes many recordings in turn)
async function openBrowser(audio, page) {
  const prof = mkdtempSync(join(scratch, 'mictest-prof-'));
  const chrome = spawn('chromium', [
    '--headless=new', `--user-data-dir=${prof}`, '--remote-debugging-port=0', '--no-first-run',
    '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    ...(audio ? [`--use-file-for-fake-audio-capture=${audio}%noloop`] : []),
    '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required', 'about:blank',
  ], { stdio: 'ignore' });
  const close = async () => { chrome.kill(); await sleep(200); rmSync(prof, { recursive: true, force: true }); };
  try {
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
    await send('Page.navigate', { url: `file://${stage}/app/${page}?whisper=1` });
    for (let i = 0; i < 100; i++) { await sleep(100); if (await evaluate('typeof LD === "object" && document.readyState === "complete"')) break; }
    if (!audio) await evaluate(`(() => {
      const ctx = new AudioContext({ sampleRate: 48000 }), dest = ctx.createMediaStreamDestination();
      navigator.mediaDevices.getUserMedia = async () => dest.stream;
      window.__play = async (url) => {
        const data = await new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('GET', url); x.responseType = 'arraybuffer'; x.onload = () => res(x.response); x.onerror = rej; x.send(); });
        const s = ctx.createBufferSource(); s.buffer = await ctx.decodeAudioData(data); s.connect(dest); await ctx.resume(); s.start();
      };
    })()`);
    return { evaluate, close: async () => { ws.close(); await close(); } };
  } catch (e) { await close(); throw e; }
}
const shared = {};
// Runs expr with `audio` as the microphone: a fresh browser per recording for the Piper set (Chromium's real
// fake-device path), or a shared browser per page that plays the recording into its microphone (real set)
// VM=1: the desk in the Windows VM's own Edge (debug port forwarded to 127.0.0.1:9333); the recording is played
// into the VM's microphone, a PipeWire source (ldmic) fed by the null sink ldtest. See README.txt.
async function vmPage(page) {
  const target = (await (await fetch('http://127.0.0.1:9333/json/list')).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl.replace(':9222/', ':9333/'));
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const evaluate = async (expr) => {
    const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text);
    return d.result.result.value;
  };
  await send('Page.enable');
  await send('Page.navigate', { url: `${process.env.VM_DESK}/app/${page}?whisper=1` });
  for (let i = 0; i < 100; i++) { await sleep(200); try { if (await evaluate('typeof LD === "object" && document.readyState === "complete"')) break; } catch {} }
  // Edge asks for the microphone on every page load of a file:// page: press Allow (VM_ALLOW = a command that clicks it)
  const asked = evaluate('LD.mic().then(() => "ok", (e) => String(e))');
  await sleep(2500);
  if (process.env.VM_ALLOW) execFileSync('sh', ['-c', process.env.VM_ALLOW]);
  console.log('microphone:', await asked);
  return { evaluate, close: async () => ws.close() };
}
const vmCurrent = { page: null, b: null };
async function listen(audio, page, expr) {
  if (process.env.VM) {
    if (vmCurrent.page !== page) { if (vmCurrent.b) await vmCurrent.b.close(); vmCurrent.b = await vmPage(page); vmCurrent.page = page; }
    const r = vmCurrent.b.evaluate(expr);
    await sleep(1200);
    execFileSync('paplay', ['--device=ldtest', audio]);
    return await r;
  }
  if (SET !== 'real') {
    const b = await openBrowser(audio, page);
    try { return await b.evaluate(expr); } finally { await b.close(); }
  }
  shared[page] ??= openBrowser(null, page);
  const { evaluate } = await shared[page];
  return evaluate(`(async () => { const r = (async () => ${expr})(); await __play(${JSON.stringify('file://' + audio)}); return await r; })()`);
}

// ---------- tones ----------
const cacheDir = join(here, 'cache');
mkdirSync(cacheDir, { recursive: true });
async function pitchOf(c, v) {
  const audio = wav(c, v);
  if (!existsSync(audio)) return undefined;
  const f = join(cacheDir, `${md5(audio)}-${coreVersion}${process.env.VM ? "-vm" : ""}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'));
  // the old recordPitch ran for a fixed time from the click; the new one waits for the voice
  const ms = BEFORE ? c.target.length * 700 + 500 : c.target.length * 900 + 800;
  const pts = await listen(audio, 'zh.html', `LD.recordPitch(${ms})`);
  writeFileSync(f, JSON.stringify(pts));
  return pts;
}

const rows = [];
function report(kind, v, c, mode, r, extra = '') {
  const pass = r.ok === c.expect;
  rows.push({ kind, variant: v, mode, say: c.say, speaker: c.speaker, target: c.target, expect: c.expect, ok: r.ok, heard: r.heard, pass });
  if (!pass || process.env.ALL)
    console.log(`${pass ? 'PASS' : 'FAIL'}  ${kind} ${v} ${mode}  ${c.say} ${Array.isArray(c.target) ? c.target.join('') : ''}${c.speaker ? ` [${c.speaker}]` : ''}${c.note ? ` (${c.note})` : ''}  → heard ${r.heard}, ${r.ok ? 'accepted' : 'rejected'}${extra}`);
}
const label = (c) => `${c.say} ${c.speaker || ''} ${c.note || ''} ${Array.isArray(c.target) ? c.target.join('') : c.target}`;

for (const v of variants) {
  if (!onlyKind || onlyKind === 'tones') {
    const list = cases.tones.filter((c) => !filter || label(c).includes(filter));
    const pts = new Map();
    for (const c of list) {
      try { pts.set(c, await pitchOf(c, v)); } catch (e) { console.log(`ERROR ${c.say}: ${e.message.split('\n')[0]}`); }
    }
    // the voice as the desk would know it after a few tries: the middle of the speaker's other recordings
    const mids = {};
    for (const [c, p] of pts) if (p && voiceMid(p) != null) (mids[c.speaker || 'piper'] ??= {})[c.file || c.say] = voiceMid(p);
    for (const [c, p] of pts) {
      if (!p) { console.log(`skip ${c.say}: no audio`); continue; }
      if (process.env.CURVE) console.log('   curve', c.say, p.filter((x) => x.hz > 0).map((x) => Math.round(12 * Math.log2(x.hz / 100))).join(' '));
      const own = mids[c.speaker || 'piper'] || {};
      const others = Object.entries(own).filter(([k]) => k !== (c.file || c.say)).map(([, m]) => m);
      const modes = BEFORE ? { before: null } : { first: null, ...(others.length >= 3 ? { calibrated: median(others) } : {}) };
      for (const [mode, ref] of Object.entries(modes)) {
        const r = judge(p, c.target, { ref, text: c.say });
        report('tones', v, c, mode, r ? { ok: r.ok, heard: r.heard.map((x) => x ?? '?').join('+') } : { ok: false, heard: 'no voice' });
      }
    }
  }
  if (!onlyKind || onlyKind === 'speech') {
    for (const c of cases.speech.filter((c) => !filter || label(c).includes(filter))) {
      const audio = wav(c, v);
      if (!existsSync(audio)) { console.log(`skip ${c.say}: no audio`); continue; }
      let r;
      try {
        const word = c.lang === 'zh' ? c.target.replace(/[^\p{Script=Han}]/gu, '').length <= 4 : !c.target.trim().includes(' ');
        const hint = process.env.HINT && word ? c.target : '';
        const heard = await listen(audio, c.lang === 'zh' ? 'zh.html' : 'no.html',
          `(async () => { LD.S.settings.mic = true; LD.S.settings.check = 'whisper'; return (await LD.hear('${c.lang === 'zh' ? 'zh-CN' : 'nb-NO'}', 9000, ${JSON.stringify(hint)}))[0] || ''; })()`);
        r = { ok: judgeSpeech(c.lang, heard, c.target), heard: JSON.stringify(heard) };
      } catch (e) { r = { ok: false, heard: 'ERROR ' + e.message.split('\n')[0] }; }
      report('speech', v, c, c.lang, r);
    }
  }
}
for (const b of Object.values(shared)) await (await b).close();
if (vmCurrent.b) await vmCurrent.b.close();

const by = {};
for (const r of rows) { const k = `${r.kind} ${r.variant} ${r.mode} ${r.expect ? 'right' : 'wrong'}`; by[k] ??= [0, 0]; by[k][0] += r.pass; by[k][1]++; }
console.log('\n' + Object.entries(by).map(([k, [p, n]]) => `  ${k.padEnd(32)} ${String(p).padStart(4)}/${n}  ${Math.round(100 * p / n)}%`).join('\n'));
writeFileSync(join(here, `last-run-${SET}${BEFORE ? "-before" : ""}${process.env.TAG ? "-" + process.env.TAG : ""}.json`), JSON.stringify(rows, null, 1));
process.exit(rows.some((r) => !r.pass) ? 1 : 0);
