'use strict';
// 베팅 조합 분석(모의): 주인의 예상기를 돌려 얻은 확률과 승식별 배당을 합쳐, 기대 회수율이 기준(기본 90%) 이상인 조합 묶음과 사유를 보낸다.
//   · 계산은 bets-math.js, 배당은 bets-odds.js(공공데이터) 또는 배당판 사진에서 읽은 숫자
//   · 배당이 아직 없으면 ‘이 배당 이상이면 기대 90%’ 조건표를 준다
//   · 제시한 묶음은 모의 장부(bets/log.json)에 적고, 경주 뒤 확정 배당으로 채점해 실제 회수율을 보여 준다
//   · 마권을 사는 기능은 없다. ‘과거 회수율’ 근거(rules.json)는 주인 자료라 코드·저장소에 넣지 않고 PC 에만 둔다
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const browser = require('./browser');
const race = require('./race');
const second = require('./race-engine');
const training = require('./training');
const config = require('../config');
const M = require('./bets-math');
const O = require('./bets-odds');
const { dataPath, readJson, writeJson, kst, kstDate, p2, WD, sleep, clip, log, note } = require('../core');

const { POOLS } = M;
const cfg = () => ({ target: 90, units: 10, won: 1000, ...(config.get().bets || {}) });
const dir = () => { const d = dataPath('bets'); fs.mkdirSync(d, { recursive: true }); return d; };
const FILE = n => path.join(dir(), n);
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const circ = n => CIRC[n - 1] || `(${n})`;
const pct = x => (x == null ? '-' : x >= 0.0995 ? `${Math.round(x * 100)}%` : `${(x * 100).toFixed(1)}%`);
const odd = o => (o >= 100 ? Math.round(o).toLocaleString('ko-KR') : (+o).toFixed(1));
const dayMs = s => Date.parse(`${s}T00:00:00+09:00`);
const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
const wd = s => WD[kst(new Date(dayMs(s))).wd];
const hm = t => { const k = kst(new Date(t)); return `${p2(k.h)}:${p2(k.mi)}`; };
const startMs = R => (/^\d{1,2}:\d{2}$/.test(R.start || '') ? dayMs(R.date) + (+R.start.split(':')[0] * 60 + +R.start.split(':')[1]) * 60e3 : null);
const clock = { now: () => Date.now() };   // 시험에서 ‘출발 3분 전’을 만들 때 바꿔 낌
const minutes = R => { const sm = startMs(R); return sm ? (sm - clock.now()) / 60e3 : null; };   // 출발까지 남은 분
const EARLY = 30;   // 이보다 많이 남았으면 들어온 돈이 거의 없어(3% 밑) 배당으로 셈하지 않고 조건만 준다
const ids = R => `${R.date}|${R.venue}|${R.no}`;
const comboText = t => t.nos.map(circ).join(POOLS[t.pool].ord ? '→' : '');

// ── 짧은 말 알아듣기: ‘서울 5경주 베팅’, ‘내일 부경 베팅 조합’, ‘베팅 성적’ → Claude 를 거치지 않고 바로 셈한다(경주 직전에 빨리 답하게)
const DAYWORD = [[/모레/, 2], [/내일/, 1], [/오늘|지금/, 0]];
function dateWord(s, now = Date.now()) {
  for (const [re, n] of DAYWORD) if (re.test(s)) return kstDate(new Date(now + n * 86400e3));
  const m = s.match(/(이번\s*주\s*)?([금토일])요일/);
  if (m) return kstDate(new Date(now + ((('일월화수목금토'.indexOf(m[2]) - kst(new Date(now)).wd + 7) % 7) * 86400e3)));
  return null;
}
function parse(text, now) {
  const sp = race.parseSpec(text);
  if (!sp.date) { const d = dateWord(text, now); if (d) sp.date = d; }
  return sp;
}
function isCall(text, now) {
  const t = String(text || '').trim();
  if (!t || t.length > 40 || !/베팅|배팅|마권|모의\s*장부/.test(t)) return null;
  if (/(?:베팅|배팅|모의)\s*(?:조합\s*)?(?:성적|장부|결과|채점|회수율)/.test(t) && !/\d/.test(t)) return { what: 'score' };
  if (/왜|어떻게|설명|뜻|방법|기준|설정|금액|만\s*원|천\s*원|단위|예약|알림|사\s*줘|구매|하지\s*마|취소|제외|배당|기수/.test(t)) return null;   // 설명·조건이 붙은 말은 Claude 가 읽는다
  const rest = t.replace(/20\d{2}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}\s*(?:\/|월)\s*\d{1,2}\s*일?|\d{1,2}(?:\s*[·,~]\s*\d{1,2})*\s*(?:R|경주|레이스)?|서울|부경|부산|영천|제주|경마(장|공원)?|이번\s*주|주말|오늘|내일|모레|지금|[금토일]요일|베팅|배팅|마권|최적의?|승식별?|복병|조합|추천|제시|분석|정보|조건표|해\s*줘|해\s*주세요|알려\s*줘|보여\s*줘|줘|주세요|좀|의|을|를|은|는|에|할|만/gi, '').replace(/[\s.!?~]+/g, '');
  if (rest) return null;
  const sp = parse(t, now);
  return { what: /조건표/.test(t) || !sp.nos.length ? 'sheet' : 'pick', specs: [sp] };
}

