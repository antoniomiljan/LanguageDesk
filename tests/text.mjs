// Every interface text the code asks for is in text/en.js: the literal keys (t('…'), LD.t('…')), both sides of
// t(x ? '…' : '…'), and the alphabet desk's K('…'), which is <profile>.… for each profile (de, no; the welcome
// texts only for a profile with welcome: true). Comments and keys built from parts ('lang.' + code) are left out.
//   node tests/text.mjs
import { readFileSync } from 'node:fs';
import { app, check, failed } from './browser.mjs';

const T = {};
globalThis.LD = { text: (t) => Object.assign(T, t) };
new Function(readFileSync(`${app}/shared/text/en.js`, 'utf8'))();
const files = ['shared/core.js', 'shared/levels.js', 'shared/alpha.js', 'de/desk.js', 'no/desk.js', 'zh/desk.js', 'ja/desk.js'];
const missing = [];
let used = 0;
for (const f of files) {
  const src = readFileSync(`${app}/${f}`, 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const keys = new Set();
  for (const m of src.matchAll(/\b(?:LD\.)?t\(\s*'([^']+)'(?!\s*\+)/g)) keys.add(m[1]);
  for (const m of src.matchAll(/\b(?:LD\.)?t\([^'`()]*\?\s*'([^']+)'\s*:\s*'([^']+)'/g)) { keys.add(m[1]); keys.add(m[2]); }
  if (f === 'shared/alpha.js') for (const m of src.matchAll(/\bK\(\s*'([^']+)'/g)) for (const p of ['de', 'no']) {
    if (m[1].startsWith('welcome') && !readFileSync(`${app}/${p}/desk.js`, 'utf8').includes('welcome: true')) continue;
    keys.add(`${p}.${m[1]}`);
  }
  for (const k of keys) if (!(k in T)) missing.push(`${f}: ${k}`);
  used += keys.size;
}
check(`text/en.js has all ${used} texts the code asks for (${Object.keys(T).length} in the table)`, !missing.length, missing);
process.exit(failed() ? 1 : 0);
