// Kana in teaching order, for the kana course on the Japanese desk (ja/desk.js): hiragana, its voiced forms, its
// blends and small っ, then the same for katakana, and the long mark ー.
// Basic kana: [kana, readings, memory hint, note]. readings[0] is the standard (Hepburn) spelling; the others are
// accepted when typed. Voiced kana and blends are made from the basic rows below (their hints come from the text
// files, ja.kana.*). Marks (っ ッ ー) have no sound of their own: they are asked what they do.
'use strict';
(() => {
  const basic = (id, script, items) => ({ id, script, kind: 'basic', items });
  const H = [
    basic('a', 'h', [
      ['あ', ['a'], 'A cross with a loose loop tumbling under it, like a tumbleweed rolling past: "ah!"'],
      ['い', ['i'], 'Two short strokes facing each other, like a pair of quotation marks: "ee".'],
      ['う', ['u'], 'A dash floating over a crescent moon, and a wolf howling at it: "oooo".'],
      ['え', ['e'], 'A dash, then a zigzag that lands with a flick, like a lightning bolt: "eh?!"'],
      ['お', ['o'], 'Like あ, but a dot has jumped off to the right, like a dropped ball: "oh!"'],
    ]),
    basic('k', 'h', [
      ['か', ['ka'], 'A bent branch with a short stroke beside it: a crow sitting on it, calling "kaa".'],
      ['き', ['ki'], 'Two crossbars over a curled tail, like a kite on its string: "ki(te)".'],
      ['く', ['ku'], 'One bent stroke, like a knuckle knocking on a door: "ku, ku".'],
      ['け', ['ke'], 'A post, and a cross with a long tail beside it, like a knife next to a cake: "ke(ik)".'],
      ['こ', ['ko'], 'Two curved strokes, one over the other, like the halves of a coconut: "co(conut)".'],
    ]),
    basic('s', 'h', [
      ['さ', ['sa'], 'A cross with a curve hanging under it, like a sack hung on a peg: "sa(ck)".'],
      ['し', ['shi', 'si'], 'One long stroke that curls up at the bottom, like a shepherd’s crook: "shee(p)".', 'The standard spelling is shi.'],
      ['す', ['su'], 'A cross with a loop tied in its pole, like a soup ladle: "su(p)".'],
      ['せ', ['se'], 'A cross with a second post that curls at the foot, like a settee seen from the side: "se(ttee)".'],
      ['そ', ['so'], 'A zigzag that ends in a curve, like a sock hanging off a line: "so(ck)".'],
    ]),
    basic('t', 'h', [
      ['た', ['ta'], 'A cross next to a small こ, like a table with two plates on it: "ta(ble)".'],
      ['ち', ['chi', 'ti'], 'A cross with a round belly under it, like a wheel of cheese on a stand: "chee(se)".', 'The standard spelling is chi.'],
      ['つ', ['tsu', 'tu'], 'One wide arc, like a frown: "tsk" (tsu).', 'The standard spelling is tsu.'],
      ['て', ['te'], 'A long bar with a curve hanging from it, like canvas draped over a tent pole: "te(nt)".'],
      ['と', ['to'], 'A short tick leaning on a curve, like a crane on a tower: "to(wer)".'],
    ]),
    basic('n', 'h', [
      ['な', ['na'], 'A cross beside a loop, like a napkin tied around a fork: "na(pkin)".'],
      ['に', ['ni'], 'A post beside two short strokes, like a needle with two threads: "nee(dle)".'],
      ['ぬ', ['nu'], 'Like め, with an extra loop tied at the end: a brand-new knot, "nu" (new).'],
      ['ね', ['ne'], 'A post with a line that loops around it and curls at the end, like a necklace on a hook: "ne(cklace)".'],
      ['の', ['no'], 'One swirl, like a snail’s shell; the snail says "no rush".'],
    ]),
    basic('h', 'h', [
      ['は', ['ha'], 'A post beside a cross with a loop, like a hat on a stand: "ha(t)".', 'As the particle は (“as for”) it is said wa.'],
      ['ひ', ['hi'], 'One stroke dipping into a deep bowl, like a hiccup jumping out: "hi(c)".'],
      ['ふ', ['fu', 'hu'], 'A tick, a hook and two flicks, like a fountain splashing: "fu(ntain)".', 'The standard spelling is fu.'],
      ['へ', ['he'], 'A low peak, like a hedgehog’s back: "he(dgehog)".', 'As the particle へ (“towards”) it is said e.'],
      ['ほ', ['ho'], 'Like は with one more crossbar, like a horse’s hurdle: "ho(rse)".'],
    ]),
    basic('m', 'h', [
      ['ま', ['ma'], 'A pole with two crossbars and a coil of rope at its foot, like a ship’s mast: "ma(st)".'],
      ['み', ['mi'], 'A loop with a tail and a short stroke across it, like a note being sung: do, re, "mi".'],
      ['む', ['mu'], 'A cross with a loop and a dot, like a mug with its handle and a wisp of steam: "mu(g)".'],
      ['め', ['me'], 'Like ぬ without the knot at the end, like a melon cut with an X: "me(lon)".'],
      ['も', ['mo'], 'A hook with two bars across it, like a mop held upside down: "mo(p)".'],
    ]),
    basic('y', 'h', [
      ['や', ['ya'], 'A curved stroke, a dash and a long slant, like a yacht under sail: "ya(cht)".'],
      ['ゆ', ['yu'], 'A loop with a stroke through it, like a unicycle wheel: "yu(nicycle)".'],
      ['よ', ['yo'], 'A short bar on a post that ends in a loop, like someone kneeling in a yoga pose: "yo(ga)".'],
    ]),
    basic('r', 'h', [
      ['ら', ['ra'], 'A dash over a curve like a 5, like a radio with its aerial: "ra(dio)".'],
      ['り', ['ri'], 'Two strokes, the right one long, like the loose ends of a ribbon: "ri(bbon)".'],
      ['る', ['ru'], 'A zigzag ending in a loop, like a ring set with a ruby: "ru(by)". ろ has no loop.'],
      ['れ', ['re'], 'A post with a line that zigzags off and kicks up, like a relay runner handing over: "re(lay)".'],
      ['ろ', ['ro'], 'Like る without the loop: the loose end of a rope, "ro(pe)".'],
    ]),
    basic('w', 'h', [
      ['わ', ['wa'], 'A post with a line ending in a round curve, like a wand with a curled tip: "wa(nd)".'],
      ['を', ['o', 'wo'], 'A cross with a stroke that swoops back on itself: "whoa!" (o).', 'Said o, and only used as the object particle. On a keyboard it is typed wo.'],
      ['ん', ['n', 'nn'], 'Like a lowercase n written in a hurry: the only kana with no vowel.', 'Typed nn on a Japanese keyboard.'],
    ]),
  ];
  const K = [
    basic('Ka', 'k', [
      ['ア', ['a'], 'A hooked roof with a tick under it, like an arrow pointing down: "a(rrow)".'],
      ['イ', ['i'], 'A slanted stroke leaning on a post, like someone leaning in to whisper "ee".'],
      ['ウ', ['u'], 'Like う with a box-shaped roof: the same sound, u.'],
      ['エ', ['e'], 'Like a steel I-beam on its side: "e".'],
      ['オ', ['o'], 'Like お without the loop: a cross with a kick, o.'],
    ]),
    basic('Kk', 'k', [
      ['カ', ['ka'], 'か without its extra stroke: the same sound, ka.'],
      ['キ', ['ki'], 'き without the curl at the bottom: ki.'],
      ['ク', ['ku'], 'Like く with a small cap on top: ku.'],
      ['ケ', ['ke'], 'A tick and a long stroke with a bar, like a walking cane with its hook: "ke(in)".'],
      ['コ', ['ko'], 'Two sides of a box, like こ with its strokes joined: ko.'],
    ]),
    basic('Ks', 'k', [
      ['サ', ['sa'], 'A crossbar on two posts, one bending down, like さ’s cross with a second post: sa.'],
      ['シ', ['shi', 'si'], 'Two ticks and a long stroke that sweeps up from the bottom: shi. In ツ the long stroke comes down.', 'The standard spelling is shi.'],
      ['ス', ['su'], 'A hook with a short kick, like す without its loop: su.'],
      ['セ', ['se'], 'Like せ with the curl straightened out: se.'],
      ['ソ', ['so'], 'A short tick and a long stroke coming down from the top right: so. In ン the long stroke goes up.'],
    ]),
    basic('Kt', 'k', [
      ['タ', ['ta'], 'Like ク with one more stroke inside, one more plate on the table (た): ta.'],
      ['チ', ['chi', 'ti'], 'A tick, a bar and a hook, like the kanji 千 (thousand): chi.', 'The standard spelling is chi.'],
      ['ツ', ['tsu', 'tu'], 'Like シ, but the long stroke comes down from the top, like drops falling: tsu.', 'The standard spelling is tsu.'],
      ['テ', ['te'], 'A short bar over a long one with a hook down, like て drawn straight: te.'],
      ['ト', ['to'], 'A post with a tick, like と standing up straight: to.'],
    ]),
    basic('Kn', 'k', [
      ['ナ', ['na'], 'A leaning cross, like the left half of な: na.'],
      ['ニ', ['ni'], 'Two bars, like に without its post, and like 二 (two), which is also said ni.'],
      ['ヌ', ['nu'], 'A hook crossed by a short stroke, like ぬ’s knot drawn with straight lines: nu.'],
      ['ネ', ['ne'], 'A dot, a hook and a post with arms, like a necklace on a stand: ne.'],
      ['ノ', ['no'], 'One slanted stroke, like の with its circle cut open: no.'],
    ]),
    basic('Kh', 'k', [
      ['ハ', ['ha'], 'Two strokes leaning apart, like the kanji 八 (eight, hachi): ha.'],
      ['ヒ', ['hi'], 'A bar with a hook under it, like ひ drawn straight: hi.'],
      ['フ', ['fu', 'hu'], 'Just the top hook of ふ: fu.', 'The standard spelling is fu.'],
      ['ヘ', ['he'], 'The same shape as へ: he.'],
      ['ホ', ['ho'], 'A cross with two little feet, like the right side of ほ: ho.'],
    ]),
    basic('Km', 'k', [
      ['マ', ['ma'], 'A roof with a tick under it, like a folded map: "ma(p)".'],
      ['ミ', ['mi'], 'Three short strokes: mi, as in mittsu (three).'],
      ['ム', ['mu'], 'A corner with a dot, like む’s loop drawn with straight lines: mu.'],
      ['メ', ['me'], 'Two strokes crossing, the X at the heart of め: me.'],
      ['モ', ['mo'], 'Like も drawn straight: mo.'],
    ]),
    basic('Ky', 'k', [
      ['ヤ', ['ya'], 'Like や drawn with straight strokes: ya.'],
      ['ユ', ['yu'], 'A hook standing on a long base, the straight version of ゆ: yu.'],
      ['ヨ', ['yo'], 'Three bars on a post, the straight version of よ: yo.'],
    ]),
    basic('Kr', 'k', [
      ['ラ', ['ra'], 'A bar over a hook, like ら drawn straight: ra.'],
      ['リ', ['ri'], 'The same shape as り: ri.'],
      ['ル', ['ru'], 'Two legs, the right one kicking up, like る’s legs spread wide: ru.'],
      ['レ', ['re'], 'One stroke that kicks up, the right part of れ: re.'],
      ['ロ', ['ro'], 'A box, like ろ made square, and like the kanji 口 (mouth): ro.'],
    ]),
    basic('Kw', 'k', [
      ['ワ', ['wa'], 'Like ウ without its top tick: the round end of わ, wa.'],
      ['ヲ', ['o', 'wo'], 'Three strokes like a sideways E with a tail: o.', 'Said o; it almost never appears in katakana.'],
      ['ン', ['n', 'nn'], 'Like ソ, but the long stroke sweeps up from the bottom: n.', 'Typed nn on a Japanese keyboard.'],
    ]),
  ];
  // voiced: two ticks (dakuten) or a small circle (handakuten) on a basic kana
  const VOICED = { k: 'g', s: 'z', t: 'd', h: 'b' };
  const sound = (r, to) => ({ shi: 'ji', chi: 'ji', tsu: 'zu', fu: 'bu' })[r] || to + r.slice(1);
  function voiced(rows, script) {
    const out = [];
    for (const [c, to] of Object.entries(VOICED)) {
      const base = rows.find((r) => r.id.replace(/^K/, '') === c);
      out.push({ id: `${script}${to}`, script, kind: 'voiced', items: base.items.map(([k, r]) => {
        const v = String.fromCharCode(k.charCodeAt(0) + 1), std = sound(r[0], to);
        // ぢ and づ sound like じ and ず; on a keyboard they are typed di and du
        const extra = { ぢ: ['di'], づ: ['du'], ヂ: ['di'], ヅ: ['du'], じ: ['zi'], ジ: ['zi'] }[v] || [];
        return [v, [std, ...extra], null, null, k];
      }) });
    }
    const h = rows.find((r) => r.id.replace(/^K/, '') === 'h');
    out.push({ id: `${script}p`, script, kind: 'round', items: h.items.map(([k, r]) => [String.fromCharCode(k.charCodeAt(0) + 2), [r[0] === 'fu' ? 'pu' : 'p' + r[0].slice(1)], null, null, k]) });
    return out;
  }
  // blends: a kana from the い column and a small ya, yu or yo, read as one beat
  function blends(script) {
    const small = script === 'h' ? ['ゃ', 'ゅ', 'ょ'] : ['ャ', 'ュ', 'ョ'];
    const base = script === 'h' ? 'きしちにひみりぎじびぴ' : 'キシチニヒミリギジビピ';
    const head = { き: 'ky', し: 'sh', ち: 'ch', に: 'ny', ひ: 'hy', み: 'my', り: 'ry', ぎ: 'gy', じ: 'j', び: 'by', ぴ: 'py' };
    const also = { sh: ['sy'], ch: ['ty', 'cy'], j: ['zy', 'jy'] };
    const toHira = (c) => (script === 'h' ? c : String.fromCharCode(c.charCodeAt(0) - 0x60));
    const items = [];
    for (const b of base) {
      const hd = head[toHira(b)];
      small.forEach((s, i) => {
        const v = 'auo'[i];
        items.push([b + s, [hd + v, ...(also[hd] || []).map((x) => x + v)], null, null, b]);
      });
    }
    return { id: `${script}y`, script, kind: 'blend', items };
  }
  const marks = (script, items) => ({ id: `${script}x`, script, kind: 'mark', items });
  LD.kana = {
    rows: [
      ...H, ...voiced(H, 'h'), blends('h'), marks('h', [['っ', ['double'], null, 'In romaji the next consonant is written twice: きって = kitte.']]),
      ...K, ...voiced(K, 'k'), blends('k'), marks('k', [['ッ', ['double'], null, 'In romaji the next consonant is written twice: ベッド = beddo.'],
        ['ー', ['long'], null, 'In romaji the vowel is written twice or with a bar: コーヒー = koohii, kōhī.']]),
    ],
    // shapes that learners mix up: wrong options are taken from these first
    alike: ['あおめぬ', 'いりこ', 'うらつ', 'きさち', 'くへ', 'けはほに', 'ねれわ', 'るろ', 'まもほ', 'そてん', 'しつく', 'すむお', 'たな',
      'ちらさ', 'ゆよ', 'のめあ', 'ひし', 'シツ', 'ソンリ', 'クタケ', 'ウワフ', 'コロユ', 'チテ', 'ヌスメ', 'アマ', 'ナメノ', 'ルレ', 'エニ', 'ハル',
      'セヤ', 'キチ', 'ホネ'],
  };
})();
