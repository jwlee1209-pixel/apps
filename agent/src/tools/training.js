'use strict';
// 최신 조교 반영: 공공데이터포털 「한국마사회_소속조훈련정보」(API49, 일별 경주마 훈련 내역)를 날짜별로 받아 두고,
// 주인 예상기(S4 v1.32~) 안의 조교표(TRN: 경주일별 출전마 조교 12항목, 주인의 R 도구 trn_page.R가 채움)에
// 아직 없는 서울 경주일 행을 채운 사본으로 계산하게 한다. 조교 계수(‘S4+ 서울 계수 · 조교 반영’)는 예상기 것을 그대로 쓰고,
// 비서는 값만 채운다. 12항목(예상기 TRN.feats 순서):
//   tg7·tg14·tg28 경주 전날까지 7·14·28일 습보 수 · tc7·tc28 7·28일 구보 수 · tm14 14일 조교 시간(분) · td14 14일 조교 일수
//   tlast 마지막 습보 뒤 날수(60 상한) · tjg28 28일 기수 습보 수 · tg28r·tc28r 28일 습보·구보의 평소(그 말 지난 경주들 평균) 대비 · tnone 28일 기록 없음
// 계산식은 예상기에 들어 있는 조교표(trn_page.R 결과)를 같은 날 자료로 다시 계산해 맞춰 본 뒤에만 쓴다(조교 자료 확인).
const fs = require('fs');
const path = require('path');
const config = require('../config');
const secrets = require('../secrets');
const { dataPath, readJsonInfo, kst, kstDate, sleep, sleepSync, log, note } = require('../core');

const EP = () => config.get().endpoints || {};
const API = () => String(EP().kraTraining || 'https://apis.data.go.kr/B551015/API49/dalyTrngDtlInfo');
const PACE = () => +(EP().kraTrainingPaceMs ?? 120);
const LIMIT = () => +(EP().kraTrainingLimit || 2800);   // 개발계정 하루 3,000번보다 조금 아래에서 멈춤
const ROWS = 1000;
const BACK = 60;            // 마지막 습보 날수(60 상한)를 세려고 경주 전 60일치
const KEEP_DAYS = 45;       // 비서가 채운 표는 45일 동안 사본에 함께 넣는다(지난 경주 배당 다시 넣기용)
const CHECK_VER = 1;
const TRN_RE = /\/\*TRN\*\/([\s\S]*?)\/\*TRN\*\//;
const FEATS = ['tg7', 'tg14', 'tg28', 'tc7', 'tc28', 'tm14', 'td14', 'tlast', 'tjg28', 'tg28r', 'tc28r', 'tnone'];
const LABEL = ['습보 7일', '습보 14일', '습보 28일', '구보 7일', '구보 28일', '조교 시간 14일', '조교 일수 14일', '마지막 습보', '기수 습보 28일'];
const trnNm = s => String(s || '').replace(/^\[[^\]]*\]\s*/, '').replace(/\s+/g, '');   // 예상기 trnNm 과 같음
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const circ = n => CIRC[n - 1] || (n ? `(${n})` : '');

// ── 날짜(UTC 일수 = 예상기 엔진의 day 와 같음)
const dnum = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;
const dstr = n => new Date(n * 86400000).toISOString().slice(0, 10);
const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
const pct = x => `${Math.round(x * 100)}%`;
const r4 = x => Math.round(x * 1e4) / 1e4;

// ── 저장(날짜별 원자료는 크니 한 줄 JSON으로)
const dir = (...p) => { const d = dataPath('races', 'trn', ...p); fs.mkdirSync(d, { recursive: true }); return d; };
// 경마장: 1 서울(경주 예상의 조교표용, 폴더 days) · 2 제주 · 3 부산경남(이퀴미터 분석에서 그 말 조교를 볼 때만, 폴더 days-2·days-3)
const daysDir = (meet = 1) => dir(+meet === 1 ? 'days' : `days-${+meet}`);
const dayFile = (ds, meet = 1) => path.join(daysDir(meet), `${ds}.json`);
const MEET_RE = { 1: /서울/, 2: /제주/, 3: /부산|부경|영남|경남/ };
const CHECK = () => path.join(dir(), 'check.json');
const CALLS = () => path.join(dir(), 'calls.json');
const TABLES = () => path.join(dir(), 'tables.json');
function readFile(f, fb) { const r = readJsonInfo(f, 2); return r.ok ? r.value : fb; }
function save(f, obj) {
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj));
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, f); return; }
    catch (e) {
      if (i >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { try { fs.unlinkSync(tmp); } catch {} throw e; }
      sleepSync(150 * (i + 1));
    }
  }
}

// ── 인증키: 공공데이터포털 ‘일반 인증키’. Encoding 키(%2B 등)를 넣어도 한 번 풀어서 쓴다
function apiKey() {
  let k = String(secrets.get('dataGoKey') || '').trim();
  if (/%[0-9a-f]{2}/i.test(k)) { try { k = decodeURIComponent(k); } catch {} }
  return k;
}
const hasKey = () => !!apiKey();