// ── 예상기 읽기: 예상기 페이지에 출마표를 넣고 [예상하기]를 누른 뒤, 계산 엔진(KRA)의 확률과 화면의 예상평·복병을 읽는다(예상기 코드는 비서용 크롬 안에서만 돈다)
const READ = `(text, ex) => {
  if (typeof KRA === 'undefined' || !KRA || typeof KRA.analyzeText !== 'function') return null;
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null), cl = s => String(s || '').replace(/\\s+/g, ' ').trim();
  const secs = [...document.querySelectorAll('#races section.race, #races > section, section.race')].map(s => ({ t: cl(s.innerText).slice(0, 400),
    fc: [...s.querySelectorAll('.fc p')].map(p => { const l = p.querySelector('.fc-l'); if (!l) return null; const c = p.cloneNode(true); c.querySelector('.fc-l').remove(); c.querySelectorAll('br').forEach(b => b.replaceWith('\\n')); return [cl(l.textContent), c.textContent.split('\\n').map(cl).filter(Boolean)]; }).filter(Boolean),
    dark: [...s.querySelectorAll('.dark .dk')].map(d => cl(d.innerText)) }));
  const beta = KRA.MA && Array.isArray(KRA.MA.beta) && KRA.MA.beta[0] > 0 ? KRA.MA.beta : null;
  return (KRA.analyzeText(text, { model: 'S4T', excludeMap: ex || {} }) || []).filter(r => r && !r.error && r.race && r.run && r.run.length).map(r => {
    const g = r.race, re = new RegExp('(^|[^0-9])' + g.race_no + '\\\\s*(경주|R)');
    const s = secs.find(x => (x.t.includes(g.date) || !/\\d{4}-\\d{2}-\\d{2}/.test(x.t)) && x.t.includes(g.meet) && re.test(x.t)) || { fc: [], dark: [] };
    const no = ix => r.run[ix] && r.run[ix].no;
    return { venue: g.meet, date: g.date, no: g.race_no, dist: num(g.dist), cls: g.cls || '', cond: g.cond || '', start: g.start || '', label: r.modelLabel || '', valid: r.modelKey === 'S4T',
      cal: r.cal || [1, 1, 1], lam: beta ? [beta[1] / beta[0], beta[2] / beta[0]] : null,
      run: r.run.map(h => ({ no: h.no, name: h.name, mstn: h.mstn || '', sex: h.sex || '', age: num(h.age), eta: num(h.eta), pw: num(h.p_win), p3: num(h.p_top3), s1: num(h.s1avg), fin: num(h.finish), dnf: !!h.dnf })),
      order: (r.order || []).map(no), c: r.r1 && r.r1.order ? r.r1.order.map(no) : null, out: (r.horses || []).filter(h => h.status === '취소').map(h => h.no), done: !!r.hasRes, fc: s.fc, dark: s.dark, warn: (r.warn || []).slice(0, 4) };
  });
}`;
// 확률을 내주는 계산 엔진이 든 예상기(S4 를 먼저, 없으면 같은 엔진이 든 다른 예상기)
const seen = new Map();   // 예상기 파일은 몇 MB 라, 한 번 살펴본 파일은 기억해 둔다
function engine() {
  const ok = m => { const k = `${m.path}|${m.size}|${m.mtime}`; if (!seen.has(k)) { let v = false; try { const h = fs.readFileSync(m.path, 'utf8'); v = /analyzeText/.test(h) && /S4T/.test(h); } catch {} seen.set(k, v); } return seen.get(k); };
  const ms = race.models().filter(m => !second.is(m) && ok(m));
  return ms.find(m => /S4/i.test(m.name)) || ms[0] || null;
}
const other = () => race.models().find(m => second.is(m)) || null;   // 함께 보는 다른 예상 프로그램(경주예측 A)
async function readPage(file, text, ex) {
  await browser.gotoTrusted(pathToFileURL(file).href);
  const r = await browser.evalTrusted(`(${race.FILL})(${JSON.stringify(text)})`, 60000);
  if (r && r.err) throw new Error(`예상기: ${r.err}`);
  for (let i = 0, n = 0, same = 0; i < 60 && same < 2; i++) { await sleep(200); const c = await browser.evalTrusted(race.COUNT); same = c > 0 && c === n ? same + 1 : 0; n = c; }
  const out = await browser.evalTrusted(`(${READ})(${JSON.stringify(text)}, ${JSON.stringify(ex || {})})`, 60000);
  if (!out) throw new Error('이 예상기에서는 확률을 읽을 수 없습니다(계산 엔진 KRA 가 없음). 출마표_예상_S4 파일을 넣어 주세요.');
  return out;
}

// 출전마분석정보: 오늘 모아 둔 하루치가 있으면 그것을, 없으면 그 경주만(번호가 없으면 하루 전체) 모은다
async function cards(date, venue, nos) {
  const f = path.join(dataPath('races'), `${date.replace(/-/g, '')}_${venue}_출전마분석정보.txt`), today = kstDate();
  if (fs.existsSync(f)) {
    const at = fs.statSync(f).mtimeMs, text = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
    if ((at >= dayMs(today) || (date > today && Date.now() - at < 12 * 3600e3)) && nos.every(n => new RegExp(`\\)\\s*${n}\\s*경주`).test(text))) return text;
  }
  const col = await race.collect(nos.length ? { from: date, to: date, only: nos.map(n => ({ q: '', venue, date, nos: [n] })) } : { from: date, to: date, meets: [venue] });
  if (!col.files.length) throw new Error(col.text);
  return race.readCollected(col.files);
}
// 경주들의 예상 → [R]. 같은 날 셈해 둔 것이 있으면 다시 돌리지 않는다. out: 출전취소 { 경주번호: [마번] }
async function models(date, venue, nos, { out = {}, fresh = false } = {}) {
  const m = engine();
  if (!m) throw new Error('확률을 읽을 수 있는 예상기가 없습니다. 출마표_예상_S4 HTML 파일을 텔레그램으로 비서에게 보내거나 설정 화면 ⑧에서 넣어 주세요.');
  const a = other(), sig = [m, a].filter(Boolean).map(x => `${x.name}|${x.size}|${Math.round(x.mtime)}`).join('|'), all = readJson(FILE('model.json'), {}), today = kstDate();
  const kOf = n => `${date}|${venue}|${n}|${(out[n] || []).join(',')}`, good = c => c && c.sig === sig && !fresh && (c.day === today || (date > today && Date.now() - c.at < 12 * 3600e3));
  if (nos.length && nos.every(n => good(all[kOf(n)]))) return nos.map(n => all[kOf(n)].R);
  const text = await cards(date, venue, nos), trn = await race.withTraining(text, [m]);
  const ex = Object.fromEntries(Object.entries(out).filter(([, l]) => l.length).map(([n, l]) => [`${venue}_${date}_${n}`, l]));
  const list = (await readPage(trn.paths[m.name] || m.path, text, ex)).filter(R => R.date === date && (!nos.length || nos.includes(R.no)));
  if (!list.length) throw new Error('예상기가 이 경주의 확률을 내지 못했습니다(출마표 형식을 확인해 주세요).');
  if (a) {   // 두 번째 예상: 못 읽어도 S4+ 만으로 계속한다
    try {
      const l2 = await second.read(a.path, text, out);
      for (const R of list) { const x = l2.find(y => y.date === R.date && y.venue === R.venue && y.no === R.no); if (x && !x.error && !x.noHist && x.run.every(h => h.p3 != null)) R.a = { ver: x.ver, order: x.run.map(h => h.no), p3: Object.fromEntries(x.run.map(h => [h.no, h.p3])), extra: x.extra, why: x.why }; }
    } catch (e) { log('경주예측 읽기 실패', e.message); }
  }
  for (const R of list) { R.trn = trn.note || ''; R.engine = m.name; all[`${date}|${R.venue}|${R.no}|${(out[R.no] || []).join(',')}`] = { at: Date.now(), day: today, sig, R }; }
  for (const k of Object.keys(all)) if (k.slice(0, 10) < kstDate(new Date(Date.now() - 10 * 86400e3))) delete all[k];
  writeJson(FILE('model.json'), all);
  return list;
}
// 날짜를 말하지 않았을 때: 그 경마장(없으면 서울·부경)의 가장 가까운 경주일. 여러 경마장이면 그날 여는 곳 모두
async function days({ venue, date, nos }) {
  const today = kstDate(), code = venue ? race.MEET_CODE[venue] : null, NAME = { 1: '서울', 3: venue === '영천' ? '영천' : '부경', 2: '제주' };
  if (venue && date) return [{ date, venue }];
  let l = [];
  try { l = (await race.listDays()).filter(x => (code ? x.meet === code : x.meet !== '2') && (date ? x.date === date : x.date >= today) && (!nos.length || !x.races.size || nos.some(n => x.races.has(n)))); } catch (e) { log('경주일 목록 읽기 실패', e.message); }
  if (l.length) return l.filter(x => x.date === l[0].date).map(x => ({ date: x.date, venue: NAME[x.meet] || '서울' }));
  if (nos.length) {   // 목록이 비었으면 이번 주를 하루씩 열어 본다
    const col = await race.collect({ only: [{ q: '', venue, date, nos }] });
    if (!col.files.length) throw new Error(col.text);
    return [{ date: col.files[0].date, venue: col.files[0].venue }];
  }
  throw new Error(date ? `${md(date)}에 올라온 출전마분석정보가 없습니다(보통 경주 2~3일 전에 올라옵니다).` : '올라와 있는 경주가 없습니다(보통 경주 2~3일 전에 올라옵니다).');
}

