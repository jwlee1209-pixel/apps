'use strict';
// 이퀴미터(Arioneo Equimetre) 조교 분석.
// ① 리포트(PDF·사진)를 Claude 로 읽어 값을 그대로 옮긴다(200m 구간표·요약·지난 측정 표) — 파일마다 한 번(캐시)
// ② 측정 모음(equimetre/db.json)에 쌓는다 — 예전 리포트를 한꺼번에 넣어 비교 기준으로 씀
// ③ 구간표로 45km/h 보빈도·V200·60km/h 환산 보빈도를 계산하고, 설정의 기준값(공개 저장소에는 없음)과 견준다
// ④ 말혈통정보·K-NICKS·공공데이터 조교와 묶어 비서(Claude)에게 넘기고, 비서가 쓴 판정 글로 Word 조교분석 보고서를 만든다
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const claude = require('../claude');
const config = require('../config');
const secrets = require('../secrets');
const studbook = require('./studbook');
const training = require('./training');
const knicks = require('./knicks');
const inbox = require('./inbox');
const { dataPath, readJson, writeJson, kstDate, fmtKst, log, note } = require('../core');

const DIR = (...p) => { const d = dataPath('equimetre', ...p); fs.mkdirSync(d, { recursive: true }); return d; };
const DB = () => path.join(DIR(), 'db.json');
const LAST = () => path.join(DIR(), 'last.json');
const XVER = 1;

// ── 기준값: 이퀴미터 사용자 매뉴얼의 60km/h 보빈도 유형(공개)만 기본값. 회귀식·2세마 잠정 기준은 주인 설정(config.equimetre)에만 둔다.
const PUBLIC = { sprint: 2.43, miler: 2.40, stayer: 2.35 };
const CRIT = {
  reg_a: '회귀식 기울기(45km/h → 60km/h 보빈도)', reg_b: '회귀식 절편', slope: '속도 1km/h당 보빈도 증가(가장 빠른 구간 → 60km/h)',
  vmax: '브리즈 최고속도 기준(km/h 이상)', best600: '베스트 600m 기준(초 이내)', v200: 'V200 기준(km/h 이상)', rec55: '브리즈 뒤 55% 회복 기준(초 이내)',
  sf60: '60km/h 보빈도 기준(회/초 미만)', bv_s: '종합육종가 기준(이상)', mstn: '우선 MSTN 유전자형(예: AG 또는 AG,AA)',
  sprint: '스프린터형(60km/h 보빈도 초과)', miler: '마일러형(미만)', stayer: '스테이어형(미만)', org: '보고서 작성 기관(머리글)',
};
const TEXTK = ['org', 'mstn'];
function crit() { return { ...PUBLIC, ...(config.get().equimetre || {}) }; }
function cleanCrit(b = {}) {
  const out = {};
  for (const k of Object.keys(CRIT)) {
    if (!(k in b)) continue;
    const v = b[k];
    if (k === 'org') { out.org = String(v || '').trim().slice(0, 40); continue; }
    if (k === 'mstn') {
      const g = String(v || '').toUpperCase().match(/\b(AA|AG|GA|GG)\b/g) || [];
      if (String(v || '').trim() && !g.length) throw new Error(`${CRIT.mstn} 값은 AA·AG·GG 로 적어 주세요: ${v}`);
      out.mstn = [...new Set(g.map(x => (x === 'GA' ? 'AG' : x)))].join(',');
      continue;
    }
    if (v === '' || v == null) { out[k] = null; continue; }
    const n = k === 'rec55' ? recOf(v) : +String(v).replace(/,/g, '');
    if (!isFinite(n)) throw new Error(`${CRIT[k]} 값이 숫자가 아닙니다: ${v}`);
    out[k] = n;
  }
  return out;
}

