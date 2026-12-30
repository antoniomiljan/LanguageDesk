// French desk: a profile of shared/alpha.js. What French adds to the method: the vowels and nasal vowels, silent
// letters and liaison; nouns with le / la and l’ before a vowel; verbs for six persons, the passé composé with
// avoir or être, adjective agreement, drilled by generating forms (grammar.js).
'use strict';
(() => {
  const { h, pick } = LD;
  // typed without accents: both sides are folded, so "etre" matches "être" and "coeur" matches "cœur"
  const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u0308\u0327]/g, '').normalize('NFC').replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/’/g, "'");
  const PRON = ['je', 'tu', 'il', 'nous', 'vous', 'ils'];
  const AVOIR = ['ai', 'as', 'a', 'avons', 'avez', 'ont'];
  const ETRE = ['suis', 'es', 'est', 'sommes', 'êtes', 'sont'];
  // être for movement, avoir when they take an object (je suis sorti / j'ai sorti le chien)
  const BOTH = new Set(['passer', 'monter', 'descendre', 'sortir', 'rentrer', 'retourner', 'remonter', 'redescendre', 'ressortir', 'repasser']);
  const person = () => pick([0, 0, 1, 1, 2, 2, 3, 4, 5, 5]);
  // l’ and j’ before a vowel or a silent h
  const vowel = (w) => /^[aeiouyàâæéèêëîïôœùûh]/i.test(w.w || w);
  const elide = (w) => vowel(w) && !w.ha;

  LD.alphaDesk({
    id: 'fr', code: 'fr-FR', lang: 'fr', langName: 'lang.fr', native: 'Français', wallpaper: '../wallpapers/french.jpg',
    modes: { study: 'Apprendre', sounds: 'Sons', read: 'Lire', listen: 'Écouter', speak: 'Parler', forms: 'Formes' },
    words: { wait: 'Un instant…', listening: 'J’écoute…', notYet: 'Pas encore', grammar: 'Grammaire' },
    cefr: 'cefr.', grammar: FR_GRAMMAR,
    extras: ['é', 'è', 'ê', 'à', 'â', 'ç', 'ù', 'û', 'î', 'ô', 'ë', 'ï', 'œ', '’'], vowels: 'aeiouyéèêàâîôûœ', fold,
    tune: { formsFast: 4500, formsPool: 80, build: [9, 60], read: 250, listen: 200, dictation: [7, 200], shadow: [8, 200] },
    lessons: ({ h, hear, snd }) => [
    { id: 'vowels', title: 'Vowels', body: () => h('div', {},
        h('p', { html: 'French vowels are pure and tense, with no glide like English “go” or “day”. Several are written with two or three letters.' }),
        snd([
          ['é · er · ez', 'été, parler, nez', 'like “ay” in “say”, but short and without the glide'],
          ['è · ê · ai', 'père, fête, lait', 'like “e” in “bed”'],
          ['u', 'tu, rue, bus', 'say “ee” with tightly rounded lips'],
          ['ou', 'vous, tout, nous', 'like “oo” in “food”'],
          ['eu · œu', 'deux, peu, sœur', 'say “ay” with rounded lips; more open before a sounded consonant (sœur)'],
          ['au · eau · o', 'beau, chaud, mot', 'like “o” in “so”, without the glide'],
          ['oi', 'moi, trois, voir', '“wa”'],
          ['e', 'le, petit, demain', 'a short “uh”, often dropped in speech: p’tit, d’main']]),
        h('div', { class: 'row' }, ['tu – tout', 'deux – des', 'vu – vous', 'peu – pas'].map(hear))) },
    { id: 'nasals', title: 'Nasal vowels', body: () => h('div', {},
        h('p', { html: 'A vowel followed by <b>n</b> or <b>m</b> at the end of a syllable is said through the nose, and the n or m itself is not said. Before another vowel, or doubled, it is a normal n: <i>bon</i> is nasal, <i>bonne</i> is not.' }),
        snd([
          ['an · en · am · em', 'dans, enfant, temps', 'an open “ah” through the nose'],
          ['on · om', 'bon, nom, maison', 'a rounded “oh” through the nose'],
          ['in · ain · ein · un', 'vin, pain, plein, un', 'an “a” as in “bad”, through the nose']]),
        h('div', { class: 'row' }, ['bon – bonne', 'vin – vingt – vent', 'an – on', 'américain – américaine'].map(hear))) },
    { id: 'letters', title: 'Silent letters and other surprises', body: () => h('div', {},
        h('p', { html: 'Most final consonants are silent (<i>petit, grand, trop, nez</i>), as are the plural <b>-s</b> and the verb ending <b>-ent</b> (<i>ils parlent</i> sounds like <i>il parle</i>). Final <b>c, r, f, l</b> are often said (<i>avec, finir, neuf, sel</i>), think of “careful”.' }),
        snd([
          ['h', 'homme, hôtel, haricot', 'never said; before most words it lets le become l’ (l’homme), before a few it doesn’t (le haricot)'],
          ['r', 'rue, Paris, merci', 'made at the back of the throat, close to a gargle'],
          ['ch', 'chat, chercher', 'like English “sh”'],
          ['gn', 'montagne, gagner', 'like “ny” in “canyon”'],
          ['ill', 'fille, travailler', 'usually like “y” in “yes” (but ville, mille: “l”)'],
          ['qu', 'qui, quand, quatre', '“k”'],
          ['ç · c+e/i', 'ça, garçon, ici', '“s”; c before a, o, u is “k”'],
          ['g+e/i · j', 'je, manger, rouge', 'like “s” in “pleasure”']])) },
    { id: 'liaison', title: 'Liaison and rhythm', body: () => h('div', {},
        h('p', { html: 'A silent final consonant is said when the next word starts with a vowel, and joins it: <i>les‿amis</i> (le-za-mi), <i>vous‿avez</i>, <i>un‿homme</i>. An s or x joins as “z”, a d as “t”. French stresses the last syllable of each group of words, evenly, with no strong word stress.' }),
        h('div', { class: 'row' }, ['les amis', 'vous avez', 'un grand homme', 'C’est un enfant.', 'les haricots'].map(hear))) },
    { id: 'speak', title: 'Say it — the desk listens', body: () => h('div', {},
        h('p', { html: 'In <b>Parler</b> and in the reviews, “say it” records you: press <b>● Record</b>, speak, press again, then hear the native voice and yourself one after the other. Judge honestly: the ear you train doing this is what makes your accent better. Nothing leaves this PC. (Settings can switch on automatic checking instead, which sends your voice to Microsoft.)' }),
        h('p', { class: 'dim' }, 'Allow the microphone when Edge asks.')) },
    ],
    // subtitles over-represent crime drama, so a few words never become the word of the day
    grim: /^(tuer|meurtr|mort|mourir|assassin|arme|pistolet|fusil|sang|cadavre|police|prison|guerre|bombe|couteau|viol|tortur|drogu)/,
    beyond: {
      A1: 'Listen to music in French with the lyrics open, and try the short news in easy French on RFI (Journal en français facile).',
      A2: 'Easy-reader books and children’s series in French. Talk to someone for 15 minutes a week, even about simple things.',
      B1: 'Series with French subtitles, TV5Monde’s learner pages, and the official DELF sample papers for your level.',
      B2: 'Newspapers, radio and podcasts from France, Belgium, Switzerland and Quebec, and books you would read in English.',
      C1: 'Live in it: debates, comedy, regional TV. Keep the desk for the rarer words that turn up.',
    },

    setup(X) {
      const { W, CODE, card, done, introduced, checkAgainst, norm, esc } = X;
      const currentLevel = () => X.currentLevel();
      const ART = { m: 'le', f: 'la' }, ONE = { m: 'un', f: 'une' };
      const art = (w) => (elide(w) ? 'l’' : w.g === 'mf' ? 'le/la' : ART[w.g] || '');
      const join = (a, word) => (a.endsWith('’') ? a + word : `${a} ${word}`);
      const cls = (w) => (w.g === 'mf' ? 'gn' : `g${w.g}`);
      const head = (w) => (w.pos === 'noun' && w.g ? join(art(w), w.w) : w.w);
      // with l’ the article doesn't show the gender, so un / une goes with it
      const headHTML = (w) => (w.pos !== 'noun' || !w.g ? w.w
        : `<span class="${cls(w)}">${art(w)}</span>${art(w).endsWith('’') ? '' : ' '}${w.w}${elide(w) && ONE[w.g] ? ` <span class="${cls(w)} dim">(${ONE[w.g]})</span>` : ''}`);
      const F = (w, k) => (w.f && w.f[k] ? w.f[k].filter(Boolean) : []);
      function accepted(w) {
        if (w.pos !== 'noun' || !w.g) return [w.w];
        const g = w.g === 'mf' ? ['m', 'f'] : [w.g];
        return [...(elide(w) ? [`l'${w.w}`] : g.map((x) => `${ART[x]} ${w.w}`)), ...g.map((x) => `${ONE[x]} ${w.w}`)];
      }
      const sayFull = (w) => head(w).replace('le/la', 'le');
      const subj = (p, form) => (p === 0 && vowel(form) ? 'j’' : `${PRON[p]} `);

      // ---------- speech ----------
      // Whisper writes numbers as digits (10 for dix, 75 for soixante-quinze)
      const ONES = ['zero', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize'];
      const TENS = ['', 'dix', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante'];
      function nombre(n) {
        if (n <= 16) return ONES[n];
        if (n < 20) return `dix ${ONES[n - 10]}`;
        if (n < 70) return TENS[Math.floor(n / 10)] + (n % 10 === 1 ? ' et un' : n % 10 ? ` ${ONES[n % 10]}` : '');
        if (n < 80) return `soixante ${n === 71 ? 'et ' : ''}${nombre(n - 60)}`;
        if (n < 100) return `quatre vingt${n === 80 ? 's' : ` ${nombre(n - 80)}`}`;
        return String(n);
      }
      // l'homme is two words, as it is said
      const said = (s) => fold(norm(String(s))).replace(/'/g, "' ").replace(/[-–]/g, ' ').replace(/\b\d{1,2}\b/g, (d) => nombre(+d)).replace(/\s+/g, ' ').trim();
      // How a word sounds, roughly, so Whisper's spelling slips count (parlé / parler / parlez, cette / sept): spellings
      // of one sound become one letter, silent letters go.
      function son(s) {
        let k = said(s).replace(/['\s]/g, '');
        for (const [a, b] of [[/(e|e?s|ent|t|d|x|z|p)$/, ''], [/ch/g, 'S'], [/ph/g, 'f'], [/h/g, ''], [/gn/g, 'N'], [/qu|k|c(?![ei])/g, 'k'], [/c|ss|ç/g, 's'],
          [/(?<=[aeiouy])s(?=[aeiouy])/g, 'z'], [/g(?=[ei])|j/g, 'J'], [/eau|au/g, 'o'], [/ou/g, 'U'], [/oi/g, 'W'], [/(ai|ei|er|ez|et|é|è|ê)/g, 'E'],
          [/(an|en|am|em)(?![aeiouyn])/g, 'A'], [/(on|om)(?![aeiouyn])/g, 'O'], [/(in|ain|ein|un|im)(?![aeiouyn])/g, 'I'], [/eu|oeu/g, 'Y'], [/(.)\1+/g, '$1']]) k = k.replace(a, b);
        return k;
      }
      const ARTS = new Set(['le', 'la', 'les', "l'", 'un', 'une', 'des', 'du', 'de', "d'"]);
      const SMALL = new Set([...ARTS, 'au', 'aux', 'a', 'à', 'en', 'et', 'ou', 'que', "qu'", 'je', "j'", 'tu', 'il', 'elle', 'on', 'me', "m'", 'te', "t'",
        'se', "s'", 'ne', "n'", 'y', 'ce', "c'", 'est', 'pas', 'tom']);
      const { listen, judge } = LD.alpha.speech({ W, FORMS: X.FORMS, CODE, said, sound: son, arts: ARTS, small: SMALL });

      // ---------- forms ----------
      function formsTable(w) {
        if (!w.f) return null;
        let rows = [];
        if (w.pos === 'noun') {
          rows = [['', LD.t('fr.f.one'), LD.t('fr.f.several')], [LD.t('fr.f.word'), sayFull(w), F(w, 'pl').length ? `les ${F(w, 'pl')[0]}` : '']];
          const fem = F(w, 'fem')[0];
          if (fem) rows.push([LD.t('fr.f.woman'), join(vowel(fem) ? 'l’' : 'la', fem), /[sxz]$/.test(fem) ? `les ${fem}` : `les ${fem}s`]);
        }
        if (w.pos === 'verb') {
          // present and imparfait fit the side panel; the passé composé shows which auxiliary the verb takes
          const T = ['pres', 'impf'].filter((k) => F(w, k).length);
          if (!T.length) return null;
          const tr = (r, j) => h('tr', {}, r.map((x, k) => h(j === 0 || k === 0 ? 'th' : 'td', {}, x)));
          const one = (label, text) => h('tr', {}, h('th', {}, label), h('td', { colspan: T.length }, text));
          const part = F(w, 'part')[0];
          return h('table', { class: 'forms' }, [['', ...T.map((k) => LD.t(`fr.t.${k}`))], ...PRON.map((p, i) => [p, ...T.map((k) => (w.f[k] || [])[i] || '')])].map(tr),
            part ? one(LD.t('fr.f.done'), w.aux === 'être' ? `je suis ${part}${BOTH.has(w.w) ? ` · j’ai ${part}` : ''}` : `j’ai ${part}`) : '',
            F(w, 'fut').length ? one(LD.t('fr.t.fut'), `je ${F(w, 'fut')[0]}`) : '');
        }
        if (w.pos === 'adj') {
          const fs = F(w, 'fs')[0] || w.w, mp = F(w, 'mp')[0], fp = F(w, 'fp')[0] || mp;
          if (mp) rows = [['', LD.t('fr.f.one'), LD.t('fr.f.several')], [LD.t('fr.f.masc'), w.w + (F(w, 'mv').length ? ` (${F(w, 'mv')[0]})` : ''), mp], [LD.t('fr.f.fem'), fs, fp]];
        }
        const full = rows.filter((r) => r.slice(1).every((x) => x && x.trim()));
        if (full.length < 2) return null;
        return h('table', { class: 'forms' }, full.map((r) => h('tr', {}, r.map((x, j) => h(r[0] === '' || j === 0 ? 'th' : 'td', {}, x)))));
      }
      function checkWord(g, w) {
        const r = checkAgainst(g, accepted(w));
        if (r.ok || w.pos !== 'noun' || !w.g) return r;
        // right word, wrong or missing article
        const bare = fold(norm(g)).replace(/^l'/, '').split(' ').pop();
        if (bare === fold(w.w)) return { ok: false, partial: true, message: LD.t('fr.articleWord', { word: head(w), one: `${ONE[w.g] || 'un'} ${w.w}` }) };
        return r;
      }
      // the passé composé as said: the auxiliary, and with être the participle agreeing with the subject
      function perfect(w, p) {
        const part = F(w, 'part')[0];
        const avoir = `${AVOIR[p]} ${part}`;
        if (w.aux !== 'être') return [avoir];
        const forms = p >= 3 ? [`${part}s`, `${part}es`] : p === 2 ? [part] : [part, `${part}e`];
        return [...forms.map((x) => `${ETRE[p]} ${x}`), ...(BOTH.has(w.w) ? [avoir] : [])];
      }
      // one form, asked in a frame that shows why it has that form; slot (from grammar.js) asks for one kind only
      function formQuestion(w, slot) {
        const opts = [];
        if (w.pos === 'noun' && w.g) {
          if (F(w, 'pl').length && F(w, 'pl')[0] !== w.w) opts.push({ slot: 'pl', q: `${sayFull(w)} → les ___`, frame: LD.t('fr.q.plural'), a: F(w, 'pl'), full: F(w, 'pl').map((x) => `les ${x}`) });
          if (F(w, 'fem').length) opts.push({ slot: 'fem', q: `${ONE.m} ${w.w} → une ___`, frame: LD.t('fr.q.woman'), a: F(w, 'fem'), full: F(w, 'fem').map((x) => `une ${x}`) });
        }
        if (w.pos === 'verb' && w.f) {
          const ask = (k, frame, lead) => {
            const p = person(), form = (w.f[k] || [])[p];
            if (form) opts.push({ slot: k, q: `${lead} ${subj(p, form)}___  (${w.w})`, frame: `${LD.t(frame)} · ${PRON[p]}`, a: [form], full: [`${subj(p, form)}${form}`] });
          };
          ask('pres', 'fr.t.pres', LD.t('fr.q.now'));
          if (currentLevel() >= 2) ask('impf', 'fr.t.impf', 'Avant,');
          if (currentLevel() >= 2) ask('fut', 'fr.t.fut', 'Demain,');
          if (F(w, 'part').length && (currentLevel() >= 1 || w.i < 300)) {
            const p = person(), a = perfect(w, p);
            opts.push({ slot: 'part', q: `Hier, ${PRON[p]} ___ ___  (${w.w})`, frame: LD.t('fr.q.perfect'), a, full: [`${PRON[p]} ${a[0]}`] });
          }
        }
        if (w.pos === 'adj' && F(w, 'mp').length) {
          opts.push({ slot: 'fs', q: `Elle est ___  (${w.w})`, frame: LD.t('fr.q.fem'), a: F(w, 'fs').length ? F(w, 'fs') : [w.w] });
          opts.push({ slot: 'mp', q: `Ils sont ___  (${w.w})`, frame: LD.t('fr.q.mascPl'), a: F(w, 'mp') });
          opts.push({ slot: 'fp', q: `Elles sont ___  (${w.w})`, frame: LD.t('fr.q.femPl'), a: F(w, 'fp').length ? F(w, 'fp') : F(w, 'mp') });
          if (F(w, 'mv').length) opts.push({ slot: 'mv', q: `un ___ homme  (${w.w})`, frame: LD.t('fr.q.beforeVowel'), a: F(w, 'mv') });
        }
        const want = slot ? opts.filter((o) => o.slot === slot) : opts;
        return want.length ? pick(want) : null;
      }
      const formTyped = (g) => g.replace(/^(hier,?\s+)?(je|j['’]|tu|il|elle|on|nous|vous|ils|elles)\s*/i, '').replace(/^(elle est|ils sont|elles sont|les|une|un)\s+/i, '');

      // ---------- le / la ----------
      // nouns that take l’ are asked with un / une, which still shows the gender
      async function genderTask() {
        const ok1 = (w) => w.pos === 'noun' && (w.g === 'm' || w.g === 'f');
        const pool = W.filter((w) => ok1(w) && introduced(w.i));
        const w = pick(pool.length >= 5 ? pool : W.filter(ok1).slice(0, 80));
        const pair = elide(w) ? ['un', 'une'] : ['le', 'la'];
        const c = card(h('div', { class: 'kind' }, LD.t(elide(w) ? 'fr.genderUn' : 'fr.gender')), h('div', { class: 'prompt' }, w.w), h('div', { class: 'sub' }, w.m[0]));
        const r = await LD.choice(c, pair, w.g === 'f' ? 1 : 0, { label: (x) => h('b', { class: x === pair[0] ? 'gm' : 'gf' }, x) });
        LD.grade('g:gender', r.ok ? 3 : 1); done(r.ok);
        const pl = F(w, 'pl')[0];
        c.append(h('div', { class: `feedback ${r.ok ? 'ok' : 'no'}`, html: `<b class="big">${headHTML(w)}</b>${pl ? ` · les ${pl}` : ''} — ${esc(w.m[0])}${!r.ok ? genderHint(w) : ''}` }));
        LD.say(elide(w) ? `${ONE[w.g]} ${w.w}` : head(w));
        await LD.next(c, { auto: r.ok ? 1100 : 0 });
      }
      // the endings that tell the gender, and the common words that break them
      function genderHint(w) {
        if (w.g === 'f' && /(tion|sion|té|ette|ence|ance|ure|ise)$/.test(w.w)) return `<br><span class="dim">${LD.t('fr.hint.f')}</span>`;
        if (w.g === 'm' && /(age|ment|eau|isme|oir|ier)$/.test(w.w)) return `<br><span class="dim">${LD.t('fr.hint.m')}</span>`;
        return '';
      }

      return {
        head, headHTML, accepted, say: (w) => w.w, sayFull, ipa: (w) => w.ipa,
        introTags: (w) => [w.ha ? h('span', { class: 'tag', title: LD.t('fr.haTitle') }, LD.t('fr.ha')) : ''],
        recallPlaceholder: (w) => (w.pos === 'noun' ? 'le … / la … / l’…' : 'français'),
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