// ── 과거 회수율 근거(주인 자료): 조합의 모양에 맞는 첫 줄을 붙인다
const RULES = 'gilnavi-bet-rules';
const isRules = buf => buf && buf.length > 40 && buf.subarray(0, 600).toString('utf8').includes(`"${RULES}"`);
function importRules(buf) {
  let o; try { o = JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, '')); } catch { throw new Error('베팅 근거 파일을 읽지 못했습니다(JSON 이 깨짐)'); }
  if (o.format !== RULES || !Array.isArray(o.rules)) throw new Error('베팅 근거 파일이 아닙니다');
  const had = readJson(FILE('rules.json'), null);
  if (had && String(had.made || '') > String(o.made || '')) return { n: had.rules.length, made: had.made, kept: true };
  writeJson(FILE('rules.json'), o);
  note('베팅', `과거 회수율 근거 ${o.rules.length}줄 저장(${o.made || ''})`);
  return { n: o.rules.length, made: o.made || '' };
}
const rulesText = r => `베팅 조합의 과거 회수율 근거를 ${r.kept ? '이미 더 새것으로 갖고 있습니다' : '저장했습니다'}(${r.made} · ${r.n}줄).`;
function importNear(d0) {
  const done = [];
  for (const d of [d0, path.join(d0, '베팅')]) {
    let names = []; try { names = fs.readdirSync(d); } catch { continue; }
    for (const f of names.filter(x => /베팅.*\.json$/i.test(x))) {
      try { const b = fs.readFileSync(path.join(d, f)), had = readJson(FILE('rules.json'), null); if (isRules(b) && (!had || String(had.made || '') < String(JSON.parse(b.toString('utf8').replace(/^\uFEFF/, '')).made || ''))) { importRules(b); done.push(f); } } catch (e) { log('베팅 근거 가져오기 실패', f, e.message); }
    }
  }
  return done;
}
// 옆 ‘베팅’ 폴더에 둔 예상 프로그램(HTML)을 예상기로 넣는다 — 20MB 가 넘는 파일은 텔레그램으로 보낼 수 없어서. 같은 파일은 한 번만.
// 끝이 </html> 이 아니면 아직 복사 중인 것으로 보고 다음에 다시 본다
const ended = (f, size) => { const fd = fs.openSync(f, 'r'), b = Buffer.alloc(Math.min(300, size)); try { fs.readSync(fd, b, 0, b.length, size - b.length); } finally { fs.closeSync(fd); } return /<\/html>\s*$/i.test(b.toString('latin1')); };
function importModels(d0) {
  const d = path.join(d0, '베팅'), had = readJson(FILE('imported.json'), {}), done = [];
  let names = []; try { names = fs.readdirSync(d); } catch { return done; }
  for (const f of names.filter(x => /\.html?$/i.test(x))) {
    try {
      const full = path.join(d, f), st = fs.statSync(full), k = `${f}|${st.size}|${Math.round(st.mtimeMs)}`;
      if (had[k] || !st.isFile() || !st.size) continue;
      if (!ended(full, st.size)) { log('예상 프로그램이 아직 다 복사되지 않음', f); continue; }
      if (second.is({ path: full, size: st.size, mtime: st.mtimeMs }) || /analyzeText/.test(fs.readFileSync(full, 'utf8'))) { race.saveModel(f, fs.readFileSync(full)); done.push(f); }
      had[k] = Date.now(); writeJson(FILE('imported.json'), had);
    } catch (e) { log('예상 프로그램 가져오기 실패', f, e.message); }
  }
  return done;
}
// ‘베팅’ 폴더 다시 보기: 켤 때(main.js 가 프로그램 폴더를 알려 줌)와 경마 예상·베팅을 할 때마다 — 새 판을 폴더에 넣기만 하면 다시 켜지 않아도 쓰인다
let home = '';
function pullNear(dir) {
  if (dir) home = dir;
  const got = [];
  if (home) for (const f of [importNear, importModels]) { try { got.push(...f(home)); } catch (e) { log('베팅 폴더 가져오기 실패', e.message); } }
  return got;
}
const inR = (v, r) => !r || (v != null && v >= r[0] && v <= r[1]);
function evidence(t, X) {
  const rs = ((readJson(FILE('rules.json'), null) || {}).rules || []).filter(r => r.pool === t.pool && (!r.venue || r.venue.includes(X.R.venue)));
  const fit = (no, c) => !c || (inR(X.mr[no], c.mr) && inR(X.pop[no], c.pop) && inR(X.s1r[no], c.s1) && inR((X.odds.WIN || {})[no], c.wo) && (!c.dark || (X.dark.includes(no) && (c.dark !== 'S4' || /S4/.test(X.from[no] || '')))));
  const perms = a => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p])));
  return rs.find(r => inR(t.pm, r.mp) && inR(t.pm * t.odds, r.mev) && (!r.xev || (X.C.xwin && inR(X.C.xwin[t.nos[0]] * t.odds, r.xev)))
    && (!r.pos || (POOLS[t.pool].ord ? [t.nos] : perms(t.nos)).some(p => p.every((no, i) => fit(no, r.pos[i]))))) || null;
}

// ── 한 경주 셈하기
function view(R, odds) {   // 순위·이름 등 사유에 쓰는 것
  const nos = R.run.map(h => h.no), rank = (l, f) => Object.fromEntries(l.slice().sort((a, b) => f(a) - f(b) || a - b).map((x, i) => [x, i + 1])), W = odds.WIN || {};
  const s1 = R.run.filter(h => h.s1 > 0), min = s1.length ? Math.min(...s1.map(h => h.s1)) : 0;
  const mr = Object.fromEntries(R.order.map((x, i) => [x, i + 1])), pop = Object.keys(W).length >= 5 ? rank(nos.filter(x => W[x] >= 1), x => W[x]) : {};
  // 복병: S4 화면의 복병 + 경주예측의 추가 후보(6위·하위권 신호·종반 빠름). 인기 3위 안이거나 S4 3위 안인 추가 후보는 복병으로 보지 않는다
  const from = {}, dark = [];
  for (const [n, w] of [...R.dark.map(d => [CIRC.indexOf((d.match(/[①-⑳]/) || [''])[0]) + 1, 'S4']), ...((R.a && R.a.extra) || [])]) if (n > 0 && nos.includes(n) && !(pop[n] <= 3) && (w === 'S4' || mr[n] > 3)) { if (!from[n]) dark.push(n); from[n] = from[n] ? `${from[n]}·${w}` : w; }
  return { R, odds, nos, dark, from, ar: R.a ? Object.fromEntries(R.a.order.map((x, i) => [x, i + 1])) : {}, mr, cr: R.c ? Object.fromEntries(R.c.map((x, i) => [x, i + 1])) : {}, pop,
    s1r: Object.fromEntries(R.run.map(h => [h.no, h.s1 > 0 ? (h.s1 === min ? 1 : 2) : null])), h: Object.fromEntries(R.run.map(h => [h.no, h])) };
}
const nameOf = (X, no) => { const h = X.h[no] || {}; return `${circ(no)}${h.name || ''}${h.mstn ? `(${h.mstn})` : ''}`; };
// 복병 줄의 이름: 경주예측의 두 규칙이 함께 고른 말이면 ‘일치마’라고 붙인다(참고 — 셈에는 넣지 않음)
const both = (X, no) => /일치마/.test(X.from[no] || '');
const darkName = (X, no) => { const s = nameOf(X, no); return !both(X, no) ? s : s.endsWith(')') ? `${s.slice(0, -1)}·일치마)` : `${s}(일치마)`; };
// 예상평에서 그 말의 강점 한 가지(예상기가 쓴 글 그대로, 다만 ‘능검’은 ‘주행심사’로 적음)
const strong = (X, no) => said(X, no).replace(/능검/g, '주행심사');
function said(X, no) {
  for (const [lab, lines] of X.R.fc) for (const l of lines) {
    if (!/축마|대항/.test(lab) || !l.startsWith(circ(no))) continue;
    const s = (l.split(/\s—\s/)[1] || '').replace(/^강점:\s*/, '').split(/\s\/\s/)[0];
    if (!s || /^(약점|참고|뚜렷한)/.test(s)) return '';
    const m = s.match(/^([^()]+\((?:[^()]|\([^()]*\))*\))/);
    return clip1((m ? m[1] : s).trim(), 46);
  }
  return ((X.R.a && X.R.a.why && X.R.a.why[no]) || [])[0] || '';
}
const lab = R => (R.valid ? 'S4+' : 'S4');
const ranks = (X, no) => `${lab(X.R)} ${X.mr[no]}위${X.ar[no] ? `·A ${X.ar[no]}위` : ''}${X.pop[no] ? `·인기 ${X.pop[no]}위` : ''}`;
const clip1 = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const WEAK = new Set(['EXA', 'QPL', 'TLA']);   // 확률을 맞추기 어려운 승식 → 묶음에서 4단위까지만