// 회복 시간: 1:45 · 1분 45초 · 2분 · 105초 · 105 → 초
function recOf(v) {
  const t = String(v ?? '').trim();
  let m;
  if ((m = t.match(/^(\d+)\s*분\s*(?:(\d+)\s*초?)?$/))) return +m[1] * 60 + (+m[2] || 0);
  if ((m = t.match(/^(\d+(?:\.\d+)?)\s*초$/))) return +m[1];
  return secs(t);
}
// ── 글 → 숫자
const num = s => { if (s == null) return null; const m = String(s).replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
function secs(s) {
  if (s == null) return null;
  const t = String(s).trim();
  if (!t || /^-+$/.test(t)) return null;
  if (!t.includes(':')) return num(t);
  const p = t.split(':').map(x => +x);
  return p.some(x => !isFinite(x)) ? null : Math.round(p.reduce((a, x) => a * 60 + x, 0) * 100) / 100;
}
const r1 = x => (x == null || !isFinite(x) ? null : Math.round(x * 10) / 10);
const r2 = x => (x == null || !isFinite(x) ? null : Math.round(x * 100) / 100);
const mmss = s => (s == null ? '' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
const t2 = s => (s == null ? '' : s.toFixed(2));
const n1 = v => (v == null || v === '' || !isFinite(v) ? '-' : Number(v).toFixed(1));   // 속도
const n2 = v => (v == null || v === '' || !isFinite(v) ? '-' : Number(v).toFixed(2));   // 보폭·보빈도
const bare = s => String(s || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, '').trim();
const enOf = s => (String(s || '').match(/\(([^)]+)\)\s*$/) || [])[1] || (/^[A-Z][A-Z\s'.-]+$/.test(String(s || '').trim()) ? String(s).trim() : '');

// 리포트 날짜는 ‘월-일-연도 시:분’(예: 11-30-2026 07:20). 파일 이름 날짜로 월·일이 바뀌었는지 맞춰 본다
function when(s, hint) {
  const t = String(s || '').trim();
  let y, mo, d, hh = '00', mi = '00', m;
  if ((m = t.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/))) [, y, mo, d, hh = '00', mi = '00'] = m;
  else if ((m = t.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/))) [, mo, d, y, hh = '00', mi = '00'] = m;
  else return '';
  const p2 = x => String(x).padStart(2, '0');
  [mo, d, hh] = [p2(mo), p2(d), p2(hh)];
  if (+mo > 12 && +d <= 12) [mo, d] = [d, mo];
  if (hint && `${y}-${mo}-${d}` !== hint && `${y}-${d}-${mo}` === hint) [mo, d] = [d, mo];
  return `${y}-${mo}-${d} ${hh}:${mi}`;
}
const hintOf = name => { const m = String(name || '').match(/(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ''; };

// ── ① 리포트 읽기(Claude)
const SUMF = {
  work_dist: 'Work Dist(m)', work_dur: 'Work Dur(mm:ss.ms 그대로)', work_spd: 'Work Spd(km/h)', work_hr: 'Work HR(bpm)', max_speed: 'Max Speed(km/h)', max_hr: 'Max HR(bpm)',
  best_200: 'Best 200 m(mm:ss.ms 그대로)', best_600: 'Best 600 m(mm:ss.ms 그대로)', to55: 'To 55 % HRmax(mm:ss.ms 그대로)', hr15: "%HR 15 min(예: '38% - 90 bpm', 없으면 빈칸)",
  sf_vmax: 'Str Freq Vmax(str/s)', sl_vmax: 'Str Lgth Vmax(m/str)',
};
const strp = d => ({ type: 'string', description: d });
const TOOL = {
  name: 'equimetre_data',
  description: '이퀴미터 리포트에 적힌 값을 글자 그대로 옮깁니다(계산·반올림하지 않음).',
  input_schema: {
    type: 'object', required: ['horse', 'datetime', 'summary'],
    properties: {
      horse: strp('리포트 맨 위 마명 그대로(예: 가온마루(GAON MARU))'),
      datetime: strp('이번 측정 날짜·시각을 YYYY-MM-DD HH:MM 으로(리포트는 월-일-연도 순서)'),
      track: strp('주로·훈련 종류·주로 상태가 적혀 있으면 그 글(없으면 빈칸)'),
      summary: { type: 'object', properties: { ...Object.fromEntries(Object.entries(SUMF).map(([k, d]) => [k, strp(d)])), max_hr_note: strp('Max HR 칸의 글(예: Maximal effort)') } },
      sectionals: {
        type: 'array', description: '위쪽 그래프 아래 구간표(Time·Speed·HR·Str L·Str F 행)의 열을 왼쪽부터 모두',
        items: { type: 'object', properties: { label: strp("첫 열은 '(29 m)'처럼 적힌 짧은 구간, 나머지는 빈칸 또는 열 위 거리 눈금"), time: strp('Time(초)'), speed: strp('Speed(km/h)'), hr: strp('HR(bpm)'), sl: strp('Str L(m)'), sf: strp('Str F(회/초)'), after_end: { type: 'boolean', description: "그래프의 'End of Effort' 점선 오른쪽(운동 뒤) 열이면 true" } } },
      },
      history: {
        type: 'array', description: "아래 'Date / Track / Training type' 표의 모든 줄(이번 측정 줄 포함)",
        items: { type: 'object', properties: { datetime: strp('YYYY-MM-DD HH:MM(리포트는 월-일-연도)'), track: strp('Track/Training type/condition 글'), ...Object.fromEntries(Object.entries(SUMF).map(([k, d]) => [k, strp(d)])) } },
      },
      notes: strp('그 밖에 눈에 띄는 글(경고·끊긴 구간 등, 없으면 빈칸)'),
    },
  },
};
const PROMPT = file => `이 파일은 아리오네오 이퀴미터(Arioneo Equimetre) 조교 측정 리포트입니다(파일 이름: ${file}). equimetre_data 도구로 값을 옮겨 주세요.
- 숫자는 화면에 적힌 글자 그대로 옮기고(단위는 빼도 됨), 시간은 '00:12.53'처럼 적힌 그대로 적습니다. 계산·반올림·추정하지 않습니다. 없거나 '-' 인 값은 빈칸.
- 날짜는 리포트에 ‘월-일-연도 시:분’ 순서로 적혀 있습니다(예: 11-30-2026 07:20 = 2026-11-30 07:20). 파일 이름 날짜와 맞춰 보고 YYYY-MM-DD HH:MM 으로 적습니다.
- 위쪽 속도·심박 그래프 아래 구간표: 열마다 한 구간입니다. 첫 열은 '(29 m)'처럼 짧은 구간, 다음 열들은 거리 눈금 2000→0 사이의 200m 구간, 'End of Effort'(0) 점선 뒤 열들은 운동 뒤 구간(after_end=true)입니다. 왼쪽부터 모든 열을 옮깁니다.
- 요약 칸(Work Dist·Work Dur·Work Spd·Work HR·Max Speed·Max HR·Best 200 m·Best 600 m·To 55 % HRmax·%HR 15 min·Str Freq Vmax·Str Lgth Vmax)은 이번 측정값만 옮깁니다. 게이지 양끝 숫자(국가 분포 범위)는 옮기지 않습니다.
- 아래 'Date / Track / Training type' 표는 지난 측정까지 모든 줄을 history 로 옮깁니다.
- 도구를 쓸 수 없으면 도구 입력과 같은 모양의 JSON 하나만 답합니다.`;
const AGAIN = '\n\n반드시 equimetre_data 도구를 한 번 불러 값을 넣어 주세요(도구를 쓸 수 없으면 같은 모양의 JSON 하나만 답하고 다른 설명은 쓰지 않습니다).';

// 리포트 값 읽기. 도구 강제(tool_choice: tool)를 받지 않는 모델이 있음
// (예: 400 'tool_choice: type "tool" and "any" are not supported for this model') → 그 모델은 기억해 두고 자동 선택으로 부름.
// 자동 선택이면 도구 대신 글로 JSON 을 줄 수 있어 그것도 읽고, 둘 다 없으면 한 번 더 부탁함.
const NO_FORCE = new Set();
const forceRefused = e => !!e && e.status === 400 && /tool_choice/i.test(String(e.message || ''));
function jsonIn(t) {
  const s = String(t || ''), a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(s.slice(a, b + 1)); } catch { return null; }
}
function valuesIn(r) {
  const bl = (r && r.content) || [];
  const tu = bl.find(b => b.type === 'tool_use' && b.name === TOOL.name);
  if (tu && tu.input && typeof tu.input === 'object') return tu.input;
  const js = jsonIn(bl.filter(b => b.type === 'text').map(b => b.text).join('\n'));
  return js && typeof js === 'object' && (js.horse || js.summary) ? js : null;
}
async function readValues(key, model, media, prompt) {
  const ask = async (text, force) => {
    const r = await claude.createMessage(key, { model, max_tokens: 16000, tools: [TOOL], ...(force ? { tool_choice: { type: 'tool', name: TOOL.name } } : {}),
      messages: [{ role: 'user', content: [media, { type: 'text', text }] }] });
    claude.addUsage(model, r.usage || {});
    return r;
  };
  if (!NO_FORCE.has(model)) {
    let r = null;
    try { r = await ask(prompt, true); } catch (e) { if (!forceRefused(e)) throw e; NO_FORCE.add(model); }
    if (r) return { values: valuesIn(r), r };
  }
  let r = await ask(prompt, false);
  let values = valuesIn(r);
  if (!values && r.stop_reason !== 'max_tokens') { r = await ask(prompt + AGAIN, false); values = valuesIn(r); }
  return { values, r };
}

async function extractFile(f) {
  const file = inbox.find(f);
  if (!file) throw new Error(`받은 파일함에서 찾지 못했습니다: ${f}`);
  const buf = fs.readFileSync(file);
  const h = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 16);
  const cf = path.join(DIR('extract'), `${h}.json`);
  const hit = readJson(cf, null);
  if (hit && hit.ver === XVER && hit.data) return { ...hit.data, file: path.basename(file) };
  const key = secrets.get('anthropicKey');
  if (!key) throw new Error('Claude API 키가 없습니다(설정 ①)');
  const c = config.get();
  if (claude.todayUsd() >= c.dailyBudgetUsd) throw new Error(`오늘 쓸 수 있는 금액($${c.dailyBudgetUsd})을 다 썼습니다`);
  const ext = path.extname(file).toLowerCase();
  const media = ext === '.pdf' ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: buf.toString('base64') } }
    : { type: 'image', source: { type: 'base64', media_type: ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg', data: buf.toString('base64') } };
  const { values, r } = await readValues(key, c.model, media, PROMPT(inbox.original(path.basename(file))));
  if (!values) {
    const said = ((r && r.content) || []).filter(b => b.type === 'text').map(b => b.text).join(' ').replace(/\s+/g, ' ').trim();
    throw new Error('리포트에서 값을 읽지 못했습니다' + (r && r.stop_reason === 'max_tokens' ? '(답이 길어 잘림)' : said ? `(모델 답: ${said.slice(0, 120)})` : ''));
  }
  const data = normalize(values, path.basename(file));
  if (!data.datetime || !data.horse) throw new Error('리포트에서 마명·측정 날짜를 읽지 못했습니다');
  writeJson(cf, { ver: XVER, at: Date.now(), data });
  return { ...data, file: path.basename(file) };
}
function sumOf(o = {}) {
  const hr15 = String(o.hr15 || '');
  return {
    work_dist: num(o.work_dist), work_dur: secs(o.work_dur), work_spd: num(o.work_spd), work_hr: num(o.work_hr), max_speed: num(o.max_speed), max_hr: num(o.max_hr),
    best_200: secs(o.best_200), best_600: secs(o.best_600), rec55: secs(o.to55), hr15_pct: /%/.test(hr15) ? num(hr15) : null,
    hr15_bpm: /bpm/i.test(hr15) ? num((hr15.match(/(\d+)\s*bpm/i) || [])[1]) : null, sf_vmax: num(o.sf_vmax), sl_vmax: num(o.sl_vmax),
  };
}
function normalize(x = {}, fileName = '') {
  const hint = hintOf(fileName);
  const sect = (x.sectionals || []).map(c => ({ label: String(c.label || ''), dist: /\((\d+)\s*m\)/i.test(c.label || '') ? +RegExp.$1 : 200,
    time: num(c.time), speed: num(c.speed), hr: num(c.hr), sl: num(c.sl), sf: num(c.sf), after: !!c.after_end })).filter(c => c.speed != null || c.time != null);
  if (sect.length >= 12 && !sect.some(c => c.after)) sect.slice(-2).forEach(c => { c.after = true; });   // 운동 뒤 400m(두 열)
  const datetime = when(x.datetime, hint);
  const history = (x.history || []).map(h => ({ datetime: when(h.datetime, ''), track: String(h.track || '').replace(/[\s/-]+/g, ' ').trim(), sum: sumOf(h) }))
    .filter(h => h.datetime && Object.values(h.sum).some(v => v != null));
  return { horse: String(x.horse || '').trim(), datetime, track: String(x.track || '').replace(/^[\s/-]+$/, '').trim(), sum: sumOf(x.summary || {}),
    maxHrNote: String((x.summary || {}).max_hr_note || ''), sect, history, notes: String(x.notes || '').trim() };
}

// ── ③ 파생 지표
const kindOf = v => (v == null ? '' : v >= 55 ? '브리즈' : v >= 45 ? '갤럽' : '캔터');
function interp(pts, x, tol = 1.5) {   // pts: [[x, y]] — x 를 사이에 둔 두 점으로 보간, 없으면 tol 안의 가까운 점
  const p = pts.filter(q => q[0] != null && q[1] != null).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < p.length - 1; i++) {
    const [x0, y0] = p[i], [x1, y1] = p[i + 1];
    if (x0 <= x && x <= x1) return x1 === x0 ? y0 : y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  const near = p.map(q => [Math.abs(q[0] - x), q[1]]).sort((a, b) => a[0] - b[0])[0];
  return near && near[0] <= tol ? near[1] : null;
}
function v200Of(pts) {   // pts: [[hr, speed]] — 심박 200 을 사이에 두면 보간, 아니면 직선(점 3개+)으로 10bpm 안에서만 늘려 잡음
  const p = pts.filter(q => q[0] != null && q[1] != null).sort((a, b) => a[0] - b[0]);
  if (p.length < 2) return null;
  const inside = interp(p, 200, 0);
  if (inside != null && p[0][0] <= 200 && 200 <= p[p.length - 1][0]) return { v: r1(inside), how: '구간 보간' };
  if (p.length < 3) return null;
  const n = p.length, mx = p.reduce((a, q) => a + q[0], 0) / n, my = p.reduce((a, q) => a + q[1], 0) / n;
  const sxx = p.reduce((a, q) => a + (q[0] - mx) ** 2, 0), sxy = p.reduce((a, q) => a + (q[0] - mx) * (q[1] - my), 0);
  if (sxx < 25 || sxy <= 0) return null;
  const b = sxy / sxx, gap = 200 < p[0][0] ? p[0][0] - 200 : 200 - p[n - 1][0];
  if (gap > 10) return { v: null, how: `심박이 ${p[0][0]}~${p[n - 1][0]}bpm 이라 200bpm 에서 멀어 계산하지 않음` };
  return { v: r1(my + b * (200 - mx)), how: `직선으로 ${gap}bpm 늘려 잡음` };
}
const typeOf = (sf, c = crit()) => (sf == null ? '' : sf > c.sprint ? '스프린터형' : sf < c.stayer ? '스테이어형' : sf < c.miler ? '마일러형' : '마일러~스프린터 경계');
function derive(s, c = crit()) {
  const sum = s.sum || {}, d = { kind: kindOf(sum.max_speed) };
  const seg = (s.sect || []).filter(x => !x.after && x.dist >= 150 && x.speed != null);
  let iMax = -1;
  seg.forEach((x, i) => { if (iMax < 0 || x.speed > seg[iMax].speed) iMax = i; });
  const up = iMax >= 0 ? seg.slice(0, iMax + 1) : [];
  const fast = iMax >= 0 ? seg[iMax] : null;
  if (fast) d.fast = { speed: fast.speed, sf: fast.sf, sl: fast.sl, hr: fast.hr };
  if (up.length) {
    const sf45 = interp(up.map(x => [x.speed, x.sf]), 45);
    if (sf45 != null) { d.sf45 = r2(sf45); d.sf45How = '가속 구간 200m 값 보간'; }
    const down = seg.slice(iMax + 1);   // 속도를 낮추는 구간의 45km/h 값(참고)
    const sf45d = interp(down.map(x => [x.speed, x.sf]), 45);
    if (sf45d != null) d.sf45down = r2(sf45d);
    const v = v200Of(up.map(x => [x.hr, x.speed]));
    if (v) { d.v200 = v.v; d.v200How = v.how; }
    // 같은 속도의 심박·보폭(측정끼리 견줄 때) — 가속 구간에서만
    const hr45 = interp(up.map(x => [x.speed, x.hr]), 45), hr50 = interp(up.map(x => [x.speed, x.hr]), 50), sl50 = interp(up.map(x => [x.speed, x.sl]), 50);
    if (hr45 != null) d.hr45 = Math.round(hr45);
    if (hr50 != null) d.hr50 = Math.round(hr50);
    if (sl50 != null) d.sl50 = r2(sl50);
  } else if (sum.max_speed != null && sum.sf_vmax != null && Math.abs(sum.max_speed - 45) <= 2.5) {
    d.sf45 = sum.sf_vmax; d.sf45How = `구간표가 없어 최고속도(${sum.max_speed}km/h) 때 값으로 대신함`;
  }
  // 60km/h 환산: ① 회귀식(45km/h 보빈도) ② 가장 빠른 구간 값에 속도차 × 증가율 — 기준값은 주인 설정에서
  const ref = fast && fast.sf != null ? fast : sum.sf_vmax != null && sum.max_speed != null ? { speed: sum.max_speed, sf: sum.sf_vmax, vmax: true } : null;
  if (c.reg_a != null && c.reg_b != null && d.sf45 != null) d.sf60reg = r2(c.reg_a * d.sf45 + c.reg_b);
  if (c.slope != null && ref && ref.speed >= 52) { d.sf60ext = r2(ref.sf + c.slope * (60 - ref.speed)); d.sf60extHow = `${ref.vmax ? '최고속도' : '가장 빠른 구간'} ${n1(ref.speed)}km/h ${n2(ref.sf)}회/초에서`; }
  d.sf60 = d.sf60ext != null ? d.sf60ext : d.sf60reg != null ? d.sf60reg : null;
  if (d.sf60 != null) { d.sl60 = r2(60 / 3.6 / d.sf60); d.type = typeOf(d.sf60, c); }
  if (sum.best_200) d.v200best = r1(200 / sum.best_200 * 3.6);
  if (sum.best_600) d.v600best = r1(600 / sum.best_600 * 3.6);
  if (sum.max_hr && sum.work_hr) d.workHrPct = Math.round(sum.work_hr / sum.max_hr * 100);
  return d;
}
// 설정 기준과 견주기(값이 있는 기준만)
function judge(s, d, c = crit(), kn = null, q90 = null) {
  const sum = s.sum || {}, out = [];
  const brz = d.kind === '브리즈';
  if (c.vmax != null || c.best600 != null) {
    const parts = [c.vmax != null ? `최고속도 ${c.vmax}km/h 이상` : '', c.best600 != null ? `베스트 600m ${c.best600}초 이내` : ''].filter(Boolean).join(' 또는 ');
    const ok = (c.vmax != null && sum.max_speed != null && sum.max_speed >= c.vmax) || (c.best600 != null && sum.best_600 != null && sum.best_600 <= c.best600);
    out.push({ area: '스피드', item: '최고속도 · 베스트 600m', crit: `브리즈 ${parts}`, value: `${n1(sum.max_speed)}km/h · ${sum.best_600 != null ? t2(sum.best_600) + '초' : '-'}`, res: brz ? (ok ? '충족' : '미달') : '해당 없음(브리즈 아님)' });
  }
  if (c.v200 != null) out.push({ area: '심폐', item: 'V200', crit: `${c.v200}km/h 이상`, value: d.v200 != null ? `${n1(d.v200)}km/h` : '산출 못 함', res: d.v200 == null ? '판정 못 함' : d.v200 >= c.v200 ? '충족' : '미달' });
  if (c.rec55 != null) out.push({ area: '회복', item: '55% 회복', crit: `브리즈 뒤 ${mmss(c.rec55)} 이내`, value: sum.rec55 != null ? mmss(sum.rec55) : '미기록', res: !brz ? '해당 없음(브리즈 아님)' : sum.rec55 == null ? '판정 못 함' : sum.rec55 <= c.rec55 ? '충족' : '미달' });
  if (c.sf60 != null) out.push({ area: '보행', item: '60km/h 환산 보빈도', crit: `${c.sf60}회/초 미만(1,600m 이상)`, value: d.sf60 != null ? `${t2(d.sf60)}회/초` : '산출 못 함', res: d.sf60 == null ? '판정 못 함' : d.sf60 < c.sf60 ? '충족' : '미달' });
  const bvCrit = c.bv_s != null ? { v: c.bv_s, text: `${c.bv_s} 이상` } : q90 ? { v: q90.q90, text: `${q90.by}년생 ${q90.genomic ? '유전체 분석마' : '말'} ${q90.n}두 상위 10%(${q90.q90} 이상)` } : null;
  if (bvCrit) out.push({ area: '유전', item: '종합육종가', crit: bvCrit.text, value: kn && typeof kn.bv_s === 'number' ? String(r1(kn.bv_s)) : '결과 표에 없음', res: !kn || typeof kn.bv_s !== 'number' ? '판정 못 함' : kn.bv_s >= bvCrit.v ? '충족' : '미달' });
  if (c.mstn) {
    const want = String(c.mstn).split(',').filter(Boolean), g = kn && kn.mstn ? kn.mstn : '';
    out.push({ area: '유전', item: 'MSTN 유전자형', crit: `${want.join('·')} 우선`, value: g || '미확인', res: !g ? '판정 못 함' : want.includes(g) ? '충족' : '해당 없음' });
  }
  return out;
}

// ── ② 측정 모음
function db() { const x = readJson(DB(), null); return x && Array.isArray(x.sessions) ? x : { sessions: [] }; }
const sid = (name, datetime) => `${bare(name)}|${datetime}`;
function upsert(d, rec) {
  const id = sid(rec.name, rec.datetime);
  const i = d.sessions.findIndex(x => x.id === id);
  const cur = i >= 0 ? d.sessions[i] : null;
  const next = { ...(cur || {}), ...rec, id, sum: { ...((cur && cur.sum) || {}) } };
  for (const [k, v] of Object.entries(rec.sum || {})) if (v != null) next.sum[k] = v;
  if (cur && cur.sect && cur.sect.length && !(rec.sect && rec.sect.length)) next.sect = cur.sect;   // 구간표 있는 것을 지우지 않음
  next.kind = kindOf(next.sum.max_speed);
  if (i >= 0) d.sessions[i] = next; else d.sessions.push(next);
  return next;
}
// 리포트 하나(이번 측정 + 지난 측정 표)를 모음에 넣는다
function store(ex, who = {}) {
  const d = db();
  const name = bare(who.name || ex.horse), hrNo = who.hrNo || '', en = enOf(ex.horse);
  const main = upsert(d, { name, hrNo, en, datetime: ex.datetime, track: ex.track, sum: ex.sum, sect: ex.sect, file: ex.file, notes: ex.notes, src: '리포트', at: Date.now() });
  for (const h of ex.history) if (h.datetime !== ex.datetime) upsert(d, { name, hrNo, en, datetime: h.datetime, track: h.track, sum: h.sum, file: ex.file, src: '지난 측정 표', at: Date.now() });
  if (hrNo) for (const s of d.sessions) if (s.name === name && !s.hrNo) s.hrNo = hrNo;
  writeJson(DB(), d);
  return main;
}
const mstnOf = (name, hrNo) => { const k = knicks.find({ hrNo, name }); return k && k.mstn ? k.mstn : ''; };
function rankText(list, pick, better, me) {
  const v = list.filter(x => pick(x) != null);
  const mv = pick(me);
  if (mv == null || v.length < 2) return '';
  return `${v.filter(x => better(pick(x), mv)).length + 1}번째/${v.length}회`;
}
// 같은 종류(브리즈·갤럽) 측정들과의 비교표와 순위
function compare(me) {
  const all = db().sessions.filter(x => x.kind === me.kind && x.kind);
  const rows = all.slice().sort((a, b) => (b.sum.max_speed || 0) - (a.sum.max_speed || 0)).map(x => ({ ...x, mstn: mstnOf(x.name, x.hrNo), me: x.id === me.id }));
  const R = (f, hi = true) => rankText(all, f, hi ? (a, b) => a > b : (a, b) => a < b, me);
  return {
    kind: me.kind, n: all.length, horses: new Set(all.map(x => x.name)).size, rows,
    rank: { 최고속도: R(x => x.sum.max_speed), '베스트 200m': R(x => x.sum.best_200, false), '베스트 600m': R(x => x.sum.best_600, false), '55% 회복': R(x => x.sum.rec55, false),
      '15분 후 심박(%)': R(x => x.sum.hr15_pct, false), '최고속도 시 보폭': R(x => x.sum.sl_vmax) },
  };
}

// ── ④ 분석: 리포트 읽기 → 모음 → 말 찾기·말혈통정보 → K-NICKS → 공공데이터 조교 → 계산·비교 → 비서에게 넘길 자료
function lineOf(s, d) {
  const u = s.sum;
  return [`${s.datetime} ${d.kind || ''}${s.track ? `(${s.track})` : ''}`, `작업 ${u.work_dist ?? '-'}m/${u.work_dur != null ? mmss(u.work_dur) : '-'} · 작업속도 ${n1(u.work_spd)}km/h · 작업심박 ${u.work_hr ?? '-'}bpm`,
    `최고속도 ${n1(u.max_speed)}km/h · 최고심박 ${u.max_hr ?? '-'}bpm · 베스트 200m ${u.best_200 != null ? t2(u.best_200) : '-'}초 · 600m ${u.best_600 != null ? t2(u.best_600) : '-'}초`,
    `55% 회복 ${u.rec55 != null ? mmss(u.rec55) : '미기록'} · 15분 후 ${u.hr15_pct != null ? `${u.hr15_pct}%(${u.hr15_bpm ?? '-'}bpm)` : '미기록'} · 최고속도 시 보폭 ${n2(u.sl_vmax)}m · 보빈도 ${n2(u.sf_vmax)}회/초`].join(' · ');
}
function derivedText(d, c = crit()) {
  const L = [];
  if (d.fast) L.push(`가장 빠른 200m 구간 ${n1(d.fast.speed)}km/h(심박 ${d.fast.hr ?? '-'}, 보폭 ${n2(d.fast.sl)}m, 보빈도 ${n2(d.fast.sf)}회/초)`);
  if (d.sf45 != null) L.push(`45km/h 보빈도 ${t2(d.sf45)}회/초(${d.sf45How})${d.sf45down != null ? ` · 속도를 낮출 때 ${t2(d.sf45down)}` : ''}`);
  if (d.v200 != null || d.v200How) L.push(`V200 ${d.v200 != null ? n1(d.v200) + 'km/h' : '산출 못 함'}(${d.v200How})`);
  const same = [d.hr45 != null ? `45km/h 심박 ${d.hr45}bpm` : '', d.hr50 != null ? `50km/h 심박 ${d.hr50}bpm` : '', d.sl50 != null ? `50km/h 보폭 ${t2(d.sl50)}m` : ''].filter(Boolean);
  if (same.length) L.push(`같은 속도 비교값: ${same.join(' · ')}`);
  const conv = [d.sf60reg != null ? `회귀식 ${t2(d.sf60reg)}` : '', d.sf60ext != null ? `${d.sf60extHow} 늘려 잡음 ${t2(d.sf60ext)}` : ''].filter(Boolean);
  if (conv.length) L.push(`60km/h 환산 보빈도: ${conv.join(' · ')} → ${t2(d.sf60)}회/초(보폭 약 ${d.sl60}m) · 매뉴얼 유형 ${d.type}`);
  else L.push(`60km/h 환산 보빈도: 계산 안 함${c.reg_a == null && c.slope == null ? '(설정에 회귀식·증가율이 없음)' : '(45km/h 값·52km/h 넘는 구간이 없음)'}`);
  return L.join('\n');
}
// 동시에 n개까지(리포트 읽기는 Claude 호출이라 몇 개씩 함께)
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } }));
  return out;
}
async function extractAll(files, onEach) {
  const ex = [], errs = [];
  let done = 0;
  await pool(files, 3, async f => {
    try { ex.push(await extractFile(f)); } catch (e) { errs.push(`${f}: ${e.message}`); }
    if (onEach) { try { await onEach(++done, files.length); } catch {} }
  });
  return { ex, errs };
}
const MEET_NO = { 서울: 1, 제주: 2, 부경: 3 };
const LAST_MAX = 12;
async function analyze({ files = [], name, hr_no } = {}, { progress } = {}) {
  if (!files.length) throw new Error('이퀴미터 리포트 파일 이름(files)이 필요합니다');
  const { ex, errs } = await extractAll(files);
  if (!ex.length) throw new Error('이퀴미터 리포트를 읽지 못했습니다 — ' + errs.join(' / '));
  // 말별로 묶는다(마명·마번을 주었으면 모두 그 말)
  const groups = new Map();
  for (const e of ex.sort((a, b) => a.datetime.localeCompare(b.datetime))) {
    const k = name || hr_no ? '(지정)' : bare(e.horse);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(e);
  }
  const keys = [...groups.keys()].sort((a, b) => groups.get(b).slice(-1)[0].datetime.localeCompare(groups.get(a).slice(-1)[0].datetime));
  const doNow = keys.slice(0, 4), later = keys.slice(4);
  const out = [], made = [];
  for (const k of doNow) {
    if (progress) { try { await progress(`${k === '(지정)' ? name || hr_no : k} 분석 자료 모으는 중…`); } catch {} }
    try {
      const A = await analyzeOne(groups.get(k), { name: k === '(지정)' ? name : '', hr_no: k === '(지정)' ? hr_no : '' });
      made.push(A);
      out.push(packText(A));
    } catch (e) { out.push(`[${k}] 분석하지 못함: ${e.message}`); }
  }
  for (const k of later) for (const e of groups.get(k)) { try { store(e, { name: bare(e.horse) }); } catch {} }
  if (later.length) out.push(`(말이 많아 ${later.join(', ')} 는 분석하지 않고 측정 모음에만 넣었습니다. 따로 분석하려면 그 말의 리포트로 다시 시키세요.)`);
  if (errs.length) out.push(`읽지 못한 파일: ${errs.join(' / ')}`);
  if (made.length) {
    const prev = (readJson(LAST(), null) || {}).list || [];
    const list = [...made, ...prev.filter(p => !made.some(m => m.horse.name === p.horse.name))].slice(0, LAST_MAX);
    writeJson(LAST(), { at: Date.now(), list });
  }
  out.push(GUIDE);
  return { text: out.join('\n\n'), list: made };
}
async function analyzeOne(ex, { name, hr_no } = {}) {
  const latest = ex[ex.length - 1];
  // 말 찾기 → 말혈통정보
  const kt = knicks.table();
  const who = await studbook.resolve({ name: name || bare(latest.horse), hr_no }, kt);
  let sb = null, sbErr = who.error || (who.candidates ? `같은 마명이 여럿입니다: ${who.candidates.map(x => `${x.name}(${x.hrNo}, ${x.born || ''}${x.sex || ''})`).join(', ')} — 마번을 알려 주세요.` : '');
  if (who.hrNo) { try { sb = await studbook.collect(who.hrNo); } catch (e) { sbErr = e.message; } }
  const horse = { name: (sb && sb.name) || bare(name || latest.horse), hrNo: who.hrNo || '', en: (sb && sb.nameEn) || enOf(latest.horse), how: who.how || '' };
  // 모음에 넣기(이번 리포트들 + 지난 측정 표)
  const mains = ex.map(e => store(e, horse));
  const me = mains[mains.length - 1];
  const c = crit(), d = derive(me, c);
  const kn = knicks.find({ hrNo: horse.hrNo, name: horse.name });
  const rank = knicks.rankOf(kn);
  const by = knicks.birthYear(kn);
  const q90 = (isFinite(by) && knicks.q90Of(by)) || knicks.q90TwoYear();   // 그 말이 태어난 해의 분석마(모르면 올해 2세) 상위 10%
  const day = me.datetime.slice(0, 10);
  const facts = sb ? studbook.facts(sb, day) : null;
  // 공공데이터 조교(측정일 전 28일) — 그 말의 경마공원으로. 인증키가 있으면 모자란 날을 받아 둔다
  const lastPark = sb && (sb.data.race || []).map(r => r.park).find(Boolean);
  const meetName = (kn && kn.meet) || (/서울|부경|부산|제주/.test(lastPark || '') ? (/서울/.test(lastPark) ? '서울' : /제주/.test(lastPark) ? '제주' : '부경') : '서울');
  const meet = MEET_NO[meetName] || 1;
  let trn = null;
  if (training.hasKey()) { try { const D = Date.parse(day + 'T00:00:00Z') / 86400000; await training.ensure(training._dstr(D - 30), training._dstr(D), meet); } catch (e) { log('이퀴미터: 조교 자료 받기 실패', e.message); } }
  try { trn = training.horseSummary(horse.name, day, 28, meet); } catch {}
  const cmp = compare(me);
  const mine = db().sessions.filter(x => x.name === horse.name).sort((a, b) => a.datetime.localeCompare(b.datetime));
  const jd = judge(me, d, c, kn, q90);
  const A = { at: Date.now(), horse, meet: meetName, me, d, crit: c, kn, rank, q90, trn, cmp, mine, judge: jd,
    sb: sb ? { data: sb.data, file: sb.file, login: sb.login, loginWhy: sb.loginWhy || '', failed: sb.failed, facts } : null, sbErr, files: ex.map(e => e.file), notes: ex.map(e => e.notes).filter(Boolean) };
  note('이퀴미터', `${horse.name} ${me.datetime} 분석 자료`);
  return A;
}
function knText(kn, rank, q90, asOf) {
  if (!kn) return '';
  const vals = Object.entries(knicks.LABEL).filter(([k]) => typeof kn[k] === 'number').map(([k, l]) => `${l} ${k === 'cd_s' ? kn[k].toFixed(3) : r1(kn[k])}`);
  const where = rank ? ` · 순위: ${rank.cohort ? `${rank.cohort.age}세(${rank.cohort.by}년생) ${rank.cohort.genomic ? '유전체 분석마' : '말'} ${rank.cohort.n.toLocaleString('ko-KR')}두 가운데 ${rank.cohort.rank}위(상위 약 ${rank.pctCohort}%), ` : ''}결과 표 ${rank.all.n.toLocaleString('ko-KR')}두 가운데 ${rank.all.rank}위(상위 약 ${rank.pctAll}%)${rank.park ? `, ${rank.meet} ${rank.park.n.toLocaleString('ko-KR')}두 가운데 ${rank.park.rank}위(상위 약 ${rank.pctPark}%)` : ''}` : '';
  return `K-NICKS(${kn.gebv === '유전체' ? '유전체 분석' : kn.gebv === '혈통' ? '혈통 기반(유전체 분석 전)' : '평가'}${kn.date ? `, 기준일 ${kn.date}` : asOf ? `, 표 기준 ${asOf}` : ''}): MSTN ${kn.mstn || '미확인'} · ${vals.join(' · ')}${where}` +
    (q90 ? ` (참고: ${q90.by}년생 ${q90.genomic ? '유전체 분석마' : '말'} ${q90.n}두 상위 10% 경계 ${q90.q90})` : '') + (kn.birth ? ` · 생년월일 ${kn.birth}` : '') + (kn.country ? ` · ${kn.country}산` : '') + (typeof kn.bv_bb !== 'number' ? ' · BayesB 세부 지수 없음' : '');
}
function packText(A) {
  const { horse, me, d, kn, trn, cmp, mine, judge: jd } = A;
  const k = knicks.status();
  const out = [`[이퀴미터 분석 자료] ${horse.name}${horse.en ? `(${horse.en})` : ''}${horse.hrNo ? ` · 마번 ${horse.hrNo}` : ''}${kn && kn.mstn ? ` · MSTN ${kn.mstn}` : ''}${A.meet ? ` · ${A.meet}` : ''}${kn && (kn.trainer || kn.part) ? ` · 소속 ${kn.trainer || ''}${kn.part ? `(${kn.part}조)` : ''}` : kn && kn.rest ? ' · 휴양마(K-NICKS 표 기준)' : ''}`];
  out.push(`이번 측정: ${lineOf(me, d)}`);
  if (me.sect && me.sect.length) out.push('200m 구간(시간초/속도/심박/보폭/보빈도): ' + me.sect.map(x => `${x.after ? '뒤 ' : ''}${x.dist < 200 ? `(${x.dist}m)` : ''}${n1(x.time)}/${n1(x.speed)}/${x.hr ?? '-'}/${n2(x.sl)}/${n2(x.sf)}`).join(' · '));
  else out.push('200m 구간표: 없음(리포트에 구간표가 없거나 읽지 못함)');
  out.push('계산: ' + derivedText(d, A.crit).replace(/\n/g, ' / '));
  if (jd.length) out.push('설정 기준 대비: ' + jd.map(j => `${j.area} ${j.item} ${j.value} → ${j.res}(${j.crit})`).join(' / '));
  else out.push('설정 기준 대비: 설정에 기준값이 없음(equimetre_settings 로 넣을 수 있음)');
  if (cmp.n >= 2) out.push(`측정 모음의 ${cmp.kind} ${cmp.n}회(${cmp.horses}두) 가운데: ` + Object.entries(cmp.rank).filter(([, v]) => v).map(([a, v]) => `${a} ${v}`).join(' · '));
  else out.push(`측정 모음에 비교할 ${d.kind || '같은 종류'} 측정이 아직 없음(예전 리포트를 equimetre_import 로 넣으면 비교됨)`);
  if (mine.length > 1) out.push('같은 말 측정 추이: ' + mine.map(s => { const x = s.sect && s.sect.length ? derive(s, A.crit) : {}; return `${s.datetime.slice(0, 10)} ${s.kind} ${n1(s.sum.max_speed)}km/h·600m ${s.sum.best_600 != null ? t2(s.sum.best_600) : '-'}·55% ${s.sum.rec55 != null ? mmss(s.sum.rec55) : '-'}·보폭 ${n2(s.sum.sl_vmax)}·보빈도 ${n2(s.sum.sf_vmax)}${x.hr45 != null ? `·45km/h 심박 ${x.hr45}` : ''}${x.sl50 != null ? `·50km/h 보폭 ${t2(x.sl50)}` : ''}`; }).join(' / '));
  if (kn) out.push(knText(kn, A.rank, A.q90, k && k.asOf));
  else out.push(`K-NICKS: ${k ? '결과 표에 이 말이 없음' : '결과 표를 아직 안 넣음(엑셀을 텔레그램으로 보내면 저장됨)'}`);
  if (A.sb) out.push('말혈통정보:\n' + studbook.brief({ ...A.sb, name: horse.name, nameEn: horse.en, hrNo: horse.hrNo }, { at: me.datetime.slice(0, 10), trn }));
  else out.push(`말혈통정보: 못 모음 — ${A.sbErr || '마번을 모름'}`);
  if (!A.sb && trn) out.push(`공공데이터 조교(${trn.from}~${trn.to}): 조교 ${trn.days}일·${trn.minutes}분·습보 ${trn.gallops}회·구보 ${trn.canters}회 · 마지막 습보 ${trn.lastGallop || '없음'}`);
  if (A.notes && A.notes.length) out.push(`리포트 메모: ${A.notes.join(' / ')}`);
  out.push(`→ 보고서: equimetre_report(horse='${horse.name}')`);
  return out.join('\n');
}
const GUIDE = `[판정 쓰는 법] 위 자료로 말마다 판정 글을 써서 equimetre_report 를 부르세요(보고서의 표와 숫자는 프로그램이 넣으니 글에는 근거 숫자만 짧게).
- 클래스(경주능력)는 브리즈(최대노력)의 스피드(최고속도·베스트 200/600m)로만 판정. 갤럽·캔터는 스피드 상한을 판정하지 말고 심폐·회복·보행만 봄.
- 심폐: V200(높을수록 같은 속도를 적은 심박으로)·작업심박·같은 속도의 심박(측정끼리). 최고심박은 개체 고유값이라 낮다고 좋은 것이 아님.
- 회복: 55% 회복 시간(짧을수록)·15분 후 심박 비율(낮을수록). 15분 값은 운동 뒤 15분 넘게 착용해야 나옴. 기준선 부근 속보가 이어지면 55% 회복이 길게 나올 수 있음.
- 보행: 보빈도는 속도에 따라 오르므로 60km/h 환산값으로 견줌(이퀴미터 매뉴얼: 2.43 초과 스프린터, 2.40 미만 마일러, 2.35 미만 스테이어). 보폭은 거리 적성과 관련, 경주능력과는 별개. 같은 속도의 보폭이 줄면 피로·통증 가능성을 살핌. 성장기 2세는 값이 움직임.
- 거리 적성: 실제 경주(거리·착순·S1F·G3F)·MSTN(GG 단거리, AG 중거리, AA 장거리)·보행·K-NICKS 거리 지수(단거리·중장거리·투턴)·혈통(부마·외조부마 자마의 국내 거리별 승률과 평균우승거리, 형제자매 성적)이 같은 방향인지 봄. 어긋나면 그렇다고 씀.
- 선대·후대 성적(프로필 ‘전체’): 부마·외조부마 자마의 연령별 승률은 성숙 시기(2세와 4세 이후), 주로별 승률은 주로 적성, 형제자매와 모계 주요 말은 모계의 힘을 보는 보조 근거. 자마 전체의 평균이라 이번 측정과 실제 경주보다 앞세우지 않고, 출전 30회 미만은 경향이라고 하지 않음. 뛴 자마가 본마뿐이면 근거로 쓰지 않음.
- 이력: 진료(특히 근골격)·휴양·조교 공백 직후 측정은 감안. 경주는 S1F·G3F·G1F 와 마체중 변화. 조교검사·출주 예정도 확인.
- 한 번 측정은 잠정 — 주로·기승자·날씨·작업 구성이 다름. 단정하지 말고 다음 측정 계획(브리즈 측정, 15분 넘게 착용 등)을 권함.
- 문체: 개조식 ‘~임·~함’. 마명 뒤에 MSTN 을 괄호로(예: 가온마루(AG)). 사람 이름은 조교사만(마주·생산자·기수 이름은 쓰지 않음).
- summary 는 종합 판정 3~6줄, sections 는 ‘클래스(경주능력)’, ‘거리 적성’, ‘혈통(선대·후대)’, ‘심폐·회복’, ‘보행’, ‘이력·건강’, ‘권고’ 순서(해당 없는 것은 빼도 됨).`;

