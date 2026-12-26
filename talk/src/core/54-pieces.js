// ───────────────────────── 앱 인식기의 글: 글조각 → 문장 → 숫자·말 용어 다듬기, 앱 번역기의 글 다듬기 ─────────────────────────
// 앱 인식기(src/asr)는 1.28초마다 글조각을 주고, 한 번 준 글은 고치지 않으며, 문장 부호와 대문자를 넣어 준다. 수는 모두 글로 적는다(seventy-five thousand)

// ── 글조각을 문장으로: 부호에서, 부호 없이 길어지면 이음말이나 마디에서, 말을 쉬면 거기서. 낱말마다 들린 때를 안다 — 영어 귀 트기 v1.15 의 flowCutter 를 옮긴 것
// onLine(글, 문장 도중에 끊었는지)
function pieceCutter(onLine) {
  let W = [], last = 0;                                 // 아직 내보내지 않은 낱말, 마지막 글조각이 들린 때(초)
  const take = (k, open) => { const out = W.splice(0, k).filter(Boolean); if (out.some(x => nw(x) && !FILLER.has(nw(x)))) onLine(out.join(' '), !!open); };
  return {
    // 글조각 [글, 들린 때]. 낱말의 첫 조각은 ▁ 로 시작한다
    add(pieces) { for (const [p, at] of pieces) { const s = p.replace(/▁/g, ''); if (p[0] === '▁' || !W.length) W.push(s); else W[W.length - 1] += s; last = at; } },
    // t 초까지 들었다. 내보낼 것이 있으면 내보낸다
    till(t) {
      for (;;) {
        const n = W.length;
        if (!n) return;
        const calm = t - last, k = sentenceEnd(W, calm >= 0.3 ? n : n - 1, true);
        if (k) { take(k); continue; }
        const o = openEnd(W);
        if (calm >= (o === 2 ? 3 : 1.7)) { take(n, o === 2); return; }
        const need = n >= 44 ? 1 : n >= 36 ? 13 : n >= 30 ? 26 : 0, j = need ? seamAt(W, 9, n - 5, need, true) : 0;   // 문장이 서른 낱말을 넘게 이어지면 마디에서
        if (!j) return;
        take(j, true);
      }
    },
    flush() { if (W.length) take(W.length, openEnd(W) === 2); W = []; },
    rest: () => W.join(' ').trim(),
    calm: t => t - last,
  };
}

