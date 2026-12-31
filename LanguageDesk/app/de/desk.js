// German desk: a profile of shared/alpha.js. What German adds to the method: ä ö ü and the letters
// that sound different; nouns always with der / die / das; cases after prepositions and adjective endings, drilled
// from generated phrases; the perfect with haben or sein, Präteritum, Konjunktiv II (grammar.js).
'use strict';
(() => {
  const { h, shuffle, pick } = LD;
  const ART = { m: 'der', f: 'die', n: 'das', p: 'die' };
  // typed without umlauts: ae oe ue ss count as ä ö ü ß (both sides are folded, so "Strasse" = "Straße")
  const fold = (s) => s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

  // The endings that give the gender away, most specific first. How sure each is was counted on the word list
  // (tests/gender.mjs keeps it so): always = 98% or more, mostly = 85% or more, often = 70% or more.
  const ENDING_RULES = [
    ['-ung', /(?<!spr|schw)ung$/, 'f', 'always'], ['-heit', /heit$/, 'f', 'always'], ['-keit', /keit$/, 'f', 'always'],
    ['-schaft', /schaft$/, 'f', 'always'], ['-tät', /tät$/, 'f', 'always'], ['-enz', /enz$/, 'f', 'always'],
    ['-erei', /(er|el)ei$/, 'f', 'always'], ['-chen', /(?<![uoa])chen$/, 'n', 'always'], ['-lein', /lein$/, 'n', 'always'],
    ['-ett', /ett$/, 'n', 'always'], ['-ling', /ling$/, 'm', 'always'], ['-ismus', /ismus$/, 'm', 'always'],
    ['-ig', /ig$/, 'm', 'always'], ['-eur', /eur$/, 'm', 'always'],
    ['-ion', /ion$/, 'f', 'mostly'], ['-ik', /ik$/, 'f', 'mostly'], ['-ie', /ie$/, 'f', 'mostly'], ['-ur', /ur$/, 'f', 'mostly'],
    ['-ment', /ment$/, 'n', 'mostly'], ['-tum', /tum$/, 'n', 'often'], ['-um', /(?<!a)um$/, 'n', 'mostly'],
    ['-ist', /ist$/, 'm', 'mostly'], ['-or', /or$/, 'm', 'mostly'], ['-ant', /ant$/, 'm', 'mostly'],
    ['-ich', /ich$/, 'm', 'often'], ['-er', /er$/, 'm', 'often'],
    ['-e', /[^e]e$/, 'f', 'mostly'],
  ];
  const endingRule = (word) => ENDING_RULES.find(([, re]) => re.test(word));
  function genderHint(w) {
    const r = 'mfn'.includes(w.g || 'x') && endingRule(w.w);
    if (!r) return '';
    const [end, , g, how] = r, art = ART[g];
    const text = g === w.g ? LD.t(`de.ending.${how}`, { end, art }) : how !== 'often' ? LD.t('de.ending.except', { end, art }) : '';
    return text ? `<br><span class="dim">${text}</span>` : '';
  }
  // der/die/das answers by the noun's gender, the last 40 of each as a string of 1 (right) and 0 (wrong)
  const ARTICLE_LOG = 40;
  function articleAnswer(g, ok) {
    if (!'mfn'.includes(g || 'x')) return;
    const log = (LD.S.notes.articles ??= {});
    log[g] = ((log[g] || '') + (ok ? '1' : '0')).slice(-ARTICLE_LOG);
  }
  function articlePanel() {
    const log = LD.S.notes.articles || {}, h = LD.h;
    const rows = ['m', 'f', 'n'].map((g) => { const s = log[g] || ''; return { g, n: s.length, ok: [...s].filter((x) => x === '1').length }; });
    if (rows.reduce((a, r) => a + r.n, 0) < 5) return null;
    const pct = (r) => (r.n ? r.ok / r.n : null);
    // the weakest gender is named only when it stands out over enough answers
    const known = rows.filter((r) => r.n >= 10).sort((a, b) => pct(a) - pct(b));
    const weak = known.length >= 2 && pct(known.at(-1)) - pct(known[0]) >= 0.15 ? known[0] : null;
    return LD.section(LD.t('de.articles'),
      ...rows.map((r) => h('div', { class: `stat artstat${weak === r ? ' weak' : ''}` }, h('b', { class: `g${r.g}` }, ART[r.g]),
        h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(100 * (pct(r) || 0))}%` })),
        h('span', {}, r.n ? `${Math.round(100 * pct(r))}%` : '–'))),
      h('p', { class: 'dim small' }, weak ? LD.t('de.articles.weak', { art: ART[weak.g] }) : LD.t('de.articles.note', { n: ARTICLE_LOG })));
  }
  window.DE = { ENDING_RULES, endingRule, genderHint, articleAnswer };

  LD.alphaDesk({
    id: 'de', code: 'de-DE', lang: 'de', langName: 'lang.de', native: 'Deutsch', wallpaper: '../wallpapers/german.jpg',
    modes: { study: 'Lernen', sounds: 'Laute', read: 'Lesen', listen: 'Hören', speak: 'Sprechen', forms: 'Formen' },
    words: { wait: 'Einen Moment…', listening: 'Ich höre…', notYet: 'Noch nicht', grammar: 'Grammatik', letsGo: 'Los geht’s' },
    cefr: 'cefr.', grammar: DE_GRAMMAR, welcome: true,
    extras: ['ä', 'ö', 'ü', 'ß'], vowels: 'aeiouäöü', fold,
    tune: { formsFast: 5000, formsPool: 80, build: [10, -60], read: 300, listen: 250, dictation: [7, 250], shadow: [9, 250] },
    lessons: ({ h, hear, snd }) => [
    { id: 'vowels', title: 'Umlauts and vowel length', body: () => h('div', {},
        h('p', { html: 'German vowels are pure (no glide like English “go”), and every vowel is either long or short.' }),
        snd([
          ['ä', 'Käse, Männer', 'like the e in “bed”, longer when long'],
          ['ö', 'schön, können', 'say “ay” (long e) with rounded lips'],
          ['ü', 'für, müssen', 'say “ee” with tightly rounded lips'],
          ['ei · ie', 'mein, Wien, Bier', 'ei = “eye”, ie = “ee”: the second letter is how it sounds'],
          ['eu · äu', 'heute, Häuser', 'like “oy” in “boy”'],
          ['e at the end', 'bitte, Name', 'always said, like the a in “sofa”'],
          ['-er at the end', 'Vater, besser', 'a soft “uh”: the r turns into a vowel']]),
        h('p', { html: '<b>Long or short?</b> A double consonant after the vowel → short; an h after it, or one consonant → usually long. Hear the difference:' }),
        h('div', { class: 'row' }, ['Miete – Mitte', 'Stahl – Stall', 'Ofen – offen', 'schon – schön', 'Mutter – Mütter'].map(hear))) },
    { id: 'letters', title: 'Letters that sound different', body: () => h('div', {},
        snd([
          ['ch', 'ich, Milch · ach, Buch', 'soft (a loud whispered “h” in “huge”) after e i ä ö ü and consonants; throaty after a o u'],
          ['sch', 'Schule, Tisch', '“sh”'],
          ['sp, st', 'Sport, Straße', 'at the start of a word (or word part): “shp”, “sht”'],
          ['z, tz', 'Zeit, Katze', '“ts”'],
          ['w · v', 'Wasser · Vater', 'w is English v; v is usually f'],
          ['j', 'ja, jetzt', 'English y'],
          ['-ig', 'richtig, König', 'like ich: richtich'],
          ['b d g at the end', 'Hund, Tag, gelb', 'said p t k: Hunt, Tak'],
          ['r', 'rot, Brot', 'made at the back of the throat (or rolled in the south); after a vowel often almost silent']])) },
    { id: 'stress', title: 'Stress and melody', body: () => h('div', {},
        h('p', { html: 'Most words stress the <b>first</b> syllable. Prefixes <b>be-, ge-, er-, ver-, zer-, ent-, emp-</b> are never stressed (be<b>kom</b>men), separable ones always are (<b>an</b>kommen). Words from French and Latin often stress the end: Universi<b>tät</b>, Na<b>tion</b>, stu<b>die</b>ren.' }),
        h('div', { class: 'row' }, ['verstehen', 'ankommen', 'Universität', 'studieren'].map(hear)),
        h('p', { class: 'dim', html: 'A sentence falls at the end; yes/no questions rise.' })) },
    { id: 'speak', title: 'Say it — the desk listens', body: () => h('div', {},
        h('p', { html: 'In <b>Sprechen</b> and in the reviews, “say it” listens to you: press <b>● Speak</b> and say the word or sentence. The check runs on this PC, so nothing leaves it. Settings can switch to judging by ear instead (record, then hear the native voice and yourself).' }),
        h('p', { class: 'dim' }, 'Allow the microphone when Edge asks.')) },
    ],
    // subtitles over-represent crime drama, so a few words never become the word of the day
    grim: /^(schießen|töten|tot|Tod|sterben|Waffe|Pistole|Blut|Mord|Mörder|Leiche|Kugel|Schuss|Polizei|Gefängnis|Krieg|Bombe|Messer|vergewaltigen|Folter|umbringen)/,
    beyond: {
      A1: 'Deutsche Welle’s free course “Nicos Weg” (learngerman.dw.com) goes well alongside the desk.',
      A2: 'Easy German on YouTube (street interviews with subtitles in both languages), and DW’s “Langsam gesprochene Nachrichten”: news read slowly.',
      B1: 'Easy German and DW’s slow news, then German series with German subtitles (Dark, How to Sell Drugs Online (Fast), Babylon Berlin). The Goethe-Zertifikat B1 has free practice tests.',
      B2: 'Tagesschau in 100 Sekunden, podcasts (Zeit Verbrechen, Fest & Flauschig), and books you would read in English. Write a little every week and get it corrected.',
      C1: 'Live in it: Die Zeit or Der Spiegel, talk radio, comedy (heute-show). Keep the desk for the rarer words that turn up.',
    },

    setup(X) {
      const { W, FORMS, CODE, card, done, feedback, typeIn, introduced, distractors, currentLevel, checkAgainst, norm, lev, esc } = X;
      const art = (w) => ART[w.g] || '';
      const head = (w) => (w.pos === 'noun' && w.g ? `${art(w)} ${w.w}` : w.w);
      const headHTML = (w) => (w.pos === 'noun' && w.g ? `<span class="g${w.g}">${art(w)}</span> ${w.w}` : w.w);
      const F = (w, k) => (w.f && w.f[k] ? w.f[k] : []);
      const accepted = (w) => (w.pos === 'noun' && w.g ? [`${art(w)} ${w.w}`] : [w.w]);

    // SOUND-MATCH-START
    // tests/speech/run-de.mjs runs this block on its own, with W and FORMS
    // Whisper writes numbers as digits (80 for achtzig, 14 for vierzehn)
    const ONES = ['null', 'eins', 'zwei', 'drei', 'vier', 'fuenf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwoelf', 'dreizehn', 'vierzehn', 'fuenfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
    const TENS = ['', '', 'zwanzig', 'dreissig', 'vierzig', 'fuenfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
    function zahl(n) {
      if (n < 20) return ONES[n];
      if (n < 100) return (n % 10 ? (n % 10 === 1 ? 'ein' : ONES[n % 10]) + 'und' : '') + TENS[Math.floor(n / 10)];
      if (n < 1000) return (Math.floor(n / 100) === 1 ? 'ein' : ONES[Math.floor(n / 100)]) + 'hundert' + (n % 100 ? zahl(n % 100) : '');
      return String(n);
    }
    const said = (s) => fold(norm(String(s))).replace(/[-–]/g, ' ').replace(/\b\d{1,3}\b/g, (d) => zahl(+d)).replace(/\s+/g, ' ').trim();
    // what Whisper wrote is itself another word on the list (Schenken for Schinken, Stehen for Stern): then it heard
    // that word, and neither "close" nor the forced score may turn it into the one on the card
    let KNOWN = null;
    function otherWord(heard, targets) {
      KNOWN ??= new Set([...W.map((o) => said(o.w)), ...Object.keys(FORMS || {}).map(said)]);
      const mine = new Set(targets.map((t) => said(t).split(' ').filter((x) => !ARTS.has(x)).join('')));
      const toks = said(heard).split(' ').filter((t) => t && !ARTS.has(t));
      const whole = toks.join('');
      return !mine.has(whole) && (KNOWN.has(whole) || (toks.length === 1 && KNOWN.has(toks[0])));
    }
    const ARTS = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines']);
    // How a word sounds, roughly, so Whisper's spelling slips count (Zuppe for Suppe, Fernsehr, Wonung):
    // letters that sound alike in German become one, double letters and a silent h go.
    function klang(s) {
      let k = said(s).replace(/ /g, '');
      for (const [a, b] of [[/sch/g, 'S'], [/ch/g, 'X'], [/tz|ts|z/g, 'ts'], [/ck|c|q/g, 'k'], [/ph|v/g, 'f'], [/w/g, 'v'], [/th|dt/g, 't'],
        [/ie|y/g, 'i'], [/ei|ai|ay|ey/g, 'A'], [/eu|aeu|oi/g, 'O'], [/([aeiou])h(?![aeiou])/g, '$1'], [/^(ts|s)(?=[aeiouAO])/, 'z'], [/(.)\1+/g, '$1'],
        [/d$/, 't'], [/b$/, 'p'], [/g$/, 'k'], [/er$/, 'a']]) k = k.replace(a, b);
      return k;
    }
    // the word as said: article left out, a compound split into parts or joined, a capital or not
    function heardWord(heard, targets) {
      const toks = said(heard).split(' ').filter((t) => t && !ARTS.has(t));
      if (!toks.length) return false;
      const runs = new Set();
      for (let i = 0; i < toks.length; i++) for (let j = i + 1; j <= Math.min(toks.length, i + 3); j++) runs.add(toks.slice(i, j).join(''));
      return targets.some((t) => {
        const want = said(t).split(' ').filter((x) => !ARTS.has(x)).join('');
        return runs.has(want);
      });
    }
    // close by sound: the same klang, or one sound off on a long word
    function closeWord(heard, targets) {
      const toks = said(heard).split(' ').filter((t) => t && !ARTS.has(t));
      const runs = [];
      for (let i = 0; i < toks.length; i++) for (let j = i + 1; j <= Math.min(toks.length, i + 3); j++) runs.push(klang(toks.slice(i, j).join('')));
      return targets.some((t) => {
        const want = klang(said(t).split(' ').filter((x) => !ARTS.has(x)).join(''));
        return want.length >= 3 && runs.some((r) => r === want || (want.length >= CLOSE.long && lev(r, want) <= 1));
      });
    }
    // CLOSE and FIT were tuned on the "tune" speakers and confirmed on the "hold" speakers (tests/speech/run-de.mjs SWEEP=1)
    const CLOSE = { long: 7, sentence: 6 };
    // Word cards also score the expected word against the recording (whisper.js, forced scoring), relative to the
    // free transcription and to words one sound away (Hund / Hand are; Rechnung / Richtung are not).
    let BY_LEN = null;
    function wordRivals(w) {
      BY_LEN ??= W.reduce((m, o) => { const k = klang(o.w); (m[k.length] ??= []).push([k, o]); return m; }, {});
      const me = klang(w.w), out = [];
      for (const n of [me.length - 1, me.length, me.length + 1]) for (const [k, o] of BY_LEN[n] || []) {
        if (o !== w && k !== me && lev(k, me) === 1 && !out.some((x) => x.w.toLowerCase() === o.w.toLowerCase())) out.push(o);
      }
      return out.sort((a, b) => a.i - b.i).slice(0, 8);
    }
    function wordChecks(w) {
      const own = [...new Set([w.w, w.pos === 'noun' && ART[w.g] ? `${ART[w.g]} ${w.w}` : null].filter(Boolean))];
      return { texts: [...own, ...wordRivals(w).map((o) => o.w)], own: own.length };
    }
    const FIT = { free: 2, rival: 0.5 };
    const USE_FIT = true;
    // the forced score only counts when what Whisper wrote is near the word (Nähha is not near offensichtlich)
    function fitsWord(fit, own, heard = null, target = '') {
      if (!fit || !own) return false;
      if (heard != null) { const a = klang(heard), b = klang(target); if (lev(a, b) > Math.max(2, b.length / 2)) return false; }
      const me = Math.max(...fit.scores.slice(0, own)), rival = Math.max(-Infinity, ...fit.scores.slice(own));
      return me >= fit.free - FIT.free && me >= rival + FIT.rival;
    }
    const SMALL = new Set([...ARTS, 'ich', 'du', 'er', 'sie', 'es', 'wir', 'ihr', 'und', 'oder', 'aber', 'zu', 'in', 'im', 'an', 'am', 'auf', 'mit', 'von', 'vom', 'zum', 'zur', 'ist', 'bin', 'bist', 'sind', 'hat', 'habe', 'hast', 'nicht', 'so', 'da', 'ja', 'mal', 'doch', 'noch', 'schon', 'auch', 'man', 'mich', 'mir', 'dich', 'dir', 'sich', 'uns', 'euch']);
    // a sentence: each word heard as itself or close by sound; small words may slip, the others have to be there
    function shadowScore(heard, text) {
      const one = said(heard).split(' ').filter(Boolean), got = [...one, ...one.slice(1).map((t, i) => one[i] + t)], gotK = got.map(klang);
      const parts = said(text).split(' ').filter(Boolean).map((t) => {
        const k = klang(t);
        const hit = got.includes(t) || gotK.includes(k) || (k.length >= CLOSE.sentence && gotK.some((g) => lev(g, k) <= 1));
        return { tok: t, hit, small: SMALL.has(t) };
      });
      const score = parts.filter((p) => p.hit).length / (parts.length || 1);
      return { parts, score, ok: score >= SENT.share && parts.every((p) => p.hit || p.small) };
    }
    const SENT = { share: 0.75 };
    // SOUND-MATCH-END

      function listen(targets, { sentence, word, ms }) {
        const chk = !sentence && word && USE_FIT ? wordChecks(word) : { texts: [], own: 0 };
        return LD.hear(CODE, ms, sentence ? targets[0] : targets[targets.length - 1], { texts: chk.texts, skip: (t) => heardWord(t, targets) })
          .then((got) => ({ alts: [...got].map(String), got, chk }));
      }
      function judge({ alts, got, chk }, targets, { sentence, word }) {
        if (sentence) {
          const best = alts.map((a) => ({ a, m: shadowScore(a, targets[0]) })).sort((x, y) => y.m.ok - x.m.ok || y.m.score - x.m.score)[0];
          const { ok, score } = best.m;
          return { ok, score, html: `${LD.t('desk.heard', { text: esc(best.a) })}<br>${best.m.parts.map((p) => `<span class="${p.hit ? 'good' : 'bad'}">${esc(p.tok)}</span>`).join(' ')} — ${Math.round(score * 100)}%` };
        }
        let ok = alts.some((a) => heardWord(a, targets)), close = false;
        if (!ok && !otherWord(alts[0], targets) && (alts.some((a) => closeWord(a, targets)) || (word && fitsWord(got.fit, chk.own, alts[0], word.w)))) ok = close = true;
        return { ok, close, html: LD.t('desk.heard', { text: esc(alts[0]) }) + (close ? LD.t('desk.close') : '') };
      }

      // ---------- forms ----------
      function formsTable(w) {
        let rows = [];
        if (w.pos === 'noun' && 'mfn'.includes(w.g || 'x')) rows = [[LD.t('de.f.plural'), F(w, 'pl')[0] && `die ${F(w, 'pl')[0]}`], [LD.t('de.f.whose'), F(w, 'gen')[0] && `des / der ${F(w, 'gen')[0]}`.replace('des / der', w.g === 'f' ? 'der' : 'des')]];
        if (w.pos === 'verb') rows = [[LD.t('de.f.now'), F(w, 'pres')[0] && `er ${F(w, 'pres')[0]}`], ['du', irregularDu(w) && `du ${F(w, 'du')[0]}`],
          [LD.t('de.f.past'), F(w, 'past')[0] && `er ${F(w, 'past')[0]}`], [LD.t('de.f.hasDone'), F(w, 'perf')[0] && `er ${perfAux(w)} ${F(w, 'perf')[0]}`]];
        if (w.pos === 'adj') rows = [[LD.t('de.f.more'), F(w, 'comp')[0]], [LD.t('de.f.most'), F(w, 'sup')[0]]];
        rows = rows.filter((r) => r[1]);
        if (rows.length < (w.pos === 'verb' ? 2 : 1)) return null;
        return h('table', { class: 'forms' }, rows.map((r) => h('tr', {}, h('th', {}, r[0]), h('td', {}, r[1]))));
      }
      const perfAux = (w) => ((w.aux || ['haben'])[0] === 'sein' ? 'ist' : 'hat');
      // du fährst, du siehst, du nimmst: only shown when the vowel changes
      function irregularDu(w) {
        const d = (F(w, 'du')[0] || '').split(' ')[0];
        const stem = w.w.slice(w.sep ? w.sep.length : 0).replace(/e?n$/, '');
        return !!d && !d.startsWith(stem);
      }
      window.DE.checkWord = (g, w) => checkWord(g, w);
      function checkWord(g, w) {
        const r = checkAgainst(g, accepted(w));
        if (w.pos !== 'noun') return r;
        const typedArt = /^(der|die|das)$/.test(norm(g).split(' ')[0] || '');
        if (r.ok) {
          if (typedArt) articleAnswer(w.g, true);
          const typed = g.trim().split(/\s+/).pop();
          // nouns take a capital: right, but say so
          if (typed[0] && typed[0] !== typed[0].toUpperCase()) return { ...r, message: `${r.message ? r.message + '<br>' : ''}${LD.t('de.capital', { word: w.w })}` };
          return r;
        }
        const bare = fold(norm(g)).split(' ').pop();
        if (bare === fold(norm(w.w))) {
          if (typedArt) articleAnswer(w.g, false);
          return { ok: false, partial: true, message: LD.t('de.articleWord', { art: art(w), word: w.w }) };
        }
        return r;
      }
      // one form of a noun, verb or adjective, asked in a frame that shows why it has that form
      function formQuestion(w, slot) {
        const opts = [];
        if (w.pos === 'noun' && w.g && w.g !== 'p') {
          if (F(w, 'pl').length && F(w, 'pl')[0] !== w.w) opts.push({ slot: 'pl', q: `${art(w)} ${w.w} → zwei ___`, frame: LD.t('de.f.plural'), a: F(w, 'pl') });
          if (w.weak && F(w, 'dat').length) opts.push({ slot: 'weak', q: `mit dem ___ (${w.w})`, frame: LD.t('de.q.weak'), a: F(w, 'dat') });
        }
        if (w.pos === 'verb' && w.f) {
          const sep = w.sep ? ` … ${w.sep}` : '';
          if (F(w, 'pres').length) opts.push({ slot: 'pres', q: `er ___${sep}  (${w.w}, ${LD.t('de.f.now')})`, frame: LD.t('de.q.present'), a: F(w, 'pres').map((x) => x.split(' ')[0]), full: F(w, 'pres') });
          if (F(w, 'du').length && irregularDu(w)) opts.push({ slot: 'pres', q: `du ___${sep}  (${w.w})`, frame: LD.t('de.q.presentDu'), a: F(w, 'du').map((x) => x.split(' ')[0]), full: F(w, 'du') });
          if (F(w, 'past').length) opts.push({ slot: 'past', q: `gestern ___ er${sep}  (${w.w}, Präteritum)`, frame: LD.t('de.q.past'), a: F(w, 'past').map((x) => x.split(' ')[0]), full: F(w, 'past') });
          if (F(w, 'perf').length) opts.push({ slot: 'perf', q: `er ___ ___  (${w.w}, ${LD.t('de.q.perfectAsk')})`, frame: LD.t('de.q.perfect'), a: (w.aux || ['haben']).map((x) => `${x === 'sein' ? 'ist' : 'hat'} ${F(w, 'perf')[0]}`), full: (w.aux || ['haben']).map((x) => `${x === 'sein' ? 'ist' : 'hat'} ${F(w, 'perf')[0]}`) });
          if (F(w, 'k2').length && !/^würde/.test(F(w, 'k2')[0]) && currentLevel() >= 2) opts.push({ slot: 'k2', q: `wenn er nur ___${sep}  (${w.w}, Konjunktiv II)`, frame: 'Konjunktiv II', a: F(w, 'k2').map((x) => x.split(' ')[0]), full: F(w, 'k2') });
        }
        if (w.pos === 'adj' && w.f) {
          if (F(w, 'comp').length) opts.push({ slot: 'comp', q: `${LD.t('de.q.more', { m: w.m[0].split(/[,;]/)[0] })}: ___ als  (${w.w})`, frame: LD.t('de.q.comparative'), a: F(w, 'comp') });
          if (F(w, 'sup').length) opts.push({ slot: 'sup', q: `${LD.t('de.q.most', { m: w.m[0].split(/[,;]/)[0] })}: am ___  (${w.w})`, frame: LD.t('de.q.superlative'), a: F(w, 'sup').map((x) => x.replace(/^am /, '')) });
        }
        const want = slot ? opts.filter((o) => o.slot === slot) : opts;
        return want.length ? pick(want) : null;
      }
      const formTyped = (g) => g.replace(/^(er|du|gestern|zwei|am|mit dem|wenn er nur)\s+/i, '').replace(/\s+(er|als)$/i, '');

      // ---------- der / die / das ----------
      const nounPool = (n = 80) => {
        const mine = W.filter((w) => w.pos === 'noun' && 'mfn'.includes(w.g || 'x') && !w.weak && introduced(w.i));
        return mine.length >= 5 ? mine : W.filter((x) => x.pos === 'noun' && 'mfn'.includes(x.g || 'x') && !x.weak).slice(0, n);
      };
      async function genderTask(w) {
        w = w || pick(nounPool());
        const c = card(h('div', { class: 'kind' }, LD.t('de.gender')), h('div', { class: 'prompt' }, w.w), h('div', { class: 'sub' }, w.m[0]));
        const right = { m: 0, f: 1, n: 2 }[w.g];
        const r = await LD.choice(c, ['der', 'die', 'das'], right, { label: (x) => h('b', { class: `g${{ der: 'm', die: 'f', das: 'n' }[x]}` }, x) });
        LD.grade('g:gender', r.ok ? 3 : 1); articleAnswer(w.g, r.ok); done(r.ok);
        const pl = F(w, 'pl')[0];
        c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b>${pl ? ` · ${LD.t('de.f.plural')}: <b>die ${pl}</b>` : ''}${genderHint(w)}` }));
        LD.say(head(w));
        await LD.next(c, { auto: r.ok ? 1100 : 0 });
        return r;
      }
      // ---------- cases and adjective endings, generated ----------
      const DEF = { nom: { m: 'der', f: 'die', n: 'das' }, akk: { m: 'den', f: 'die', n: 'das' }, dat: { m: 'dem', f: 'der', n: 'dem' } };
      const INDEF = { nom: { m: 'ein', f: 'eine', n: 'ein' }, akk: { m: 'einen', f: 'eine', n: 'ein' }, dat: { m: 'einem', f: 'einer', n: 'einem' } };
      // prepositions without a short form that would swallow the article (zum, im, vom…)
      const PREPS = [['mit', 'dat'], ['aus', 'dat'], ['nach', 'dat'], ['seit', 'dat'], ['gegenüber', 'dat'], ['außer', 'dat'],
        ['für', 'akk'], ['ohne', 'akk'], ['gegen', 'akk'], ['durch', 'akk']];
      const CASE_NAME = { nom: LD.t('de.case.nom'), akk: LD.t('de.case.akk'), dat: LD.t('de.case.dat') };
      async function caseTask() {
        const w = pick(nounPool()), [prep, cs] = pick(PREPS), indef = Math.random() < 0.4;
        const a = (indef ? INDEF : DEF)[cs][w.g];
        const c = card(h('div', { class: 'kind' }, LD.t('de.whichArticle')), h('div', { class: 'prompt small' }, `${prep} ___ ${w.w}`),
          h('div', { class: 'sub', html: `${headHTML(w)} — ${esc(w.m[0])} · ${LD.t(indef ? 'de.indef' : 'de.def')}` }));
        const r = await LD.typeIn(c, { placeholder: indef ? 'ein…' : 'der / die / das / den / dem…', check: (g) => checkAgainst(g.replace(new RegExp(`^${prep}\\s+`, 'i'), '').split(' ')[0], [a]), lang: 'de' });
        LD.grade('g:cases', r.ok ? 3 : 1); done(r.ok);
        c.append(feedback(r, h('b', { class: 'big' }, `${prep} ${a} ${w.w}`), h('div', { class: 'dim' }, `${prep} + ${CASE_NAME[cs]}: ${Object.entries((indef ? INDEF : DEF)[cs]).map(([g, x]) => `${ART[g]} → ${x}`).join(', ')}`)));
        LD.say(`${prep} ${a} ${w.w}`);
        await LD.next(c, { auto: r.ok ? 1300 : 0 });
      }
      const ENDINGS = {   // [article set, case] -> ending by gender
        'def nom': { m: 'e', f: 'e', n: 'e' }, 'def akk': { m: 'en', f: 'e', n: 'e' }, 'def dat': { m: 'en', f: 'en', n: 'en' },
        'indef nom': { m: 'er', f: 'e', n: 'es' }, 'indef akk': { m: 'en', f: 'e', n: 'es' }, 'indef dat': { m: 'en', f: 'en', n: 'en' },
      };
      const FRAMES = { nom: ['Das ist', '.'], akk: ['Ich suche', '.'], dat: ['mit', ''] };
      const adjPool = () => {
        const ok = (w) => w.pos === 'adj' && F(w, 'comp').length && /^[a-zäöüß]+$/.test(w.w) && !/(el|er|e|hoch)$/.test(w.w) && w.w.length <= 9;
        const mine = W.filter((w) => ok(w) && introduced(w.i));
        return mine.length >= 8 ? mine : W.filter(ok).slice(0, 40);
      };
      async function adjEndingTask() {
        const w = pick(nounPool()), adj = pick(adjPool().slice(0, 150)), set = Math.random() < 0.5 ? 'def' : 'indef', cs = pick(['nom', 'akk', 'dat']);
        const a = (set === 'def' ? DEF : INDEF)[cs][w.g], end = ENDINGS[`${set} ${cs}`][w.g], [pre, post] = FRAMES[cs];
        const want = adj.w + end;
        const c = card(h('div', { class: 'kind' }, LD.t('de.adjKind', { case: CASE_NAME[cs] })),
          h('div', { class: 'prompt small' }, `${pre} ${a} ___ ${w.w}${post}`),
          h('div', { class: 'sub', html: `${esc(adj.w)} (${esc(adj.m[0].split(/[,;]/)[0])}) · ${headHTML(w)}` }));
        const r = await typeIn(c, { placeholder: `${adj.w}…`, check: (g) => checkAgainst(g.split(' ').pop(), [want]) });
        LD.grade('g:adjend', r.ok ? 3 : 1); done(r.ok);
        const why = set === 'def' ? (cs === 'nom' || (cs === 'akk' && w.g !== 'm') ? LD.t('de.why.defE') : LD.t('de.why.defEn'))
          : end === 'en' ? LD.t('de.why.indefEn') : LD.t('de.why.indef', { end, art: a, gender: ART[w.g] });
        c.append(feedback(r, h('b', { class: 'big' }, `${pre} ${a} ${want} ${w.w}${post}`), h('div', { class: 'dim' }, why)));
        LD.say(`${pre} ${a} ${want} ${w.w}`);
        await LD.next(c, { auto: r.ok ? 1500 : 0 });
      }

      // ---------- quick checks of the levels below the start (levels.js): nouns by their article ----------
      async function articleCheck(w, c) {
        let r;
        if (w.pos === 'noun' && 'mfn'.includes(w.g || 'x')) {
          c.append(h('div', { class: 'sub' }, LD.t('de.checkGender')));
          r = await LD.choice(c, ['der', 'die', 'das', LD.t('levels.dontKnow')], { m: 0, f: 1, n: 2 }[w.g], { label: (x) => h('b', { class: x.length === 3 ? `g${{ der: 'm', die: 'f', das: 'n' }[x]}` : 'dim' }, x) });
          c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}${genderHint(w)}` }));
        } else {
          const opts = shuffle([w, ...distractors(w)]);
          c.append(h('div', { class: 'sub' }, LD.t('levels.whatMeans')));
          r = await LD.choice(c, [...opts, null], opts.indexOf(w), { label: (x) => (x ? x.m[0] : h('span', { class: 'dim' }, LD.t('levels.dontKnow'))) });
          c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b> — ${esc(w.m.slice(0, 2).join('; '))}` }));
        }
        return r;
      }

      const gender = () => genderTask();
      return {
        head, headHTML, accepted, say: head, sayFull: head, ipa: (w) => w.ipa,
        recallPlaceholder: (w) => (w.pos === 'noun' ? 'der / die / das …' : 'Deutsch'),
        checkWord, formsTable, formQuestion, formTyped, levelCheck: articleCheck, listen, judge,
        drills: { gender, case: caseTask, adjend: adjEndingTask },
        drillCards: { gender, cases: caseTask, adjend: adjEndingTask },
        panel: articlePanel,
        fillers: () => [X.readingTask, caseTask, X.listeningTask, adjEndingTask, X.dictationTask, gender, X.shadowTask],
        formsNext() {
          const pool = W.filter((w) => (introduced(w.i) || w.i < 150) && formQuestion(w));
          const x = Math.random();
          return x < 0.2 ? gender : x < 0.4 ? caseTask : x < 0.6 ? adjEndingTask : () => X.formsTask(pick(pool.slice(-400)));
        },
      };
    },
  });
})();