// 두 예상을 섞는 비중(경마장마다 지난 경주로 맞춤)
const also = (R, run) => (R.a ? [{ eta: M.strength(run.map(h => R.a.p3[h.no] ?? 0.05)), w: R.venue === '서울' ? 0.35 : 0.7 }] : []);
// left: 출발까지 남은 분(마감 때 배당이 내려갈 몫을 미리 뺌). 지난 경주면 확정 배당으로 본다
function solve(R, odds, { units, target, left = minutes(R), skip = null } = {}) {
  const c = cfg(), X = view(R, odds), T = (target || c.target) / 100;
  const run = R.order.map(x => X.h[x]).filter(h => h && h.eta != null);
  const C = X.C = M.combine({ nos: run.map(h => h.no), model: { eta: run.map(h => h.eta), cal: R.cal, lam: R.lam }, also: also(R, run), odds });
  let all = M.tickets(C, odds, { left }).map(t => ({ ...t, own: ['PLC', 'QPL'].includes(t.pool) ? t.pk : (1 - POOLS[t.pool].take) / t.odds }));
  const odd1 = skip ? all.filter(t => skip(t) && t.ev >= T) : [];
  if (skip) all = all.filter(t => !skip(t));
  const cand = all.filter(t => t.ev >= T && t.p >= POOLS[t.pool].min).map(t => ({ ...t, why: evidence(t, X), dk: t.nos.filter(x => X.dark.includes(x)) }));
  const sum = (l, f) => l.filter(f).reduce((a, x) => a + x.u, 0), most = t => (t.p >= 0.12 ? 3 : t.p >= 0.04 ? 2 : 1);   // 드문 조합일수록 적게 놓는다
  const b = M.choose(C, cand, { units: units || c.units,
    limit: (t, now) => sum(now, x => x.pool === t.pool && x.k === t.k) < most(t) && (!WEAK.has(t.pool) || sum(now, x => WEAK.has(x.pool)) < 4) && sum(now, x => x.pool === t.pool) < (t.pool === 'TRI' ? 3 : 4),
    bonus: (t, now) => (t.why && t.why.roi ? (t.why.roi >= 100 ? 1.1 : t.why.roi >= 90 ? 1.05 : 0.9) : 1) * (t.dk.length && !now.some(x => x.dk.length) ? 1.25 : 1) });
  const ord = Object.keys(POOLS);
  b.list.sort((x, y) => ord.indexOf(x.pool) - ord.indexOf(y.pool) || y.u - x.u || y.p - x.p);
  // 묶음에 없는 승식에서 가장 나은 것 하나씩(기준에 못 미친 것) — 묶음에 복병이 없으면 복병이 든 것 하나도
  const best = f => all.filter(t => t.ev < T && t.p >= POOLS[t.pool].min && f(t)).sort((x, y) => y.ev - x.ev)[0], isDk = t => t.nos.some(x => X.dark.includes(x));
  const near = ord.filter(p => !b.list.some(t => t.pool === p)).map(p => best(t => t.pool === p)).filter(Boolean).sort((x, y) => y.ev - x.ev).slice(0, 4), dk = [...b.list, ...near].some(isDk) ? null : best(isDk);
  if (dk) near.push(dk);
  // 배당을 못 본 승식(단승·연승 배당판만 받은 경우): 승식마다 가장 그럴듯한 조합 하나와 복병을 붙인 복승의 ‘이 배당 이상이면’
  const top = (p, f = () => true) => Object.entries(C.all[p]).filter(([k]) => f(M.nosOf(k))).sort((x, y) => y[1] - x[1])[0], ax = Object.entries(C.all.WIN).sort((x, y) => y[1] - x[1])[0], D = X.dark.filter(x => String(x) !== ax[0]);
  const blind = C.used.length === 1 ? ord.filter(p => Object.keys(odds[p] || {}).length < 3 && POOLS[p].n > 1) : [], cond = blind.map(p => [p, top(p), false]);
  if (blind.includes('QNL') && D.length) cond.push(['QNL', top('QNL', l => l.includes(+ax[0]) && l.some(x => D.includes(x))), true]);
  return { X, C, all, cand, b, near, odd1, target: T, cond: cond.filter(c => c[1]).map(([pool, [k]]) => ({ pool, k, nos: M.nosOf(k), need: M.condOdds(C, pool, k, T, left) })) };
}

