'use strict';
// 경마 예상: 말혈통정보(studbook.kra.co.kr)의 출전마분석정보를 비서용 크롬으로 모으고,
// 주인이 만든 출마표 예상기(HTML)에 그대로 넣어 돌린 결과를 보여 준다. 모형 계산은 예상기 페이지가 한다.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const browser = require('./browser');
const kra = require('./kra-login');
const training = require('./training');
const engine = require('./race-engine');
const config = require('../config');
const { dataPath, readJson, writeJson, kst, kstDate, p2, WD, sleep, log, note, clip, fmtKst } = require('../core');

const DIR = '/html/live/race_blood/';
const base = () => String((config.get().endpoints || {}).studbook || 'https://studbook.kra.co.kr').replace(/\/$/, '');
const MEET_CODE = { 서울: '1', 부경: '3', 부산: '3', 영천: '3', 제주: '2' };
const HDR = /^\s*\*?\s*(\S+)\s+(\d{4}-\d{2}-\d{2})\s*\((.)\)\s*(\d+)\s*경주(.*)$/;
const HDR_M = /^\s*\*?\s*\S+\s+\d{4}-\d{2}-\d{2}\s*\(.\)\s*\d+\s*경주/m;
const TITLE = /^\s*출전마\s*분석\s*정보\s*내역\s*$/;
const FOOTER = /(개인정보\s*처리\s*방침|이메일\s*무단\s*수집|copyright|all\s+rights\s+reserved|사업자\s*등록\s*번호|ⓒ|©)/i;
const NONE = /(조회된\s*(자료|데이터|내역)[가이]?\s*없|자료가\s*없습니다|해당\s*경주[가이]?\s*없)/;
const PACE = () => +((config.get().endpoints || {}).studbookPaceMs ?? 900);
const CIRC = '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳';
const circ = n => CIRC[n - 1] || `(${n})`;

const dirOf = name => { const d = dataPath(name); fs.mkdirSync(d, { recursive: true }); return d; };
const STORE = () => path.join(dirOf('races'), 'forecast.json');

class LoginNeeded extends Error { constructor(why = '', none = false) { super(why || '말혈통정보 로그인이 필요합니다'); this.why = why; this.none = none; } }

// ── 날짜: 오늘(또는 from)부터 다가오는 일요일(또는 to)까지, 한국 시간
const dayMs = s => Date.parse(`${s}T00:00:00+09:00`);
const dstr = ms => { const k = kst(new Date(ms)); return `${k.y}-${p2(k.m)}-${p2(k.d)}`; };
function weekDays(from, to) {
  const start = from ? dayMs(from) : dayMs(kstDate());
  if (isNaN(start)) throw new Error('from 은 YYYY-MM-DD');
  const end = to ? dayMs(to) : start + ((7 - kst(new Date(start)).wd) % 7) * 86400e3;
  const out = [];
  for (let t = start; t <= end && out.length < 14; t += 86400e3) out.push(dstr(t));
  return out;
}
const wdOf = d => WD[kst(new Date(dayMs(d))).wd];

