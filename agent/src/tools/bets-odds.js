'use strict';
// 승식별 배당 받기: 공공데이터포털 「한국마사회_경마시행당일_확정배당율종합」(API301)
//   한 경주의 모든 승식·모든 조합의 배당이 온다. 갱신 주기가 ‘실시간’이고 발매 중인 경주의 배당이 들어온 적도 있어 경주 직전에 받아 쓴다.
//   다만 얼마나 자주 바뀌는지는 공개돼 있지 않아, 지난번과 똑같으면 알려 주고 배당판 사진으로 다시 할 수 있게 한다.
// 받은 배당은 시각과 함께 남긴다(bets/odds/, 압축) — 마감 전 배당이 어떻게 움직이는지 나중에 볼 수 있게.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const config = require('../config');
const training = require('./training');
const { POOLS, CODE, key, want } = require('./bets-math');
const { dataPath, readJson, writeJson, kst, kstDate, p2, log } = require('../core');

const EP = () => config.get().endpoints || {};
const API = () => String(EP().kraOdds || 'https://apis.data.go.kr/B551015/API301/Dividend_rate_total');
const MEET = { 서울: 1, 제주: 2, 부경: 3, 부산: 3, 영천: 4 };
const ROWS = 1000, LIMIT = 2800;   // 개발계정 하루 3,000번보다 조금 아래에서 멈춤
const NAME = '한국마사회_경마시행당일_확정배당율종합';
const dir = (...p) => { const d = dataPath('bets', ...p); fs.mkdirSync(d, { recursive: true }); return d; };
const CALLS = () => path.join(dir(), 'calls.json');

// 승식 이름: WIN·PLC·QNL·EXA·QPL·TLA·TRI 또는 ‘단승식’처럼 우리말
const poolOf = v => { const s = String(v == null ? '' : v).trim().toUpperCase(); return POOLS[s] ? s : CODE[s.replace(/식$/, '')] || ''; };
const flat = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k.toLowerCase().replace(/_/g, ''), v]));

// 응답 한 줄 → { pool, nos, odds }. 칸 이름이 조금 달라도(chulNo·chulNo2·chulNo3 등) 읽는다. 못 읽으면 null
function rowOf(o) {
  const f = flat(o), pool = poolOf(f.pool || f.poolnm || f.poolname || f.betpool);
  if (!pool) return null;
  const n = POOLS[pool].n, last = k => +((k.match(/\d+$/) || [1])[0]), first = k => (k.startsWith('chul') ? 0 : 1);
  let nos = Object.keys(f).filter(k => /no\d*$/.test(k) && !/^(rc|page|hr|jk|tr|ow)no\d*$/.test(k) && /^\s*\d{1,2}\s*$/.test(String(f[k])) && +f[k] >= 1 && +f[k] <= 20)
    .sort((a, b) => first(a) - first(b) || last(a) - last(b)).slice(0, n).map(k => +f[k]);
  if (nos.length < n) { const c = Object.values(f).map(String).find(v => new RegExp(`^\\s*\\d{1,2}(\\s*[-,>]\\s*\\d{1,2}){${n - 1}}\\s*$`).test(v)); nos = c && n > 1 ? c.match(/\d+/g).map(Number) : nos; }
  const ok = Object.keys(f).find(k => /odds|dividend|divrate/.test(k)) || Object.keys(f).find(k => /rate$/.test(k));
  if (nos.length !== n || new Set(nos).size !== n || !ok) return null;
  return { pool, nos, odds: parseFloat(String(f[ok]).replace(/,/g, '')) || 0, no: +f.rcno || 0 };
}
// 줄들 → { WIN: {'3': 5.2}, QNL: {'3-5': 11.4}, … } (0배·빈칸은 뺌)
function read(items, no) {
  const odds = {};
  let bad = 0;
  for (const it of items) {
    const r = rowOf(it);
    if (!r) { bad++; continue; }
    if (no && r.no && r.no !== no) continue;
    if (r.odds >= 1) (odds[r.pool] = odds[r.pool] || {})[key(r.pool, r.nos)] = r.odds;
  }
  if (bad && bad === items.length && !items.every(x => /XLA/i.test(flat(x).pool || ''))) throw new Error(`배당 자료의 모양을 알아보지 못했습니다(칸: ${Object.keys(items[0] || {}).join(', ').slice(0, 200)}). 이 글을 캡처해 보내 주세요.`);
  return odds;
}

