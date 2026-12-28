// ───────────────────────── 말하기 틀: 낱말·수·때를 끼워 외국어 문장을 만든다 ─────────────────────────
// 틀은 src/data/forms.txt: ‘우리말 틀 => 되옮긴 우리말 | 독일어 | 스페인어 | 불어’. 우리말 틀은 koKey(띄어쓰기 없앤 꼴)에 맞춘 정규식이고
//  빈칸: {O} 낱말(nouns.txt) {C} 센 것(커피2잔, 커피하고물2병) {P} 곳 이름 {T} 때(내일아침7시) {N} 수 {M} 돈
//  {1b?} 는 끼울 것이 없으면 비운다, {1#ist/sind} 는 하나/여럿, {1%o/a/os/as} 는 남성/여성/남성 여럿/여성 여럿(37-gram.js 의 numOf). 우리말 쪽의 $1?$2?[을/를] 은 있는 것만 잇고 조사를 붙인다
//  외국어 쪽의 {1d} 처럼 뒤에 붙은 글자는 낱말의 꼴이다(37-gram.js): d 그것이(der Bahnhof) o 그것을(den Bahnhof) e 하나를·얼마를(einen Kaffee, de l'eau) i 하나가 k 없다 t …으로(zum Bahnhof) f …의(vom Bahnhof) m 내 것을 y 내 것이 w …안에 n …이 필요하다의 꼴(불어 d’un…) b 낱말만
const SAY_MACRO = { 가: '(?:이|가|은|는|도)?', 를: '(?:을|를|은|는)?(?:좀)?', 로: '(?:으로|로)', 저: '(?:저는|전|저희는|나는|우리는|제가)?' };
const CNT_UNIT = '개|명|분|병|잔|컵|장|그릇|인분|접시|마리|캔|봉지|조각|켤레|대|박';
const SAY_SLOT = { O: '(.{1,18}?)', C: `(.{1,30}?(?:\\d+(?:${CNT_UNIT})|하나|둘|셋))`, P: '(.{2,12}?)', T: '(.{2,20}?)', M: '(\\d[\\d.만]*(?:유로|루피아|원|달러|페소)?)', N: '(\\d+)' };
// 낱말 표: ‘우리말;다른 말 | der Bahnhof/Bahnhöfe | la estación | la gare’. ~ 셀 수 없는 것(물), + 늘 여럿인 것(수건들)
let nounMap = null;
const nounInit = () => { if (nounMap) return nounMap; nounMap = new Map(); for (const l of D_NOUNS.trim().split('\n')) { const [ko, fo] = l.split('|').map(squash); if (!fo) continue; const ks = ko.split(';').map(x => x.trim()); for (const k of ks) if (!nounMap.has(k.replace(/\s/g, ''))) nounMap.set(k.replace(/\s/g, ''), { ko: ks[0], fo }); } return nounMap; };
const JOSA_TAIL = /(?:은|는|이|가|을|를|도|좀|만|요|이요|으로|로)$/;
function koNoun(s) {
  s = String(s || '').replace(/\s/g, '');
  const M = nounInit(), hit = M.get(s) || M.get(s.replace(JOSA_TAIL, '')) || M.get(s.replace(/^(?:이|그|저|제|내|저희|우리)(?=.{2})/, ''));
  return hit ? { ko: hit.ko, n: nounOf(LANG.neat(pickFo(hit.fo))) } : null;
}
let koPlaces = null;
function koPlace(s) {
  s = String(s || '').replace(/\s/g, '');
  if (!koPlaces) koPlaces = new Map(PLACES.map(([ko, fo]) => [ko.replace(/\s/g, ''), { ko, fo: fo.split(';')[0].trim() }]));
  const whole = koPlaces.get(s); if (whole) return Object.assign({ kind: '' }, whole);
  for (const [tail, kind] of [['중앙역', 'station'], ['기차역', 'station'], ['역', 'station'], ['국제공항', 'airport'], ['공항', 'airport'], ['시내', 'centre']]) if (s.endsWith(tail)) { const p = koPlaces.get(s.slice(0, -tail.length)); if (p) return { ko: p.ko + ' ' + tail, fo: p.fo, kind }; }
  return null;
}
// 센 것: 커피2잔 · 물2병하고빵1개 → { ko, list: [{ n 낱말, v 수, u 세는 말 }] }
const ONE_KO = { 하나: 1, 둘: 2, 셋: 3 };
function koCounted(s) {
  const parts = String(s || '').replace(/\s/g, '').split(/(?<=(?:개|명|분|병|잔|컵|장|그릇|인분|접시|마리|캔|봉지|조각|켤레|대|박|하나|둘|셋|[가-힣]))(?:하고|이랑|랑|그리고)(?=[가-힣])|(?<=(?:\d(?:개|병|잔|장|그릇|인분|접시|캔)))(?:과|와)/), out = [];
  for (const p of parts) {
    const m = new RegExp(`^(.+?)(?:을|를)?(?:(\\d+)(${CNT_UNIT})|(하나|둘|셋))(?:만|씩)?$`).exec(p), x = koNoun(m ? (m[1] === '차' && /[잔컵]/.test(m[3] || '') ? '홍차' : m[1]) : p);
    if (!x) return null;
    out.push({ ko: x.ko + (m ? ` ${m[2] || ONE_KO[m[4]]}${m[3] || '개'}` : ''), n: x.n, v: m ? +(m[2] || ONE_KO[m[4]]) : 0, u: m ? m[3] || '개' : '' });
  }
  return out.length ? { ko: out.map(x => x.ko).join(', '), list: out } : null;
}
// 때: 내일아침7시30분 · 다음주월요일 · 3월15일 · 저녁7시반
const DAY_KO = '오늘|내일|모레|글피|어제|그저께', WD_KO = '월|화|수|목|금|토|일';
function koWhen(s) {
  s = String(s || '').replace(/\s/g, '').replace(/(?:에|쯤|쯤에|경에|까지|부터)$/, '');
  const m = new RegExp(`^(?:(${DAY_KO})|(다음주|이번주)?(${WD_KO})요일|(다음주|이번주말|주말|다음달)|(?:(\\d{1,2})월)?(\\d{1,2})일)?(아침|오전|점심|낮|정오|오후|저녁|밤|새벽)?(?:(\\d{1,2})(?:시|:)(?:(반)|(\\d{1,2})분?)?)?$`).exec(s);
  if (!m || !s) return null;
  const [, day, wk, wd, span, mo, d, part, h, half, mi] = m;
  if (h !== undefined && (+h > 24 || +(mi || 0) > 59) || mo && +mo > 12 || d && +d > 31) return null;
  let H = h === undefined ? null : +h;
  if (H !== null && H < 12 && /오후|저녁|밤/.test(part || '') && !(part === '밤' && H < 5)) H += 12; else if (H === 12 && part === '밤') H = 0; else if (H !== null && H < 5 && /낮|점심/.test(part || '')) H += 12;
  const w = { day: day || '', wk: wk || '', wd: wd || '', span: span || '', mo: mo ? +mo : 0, d: d ? +d : 0, part: part || '', h: H, m: half ? 30 : +(mi || 0) };
  w.ko = squash([w.day, w.wk.replace('주', ' 주'), w.wd && w.wd + '요일', w.span.replace('다음주', '다음 주').replace('다음달', '다음 달').replace('이번주말', '이번 주말'), w.mo ? `${w.mo}월` : '', w.d ? `${w.d}일` : '', w.part, h === undefined ? '' : `${+h}시${w.m ? ` ${w.m}분` : ''}`].filter(Boolean).join(' '));
  return w;
}
const sayVal = (s, type) => {
  if (type === 'O') { const x = koNoun(s); if (x) return { ko: x.ko, n: x.n }; const p = koPlace(s); return p && p.kind ? { ko: p.ko, text: placeName(p), to: placeTo(p) } : null; }
  if (type === 'C') { const x = koCounted(s); return x ? { ko: x.ko, list: x.list } : null; }
  if (type === 'P') { const p = koPlace(s); return p ? { ko: p.ko, text: placeName(p), to: placeTo(p), place: p } : null; }
  if (type === 'T') { const w = koWhen(s); return w ? { ko: w.ko, text: whenOut(w), when: w } : null; }
  if (type === 'M') { const m = /^(\d+(?:\.\d+)?)(만)?(유로|루피아|원|달러|페소)?$/.exec(s); if (!m) return null; const v = +m[1] * (m[2] ? 1e4 : 1), u = m[3] || LANG.coin || '유로'; return { ko: numKoOf(v) + u, text: moneyOut(v, u) }; }
  return { ko: s, text: s, v: +s };
};
let sayMade = null;
const SAYS = () => sayMade || (sayMade = D_FORMS.trim().split('\n').filter(l => l.trim() && !l.startsWith('//')).map(l => {
  const [head, fo] = l.split('|||').map(x => x.trim()), [pat, ko] = head.split(' => ').map(x => x.trim()), body = pat.replace(/\{([가를로저])\}/g, (x, k) => SAY_MACRO[k]), type = {};
  let n = 0;
  body.replace(/\\.|\{([OCPTNM])\}|\((?!\?)/g, (x, slot) => { if (slot || x === '(') { n++; if (slot) type[n] = slot; } return x; });
  const first = (/\{([OCPT])\}/.exec(body) || [])[1];
  return { by: [], slot: first && (body.match(/\{[OCPTNM]\}/g) || []).length > 1 ? SAY_SLOT[first] : '', re: new RegExp('^(?:' + body.replace(/\{([OCPTNM])\}/g, (x, k) => SAY_SLOT[k]) + ')$'), type, fo, ko, n };
}).filter(p => p.fo));
const listOut = (list, form) => { const xs = list.map(x => (x.v ? cntOf(x.n, x.v, x.u) : npOf(x.n, form))); return xs.length < 2 ? xs[0] : `${xs.slice(0, -1).join(', ')} ${LANG.and} ${xs[xs.length - 1]}`; };
function sayFill(p, m) {
  const val = {};
  for (let i = 1; i < m.length; i++) if (m[i] !== undefined) { const v = p.type[i] ? sayVal(m[i], p.type[i]) : { ko: m[i], text: m[i] }; if (!v) return null; val[i] = v; }
  let bad = false;
  const fo = p.fo.replace(/\{(\d)([#%])([^{}]*)\}/g, (x, n, k, s) => { const v = val[n], a = s.split('/'), q = v && v.n ? numOf(v.n) : { many: false, f: false }; return a[k === '#' ? +q.many : (q.many ? 2 : 0) + (q.f ? 1 : 0)] || ''; })
    .replace(/\{(\d)([a-z])?(\?)?\}/g, (x, n, f, may) => { const v = val[n]; if (!v) { if (!may) bad = true; return ''; } return v.n ? npOf(v.n, f || 'd') : v.list ? listOut(v.list, f || 'e') : f === 't' && v.to || v.text; });
  const ko = p.ko.replace(/(?:\$\d\?)+(?:\[([^\]]+)\])?/g, (x, j) => { const s = [...x.matchAll(/\$(\d)\?/g)].map(q => (val[q[1]] ? val[q[1]].ko : '')).join(''); return j ? josa(s, j) : s; }).replace(/\$(\d)(?:\[([^\]]+)\])?/g, (x, n, j) => { const v = val[n]; if (!v) { bad = true; return ''; } return j ? josa(v.ko, j) : v.ko; });
  return bad ? null : optOf({ fo: LANG.glue(capFo(squash(pickFo(fo)))), ko: squash(ko) });
}
function sayForm(key, ok) {                                  // ok: 물음과 말이 어긋나거나 때가 빠진 것을 거르는 셈. 어긋나면 다음 틀을 본다
  for (const p of SAYS()) {
    const m = p.re.exec(key);
    if (!m) continue;
    let r = sayFill(p, m);
    if (!r && p.slot) for (let n = 1; n <= 18 && !r; n++) {      // 휴대폰을|택시에: 앞 낱말이 어디까지인지 길이를 바꿔 가며
      const re = p.by[n] || (p.by[n] = new RegExp(p.re.source.replace(p.slot, `(.{${n}})`))), x = re.exec(key);
      if (x) r = sayFill(p, x);
    }
    if (r && (!ok || ok(r))) return r;
  }
  return null;
}
const lowerHead = s => s.replace(/^([¿¡]?)(\p{Lu})(?=\p{Ll}|\s|['’])/u, (m, a, b) => a + (LANG.keepCap.test(s.replace(/^[¿¡]/, '')) ? b : b.toLowerCase()));