// ── 수를 숫자로 ── 통역에서 가장 틀리면 안 되는 금액·시각·날짜를 한눈에 보이게(화면에서 노랗게 도드라지는 것도 숫자뿐이다)
// 열 아래의 수는 단위가 뒤따를 때만(three furlongs → 3 furlongs, one more time 은 그대로), 문장 중간의 대문자로 시작하는 수는 이름으로 보고 그대로(Three Chimneys)
const NUM_1 = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const NUM_T = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const NUM_10 = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NUM_BIG = { thousand: 1e3, million: 1e6, billion: 1e9 };
const NUM_TH = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20, thirtieth: 30 };
const MONTHS = setOf('january february march april may june july august september october november december');
const NUM_UNIT = setOf("weeks days nights months years hours minutes seconds miles furlongs hands pounds feet inches acres kilometers kilometres meters metres degrees mares foals yearlings horses colts fillies mounts head stalls bags people percent dollars bucks o'clock a.m p.m am pm");
const NUM_NAME = setOf('hip lot stall room gate flight number barn post terminal platform page route highway exit track aisle pen grade');   // 이 말 뒤의 수는 번호
const NUM_AT = setOf('at by from until till around about before after between');
function toDigits(text) {
  // 낱말로 나누기: { raw 원래 글, c 견주는 글, p 뒤의 부호, g 뒤에 붙임표로 이어지는지(seventy-five) }
  const w = [];
  for (const t of squash(text).split(' ')) {
    const m = /^(["“'(]*)(.*?)([,.;:?!)"”…]*)$/.exec(t), parts = m[2].split('-'), num = x => { x = x.toLowerCase(); return x in NUM_1 || x in NUM_T || x in NUM_10 || x in NUM_BIG || x === 'hundred' || x in NUM_TH; };
    if (/^([ap])\.m$/i.test(m[2]) && m[3][0] === '.') { w.push({ raw: t, c: m[2].toLowerCase(), p: m[3].slice(1), g: false }); continue; }   // p.m.
    if (parts.length === 2 && num(parts[0]) && num(parts[1])) { w.push({ raw: m[1] + parts[0], c: parts[0].toLowerCase(), p: '', g: true }, { raw: parts[1] + m[3], c: parts[1].toLowerCase(), p: m[3], g: false }); continue; }
    w.push({ raw: t, c: m[2].toLowerCase(), p: m[3], g: false });
  }
  const c = i => (w[i] ? w[i].c : ''), open = i => i < 0 || !w[i].p, small = x => x in NUM_1 || x in NUM_T || x in NUM_10;
  const val = x => NUM_1[x] ?? NUM_T[x] ?? NUM_10[x];
  // i 에서 시작하는 수 → { v, j 다음 자리, big 큰 자리(thousand…)로 끝났는지, bare 자리말로만 시작했는지 } 또는 null
  function read(i) {
    let k = i, total = 0, now = 0, last = '', top = Infinity, big = 0;
    if (c(k) === 'a' && (c(k + 1) === 'hundred' || c(k + 1) in NUM_BIG) && open(k)) { now = 1; last = 'u'; k++; }
    for (; k < w.length; k++) {
      const x = c(k);
      if (k > i && !open(k - 1) && !(w[k - 1].p === ',' && last === 's' && small(x) && read0(k) < top)) break;
      if (x in NUM_1 && x !== 'zero' && ['', '10', 'h', 's', 'and'].includes(last)) { now += NUM_1[x]; last = 'u'; }
      else if ((x in NUM_T || x in NUM_10) && ['', 'h', 's', 'and'].includes(last)) { now += val(x); last = x in NUM_T ? 't' : '10'; }
      else if (x === 'hundred' && now > 0 && now < 100 && ['u', 't', '10'].includes(last)) { now *= 100; last = 'h'; }
      else if (x in NUM_BIG && now > 0 && NUM_BIG[x] < top) { total += now * NUM_BIG[x]; big = top = NUM_BIG[x]; now = 0; last = 's'; }
      else if (x === 'and' && (last === 'h' || last === 's') && small(c(k + 1)) && open(k) && !(c(k + 2) === 'a')) { last = 'and'; continue; }
      else break;
    }
    if (last === 'and') k--;
    return last ? { v: total + now, j: k, big: last === 's' ? big : 0 } : null;
  }
  // 쉼표 뒤의 수가 앞의 자리보다 작은지(one million, two hundred thousand)
  function read0(i) { let v = 0; for (let k = i; k < Math.min(w.length, i + 6); k++) { const x = c(k); if (small(x)) v += val(x); else if (x === 'hundred') v = (v || 1) * 100; else if (x in NUM_BIG) return v * NUM_BIG[x]; else break; } return v; }
  const fmt = v => (Number.isInteger(v) && v >= 1000 ? String(v).replace(/\B(?=(\d{3})+$)/g, ',') : String(v)), money = v => (v >= 1e6 && v % 1e5 === 0 ? `$${v / 1e6} million` : '$' + fmt(v));
  const two = i => (c(i) in NUM_T ? { v: NUM_T[c(i)], j: i + 1 } : c(i) in NUM_10 ? (c(i + 1) in NUM_1 && c(i + 1) !== 'zero' && open(i) ? { v: NUM_10[c(i)] + NUM_1[c(i + 1)], j: i + 2 } : { v: NUM_10[c(i)], j: i + 1 }) : /^(oh|o|zero)$/.test(c(i)) && c(i + 1) in NUM_1 && open(i) ? { v: NUM_1[c(i + 1)], j: i + 2, z: true } : null);
  const out = [];                                       // { t 글, g 붙임표로 이어지는지 }
  const put = (t, j) => { out.push({ t: t + (w[j - 1] ? w[j - 1].p : ''), g: false }); return j; };
  // 펄롱 기록의 5분의 몇 초: thirty-six and two → 36 and 2, one eleven and four → 1:11 and 4 (말이 거기서 끝날 때만)
  const fifths = i => { const y = NUM_1[c(i + 1)]; if (c(i) !== 'and' || w[i - 1].p || !(y > 0 && y < 5) || i + 2 < w.length && !w[i + 1].p) return i; out.push({ t: 'and', g: false }); return put(String(y), i + 2); };
  for (let i = 0; i < w.length;) {
    const x = c(i), before = c(i - 1), head = i === 0 || /[.?!]/.test(w[i - 1].p), named = !head && /^["“'(]*[A-Z]/.test(w[i].raw);
    const keep = () => { out.push({ t: w[i].raw, g: w[i].g }); i++; };
    if (named && !MONTHS.has(before)) { keep(); continue; }
    // 날짜: March tenth → March 10
    if ((x in NUM_TH || x in NUM_10 && c(i + 1) in NUM_TH) && MONTHS.has(before) && open(i - 1)) {
      const y = x in NUM_TH ? NUM_TH[x] : NUM_10[x] + NUM_TH[c(i + 1)], j = x in NUM_TH ? i + 1 : i + 2;
      if (y >= 1 && y <= 31) { i = put(String(y), j); continue; }
    }
    const one = x in NUM_1 || x === 'oh' && c(i + 1) in NUM_1;
    // 번호: 하나씩 부른 것(one six three nine)과 hip four twelve, room three oh five, number seven
    if (one || small(x)) {
      let k = i, s = '';
      while (k < w.length && (c(k) in NUM_1 || c(k) === 'oh' && s) && !(k > i && !open(k - 1)) && !w[k].g) { s += c(k) === 'oh' ? 0 : NUM_1[c(k)]; k++; }
      if (s.length >= 3 && !(c(k) in NUM_10 || c(k) in NUM_BIG || c(k) === 'hundred')) { i = put(s, k); continue; }
      if (NUM_NAME.has(before) || NUM_NAME.has(c(i - 2)) && before === 'number') {
        const a = x in NUM_1 && x !== 'zero' ? { v: NUM_1[x], j: i + 1 } : two(i), b = a && open(a.j - 1) ? two(a.j) : null;
        if (a && b && !(c(b.j) in NUM_BIG || c(b.j) === 'hundred')) { i = put(String(a.v) + String(b.v).padStart(2, '0'), b.j); continue; }
        if (a && a.v < 10 && !(c(a.j) in NUM_BIG || c(a.j) === 'hundred' || c(a.j) === 'and')) { i = put(String(a.v), a.j); continue; }
      }
    }
    // 시각과 기록: at three twenty → 3:20, three thirty p.m., in one eleven and four → 1:11 and 4
    if (small(x) && open(i)) {
      const a = x in NUM_1 && x !== 'zero' ? { v: NUM_1[x], j: i + 1 } : two(i), b = a && a.v <= 12 && open(a.j - 1) ? two(a.j) : null, next = b && open(b.j - 1) ? c(b.j) : '';
      const big = next in NUM_BIG || /^(hundred|dollars|bucks|percent)$/.test(next), half = /^([ap]\.?m|o'clock)$/.test(next), later = before === 'to' && /\d:\d\d$/.test((out[out.length - 2] || {}).t || '');   // later: from 6:30 to seven fifteen
      if (b && b.v < 60 && !big && (half || (b.z || b.v >= 10) && (NUM_AT.has(before) || later || before === 'in' && a.v <= 2))) { i = fifths(put(`${a.v}:${String(b.v).padStart(2, '0')}`, b.j)); continue; }
      // 해: twenty twenty-six, nineteen ninety-eight
      const y = (x === 'twenty' || x === 'nineteen') && !w[i].g ? two(i + 1) : null;
      if (y && y.v >= 10 && !(c(y.j) in NUM_BIG || c(y.j) === 'hundred' || NUM_UNIT.has(c(y.j)))) { i = put((x === 'twenty' ? '20' : '19') + y.v, y.j); continue; }
    }
    const r = (small(x) || x === 'a') && x !== 'zero' ? read(i) : null;
    if (!r || x === 'a' && /^(half|quarter|third)$/.test(before) || x === 'a' && before === 'of') { keep(); continue; }
    let { v, j } = r;
    // twenty to thirty thousand → 20,000 to 30,000, one or two weeks → 1 or 2 weeks
    const link = c(j), n2 = !r.big && v < 1000 && (/^(to|or)$/.test(link) || link === 'and' && before === 'between') && open(j - 1) ? read(j + 1) : null, pair = !!n2 && !n2.big && n2.v > v && NUM_UNIT.has(c(n2.j)) && open(n2.j - 1);
    if (n2 && n2.big && n2.v / n2.big > v) v *= n2.big;
    // two point five million, two and a half million
    if (c(j) === 'point' && c(j + 1) in NUM_1 && open(j - 1)) { let s = '', k = j + 1; while (c(k) in NUM_1 && (k === j + 1 || open(k - 1))) s += NUM_1[c(k++)]; v = +(v + '.' + s); j = k; if (c(j) in NUM_BIG && open(j - 1)) { v = Math.round(v * NUM_BIG[c(j)]); j++; } }
    else if (c(j) === 'and' && c(j + 1) === 'a' && c(j + 2) === 'half' && open(j - 1) && open(j + 2) && (c(j + 3) in NUM_BIG || NUM_UNIT.has(c(j + 3)) && v > 1)) { v += 0.5; j += 3; if (c(j) in NUM_BIG) { v *= NUM_BIG[c(j)]; j++; } }
    const next = open(j - 1) ? c(j) : '';
    if (/^(dollars|bucks)$/.test(next)) { i = put(money(v), j + 1); continue; }
    if (next === 'percent') { i = put(fmt(v) + '%', j + 1); continue; }
    if (v < 10 && Number.isInteger(v) && !(v > 1 && NUM_UNIT.has(next)) && !pair && !/^([ap]\.?m|o'clock)$/.test(next)) { while (i < j) keep(); continue; }
    if (/^year-old/.test(next)) { while (i < j) keep(); continue; }
    i = put(v >= 1900 && v <= 2099 && r.v === v && /^(in|since|of|from|by|until)$/.test(before) && !NUM_UNIT.has(next) ? String(v) : fmt(v), j);
    if (v >= 10 && v < 60) i = fifths(i);
  }
  return out.map((o, i) => o.t + (i < out.length - 1 ? (o.g ? '-' : ' ') : '')).join('');
}

// ── 앱 번역기(이 기기 안, 영→한)의 글 ── 띄어쓰기를 자주 어긋낸다(뜻은 그대로 두고 사이만 고친다). 영어 귀 트기 v1.15 의 koTidy·koClump 를 옮긴 것
const koTidy = s => squash(squash(s)
  .replace(/([가-힣)][.?!,])(?=[가-힣])/g, '$1 ')                                                                             // 했습니다.이 슬라이드
  .replace(/(\d) %/g, '$1%').replace(/\) (은|는|이|가|을|를|의|에|와|과|로|으로)(?= )/g, ')$1')                               // 40 % · (연준) 는
  .replace(/(\d) (?=(?:년|개월|월|일|시간|시|분|초|세|살|개|명|번|회|배|달러|원|위|층|대|건|곳|마리|킬로미터|미터|피트|마일|파운드|퍼센트|도|세기|가지|[천백]?만|억|조)(?:[ .,?!)]|[은는이가을를의에와과로도]|동안|간|후|전|째|이상|이하|까지|부터|$))/g, '$1')      // 25 년 동안
  .replace(/ (?=(?:었|았|였|겠)[가-힣])/g, '')                                                                                 // 것이 었으며
  .replace(/([가-힣]적) (인|이고|이며|이다|입니다)(?=[ .,?!]|$)/g, '$1$2').replace(/([가-힣%)]) 인 (?=[가-힣A-Z])/g, '$1인 ')      // 긍정적 인
  .replace(/([가-힣][^\s게이가면도은는을를야안다잘못]) (된|될|되는|되었)(?=[ .,?!가-힣])/g, '$1$2')                             // 취소 된
  .replace(/(수|가|이|에|에서|고|도|어|아|은|는)(있[는다습을었으고지어던]|없[는다습을었으고지어던이])/g, '$1 $2')               // 탄소가있는
  .replace(/([가-힣]야)(합니다|한다|했[다습]|할|하는|하며|하고)/g, '$1 $2').replace(/([가-힣]게)(했[다습]|한|할|하[는고며여기]|합니다|되[는고며어었]|된|될|됩니다)/g, '$1 $2')      // 가야합니다 · 나게했습니다
  .replace(/([다라]고)(말|보고|밝[혔히]|전[했하]|설명|주장|경고|생각|덧붙|강조|합니다|했[다습]|한다|하[는기며면여던])/g, '$1 $2')      // 있다고보고했습니다
  .replace(/([가-힣]{2,}를)(?=(?!까|지|바|테면)[가-힣]{2})/g, '$1 ').replace(/([가-힣]{2,}을)(?=보고|보는|보면|보았|통해|위해|위한|만들|가지고)/g, '$1 ').replace(/([가-힣]기)(위해|위한|때문)/g, '$1 $2')      // 변화를보기
  .replace(/([가-힣]도록)(했[다습]|한다|합니다|하[는기며여고])/g, '$1 $2').replace(/때보 다(?=[ .,])/g, '때보다').replace(/([가-힣](?:는|에|를|된|서|고|위한|하여|[^젊늙\s]은))이 (?=[가-힣])/g, '$1 이 '));      // 저는이 두
// 말하듯 긴 문장은 가끔 띄어쓰기를 통째로 빼먹는다 → 앞에 줄표를 달아 한 번 더 시키면 제대로 나온다
const koClump = s => { const t = s.split(' '), n = x => (x.match(/[가-힣]/g) || []).length; return Math.max(...t.map(n)) > 10 || t.length > 3 && n(s) / t.length > 4.8; };