// ── 예전 리포트 한꺼번에 넣기(비교 기준) — 말혈통정보는 들르지 않음(마번은 K-NICKS·공공데이터 조교 자료로만)
async function importFiles({ files = [] } = {}, { progress } = {}) {
  if (!files.length) throw new Error('파일 이름(files)이 필요합니다');
  const done = [];
  let shown = 0;
  const { ex, errs } = await extractAll(files, async (n, all) => {
    if (progress && all >= 6 && (n - shown >= Math.max(5, Math.ceil(all / 4)) || n === all) && n < all) { shown = n; await progress(`예전 리포트 ${n}/${all}개 읽음…`); }
  });
  for (const e of ex.sort((a, b) => a.datetime.localeCompare(b.datetime))) {
    try {
      const nm = bare(e.horse);
      const k = knicks.find({ name: nm });
      const t = k ? null : training.lookup(nm) || training.lookup(nm, 120, 3);
      const s = store(e, { name: nm, hrNo: (k && k.hrNo) || (t && t.hrNo) || '' });
      done.push(`${nm} ${s.datetime.slice(0, 10)} ${s.kind}${e.history.length > 1 ? `(+지난 측정 ${e.history.length - 1}줄)` : ''}`);
    } catch (err) { errs.push(`${e.file}: ${err.message}`); }
  }
  const all = db().sessions;
  const text = `측정 모음에 넣음 ${done.length}개: ${done.join(' / ') || '-'}${errs.length ? `\n못 넣음: ${errs.join(' / ')}` : ''}\n지금 측정 모음: ${all.length}회 · ${new Set(all.map(x => x.name)).size}두(브리즈 ${all.filter(x => x.kind === '브리즈').length}회 · 갤럽 ${all.filter(x => x.kind === '갤럽').length}회 · 캔터 ${all.filter(x => x.kind === '캔터').length}회)`;
  note('이퀴미터', `측정 모음 ${done.length}개 넣음`);
  return { text };
}

