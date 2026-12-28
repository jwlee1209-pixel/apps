'use strict';
// 말혈통정보 프로필 탭의 ‘전체’ 화면(s_hr_profile_all, 한국마사회 로그인 필요)을 종합평가·이퀴미터 분석 자료로 정리한다.
//   본마: 3대 혈통표(조상마다 전적·상금·평균우승거리) · 국내 성적(거리별 기록·군별·주로상태별·대상경주) · 외국 성적 · 후대(자마) 성적과 주요 자마
//   그 아래로 부마·외조부마·모마·외조모마·3대모마가 같은 꼴의 표로 이어짐(제목 줄 ‘부 마 : 이름 (국) 생년’) → kin
// 연령별·주로상태별·주요성적처럼 이름이 같은 표가 국내·외국에 되풀이되므로, 표 제목이 아니라 머리 칸으로 가려 읽는다.
// 마적사항 표(소유자·생산자)와 대상경주의 기수 칸은 읽지 않는다(보고서·비서에게 사람 이름을 넘기지 않음).

const num = v => { const m = String(v == null ? '' : v).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
// ‘4( 22%)’·‘6(30%)’ → { n, pct }. 군별·주로상태별의 2위·3위 비율은 누적(복승률·연승률)
const cut = v => { const m = String(v || '').match(/^\s*(\d+)\s*(?:\(\s*([\d.]+)\s*%?\s*\))?/); return m ? { n: +m[1], pct: m[2] != null ? +m[2] : null } : { n: null, pct: null }; };
// ‘0:14.4’·‘1:17’·‘2:08.5’ → 초
const secs = t => { const m = String(t || '').trim().match(/^(?:(\d+):)?(\d{1,2})(?:\.(\d+))?$/); return m ? (+m[1] || 0) * 60 + +m[2] + (m[3] ? +`0.${m[3]}` : 0) : null; };
const clock = s => (s == null ? '' : s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : s.toFixed(1));
const pretty = s => String(s || '').replace(/(['′’])S\b/g, '$1s').trim();   // 화면이 소유격 S 를 대문자로 적은 것

// ── 화면 읽기: 제목 줄을 만나면 다음 선대로 나눈다. 자마내역은 손자마·증손자마가 이름 앞 빈칸 3개씩으로 들여 써 있어 그 깊이(depth)도 함께 읽는다
//   → { url, title, text, tables(본마 표), secs: [{ title, tables: [{ rows, depth? }] }] } (rows 의 머리 칸은 앞에 H)
const READ = H => `(() => {
  const root = document.querySelector('#contents') || document.querySelector('.contents') || document.querySelector('#content') || document.body;
  const clean = s => String(s || '').replace(/\\s+/g, ' ').trim(), secs = [{ title: '', tables: [] }];
  for (const e of root.querySelectorAll('p, h4, h5, h6, table')) {
    if (e.tagName !== 'TABLE') { const t = clean(e.textContent); if (/^(부 ?마|모 ?마|외조부 ?마|외조모 ?마|\\d ?대 ?모마) ?:/.test(t)) secs.push({ title: t, tables: [] }); continue; }
    const rows = [...e.rows].map(r => [...r.cells].map(c => (c.tagName === 'TH' ? '${H}' : '') + clean(c.innerText || c.textContent))), t = { rows };
    if (rows.length && /^.?마 ?명 ?\\(생년/.test(rows[0][0] || '')) t.depth = [...e.rows].map(r => { const m = r.cells[0] ? r.cells[0].textContent.match(/^[\\s\\u00a0]*/)[0] : ''; return Math.round((m.split('\\u00a0').length - 1) / 3); });
    secs[secs.length - 1].tables.push(t);
  }
  return JSON.stringify({ url: location.href, title: document.title, text: String(root.innerText || '').slice(0, 160000), tables: secs[0].tables.map(t => t.rows), secs });
})()`;
// 프로필 첫 화면에서 ‘전체’ 단추가 가리키는 주소(글자 단추든 그림 단추든 이름으로 찾음)
const ALL = `(() => { const a = [...document.querySelectorAll('a[href]')].find(x => [x.textContent, ...[...x.querySelectorAll('img')].map(i => i.alt)].some(t => String(t || '').replace(/\\s+/g, '') === '전체')); return a ? a.href : ''; })()`;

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
    prize: r['수득상금'] || (g && num(g[5]) ? `${g[5]}${g[6] ? ` ${g[6]}` : ''}` : ''), cls: r['군'] || '', awd: num(r['우승거리']) || null, best: pretty(r['주요경력'] || r['주요성적'] || '').replace(MONEY, '') };
}
// 자마 목록 표의 모든 줄. depth: 0 자마, 1 손자마, 2 증손자마 … / same: 화면이 ‘위와 같음’으로 적은 말(본마나 아래 세대의 모마)
function foalRows(t, depth, norm, val) {
  const head = t[0].map(norm), out = [];
  t.forEach((r, i) => {
    if (!i || r.length !== head.length) return;
    const o = Object.fromEntries(head.map((h, j) => [h, val(r[j])])), x = foal(o, head[0]);
    if (x) out.push({ ...x, depth: (depth && depth[i]) || 0, ...(/^위와 같음/.test(o['경주성적']) ? { same: true } : {}) });
  });
  return out;
}
// 씨암말은 자마 모두(자마내역), 씨수말은 사이트가 고른 일부(주요자마) — 머리 칸의 ‘부마’·‘모마’로 가림. 손자마 줄은 세지 않는다
const topFoals = (rows, key) => { const L = rows.filter(x => !x.depth), ran = L.filter(x => x.n > 0).sort((a, b) => (num(b.prize) || 0) - (num(a.prize) || 0)), all = !/모마/.test(key); return { all, mate: all ? '부마' : '모마', total: L.length, ran: ran.length, list: ran.slice(0, 12) }; };
// 후대 성적을 거리·연령·주로·등급으로 나눈 표의 한 줄(2위 비율은 누적 = 복승률)
const foalLine = (r, k) => ({ k, ran: num(r['출전두수']), won: cut(r['우승두수']).n, n: num(r['출전']), w: cut(r['1위']).n, wPct: cut(r['1위']).pct, topPct: cut(r['2위']).pct, awd: num(r['우승거리']) || null, per: num(r['출전당상금'] || r['출전당상금($)']) });

// ── 선대의 ‘주요성적’ 칸(글 한 덩어리): ‘가 S. [G1] ($2,000,000 G)·나 S. [L] 우승 다 S. [G1] 2위’ → [{ rank, list }], 상금은 뺌
const MONEY = /\s*\(\$?\s*[\d,]+(?:--[\d,]+)*(?:\s*[A-Z]{1,3})?\)/g;
function racesOf(text) {
  const out = [];
  for (const m of String(text || '').matchAll(/(.+?)\s(우승|2위|3위)(?=\s|$)/g)) {
    const list = m[1].split('·').map(x => pretty(x.replace(MONEY, '').replace(/(\])\s*[\d,]{5,}\s*$/, '$1')).replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (list.length) out.push({ rank: m[2] === '우승' ? 1 : +m[2][0], list: [...new Set(list)].map(x => { const k = list.filter(y => y === x).length; return k > 1 ? `${x}(${k}번)` : x; }) });
  }
  return out;
}
// ‘특이사항’ 칸: ‘한국 리딩 사이어 4회·한국 리딩 사이어 2위 2회·미국 리딩 사이어 40위 1회’ → 상이거나 5위 안인 것만, 높은 순위부터
const awardsOf = text => String(text || '').split('·').map(x => { const m = x.trim().match(/^(.+?)(?:\s+(\d+)\s*위)?(?:\s+[\d.]+)?\s+(\d+)회$/); return m && { what: pretty(m[1]), rank: m[2] ? +m[2] : null, times: +m[3] }; }).filter(a => a && (a.rank == null || a.rank <= 5)).sort((a, b) => (a.rank || 1) - (b.rank || 1));
// ‘생산 129두 | 출전 16두 | 우승 10두 | 111전 20승(18%) 2위 20회(32%) | 우승거리 1297 | 블랙타입우승 2두 (2회)’
const damSide = r => { const s = foalSum({ 생산두수: r['생산'], 출전두수: r['출전'], 우승두수: r['우승'], 경주성적: r['성적'], 우승거리: r['우승거리'] }), b = String(r['비고'] || '').match(/(\d+)두\s*\((\d+)회\)/); return s && { ...s, big: b ? `${b[1]}두(${b[2]}회)` : '' }; };

// 한 말(본마 또는 선대 하나)의 표들 → 국내·외국 성적과 후대 성적. note: 선대의 주요성적 글, kids: 자마 목록의 모든 줄(손자마 포함)
function readTables(tables, { rowsOf, pairsOf, norm, val }) {
  const out = { anc: null, home: null, abroad: null, foals: { home: null, abroad: null, dist: [], age: [], track: [], grade: [], distAbroad: [], bms: null, list: null, listAbroad: null }, note: null, kids: null };
  const home = () => out.home || (out.home = { rec: '', prize: '', cls: '', awd: null, dist: [], grade: [], track: [], stakes: [] });
  const abroad = () => out.abroad || (out.abroad = { rec: '', prize: '', black: '', awd: null, age: [], dist: [], track: [], stakes: [] });
  const line = (r, k) => { const w = cut(r['1위']), b = cut(r['2위']), c = cut(r['3위']); return { k, n: num(r['출전']), w: w.n, p2: b.n, p3: c.n, winPct: w.pct, topPct: b.pct, showPct: c.pct, awd: num(r['우승거리']) || null, per: num(r['출전당상금']) }; };
  for (const T of tables || []) {
    const t = Array.isArray(T) ? T : T.rows, depth = Array.isArray(T) ? null : T.depth;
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
    else if (has('거리', '출전두수', '자마당상금')) out.foals.dist = rows('거리', '출전두수', '자마당상금').map(r => foalLine(r, `${num(r['거리'])}m`)).filter(r => r.n);
    else if (has('거리구분', '거리범위')) out.foals.distAbroad = rows('거리구분', '거리범위').map(r => foalLine(r, `${r['거리구분']}(${r['거리범위']})`)).filter(r => r.n);
    else if (has('연령', '출전두수', '출전당상금')) out.foals.age = rows('연령', '출전두수', '출전당상금').filter(r => !/계/.test(r['연령'])).map(r => foalLine(r, r['연령'])).filter(r => r.n);
    else if (has('주로상태', '출전두수', '출전당상금')) out.foals.track = rows('주로상태', '출전두수', '출전당상금').map(r => foalLine(r, r['주로상태'])).filter(r => r.n);
    else if (has('군별', '출전두수', '출전당상금')) out.foals.grade = rows('군별', '출전두수', '출전당상금').map(r => foalLine(r, r['군별'])).filter(r => r.n);
    else if (head.join(',') === '생산,출전,우승,성적,우승거리,비고') out.foals.bms = damSide(rows('생산', '성적', '비고')[0] || {});
    else if (/^마명\(생년/.test(head[0] || '')) {
      const all = foalRows(t, depth, norm, val), L = topFoals(all, head[0]), at = head.includes('군') ? 'home' : 'abroad';
      if (L.total) { out.foals[at === 'home' ? 'list' : 'listAbroad'] = L; out.kids = { ...(out.kids || {}), [at]: all }; }
    } else if (head.join(',') === '경주성적,특이사항') {
      const r = rows('경주성적', '특이사항')[0] || {}, n = { races: racesOf(r['경주성적']), awards: awardsOf(r['특이사항']) };
      if (n.races.length || n.awards.length) out.note = n;
    }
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
function parseProfile(pg, help) {
  const { note, kids, ...own } = readTables(pg.secs ? pg.secs[0].tables : pg.tables, help);   // 본마의 자마 목록은 foals 에 있는 것으로 충분
  return { ...own, kin: parseKin(pg.secs, help) };
}
// 선대: 제목 줄 ‘부 마 : 이름 (국) 생년’ 아래의 표들 → [{ role, dam(모계인지), name, cty, born, home, abroad, foals, note, kids: { home, abroad } }]
function parseKin(secs, help) {
  return (secs || []).slice(1).map(s => {
    const m = String(s.title).match(/^(.+?)\s*:\s*(.*)$/), role = m[1].replace(/\s+/g, ''), a = ancestor(m[2], role), { anc, ...t } = readTables(s.tables, help);
    for (const k of Object.keys(t.kids || {})) t.kids[k] = t.kids[k].filter(x => x.n > 0 && !x.same);   // 뛴 말만(본마와 아래 세대 모마는 뺌)
    return { role, dam: /모마$/.test(role), name: pretty(a.name), cty: a.cty, born: a.born, ...t };
  }).filter(x => x.name);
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

// ── 선대를 글로(비서용: 종합평가·이퀴미터 분석·말 정보). mstn(이름, 생년, 관계) → 'AG' 또는 ''
const ko = n => Number(n).toLocaleString('ko-KR');
const FEW = 30;   // 자마 성적을 거리·연령·주로로 나눠 볼 때, 출전이 이보다 적은 칸은 경향으로 보지 않는다
const rate = x => `${x.wPct ?? '-'}·${x.topPct ?? '-'}%`;
const KIN = ['자마', '손자마', '증손자마'];
const short = (s, n) => (String(s || '').length > n ? String(s).slice(0, n - 1) + '…' : String(s || ''));
// 전적 글: 국내·외국 어느 쪽이든 있는 것. 없으면 3대 혈통표의 전적이나 ‘미출전’
const PED = { 부마: '부마', 외조부마: '외조부', 모마: '모마', 외조모마: '외조모', '3대모마': '외조모의 모' };
function raceOf(x, anc) {
  const L = [];
  if (x.home && x.home.rec) L.push(`국내 ${x.home.rec}`);
  if (x.abroad && x.abroad.rec) L.push(`외국 ${x.abroad.rec}`);
  if (L.length) return L;
  const a = (anc || []).find(y => y && y.pos === PED[x.role]);
  return [a && a.n > 0 ? `${a.n}전(${a.w}/${a.p2}/${a.p3})` : a && a.n === 0 ? '미출전' : '경주 기록 없음'];
}
const prizeOf = x => [x.home && x.home.prize, x.abroad && x.abroad.prize].filter(p => p && num(p)).join(' + ');
const awdOf = x => (x.home && x.home.awd) || (x.abroad && x.abroad.awd) || null;
const blackOf = x => String((x.abroad && x.abroad.black) || '').replace(/[()]/g, '');
// 외국 주로(잔디·모래)별로 모은 전적
function surfaces(x) {
  const by = new Map();
  for (const r of (x.abroad && x.abroad.track) || []) { const k = String(r.k).split(' ')[0], v = by.get(k) || [0, 0, 0, 0]; by.set(k, [v[0] + (r.n || 0), v[1] + (r.w || 0), v[2] + (r.p2 || 0), v[3] + (r.p3 || 0)]); }
  return [...by.entries()].filter(([k, v]) => k && v[0]).map(([k, v]) => `${k} ${v[0]}전(${v[1]}/${v[2]}/${v[3]})`);
}
function noteOf(x, each = 4) {
  const N = x.note, L = [];
  if (!N) return L;
  for (const r of N.races) L.push(`${r.rank === 1 ? '우승' : `${r.rank}위`} ${r.list.slice(0, r.rank === 1 ? each : 2).join(', ')}${r.list.length > (r.rank === 1 ? each : 2) ? ` 외 ${r.list.length - (r.rank === 1 ? each : 2)}` : ''}`);
  if (N.awards.length) L.push(N.awards.slice(0, 4).map(a => `${a.what}${a.rank ? ` ${a.rank}위` : ''} ${a.times}회`).join(', '));
  return L;
}
// 모마의 자마 가운데 뛴 말(본마 제외)과, 외조모마·3대모마 아래에서 대상경주 입상이 있는 말(없으면 많이 이긴 말)
const rowsBy = x => [...((x.kids && x.kids.home) || []).map(k => ({ ...k, at: '국내' })), ...((x.kids && x.kids.abroad) || []).map(k => ({ ...k, at: '외국' }))];
const siblings = x => rowsBy(x).filter(k => !k.depth);
const rankBest = k => (/우승/.test(k.best) ? 2 : k.best ? 1 : 0);
function notable(x, n = 5) {
  const L = rowsBy(x), hit = L.filter(k => k.best);
  return (hit.length ? hit : L.filter(k => k.w >= 3)).sort((a, b) => rankBest(b) - rankBest(a) || b.w - a.w || a.name.localeCompare(b.name, 'ko')).slice(0, n);
}
const wonText = k => `${k.n}전(${k.w}/${k.p2}/${k.p3})`;
const money = k => (k.prize && num(k.prize) ? ` ${k.prize}${k.at === '국내' ? '원' : ''}` : '');
function foalsText(f) { return `생산 ${f.born == null ? '-' : ko(f.born)}·출전 ${f.ran == null ? '-' : ko(f.ran)}·우승 ${f.won == null ? '-' : ko(f.won)}두${f.wonPct != null && f.ran ? `(${f.wonPct}%)` : ''}${f.n ? `, ${ko(f.n)}전 ${ko(f.w || 0)}승(${rate(f)})` : ''}${f.awd ? `, 평균우승거리 ${ko(f.awd)}m` : ''}${f.big && num(f.big) ? `, 대상경주 우승 ${f.big}` : ''}`; }
function kinLines(kin, { mstn = () => '', anc = null } = {}) {
  if (!kin || !kin.length) return [];
  const L = [`선대·후대 성적(프로필 ‘전체’ 화면. 이름 뒤 괄호는 MSTN — 없으면 미확인, 비율은 승률·복승률, 나눠 보기는 출전 ${FEW}회 이상만):`], tag = (n, b, r) => { const g = mstn(n, b, r); return g ? `${n}(${g})` : n; };
  for (const x of kin) {
    const F = x.foals || {}, s = surfaces(x);
    L.push(`- ${x.role} ${tag(x.name, x.born, x.role)} ${[x.cty, x.born].filter(Boolean).join(' ')}: ${[raceOf(x, anc).join(' / '), prizeOf(x) && `상금 ${prizeOf(x)}`, blackOf(x) && `블랙타입 ${blackOf(x)}`, awdOf(x) && `평균우승거리 ${ko(awdOf(x))}m`, s.length > 1 && s.join(' '), ...noteOf(x)].filter(Boolean).join(' · ')}`);
    if (F.home) {
      const top = (F.grade || []).find(g => g.k === '1군'), part = (t, v) => { const w = (v || []).filter(r => r.n >= FEW); return w.length ? `${t} ${w.map(r => `${/^\d+m$/.test(r.k) ? `${ko(parseInt(r.k, 10))}m` : r.k} ${rate(r)}(${ko(r.n)}전)`).join(' ')}` : ''; };
      const only = F.home.born === 1 && /^[부모]마$/.test(x.role) ? '(본마뿐)' : '';
      L.push(`  국내 자마${only}: ${foalsText(F.home)}${top && !x.dam ? `, 1군에서 뛴 자마 ${top.ran}두` : ''}`);
      const p = x.dam ? [] : [part('거리별', F.dist), part('연령별', F.age), part('주로별', F.track)].filter(Boolean);
      if (p.length) L.push(`  국내 자마 나눠 보기: ${p.join(' / ')}`);
    }
    if (F.abroad) L.push(`  외국 자마: ${foalsText(F.abroad)}`);
    if (F.bms && x.role === '외조부마') L.push(`  외조부로서(외손자마, 외국): ${foalsText(F.bms)}`);
    const kids = x.role === '모마' ? siblings(x).sort((a, b) => String(a.born).localeCompare(String(b.born))).slice(0, 12) : x.dam ? notable(x) : [];
    if (kids.length) L.push(`  ${x.role === '모마' ? '뛴 형제자매' : '주요 말'}: ${kids.map(k => `${tag(k.name, k.born)} ${k.born}${k.sex}${x.role === '모마' ? '' : `[${KIN[k.depth] || '후손'}]`} 부마 ${k.mate} ${wonText(k)}${money(k)}${k.cls ? ` ${k.cls}군` : ''}${k.awd ? ` 평균우승거리 ${ko(k.awd)}m` : ''}${k.best ? ` ${short(k.best, 70)}` : ''}`).join(' / ')}`);
  }
  return L;
}

// 선대·후대 성적이 없는 까닭(있으면 '')
const kinMissing = p => (p.part ? '프로필 ‘전체’ 화면이 열리지 않아 선대와 후대 성적은 빠졌음.' : Array.isArray(p.kin) && !p.kin.length ? '프로필 ‘전체’ 화면에 선대 자료가 없었음.' : '');
const kinText = (p, mstn) => { const why = kinMissing(p); return why ? [`(${why})`] : kinLines(p.kin, { mstn, anc: p.anc }); };

// 조상의 평균우승거리(기록이 있는 조상만): 부계·모계로 나눈 단순 평균
function ancestorAwd(anc) {
  const of = L => { const v = L.map(a => a.awd).filter(Boolean); return v.length ? { m: Math.round(v.reduce((a, b) => a + b, 0) / v.length), n: v.length } : null; };
  const A = (anc || []).filter(Boolean);
  return { sire: of(A.filter(a => !a.dam)), dam: of(A.filter(a => a.dam)) };
}

module.exports = { READ, ALL, parseProfile, ancestor, ancestorAwd, stakesOf, secs, clock, cut, num, ORDER,
  FEW, KIN, kinLines, kinText, kinMissing, raceOf, prizeOf, awdOf, blackOf, noteOf, siblings, notable, wonText, short };
