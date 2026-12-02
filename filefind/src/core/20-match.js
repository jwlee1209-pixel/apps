// 찾을 문자열 → 낱말마다 정규식, 글·파일 이름에서 찾기, 찾은 줄(줄 번호·강조 구간) 만들기
const MAX_POS = 20000;     // 파일 하나·낱말 하나에서 자리를 기억하는 수(세기는 계속한다)
const MAX_COUNT = 1000000; // 파일 하나에서 이만큼 찾으면 그만 센다
const LINE_SHOW = 240;     // 줄이 이보다 길면 찾은 곳 둘레만 보여 준다(찾은 곳 앞으로 30글자)

function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }

// '낱말 모두'·'낱말 하나라도': 빈칸으로 나누되 "따옴표 묶음"은 한 낱말, 앞에 - 를 붙이면 빼기
function splitTerms(text) {
  const out = [], re = /(-?)"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[2] !== undefined) { if (m[2]) out.push({ s: m[2], neg: m[1] === '-' }); }
    else if (m[3].length > 1 && m[3][0] === '-') out.push({ s: m[3].slice(1), neg: true });
    else out.push({ s: m[3], neg: false });
  }
  return out;
}

// spec: { text, mode: 'phrase'|'all'|'any', regex, cs(대소문자 구분), word(단어 단위) }
// → { terms: [{ s, neg, re }], mode: 'all'|'any' } | { empty: true } | { error }
function buildMatcher(spec) {
  const raw = spec.text || '';
  const parts = spec.mode === 'all' || spec.mode === 'any' ? splitTerms(raw) : (raw.trim() ? [{ s: raw, neg: false }] : []);
  if (!parts.length) return { empty: true, terms: [] };
  if (!parts.some(p => !p.neg)) return { error: '찾을 낱말이 없습니다. 앞에 - 를 붙인 낱말은 빼는 낱말입니다' };
  const flags = 'gm' + (spec.cs ? '' : 'i');
  const terms = [];
  for (const p of parts) {
    const src = spec.regex ? p.s : escRe(p.s);
    let re = null, err = null;
    for (const u of ['u', '']) {   // u(유니코드)로 먼저, 안 되는 옛 문법이면 u 없이
      try {
        const body = !spec.word ? src : u
          ? `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`
          : `(?<![\\w\\u0080-\\uFFFF])(?:${src})(?![\\w\\u0080-\\uFFFF])`;
        re = new RegExp(body, flags + u);
        break;
      } catch (e) { err = e; }
    }
    if (!re) return { error: '정규식이 올바르지 않습니다: ' + String(err && err.message || err).replace(/^Invalid regular expression:\s*/, '') };
    terms.push({ s: p.s, neg: p.neg, re });
  }
  return { terms, mode: spec.mode === 'any' ? 'any' : 'all' };
}

// 겹치지 않게 모두 찾기 → { n: 찾은 수, pos: [시작, 끝, 시작, 끝 …](cap 개까지) }. 빈 맞춤은 세지 않는다
function findAll(re, text, cap) {
  re.lastIndex = 0;
  const pos = [];
  let n = 0, m;
  while ((m = re.exec(text))) {
    const s = m.index, e = s + m[0].length;
    if (e === s) { re.lastIndex = s + 1; continue; }
    n++;
    if (pos.length < cap * 2) pos.push(s, e);
    if (n >= MAX_COUNT) break;
  }
  re.lastIndex = 0;
  return { n, pos };
}

// [[s,e] …] → 정렬하고 겹치는 것 합치기
function mergeRanges(list) {
  if (list.length < 2) return list;
  list.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = [list[0].slice()];
  for (let i = 1; i < list.length; i++) {
    const last = out[out.length - 1], r = list[i];
    if (r[0] <= last[1]) { if (r[1] > last[1]) last[1] = r[1]; } else out.push(r.slice());
  }
  return out;
}

// 글에서 → { hit: [낱말마다 찾은 수], count: 찾을 낱말(빼기 말고)을 찾은 수, pos: [[s,e] …] }
function scanText(text, M) {
  const hit = [], ranges = [];
  let count = 0;
  for (const t of M.terms) {
    const { n, pos } = findAll(t.re, text, MAX_POS);
    hit.push(n);
    if (t.neg || !n) continue;
    count += n;
    for (let i = 0; i < pos.length; i += 2) ranges.push([pos[i], pos[i + 1]]);
  }
  return { hit, count, pos: count ? mergeRanges(ranges) : [] };
}