// 설정 바꾸기: set 의 키는 CRIT 이름(빈 값이면 지움)
function saveCrit(set = {}) {
  const cur = { ...(config.get().equimetre || {}) };
  for (const [k, v] of Object.entries(cleanCrit(set))) { if (v == null || v === '') delete cur[k]; else cur[k] = v; }
  config.update({ equimetre: null });
  config.update({ equimetre: cur });
  return cur;
}
function settings({ set } = {}) {
  if (set && Object.keys(set).length) saveCrit(set);
  const c = crit(), all = db().sessions, k = knicks.status();
  const lines = Object.entries(CRIT).map(([key, label]) => `- ${label}: ${c[key] == null || c[key] === '' ? '(없음)' : key === 'rec55' ? mmss(c[key]) : c[key]}`);
  return { text: `이퀴미터 기준(설정, PC에만 저장)\n${lines.join('\n')}\n측정 모음: ${all.length}회 · ${new Set(all.map(x => x.name)).size}두\nK-NICKS 결과 표: ${k ? `${k.file} ${k.n}두${k.asOf ? `(기준 ${k.asOf})` : ''} · 넣은 때 ${fmtKst(new Date(k.at)).slice(0, 10)}` : '없음'}` };
}
function status() {
  const c = config.get().equimetre || {}, all = db().sessions;
  return { crit: { ...PUBLIC, ...c }, set: Object.keys(CRIT).filter(k => c[k] != null && c[k] !== ''), sessions: all.length, horses: new Set(all.map(x => x.name)).size, knicks: knicks.status() };
}
// 마지막 분석(말 이름으로, 없으면 가장 최근)
function lastAnalysis(name) {
  const L = readJson(LAST(), null);
  const list = (L && L.list) || [];
  if (!name) return list[0] || null;
  const n = bare(name);
  return list.find(a => a.horse.name === n || bare(a.horse.en) === n || a.horse.hrNo === String(name).replace(/\D/g, '').padStart(7, '0')) || null;
}