// 조합의 사유 한 줄: 모형과 시장이 보는 확률의 차이 → 다른 승식과의 어긋남 → 같은 모양의 과거 회수율(말마다의 강점은 ‘고른 말’에)
function reason(t, S) {
  const { X, C } = S, out = [], one = t.nos.length === 1, a = t.nos[0], more = t.pm > (t.own || 0) * 1.05, dk = t.nos.filter(x => X.dark.includes(x));
  out.push(`${lab(X.R)} ${pct(t.pm)} ${more ? '>' : '·'} 시장 ${pct(t.own)}`);
  if (one && t.pool === 'WIN' && C.xwin && C.xwin[a] > t.own * 1.08) out.push(`다른 승식은 이 말의 우승을 ${pct(C.xwin[a])}로 봄`);
  else if (!one && !more && t.p > t.own * 1.1) out.push('다른 승식보다 이 승식의 배당이 후함');
  if (dk.length) out.push(`${dk.map(circ).join('')} 복병`);
  if (t.why && t.why.roi) out.push(`같은 모양 과거 ${Math.round(t.why.roi)}%${t.why.lo ? `(${t.why.lo}~${t.why.hi})` : ''}`);
  return out.join(' · ');
}
// 묶음에 나온 말: 예상마다의 순위와 강점 한 가지
function horseLines(S) {
  const { X, b } = S, use = new Map();
  for (const t of b.list) t.nos.forEach((x, i) => use.set(x, (use.get(x) || 0) + t.u * (i ? 1 : 1.01)));
  return [...use].sort((p, q) => q[1] - p[1]).slice(0, 5).map(([x]) => { const s = strong(X, x); return `- ${nameOf(X, x)} ${X.from[x] && X.dark.includes(x) ? `복병${both(X, x) ? '(일치마)' : ''}, ` : ''}${ranks(X, x)}${s ? ` — ${s}` : ''}`; });
}
const five = l => l.slice(0, 5).map(circ).join('');
function headLines(S, meta = {}) {
  const { X } = S, R = X.R, ax = R.order[0], h = X.h[ax], lf = minutes(R), left = lf == null ? null : Math.round(lf), mk = X.nos.filter(x => X.pop[x]).sort((a, b) => X.pop[a] - X.pop[b]);
  const L = [`**${R.venue} ${md(R.date)}(${wd(R.date)}) ${R.no}경주** ${[R.cls, R.dist ? R.dist + 'm' : '', `${X.nos.length}두`, R.start ? `${R.start} 출발` : ''].filter(Boolean).join(' · ')}`];
  if (meta.at) L.push(`배당 ${hm(meta.at)}(${meta.src})${left != null && left > 0 && left < 600 ? ` · 출발 ${left}분 전` : ''}`);
  L.push(`축마 ${nameOf(X, ax)} 우승 ${pct(h.pw)}${X.dark.length ? ` · 복병 ${X.dark.map(x => darkName(X, x)).join(' ')}` : ''}`);
  L.push(`5두 ${lab(R)} ${five(R.order)}${R.a ? ` · A(경주예측) ${five(R.a.order)}` : ''}${R.c ? ` · C ${five(R.c)}` : ''}${mk.length ? ` · 시장 ${five(mk)}` : ''}`);
  return L;
}
// 배당판 사진으로 물었을 때 함께 보여 주는 예상표: 앞의 다섯 말의 우승·3착 내 확률과 단승 배당·인기
function table(S) {
  const { X } = S, W = X.odds.WIN || {};
  return ['', `예상표(${lab(X.R)}) — 우승 · 3착 내 · 단승(인기)`, ...X.R.order.slice(0, 5).map((x, i) => { const h = X.h[x]; return `${i + 1}위 ${nameOf(X, x)} ${pct(h.pw)} · ${pct(h.p3)}${W[x] ? ` · ${odd(W[x])}배(${X.pop[x] || '-'})` : ''}`; })];
}
function policyLine(S) {   // 주인이 정해 둔 구매 기준(근거 파일에 있으면)과 견줘 알려 준다
  const p = (readJson(FILE('rules.json'), null) || {}).policy;
  if (!p || !p.pool) return '';
  const { X } = S, on = (p.venue || []).includes(X.R.venue), hit = on ? X.nos.filter(no => X.odds.WIN && X.odds.WIN[no] && (p.pos || []).every(c => inR(X.mr[no], c.mr) && inR(X.pop[no], c.pop))) : [];
  return on ? `정해 두신 구매 기준(${p.label}): ${hit.length ? hit.map(x => nameOf(X, x)).join(', ') : '해당 말 없음'}` : p.other ? `정해 두신 구매 기준: ${p.other}` : '';
}
function pickText(S, meta) {
  const { X, b } = S, c = cfg(), L = headLines(S, meta), T = Math.round(S.target * 100);
  if (meta.gone && meta.gone.length) L.push(`출전취소로 보고 뺀 말: ${meta.gone.map(circ).join('')}`);
  if (meta.read) L.push(...table(S));
  L.push('');
  if (!b.units) {
    L.push(`**관망 — 기대 ${T}%를 넘는 조합이 없습니다.**`);
  } else {
    const won = b.units * c.won;
    L.push(`**묶음 ${b.units}단위(${won.toLocaleString('ko-KR')}원으로 치면) · 기대 ${Math.round(b.ev * 100)}%**`, `하나라도 맞을 확률 ${pct(b.any)} · 본전 이상 ${pct(b.even)}`, '');
    b.list.forEach((t, i) => L.push(`${i + 1}. **${POOLS[t.pool].name} ${comboText(t)}** ${t.u}단위 — ${odd(t.odds)}배(최소 ${odd(M.oddsFor(t, S.target))}배), 기대 ${Math.round(t.ev * 100)}%`, `   ${reason(t, S)}`));
    L.push('', '고른 말', ...horseLines(S));
    if (b.any < 0.15) L.push('', '맞을 확률이 낮은 조합뿐이라 관망에 가깝습니다.');
    L.push('', `배당이 ‘최소’보다 내려간 조합은 기대가 ${T}%에 못 미치니 빼세요.`);
  }
  if (S.near.length) L.push('', b.units ? `${T}%에는 못 미치지만 다른 승식에서 가장 나은 것` : `승식별로 가장 나은 것(${T}%에는 못 미침)`, ...S.near.map(t => `- ${POOLS[t.pool].name} ${comboText(t)} ${odd(t.odds)}배, 기대 ${Math.round(t.ev * 100)}%(${odd(M.oddsFor(t, S.target))}배면 ${T}%)${t.nos.filter(x => X.dark.includes(x)).map(x => ` ${circ(x)} 복병`).join('')}`));
  if (S.cond.length) L.push('', `배당을 못 본 승식은 조건만(이 배당 이상이면 ${T}%)`, ...S.cond.map(t => `- ${POOLS[t.pool].name} ${comboText(t)} ${odd(t.need)}배↑${t.nos.filter(x => X.dark.includes(x)).map(x => ` ${circ(x)} 복병`).join('')}`));
  const pol = policyLine(S);
  if (pol) L.push('', pol);
  const w = (meta.wrong || []).map(x => `⚠ ${x}`);
  if (meta.read) w.push(`사진에서 읽은 단승: ${meta.read} — 다르면 알려 주세요.`);
  if (!X.R.valid) w.push('이 경주는 예상기의 검증 범위 밖(영천 등)이라 참고만 하세요.');
  if (meta.lite) w.push('다른 승식의 전체 배당이 없어 단승 배당과 예상만으로 셈했습니다. 정확도가 낮습니다.');
  if (meta.same >= 3) w.push(`공공데이터 배당이 ${meta.same}분 전과 똑같습니다. 갱신이 늦을 수 있으니 배당판 사진을 보내 주시면 그 배당으로 다시 셈합니다.`);
  const left = minutes(X.R);
  if (left > 8) w.push(`출발까지 ${Math.round(left)}분 남아 걸릴 돈의 ${pct(M.inflow(left))}쯤만 들어온 때입니다. 배당이 많이 바뀌니 3분 전쯤 다시 보내 보세요.`);
  if (left != null && left < 0) w.push('출발 시각이 지난 경주입니다.');
  const basis = b.list.some(t => t.why && t.why.roi) ? (readJson(FILE('rules.json'), null) || {}).basis : '';
  L.push('', ...w, `기대는 계산값이고 100%가 본전입니다.${left > 0 ? ' 마감 때 배당이 내려갈 몫은 미리 뺐습니다.' : ''}${basis ? ` 과거 회수율은 ${basis} 기준.` : ''}`);
  return L.join('\n').replace(/\n{3,}/g, '\n\n');
}

