// ───────────────────────── 자료 읽기: 한자·한자어·사자성어·짝·부수 ─────────────────────────
// 자료는 tools/build_data.py 와 tools/strokes.py 가 만든 글 덩어리(src/data). 빌드가 self.HANJA_DATA 로 넣는다
const DATA = globalThis.HANJA_DATA;
const LEVELS = ['8급', '7급Ⅱ', '7급', '6급Ⅱ', '6급', '5급Ⅱ', '5급', '4급Ⅱ', '4급', '3급Ⅱ', '3급', '2급', '1급'], TOP = 12;
const range = (a, b) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = a => a.reduce((x, y) => x + y, 0);

// ── 글자 ── CH 글자 → { c, lv 급수, i 외우는 차례, hun [{ h 훈들, e 음 }], rad 부수, n 총획, len 첫소리 길이, comp 짜임, note 훈의 쉬운 풀이 }
const CH = new Map(), CLIST = [], CBYLV = LEVELS.map(() => []);
{
  let lv = 0;
  for (const l of DATA.D_CHARS.split('\n')) {
    if (l[0] === '#') { lv = +l.slice(1); continue; }
    const f = l.split('|'), hun = f[1].split('/').map(x => { const k = x.lastIndexOf(' '); return { h: x.slice(0, k).split('·'), e: x.slice(k + 1) }; });
    const o = { c: f[0], lv, i: CLIST.length, hun, rad: f[2][0], n: +f[2].slice(1), len: f[3] || '', comp: f[4] || '', note: f[5] || '' };
    CH.set(o.c, o); CLIST.push(o); CBYLV[lv].push(o);
  }
}
const hunMain = o => `${o.hun[0].h[0]} ${o.hun[0].e}`;                             // 대표 훈음 하나: ‘쇠 금’
const hunFull = o => o.hun.map(x => `${x.h.join('·')} ${x.e}`).join(', ');         // 모두: ‘쇠 금, 성 김’
// 낱말 속에서 소리 e 로 읽힐 때의 훈음: 塞 은 새옹지마에서 ‘변방 새’. 두음법칙으로 바뀐 소리도 본다
const hunAs = (o, e) => { const x = o.hun.find(x => x.e === e) || o.hun.find(x => initialForm(x.e) === e) || o.hun[0]; return `${x.h[0]} ${x.e}`; };
const soundsOf = o => o.hun.map(x => x.e);
const lvOf = s => { let m = 0; for (const c of s) { const o = CH.get(c); if (!o) return 99; if (o.lv > m) m = o.lv; } return m; };

// ── 부수와 짜임 ──
const RADS = new Map(DATA.D_RADS.split('\n').map(l => l.split('|'))), PARTS = new Map(DATA.D_PARTS.split('\n').map(l => l.split('|')));
const radName = r => (RADS.get(r) || '').replace(/\(.*\)/, ''), radNick = r => { const m = /\((.*)\)/.exec(RADS.get(r) || ''); return m ? m[1] : ''; };
// 부분 글자의 훈음. 훈을 모르면 음만(‘– 표’)
const partName = x => (CH.has(x) ? hunMain(CH.get(x)) : RADS.has(x) ? radName(x) : PARTS.get(x) || '');
function compOf(o) {
  if (!o.comp) return null;
  if (o.comp.includes(',')) { const [a, p] = o.comp.split(','); return { kind: 'sound', mean: a, sound: p[0], near: +p[1] }; }
  return { kind: 'parts', parts: o.comp.split('+') };
}
// 같은 소리 부분을 가진 글자들
const FAMILY = new Map();
for (const o of CLIST) { const k = compOf(o); if (k && k.kind === 'sound') { if (!FAMILY.has(k.sound)) FAMILY.set(k.sound, []); FAMILY.get(k.sound).push(o); } }
const familyOf = o => { const k = compOf(o), key = k && k.kind === 'sound' ? k.sound : FAMILY.has(o.c) ? o.c : null; if (!key) return null; const L = FAMILY.get(key).filter(x => x !== o); return L.length ? { key, list: L } : null; };
// 모양이 비슷한 글자
const ALIKE = new Map();
for (const g of DATA.D_ALIKE.split(' ')) for (const c of g) { if (!ALIKE.has(c)) ALIKE.set(c, new Set()); for (const d of g) if (d !== c) ALIKE.get(c).add(d); }
const alikeOf = c => [...(ALIKE.get(c) || [])];
const BYSOUND = new Map(), BYRAD = new Map();
for (const o of CLIST) { for (const e of new Set(soundsOf(o))) { if (!BYSOUND.has(e)) BYSOUND.set(e, []); BYSOUND.get(e).push(o); } if (!BYRAD.has(o.rad)) BYRAD.set(o.rad, []); BYRAD.get(o.rad).push(o); }