class ApiError extends Error { constructor(msg, fatal) { super(msg); this.fatal = !!fatal; } }
const AUTH = '공공데이터포털 인증키가 맞지 않거나 「한국마사회_소속조훈련정보」 활용신청이 아직 반영되지 않았습니다(신청 직후에는 1~2시간 걸릴 수 있음). 마이페이지의 ‘일반 인증키’를 넣었는지도 확인해 주세요.';
function explain(code, msg, status) {
  const s = `${code || ''} ${msg || ''}`.trim();
  if (status === 401 || /SERVICE_KEY|NOT_REGISTERED|Unauthorized|INVALID.*KEY|인증키|^30\b/i.test(s)) return new ApiError(AUTH, true);
  if (status === 429 || /LIMITED_NUMBER|EXCEEDS|^22\b/i.test(s)) return new ApiError('오늘 공공데이터 조교 자료 호출 한도를 넘었습니다. 내일 다시 받습니다.', true);
  if (status === 403 || /ACCESS_DENIED|Forbidden|^20\b/i.test(s)) return new ApiError('공공데이터포털이 이 인증키의 조교 자료 요청을 막았습니다(활용신청 상태를 확인해 주세요).', true);
  if (status === 404 || /NO_OPENAPI|API not found|^12\b/i.test(s)) return new ApiError('공공데이터포털에서 조교 자료 주소를 찾지 못했습니다(주소가 바뀌었을 수 있음).', true);
  return new ApiError(`공공데이터 조교 자료 오류: ${s || 'HTTP ' + status}`.slice(0, 200), false);
}