const callsToday = () => { const c = readJson(CALLS(), {}); return c.date === kstDate() ? +c.n || 0 : 0; };
const mine = m => String(m).replace(/조교 자료/g, '배당 자료').replace('한국마사회_소속조훈련정보', NAME);
async function call(params) {
  const k = training.apiKey(), n = callsToday();
  if (!k) throw new Error('공공데이터포털 인증키가 없습니다(설정 ⑧).');
  if (n >= LIMIT) throw new Error(`오늘 공공데이터 배당 자료를 ${n}번 받아 멈췄습니다(하루 한도 3,000번).`);
  writeJson(CALLS(), { date: kstDate(), n: n + 1 });
  const q = new URLSearchParams({ serviceKey: k, numOfRows: String(ROWS), _type: 'json', ...params });
  let res, text;
  try { res = await fetch(`${API()}?${q}`, { signal: AbortSignal.timeout(20000) }); text = await res.text(); }
  catch (e) { throw new Error(`공공데이터포털에 연결하지 못했습니다(${e.name === 'TimeoutError' ? '20초 안에 답이 없음' : [e.message, e.cause && (e.cause.code || e.cause.message)].filter(Boolean).join(': ')})`); }
  try { return training.parse(text, res.status); } catch (e) { throw new Error(mine(e.message)); }
}
// 서버가 한 쪽을 부탁한 것보다 줄여 보내기도 하므로 받은 개수로 쪽 수를 센다(네 쪽씩 함께, 40쪽까지)
async function pages(params) {
  const a = await call({ ...params, pageNo: '1' }), per = a.items.length, last = per && a.total > per ? Math.min(40, Math.ceil(a.total / per)) : 1, out = [...a.items];
  for (let p = 2; p <= last; p += 4) for (const r of await Promise.all([p, p + 1, p + 2, p + 3].filter(x => x <= last).map(x => call({ ...params, pageNo: String(x) })))) out.push(...r.items);
  return out;
}

// 한 경주의 배당 → { at, odds, same(지난번과 똑같은 채로 지난 분) } · 아직 없으면 null
async function fetchRace({ date, venue, no }) {
  const p = { meet: String(MEET[venue] || 1), rc_date: date.replace(/-/g, ''), rc_no: String(no) };
  const items = await pages(p);
  if (!items.length) return null;
  const odds = read(items, no);
  // 승식을 지정하지 않으면 일부만 주는 경우: 빠진 승식을 하나씩 받는다
  const n = Object.keys(odds.WIN || odds.PLC || {}).length, miss = Object.keys(POOLS).filter(x => !odds[x] || Object.keys(odds[x]).length < want(x, n) * 0.5);
  if (miss.length && n) for (const r of await Promise.all(miss.map(x => pages({ ...p, pool: x }).then(l => read(l, no)).catch(() => ({}))))) for (const [k, v] of Object.entries(r)) odds[k] = { ...odds[k], ...v };
  if (!Object.keys(odds.WIN || {}).length) return null;
  const at = Date.now(), body = JSON.stringify(odds), LAST = path.join(dir(), 'last.json'), l = readJson(LAST, {}), k = `${date}|${venue}|${no}`, was = l[k];
  const h = require('crypto').createHash('sha1').update(body).digest('hex'), since = was && was.h === h ? was.at : at;
  for (const x of Object.keys(l)) if (at - l[x].at > 3 * 86400e3) delete l[x];
  l[k] = { h, at: since };
  writeJson(LAST, l);
  if (since === at) keep(k, at, body);
  return { at, odds, same: Math.round((at - since) / 60e3) };
}
function keep(k, at, body) {
  try {
    const t = kst(new Date(at)), [d, v, no] = k.split('|');
    fs.writeFileSync(path.join(dir('odds'), `${d}_${v}_${p2(+no)}_${p2(t.h)}${p2(t.mi)}${p2(t.s)}.json.gz`), zlib.gzipSync(body));
  } catch (e) { log('배당 남기기 실패', e.message); }
}

