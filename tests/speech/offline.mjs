// Fast offline check of the tone pipeline on the real recordings: decodes each WAV with ffmpeg, runs the pitch
// tracker the way LD.recordPitch does (a 2048-sample window every 12 ms at 48 kHz) and judges with judgeTones()
// from zh/desk.js. For trying tracker settings quickly; run.mjs (the real browser path) has the final word.
//   node offline.mjs [clean|noisy|quiet]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const kit = join(here, '../..');
const variant = process.argv[2] || 'clean';
const cases = JSON.parse(readFileSync(join(here, 'real/cases.json'), 'utf8')).tones;
const desk = readFileSync(join(kit, 'LanguageDesk/app/zh/desk.js'), 'utf8');
const { judgeTones, voiceSpan } = new Function(`${desk.split('// TONE-ANALYSIS-START')[1].split('// TONE-ANALYSIS-END')[0]}; return { judgeTones, voiceSpan };`)();
const core = readFileSync(join(kit, 'LanguageDesk/app/shared/core.js'), 'utf8');
// the tracker straight from core.js: everything between these two markers
const tracker = new Function(`${core.split('// PITCH-TRACKER-START')[1].split('// PITCH-TRACKER-END')[0]}; return { rmsOf, yin, Tracker };`)();

const RATE = 48000, HOP = 576, N = 2048;
function track(file) {
  const path = join(here, 'real/audio', variant === 'clean' ? `${file}.wav` : `${file}.${variant}.wav`);
  const b = execFileSync('ffmpeg', ['-nostdin', '-loglevel', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-']);
  const x = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
  const t = new tracker.Tracker(RATE), out = [];
  for (let s = 0; s + N <= x.length; s += HOP) out.push({ t: (s / RATE) * 1000, ...t.frame(x.subarray(s, s + N)) });
  return out;
}
const median = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1];
const pts = new Map(), mids = {};
for (const c of cases) {
  if (!pts.has(c.file)) pts.set(c.file, track(c.file));
  const sp = voiceSpan(pts.get(c.file));
  if (sp) (mids[c.speaker] ??= {})[c.file] = sp;
}
const by = {}, fails = [];
for (const c of cases) {
  const p = pts.get(c.file);
  const others = Object.entries(mids[c.speaker] || {}).filter(([k]) => k !== c.file).map(([, m]) => m);
  const span = others.length >= 3 ? [median(others.map((x) => x[0])), median(others.map((x) => x[1]))] : undefined;
  for (const [mode, sp] of [['first', null], ['calibrated', span]]) {
    if (sp === undefined) continue;
    const r = judgeTones(p, c.target, { span: sp, text: c.say, ...(process.env.MARGIN ? { margin: +process.env.MARGIN } : {}) });
    const ok = r ? r.ok : false, pass = ok === c.expect;
    const k = `${mode} ${c.expect ? 'right' : 'wrong'}`;
    by[k] ??= [0, 0]; by[k][0] += pass; by[k][1]++;
    if (!pass && mode === 'calibrated') fails.push(`${c.say} ${c.target.join('')} [${c.speaker}] heard ${r ? r.heard.map((x) => x ?? '?').join('+') : 'no voice'}${c.expect ? '' : ' (wrong target)'}`);
    if (process.env.CURVE && mode === 'first') console.log('curve', c.say, c.target.join(''), p.filter((q) => q.hz > 0).map((q) => Math.round(12 * Math.log2(q.hz / 100))).join(' '));
  }
}
if (process.env.FAILS) console.log(fails.join('\n'));
const voiced = [...pts.values()].map((p) => p.filter((q) => q.hz > 0).length);
console.log(`${variant}: voiced frames per word median ${median(voiced)}, min ${Math.min(...voiced)}`);
for (const [k, [p, n]] of Object.entries(by)) console.log(`  ${k.padEnd(18)} ${p}/${n}  ${Math.round(100 * p / n)}%`);