// 응답 읽기: JSON(response.header/body.items.item — 한 건이면 객체, 없으면 빈 글자) · XML(오류 또는 _type 무시)
function parse(text, status) {
  let j = null;
  try { j = JSON.parse(text); } catch {}
  if (j && typeof j === 'object') {
    const r = j.response || j;
    const h = r.header || {};
    const code = String(h.resultCode ?? '00').trim();
    if (code === '03' || /NODATA/i.test(h.resultMsg || '')) return { items: [], total: 0 };
    if (!/^0+$/.test(code)) throw explain(code, h.resultMsg, status);
    const b = r.body || {};
    let it = b.items;
    if (it && typeof it === 'object' && !Array.isArray(it)) it = it.item;
    const items = Array.isArray(it) ? it : it && typeof it === 'object' ? [it] : [];
    return { items, total: b.totalCount != null && b.totalCount !== '' ? +b.totalCount : items.length };
  }
  const t = String(text || '');
  const g = tag => ((t.match(new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`)) || [])[1] || '');
  if (/^0*3$/.test(g('resultCode'))) return { items: [], total: 0 };
  if (/^0+$/.test(g('resultCode')) && /<items/.test(t)) {
    const items = [...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => Object.fromEntries([...m[1].matchAll(/<(\w+)>([^<]*)<\/\1>/g)].map(x => [x[1], x[2]])));
    return { items, total: +g('totalCount') || items.length };
  }
  throw explain(g('returnReasonCode') || g('resultCode'), g('returnAuthMsg') || g('errMsg') || g('resultMsg') || t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120), status);
}
const val = (o, ...ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return ''; };
// 한 줄 = [마명, 마번, 기승자구분, 구보, 습보, 조교 초, 시작, 끝]
const rowOf = o => [String(val(o, 'hrNm', 'hrnm', 'hrName', 'hr_name')).trim(), String(val(o, 'hrNo', 'hrno', 'hr_no')).trim(), String(val(o, 'prGubun', 'prgubun', 'pr_gubun')).trim(),
  +val(o, 'run1Cnt', 'run1cnt', 'run1_cnt') || 0, +val(o, 'run2Cnt', 'run2cnt', 'run2_cnt') || 0, +val(o, 'trTerm', 'trterm', 'tr_term') || 0,
  String(val(o, 'stTime', 'sttime', 'st_time')).trim(), String(val(o, 'spTime', 'sptime', 'sp_time')).trim()];

// ── 하루 호출 수(한국 날짜 기준)
function useCall() {
  const today = kstDate();
  const c = readFile(CALLS(), {});
  const n = c.date === today ? +c.n || 0 : 0;
  if (n >= LIMIT()) throw new ApiError(`오늘 공공데이터 조교 자료를 ${n}번 받아 멈췄습니다(하루 한도 3,000번). 내일 이어서 받습니다.`, true);
  save(CALLS(), { date: today, n: n + 1 });
}
const callsToday = () => { const c = readFile(CALLS(), {}); return c.date === kstDate() ? +c.n || 0 : 0; };

// ── 하루치 받기(서울, 여러 쪽)
async function fetchDay(ds, meet = 1) {
  const key = apiKey();
  if (!key) throw new ApiError('공공데이터포털 인증키가 없습니다.', true);
  const want = ds.replace(/-/g, '');
  const rows = [];
  let total = 0, got = 0, other = 0;
  for (let pg = 1; pg <= 40; pg++) {
    useCall();
    const q = new URLSearchParams({ serviceKey: key, pageNo: String(pg), numOfRows: String(ROWS), meet: String(+meet || 1), tr_date: want, _type: 'json' });
    let res, text;
    try { res = await fetch(`${API()}?${q}`, { signal: AbortSignal.timeout(30000) }); text = await res.text(); }
    catch (e) {   // fetch 의 오류 글은 ‘fetch failed’뿐이라 원인(인증서·주소·연결) 코드를 붙인다
      const why = e.name === 'TimeoutError' ? '30초 안에 답이 없음' : [e.message, e.cause && (e.cause.code || e.cause.message)].filter(Boolean).join(': ');
      throw new ApiError(`공공데이터포털에 연결하지 못했습니다(${why})`, false);
    }
    const p = parse(text, res.status);
    if (pg === 1) total = p.total;
    got += p.items.length;
    for (const o of p.items) {
      const d = String(val(o, 'trDate', 'trdate', 'tr_date')).replace(/\D/g, '');
      const mt = String(val(o, 'meetNm', 'meetnm', 'meet_nm'));
      if ((d && d !== want) || (mt && !(MEET_RE[+meet] || /./).test(mt))) { other++; continue; }
      const r = rowOf(o);
      if (r[0]) rows.push(r);
    }
    if (!p.items.length || got >= total) break;
    await sleep(PACE());
  }
  if (other && !rows.length) throw new ApiError(`${md(ds)} 조교 자료를 달라고 했는데 다른 날·다른 경마장 자료가 왔습니다.`, false);
  const out = { date: ds, at: Date.now(), n: rows.length, rows };
  save(dayFile(ds, meet), out);
  return out;
}
const cached = (ds, meet = 1) => { const c = readFile(dayFile(ds, meet), null); return c && Array.isArray(c.rows) ? c : null; };
const finalDay = (c, ds) => c.at >= Date.parse(`${ds}T00:00:00+09:00`) + 2 * 86400e3;   // 이틀 지나 받은 자료는 다시 받지 않음

// 기간(포함)의 자료를 모자람 없이 받아 둔다. 같은 때 두 번 받지 않게 한 줄로 세운다.
let chain = Promise.resolve();
const serial = fn => { const p = chain.then(fn, fn); chain = p.catch(() => {}); return p; };
function ensure(from, to, meet = 1) {
  return serial(async () => {
    const now = Date.now(), today = kstDate(), h = kst().h;
    const missing = [];
    let fetched = 0, fails = 0, lastErr = '';
    for (let d = dnum(from); d <= dnum(to); d++) {
      const ds = dstr(d), c = cached(ds, meet);
      if (ds > today || (ds === today && h < 11)) { if (!c) missing.push(ds); continue; }   // 오늘 조교는 오전 조교가 끝난 뒤(11시)부터
      if (c && (finalDay(c, ds) || now - c.at < 3 * 3600e3)) continue;
      try { await fetchDay(ds, meet); fetched++; fails = 0; await sleep(PACE()); }
      catch (e) {
        if (e.fatal) throw e;
        lastErr = e.message;
        if (!c) missing.push(ds);
        if (++fails >= 3) throw new ApiError(lastErr, true);
      }
    }
    if (fetched) log('조교 자료 받음', `${from}~${to} ${fetched}일`);
    return { missing, fetched, lastErr };
  });
}

// 받은 자료를 말 이름별로: { by: Map(이름 → [{d, c, g, sec, pr, st, sp}]), counts: {날짜: 줄 수} }
function index(from, to, meet = 1) {
  const by = new Map(), counts = {};
  for (let d = dnum(from); d <= dnum(to); d++) {
    const ds = dstr(d), c = cached(ds, meet);
    if (!c) continue;
    counts[ds] = c.n;
    for (const [name, , pr, cn, gn, sec, st, sp] of c.rows) {
      const k = trnNm(String(name).replace(/\s*\([^)]*\)\s*$/, ''));   // 끝의 (외) 같은 표시는 뺀다
      if (!k) continue;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push({ d, c: +cn || 0, g: +gn || 0, sec: +sec || 0, pr: String(pr || '').trim().charAt(0), st, sp });
    }
  }
  return { by, counts };
}
const covered = (idx, D, k) => { for (let d = D - k; d <= D - 1; d++) if (!(dstr(d) in idx.counts)) return false; return true; };

// ── 12항목 계산. 셈 방식(f)은 ‘조교 자료 확인’이 예상기 조교표에 맞춰 고른다
const rint = x => { const f = Math.floor(x), r = x - f; return r > 0.5 + 1e-9 ? f + 1 : r < 0.5 - 1e-9 ? f : (f % 2 === 0 ? f : f + 1); };   // R round()(.5는 짝수 쪽)
const sum = (w, f) => w.reduce((s, r) => s + f(r), 0);
const hm = s => { const m = String(s || '').match(/(\d{1,2}):?(\d{2})(?::?(\d{2}))?/); return m ? +m[1] * 60 + +m[2] + (m[3] ? +m[3] / 60 : 0) : NaN; };
const spanMin = r => { const a = hm(r.st), b = hm(r.sp); return isFinite(a) && isFinite(b) && b >= a ? b - a : 0; };
const CNT = { sum: (w, k) => sum(w, r => r[k]), rows: (w, k) => w.filter(r => r[k] > 0).length, days: (w, k) => new Set(w.filter(r => r[k] > 0).map(r => r.d)).size };
const TM = {
  round: w => rint(sum(w, r => r.sec) / 60), round_up: w => Math.round(sum(w, r => r.sec) / 60), floor: w => Math.floor(sum(w, r => r.sec) / 60 + 1e-9),
  ceil: w => Math.ceil(sum(w, r => r.sec) / 60 - 1e-9), row_round: w => sum(w, r => rint(r.sec / 60)), row_floor: w => sum(w, r => Math.floor(r.sec / 60 + 1e-9)),
  span: w => rint(sum(w, spanMin)), raw: w => rint(sum(w, r => r.sec)),
};
const TD = { any: w => new Set(w.map(r => r.d)).size, run: w => new Set(w.filter(r => r.c + r.g > 0).map(r => r.d)).size };
const JS = ['기', '기트', '기생', '기생트'];
const DEF = { g: 'sum', c: 'sum', tm: 'round', td: 'any', j: '기' };
const DEF_TXT = { g: { sum: '습보=횟수 합', rows: '습보=습보한 조교 수', days: '습보=습보한 날 수' }, c: { sum: '구보=횟수 합', rows: '구보=구보한 조교 수', days: '구보=구보한 날 수' },
  tm: { round: '시간=초 합÷60 반올림', round_up: '시간=초 합÷60 반올림(.5 올림)', floor: '시간=초 합÷60 버림', ceil: '시간=초 합÷60 올림', row_round: '시간=조교마다 분 반올림 합', row_floor: '시간=조교마다 분 버림 합', span: '시간=시작~끝 분', raw: '시간=값 그대로' },
  td: { any: '일수=기록 있는 날', run: '일수=구보·습보 한 날' }, j: Object.fromEntries(JS.map(j => [j, `기수 습보=기승자 ${j.split('').join('·')}`])) };

// 경주일 D(일수) 전날까지의 9항목. 28일 안 기록이 없으면 null(표에서 뺌 → 예상기가 ‘조교 기록 없음’으로 계산)
function base(recs, D, f = DEF) {
  const w = k => recs.filter(r => r.d >= D - k && r.d <= D - 1);
  const w7 = w(7), w14 = w(14), w28 = w(28);
  if (!w28.length) return null;
  let last = -Infinity;
  for (const r of recs) if (r.g > 0 && r.d <= D - 1 && r.d >= D - BACK && r.d > last) last = r.d;
  return [CNT[f.g](w7, 'g'), CNT[f.g](w14, 'g'), CNT[f.g](w28, 'g'), CNT[f.c](w7, 'c'), CNT[f.c](w28, 'c'), TM[f.tm](w14), TD[f.td](w14),
    isFinite(last) ? Math.min(60, D - last) : 60, CNT[f.g](w28.filter(r => r.pr && f.j.includes(r.pr)), 'g')];
}

// 평소(그 말 지난 경주들의 28일 습보·구보 평균). 예상기 표에 그 말이 있으면 표 값(값 − 평소 대비)으로 그때까지 평균과 경주 수를
// 되살려 이어 계산하고(경주 수는 소수 자리로 추정), 없으면 받아 둔 조교로 셀 수 있는 지난 경주만 평균(근사). 지난 경주가 없으면 null(→ 0).
function denom(a, b) {
  if (a === 0 && b === 0) return 0;
  for (let n = 1; n <= 120; n++) { const tol = 6e-5 * n + 1e-9; if (Math.abs(a * n - Math.round(a * n)) <= tol && Math.abs(b * n - Math.round(b * n)) <= tol) return n; }
  return 0;
}
function usual(name, D, runs, T, idx, f) {
  const prev = [...new Set(runs.filter(d => d < D))].sort((a, b) => a - b);
  const at = d => (T.d[dstr(d)] || {})[name];
  let sG = 0, sC = 0, n = 0, from = -Infinity;
  const seed = Object.keys(T.d).map(dnum).filter(d => d < D && at(d)).sort((a, b) => b - a)[0];
  if (seed != null) {
    const t = at(seed), before = prev.filter(d => d < seed).length;
    const n1 = t[9] === 0 && t[10] === 0 && !before ? 0 : Math.max(denom(t[9], t[10]) || 1, before);
    sG = (t[2] - t[9]) * n1; sC = (t[4] - t[10]) * n1; n = n1; from = seed;
  }
  for (const d of prev) {
    if (d < from) continue;
    const t = at(d);
    if (t) { sG += t[2]; sC += t[4]; n++; continue; }
    if (!covered(idx, d, 28)) continue;
    const b = base(idx.by.get(name) || [], d, f);
    sG += b ? b[2] : 0; sC += b ? b[4] : 0; n++;
  }
  return n ? [sG / n, sC / n] : null;
}
function row(name, D, runs, T, idx, f) {
  const b = base(idx.by.get(name) || [], D, f);
  if (!b) return null;
  const u = usual(name, D, runs, T, idx, f);
  return [...b, r4(u ? b[2] - u[0] : 0), r4(u ? b[4] - u[1] : 0), 0];
}

// ── 예상기 파일: 조교표 읽기·바꿔 넣기, 계산 엔진(출마표 읽기)
function trnOf(html) {
  const m = TRN_RE.exec(html);
  if (!m) return null;
  try { const T = JSON.parse(m[1]); return T && T.d && typeof T.d === 'object' ? T : null; } catch { return null; }
}
function inject(html, add, last) {
  const m = TRN_RE.exec(html), T = JSON.parse(m[1]);
  const d = { ...T.d };
  for (const [ds, rows] of Object.entries(add)) if (!d[ds]) d[ds] = rows;
  const out = { ...T, made: `${kstDate()} ${String(kst().h).padStart(2, '0')}:${String(kst().mi).padStart(2, '0')}`, last: last && last > (T.last || '') ? last : T.last, by: '길잡이 비서(공공데이터 조교)', d };
  const json = JSON.stringify(out).replace(/</g, '\\u003c');
  return html.slice(0, m.index) + '/*TRN*/' + json + '/*TRN*/' + html.slice(m.index + m[0].length);
}
// 출마표 글 → 서울 경주일별 출전마 Map(날짜 → Map(이름 → { name, no, runs:[지난 실전 경주일(일수)] })).
// list 는 예상기 엔진이 읽은 결과(비서용 크롬의 예상기 페이지에서 KRA.analyzeText — 예상기 코드는 브라우저 안에서만 돈다).
// 없으면 글에서 이름만 읽는다(지난 경주를 몰라 평소 대비는 예상기 표에 있는 말만 이어 계산).
const HDR = /^\s*\*?\s*(\S+)\s+(\d{4}-\d{2}-\d{2})\s*\(.\)\s*\d+\s*경주/;
const HP = /^(\d+)\s+(\S+)\s+\(([^)]*,[^)]*)\)/;
function seoulRunners(list, text) {
  const byDate = new Map();
  const put = (ds, h) => { if (!byDate.has(ds)) byDate.set(ds, new Map()); const k = trnNm(h.name); if (k && !byDate.get(ds).has(k)) byDate.get(ds).set(k, { name: k, no: +h.no || 0, runs: (h.runs || []).filter(Number.isFinite) }); };
  if (Array.isArray(list)) {
    for (const r of list) if (r && /^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) for (const h of r.run || []) put(r.date, h);
    return byDate;
  }
  let cur = null, sec = false;
  for (const line of String(text).replace(/\r/g, '').split('\n')) {
    const m = HDR.exec(line);
    if (m) { cur = m[1] === '서울' ? m[2] : null; sec = false; continue; }
    if (/^\s*최근\s*10회\s*성적\s*$/.test(line)) { sec = true; continue; }
    if (/^\s*(경주성적|경주기록|상대전적|혈통정보|질병훈련)\s*$/.test(line)) { sec = false; continue; }
    const h = sec && cur && HP.exec(line.trim());
    if (h) put(cur, { name: h[2], no: +h[1], runs: [] });
  }
  return byDate;
}

// ── 조교 자료 확인: 예상기 조교표 마지막 두 날을 받은 자료로 다시 계산해 맞춰 보고 셈 방식을 고른다
// 견줄 날: 예상기 표를 만든 날보다 전날이 앞선 마지막 두 경주일(만든 날 오전의 덜 찬 조교로 만든 표는 빼고)
function checkDates(T) {
  const made = String(T.made || '').slice(0, 10);
  const all = Object.keys(T.d).filter(ds => Object.keys(T.d[ds] || {}).length).sort();
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(made) ? all.filter(ds => dstr(dnum(ds) - 1) < made) : all;
  return (ok.length ? ok : all).slice(-2);
}
const sameKey = T => `${CHECK_VER}|${T.made || ''}|${T.last || ''}|${checkDates(T).join(',')}`;
function evaluate(T, dates, idx) {
  const items = [], miss = [];
  let total = 0;
  for (const ds of dates) {
    const D = dnum(ds);
    for (const [name, want] of Object.entries(T.d[ds] || {})) {
      total++;
      const recs = (idx.by.get(name) || []).filter(r => r.d >= D - BACK && r.d <= D - 1);
      if (!recs.some(r => r.d >= D - 28)) { miss.push(name); continue; }
      items.push({ name, D, recs, want });
    }
  }
  const W = (it, k) => it.recs.filter(r => r.d >= it.D - k);
  const rate = (fn, k) => items.length ? items.filter(it => Math.abs(fn(it) - it.want[k]) < 1e-6).length / items.length : 0;
  const best = (cands, score) => cands.map(c => [c, score(c)]).reduce((a, b) => (b[1] > a[1] + 1e-12 ? b : a))[0];
  const g = best(Object.keys(CNT), v => rate(it => CNT[v](W(it, 7), 'g'), 0) + rate(it => CNT[v](W(it, 14), 'g'), 1) + rate(it => CNT[v](W(it, 28), 'g'), 2));
  const c = best(Object.keys(CNT), v => rate(it => CNT[v](W(it, 7), 'c'), 3) + rate(it => CNT[v](W(it, 28), 'c'), 4));
  const tm = best(Object.keys(TM), v => rate(it => TM[v](W(it, 14)), 5));
  const td = best(Object.keys(TD), v => rate(it => TD[v](W(it, 14)), 6));
  const j = best(JS, v => rate(it => CNT[g](W(it, 28).filter(r => r.pr && v.includes(r.pr)), 'g'), 8));
  const defs = { g, c, tm, td, j };
  const rates = LABEL.map((_, k) => rate(it => base(it.recs, it.D, defs)[k], k));
  // 평소 대비(근사) 오차: 앞선 예상기 표에 그 말이 있으면(그날 뛴 것으로 보고) 이어 계산해 표 값과 견줘 본다
  const err = [];
  for (const it of items) {
    const runs = Object.keys(T.d).map(dnum).filter(d => d < it.D && (T.d[dstr(d)] || {})[it.name]);
    if (!runs.length) continue;
    const r = row(it.name, it.D, runs, T, idx, defs);
    if (r) err.push([Math.abs(r[9] - it.want[9]), Math.abs(r[10] - it.want[10])]);
  }
  return { defs, rates, total, found: items.length, miss, rErr: err.length ? [err.reduce((s, e) => s + e[0], 0) / err.length, err.reduce((s, e) => s + e[1], 0) / err.length, err.length] : null };
}
// 조교표(TRN)가 든 예상기들(예상기마다 자기 표로 씨앗·계산식을 맞춘다)
function trnModels(ms) {
  const out = [];
  for (const m of ms || []) {
    let html;
    try { html = fs.readFileSync(m.path, 'utf8'); } catch { continue; }
    const T = trnOf(html);
    if (T && Object.keys(T.d).length) out.push({ m, html, T });
  }
  return out;
}
const famOf = n => String(n).replace(/\.html?$/i, '').replace(/[_\s-]*v\d+(\.\d+)*/ig, '').replace(/[_\s-]*20\d{6}/g, '').replace(/\s*\(\d+\)$/, '').trim();
const savedCheck = T => (readFile(CHECK(), {}).byKey || {})[sameKey(T)] || null;
function storeCheck(res) {
  const by = { ...(readFile(CHECK(), {}).byKey || {}), [res.key]: res };
  const keys = Object.keys(by).sort((a, b) => by[b].at - by[a].at).slice(0, 6);
  save(CHECK(), { byKey: Object.fromEntries(keys.map(k => [k, by[k]])), last: res });
}
async function runCheck(t) {
  const dates = checkDates(t.T);
  const from = dstr(dnum(dates[0]) - BACK), to = dstr(dnum(dates[dates.length - 1]) - 1);
  const got = await ensure(from, to);
  const idx = index(from, to);
  const ev = evaluate(t.T, dates, idx);
  const cover = ev.total ? ev.found / ev.total : 0;
  const mean = ev.rates.reduce((a, b) => a + b, 0) / ev.rates.length;
  const pass = cover >= 0.85 && Math.min(...ev.rates) >= 0.75 && mean >= 0.9;
  const empty = Object.entries(idx.counts).filter(([, n]) => !n).map(([d]) => md(d));
  const lines = [
    `조교 자료 확인 — 예상기(${t.m.name}) 조교표 ${dates.map(md).join('·')} ${ev.total}두를 공공데이터 자료로 다시 계산해 견줌`,
    `· 이름 찾음 ${ev.found}/${ev.total}두(${pct(cover)})${ev.miss.length ? ' — 못 찾음: ' + ev.miss.slice(0, 6).join(', ') + (ev.miss.length > 6 ? ' 등' : '') : ''}`,
    `· 일치율: ${LABEL.map((l, k) => `${l} ${pct(ev.rates[k])}`).join(' · ')}`,
    `· 고른 셈: ${Object.entries(ev.defs).map(([k, v]) => DEF_TXT[k][v]).join(' · ')}`,
    ev.rErr ? `· 평소 대비(근사) 평균 오차 ${ev.rErr[2]}두: 습보 ${ev.rErr[0].toFixed(2)} · 구보 ${ev.rErr[1].toFixed(2)}` : '',
    got.missing.length ? `· 받지 못한 날: ${got.missing.map(md).join(', ')}${got.lastErr ? ' (' + got.lastErr + ')' : ''}` : '',
    empty.length ? `· 조교 기록이 0건인 날: ${empty.join(', ')}` : '',
    pass ? '→ 맞음: 앞으로 서울 경주 예상에 최신 조교를 넣습니다.' : '→ 맞지 않음: 최신 조교를 넣지 않습니다. 이 결과를 캡처해 보내 주세요.',
  ].filter(Boolean);
  const res = { key: sameKey(t.T), at: Date.now(), model: t.m.name, dates, pass, defs: ev.defs, rates: ev.rates, cover, total: ev.total, found: ev.found, miss: ev.miss.slice(0, 20), rErr: ev.rErr, text: lines.join('\n'),
    short: `${pass ? '맞음' : '맞지 않음'} · 일치 ${pct(mean)} · 이름 ${pct(cover)}` };
  storeCheck(res);
  note('경마', `조교 자료 확인(${t.m.name}): ${res.short}`);
  return res;
}
async function check(ms) {
  const ts = trnModels(ms);
  if (!ts.length) return { pass: false, text: '조교표(TRN)가 든 예상기가 없습니다. 출마표_예상_S4(v1.32 이후)를 설정 ⑧에 넣어 주세요.' };
  if (!hasKey()) return { pass: false, text: '공공데이터포털 인증키를 먼저 저장해 주세요(「한국마사회_소속조훈련정보」 활용신청 후 받은 일반 인증키).' };
  const rs = [];
  for (const t of ts) rs.push(await runCheck(t));
  return rs.length === 1 ? rs[0] : { pass: rs.every(r => r.pass), text: rs.map(r => r.text).join('\n\n'), results: rs };
}

// ── 예상 전에: 출마표의 서울 경주일 중 예상기 조교표에 없는 날을 채운 사본을 만든다 → { paths: {예상기 이름: 사본 경로}, note, dates }
// runners(예상기) → 엔진이 읽은 서울 출전마 목록(없거나 실패하면 글에서 이름만)
async function prepare(text, ms, { runners } = {}) {
  const out = { paths: {}, note: '', dates: [] };
  const ts = trnModels(ms);
  if (!ts.length) return out;
  let list = null;
  if (runners) { try { list = await runners(ts[0].m); } catch (e) { log('예상기로 출전마 읽기 실패 — 글에서 이름만 읽음', e.message); } }
  const byDate = seoulRunners(list, text);
  if (!byDate.size) return out;
  const notes = [];
  for (const t of ts) {
    const r = await fill(t, byDate);
    if (r.path) out.paths[t.m.name] = r.path;
    for (const d of r.dates || []) if (!out.dates.includes(d)) out.dates.push(d);
    if (r.note) notes.push(ts.length > 1 ? `(${famOf(t.m.name)}) ${r.note}` : r.note);
  }
  out.note = notes.length ? '조교: ' + notes.join(' / ') : '';
  return out;
}
async function fill(t, byDate) {
  const want = [...byDate.keys()].filter(ds => !t.T.d[ds]).sort();
  const lastTab = t.T.last ? md(t.T.last) : '?';
  if (!want.length) return { note: `서울 ${[...byDate.keys()].sort().map(md).join('·')} 경주는 예상기 조교표에 이미 있어 그대로 계산했습니다.` };
  if (!hasKey()) return { note: `예상기 조교표가 ${lastTab}까지라 서울 ${want.map(md).join('·')} 경주는 조교 없이 계산했습니다 — 설정 ⑧에 공공데이터포털 인증키를 넣으면 최신 조교가 들어갑니다.` };
  const chk = savedCheck(t.T) || await runCheck(t);
  if (!chk.pass) return { note: `조교 계산식이 예상기 조교표와 맞지 않아(${chk.short}) 서울 ${want.map(md).join('·')} 경주는 조교 없이 계산했습니다 — 설정 ⑧ ‘조교 자료 확인’ 결과를 보내 주세요.` };
  const f = { ...DEF, ...chk.defs };
  // 받을 기간: 마지막 습보(60일) + 예상기 표 이후 지난 경주들의 28일
  let from = dnum(want[0]) - BACK;
  const to = dnum(want[want.length - 1]) - 1;
  const tabDays = Object.keys(t.T.d).map(dnum);
  for (const ds of want) {
    const D = dnum(ds);
    for (const h of byDate.get(ds).values()) {
      const seed = Math.max(-Infinity, ...tabDays.filter(d => d < D && t.T.d[dstr(d)][h.name]));
      if (!isFinite(seed)) continue;
      for (const d of h.runs) if (d > seed && d < D && !(t.T.d[dstr(d)] || {})[h.name]) from = Math.min(from, d - 28);
    }
  }
  from = Math.max(from, dnum(want[0]) - 400);
  const got = await ensure(dstr(from), dstr(to));
  const idx = index(dstr(from), dstr(to));
  const fam = famOf(t.m.name), store = readFile(TABLES(), {}), keep = store[fam] || {};
  const made = {}, done = [], skip = [];
  for (const ds of want) {
    const D = dnum(ds), y = dstr(D - 1);
    let why = '';
    for (let d = D - BACK; d <= D - 1 && !why; d++) if (!(dstr(d) in idx.counts)) why = d === D - 1 && y >= kstDate() ? `전날(${md(y)}) 조교가 아직 끝나지 않아` : `${md(dstr(d))} 조교 자료를 받지 못해`;
    const prev = cached(y);
    if (!why && prev && !prev.n && !finalDay(prev, y)) why = `전날(${md(y)}) 조교 자료가 아직 올라오지 않아`;
    if (why && keep[ds] && keep[ds].rows) { made[ds] = keep[ds].rows; done.push({ ds, n: Object.keys(made[ds]).length, of: byDate.get(ds).size, none: [] }); continue; }   // 앞서 채운 표
    if (why) { skip.push(`${md(ds)}(${why})`); continue; }
    const rows = {}, none = [];
    for (const h of byDate.get(ds).values()) {
      const r = row(h.name, D, h.runs, t.T, idx, f);
      if (r) rows[h.name] = r; else none.push(circ(h.no) + h.name);
    }
    made[ds] = rows;
    done.push({ ds, n: Object.keys(rows).length, of: byDate.get(ds).size, none });
  }
  const later = skip.some(x => x.includes('전날')) ? ' 경주 당일 아침에 다시 예상하면 조교가 들어갑니다.' : '';
  if (!done.length) return { note: `서울 ${skip.join(', ')} 조교 없이 계산했습니다${got.lastErr ? ` (${got.lastErr})` : ''}.${later}` };
  // 비서가 채운 표를 예상기마다 모아 두고(45일), 예상기 표에 없는 날을 모두 넣은 사본을 쓴다
  const cut = dstr(dnum(kstDate()) - KEEP_DAYS);
  const all = {};
  for (const [ds, v] of Object.entries(keep)) if (ds >= cut && v && v.rows) all[ds] = v.rows;
  for (const [ds, rows] of Object.entries(made)) { all[ds] = rows; keep[ds] = { at: Date.now(), rows }; }
  for (const ds of Object.keys(keep)) if (ds < cut) delete keep[ds];
  store[fam] = keep;
  save(TABLES(), store);
  const lastData = Object.keys(idx.counts).filter(ds => idx.counts[ds] > 0 && ds <= dstr(to)).sort().pop() || '';
  const file = path.join(dir('models'), path.basename(t.m.path));
  fs.writeFileSync(file, inject(t.html, all, lastData));
  const none = done.flatMap(x => x.none);
  note('경마', `조교 넣음(${t.m.name}): ${done.map(x => `${md(x.ds)} ${x.n}/${x.of}두`).join(', ')}`);
  return { path: file, dates: done.map(x => x.ds),
    note: `서울 ${done.map(x => `${md(x.ds)} ${x.of}두 중 ${x.n}두`).join(', ')}에 전날까지의 일별 조교(공공데이터)를 넣어 ‘조교 반영’ 계수로 계산했습니다(2세 경주 제외).` +
      (none.length ? ` 최근 28일 조교 기록이 없는 ${none.length}두(${none.slice(0, 6).join(' ')}${none.length > 6 ? ' 등' : ''})는 ‘조교 기록 없음’으로 계산됐습니다.` : '') +
      (skip.length ? ` ${skip.join(', ')} 조교 없이 계산했습니다.${later}` : '') };
}

// ── 마명으로 마번 찾기, 한 말의 최근 조교 요약(받아 둔 공공데이터 조교 자료로) — 이퀴미터 분석에서 씀
const bareName = s => trnNm(String(s || '').replace(/\s*\([^)]*\)\s*$/, ''));
function cachedDays(meet = 1) {
  try { return fs.readdirSync(daysDir(meet)).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map(f => f.slice(0, 10)).sort(); } catch { return []; }
}
function lookup(name, back = 120, meet = 1) {
  const want = bareName(name);
  if (!want) return null;
  for (const ds of cachedDays(meet).reverse().slice(0, back)) {
    const c = cached(ds, meet);
    for (const r of (c && c.rows) || []) if (r[1] && bareName(r[0]) === want) return { hrNo: String(r[1]).replace(/\D/g, '').padStart(7, '0'), name: bareName(r[0]), date: ds };
  }
  return null;
}
// end(YYYY-MM-DD, 포함) 전 n일: 조교 일수·분, 습보·구보 수, 마지막 습보·조교, 기승자 구분별 조교 수(조·관·기·생·트)
function horseSummary(name, end = kstDate(), n = 28, meet = 1) {
  const want = bareName(name), E = dnum(end);
  const days = cachedDays(meet).filter(ds => dnum(ds) <= E && dnum(ds) > E - 60);
  if (!want || !days.length) return null;
  const idx = index(days[0], days[days.length - 1], meet);
  const recs = (idx.by.get(want) || []).filter(r => r.d <= E);
  const w = recs.filter(r => r.d > E - n);
  const last = (f) => { const ds = recs.filter(f).map(r => r.d); return ds.length ? dstr(Math.max(...ds)) : ''; };
  const riders = {};
  for (const r of w) if (r.pr) riders[r.pr] = (riders[r.pr] || 0) + 1;
  return { n, meet: +meet, from: dstr(E - n + 1), to: days[days.length - 1] < end ? days[days.length - 1] : end, days: new Set(w.map(r => r.d)).size, sessions: w.length,
    minutes: Math.round(w.reduce((a, r) => a + r.sec, 0) / 60), gallops: w.reduce((a, r) => a + r.g, 0), canters: w.reduce((a, r) => a + r.c, 0),
    lastGallop: last(r => r.g > 0), lastTraining: last(() => true), riders };
}

// 한 말의 조교 일지(받아 둔 공공데이터): end(포함) 전 n일, 새 날부터 [{ date, c 구보, g 습보, min 분, pr 기승자 구분, st, sp }] — 종합평가에서 씀
function horseLog(name, end = kstDate(), n = 28, meet = 1) {
  const want = bareName(name), E = dnum(end);
  if (!want) return [];
  const idx = index(dstr(E - n + 1), end, meet);
  return (idx.by.get(want) || []).slice().sort((a, b) => b.d - a.d || String(b.st).localeCompare(String(a.st)))
    .map(r => ({ date: dstr(r.d), c: r.c, g: r.g, min: rint(r.sec / 60), pr: r.pr, st: r.st, sp: r.sp }));
}
// 같은 기간 같은 경마장에서 조교한 말들(조교 minDays 일 이상)의 가운데값과, 이 말이 많은 쪽에서 몇 %인지
const median = v => { const a = v.slice().sort((x, y) => x - y), k = a.length >> 1; return a.length % 2 ? a[k] : (a[k - 1] + a[k]) / 2; };
function herd(name, end = kstDate(), n = 28, meet = 1, minDays = 10) {
  const want = bareName(name), E = dnum(end);
  const idx = index(dstr(E - n + 1), end, meet);
  if (Object.keys(idx.counts).length < n * 0.7) return null;   // 받아 둔 날이 적으면 견주지 않음
  const of = recs => ({ days: new Set(recs.map(r => r.d)).size, minutes: rint(sum(recs, r => r.sec) / 60), gallops: sum(recs, r => r.g), canters: sum(recs, r => r.c) });
  const all = [...idx.by.entries()].map(([k, recs]) => ({ k, ...of(recs) })).filter(x => x.days >= minDays);
  if (all.length < 30) return null;
  const me = all.find(x => x.k === want) || null, out = { n: all.length, minDays, in: !!me, med: {}, top: {} };
  for (const f of ['days', 'minutes', 'gallops', 'canters']) {
    out.med[f] = median(all.map(x => x[f]));
    if (me) out.top[f] = Math.max(1, Math.round((all.filter(x => x[f] > me[f]).length + 1) / all.length * 100));
  }
  return out;
}

function status() {
  let days = [];
  try { days = fs.readdirSync(dir('days')).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map(f => f.slice(0, 10)).sort(); } catch {}
  const c = readFile(CHECK(), {}).last;
  return { key: hasKey(), last: days.length ? days[days.length - 1] : '', days: days.length, calls: callsToday(), check: c ? { at: c.at, pass: !!c.pass, short: c.short || '', model: c.model || '' } : null };
}

module.exports = { lookup, horseSummary, horseLog, herd, cachedDays, check, prepare, status, ensure, fetchDay, parse, base, usual, row, evaluate, trnOf, inject, seoulRunners, denom, apiKey, hasKey, index, FEATS, DEF, _dnum: dnum, _dstr: dstr };