// ── 한자어 ── { w 한자, s 소리, alt 다른 소리, lv, ez 쉬운 정도 1~5, long 첫소리가 긺, g 뜻, ex 예문(^ 자리에 낱말) }
const WORDS = [], WMAP = new Map(), WBY = new Map(), WSOUND = new Map(), WBYLV = LEVELS.map(() => []);
{
  let lv = 0;
  for (const l of DATA.D_WORDS.split('\n')) {
    if (l[0] === '#') { lv = +l.slice(1); continue; }
    const f = l.split('|'), ss = f[1].split(','), w = { w: f[0], s: ss[0], alt: ss.slice(1), lv, ez: +f[2][0], long: f[2][1] === 'L', g: f[3], ex: f[4] || '' };
    WORDS.push(w); WBYLV[lv].push(w); if (!WMAP.has(w.w)) WMAP.set(w.w, w);
    for (const c of new Set(w.w)) { let a = WBY.get(c); if (!a) WBY.set(c, a = []); a.push(w); }
    let a = WSOUND.get(w.s); if (!a) WSOUND.set(w.s, a = []); a.push(w);
  }
}
// 글자 c 가 든 낱말을 배우기 좋은 차례로: 다른 글자를 이미 아는 것, 급수 안의 것, 쉬운 것 먼저
function wordsFor(c, { lv = TOP, known = null, max = 6 } = {}) {
  const o = CH.get(c), top = Math.max(lv, o ? o.lv : 0);
  const score = w => (w.lv > top ? 40 + w.lv * 4 : 0) + w.ez * 3 + (w.w.length - 2) * 4 + (known ? [...w.w].filter(x => x !== c && !known(x)).length * 5 : 0) + (w.ex ? 0 : 1);
  // 淸掃·大淸掃·淸掃夫 처럼 같은 낱말이 든 것은 뒤로 미루어 여러 낱말이 고루 보이게 한다
  const L = (WBY.get(c) || []).map((w, i) => [score(w) + i / 1000, w]).sort((a, b) => a[0] - b[0]).map(x => x[1]), out = [], late = [];
  for (const w of L) { if (out.length >= max) break; (out.some(p => w.w.includes(p.w) || p.w.includes(w.w)) ? late : out).push(w); }
  return [...out, ...late].slice(0, max);
}

// ── 사자성어 ──
const IDIOMS = [], IDMAP = new Map();
{ let lv = 0; for (const l of DATA.D_IDIOMS.split('\n')) { if (l[0] === '#') { lv = +l.slice(1); continue; } const f = l.split('|'), x = { w: f[0], s: f[1], g: f[2], lv }; IDIOMS.push(x); IDMAP.set(x.w, x); } }

// ── 상대되는 글자·뜻이 비슷한 글자·낱말 짝·약자 ──
const pairsIn = t => t.split(' ').map(x => ({ w: x.slice(0, 2), s: x.slice(2), lv: lvOf(x.slice(0, 2)) }));
const OPP = pairsIn(DATA.D_OPP), SYN = pairsIn(DATA.D_SYN);
const wpairsIn = t => t.split(' ').map(x => { const [a, b] = x.split('-'); return { a, b, lv: Math.max(lvOf(a), lvOf(b)) }; });
const WOPP = wpairsIn(DATA.D_WOPP), WSYN = wpairsIn(DATA.D_WSYN);
const partners = L => { const m = new Map(), put = (a, b) => { if (!m.has(a)) m.set(a, new Set()); m.get(a).add(b); }; for (const p of L) { const [a, b] = p.w ? [p.w[0], p.w[1]] : [p.a, p.b]; put(a, b); put(b, a); } return m; };
const OPPOF = partners(OPP), SYNOF = partners(SYN), WOPPOF = partners(WOPP), WSYNOF = partners(WSYN);
const YAK = new Map(DATA.D_YAK.split(' ').map(x => [x[0], x[1]])), YAKBACK = new Map([...YAK].map(([a, b]) => [b, a]));

// ── 획 ── 한 글자의 획은 처음 쓸 때 푼다. 점은 0~88 칸
const STROKE_RAW = new Map(), STROKE_ABC = new Map(range(33, 127).map(i => String.fromCharCode(i)).filter(c => !'`\\$"\''.includes(c)).map((c, i) => [c, i]));
for (const l of DATA.D_STROKES.split('\n')) STROKE_RAW.set(l[0], l);
const STROKE_MEMO = new Map();
function strokesOf(c) {
  let r = STROKE_MEMO.get(c); if (r !== undefined) return r;
  const l = STROKE_RAW.get(c); r = null;
  if (l) r = l.slice(2).split(' ').map(s => range(0, s.length / 2).map(i => [STROKE_ABC.get(s[i * 2]), STROKE_ABC.get(s[i * 2 + 1])]));
  STROKE_MEMO.set(c, r); return r;
}
const strokeQuizOk = c => { const l = STROKE_RAW.get(c); return !!l && l[1] === '!'; };
