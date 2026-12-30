// Spanish desk: a profile of shared/alpha.js. What Spanish adds to the method: five pure vowels, the letters that
// sound different, written stress; nouns with el / la (and el before a stressed a: el agua); verbs conjugated
// for six persons in four tenses, adjective agreement, drilled by generating forms (grammar.js).
'use strict';
(() => {
  const { h, pick } = LD;
  // typed without accents: both sides are folded, so "esta" matches "está" (ñ stays a letter of its own)
  const fold = (s) => s.normalize('NFD').replace(/[\u0301\u0308]/g, '').normalize('NFC');
  const PRON = ['yo', 'tú', 'ella', 'nosotros', 'vosotros', 'ellos'];
  const HABER = ['he', 'has', 'ha', 'hemos', 'habéis', 'han'];
  // vosotros is Spain only: asked less often
  const person = () => pick([0, 0, 1, 1, 2, 2, 3, 3, 4, 5, 5]);

  LD.alphaDesk({
    id: 'es', code: 'es-ES', lang: 'es', langName: 'lang.es', native: 'Español', wallpaper: '../wallpapers/spanish.jpg',
    modes: { study: 'Aprende', sounds: 'Sonidos', read: 'Lee', listen: 'Escucha', speak: 'Habla', forms: 'Formas' },
    words: { wait: 'Un momento…', listening: 'Escuchando…', notYet: 'Todavía no', grammar: 'Gramática' },
    cefr: 'cefr.', grammar: ES_GRAMMAR,
    extras: ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü', '¿', '¡'], vowels: 'aeiouáéíóúü', fold,
    tune: { formsFast: 4500, formsPool: 80, build: [9, 60], read: 250, listen: 200, dictation: [7, 200], shadow: [8, 200] },
    lessons: ({ h, hear, snd }) => [
    { id: 'vowels', title: 'Five pure vowels', body: () => h('div', {},
        h('p', { html: 'Spanish has five vowels and each always sounds the same: short and clean, with no glide like English “go” or “day”. Unstressed vowels keep their sound too.' }),
        snd([
          ['a', 'casa, mapa', 'like “a” in “father”'],
          ['e', 'mesa, leche', 'like “e” in “bed”'],
          ['i', 'sí, vino', 'like “ee” in “see”, but short'],
          ['o', 'como, poco', 'like “o” in “for”, without the r'],
          ['u', 'tú, uno', 'like “oo” in “food”'],
          ['ie · ue', 'tiene, bueno', 'two vowels together glide: “tye-ne”, “bwe-no”']]),
        h('div', { class: 'row' }, ['casa – cosa', 'peso – piso', 'mesa – misa', 'bueno, tiene, ciudad'].map(hear))) },
    { id: 'letters', title: 'Letters that sound different', body: () => h('div', {},
        snd([
          ['h', 'hola, hacer, ahora', 'always silent: “ola”'],
          ['j · g+e/i', 'jamón, gente, ojo', 'a breathy sound from the throat, like a strong h'],
          ['ll · y', 'llamar, calle, yo', 'like English “y” in “yes” (in Argentina, like “sh”)'],
          ['ñ', 'año, niño, España', 'like “ny” in “canyon”'],
          ['r · rr', 'pero – perro, caro – carro', 'r between vowels is a single tap, like the tt in American “butter”; rr and r at the start of a word are rolled'],
          ['b · v', 'vino, bien, haber', 'the same sound; between vowels the lips barely touch'],
          ['c+e/i · z', 'cinco, gracias, zapato', 'like “th” in “think” in most of Spain; like “s” in Latin America and the south of Spain'],
          ['qu · gu', 'queso, guitarra', 'the u is silent: “keso”, “gitarra” (ü is said: pingüino)'],
          ['d between vowels', 'nada, todo, cansado', 'soft, like “th” in “that”']])) },
    { id: 'stress', title: 'Stress and the accent mark', body: () => h('div', {},
        h('p', { html: 'Words ending in a vowel, <b>n</b> or <b>s</b> are stressed on the second-last syllable: <i>ca-sa</i>, <i>ha-blan</i>. Words ending in any other consonant are stressed on the last: <i>ha-blar</i>, <i>ciu-dad</i>. The written accent marks every exception: <i>ca-fé</i>, <i>lá-piz</i>, <i>te-lé-fo-no</i>.' }),
        h('div', { class: 'row' }, ['papa – papá', 'hablo – habló', 'término – termino – terminó'].map(hear)),
        h('p', { class: 'dim', html: 'Some accents only tell two words apart: <i>si</i> (if) and <i>sí</i> (yes), <i>tu</i> (your) and <i>tú</i> (you), <i>el</i> (the) and <i>él</i> (he). Question words always carry one: <i>qué, dónde, cómo</i>.' })) },
    { id: 'speak', title: 'Say it — the desk listens', body: () => h('div', {},
        h('p', { html: 'In <b>Habla</b> and in the reviews, “say it” records you: press <b>● Record</b>, speak, press again, then hear the native voice and yourself one after the other. Judge honestly: the ear you train doing this is what makes your accent better. Nothing leaves this PC. (Settings can switch on automatic checking instead, which sends your voice to Microsoft.)' }),
        h('p', { class: 'dim' }, 'Allow the microphone when Edge asks.')) },
    ],
    // subtitles over-represent crime drama, so a few words never become the word of the day
    grim: /^(matar|muert|morir|asesin|arma|pistola|sangre|disparar|bala|cadáver|policía|cárcel|prisión|guerra|bomba|cuchillo|violar|tortura|droga|drogar)/,
    beyond: {
      A1: 'Listen to music in Spanish with the lyrics open, and try a slow-news podcast for learners.',
      A2: 'Easy-reader books and children’s series in Spanish. Talk to someone for 15 minutes a week, even about simple things.',
      B1: 'Series with Spanish subtitles, news for learners, and the Instituto Cervantes’ DELE sample papers for your level.',
      B2: 'Newspapers and podcasts from Spain and Latin America, and books you would read in English. Get used to more than one accent.',
      C1: 'Live in it: debates, comedy, regional TV. Keep the desk for the rarer words that turn up.',
    },

    setup(X) {
      const { W, CODE, card, done, introduced, checkAgainst, norm, lev, esc } = X;
      // feminine nouns that start with a stressed a take el in the singular: el agua, las aguas
      const elFem = (w) => w.g === 'f' && /^\/ˈa/.test(w.ipa || '');
      const art = (w) => (w.g === 'm' || elFem(w) ? 'el' : w.g === 'f' ? 'la' : w.g === 'mf' ? 'el/la' : '');
      const artPl = (w) => (w.g === 'f' ? 'las' : 'los');
      const cls = (w) => (w.g === 'mf' ? 'gn' : `g${w.g}`);
      const head = (w) => (w.pos === 'noun' && w.g ? `${art(w)} ${w.w}` : w.w);
      const headHTML = (w) => (w.pos === 'noun' && w.g ? `<span class="${cls(w)}">${art(w)}</span> ${w.w}` : w.w);
      const F = (w, k) => (w.f && w.f[k] ? w.f[k].filter(Boolean) : []);
      const accepted = (w) => (w.pos !== 'noun' || !w.g ? [w.w] : art(w).split('/').map((a) => `${a} ${w.w}`));
      const sayFull = (w) => head(w).replace('el/la', 'el');
      const currentLevel = () => X.currentLevel();

      // ---------- speech ----------
      // Whisper writes numbers as digits (10 for diez, 25 for veinticinco)
      const ONES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince',
        'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos', 'veintitres', 'veinticuatro', 'veinticinco',
        'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve'];
      const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
      const numero = (n) => (n < 30 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? ` y ${ONES[n % 10]}` : '') : String(n));
      const said = (s) => fold(norm(String(s))).replace(/[-–]/g, ' ').replace(/\b\d{1,2}\b/g, (d) => numero(+d)).replace(/\s+/g, ' ').trim();
      // How a word sounds, roughly, so Whisper's spelling slips count (bamos for vamos, sapato, ciudá): letters that
      // sound alike in Spanish become one, h goes, double letters go.
      function sonido(s) {
        let k = said(s).replace(/ /g, '');
        for (const [a, b] of [[/ch/g, 'C'], [/h/g, ''], [/v/g, 'b'], [/ll|y(?=[aeiou])/g, 'Y'], [/qu|k|c(?![ei])/g, 'k'], [/z|c/g, 's'],
          [/g(?=[ei])|j/g, 'x'], [/gu(?=[ei])/g, 'g'], [/(.)\1+/g, '$1'], [/d$/, '']]) k = k.replace(a, b);
        return k;
      }
      const ARTS = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']);
      const toks = (s) => said(s).split(' ').filter((t) => t && !ARTS.has(t));
      const bare = (t) => toks(t).join('');
      // what Whisper wrote is itself another word on the list (detectar for detector, marca for marco): then it heard
      // that word, and "close" may not turn it into the one on the card
      let KNOWN = null;
      function otherWord(heard, targets) {
        KNOWN ??= new Set([...W.map((o) => said(o.w)), ...Object.keys(X.FORMS || {}).map(said)]);
        const t = toks(heard), whole = t.join('');
        return !targets.some((x) => bare(x) === whole) && (KNOWN.has(whole) || (t.length === 1 && KNOWN.has(t[0])));
      }
      // the word as said: article left out, split in two or run together with the next word
      function runs(heard) {
        const t = toks(heard), out = [];
        for (let i = 0; i < t.length; i++) for (let j = i + 1; j <= Math.min(t.length, i + 3); j++) out.push(t.slice(i, j).join(''));
        return out;
      }
      const heardWord = (heard, targets) => runs(heard).some((r) => targets.some((t) => r === bare(t)));
      function closeWord(heard, targets) {
        const got = runs(heard).map(sonido);
        return targets.some((t) => { const k = sonido(bare(t)); return k.length >= 3 && got.some((g) => g === k || (k.length >= CLOSE.long && lev(g, k) <= 1)); });
      }
      const CLOSE = { long: 6, sentence: 6 };
      const SMALL = new Set([...ARTS, 'de', 'del', 'a', 'al', 'en', 'y', 'e', 'o', 'u', 'que', 'se', 'me', 'te', 'le', 'lo', 'les', 'nos', 'mi', 'tu', 'su',
        'mis', 'tus', 'sus', 'es', 'por', 'con', 'yo', 'tom']);
      // a sentence: each word heard as itself or close by sound; small words may slip, the others have to be there
      function shadowScore(heard, text) {
        const one = said(heard).split(' ').filter(Boolean), got = [...one, ...one.slice(1).map((t, i) => one[i] + t)], gotK = got.map(sonido);
        const parts = said(text).split(' ').filter(Boolean).map((t) => {
          const k = sonido(t);
          const hit = got.includes(t) || gotK.includes(k) || (k.length >= CLOSE.sentence && gotK.some((g) => lev(g, k) <= 1));
          return { tok: t, hit, small: SMALL.has(t) };
        });
        const score = parts.filter((p) => p.hit).length / (parts.length || 1);
        return { parts, score, ok: score >= SENT.share && parts.every((p) => p.hit || p.small) };
      }
      const SENT = { share: 0.75 };

      function listen(targets, { sentence, ms }) {
        return LD.hear(CODE, ms, targets[0]).then((got) => ({ alts: [...got].map(String) }));
      }
      function judge({ alts }, targets, { sentence }) {
        if (sentence) {
          const best = alts.map((a) => shadowScore(a, targets[0])).sort((x, y) => (y.ok - x.ok) || y.score - x.score)[0];
          const ok = !!best && best.ok, score = best ? best.score : 0;
          return { ok, score, html: `${LD.t('desk.heard', { text: esc(alts[0] || '') })}<br>${(best ? best.parts : []).map((p) => `<span class="${p.hit ? 'good' : p.small ? 'dim' : 'bad'}">${esc(p.tok)}</span>`).join(' ')} — ${Math.round(score * 100)}%` };
        }
        let ok = alts.some((a) => heardWord(a, targets)), close = false;
        if (!ok && alts.length && !otherWord(alts[0], targets) && alts.some((a) => closeWord(a, targets))) ok = close = true;
        return { ok, close, html: LD.t('desk.heard', { text: esc(alts[0] || '') }) + (close ? LD.t('desk.close') : '') };
      }

      // ---------- forms ----------
      function formsTable(w) {
        if (!w.f) return null;
        let rows = [];
        if (w.pos === 'noun') {
          rows = [['', LD.t('es.f.one'), LD.t('es.f.several')], [LD.t('es.f.word'), head(w).replace('el/la', 'el'), F(w, 'pl').length ? `${artPl(w)} ${F(w, 'pl')[0]}` : '']];
          const fem = F(w, 'fem')[0];
          if (fem && /[aeo]$/.test(fem)) rows.push([LD.t('es.f.woman'), `la ${fem}`, `las ${fem}s`]);
        }
        if (w.pos === 'verb') {
          // present and preterite fit the side panel; the other tenses are regular for nearly every verb
          const T = ['pres', 'pret'].filter((k) => F(w, k).length);
          if (!T.length) return null;
          const tr = (r, j) => h('tr', {}, r.map((x, k) => h(j === 0 || k === 0 ? 'th' : 'td', {}, x)));
          const one = (label, text) => h('tr', {}, h('th', {}, label), h('td', { colspan: T.length }, text));
          return h('table', { class: 'forms' }, [['', ...T.map((k) => LD.t(`es.t.${k}`))], ...PRON.map((p, i) => [p, ...T.map((k) => (w.f[k] || [])[i] || '')])].map(tr),
            F(w, 'part').length ? one(LD.t('es.f.done'), `he ${F(w, 'part')[0]}`) : '', F(w, 'ger').length ? one(LD.t('es.f.doing'), `estoy ${F(w, 'ger')[0]}`) : '');
        }
        if (w.pos === 'adj') {
          const fs = F(w, 'fs')[0] || w.w, mp = F(w, 'mp')[0], fp = F(w, 'fp')[0] || mp;
          if (mp) rows = [['', LD.t('es.f.one'), LD.t('es.f.several')], [LD.t('es.f.masc'), w.w, mp], [LD.t('es.f.fem'), fs, fp]];
        }
        const full = rows.filter((r) => r.slice(1).every((x) => x && x.trim()));
        if (full.length < 2) return null;
        return h('table', { class: 'forms' }, full.map((r) => h('tr', {}, r.map((x, j) => h(r[0] === '' || j === 0 ? 'th' : 'td', {}, x)))));
      }
      function checkWord(g, w) {
        const r = checkAgainst(g, accepted(w));
        if (r.ok || w.pos !== 'noun' || !w.g) return r;
        // right word, wrong or missing article
        const bare = norm(g).split(' ').pop();
        if (fold(bare) === fold(w.w)) return { ok: false, partial: true, message: LD.t(elFem(w) ? 'es.elFemWord' : 'es.articleWord', { art: art(w), word: w.w }) };
        return r;
      }
      // one form, asked in a frame that shows why it has that form; slot (from grammar.js) asks for one kind only
      function formQuestion(w, slot) {
        const opts = [];
        if (w.pos === 'noun' && w.g) {
          if (F(w, 'pl').length) opts.push({ slot: 'pl', q: `${head(w).replace('el/la', 'el')} → ${artPl(w)} ___`, frame: LD.t('es.q.plural'), a: F(w, 'pl'), full: F(w, 'pl').map((x) => `${artPl(w)} ${x}`) });
          if (F(w, 'fem').length) opts.push({ slot: 'fem', q: `el ${w.w} → la ___`, frame: LD.t('es.q.woman'), a: F(w, 'fem'), full: F(w, 'fem').map((x) => `la ${x}`) });
        }
        if (w.pos === 'verb' && w.f) {
          const ask = (k, frame, lead) => {
            const p = person(), form = (w.f[k] || [])[p];
            if (form) opts.push({ slot: k, q: `${lead} ${PRON[p]} ___  (${w.w})`, frame: `${LD.t(frame)} · ${PRON[p]}`, a: [form], full: [`${PRON[p]} ${form}`] });
          };
          ask('pres', 'es.t.pres', LD.t('es.q.now'));
          if (currentLevel() >= 1 || w.i < 300) ask('pret', 'es.t.pret', 'Ayer');
          if (currentLevel() >= 2) ask('impf', 'es.t.impf', 'Antes');
          if (currentLevel() >= 2) ask('fut', 'es.t.fut', 'Mañana');
          if (F(w, 'part').length && (currentLevel() >= 1 || w.i < 300)) {
            const p = person();
            opts.push({ slot: 'part', q: `${PRON[p]} ${HABER[p]} ___  (${w.w})`, frame: LD.t('es.q.perfect'), a: F(w, 'part'), full: [`${HABER[p]} ${F(w, 'part')[0]}`] });
          }
        }
        if (w.pos === 'adj' && F(w, 'mp').length) {
          const fs = F(w, 'fs').length ? F(w, 'fs') : [w.w];
          opts.push({ slot: 'fs', q: `una casa ___  (${w.w})`, frame: LD.t('es.q.fem'), a: fs });
          opts.push({ slot: 'mp', q: `dos libros ___  (${w.w})`, frame: LD.t('es.q.mascPl'), a: F(w, 'mp') });
          opts.push({ slot: 'fp', q: `dos casas ___  (${w.w})`, frame: LD.t('es.q.femPl'), a: F(w, 'fp').length ? F(w, 'fp') : F(w, 'mp') });
        }
        const want = slot ? opts.filter((o) => o.slot === slot) : opts;
        return want.length ? pick(want) : null;
      }
      const formTyped = (g) => g.replace(/^(yo|tú|ella?|usted|nosotros|vosotros|ellos|ellas|ustedes|he|has|ha|hemos|habéis|han|el|la|los|las)\s+/i, '');

      // ---------- el / la ----------
      async function genderTask() {
        const ok1 = (w) => w.pos === 'noun' && (w.g === 'm' || w.g === 'f') && !elFem(w);
        const pool = W.filter((w) => ok1(w) && introduced(w.i));
        const w = pick(pool.length >= 5 ? pool : W.filter(ok1).slice(0, 80));
        const c = card(h('div', { class: 'kind' }, LD.t('es.gender')), h('div', { class: 'prompt' }, w.w), h('div', { class: 'sub' }, w.m[0]));
        const r = await LD.choice(c, ['el', 'la'], w.g === 'f' ? 1 : 0, { label: (x) => h('b', { class: x === 'el' ? 'gm' : 'gf' }, x) });
        LD.grade('g:gender', r.ok ? 3 : 1); done(r.ok);
        const pl = F(w, 'pl')[0];
        c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b>${pl ? ` · ${artPl(w)} ${pl}` : ''} — ${esc(w.m[0])}${!r.ok ? genderHint(w) : ''}` }));
        LD.say(head(w));
        await LD.next(c, { auto: r.ok ? 1100 : 0 });
      }
      // the endings that tell the gender, and the common words that break them
      function genderHint(w) {
        const f = /(ción|sión|dad|tad|tud|umbre)$/.test(w.w), m = /(aje|or|án)$/.test(w.w);
        if (w.g === 'f' && f) return `<br><span class="dim">${LD.t('es.hint.f')}</span>`;
        if (w.g === 'm' && m) return `<br><span class="dim">${LD.t('es.hint.m')}</span>`;
        if ((w.g === 'm' && /a$/.test(w.w)) || (w.g === 'f' && /o$/.test(w.w))) return `<br><span class="dim">${LD.t('es.hint.odd')}</span>`;
        return '';
      }

      return {
        head, headHTML, accepted, say: (w) => w.w, sayFull, ipa: (w) => w.ipa,
        introTags: (w) => [elFem(w) ? h('span', { class: 'tag', title: LD.t('es.elFemTitle') }, LD.t('es.elFem')) : ''],
        recallPlaceholder: (w) => (w.pos === 'noun' ? 'el … / la …' : 'español'),
        checkWord, formsTable, formQuestion, formTyped, listen, judge,
        drills: { gender: genderTask }, drillCards: { gender: genderTask },
        fillers: () => [X.readingTask, X.listeningTask, X.dictationTask, X.pairTask, X.shadowTask],
        formsNext() {
          const pool = W.filter((w) => (introduced(w.i) || w.i < 150) && formQuestion(w));
          return Math.random() < 0.2 ? genderTask : () => X.formsTask(pick(pool.slice(0, 300)));
        },
      };
    },
  });
})();