// 출전마분석정보 목록 페이지에서 경주일·경마장·경주 번호를 읽는다(없으면 1경주부터 차례로 확인)
function parseList(html) {
  const map = new Map();
  for (const u of String(html).match(/[^"'<>\s]*rc_ilja=[^"'<>\s]*/g) || []) {
    const q = new URLSearchParams(u.replace(/&amp;/g, '&').split('?').pop());
    const raw = q.get('rc_ilja') || '';
    const d = raw.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
    const meet = q.get('meet') || '';
    const no = +q.get('rc_race');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !meet) continue;
    const k = `${d}|${meet}`;
    if (!map.has(k)) map.set(k, { date: d, meet, raw, races: new Set() });
    if (no > 0 && no <= 30) map.get(k).races.add(no);
  }
  return map;
}

// 올라와 있는 경주일들(날짜 순) → [{ date, meet: '1' 서울 · '3' 부경·영천 · '2' 제주, races: Set(경주 번호) }] — 베팅 조합(bets.js)에서 씀
async function listDays() {
  await browser.gotoTrusted(`${base()}${DIR}s_rc_program_list.jsp`);
  return [...parseList(await browser.evalTrusted('document.documentElement.outerHTML')).values()].sort((a, b) => a.date.localeCompare(b.date) || a.meet.localeCompare(b.meet));
}

// 화면 글에서 「출전마 분석정보 내역」부터 아래 안내문 앞까지만 남긴다(붙여 넣던 모양 그대로)
function trimBody(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  let s = lines.findIndex(l => TITLE.test(l));
  if (s < 0) s = lines.findIndex(l => HDR.test(l));
  if (s < 0) return null;
  let e = lines.length;
  for (let i = s + 1; i < lines.length; i++) if (FOOTER.test(lines[i])) { e = i; break; }
  return lines.slice(s, e).join('\n').replace(/\s+$/, '');
}

async function fetchRace(date, meet, no, raw) {
  const url = `${base()}${DIR}s_rc_program3.jsp?rc_ilja=${encodeURIComponent(raw || date)}&rc_race=${no}&meet=${meet}`;
  let at = await browser.gotoTrusted(url);
  if (/\/sso\/|login/i.test(at)) {   // 로그인 화면으로 넘겨지면 저장된 아이디·비밀번호로 자동 로그인하고 다시 연다(kra-login.js)
    const r = await kra.login(url, at);
    if (!r.ok) throw new LoginNeeded(r.why, r.none);
    at = r.url;
  }
  // 글이 그려질 때까지(AJAX 포함) 기다린다. 경주 머리줄이 없고 글이 1.2초 넘게 그대로면 그 경주는 없는 것으로 본다.
  let text = '', last = -1, still = 0;
  for (let i = 0; i < 40; i++) {
    text = String(await browser.evalTrusted('document.body ? document.body.innerText : ""'));
    const has = HDR_M.test(text);
    if (!has && NONE.test(text)) return { none: true };
    still = text.length === last ? still + 1 : 0;
    last = text.length;
    if (has && /최근\s*10\s*회/.test(text) && still >= 1) break;
    if (!has && still >= 4 && i >= 6) break;
    await sleep(300);
  }
  if (!HDR_M.test(text)) {
    const pw = await browser.evalTrusted('!!document.querySelector("input[type=password]")').catch(() => false);
    if (pw || /로그인/.test(text.slice(0, 2000)) && /비밀번호/.test(text)) throw new LoginNeeded();
    return { none: true };
  }
  const body = trimBody(text);
  const h = body && body.split('\n').map(l => l.match(HDR)).find(Boolean);
  if (!h || h[2] !== date || +h[4] !== no) return { none: true };
  return { date, meet, no, venue: h[1], header: h[0].trim().replace(/^\*\s*/, ''), body };
}

// 경주 지정 읽기: '서울 1경주', '12/12 부경 5R', '서울 1·3경주' → { venue, date, nos }
function parseSpec(q) {
  const s = String(q || '');
  const v = (s.match(/서울|부경|부산|영천|제주/) || [])[0];
  let date = null, rest = s, m;
  if ((m = s.match(/(20\d{2})[-./](\d{1,2})[-./](\d{1,2})/))) { date = `${m[1]}-${p2(+m[2])}-${p2(+m[3])}`; rest = s.replace(m[0], ' '); }
  else if ((m = s.match(/(\d{1,2})\s*(?:\/|월)\s*(\d{1,2})\s*일?/))) {
    const k = kst(new Date());
    let y = k.y;
    if (dayMs(`${y}-${p2(+m[1])}-${p2(+m[2])}`) < dayMs(kstDate()) - 180 * 86400e3) y++;
    date = `${y}-${p2(+m[1])}-${p2(+m[2])}`;
    rest = s.replace(m[0], ' ');
  }
  const nos = [...new Set([...rest.matchAll(/\d{1,2}/g)].map(x => +x[0]).filter(n => n >= 1 && n <= 20))];
  return { q: s.trim(), venue: v === '부산' ? '부경' : v || null, date, nos };
}
const specLabel = sp => `${sp.date ? sp.date.slice(5).replace('-', '/') + ' ' : ''}${sp.venue || ''} ${compress(sp.nos)}경주`.trim();

async function collect({ from, to, meets, only } = {}) {
  const specs = only && only.length ? only.map(sp => ({ ...sp, found: null })) : null;
  if (specs) {
    const dates = specs.map(sp => sp.date).filter(Boolean).sort();
    if (dates.length === specs.length) { from = from || dates[0]; to = to || dates[dates.length - 1]; }
    if (specs.every(sp => sp.venue)) meets = [...new Set(specs.map(sp => sp.venue))];
  }
  const days = weekDays(from, to);
  const codes = [...new Set((meets && meets.length ? meets : ['서울', '부경']).map(m => MEET_CODE[String(m).trim()] || String(m).trim()).filter(x => /^\d$/.test(x)))];
  // 이 날·경마장에서 모을 경주 번호(지정이 없으면 null = 모두). 날짜 없는 지정은 그 경마장의 가장 가까운 경주일 하나만
  const wantNos = (date, meet) => {
    if (!specs) return null;
    const nos = new Set();
    for (const sp of specs) {
      if (sp.venue && MEET_CODE[sp.venue] !== meet) continue;
      if (sp.date ? sp.date !== date : sp.found && sp.found !== `${date}|${meet}`) continue;
      sp.nos.forEach(n => nos.add(n));
    }
    return nos;
  };
  const mark = (date, meet, no) => { if (specs) for (const sp of specs) if (!sp.date && !sp.found && (!sp.venue || MEET_CODE[sp.venue] === meet) && sp.nos.includes(no)) sp.found = `${date}|${meet}`; };
  let listed = new Map();
  try {
    await browser.gotoTrusted(`${base()}${DIR}s_rc_program_list.jsp`);
    listed = parseList(await browser.evalTrusted('document.documentElement.outerHTML'));
  } catch (e) { log('출전마분석정보 목록 읽기 실패', e.message); }
  const got = [];
  try {
    for (const date of days) {
      for (const meet of codes) {
        const entry = listed.get(`${date}|${meet}`);
        const want = wantNos(date, meet);
        if (want && !want.size) continue;
        if (want) {
          // 지정한 경주만: 목록에 있으면 그 안에서, 목록이 없으면 바로 열어 본다
          if (entry && entry.races.size && ![...want].some(n => entry.races.has(n))) continue;
          for (const no of [...want].sort((a, b) => a - b)) {
            if (entry && entry.races.size && !entry.races.has(no)) continue;
            const r = await fetchRace(date, meet, no, entry && entry.raw);
            await sleep(PACE());
            if (!r.none) { got.push(r); mark(date, meet, no); }
          }
          continue;
        }
        if (entry && entry.races.size) {
          for (const no of [...entry.races].sort((a, b) => a - b)) {
            const r = await fetchRace(date, meet, no, entry.raw);
            if (!r.none) got.push(r);
            await sleep(PACE());
          }
          continue;
        }
        let found = 0, miss = 0;
        for (let no = 1; no <= 20; no++) {
          const r = await fetchRace(date, meet, no, entry && entry.raw);
          await sleep(PACE());
          if (r.none) { miss++; if (miss >= 2) break; continue; }
          miss = 0; found++; got.push(r);
        }
      }
    }
  } catch (e) {
    if (e instanceof LoginNeeded) throw new Error(`말혈통정보 사이트가 로그인을 요구합니다. ${!e.why || e.none ? `${kra.SETUP_HINT}(또는 집 PC의 비서용 크롬에서 studbook.kra.co.kr 에 직접 로그인해 두면 다시 모을 수 있습니다).` : e.why}`);
    throw e;
  }
  if (!got.length) return { files: [], races: [], days, text: specs ? `${days[0]}~${days[days.length - 1]} 기간에 ${specs.map(specLabel).join(', ')} 출전마분석정보가 없습니다(경주일·번호를 확인해 주세요. 보통 경주 2~3일 전에 올라옵니다).` : `${days[0]}~${days[days.length - 1]} 기간에 올라온 출전마분석정보가 없습니다(보통 경주 2~3일 전에 올라옵니다).` };
  // 경주일·경마장별 파일(수집기와 같은 모양: 구분줄 + 본문)
  const groups = new Map();
  for (const r of got) {
    const k = `${r.date}|${r.venue}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const files = [];
  for (const [k, rs] of groups) {
    const [date, venue] = k.split('|');
    rs.sort((a, b) => a.no - b.no);
    const txt = rs.map(r => `==================== ${date} (${wdOf(date)}) ${venue} ${r.no}경주 ====================\n${r.body}`).join('\n\n') + '\n';
    // 일부 경주만 모았으면 이름에 번호를 붙여, 하루 전체를 모은 파일을 덮지 않게
    const name = `${date.replace(/-/g, '')}_${venue}${specs ? '_' + compress(rs.map(r => r.no)).replace(/·/g, ',') + 'R' : ''}_출전마분석정보.txt`;
    fs.writeFileSync(path.join(dirOf('races'), name), txt.replace(/\n/g, '\r\n'));
    files.push({ name, date, venue, races: rs.map(r => r.no) });
  }
  files.sort((a, b) => (a.date + a.venue).localeCompare(b.date + b.venue, 'ko'));
  note('경마', `출전마분석정보 ${got.length}경주 모음(${files.map(f => f.name).join(', ')})`);
  const text = `출전마분석정보 ${got.length}경주를 모았습니다.\n` + files.map(f => `• ${f.date}(${wdOf(f.date)}) ${f.venue} ${f.races.length}경주 (${compress(f.races)}R) — ${f.name}`).join('\n');
  return { files, races: got.map(r => ({ date: r.date, venue: r.venue, no: r.no, header: r.header })), days, text };
}
function compress(a) {
  const out = [];
  for (let i = 0; i < a.length; i++) {
    let j = i;
    while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
    out.push(i === j ? `${a[i]}` : `${a[i]}~${a[j]}`);
    i = j;
  }
  return out.join('·');
}

// ── 주인의 예상기 파일(HTML): 같은 예상기의 여러 판이 있으면 가장 새 판만 쓴다
function verKey(name) {
  const v = (name.match(/v(\d+(?:\.\d+)*)/i) || [])[1];
  const d = (name.match(/(20\d{6})/) || [])[1] || '';
  return { v: v ? v.split('.').map(Number) : [], d };
}
function newer(a, b) {
  const x = verKey(a.name), y = verKey(b.name);
  for (let i = 0; i < Math.max(x.v.length, y.v.length); i++) {
    const p = x.v[i] || 0, q = y.v[i] || 0;
    if (p !== q) return p > q;
  }
  if (x.d !== y.d) return x.d > y.d;
  return a.mtime > b.mtime;
}
const family = n => n.replace(/\.html?$/i, '').replace(/[_\s-]*v\d+(\.\d+)*/ig, '').replace(/[_\s-]*20\d{6}/g, '').replace(/\s*\(\d+\)$/, '').trim();
function allModels() {
  const dir = dirOf('models');
  return fs.readdirSync(dir).filter(f => /\.html?$/i.test(f)).map(f => {
    const st = fs.statSync(path.join(dir, f));
    return { name: f, path: path.join(dir, f), size: st.size, mtime: st.mtimeMs };
  });
}
function models() {
  const best = new Map();
  for (const f of allModels()) {
    const k = engine.is(f) ? engine.NAME : family(f.name);   // ‘경주예측’은 판마다 이름 뒤가 바뀌므로 한 식구로 본다
    if (!best.has(k) || newer(f, best.get(k))) best.set(k, f);
  }
  return [...best.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
function saveModel(name, buf) {
  const base = path.basename(String(name)).replace(/[\\/:*?"<>|]+/g, '_');
  if (!/\.html?$/i.test(base)) throw new Error('예상기는 .html 파일이어야 합니다');
  if (buf.length > 40 * 1024 * 1024) throw new Error('파일이 너무 큽니다(40MB 이하)');
  fs.writeFileSync(path.join(dirOf('models'), base), buf);
  note('경마', `예상기 파일 저장: ${base}`);
  return base;
}
function removeModel(name) {
  const f = path.join(dirOf('models'), path.basename(String(name)));
  if (fs.existsSync(f)) fs.unlinkSync(f);
}

// 예상기 페이지에 출마표를 넣고 예상하기를 누른다
const FILL = `(text) => {
  const tas = [...document.querySelectorAll('textarea')];
  const src = document.getElementById('src') || tas.sort((a, b) => (b.offsetWidth * b.offsetHeight) - (a.offsetWidth * a.offsetHeight))[0];
  if (!src) return { err: '출마표를 넣을 칸을 찾지 못했습니다' };
  src.value = text;
  src.dispatchEvent(new Event('input', { bubbles: true }));
  src.dispatchEvent(new Event('change', { bubbles: true }));
  const btn = document.getElementById('run') || [...document.querySelectorAll('button,input[type=button],input[type=submit]')].find(b => /예상/.test(b.innerText || b.value || ''));
  if (!btn) return { err: '예상하기 단추를 찾지 못했습니다' };
  btn.click();
  return { ok: true };
}`;
const COUNT = `document.querySelectorAll('#races section.race, #races > section, section.race').length`;
// 결과 읽기: 요약표·경주별 제목·표·글줄. 페이지의 ‘결과 복사’ 글도 가로채 읽는다(클립보드는 건드리지 않음).
const EXTRACT = `(async () => {
  const clean = s => String(s || '').replace(/[ \\t\\u00a0]+/g, ' ').replace(/\\s*\\n\\s*/g, ' / ').trim();
  const tab = t => [...t.rows].map(r => [...r.cells].map(c => clean(c.innerText))).filter(r => r.some(Boolean));
  const ovEl = document.querySelector('#overview table') || null;
  const secs = [...document.querySelectorAll('#races section.race, #races > section, section.race')].filter((s, i, a) => a.indexOf(s) === i);
  const races = secs.map(sec => {
    const h = sec.querySelector('.rmeta, h2, h3, header');
    const lines = String(sec.innerText || '').split('\\n').map(x => x.replace(/[ \\t\\u00a0]+/g, ' ').trim()).filter(Boolean);
    return { title: clean(h ? h.innerText : lines[0] || '').slice(0, 240), tables: [...sec.querySelectorAll('table')].map(tab).filter(t => t.length > 1).slice(0, 8), lines: lines.slice(0, 400) };
  });
  let copy = null;
  const btn = [...document.querySelectorAll('button, input[type=button]')].find(b => /결과\\s*복사|요약\\s*복사/.test(b.innerText || b.value || ''));
  if (btn) {
    window.__gnCopied = null;
    try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__gnCopied = String(t); }, write: async () => {} } }); } catch (e) {}
    const ex = document.execCommand.bind(document);
    document.execCommand = (cmd, ...a) => { if (String(cmd).toLowerCase() === 'copy') { const el = document.activeElement; window.__gnCopied = el && 'value' in el && el.value ? el.value : String(getSelection()); return true; } return ex(cmd, ...a); };
    btn.click();
    for (let i = 0; i < 20 && window.__gnCopied == null; i++) await new Promise(r => setTimeout(r, 100));
    copy = window.__gnCopied;
  }
  return { title: document.title, overview: ovEl ? tab(ovEl) : null, races, copy };
})()`;

async function runModel(m, text) {
  if (engine.is(m)) return engine.run(m, text);
  await browser.gotoTrusted(pathToFileURL(m.path).href);
  const r = await browser.evalTrusted(`(${FILL})(${JSON.stringify(text)})`, 60000);
  if (r && r.err) throw new Error(`${m.name}: ${r.err}`);
  let n = 0, same = 0;
  for (let i = 0; i < 120; i++) {
    await sleep(500);
    const c = await browser.evalTrusted(COUNT);
    if (c > 0 && c === n) { if (++same >= 2) break; } else same = 0;
    n = c;
  }
  if (!n) throw new Error(`${m.name}: 예상 결과가 나오지 않았습니다(출마표 형식을 확인해 주세요)`);
  const out = await browser.evalTrusted(EXTRACT, 60000);
  return { model: m.name, ...out };
}

// 예상기 엔진(KRA)으로 서울 출전마·지난 경주일을 읽는다 — 조교표 채우기용(예상기 코드는 브라우저 안에서만 돈다)
const RUNNERS = `(text) => {
  if (typeof KRA === 'undefined' || !KRA || typeof KRA.analyzeText !== 'function') return null;
  const out = [];
  for (const r of KRA.analyzeText(text, { model: 'S4T' }) || []) {
    if (!r || r.error || !r.race || r.race.meet !== '서울') continue;
    out.push({ date: r.race.date, run: (r.run || []).map(h => ({ name: h.name, no: h.no, runs: (h.runs || []).map(x => x.day).filter(x => typeof x === 'number') })) });
  }
  return out;
}`;
async function readRunners(m, text) {
  await browser.gotoTrusted(pathToFileURL(m.path).href);
  return browser.evalTrusted(`(${RUNNERS})(${JSON.stringify(text)})`, 60000);
}
// 최신 조교를 넣은 예상기 사본 만들기 → { paths: {예상기 이름: 사본}, note }. 실패해도 예상은 그대로 한다
async function withTraining(text, ms) {
  try { return await training.prepare(text, ms, { runners: m => readRunners(m, text) }); }
  catch (e) { log('조교 넣기 실패', e.message); return { paths: {}, note: `조교: 최신 조교를 넣지 못해 예상기에 들어 있는 조교표로 계산했습니다 — ${e.message}` }; }
}

function readCollected(files) {
  return files.map(f => fs.readFileSync(path.join(dirOf('races'), f.name), 'utf8').replace(/\r\n/g, '\n')).join('\n\n');
}

// 짧은 요약: 경주 제목 + 5두·복병·판단 줄
const KEY = /(5두|복병|관망|유력|검토|축마|C\s*순위|시장)/;
function brief(r) {
  const keys = r.lines.filter(l => KEY.test(l) && /[①-⑳]/.test(l)).slice(0, 4);
  return [r.title, ...keys.map(l => '  ' + clip(l, 160))].join('\n');
}

// 경주가 지정과 맞는지(예상기 결과의 경주 제목·첫 줄로)
function raceMatches(race, sp) {
  const t = race.title + ' ' + (race.lines[0] || '');
  if (sp.venue && !t.includes(sp.venue)) return false;
  if (sp.nos.length && !sp.nos.some(n => new RegExp(`(^|[^0-9])${n}\\s*(R|경주)`).test(t))) return false;
  if (sp.date) {
    const [, mm, dd] = sp.date.split('-').map(Number);
    if (!new RegExp(`(^|[^0-9])0?${mm}[/.-]0?${dd}([^0-9]|$)|-${p2(mm)}-${p2(dd)}`).test(t)) return false;
  }
  return true;
}
const raceKey = race => {
  const t = race.title + ' ' + (race.lines[0] || '');
  const d = (t.match(/(\d{4}-\d{2}-\d{2})|(\d{1,2})[/.](\d{1,2})/) || [])[0] || '';
  return `${d.replace(/^\d{4}-/, '').replace(/[/.]/, '-')}|${(t.match(/서울|부경|영천|제주/) || [''])[0]}|${(t.match(/(\d{1,2})\s*(R|경주)/) || [])[1] || ''}`;
};
// 지정한 경주만 남긴다. 결과 복사 글은 모든 경주를 담고 있을 수 있어 뺀다
function filterResults(results, specs) {
  return results.map(r => {
    if (r.error) return r;
    const races = (r.races || []).filter(race => specs.some(sp => raceMatches(race, sp)));
    const overview = r.overview && r.overview.length > 1 ? [r.overview[0], ...r.overview.slice(1).filter(row => specs.some(sp => sp.nos.some(n => new RegExp(`(^|[^0-9])${n}\\s*(R|경주)?($|[^0-9])`).test(row.join(' ')))))] : r.overview;
    return { ...r, races, overview: overview && overview.length > 1 ? overview : null, copy: null };
  });
}
// 일부 경주 결과를 지난 예상에 합친다(이번 주 전체 예상을 덮지 않게)
function mergeStore(saved, files, races, results, trn) {
  if (!saved || !saved.results || Date.now() - (saved.made || 0) > 7 * 86400e3) return { made: Date.now(), files, races, results, trn };
  for (const r of results) {
    if (r.error) continue;
    const old = saved.results.find(x => x.model === r.model && !x.error);
    if (!old) { saved.results.push(r); continue; }
    for (const race of r.races) {
      const i = old.races.findIndex(x => raceKey(x) === raceKey(race));
      if (i >= 0) old.races[i] = race; else old.races.push(race);
    }
  }
  saved.files = [...(saved.files || []), ...files.filter(f => !(saved.files || []).some(g => g.name === f.name))];
  saved.races = [...(saved.races || []), ...races];
  saved.made = Date.now();
  if (trn) saved.trn = trn;
  return saved;
}

async function forecast({ from, to, meets, use_saved = false, race } = {}) {
  const ms = models();
  if (!ms.length) throw new Error('예상기 파일이 없습니다. 출마표 예상 HTML 파일을 텔레그램으로 비서에게 보내거나, 설정 화면 ⑧에서 넣어 주세요.');
  const asked = (Array.isArray(race) ? race : race ? [race] : []).map(String).filter(x => x.trim());
  const specs = asked.map(parseSpec);
  const bad = specs.find(sp => !sp.nos.length);
  if (bad) throw new Error(`‘${bad.q}’에서 경주 번호를 찾지 못했습니다. 예: ‘서울 1경주’, ‘12/12 부경 5R’`);
  const saved = readJson(STORE(), null);
  // 경주를 지정했고 지난 예상에 그 경주가 있으면 다시 모으지 않고 그 결과만
  if (specs.length && use_saved && saved && saved.results) {
    const hit = filterResults(saved.results, specs);
    if (hit.some(r => !r.error && r.races.length)) return { text: '저장해 둔 예상에서 골랐습니다.', files: saved.files || [], results: hit, only: specs.map(specLabel), trn: saved.trn || '' };
  }
  let col;
  if (!specs.length && use_saved && saved && saved.files && saved.files.length) col = { files: saved.files, text: '저장해 둔 출전마분석정보를 썼습니다.', races: saved.races || [] };
  else col = await collect({ from, to, meets, only: specs.length ? specs : null });
  if (!col.files.length) return { text: col.text, files: [], results: [] };
  const text = readCollected(col.files);
  const trn = await withTraining(text, ms);   // 서울 경주: 예상기 조교표에 없는 날의 최신 조교를 채운 사본으로 계산
  const results = [];
  for (const m of ms) {
    const use = trn.paths[m.name] ? { ...m, path: trn.paths[m.name] } : m;
    try { const r = await runModel(use, text); if (use !== m) r.trnFile = use.path; results.push(r); }
    catch (e) { results.push({ model: m.name, error: e.message }); }
  }
  // 지정한 경주만 넣어 돌렸으니 결과도 그 경주뿐 — 지난 이번 주 예상에 합쳐 둔다
  if (specs.length) writeJson(STORE(), mergeStore(saved, col.files, col.races, results, trn.note));
  else writeJson(STORE(), { made: Date.now(), files: col.files, races: col.races, results, trn: trn.note });
  note('경마', `예상 ${results.filter(r => !r.error).length}개 예상기 × ${col.races.length}경주${specs.length ? ' (' + specs.map(specLabel).join(', ') + ')' : ''}`);
  return { text: col.text, files: col.files, results, only: specs.length ? specs.map(specLabel) : null, trn: trn.note };
}

function summaryText(res) {
  const out = [];
  for (const r of res.results) {
    if (r.error) { out.push(`■ ${r.model}: 오류 — ${r.error}`); continue; }
    out.push(`■ ${r.title || r.model} — ${r.races.length}경주`);
    if (r.copy) out.push(r.copy.trim());
    else if (r.overview) out.push(r.overview.map(row => row.join(' | ')).join('\n'));
    else out.push(r.races.map(brief).join('\n'));
  }
  if (res.trn) out.push(res.trn);
  return out.join('\n\n');
}

// 경주 찾기: '서울 3', '12/12 서울 3R', '부경 5경주' 등
function findRace(q) {
  const st = readJson(STORE(), null);
  if (!st || !st.results) throw new Error('먼저 이번 주 예상(race_forecast)을 돌려 주세요.');
  const s = String(q || '');
  const venue = (s.match(/서울|부경|부산|영천|제주/) || [])[0];
  const no = +((s.match(/(\d{1,2})\s*(R|경주|레이스)/i) || s.match(/(\d{1,2})\s*$/) || [])[1] || 0);
  const md = s.match(/(\d{1,2})\s*[/.월]\s*(\d{1,2})/);
  const hits = [];
  st.results.forEach(r => (r.races || []).forEach((race, i) => {
    const t = race.title + ' ' + (race.lines[0] || '');
    const okV = !venue || t.includes(venue === '부산' ? '부경' : venue);
    const okN = !no || new RegExp(`(^|[^0-9])${no}\\s*(R|경주)`).test(t);
    const okD = !md || new RegExp(`(^|[^0-9])0?${+md[1]}[/.-]0?${+md[2]}([^0-9]|$)|-${p2(+md[1])}-${p2(+md[2])}`).test(t);
    if (okV && okN && okD) hits.push({ model: r.title || r.model, i, race });
  }));
  return { st, hits };
}
function detail({ race }) {
  const { hits } = findRace(race);
  if (!hits.length) throw new Error(`‘${race}’ 경주를 찾지 못했습니다. 예: ‘서울 3경주’, ‘12/12 부경 5R’`);
  return hits.slice(0, 4).map(h => [`■ ${h.model} — ${h.race.title}`,
    ...h.race.tables.slice(0, 4).map(t => t.map(row => row.join(' | ')).join('\n')),
    h.race.tables.length ? '' : h.race.lines.slice(0, 60).join('\n')].filter(Boolean).join('\n\n')).join('\n\n────────\n\n');
}

// 시장(배당) 계산: 단승 배당 → 환급률 보정 우승 확률 → Harville 3착 내 확률
function market(win) {
  const ent = Object.entries(win || {}).map(([k, v]) => [+String(k).replace(/[^\d]/g, ''), +v]).filter(([k, v]) => k > 0 && v > 1);
  if (ent.length < 3) throw new Error('단승 배당을 3두 이상 주세요(마번: 배당)');
  const inv = ent.map(([, o]) => 1 / o), s = inv.reduce((a, b) => a + b, 0);
  const p = inv.map(x => x / s), n = p.length;
  const top3 = new Array(n).fill(0);
  for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    if (b === a) continue;
    const pab = p[a] * p[b] / (1 - p[a]);
    for (let c = 0; c < n; c++) {
      if (c === a || c === b) continue;
      const pr = pab * p[c] / (1 - p[a] - p[b]);
      top3[a] += pr; top3[b] += pr; top3[c] += pr;
    }
  }
  const rows = ent.map(([no, o], i) => ({ no, odds: o, win: p[i], top3: Math.min(1, top3[i]) })).sort((x, y) => x.odds - y.odds || x.no - y.no);
  return { rows, payout: 1 / s, five: rows.slice(0, 5).map(r => r.no) };
}

// 배당을 예상기 페이지에도 넣어 본다(경주 칸에 배당 입력이 있으면): 시장 5두·시장보정 5두 등 페이지 계산을 받는다
const ODDS_FILL = `(i, fmt) => {
  const secs = [...document.querySelectorAll('#races section.race, #races > section, section.race')].filter((s, k, a) => a.indexOf(s) === k);
  const sec = secs[i];
  if (!sec) return { err: 'no section' };
  const f = sec.querySelector('textarea[placeholder*="배당"], input[placeholder*="배당"], textarea[placeholder*="인기"], input[placeholder*="인기"], textarea.odds, input.odds');
  if (!f) return { err: 'no odds field' };
  // 여러 줄 칸이면 줄마다 '마번 배당', 한 줄 칸이면 마번 순서 배당(빠진 말이 있으면 '마번 배당' 이어 쓰기)
  f.value = f.tagName === 'TEXTAREA' ? fmt.lines : (fmt.seq || fmt.pairs);
  for (const ev of ['input', 'change', 'keyup']) f.dispatchEvent(new Event(ev, { bubbles: true }));
  const b = [...sec.querySelectorAll('button')].find(x => /계산|적용|반영|입력/.test(x.innerText || ''));
  if (b) b.click();
  return { ok: true };
}`;
async function odds({ race, win, place }) {
  const m = market(win);
  const lines = [`시장(단승 배당) — 환급률 ${(m.payout * 100).toFixed(0)}%`, '순위 | 마번 | 단승 | 우승 | 3착 내'];
  m.rows.forEach((r, i) => lines.push(`${i + 1} | ${circ(r.no)} | ${r.odds} | ${(r.win * 100).toFixed(1)}% | ${(r.top3 * 100).toFixed(1)}%`));
  lines.push(`시장 5두: ${m.five.map(circ).join(' ')}`);
  if (place && Object.keys(place).length) lines.push('연승 배당: ' + Object.entries(place).map(([k, v]) => `${circ(+k)} ${v}`).join(' · '));
  let pageOut = '';
  if (race) {
    try {
      const { st, hits } = findRace(race);
      const ent = Object.entries(win).map(([k, v]) => [+String(k).replace(/[^\d]/g, ''), +v]).filter(([k, v]) => k > 0 && v > 0).sort((a, b) => a[0] - b[0]);
      const full = ent.every(([k], i) => k === i + 1);
      const fmt = { lines: ent.map(([k, v]) => `${k} ${v}`).join('\n'), pairs: ent.map(([k, v]) => `${k} ${v}`).join(' '), seq: full ? ent.map(([, v]) => v).join(' ') : null };
      const done = new Set();
      for (const h of hits) {
        const res = st.results.find(r => (r.title || r.model) === h.model);
        if (!res || done.has(res.model)) continue;
        done.add(res.model);
        // 조교를 넣어 계산했으면 그 사본으로(같은 계산에 배당만 더함)
        const mfile = (res.trnFile && fs.existsSync(res.trnFile) && { name: res.model, path: res.trnFile }) || models().find(x => x.name === res.model) || allModels().find(x => x.name === res.model);
        if (!mfile || engine.is(mfile)) continue;   // ‘경주예측’에는 배당 칸이 없다
        await browser.gotoTrusted(pathToFileURL(mfile.path).href);
        await browser.evalTrusted(`(${FILL})(${JSON.stringify(readCollected(st.files))})`, 60000);
        for (let k = 0; k < 60 && !(await browser.evalTrusted(COUNT)); k++) await sleep(500);
        const f = await browser.evalTrusted(`(${ODDS_FILL})(${h.i}, ${JSON.stringify(fmt)})`);
        if (f && f.err) continue;
        await sleep(800);
        const got = await browser.evalTrusted(EXTRACT, 60000);
        const sec = got.races[h.i];
        if (sec) pageOut += `\n\n■ ${h.model} — ${sec.title}\n` + sec.lines.filter(l => /(시장|5두|연승|복병|C\s*단독|후보)/.test(l)).slice(0, 12).join('\n');
      }
    } catch (e) { log('예상기 배당 넣기 실패', e.message); }
  }
  return lines.join('\n') + (pageOut || (race ? '\n\n(예상기 페이지에서 이 경주의 배당 칸을 찾지 못해 시장 계산만 했습니다)' : ''));
}

module.exports = { parseSpec, raceMatches, collect, forecast, summaryText, detail, odds, market, models, allModels, saveModel, removeModel, weekDays, parseList, trimBody, family, newer, STORE, listDays, withTraining, readCollected, MEET_CODE, FILL, COUNT, _readRunners: readRunners, _runModel: runModel };