// ── 공식 경주성적표(경마정보 자료실의 날짜별 글 파일): 착순·출전취소·승식마다의 확정 배당 → { 경주번호: { fin: {마번: 착순}, out: [마번], pay: { WIN: {'8': 3.8}, … } } }
const RESULT = () => String(EP().kraResult || 'https://race.kra.co.kr/dbdata/fileDownLoad.do');
function parseResults(text) {
  const out = {}, C = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳', LAB = { 단: 'WIN', 연: 'PLC', 복: 'QNL', 쌍: 'EXA', 복연: 'QPL', 삼복: 'TLA', 삼쌍: 'TRI' };
  for (const b of String(text).replace(/\r/g, '').split(/^(?=제목\s*:)/m)) {
    const no = +((b.match(/^제목\s*:.*제\s*(\d+)\s*경주/) || [])[1] || 0), body = no && b.split(/순위 마번\s+마\s+명\s+산지[^\n]*\n-+\n/)[1];
    if (!body) continue;
    const fin = {}, all = [], win = new Set(), pay = {};
    for (const l of body.split('\n')) { if (/^---/.test(l)) break; const m = l.match(/^\s*(\d{1,2})?\s{1,4}(\d{1,2})\s{1,3}\D/); if (m) { all.push(+m[2]); if (m[1]) fin[+m[2]] = +m[1]; } }
    const odds = b.split(/단승식\s+연승식[^\n]*\n-+\n/)[1] || '';
    for (const l of odds.split('\n')) { if (/^---/.test(l)) break; const m = l.match(/^\s*(?:\d{1,2})?\s+(\d{1,2})\s.*?[\d,]+\.\d\s+[\d,]+\.\d\s*$/); if (m) win.add(+m[1]); }
    const p = b.slice(Math.max(0, b.indexOf('배당률 단')));
    if (b.includes('배당률 단')) for (const [k, pool] of Object.entries(LAB)) {
      const seg = p.match(new RegExp(`(?<![가-힣])${k}:\\s*((?:[${C}]+\\s*[\\d,]+(?:\\.\\d+)?\\s*)+)`));
      for (const m of seg ? seg[1].matchAll(new RegExp(`([${C}]+)\\s*([\\d,]+(?:\\.\\d+)?)`, 'g')) : []) { const nos = [...m[1]].map(c => C.indexOf(c) + 1); if (nos.length === POOLS[pool].n) (pay[pool] = pay[pool] || {})[key(pool, nos)] = parseFloat(m[2].replace(/,/g, '')); }
    }
    if (pay.WIN && Object.values(fin).includes(1)) out[no] = { fin, n: win.size || all.length, out: win.size ? all.filter(x => !win.has(x)) : [], pay };
  }
  return out;
}
async function results(date, venue) {
  const s = venue === '서울', u = `${RESULT()}?fn=chollian/${s ? 'seoul' : 'busan'}/jungbo/rcresult/${date.replace(/-/g, '')}dacom11.rpt&meet=${s ? 1 : 3}`;
  let res; try { res = await fetch(u, { signal: AbortSignal.timeout(20000) }); } catch (e) { throw new Error(`경마정보 사이트에 연결하지 못했습니다(${[e.message, e.cause && (e.cause.code || e.cause.message)].filter(Boolean).join(': ')})`); }
  return res.ok ? parseResults(new TextDecoder('euc-kr').decode(Buffer.from(await res.arrayBuffer()))) : {};
}

// 배당 글(‘복승 3-5 11.4’, ‘삼쌍승 ③→⑤→⑧ 120.3배’) → 같은 모양. 못 읽은 줄은 bad 로
function parseCombos(list) {
  const odds = {}, bad = [];
  for (const s0 of [].concat(list || [])) {
    const s = String(s0).replace(/[①-⑳]/g, c => ` ${c.charCodeAt(0) - 0x245F} `), m = s.match(/(복연승|삼복승|삼쌍승|단승|연승|복승|쌍승)식?\s*[:：]?\s*([\d\s\-→>,·]+?)[\s:=]+([\d,]+(?:\.\d+)?)\s*배?\s*$/);
    const pool = m && CODE[m[1]], nos = m ? (m[2].match(/\d+/g) || []).map(Number) : [];
    if (!pool || nos.length !== POOLS[pool].n || new Set(nos).size !== nos.length) { bad.push(String(s0).slice(0, 40)); continue; }
    (odds[pool] = odds[pool] || {})[key(pool, nos)] = parseFloat(m[3].replace(/,/g, ''));
  }
  return { odds, bad };
}

// 설정 화면 ‘배당 자료 확인’: 지난 열흘 안의 가장 최근 경주일에서 서울(없으면 부경) 1경주를 받아 본다
async function check() {
  if (!training.hasKey()) return { ok: false, message: '공공데이터포털 인증키를 먼저 저장해 주세요.' };
  for (let i = 0; i < 10; i++) for (const venue of ['서울', '부경']) {
    const date = kstDate(new Date(Date.now() - i * 86400e3)), wd = kst(new Date(Date.now() - i * 86400e3)).wd;
    if (![5, 6, 0].includes(wd) && i > 3) continue;
    const r = await fetchRace({ date, venue, no: 1 });
    if (!r) continue;
    const n = Object.keys(r.odds.WIN).length, l = Object.keys(POOLS).map(p => `${POOLS[p].name} ${Object.keys(r.odds[p] || {}).length}/${want(p, n)}`);
    const full = Object.keys(POOLS).every(p => Object.keys(r.odds[p] || {}).length >= want(p, n) * 0.9);
    return { ok: full, message: `${date} ${venue} 1경주 ${n}두 배당을 받았습니다${full ? '' : ' — 일부 승식이 비어 있습니다'}.\n${l.join(' · ')}\n발매 중 배당이 얼마나 자주 바뀌는지는 경주일에 “서울 1경주 베팅”이라고 두세 번 보내 보면 알 수 있습니다.` };
  }
  return { ok: false, message: '최근 열흘의 배당 자료가 없습니다. 공공데이터포털 마이페이지에서 활용신청 상태를 확인해 주세요.' };
}

module.exports = { fetchRace, results, parseResults, read, rowOf, parseCombos, check, callsToday, MEET, NAME };
