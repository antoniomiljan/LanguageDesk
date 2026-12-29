// Placement test check: a simulated learner who knows the first KNOW words of the desk (misreads a few) takes the
// level test on a fresh profile. Prints the level it lands on and how many questions it took.
//   node placement.mjs <page.html> <KNOW> [scratch]
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const page = process.argv[2], KNOW = +process.argv[3], scratch = process.argv[4] || "/tmp";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const prof = mkdtempSync(join(scratch, 'prof-'));
const chrome = spawn('chromium', ['--headless=new', `--user-data-dir=${prof}`, '--remote-debugging-port=0', '--no-first-run',
  '--allow-file-access-from-files', '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
let port;
for (let i = 0; i < 100 && !port; i++) { await sleep(100); try { port = readFileSync(join(prof, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const waiting = new Map(), errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (waiting.has(d.id)) { waiting.get(d.id)(d); waiting.delete(d.id); }
  if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.description || a.value).join(' '));
};
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => {
  const d = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text);
  return d.result.result.value;
};
await send('Runtime.enable'); await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: `file://${page}` });
for (let i = 0; i < 300; i++) { await sleep(100); if (await ev('!!document.querySelector(".levelpick")').catch(() => false)) break; }
if (!(await ev("!!document.querySelector(\".levelpick\")"))) { console.log("no level picker:", errors, await ev("document.querySelector(\".stage\")?.innerText.slice(0, 300)")); process.exit(1); }
await ev('LD.S.settings.sound = false; document.querySelector(".levelpick .test").click(); true');
let asked = 0;
for (let n = 0; n < 200; n++) {
  await sleep(120);
  const r = await ev(`(() => {
    const c = document.querySelector('.stage .card:last-child');
    const kind = c?.querySelector('.kind')?.textContent || '';
    if (!kind.startsWith('Level test')) return { done: true, title: c?.querySelector('h2')?.textContent || '' };
    const btns = [...c.querySelectorAll('button.choice:not([disabled])')];
    if (!btns.length) return { wait: true };
    const pr = c.querySelector('.prompt').cloneNode(true); pr.querySelectorAll('rt').forEach((r) => r.remove());
    const prompt = pr.textContent.trim(), texts = btns.map((b) => b.textContent.slice(1));
    // the word asked: written as shown, and its meaning is one of the options
    const W = LD.DATA.words, i = W.findIndex((w) => texts.includes(w.m[0]) && [w.w, w.s, w.r].some((x) => x && prompt.replace(/^～/, '') === x));
    const knows = i >= 0 && i < ${KNOW} ? Math.random() > 0.05 : Math.random() < 0.05;
    const right = btns.find((b) => b.textContent.slice(1) === W[i]?.m[0]);
    (knows && right ? right : btns[btns.length - 1]).click();
    return { asked: true, i, kind, prompt, knows, found: !!right, opts: btns.map((b) => b.textContent) };
  })()`);
  if (r.done) { console.log(`KNOW ${KNOW}: ${r.title} after ${asked} questions; cuts ${JSON.stringify(await ev('LD.DATA.cuts || null'))}`); break; }
  if (r.asked) { asked++; if (process.env.DEBUG) console.log(JSON.stringify(r)); }
}
console.log('errors', JSON.stringify(errors));
ws.close(); chrome.kill(); await sleep(300); rmSync(prof, { recursive: true, force: true });
