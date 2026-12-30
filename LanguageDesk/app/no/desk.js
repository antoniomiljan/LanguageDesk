// Norwegian desk: a profile for the alphabet desk (alpha.js). What Norwegian adds to the method: æ ø å and the
// letters that change or go quiet, the two word melodies; nouns with en / ei / et and "the" as an ending; past tense
// classes and adjective agreement, drilled by generating forms (grammar.js).
'use strict';
(() => {
  const { h, pick } = LD;
  const ART = { m: 'en', f: 'ei', n: 'et' };
  // typed without the special letters: aa ae oe count as å æ ø
  const fold = (s) => s.replace(/aa/g, 'å').replace(/ae/g, 'æ').replace(/oe/g, 'ø');

  LD.alphaDesk({
    id: 'no', code: 'nb-NO', lang: 'nb', langName: 'lang.nb', native: 'Norsk', wallpaper: '../wallpapers/norwegian.jpg',
    modes: { study: 'Lær', sounds: 'Lyder', read: 'Les', listen: 'Lytt', speak: 'Snakk', forms: 'Former' },
    words: { wait: 'Et øyeblikk…', listening: 'Lytter…', notYet: 'Ikke ennå', grammar: 'Grammatikk' },
    cefr: 'no.cefr.', grammar: NO_GRAMMAR,
    extras: ['æ', 'ø', 'å'], vowels: 'aeiouyæøå', fold,
    tune: { formsFast: 4000, formsPool: 60, build: [9, 40], read: 200, listen: 150, dictation: [6, 150], shadow: [8, 150] },
    lessons: ({ h, hear }) => [
    { id: 'vowels', title: 'Nine vowels', body: () => h('div', {},
        h('p', { html: 'Norwegian has nine vowels, and three of them are letters English doesn’t have. The surprises:' }),
        h('div', { class: 'sounds' }, [
          ['o', 'bok, sol, to', 'usually like English “oo” — bok sounds like “book” with a long oo'],
          ['u', 'hus, du, ut', 'a rounded sound between “oo” and “ee”, lips pushed forward'],
          ['y', 'by, ny, syv', 'say “ee” with tightly rounded lips'],
          ['æ', 'være, lære, her', 'like the “a” in “bad” (and e before r often sounds like æ)'],
          ['ø', 'søster, bøker, øl', 'like the “u” in “burn”, without the r'],
          ['å', 'på, gå, år', 'like “aw” in “saw”']]
          .map(([l, ex, d]) => h('div', { class: 'snd' }, h('b', {}, l), hear(ex), h('span', { class: 'dim' }, d)))),
        h('p', { html: '<b>Long or short?</b> One consonant after the vowel → long; two → short. Hear the difference:' }),
        h('div', { class: 'row' }, ['tak – takk', 'mat – matt', 'vin – vinn', 'tak og takk'].map(hear))) },
    { id: 'letters', title: 'Letters that change or go quiet', body: () => h('div', {},
        h('div', { class: 'sounds' }, [
          ['kj', 'kjøpe, kjenne, kino', 'a soft “ch” made with the tongue flat (like German ich); k before i/y does the same'],
          ['skj, sj, sk+i/y', 'skje, sjø, ski', '“sh”'],
          ['rs', 'norsk, person, kurs', 'also “sh”: nor-sh'],
          ['hv, hj', 'hva, hvor, hjem', 'the h is silent: va, vor, jem'],
          ['gj, g+i/y', 'gjøre, gi, gyllen', 'like English y: jøre, ji'],
          ['-ig, -lig', 'hyggelig, deilig', 'the g is silent: hyggeli'],
          ['-d', 'god, med, land', 'often silent at the end: go, me, lan'],
          ['jeg', 'jeg, meg, deg', 'said “yai”, “mai”, “dai”'],
          ['e at the end', 'jente, snakke', 'always said, like the “a” in “sofa”']]
          .map(([l, ex, d]) => h('div', { class: 'snd' }, h('b', {}, l), hear(ex), h('span', { class: 'dim' }, d))))) },
    { id: 'melody', title: 'The two melodies', body: () => h('div', {},
        h('p', { html: 'Norwegian sounds “sing-song” because words carry one of two melodies (<i>tonelag</i>). Most one-syllable words have melody 1; many two-syllable words have melody 2, which falls and rises again. A few words are told apart only by it:' }),
        h('div', { class: 'row' }, ['bønder – bønner', 'tanken – tanken', 'Jeg har to bønner.'].map(hear)),
        h('p', { class: 'dim', html: 'You don’t need to study this — just copy the voice. The word list marks melody 2 with a small <b>²</b>.' })) },
    { id: 'speak', title: 'Say it — the desk listens', body: () => h('div', {},
        h('p', { html: 'In <b>Snakk</b> and in the reviews, “say it” records you: press <b>● Record</b>, speak, press again, then hear the native voice and yourself one after the other. Judge honestly: the ear you train doing this is what makes your accent better. Nothing leaves this PC. (Settings can switch on automatic checking instead, which sends your voice to Microsoft.)' }),
        h('p', { class: 'dim' }, 'Allow the microphone when Edge asks.')) },
    ],
    // subtitles over-represent crime drama, so a few words never become the word of the day
    grim: /^(skyte|drepe|død|døde|dø|våpen|pistol|blod|mord|morder|lik|kule|skudd|politi|fengsel|krig|bombe|kniv|voldta|tortur)/,
    beyond: {
      A1: 'LearnNoW — a free beginner course from NTNU (learnnow.no) — goes well alongside the desk. Listen to Norwegian music with the lyrics open.',
      A2: 'NRK Super (children’s TV) and Klar Tale — news in easy Norwegian (klartale.no). Talk to someone for 15 minutes a week, even about simple things.',
      B1: 'Series on NRK TV with Norwegian subtitles (Skam, Heimebane). Try the official Norskprøven sample tests for your level.',
      B2: 'NRK and Aftenposten news, Norwegian podcasts, and books you would read in English. Start listening to other dialects — real Norway rarely speaks pure Bokmål.',
      C1: 'Live in it: debates, comedy, dialect TV. Keep the desk for the rarer words that turn up.',
    },

    setup(X) {
      const { W, CODE, card, done, introduced, checkAgainst, norm, lev, esc } = X;
      const art = (w) => (w.g === 'f' ? 'ei/en' : ART[w.g] || '');
      const head = (w) => (w.pos === 'noun' && w.g ? `${art(w)} ${w.w}` : w.pos === 'verb' ? `å ${w.w}` : w.w);
      const headHTML = (w) => (w.pos === 'noun' && w.g ? `<span class="g${w.g}">${art(w)}</span> ${w.w}` : w.pos === 'verb' ? `<span class="dim">å</span> ${w.w}` : w.w);
      const F = (w, k) => (w.f && w.f[k] ? w.f[k] : []);
      function accepted(w) {
        if (w.pos !== 'noun' || !w.g) return [w.w, w.pos === 'verb' ? `å ${w.w}` : null].filter(Boolean);
        const arts = w.g === 'f' ? ['ei', 'en'] : [ART[w.g]];
        return arts.map((a) => `${a} ${w.w}`);
      }
      // what the voice says for the whole word: a feminine noun with ei when it's introduced, en elsewhere
      const sayFull = (w, intro) => head(w).replace('ei/en', intro && w.g === 'f' ? 'ei' : 'en');

      // ---------- speech ----------
      function listen(targets, { sentence, ms }) {
        return LD.hear(CODE, ms, sentence ? '' : targets[0]).then((got) => ({ alts: got.map(norm) }));
      }
      function judge({ alts }, targets, { sentence }) {
        const T = targets.map(norm);
        if (sentence) {
          const want = T[0].split(' '), got = alts[0].split(' ');
          const score = want.filter((x) => got.includes(x)).length / want.length;
          return { ok: score >= 0.8, score, html: `${LD.t('desk.heard', { text: esc(alts[0]) })}<br>${want.map((x) => `<span class="${got.includes(x) ? 'good' : 'bad'}">${esc(x)}</span>`).join(' ')} — ${Math.round(score * 100)}%` };
        }
        let ok = alts.some((a) => T.some((t) => a === t || a.split(' ').includes(t.split(' ').pop()))), close = false;
        // the recognizer often writes a short word one letter off (hals → håls); count it as close
        if (!ok && alts.some((a) => T.some((t) => { const w = t.split(' ').pop(); return a.split(' ').some((g) => w.length >= 4 && lev(g, w) <= (w.length >= 8 ? 2 : 1)); }))) ok = close = true;
        return { ok, close, html: LD.t('desk.heard', { text: esc(alts[0]) }) + (close ? LD.t('desk.close') : '') };
      }

      // ---------- forms ----------
      function formsTable(w) {
        const rows = [];
        if (w.pos === 'noun' && w.f) rows.push(['', LD.t('no.f.one'), LD.t('no.f.several')], [LD.t('no.f.indef'), `${art(w)} ${w.w}`, F(w, 'ip').join(' / ')], [LD.t('no.f.def'), F(w, 'ds').join(' / '), F(w, 'dp').join(' / ')]);
        if (w.pos === 'verb' && w.f) rows.push([LD.t('no.f.now'), F(w, 'pres')[0] || ''], [LD.t('no.f.past'), F(w, 'past')[0] || ''], [LD.t('no.f.hasDone'), `har ${F(w, 'perf')[0] || ''}`]);
        if (w.pos === 'adj' && w.f) rows.push([LD.t('no.f.enWord'), w.w], [LD.t('no.f.etWord'), F(w, 'n')[0] || w.w], [LD.t('no.f.pluralDef'), F(w, 'pl')[0] || ''], [LD.t('no.f.moreMost'), `${F(w, 'comp')[0] || ''} · ${F(w, 'sup')[0] || ''}`]);
        const full = rows.filter((r) => r.slice(1).every((x) => x && x.trim() && x.trim() !== 'har' && x.trim() !== '·'));
        if (full.length < 2) return null;
        return h('table', { class: 'forms' }, full.map((r) => h('tr', {}, r.map((x, j) => h(r[0] === '' || j === 0 ? 'th' : 'td', {}, x)))));
      }
      function checkWord(g, w) {
        const r = checkAgainst(g, accepted(w));
        if (r.ok || w.pos !== 'noun') return r;
        // right word, wrong or missing article
        const bare = norm(g).split(' ').pop();
        if (fold(bare) === fold(w.w)) return { ok: false, partial: true, message: LD.t('no.articleWord', { art: art(w), word: w.w }) };
        return r;
      }
      // one form of a noun, verb or adjective, asked in a frame that shows why it has that form
      function formQuestion(w) {
        const opts = [];
        if (w.pos === 'noun' && w.f) {
          if (F(w, 'ds').length) opts.push({ q: LD.t('no.q.the', { m: w.m[0].replace(/^(a|an|the) /, '') }), frame: `${art(w)} ${w.w} → ___`, a: F(w, 'ds') });
          if (F(w, 'ip').length) opts.push({ q: LD.t('no.q.several', { word: `${art(w)} ${w.w}` }), frame: LD.t('no.q.plural'), a: F(w, 'ip') });
          if (F(w, 'dp').length) opts.push({ q: LD.t('no.q.theOnes', { word: `${art(w)} ${w.w}` }), frame: LD.t('no.q.defPlural'), a: F(w, 'dp') });
        }
        if (w.pos === 'verb' && w.f) {
          if (F(w, 'past').length) opts.push({ q: `I går ___ jeg… (${w.w})`, frame: LD.t('no.q.past'), a: F(w, 'past') });
          if (F(w, 'perf').length) opts.push({ q: `Jeg har ___ (${w.w})`, frame: LD.t('no.q.perfect'), a: F(w, 'perf') });
          if (F(w, 'pres').length) opts.push({ q: `Hun ___ … (${w.w}, ${LD.t('no.f.now')})`, frame: LD.t('no.q.present'), a: F(w, 'pres') });
        }
        if (w.pos === 'adj' && w.f) {
          if (F(w, 'n').length) opts.push({ q: `et ___ hus (${w.w})`, frame: LD.t('no.q.etWord'), a: F(w, 'n') });
          if (F(w, 'pl').length) opts.push({ q: `to ___ biler (${w.w})`, frame: LD.t('no.q.plural'), a: F(w, 'pl') });
          if (F(w, 'comp').length) opts.push({ q: `${LD.t('no.q.more', { m: w.m[0].split(/[,;]/)[0] })}: ___ (${w.w})`, frame: LD.t('no.q.comparative'), a: F(w, 'comp') });
        }
        return opts.length ? pick(opts) : null;
      }
      const formTyped = (g) => g.replace(/^(har|i går|jeg|to|et|the)\s+/i, '');

      // ---------- en / ei / et ----------
      async function genderTask() {
        const pool = W.filter((w) => w.pos === 'noun' && w.g && introduced(w.i));
        const w = pick(pool.length >= 5 ? pool : W.filter((x) => x.pos === 'noun' && x.g).slice(0, 80));
        const c = card(h('div', { class: 'kind' }, LD.t('no.gender')), h('div', { class: 'prompt' }, w.w), h('div', { class: 'sub' }, w.m[0]));
        const right = w.g === 'n' ? 2 : w.g === 'f' ? 1 : 0;
        const r = await LD.choice(c, ['en', 'ei', 'et'], right, { label: (x) => h('b', { class: `g${x === 'en' ? 'm' : x === 'ei' ? 'f' : 'n'}` }, x) });
        const ok = r.ok || (w.g === 'f' && r.picked === 0);
        LD.grade('g:gender', ok ? 3 : 1); done(ok);
        c.append(h('div', { class: `feedback ${ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b>${w.g === 'f' ? LD.t('no.eiEn') : ''} · ${LD.t('no.q.the', { m: w.m[0].replace(/^(a|an|the) /, '') })}: <b>${F(w, 'ds').join(' / ')}</b>` }));
        LD.say(`${w.g === 'n' ? 'et' : w.g === 'f' ? 'ei' : 'en'} ${w.w}`);
        await LD.next(c, { auto: ok ? 1100 : 0 });
      }

      return {
        head, headHTML, accepted, say: (w) => w.w, sayFull, ipa: (w) => w.ipa.replace(/[²¹]/g, ''),
        introTags: (w) => [w.acc === 2 ? h('span', { class: 'tag', title: LD.t('no.melodyTitle') }, LD.t('no.melody')) : ''],
        recallPlaceholder: (w) => (w.pos === 'noun' ? 'en …  /  et …' : 'norsk'),
        checkWord, formsTable, formQuestion, formTyped, listen, judge,
        drills: { gender: genderTask }, drillCards: { gender: genderTask },
        fillers: () => [X.readingTask, X.listeningTask, X.dictationTask, X.pairTask, X.shadowTask],
        formsNext() {
          const pool = W.filter((w) => (introduced(w.i) || w.i < 120) && formQuestion(w));
          return Math.random() < 0.25 ? genderTask : () => X.formsTask(pick(pool.slice(0, 200)));
        },
      };
    },
  });
})();