// ── 배당 없이: 조건표(이 배당 이상이면 기대 기준을 넘는 조합들)
function plan(R, target) {
  const X = view(R, {}), run = R.order.map(x => X.h[x]).filter(h => h && h.eta != null), C = M.combine({ nos: run.map(h => h.no), model: { eta: run.map(h => h.eta), cal: R.cal, lam: R.lam }, also: also(R, run) });
  X.C = C;
  // 두 예상을 섞은 순위로 앞의 세 말, 복병은 다섯째 밖에서 하나(축마에 붙이는 조합으로만)
  const o = X.mix = Object.entries(C.all.WIN).sort((p, q) => q[1] - p[1]).map(([x]) => +x), [a, b, c] = o, d = X.dark.find(x => o.indexOf(x) > 4), seen = new Set(), rows = [];
  // 셋째 칸 1: 대화 글에도 적는 것(나머지는 Word 표에만)
  for (const [pool, l, main] of [['WIN', [a], 1], ['WIN', [b], 1], ['PLC', [a], 1], ['PLC', [b]], ['QNL', [a, b], 1], ['QNL', [a, c]], ['QNL', [a, d], 1], ['EXA', [a, b], 1], ['QPL', [a, b]], ['QPL', [a, d]], ['TLA', [a, b, c], 1], ['TLA', [a, b, d]], ['TRI', [a, b, c], 1], ['TRI', [b, a, c]], ['TRI', [a, b, d], 1]]) {
    if (l.some(n => n == null) || new Set(l).size !== l.length) continue;
    const nos = POOLS[pool].ord ? l : l.slice().sort((x, y) => x - y), k = M.key(pool, nos), pm = C.all[pool][k], dk = nos.filter(n => n === d);
    if (!pm || seen.has(pool + k)) continue;
    seen.add(pool + k);
    rows.push({ pool, nos, k, pm, main: !!main, need: Math.ceil(M.needOdds(pool, pm, target) * (dk.length ? 1.5 : 1) * 10 - 1e-9) / 10, dk });
  }
  return { X, R, rows };
}
function planReason(t, P) {
  const { X } = P, one = t.nos.length === 1, a = t.nos[0], s = one ? strong(X, a) : '';
  if (t.dk.length) return `${t.dk.map(n => `${circ(n)} 복병(${X.from[n]})`).join(', ')}을 축마에 붙인 고배당 조합`;
  if (t.pool === 'PLC') return '위 단승과 같은 말';
  if (one) return [`${ranks(X, a)}${X.cr[a] ? `·C ${X.cr[a]}위` : ''}`, s].filter(Boolean).join('. ');
  const l = f => t.nos.map(x => f[x]).join('·');
  return `${lab(X.R)} ${l(X.mr)}위${P.R.a ? ` · A ${l(X.ar)}위` : ''}`;
}
function sheetText(plans, name) {
  const by = new Map();
  for (const P of plans) { const k = `${P.R.date}|${P.R.venue}`; if (!by.has(k)) by.set(k, []); by.get(k).push(P); }
  const g = (P, pool, i = 0) => P.rows.filter(t => t.pool === pool && !t.dk.length)[i], one = t => (t ? `${POOLS[t.pool].name} ${comboText(t)} ${odd(t.need)}배↑` : '');
  return [...by].map(([k, l]) => { const [d, v] = k.split('|'); return `**${v} ${md(d)}(${wd(d)}) 베팅 조건표** — 이 배당 이상일 때만 기대 ${cfg().target}% 이상\n` + l.map(P => { const a = P.X.mix[0], dk = P.rows.find(t => t.pool === 'QNL' && t.dk.length); return `${P.R.no}R ${nameOf(P.X, a)} ${pct(P.X.C.all.WIN[a])} — ${[one(g(P, 'WIN')), one(g(P, 'QNL')), dk ? `복병 ${one(dk)}` : ''].filter(Boolean).join(' · ')}`; }).join('\n'); }).join('\n\n')
    + `\n\n승식별 조합과 사유는 Word 파일 ${name} 에 있습니다. 출발 3분 전쯤 “서울 5경주 베팅”처럼 보내면 그때 배당으로 묶음을 골라 드립니다.`;
}

// ── 모의 장부
const LOG = () => FILE('log.json');
function record(S, meta) {
  const R = S.X.R, l = readJson(LOG(), []), k = ids(R), sm = startMs(R);
  if (sm && clock.now() > sm + 60e3) return;   // 출발한 뒤에 셈한 것은 적지 않는다
  const row = { k, date: R.date, venue: R.venue, no: R.no, at: Date.now(), src: meta.src, n: S.X.nos.length, units: S.b.units, ev: +(S.b.ev || 0).toFixed(4), any: +(S.b.any || 0).toFixed(4), target: S.target,
    list: S.b.list.map(t => ({ pool: t.pool, k: t.k, u: t.u, odds: t.odds, p: +t.p.toFixed(5), ev: +t.ev.toFixed(4), dk: t.dk.length ? 1 : 0 })) };
  const i = l.findIndex(x => x.k === k && !x.done);
  if (i >= 0) l[i] = row; else if (!l.some(x => x.k === k)) l.push(row);   // 같은 경주를 다시 셈하면 마지막 것만 채점
  writeJson(LOG(), l.slice(-1500));
}
const won = (t, fin, n) => {   // fin: { 마번: 착순 }
  const a = M.nosOf(t.k), r = a.map(x => fin[x] || 99), s = r.slice().sort((x, y) => x - y);
  switch (t.pool) {
    case 'WIN': return r[0] === 1;
    case 'PLC': return r[0] <= (n <= 7 ? 2 : 3);
    case 'QNL': return s[1] <= 2;
    case 'EXA': return r[0] === 1 && r[1] === 2;
    case 'QPL': return s[1] <= 3;
    case 'TLA': return s[2] <= 3;
    default: return r[0] === 1 && r[1] === 2 && r[2] === 3;
  }
};
// 채점: 공식 경주성적표의 착순·확정 배당으로. 못 받으면 말혈통정보의 출전마분석정보(그날 결과가 들어온 것)와 공공데이터 배당으로
async function settle({ limit = 40 } = {}) {
  const l = readJson(LOG(), []), today = kstDate(), wait = l.filter(x => !x.done && x.units && x.date <= today).slice(-limit), out = { did: 0, left: 0, why: '' };
  const score = (x, { gone, pay, hit, odds, final, top }) => {
    let ret = 0, st = 0;
    for (const t of x.list) {
      if (M.nosOf(t.k).some(no => gone.includes(no))) { t.r = 'back'; continue; }   // 출전취소: 돌려받음(셈에서 뺌)
      const h = pay && pay[t.pool] ? pay[t.pool][t.k] : hit(t) ? (odds && odds[t.pool] && odds[t.pool][t.k]) || t.odds : 0;
      st += t.u; t.r = h ? 'hit' : 'miss';
      if (h) { t.fo = h; ret += t.u * h; }
    }
    Object.assign(x, { done: Date.now(), st, ret: +ret.toFixed(2), final, top });
    out.did++;
  };
  const best = fin => Object.entries(fin).sort((a, b) => a[1] - b[1]).slice(0, 3).map(([n]) => +n);
  for (const d of [...new Set(wait.map(x => `${x.date}|${x.venue}`))]) {
    const [date, venue] = d.split('|'), rows = wait.filter(x => x.date === date && x.venue === venue), rest = [];
    let off = {}; try { off = await O.results(date, venue); } catch (e) { out.why = e.message; }
    for (const x of rows) { const r = off[x.no]; if (r) score(x, { gone: r.out, pay: r.pay, hit: t => won(t, r.fin, r.n), final: true, top: best(r.fin) }); else rest.push(x); }
    if (!rest.length) continue;
    if (date === today) { out.left += rest.length; out.why = out.why || '경주 결과가 아직 올라오지 않음'; continue; }
    let list;
    try {
      const col = await race.collect({ from: date, to: date, only: rest.map(x => ({ q: '', venue, date, nos: [x.no] })) });
      if (!col.files.length) throw new Error('출전마분석정보를 다시 읽지 못함');
      const m = engine(); if (!m) throw new Error('예상기가 없음');
      list = await readPage(m.path, race.readCollected(col.files), {});
    } catch (e) { out.why = e.message; out.left += rest.length; continue; }
    for (const x of rest) {
      const R = list.find(r => r.no === x.no && r.date === date);
      if (!R || !R.done) { out.left++; out.why = out.why || '경주 결과가 아직 올라오지 않음'; continue; }
      const fin = Object.fromEntries(R.run.filter(h => h.fin > 0 && !h.dnf).map(h => [h.no, h.fin]));
      let fo = null; try { const r = training.hasKey() ? await O.fetchRace(x) : null; fo = r && r.odds; } catch (e) { log('확정 배당 받기 실패', e.message); }
      score(x, { gone: R.out, hit: t => won(t, fin, R.run.length), odds: fo, final: !!fo, top: best(fin) });
    }
  }
  if (out.did) writeJson(LOG(), l);
  return out;
}
function scoreText(extra = {}) {
  const l = readJson(LOG(), []), d = l.filter(x => x.done && x.st), n = d.length;
  if (!n) return `**모의 장부** — 아직 채점한 묶음이 없습니다.${extra.left ? ` 기다리는 경주 ${extra.left}개${extra.why ? `(${extra.why})` : ''}.` : l.length ? '' : ' “서울 5경주 베팅”처럼 보내면 제시한 묶음이 적힙니다.'}`;
  const sum = f => d.reduce((a, x) => a + f(x), 0), st = sum(x => x.st), ret = sum(x => x.ret), L = [`**모의 장부 — ${n}경주 ${st}단위 → ${ret.toFixed(1)}단위(실제 회수율 ${Math.round(ret / st * 100)}%)**`, `제시할 때의 기대 ${Math.round(sum(x => x.ev * x.st) / st * 100)}% · 하나라도 맞은 경주 ${d.filter(x => x.ret > 0).length}/${n}(기대 ${pct(sum(x => x.any) / n)})`];
  const by = {}; for (const x of d) for (const t of x.list) if (t.r === 'hit' || t.r === 'miss') { const z = by[t.pool] = by[t.pool] || { st: 0, ret: 0, h: 0, n: 0 }; z.n++; z.st += t.u; if (t.r === 'hit') { z.h++; z.ret += t.u * (t.fo || t.odds); } }
  L.push('', ...Object.keys(POOLS).filter(p => by[p]).map(p => `- ${POOLS[p].name} ${by[p].st}단위 → ${Math.round(by[p].ret / by[p].st * 100)}% (${by[p].n}조합 중 ${by[p].h} 적중)`));
  const last = d.slice(-5).reverse().map(x => `${x.venue} ${md(x.date)} ${x.no}R ${x.top.map(circ).join('')} → ${x.st}단위 중 ${x.ret}단위`);
  L.push('', '최근', ...last.map(x => `- ${x}`));
  if (extra.left) L.push('', `아직 채점하지 못한 경주 ${extra.left}개${extra.why ? ` — ${extra.why}` : ''}`);
  if (d.some(x => !x.final)) L.push('', '확정 배당을 받지 못한 경주는 제시할 때의 배당으로 채점했습니다.');
  L.push('', n < 100 ? `아직 ${n}경주라 운의 몫이 큽니다. 100경주는 넘어야 견줄 만합니다.` : '');
  return L.join('\n').trim();
}