// 말 정보만(이퀴미터 없이): 말혈통정보 + K-NICKS
async function horseInfo({ name, hr_no } = {}) {
  const who = await studbook.resolve({ name, hr_no }, knicks.table());
  if (who.candidates) throw new Error(`같은 마명이 여럿입니다: ${who.candidates.map(x => `${x.name}(${x.hrNo}, ${x.born || ''}${x.sex || ''})`).join(', ')} — 마번을 알려 주세요.`);
  if (!who.hrNo) throw new Error(who.error || '마번을 찾지 못했습니다');
  const sb = await studbook.collect(who.hrNo);
  const kn = knicks.find({ hrNo: sb.hrNo, name: sb.name });
  const k = knicks.status();
  const text = studbook.brief(sb) + '\n' + (kn ? knText(kn, knicks.rankOf(kn), null, k && k.asOf) : `K-NICKS: ${k ? '결과 표에 이 말이 없음' : '결과 표를 아직 안 넣음'}`);
  return { text, file: sb.file, name: sb.name || who.name, hrNo: sb.hrNo };
}

module.exports = { horseInfo, analyze, analyzeOne, importFiles, settings, saveCrit, status, extractFile, normalize, derive, judge, compare, store, db, crit, cleanCrit, CRIT, TEXTK, PUBLIC, when, secs, interp, v200Of, typeOf, kindOf, lastAnalysis, packText, knText, derivedText, mmss, t2, r1, bare, GUIDE, TOOL, pool };
