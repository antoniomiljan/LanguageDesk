// A headless Chromium on a throwaway profile, driven over the DevTools protocol, for the desk tests.
// CHROME=<program> picks the browser (else the first of chromium, chromium-browser, google-chrome on the PATH);
// CHROME_FLAGS="<flags>" adds to its command line (GitHub Actions: --no-sandbox, as its runners block Chrome's sandbox);
// SCRATCH=<folder> holds the profile (else the system's temp folder). The browser is closed and its profile removed
// when the test ends, also when it fails.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const app = join(dirname(fileURLToPath(import.meta.url)), '../LanguageDesk/app');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function program() {
  if (process.env.CHROME) return process.env.CHROME;
  for (const p of ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable'])
    if (spawnSync('which', [p]).status === 0) return p;
  throw new Error('no Chromium or Chrome found: set CHROME=<program>');
}

// seed: make Math.random repeatable on every page (the desks and the simulated learners pick at random)
export async function browser({ width = 1600, height = 1000, seed = null } = {}) {
  const prof = mkdtempSync(join(process.env.SCRATCH || tmpdir(), 'ld-test-'));
  const chrome = spawn(program(), ['--headless=new', `--user-data-dir=${prof}`, '--remote-debugging-port=0', '--no-first-run',
    '--no-default-browser-check', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required',
    `--window-size=${width},${height}`, ...(process.env.CHROME_FLAGS || '').split(' ').filter(Boolean), 'about:blank'], { stdio: 'ignore' });
  const gone = () => { try { chrome.kill(); } catch {} try { rmSync(prof, { recursive: true, force: true }); } catch {} };
  process.on('exit', gone);
  let port;
  for (let i = 0; i < 150 && !port; i++) { await sleep(100); try { port = readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
  if (!port) { gone(); throw new Error('the browser did not start'); }
  const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map(), errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push('console: ' + d.params.args.map((a) => a.description || a.value).join(' '));
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  // the value of an expression on the page (awaited); an exception on the page is thrown here
  const ev = async (expression) => {
    const d = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text);
    return d.result?.result?.value;
  };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  if (seed != null) await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => { let s = ${seed >>> 0} || 1;
    Math.random = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();` });
  // a desk page (de, no, zh, ja), ready once its word list is in and the first card is up
  const desk = async (lang, query = '') => {
    await send('Page.navigate', { url: `file://${app}/${lang}.html${query}` });
    await sleep(300);
    for (let i = 0; i < 300; i++) { await sleep(100); if (await ev(`typeof LD === "object" && !!(LD.DATA && LD.S && document.querySelector(".stage .card"))`).catch(() => false)) break; }
    await sleep(400);
  };
  const close = async () => { ws.close(); gone(); await sleep(200); };
  return { send, ev, errors, desk, close, prof };
}

// test output: "ok   …" or "FAIL …"; failed() is how many failed so far
let fails = 0;
export function check(what, ok, info) {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok || info === undefined ? '' : '  ' + JSON.stringify(info).slice(0, 600)}`);
  if (!ok) fails++;
  return ok;
}
export const failed = () => fails;