// ── 창구
// o: { what: 'pick'|'sheet'|'score', specs:[{venue,date,nos}] 또는 race:['서울 5경주'], win, place, combos, scratched, units, target }, io: { send, sendDocument, progress }
async function run(o = {}, io) {
  const live = () => { if (io.signal && io.signal.aborted) throw new Error('멈춤'); }, say = async t => { live(); await io.send(t); }, step = async t => { live(); if (io.progress) await io.progress(t); };
  if (o.what === 'score') { await step('모의 장부를 채점하는 중…'); const r = await settle().catch(e => ({ left: 0, why: e.message })); const t = scoreText(r); await say(t); return t; }
  const fresh = pullNear();
  if (fresh.length) await say(`‘베팅’ 폴더에서 새 파일을 가져왔습니다: ${fresh.join(', ')}`);
  const specs = o.specs || [].concat(o.race || []).filter(Boolean).map(x => parse(x)), sp0 = specs[0] || { venue: null, date: null, nos: [] };
  const target = o.target >= 50 && o.target <= 200 ? +o.target : null;
  if (o.what === 'sheet' || !specs.some(s => s.nos.length)) return sheet(specs.length ? specs : [sp0], { target, say, step, io });
  const out = [];
  for (const sp of specs.slice(0, 3)) for (const no of sp.nos.slice(0, 3)) out.push(await pick({ ...sp, nos: [no] }, { ...o, target }, { say, step }));
  return out.join('\n\n────────\n\n');
}
// 배당판 숫자와 공공데이터가 비슷한 때의 것인지(같은 조합의 배당 차이가 평균 12% 안쪽). 다르면 섞지 않는다
function near(a, b) {
  let s = 0, n = 0;
  for (const p of Object.keys(a)) for (const [k, v] of Object.entries(a[p])) if (b[p] && b[p][k] >= 1) { s += Math.abs(Math.log(v / b[p][k])); n++; }
  return n >= 3 && s / n < 0.12;
}
// 배당판에서 읽은 숫자 점검: 한 승식의 ‘1/배당’을 모두 더하면 떼는 몫으로 정해진 값(단승 1.25, 복승 1.37)이 나온다. 많이 벗어나면 잘못 읽은 칸이 있는 것
function misread(odds, n) {
  return ['WIN', 'QNL', 'EXA', 'TLA'].filter(p => { const v = Object.values(odds[p] || {}); return v.length === M.want(p, n) && Math.abs(v.reduce((a, o) => a + 1 / o, 0) * (1 - POOLS[p].take) - 1) > 0.045; });
}
async function pick(sp, o, { say, step }) {
  await step('예상기를 돌리고 배당을 받는 중…');
  const no = sp.nos[0], where = await days(sp), d = where[0], base = (o.scratched || []).map(Number).filter(x => x > 0);
  let [R] = await models(d.date, d.venue, [no], { out: { [no]: base } });
  // 배당: 배당판 사진·글로 준 숫자를 먼저 쓰고, 없는 승식은 공공데이터로 채운다
  const c = O.parseCombos(o.combos), num = v => parseFloat(String(v).replace(/,/g, '')) || 0;
  const one = m => Object.fromEntries(Object.entries(m || {}).map(([k, v]) => [String(+String(k).replace(/[^\d]/g, '')), num(v)]).filter(([k, v]) => +k > 0 && v >= 1));
  const got = { ...c.odds, WIN: { ...c.odds.WIN, ...one(o.win) }, PLC: { ...c.odds.PLC, ...one(o.place) } }, hand = Object.values(got).some(x => Object.keys(x).length);
  let odds = got, meta = { at: hand ? Date.now() : null, src: hand ? '배당판' : '', gone: base }, why = c.bad.length ? `읽지 못한 배당: ${c.bad.join(' / ')}` : '';
  if (training.hasKey()) {
    try {
      const r = await O.fetchRace({ date: R.date, venue: R.venue, no });
      if (!r) why = why || (hand ? '' : '이 경주의 배당이 아직 올라오지 않았습니다.');
      else if (!hand) { odds = r.odds; meta = { ...meta, at: r.at, src: '공공데이터', same: r.same }; }
      else if (near(got, r.odds)) { odds = Object.fromEntries(Object.keys(POOLS).map(p => [p, { ...r.odds[p], ...got[p] }])); meta.src = '배당판, 없는 승식은 공공데이터'; }
    } catch (e) { log('배당 받기 실패', e.message); if (!hand) why = e.message; }
  } else if (!hand) why = '배당을 저절로 받으려면 설정 ⑧에 공공데이터포털 인증키를 넣어야 합니다.';
  if (!sp.venue && where.length > 1) why = [why, `경마장을 말씀하지 않아 ${R.venue} 경주로 봤습니다(${where.slice(1).map(x => x.venue).join('·')}이면 “${where[1].venue} ${no}경주 베팅”).`].filter(Boolean).join('\n');
  const W = odds.WIN || {}, nw = R.run.filter(h => W[h.no] >= 1).length, lf = minutes(R), none = nw < Math.max(4, R.run.length * 0.6);
  if (none || lf > EARLY) {   // 쓸 만한 배당이 없거나 아직 이른 때 → 이 경주만의 조건표
    const T = o.target || cfg().target, P = plan(R, T / 100), S = { X: P.X }, L = headLines(S, none ? {} : meta), now = t => { const v = !none && (odds[t.pool] || {})[t.k]; return v >= 1 ? `, 지금 ${odd(v)}배` : ''; };
    L.push('', `**${none ? '배당이 없어' : '아직 일러'} 조건만 드립니다** — 이 배당 이상일 때 기대 ${T}% 이상`, ...P.rows.filter(t => t.main).map(t => `- ${POOLS[t.pool].name} ${comboText(t)} **${odd(t.need)}배↑**${now(t)} (예상 ${pct(t.pm)})${t.nos.length === 1 || t.dk.length ? ` ${planReason(t, P)}` : ''}`), '', why,
      none ? '배당판 사진과 함께 “베팅”이라고 보내 주시면 그 배당으로 묶음을 골라 드립니다.' : `출발까지 ${lf >= 120 ? `${Math.round(lf / 60)}시간` : `${Math.round(lf)}분`} 남아 걸릴 돈이 거의 들어오지 않은 때라 지금 배당으로는 셈하지 않았습니다. 출발 3분 전쯤 “${R.venue} ${no}경주 베팅”이라고 다시 보내 주세요.`);
    const t = L.filter((x, i, a) => x || a[i - 1]).join('\n');
    await say(t);
    return t;
  }
  // 공공데이터에 단승 배당이 없는 말 = 출전취소로 보고 빼고 다시 셈한다
  if (!hand && meta.src === '공공데이터') {
    const gone = R.run.map(h => h.no).filter(x => !(W[x] >= 1));
    if (gone.length && gone.length <= 4) { meta.gone = [...new Set([...base, ...gone])].sort((a, b) => a - b); [R] = await models(d.date, d.venue, [no], { out: { [no]: meta.gone } }); }
  }
  // 사진에서 잘못 읽은 승식은 조합에서 빼고, 다른 승식과 너무 어긋난 배당(기대 160% 넘음, 발매 중에는 더 넉넉히)도 잘못 읽은 것으로 보고 뺀다
  const wrong = hand ? misread(got, R.run.length) : [], skip = hand ? t => wrong.includes(t.pool) || t.raw > 1.6 / Math.sqrt(M.inflow(lf)) : null, S = solve(R, odds, { units: o.units, target: o.target, skip });
  if (hand) meta.read = R.run.map(h => h.no).sort((x, y) => x - y).filter(x => got.WIN[x]).map(x => `${circ(x)}${odd(got.WIN[x])}`).join(' ');
  meta.wrong = wrong.map(p => `${POOLS[p].name} 배당의 합이 맞지 않습니다. 잘못 읽은 칸이 있는 듯해 ${POOLS[p].name} 조합은 뺐습니다.`).concat((S.odd1 || []).filter(t => !wrong.includes(t.pool)).slice(0, 3).map(t => `${POOLS[t.pool].name} ${comboText(t)} ${odd(t.odds)}배는 다른 승식과 너무 어긋나 잘못 읽은 것으로 보고 뺐습니다. 맞는 숫자면 글로 보내 주세요.`));
  meta.lite = S.C.used.length < 2;
  record(S, meta);
  const t = pickText(S, meta) + (why ? `\n${why}` : '');
  await say(t);
  note('베팅', `${R.venue} ${md(R.date)} ${no}R 묶음 ${S.b.units}단위${S.b.units ? ` 기대 ${Math.round(S.b.ev * 100)}%` : ''}(${meta.src})`);
  return t;
}
async function sheet(specs, { target, say, step, io }) {
  const T = (target || cfg().target) / 100, plans = [];
  let err = '';
  for (const sp of specs.slice(0, 3)) for (const d of await days(sp)) {
    await step(`${d.venue} ${md(d.date)} 출전마분석정보를 모아 예상기를 돌리는 중… (1분쯤)`);
    try { for (const R of await models(d.date, d.venue, sp.nos)) { const sm = startMs(R); if (!(sm && sm + 5 * 60e3 < clock.now())) plans.push(plan(R, T)); } } catch (e) { err = e.message; log('조건표', e.message); }
  }
  if (!plans.length) throw new Error(err || '남은 경주가 없습니다(모두 출발했습니다).');
  plans.sort((a, b) => a.R.date.localeCompare(b.R.date) || a.R.venue.localeCompare(b.R.venue, 'ko') || a.R.no - b.R.no);
  const doc = await require('./bets-report').build(plans, { target: Math.round(T * 100), reason: planReason, comboText, nameOf, pct, odd, strong });
  await io.sendDocument(doc.buf, doc.name, '베팅 조건표');
  const t = sheetText(plans, doc.name);
  await say(t);
  note('베팅', `조건표 ${plans.length}경주`);
  return t;
}

