'use strict';
// 말혈통정보 ‘프로필’ 탭(s_hr_profile, 한국마사회 로그인 필요)을 종합평가 자료로 정리한다.
//   3대 혈통표(조상마다 전적·상금·평균우승거리) · 국내 성적(거리별 기록·군별·주로상태별·대상경주) · 외국 성적 · 후대(자마) 성적과 주요 자마
// 연령별·주로상태별·주요성적처럼 이름이 같은 표가 국내·외국에 되풀이되므로, 표 제목이 아니라 머리 칸으로 가려 읽는다.
// 마적사항 표(소유자·생산자)와 대상경주의 기수 칸은 읽지 않는다(보고서·비서에게 사람 이름을 넘기지 않음).

const num = v => { const m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
// ‘4( 22%)’·‘6(30%)’ → { n, pct }. 군별·주로상태별의 2위·3위 비율은 누적(복승률·연승률)
const cut = v => { const m = String(v || '').match(/^\s*(\d+)\s*(?:\(\s*([\d.]+)\s*%?\s*\))?/); return m ? { n: +m[1], pct: m[2] != null ? +m[2] : null } : { n: null, pct: null }; };
// ‘0:14.4’·‘1:17’·‘2:08.5’ → 초
const secs = t => { const m = String(t || '').trim().match(/^(?:(\d+):)?(\d{1,2})(?:\.(\d+))?$/); return m ? (+m[1] || 0) * 60 + +m[2] + (m[3] ? +`0.${m[3]}` : 0) : null; };
const clock = s => (s == null ? '' : s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : s.toFixed(1));
const pretty = s => String(s || '').replace(/(['′’])S\b/g, '$1s').trim();   // 화면이 소유격 S 를 대문자로 적은 것

// ── 3대 혈통표: 줄마다 새로 시작하는 칸만 있어 칸 수가 3,1,2,1,3,1,2,1
const POS = [['부마', '조부', '조부의 부'], ['조부의 모'], ['조모', '조모의 부'], ['조모의 모'], ['모마', '외조부', '외조부의 부'], ['외조부의 모'], ['외조모', '외조모의 부'], ['외조모의 모']];
const ORDER = ['부마', '모마', '조부', '조모', '외조부', '외조모', '조부의 부', '조부의 모', '조모의 부', '조모의 모', '외조부의 부', '외조부의 모', '외조모의 부', '외조모의 모'];
// ‘가짜부마 (미) 2009 12전(4/2/1) 345,600 USD 1550m’ / ‘… 14전(3/2/1) 98,700천원 1200m’(국내) / ‘… 미출전’ / 상금·거리·통화가 빠진 경우
function ancestor(text, pos) {
  const t = String(text || '').replace(/\s+/g, ' ').trim(), m = t.match(/^(.*?)\s*\(([^()]*)\)\s*(\d{4})?\s*(.*)$/);
  const a = { pos, dam: /^(모마|외조)/.test(pos), name: m ? m[1].trim() : t, cty: m ? m[2].trim() : '', born: (m && m[3]) || '', n: null, w: null, p2: null, p3: null, prize: '', awd: null, rest: '' };
  const rest = m ? m[4].trim() : '';
  if (/^미출전/.test(rest)) { a.n = 0; return a; }
  const r = rest.match(/^(\d+)전\s*\(\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)[^)]*\)\s*(?:([\d,.]+)(?:\s*([A-Z]{3}|[가-힣]*원))?(?=\s|$)\s*)?(?:([\d,]{3,6})\s*m)?$/);
  if (!r) { a.rest = rest; return a; }
  return { ...a, n: +r[1], w: +r[2], p2: +r[3], p3: +r[4], prize: r[5] && num(r[5]) ? `${r[5]}${/원$/.test(r[6] || '') ? r[6] : r[6] ? ` ${r[6]}` : ''}` : '', awd: num(r[7]) || null };
}
function ancestors(t, norm, val) {
  if (t.length !== POS.length + 1 || t[0].map(norm).join(',') !== '1대,2대,3대' || !POS.every((p, i) => t[i + 1].length === p.length)) return null;
  const list = POS.flatMap((p, i) => p.map((pos, j) => ancestor(val(t[i + 1][j]), pos)));
  return ORDER.map(p => list.find(a => a.pos === p));
}

// ── 후대 성적 합계: 씨수말은 연도별 표의 ‘계’ 줄, 씨암말은 항목·값 짝
function foalSum(p) {
  const r = String(p['우승성적'] || p['경주성적'] || '').match(/(\d+)전\s*(\d+)승\s*(?:\(\s*(\d+)%\s*\))?\s*(?:2위\s*(\d+)회\s*(?:\(\s*(\d+)%\s*\))?)?/) || [];
  const o = { born: num(p['생산두수']), ran: num(p['출전두수']), won: num(p['우승두수']), n: num(r[1]), w: num(r[2]), wPct: num(r[3]), p2: num(r[4]), topPct: num(r[5]), awd: num(p['우승거리']) || null, big: String(p['대상우승'] || ''), prize: '' };
  return o.born ? { ...o, wonPct: o.ran ? Math.round((o.won || 0) / o.ran * 100) : null } : null;
}
function foalYears(rows) {
  const s = rows.find(r => r['연도'] === '계') || (rows.length === 1 ? rows[0] : null);
  if (!s) return null;
  const won = cut(s['우승두수']), w = cut(s['1위']), p2 = cut(s['2위']);
  return { born: num(s['생산두수']), ran: num(s['출전두수']), won: won.n, wonPct: won.pct, n: num(s['출전']), w: w.n, wPct: w.pct, p2: p2.n, topPct: p2.pct, awd: num(s['우승거리']) || null, big: String(s['대상우승'] || ''), prize: s['수득상금'] || '' };
}
// 자마 한 줄: ‘가짜자마(20,암,가짜모마)’ + ‘12전(3/2/1) [50,000 USD]’
function foal(r, key) {
  const m = String(r[key] || '').match(/^(.*?)\s*\((\d{2}),\s*(수|암|거),\s*(.*)\)\s*$/), g = String(r['경주성적'] || '').match(/(\d+)전\s*\(\s*(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)[^)]*\)\s*(?:([\d,]+)\s*([A-Z]{3})?)?/);
  if (!m) return null;
  return { name: pretty(m[1]), born: String(2000 + +m[2] > new Date().getFullYear() + 1 ? 1900 + +m[2] : 2000 + +m[2]), sex: m[3], mate: pretty(m[4]), n: g ? +g[1] : 0, w: g ? +g[2] : 0, p2: g ? +g[3] : 0, p3: g ? +g[4] : 0,
    prize: r['수득상금'] || (g && g[5] ? `${g[5]}${g[6] ? ` ${g[6]}` : ''}` : ''), cls: r['군'] || '', awd: num(r['우승거리']) || null, best: pretty(r['주요경력'] || r['주요성적'] || '').replace(/\s*\([\d,]+--[\d,]+--[\d,]+\)/g, '') };
}
// 씨암말은 자마 모두(자마내역), 씨수말은 사이트가 고른 일부(주요자마) — 머리 칸의 ‘부마’·‘모마’로 가림
const topFoals = (rows, key) => { const L = rows.map(r => foal(r, key)).filter(Boolean), ran = L.filter(x => x.n > 0).sort((a, b) => (num(b.prize) || 0) - (num(a.prize) || 0)), all = !/모마/.test(key); return { all, mate: all ? '부마' : '모마', total: L.length, ran: ran.length, list: ran.slice(0, 12) }; };

function parseProfile(pg, { rowsOf, pairsOf, norm, val }) {
  const out = { anc: null, home: null, abroad: null, foals: { home: null, abroad: null, dist: [], distAbroad: [], list: null, listAbroad: null } };
  const home = () => out.home || (out.home = { rec: '', prize: '', cls: '', awd: null, dist: [], grade: [], track: [], stakes: [] });
  const abroad = () => out.abroad || (out.abroad = { rec: '', prize: '', black: '', awd: null, age: [], dist: [], track: [], stakes: [] });
  const line = (r, k) => { const w = cut(r['1위']), b = cut(r['2위']), c = cut(r['3위']); return { k, n: num(r['출전']), w: w.n, p2: b.n, p3: c.n, winPct: w.pct, topPct: b.pct, showPct: c.pct, awd: num(r['우승거리']) || null, per: num(r['출전당상금']) }; };
  for (const t of pg.tables || []) {
    if (!t.length) continue;
    const head = t[0].map(norm), has = (...w) => w.every(x => head.includes(x)), rows = (...w) => rowsOf([t], w);
    if (head.join(',') === '1대,2대,3대') out.anc = ancestors(t, norm, val);
    // 국내 성적
    else if (has('공원', '거리', '평균기록')) {
      const tail = head.find(h => /^평균G[12]F$/.test(h)) || '평균G1F';
      home().dist = rows('공원', '거리', '평균기록').map(r => ({ park: r['공원'], dist: num(r['거리']), n: num(r['출전횟수']), w: num(r['1위']), p2: num(r['2위']), avg: secs(r['평균기록']), best: secs(r['최고기록']), last: secs(r['최근기록']), s1f: secs(r['평균S1F']), g3f: secs(r['평균G3F']), tail: secs(r[tail]) })).filter(r => r.dist);
    } else if (has('경주일자', '경주명', '순위')) home().stakes = rows('경주일자', '경주명', '순위').map(r => ({ date: r['경주일자'], age: r['연령'], name: pretty(r['경주명']), dist: num(r['거리']), grade: r['군'], rank: num(r['순위']), runners: num(r['출전']), time: r['기록'], prize: r['수득상금'], wt: r['부담'], body: num(r['체중']) })).sort((a, b) => String(b.date).localeCompare(String(a.date)));
    else if (has('군별', '출전당상금') && !has('출전두수')) home().grade = rows('군별', '출전당상금').map(r => line(r, r['군별'] || '등급 표시 없음'));
    else if (has('주로상태', '출전당상금') && !has('출전두수')) home().track = rows('주로상태', '출전당상금').map(r => line(r, r['주로상태'] || '-'));
    // 외국 성적
    else if (has('연도', '연령', '출전횟수', '통화')) abroad().age = rows('연도', '연령', '출전횟수', '통화').map(r => ({ year: r['연도'], age: r['연령'], n: num(r['출전횟수']), w: num(r['1위']), p2: num(r['2위']), p3: num(r['3위']), awd: num(r['평균우승거리']) || null, prize: r['수득상금'], cur: r['통화'] }));
    else if (has('주로', '주로상태', '출전횟수')) abroad().track = rows('주로', '주로상태', '출전횟수').map(r => ({ k: [r['주로'], r['주로상태']].filter(Boolean).join(' '), n: num(r['출전횟수']), w: num(r['1위']), p2: num(r['2위']), p3: num(r['3위']) }));
    else if (has('거리', '출전횟수', '복승률')) abroad().dist = rows('거리', '출전횟수', '복승률').map(r => ({ dist: num(r['거리']), n: num(r['출전횟수']), w: num(r['1위']), p2: num(r['2위']), p3: num(r['3위']) }));
    else if (has('연도', '국가', '특이사항')) abroad().stakes = rows('연도', '국가', '특이사항').map(r => ({ year: r['연도'], cty: r['국가'], rank: num(r['순위']), park: r['경마장'], what: pretty(r['특이사항']).replace(/\s*\([\d,]+--[\d,]+--[\d,]+\)/g, '') }));
    // 후대 성적
    else if (has('연도', '생산두수', '우승두수')) out.foals.home = foalYears(rows('연도', '생산두수', '우승두수'));
    else if (has('거리', '출전두수', '자마당상금')) out.foals.dist = rows('거리', '출전두수', '자마당상금').map(r => ({ k: `${num(r['거리'])}m`, ran: num(r['출전두수']), won: cut(r['우승두수']).n, n: num(r['출전']), w: cut(r['1위']).n, wPct: cut(r['1위']).pct, topPct: cut(r['2위']).pct, per: num(r['출전당상금']) })).filter(r => r.n);
    else if (has('거리구분', '거리범위')) out.foals.distAbroad = rows('거리구분', '거리범위').map(r => ({ k: `${r['거리구분']}(${r['거리범위']})`, ran: num(r['출전두수']), won: cut(r['우승두수']).n, n: num(r['출전']), w: cut(r['1위']).n, wPct: cut(r['1위']).pct, topPct: cut(r['2위']).pct, per: num(r['출전당상금($)']) })).filter(r => r.n);
    else if (/^마명\(생년/.test(head[0] || '')) { const L = topFoals(rows(head[0], '경주성적'), head[0]); if (L.total) out.foals[head.includes('군') ? 'list' : 'listAbroad'] = L; }
    else {   // 항목·값 짝으로 된 합계 표(마적사항 표는 해당 항목이 없어 지나감)
      const p = pairsOf([t]);
      if ('블랙타입' in p) { if (p['경주성적']) Object.assign(abroad(), { rec: p['경주성적'], prize: p['수득상금'] || '', black: p['블랙타입'] || '', awd: num(p['평균우승거리']) || null }); }
      else if ('생산두수' in p) out.foals['우승성적' in p ? 'home' : 'abroad'] = foalSum(p);
      else if ('경주성적' in p && '우승거리' in p && '군' in p) { if (p['경주성적']) Object.assign(home(), { rec: p['경주성적'], prize: p['수득상금'] || '', cls: p['군'], awd: num(p['우승거리']) || null }); }
    }
  }
  const f = out.foals;
  if (!(f.home && (f.home.ran || f.home.born)) && !(f.abroad && f.abroad.born) && !(f.list && f.list.total) && !(f.listAbroad && f.listAbroad.total)) out.foals = null;
  return out;
}

// 수상·주요 경주 고르기: 해마다 되풀이되는 상(연도대표마·리딩 사이어 등)은 한 줄로 모으고, 우승 → 상 → 2위 → 3위 차례로 n 줄을 골라 해 순서로
//   → { list: [{ year, cty, rank, park, what }], total(모은 뒤 줄 수) }
function stakesOf(all, n = 12) {
  const rows = [], prize = new Map();
  for (const x of all || []) {
    const m = !x.rank && !x.park ? String(x.what || '').match(/^(.+?)(?:\s+(\d+)위)?$/) : null;
    if (!m) { rows.push({ ...x }); continue; }
    const key = `${x.cty}|${m[1]}`, y = { year: x.year, rank: m[2] ? `${m[2]}위` : '' };
    if (prize.has(key)) prize.get(key).years.push(y);
    else { const r = { ...x, name: m[1], years: [y] }; prize.set(key, r); rows.push(r); }
  }
  for (const r of prize.values()) {
    const L = r.years.sort((a, b) => String(a.year).localeCompare(String(b.year)));
    if (L.length > 1) { r.year = `${L[0].year}~${L[L.length - 1].year}`; r.what = `${r.name}: ${L.map(y => [y.year, y.rank].filter(Boolean).join(' ')).join('·')}`; }
    delete r.name; delete r.years;
  }
  const order = x => (x.rank === 1 ? 0 : x.rank == null ? 1 : x.rank);
  const list = rows.map((x, i) => ({ x, i })).sort((a, b) => order(a.x) - order(b.x) || b.i - a.i).slice(0, n).sort((a, b) => String(a.x.year).localeCompare(String(b.x.year)) || a.i - b.i).map(y => y.x);
  return { list, total: rows.length };
}

// 조상의 평균우승거리(기록이 있는 조상만): 부계·모계로 나눈 단순 평균
function ancestorAwd(anc) {
  const of = L => { const v = L.map(a => a.awd).filter(Boolean); return v.length ? { m: Math.round(v.reduce((a, b) => a + b, 0) / v.length), n: v.length } : null; };
  const A = (anc || []).filter(Boolean);
  return { sire: of(A.filter(a => !a.dam)), dam: of(A.filter(a => a.dam)) };
}

module.exports = { parseProfile, ancestor, ancestorAwd, stakesOf, secs, clock, cut, num, ORDER };