// 파일 이름에서 → { hit, r: 강조 구간 }
function scanName(name, M) {
  const hit = [], r = [];
  for (const t of M.terms) {
    const { n, pos } = findAll(t.re, name, 50);
    hit.push(n);
    if (!t.neg) for (let i = 0; i < pos.length; i += 2) r.push([pos[i], pos[i + 1]]);
  }
  return { hit, r: mergeRanges(r) };
}

// 낱말마다 이름(hn)·내용(ht)에서 찾은 수 → 이 파일이 맞는가
// 빼는 낱말은 어디서든 나오면 안 되고, 찾을 낱말은 '모두'면 하나하나 어딘가에, '하나라도'면 하나만 있어도
function judge(M, hn, ht) {
  let any = false, all = true;
  for (let i = 0; i < M.terms.length; i++) {
    const n = (hn ? hn[i] : 0) + (ht ? ht[i] : 0);
    if (M.terms[i].neg) { if (n) return false; continue; }
    if (n) any = true; else all = false;
  }
  return M.mode === 'any' ? any : all;
}

// 줄마다 시작 자리
function lineStarts(text) {
  const a = [0];
  let i = -1;
  while ((i = text.indexOf('\n', i + 1)) !== -1) a.push(i + 1);
  return a;
}
// 자리 pos 가 들어 있는 줄(0부터)
function lineOf(starts, pos) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; }
  return lo;
}
// 줄 k 의 끝(줄바꿈 \r\n 의 \r 은 뺀다)
function lineEndAt(text, starts, k) {
  let e = k + 1 < starts.length ? starts[k + 1] - 1 : text.length;
  if (e > starts[k] && text.charCodeAt(e - 1) === 13) e--;
  return e;
}

// 찾은 자리 → 보여 줄 줄: [{ n: 줄 번호(1부터), t: 글, r: 강조 구간(앞뒤 줄이면 null), a: 앞이 잘림, b: 뒤가 잘림, g: 앞 줄과 떨어짐 }]
// ctx: 찾은 줄 앞뒤로 함께 보일 줄 수, maxRows: 찾은 줄을 이만큼까지(나머지는 more 로 수만)
function buildRows(text, pos, ctx, maxRows) {
  ctx = ctx || 0; maxRows = maxRows || 200;
  const starts = lineStarts(text), L = starts.length;
  const byLine = new Map();
  let k = 0;
  for (const [s, e] of pos) {
    while (k + 1 < L && starts[k + 1] <= s) k++;
    const ls = starts[k], le = lineEndAt(text, starts, k);
    const rs = s - ls, re = Math.max(rs, Math.min(e, le) - ls);
    let list = byLine.get(k);
    if (!list) byLine.set(k, list = []);
    list.push([rs, re]);
  }
  const keys = [...byLine.keys()];
  const shown = keys.slice(0, maxRows);
  const rows = [];
  let upto = -1, prev = -2;
  const row = (c, ranges) => {
    const ls = starts[c], le = lineEndAt(text, starts, c);
    let t = text.slice(ls, le), off = 0;
    if (t.length > LINE_SHOW) {
      const first = ranges && ranges.length ? ranges[0][0] : 0;
      off = Math.max(0, Math.min(first - 30, t.length - LINE_SHOW));
      t = t.slice(off, off + LINE_SHOW);
    }
    let r = null;
    if (ranges) {
      r = [];
      for (const [s0, e0] of ranges) {
        const s1 = Math.max(0, s0 - off), e1 = Math.min(t.length, e0 - off);
        if (e1 > s1 || (e1 === s1 && s0 - off >= 0 && s0 - off <= t.length)) r.push([s1, e1]);
      }
    }
    rows.push({ n: c + 1, t, r, a: off > 0, b: off + t.length < le - ls, g: rows.length > 0 && c !== prev + 1 });
    prev = c;
  };
  for (const kk of shown) {
    const from = Math.max(0, kk - ctx, upto + 1), to = Math.min(L - 1, kk + ctx);
    for (let c = from; c <= to; c++) row(c, byLine.get(c) || null);
    if (to > upto) upto = to;
  }
  return { rows, more: keys.length - shown.length, lines: L };
}