function set({ target, units, won: w } = {}) {
  const p = {}, n = (v, lo, hi, what) => { if (v == null || v === '') return null; const x = Math.round(+v); if (!(x >= lo && x <= hi)) throw new Error(`${what}은(는) ${lo}~${hi} 사이로 넣어 주세요.`); return x; };
  const a = n(target, 60, 150, '기대 회수율 기준(%)'), b = n(units, 3, 30, '한 경주 단위'), c = n(w, 100, 10000, '1단위 금액(원)');
  if (a != null) p.target = a; if (b != null) p.units = b; if (c != null) p.won = c;
  if (Object.keys(p).length) config.update({ bets: p });
  const x = cfg();
  return `베팅 조합: 기대 회수율 ${x.target}% 이상 · 한 경주 ${x.units}단위(1단위 ${x.won.toLocaleString('ko-KR')}원)`;
}
function status() {
  const r = readJson(FILE('rules.json'), null), l = readJson(LOG(), []), e = engine(), a = other();
  return { ...cfg(), other: a ? a.name : '', key: training.hasKey(), calls: O.callsToday(), rules: r ? { n: r.rules.length, made: r.made || '' } : null, engine: e ? e.name : '', log: l.length, done: l.filter(x => x.done).length };
}

module.exports = { isCall, parse, run, set, status, checkOdds: O.check, isRules, importRules, rulesText, importNear, importModels, pullNear, settle, scoreText, solve, plan, pickText, evidence, view, record, READ, _models: models, _won: won, _clock: clock };
