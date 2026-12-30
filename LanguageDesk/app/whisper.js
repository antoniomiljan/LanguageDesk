// Offline speech recognition: Whisper (base, multilingual) running on this PC through ONNX Runtime (WebAssembly).
// Nothing leaves the machine: the model files are read from the install folder, which LanguageDesk.exe serves at
// https://languagedesk.example/ (from file://, Chromium needs --allow-file-access-from-files).
import { pipeline, env, Tensor } from './vendor/whisper/transformers.min.js';

const base = new URL('./', import.meta.url).href;

// fetch() refuses file:// URLs even with that switch; XMLHttpRequest doesn't, and reads the local address the same way
function readFile(url) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.onload = () => (x.response && x.response.byteLength ? res(x.response) : rej(new Error(`missing ${url}`)));
    x.onerror = () => rej(new Error(`can't read ${url}`));
    x.send();
  });
}

// The library counts any http(s) address as "remote", so from LanguageDesk's local address its "remote" host is the
// desk's own models folder (and env.fetch below refuses every other address); from file:// it is a local path.
const fromFile = base.startsWith('file:');
env.allowLocalModels = fromFile;
env.localModelPath = base + 'models/';
env.allowRemoteModels = !fromFile;
env.remoteHost = base + 'models/';
env.remotePathTemplate = '{model}/';
env.useBrowserCache = false;
env.fetch = async (url) => {
  const u = String(url);
  if (!u.startsWith(base)) throw new Error('the offline recognizer never uses the internet');
  const buf = await readFile(u);
  return new Response(buf, { status: 200, headers: { 'content-length': String(buf.byteLength) } });
};
const wasm = env.backends.onnx.wasm;
// threads need a cross-origin-isolated page (LanguageDesk serves it so); a file:// page can't be one
wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
wasm.proxy = false;

let asr = null;
export function load(progress) {
  if (!asr) {
    asr = (async () => {
      wasm.wasmBinary = await readFile(base + 'vendor/whisper/ort-wasm-simd-threaded.asyncify.wasm');
      wasm.wasmPaths = base + 'vendor/whisper/';
      return pipeline('automatic-speech-recognition', 'whisper-base', { dtype: 'q8', device: 'wasm', progress_callback: progress });
    })();
    asr.catch(() => (asr = null));
  }
  return asr;
}

// Whisper writes Chinese in traditional characters about as often as simplified; the desk teaches simplified.
// models/t2s.json maps each traditional character to its simplified form (built from CC-CEDICT).
let t2s = null;
async function simplified(text) {
  t2s ??= readFile(base + 'models/t2s.json').then((b) => JSON.parse(new TextDecoder().decode(b)));
  const map = await t2s;
  return [...text].map((c) => map[c] || c).join('');
}

// samples: 16 kHz mono Float32Array; language: 'norwegian', 'chinese', 'japanese', 'german', 'spanish' or 'french'
// hint: the expected answer, given to Whisper as "previous text" so a short word isn't guessed as English
// check: texts to score against the recording too (see score below); the result then has .fit. Either a list, or
// { texts, skip } where skip(text) says the written answer is already right, so the scoring can be left out.
export async function transcribe(samples, language, hint = '', check = []) {
  const texts = Array.isArray(check) ? check : check.texts || [], skip = Array.isArray(check) ? null : check.skip;
  const p = await load();
  const tk = p.tokenizer, id = (t) => tk.convert_tokens_to_ids(t);
  const head = [...(hint ? [id('<|startofprev|>'), ...tk.encode(' ' + hint, { add_special_tokens: false })] : []),
    id('<|startoftranscript|>'), id({ chinese: '<|zh|>', japanese: '<|ja|>', german: '<|de|>', spanish: '<|es|>', french: '<|fr|>' }[language] || '<|no|>'), id('<|transcribe|>'), id('<|notimestamps|>')];
  let text, enc;
  const { input_features } = await p.processor(samples);
  if (hint) {
    // generate runs the encoder itself (it ignores encoder_outputs handed to it), so keep what it computed for scoring
    const prep = p.model._prepare_encoder_decoder_kwargs_for_generation;
    p.model._prepare_encoder_decoder_kwargs_for_generation = async (a) => { const r = await prep.call(p.model, a); enc = r.encoder_outputs; return r; };
    let out;
    try { out = await p.model.generate({ inputs: input_features, decoder_input_ids: head, max_new_tokens: 64 }); }
    finally { p.model._prepare_encoder_decoder_kwargs_for_generation = prep; }
    text = tk.decode(out[0].tolist().slice(head.length), { skip_special_tokens: true });
  } else {
    text = (await p(samples, { language, task: 'transcribe' })).text || '';
  }
  text = text.trim();
  // on unclear audio Whisper can loop ("er er er er …"): that's nothing heard, not an answer
  if (/(\S+)(?:[\s,.、。，]+\1){3,}/i.test(text) || /(.{1,8}?)\1{4,}/.test(text)) text = '';
  const result = language === 'chinese' ? await simplified(text) : text;
  if (!texts.length || !result || skip?.(String(result))) return result;
  if (!enc) ({ encoder_outputs: enc } = await p.model._prepare_encoder_decoder_kwargs_for_generation({ model_inputs: { input_features }, generation_config: { guidance_scale: null } }));
  // Forced scoring: how likely Whisper finds each text in check for this recording, next to what it wrote
  // itself. A short word said right is often written as a near-homophone (二 as み, 十 as 2) yet still
  // scores close to the free answer when forced; another word scores far lower.
  const start = await prefix(p, enc, head);
  const free = await logProb(p, enc, start, text), scores = [];
  for (const t of texts) scores.push(await logProb(p, enc, start, t));   // one at a time: a wasm session runs one call at once
  return Object.assign(new String(result), { fit: { free, scores } });
}

const T = (ids) => new Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]);
// a step's cache for the next step; after the first step the recording's part (encoder.*) stays as it was
function pasts(out, prev) {
  const p = { ...prev };
  for (const [k, v] of Object.entries(out)) if (k.startsWith('present') && !(prev && k.includes('encoder'))) p[k.replace('present', 'past_key_values')] = v;
  return p;
}
function logSoftmax(d, V, i, tok) {
  let m = -Infinity, z = 0;
  for (let v = 0; v < V; v++) m = Math.max(m, d[i * V + v]);
  for (let v = 0; v < V; v++) z += Math.exp(d[i * V + v] - m);
  return d[i * V + tok] - m - Math.log(z);
}
// The start of every scored text is the same (prompt, language, task), and the decoder's view of the recording
// (cross-attention) doesn't depend on the text: run both once and keep them, so each text costs only a few
// one-token steps. Steps go one token at a time because the cached decoder is built for single-token steps.
async function prefix(p, enc, head) {
  const out = await p.model.forward({ encoder_outputs: enc, decoder_input_ids: T(head) });
  const V = out.logits.dims[2];
  return { past: pasts(out, null), V, last: out.logits.data.slice((head.length - 1) * V, head.length * V) };
}

async function logProb(p, enc, start, text) {
  const tk = p.tokenizer, ids = [...tk.encode(text, { add_special_tokens: false }), tk.convert_tokens_to_ids('<|endoftext|>')];
  let sum = logSoftmax(start.last, start.V, 0, ids[0]), past = start.past;
  for (let i = 0; i < ids.length - 1; i++) {
    const out = await p.model.forward({ encoder_outputs: enc, past_key_values: past, decoder_input_ids: T([ids[i]]) });
    sum += logSoftmax(out.logits.data, start.V, 0, ids[i + 1]);
    if (i < ids.length - 2) past = pasts(out, past);
  }
  return sum;
}
