'use strict';
// 말혈통정보(studbook.kra.co.kr) 개별말정보 — 마번 하나로 열리는 탭들을 비서용 크롬으로 읽어 표로 정리한다.
// 마번 찾기: 주인이 준 마번 → K-NICKS 결과 표 → 받아 둔 공공데이터 조교 자료(마명·마번) → K-NICKS III 말 검색 창(로그인 없이)
//   → 말혈통정보 마명 검색(로그인 필요).
// 프로필은 탭 안의 ‘전체’ 화면을 읽는다(본마 아래에 부마·외조부마·모마·외조모마·3대모마의 성적과 후대 성적이 이어짐).
// 프로필 탭(profile.js 가 표를 정리)과 마명 검색은 마사회 로그인이 필요하다 — 로그인 화면으로 넘겨지면 설정에 저장한 아이디·비밀번호로
// 자동 로그인하고(kra-login.js) 한 번 다시 연다. 저장하지 않았으면 비서용 크롬에서 직접 로그인해 두면 된다.
const fs = require('fs');
const path = require('path');
const browser = require('./browser');
const kra = require('./kra-login');
const profile = require('./profile');
const knicks = require('./knicks');
const training = require('./training');
const config = require('../config');
const { dataPath, kstDate, fmtKst, sleep, log, note } = require('../core');

const base = () => String((config.get().endpoints || {}).studbook || 'https://studbook.kra.co.kr').replace(/\/$/, '');
const PACE = () => +((config.get().endpoints || {}).studbookPaceMs ?? 900);
const IND = '/html/info/ind/';
// [키, 탭 이름, 페이지] — 모두 ?mabun=마번 으로 열림
const TABS = [
  ['majuck', '마적사항', 's_majuck'], ['race', '경주성적', 's_race_result'], ['train', '조교내역', 's_training_list'],
  ['clinic', '진료내역', 's_clinic_list'], ['test', '조교검사', 's_training_test'], ['tame', '육성훈련', 's_tame_list'],
  ['place', '소재변동', 's_po_change'], ['bv', '육종가', 's_bv_list'], ['blood', '혈통표', 's_blood_table'],
  ['entry', '출주정보', 's_rc_program_I'], ['profile', '프로필', 's_hr_profile_all'],
];
// 종합평가(horse.js)에서만 더 읽는 탭 — collect 의 keys 에 넣을 때만
const MORE = [['age', '연령별성적', 's_rc_age_idx']];
const DIR = () => { const d = dataPath('horses'); fs.mkdirSync(d, { recursive: true }); return d; };
const H = '\u0001';   // 표 머리 칸 표시
const urlOf = (jsp, hrNo) => `${base()}${IND}${jsp}.jsp?mabun=${hrNo}`;
const padNo = s => String(s || '').replace(/\D/g, '').padStart(7, '0');
const isNo = s => /^\d{4,7}$/.test(String(s || '').trim());

// 페이지 본문과 표(칸 글자, 머리 칸은 앞에 \u0001)를 읽는다
const READ = `(() => {
  const root = document.querySelector('#contents') || document.querySelector('.contents') || document.querySelector('#content') || document.body;
  const clean = s => String(s || '').replace(/\\s+/g, ' ').trim();
  const tables = [...root.querySelectorAll('table')].map(t => [...t.rows].map(r => [...r.cells].map(c => (c.tagName === 'TH' ? '${H}' : '') + clean(c.innerText || c.textContent))));
  const pages = [...root.querySelectorAll('[class*=pag] a[href]')].map(a => a.getAttribute('href')).filter(h => h && !/^(#|javascript:)/i.test(h));
  const links = [...root.querySelectorAll('a[href*="mabun="]')].slice(0, 200).map(a => { const td = a.closest('td'), p = td && td.previousElementSibling; return { t: clean(a.innerText), h: a.href, l: p && p.tagName === 'TH' ? clean(p.innerText) : '' }; });
  return JSON.stringify({ url: location.href, title: document.title, text: String(root.innerText || '').slice(0, 80000), tables, pages, links });
})()`;

// why: 자동 로그인을 못 한 까닭, none: 아이디·비밀번호를 저장하지 않음
class LoginNeeded extends Error { constructor(why = '', none = false) { super(why || '말혈통정보 로그인이 필요합니다'); this.why = why; this.none = none; } }
const isLogin = u => kra.needsLogin(u);
// 로그인이 필요한 탭을 못 읽었을 때 덧붙일 말
const loginNote = r => (!r ? '' : r.none ? '설정 ⑬에 한국마사회 회원 아이디·비밀번호를 저장하면 자동 로그인' : `자동 로그인 못 함: ${r.why}`);

async function readPage(url, script = READ) {
  let at = await browser.gotoTrusted(url);
  for (let turn = 0; ; turn++) {
    if (!kra.inside(at)) {   // 로그인 화면이나 그리로 넘겨지는 중 — 끝까지 기다렸다가 저장된 정보로 로그인하고 다시 연다
      const r = await kra.login(url, at);
      if (!r.ok) return { login: true, url: at, why: r.why, none: !!r.none };
      at = r.url;
    }
    let r = null, err = null;
    for (let i = 0; i < 20; i++) {   // 표가 늦게 그려지는 경우를 기다림
      try { r = JSON.parse(String(await browser.evalTrusted(script))); err = null; } catch (e) { err = e; }   // 읽는 사이 화면이 넘어간 경우
      if (r && (!kra.inside(r.url) || r.tables.length || /해당 내용이 없습니다|검색결과가 없습니다/.test(r.text))) break;
      await sleep(300);
    }
    if (!r) throw err || new Error('화면을 읽지 못했습니다');
    if (kra.inside(r.url)) return r;
    if (turn) return { login: true, url: r.url, why: '로그인한 뒤에도 말혈통정보가 다시 로그인을 요구했습니다' };
    at = r.url;
  }
}

// 프로필: ‘전체’ 화면을 바로 연다. 열리지 않으면 첫 화면에서 ‘전체’ 단추를 찾아 들어가 보고, 그래도 안 되면 첫 화면(본마)만 쓴다(part)
async function readProfile(hrNo) {
  const script = profile.READ(H);
  let pg = null, err = null;
  try { pg = await readPage(urlOf('s_hr_profile_all', hrNo), script); } catch (e) { err = e; }
  if (pg && (pg.login || pg.tables.length)) return pg;
  await sleep(PACE());
  const first = await readPage(urlOf('s_hr_profile', hrNo), script);
  if (first.login) return first;
  if (!first.tables.length) { if (err) throw err; return first; }
  const to = String(await browser.evalTrusted(profile.ALL).catch(() => '') || '');
  if (kra.inside(to) && (!pg || to !== pg.url)) {
    await sleep(PACE());
    try { const p2 = await readPage(to, script); if (!p2.login && p2.tables.length) return p2; } catch (e) { err = e; }
  }
  log('프로필 ‘전체’ 화면을 못 읽어 첫 화면만 씀', hrNo, err ? err.message : '표 없음');
  return { ...first, part: true };
}

// ── 표 다루기
const norm = s => String(s || '').replace(new RegExp('^' + H), '').replace(/\s+/g, '');
const val = s => String(s || '').replace(new RegExp('^' + H), '').trim();
// want 머리 이름들이 모두 있는 표를 찾아 [{머리: 값}] 로(빈 줄·‘해당 내용이 없습니다’ 줄은 뺌)
function rowsOf(tables, want) {
  for (const t of tables || []) {
    for (let i = 0; i < Math.min(3, t.length); i++) {
      const head = t[i].map(norm);
      if (!want.every(w => head.includes(w))) continue;
      return t.slice(i + 1).filter(r => r.length === head.length && !r.every(c => c.startsWith(H)))
        .map(r => Object.fromEntries(head.map((h, j) => [h, val(r[j])])));
    }
  }
  return [];
}
// 마적사항처럼 ‘머리 칸 · 값 칸’이 번갈아 나오는 표 → {머리: 값}(같은 머리가 또 나오면 ‘줄 첫 머리/머리’)
function pairsOf(tables) {
  const out = {};
  for (const t of tables || []) for (const r of t) {
    let first = '';
    for (let j = 0; j < r.length - 1; j++) {
      if (!r[j].startsWith(H) || r[j + 1].startsWith(H)) continue;
      const k = norm(r[j]);
      if (!first) first = k;
      out[out[k] != null ? `${first}/${k}` : k] = val(r[j + 1]);
    }
  }
  return out;
}

// ── 탭별 정리
function parse(key, pg) {
  if (!pg || pg.login || pg.error) return null;
  const T = pg.tables;
  switch (key) {
    case 'majuck': return pairsOf(T);
    case 'race': return rowsOf(T, ['경주일', '순위', '기록']).map(r => ({ date: r['경주일'], no: r['경주'], name: r['경주명'], dist: r['거리'], grade: r['군'], gate: r['번호'], rank: r['순위'],
      margin: r['도착차'], runners: r['출전두수'], track: r['주로상태'], time: r['기록'], s1f: r['S1F기록'], g3f: r['G3F기록'], g1f: r['G1F기록'], prize: r['수득상금'], wt: r['부담중량'],
      body: r['마체중'], jockey: r['기수'], trainer: r['조교사'], owner: r['소유자'], park: r['공원'] }));
    case 'train': return rowsOf(T, ['훈련일자', '기승자']).map(r => ({ date: r['훈련일자'], start: r['훈련시작'], end: r['훈련종료'], min: r['시간'], rider: r['기승자'], kind: r['출전구분'], trainer: r['조교사'], swim: r['수영훈련'] }));
    case 'clinic': return rowsOf(T, ['진료일자', '질병명']).map(r => ({ date: r['진료일자'], name: r['질병명'], hosp: r['진료병원'], where: r['진료장소'] }));
    case 'test': return rowsOf(T, ['검사일', '합격여부']).map(r => ({ date: r['검사일'], kind: r['구분'], no: r['경주'], gate: r['번호'], rank: r['순위'], time: r['기록'], pass: r['합격여부'],
      wt: r['부담중량'], body: r['마체중'], track: r['주로습도'], jockey: r['기수'], trainer: r['조교사'], why: r['훈련검사사유'] }));
    case 'tame': return rowsOf(T, ['육성조련사', '종료일']).map(r => ({ who: r['육성조련사'], from: r['시작일/검사일'], to: r['종료일'], result: r['사유/결과'], where: r['육성/검사장소'] }));
    case 'place': return rowsOf(T, ['소재지', '입사일', '퇴사일']).map(r => ({ place: r['소재지'], in: r['입사일'], out: r['퇴사일'], inWhy: r['입사사유'], outWhy: r['퇴사사유'] }));
    case 'entry': return rowsOf(T, ['경주일자', '경주번호']).map(r => ({ date: r['경주일자'], no: r['경주번호'], gate: r['출전번호'], name: r['경주명'], dist: r['경주거리'], grade: r['군'], park: r['경마공원'], result: r['결과'] }));
    case 'bv': {
      const out = [];
      for (const t of T) for (const r of t) {
        const c = r.map(val);
        if (c.length === 8 && /^\d{4}\.\d{2}$/.test(c[0])) out.push({ ym: c[0], kind: c[1], sp: c[2], spAcc: c[3], lg: c[4], lgAcc: c[5], all: c[6], allAcc: c[7] });
      }
      return out;
    }
    case 'blood': {
      // 1대~4대 표가 둘(부마계열·모마계열): 첫 줄 첫 칸 = 부마/모마, 둘째 칸 = 그 부(부마의 부 / 외조부)
      const lines = T.filter(t => t.some(r => r.map(norm).join(',').startsWith('1대,2대'))).map(t => {
        const i = t.findIndex(r => r.map(norm).join(',').startsWith('1대,2대'));
        return (t[i + 1] || []).map(val);
      });
      const sib = (pg.text.split('형제마')[1] || '').split('\n').map(s => s.trim()).filter(Boolean).slice(0, 12);
      return { sire: (lines[0] || [])[0] || '', sireSire: (lines[0] || [])[1] || '', dam: (lines[1] || [])[0] || '', damSire: (lines[1] || [])[1] || '', siblings: sib };
    }
    case 'age': return rowsOf(T, ['연령', 'RI', 'SPR']).map(r => ({ age: r['연령'], year: r['연도'], n: r['출전'], w: r['1위'], p2: r['2위'], big: r['대상우승'], prize: r['수득상금'], awd: r['우승거리'],
      ri: r['RI'], cpi: r['CPI'], spr: r['SPR'], si: r['평균속도지수'], siMax: r['최대속도지수'] }));
    case 'profile': return { text: pg.text.slice(0, 6000), ...profile.parseProfile(pg, { rowsOf, pairsOf, norm, val }), ...(pg.part ? { part: true } : {}) };
    default: return null;
  }
}

// 부마·모마 마번(마적사항의 링크, 없으면 5대 혈통표 주소)과 5대 혈통표 주소
const noIn = (h, k = 'mabun') => { const m = String(h || '').match(new RegExp(`[?&]${k}=(\\d{4,8})(?!\\d)`)); return m ? padNo(m[1]) : ''; };
function idsOf(pages) {
  const L = k => ((pages[k] || {}).links || []);
  const by = label => { const x = L('majuck').find(a => norm(a.l) === label); return x ? noIn(x.h) : ''; };
  const p5 = (L('blood').find(a => /\/s_blood_simul2\.jsp/i.test(a.h)) || {}).h || '';
  return { sire: by('부마명') || noIn(p5, 'fhr_mabun'), dam: by('모마명') || noIn(p5, 'mhr_mabun'), ped5: p5 };
}

// ── 5대 혈통표(근친 및 도시지 조회): 조상 62두와 셰프드라스 표시({B}{I}{C}{S}{P}·{Q}·{R}), 도시지, 근교계수, 근친 내역
const PED = `(() => {
  const root = document.querySelector('#contents') || document.querySelector('.contents') || document.querySelector('#content') || document.body;
  const clean = s => String(s || '').replace(/\\s+/g, ' ').trim();
  const ts = [...root.querySelectorAll('table')];
  const pt = ts.find(t => t.rows.length > 16 && /5\\s*대/.test(t.rows[0].innerText || ''));
  const rows = pt ? [...pt.rows].slice(1).map(r => [...r.cells].map(c => { const a = c.querySelector('a[href*="s_majuck"]'), f = c.querySelector('font'); return { t: clean(a ? a.innerText : c.innerText), m: a && f ? clean(f.innerText) : '', rs: c.rowSpan || 1, x: !!(a && a.classList.contains('em2')) }; })) : [];
  const tables = ts.filter(t => t !== pt).map(t => [...t.rows].map(r => [...r.cells].map(c => (c.tagName === 'TH' ? '${H}' : '') + clean(c.innerText || c.textContent))));
  return JSON.stringify({ url: location.href, text: String(root.innerText || '').slice(0, 20000), rows, tables });
})()`;
const numIn = (t, re) => { const m = String(t || '').match(re); return m ? +m[1] : null; };
function parsePedigree(pg) {
  const G = [null, [], [], [], [], []], span = { 16: 1, 8: 2, 4: 3, 2: 4 };
  for (const r of pg.rows || []) {
    let last = false;
    for (const c of r) {
      if (span[c.rs]) { G[span[c.rs]].push(c); continue; }
      if (!last) { G[5].push(c); last = true; }       // 줄 끝의 family 번호·상세 단추 칸은 뺀다
    }
  }
  const ok = [2, 4, 8, 16, 32].every((n, i) => G[i + 1].length === n);
  const one = c => ({ name: c.t, mark: c.m.replace(/[{}\s]/g, ''), inbred: c.x });
  const dp = (pg.tables || []).find(t => t.length > 1 && t[0].map(norm).join(',').endsWith('B,I,C,S,P'));
  const v = dp ? dp[1].map(val).slice(-5) : [];
  const cross = [];
  for (const t of pg.tables || []) for (const r of t) for (const c of r) { const x = val(c); if (/\d\s*[sd]\s*(x|×)\s*\d/i.test(x)) cross.push({ text: x.replace(/^\*\s*/, ''), used: x.startsWith('*') }); }
  return { ok, gens: ok ? G.slice(1).map(g => g.map(one)) : null, dp: v.length === 5 && v.every(x => /^\d/.test(x)) ? v.map(Number) : null,
    di: numIn(pg.text, /Dosage Index\s*:\s*(\d+(?:\.\d+)?)/i), cd: numIn(pg.text, /Center of Distribution\s*:\s*(-?\d*\.?\d+)/i), coi: numIn(pg.text, /근교계수\s*:\s*(\d+(?:\.\d+)?)\s*%/), cross };
}
async function pedigree5(url) {
  const pg = await readPage(url, PED);
  if (pg.login) throw new LoginNeeded(pg.why, pg.none);
  return parsePedigree(pg);
}

// ── 마번 찾기
// 로그인 없이: 교배정보 > K-NICKS III 교배프로그램의 말 검색 창(마번·마명·생산국·생년·성별·부마·모마). 이름 앞부분이 같은 말이 나온다.
// 한글은 사이트 글자 방식(EUC-KR)으로 보내야 해서 사이트 화면 안에서 주소를 만든다(브라우저가 맞춰 줌). 성별 값은 사이트가 스스로 보내는 두 가지 그대로.
const NICKS = '/html/cross/blood_predict/';
async function searchOpen(name) {
  const q = String(name || '').split(/['′’]/)[0].replace(/[^\p{L}\p{N} .-]/gu, '').trim();
  if (q.length < 2) return { list: [] };
  const at = await browser.gotoTrusted(`${base()}${NICKS}s_sire_simul1.jsp`);
  if (!String(at).startsWith(base())) return { list: [] };
  const urls = JSON.parse(String(await browser.evalTrusted(`JSON.stringify(["('1')", "('2','3')"].map(sex => { const a = document.createElement('a'); a.href = '${NICKS}s_sire_simul_mamyung.jsp?mabun=' + ${JSON.stringify(q)} + '&sex=' + sex + '&one=1'; return a.href; }))`)));
  const list = [];
  let ok = true;   // 두 화면이 모두 검색 결과 표를 보였는지(없는 이름이면 머리 줄만 있음)
  for (const u of urls) {
    await sleep(PACE());
    const to = await browser.gotoTrusted(u);
    if (!String(to).startsWith(base())) { ok = false; continue; }
    const pg = JSON.parse(String(await browser.evalTrusted(READ)));
    if (!pg.tables.some(t => t.length && ['마번', '마명', '생년'].every(h => t[0].map(norm).includes(h)))) ok = false;
    for (const r of rowsOf(pg.tables, ['마번', '마명', '생년'])) if (/\d/.test(r['마번'])) list.push({ hrNo: padNo(r['마번']), name: r['마명'], born: r['생년'], sex: r['성별'], country: r['생산국'], sire: r['부마'], dam: r['모마'], use: '' });
  }
  return { list, ok };
}
const sameName = (a, b) => { const f = s => String(s || '').replace(/\(.*$/, '').replace(/[\s'′’.]/g, '').toUpperCase(); return f(a) === f(b); };
// 같은 이름이 여럿이면: 가장 어린 말이 다음 말보다 8년 넘게 어리면 그 말(옛 이름을 다시 쓴 경우), 아니면 고르게 한다
function pickSame(list, nm) {
  const same = list.filter(x => sameName(x.name, nm)).sort((a, b) => (+b.born || 0) - (+a.born || 0));
  if (!same.length) return { none: true };
  if (same.length === 1) return { pick: same[0], note: '' };
  if (+same[0].born - +same[1].born >= 8) return { pick: same[0], note: ` — 같은 이름 ${same.length}두 가운데 ${same[0].born}년생` };
  return { candidates: same };
}
async function search(name, again = true) {
  // 말혈통정보 마명 검색(동일마명) — 검색 단추를 눌러 사이트 자체 검사(valid_mabun)를 거쳐 보낸다
  const target = `${base()}${IND}stud_s_mapil_retrieve.jsp`;
  const at = await browser.gotoTrusted(target);
  if (!kra.inside(at)) {
    const r = await kra.login(target, at);
    if (!r.ok) throw new LoginNeeded(r.why, r.none);
  }
  const ok = await browser.evalTrusted(`(() => { const f = document.forms['form']; if (!f) return false; f.mabun.value = ${JSON.stringify(String(name))};
    const r = f.querySelector('input[name=sel][value="1"]'); if (r) r.checked = true; const b = f.querySelector('input[type=image],input[type=submit],button');
    if (b) b.click(); else f.requestSubmit(); return true; })()`);
  if (!ok) return { list: [], why: '검색 화면을 찾지 못했습니다' };
  for (let i = 0; i < 30; i++) {
    await sleep(300);
    const u = await browser.currentUrl();
    if (isLogin(u) || !kra.inside(u)) {   // 검색을 보내자 로그인 화면 → 로그인하고 한 번만 다시 검색
      if (!again) throw new LoginNeeded('검색을 보내자 다시 로그인 화면이 나왔습니다');
      const r = await kra.login(target, u);
      if (!r.ok) throw new LoginNeeded(r.why, r.none);
      return search(name, false);
    }
    if (/s_majuck\.jsp/.test(u)) {   // 한 마리면 바로 마적사항으로 감
      const pg = JSON.parse(String(await browser.evalTrusted(READ)));
      const m = pairsOf(pg.tables);
      return { list: [{ hrNo: padNo(m['마번']), name: String(m['마명'] || name).replace(/\(.*$/, '') }] };
    }
    if (/s_select_horse\.jsp/.test(u)) {
      const pg = JSON.parse(String(await browser.evalTrusted(READ)));
      const rows = rowsOf(pg.tables, ['마명', '마번', '생년']);
      if (!rows.length && /검색어\s*:\s*\n/.test(pg.text + '\n')) return { list: [], why: '말혈통정보가 마명 검색어를 받지 않았습니다(로그인이 필요할 수 있음)' };
      return { list: rows.map(r => ({ hrNo: padNo(r['마번']), name: r['마명'], born: r['생년'], sex: r['성별'], country: r['생산국'], sire: r['부마'], dam: r['모마'], use: r['용도'] })) };
    }
  }
  return { list: [], why: '검색 결과가 나오지 않았습니다' };
}

// { hrNo, name, how } 또는 { candidates } 또는 { error }
async function resolve({ name, hr_no } = {}, knicks = null) {
  if (hr_no && isNo(hr_no)) return { hrNo: padNo(hr_no), name: name || '', how: '주신 마번' };
  const nm = String(name || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, '');
  if (!nm) return { error: '마명이나 마번이 필요합니다' };
  if (isNo(nm)) return { hrNo: padNo(nm), name: '', how: '주신 마번' };
  if (knicks) { const k = knicks.findByName(nm); if (k && k.hrNo) return { hrNo: k.hrNo, name: k.name || nm, how: 'K-NICKS 결과 표' }; }
  const t = training.lookup(nm) || training.lookup(nm, 120, 3) || training.lookup(nm, 120, 2);   // 서울 → 부경 → 제주 받아 둔 조교 자료
  if (t) return { hrNo: t.hrNo, name: t.name, how: `공공데이터 조교 자료(${t.date})` };
  let near = [], looked = false;
  try {   // 로그인 없이 되는 말 검색 창 먼저
    const o = await searchOpen(nm), p = pickSame(o.list, nm);
    if (p.pick) return { hrNo: p.pick.hrNo, name: String(p.pick.name).replace(/\(.*$/, '').trim() || nm, how: `말혈통정보 말 검색${p.note}` };
    if (p.candidates) return { candidates: p.candidates };
    near = [...new Set(o.list.map(x => x.name))].slice(0, 8);
    looked = !!o.ok;
  } catch (e) { log('말 검색 창 실패 — 마명 검색으로', e.message); }
  const maybe = near.length ? ` 비슷한 이름: ${near.join(', ')}.` : '';
  // 검색 창이 제대로 열렸는데 없으면 없는 이름 — 로그인 검색까지 하지 않는다
  if (looked) return { error: `말혈통정보 말 검색에 이 마명이 없습니다: ${nm}.${maybe} 이름을 확인하거나 마번(7자리)을 알려 주세요.` };
  try {
    const r = await search(nm);
    const exact = r.list.filter(x => String(x.name).replace(/\s+/g, '').replace(/\(.*$/, '') === nm);
    const pick = exact.length === 1 ? exact[0] : exact.filter(x => /경주/.test(x.use || '')).length === 1 ? exact.find(x => /경주/.test(x.use || '')) : null;
    if (pick) return { hrNo: pick.hrNo, name: nm, how: '말혈통정보 검색' };
    if (exact.length > 1) return { candidates: exact };
    return { error: `마명 ‘${nm}’의 마번을 찾지 못했습니다${r.why ? ` — ${r.why}` : ''}.${maybe} 마번(7자리)을 알려 주세요.` };
  } catch (e) {
    if (e instanceof LoginNeeded) {
      return { error: e.none ? `마명 ‘${nm}’ 검색에 말혈통정보 로그인이 필요합니다. 마번(7자리)을 알려 주거나, ${kra.SETUP_HINT}(또는 비서용 크롬에서 직접 로그인).`
        : `마명 ‘${nm}’ 검색에 말혈통정보 로그인이 필요한데 ${e.why || '로그인하지 못했습니다'}. 마번(7자리)을 알려 주세요.` };
    }
    return { error: `마명 ‘${nm}’의 마번을 찾지 못했습니다: ${e.message}` };
  }
}

// ── 모으기: 탭들을 차례로 읽어 정리하고 원문을 TXT 로 저장
async function collect(hrNo, keys = TABS.map(t => t[0])) {
  hrNo = padNo(hrNo);
  const out = { hrNo, at: Date.now(), pages: {}, data: {}, login: [], loginWhy: '', failed: [] };
  const tabs = [...TABS, ...MORE];
  for (const [k, label, jsp] of tabs) {
    if (!keys.includes(k)) continue;
    let pg;
    try {
      pg = k === 'profile' ? await readProfile(hrNo) : await readPage(urlOf(jsp, hrNo));
      if (!pg.login && pg.pages && pg.pages.length && ['train', 'clinic', 'race'].includes(k)) {   // 쪽이 나뉜 목록은 두 쪽 더
        const seen = new Set([pg.url]);
        for (const h of pg.pages) {
          const u = new URL(h, pg.url).href;
          if (seen.has(u) || !u.includes(jsp) || seen.size > 2) continue;
          seen.add(u);
          await sleep(PACE());
          const p2 = await readPage(u);
          if (p2 && !p2.login) { pg.tables = pg.tables.concat(p2.tables.map(t => t.slice(0))); pg.text += '\n' + p2.text; }
        }
      }
    } catch (e) { pg = { error: e.message }; }
    if (pg.login) { out.login.push(label); if (!out.loginWhy) out.loginWhy = loginNote(pg); }
    else if (pg.error) out.failed.push(`${label}(${pg.error})`);
    out.pages[k] = pg;
    try { out.data[k] = parse(k, pg); } catch (e) { out.failed.push(`${label} 정리(${e.message})`); }
    await sleep(PACE());
  }
  const m = out.data.majuck || {};
  out.name = String(m['마명'] || '').replace(/\(.*$/, '').trim();
  out.nameEn = (String(m['마명'] || '').match(/\(([^)]+)\)/) || [])[1] || '';
  out.ids = idsOf(out.pages);
  if (!out.name && out.login.length === keys.length) {
    const p = Object.values(out.pages).find(x => x && x.login && x.why) || {};
    throw new Error(`말혈통정보가 로그인을 요구합니다. ${!p.why || p.none ? `${kra.SETUP_HINT}(또는 집 PC의 비서용 크롬에서 studbook.kra.co.kr 에 직접 로그인해 두면 다시 모을 수 있습니다).` : p.why}`);
  }
  // 원문 저장(주인 참고용 — 사람 이름 포함)
  const txt = [`말혈통정보 개별말정보 — ${out.name || ''} (${hrNo}) · 모은 때 ${fmtKst(new Date(out.at))}`, ''];
  for (const [k, label, jsp] of tabs) {
    const pg = out.pages[k];
    if (!pg) continue;
    txt.push(`==================== ${label} (${pg.part ? pg.url : urlOf(jsp, hrNo)})`);
    txt.push(pg.login ? '(로그인이 필요한 탭)' : pg.error ? `(읽지 못함: ${pg.error})` : String(pg.text || '').replace(/\n{3,}/g, '\n\n').trim(), '');
  }
  out.file = path.join(DIR(), `${hrNo}_${(out.name || 'horse').replace(/[^\w가-힣]/g, '')}.txt`);
  fs.writeFileSync(out.file, txt.join('\n'), 'utf8');
  for (const k of Object.keys(out.pages)) out.pages[k] = { login: !!out.pages[k].login, error: out.pages[k].error || '' };   // 원문은 파일로만
  note('말정보', `${out.name} ${hrNo} 모음${out.login.length ? ` (로그인 필요: ${out.login.join(', ')})` : ''}`);
  return out;
}

// ── 요약(Claude·보고서용). 사람 이름은 조교사만 쓴다(마주·생산자·기수 이름은 넣지 않음)
const yy = s => (/^\d{2}-\d{2}-\d{2}$/.test(s) ? '20' + s : s);   // 경주성적 날짜 26-11-15
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
function ageOf(born, at = kstDate()) { return born ? +at.slice(0, 4) - +born.slice(0, 4) : null; }
function facts(h, at = kstDate()) {
  const m = h.data.majuck || {}, b = h.data.blood || {};
  const born = String(m['출생일'] || '').slice(0, 10);
  const places = (h.data.place || []).slice().sort((x, y) => String(y.in).localeCompare(String(x.in)));
  const nowPlace = places.find(p => !p.out) || null;
  const trainer = (places.find(p => /\d+조/.test(p.place)) || {}).place || ((h.data.race || [])[0] || {}).trainer || '';
  return {
    name: h.name, nameEn: h.nameEn, hrNo: h.hrNo, born, age: ageOf(born, at), sex: m['성별'] || '', color: m['털색'] || '', country: m['생산국'] || '',
    sire: m['부마명'] || b.sire || '', dam: m['모마명'] || b.dam || '', damSire: String(b.damSire || '').replace(/\s*\(.*$/, '').trim(),
    record: m['경주성적'] || '', prize: m['수득상금'] || '', grade: m['군(등급)'] || m['군'] || '',
    trainer, place: nowPlace ? nowPlace.place : (m['소재지'] || ''), placeSince: nowPlace ? nowPlace.in : '',
  };
}
function brief(h, { at = kstDate(), trn = null } = {}) {
  const f = facts(h, at), L = [], places = h.data.place || [];
  L.push(`말: ${f.name}${f.nameEn ? `(${f.nameEn})` : ''} · 마번 ${f.hrNo} · ${f.sex} ${f.age != null ? f.age + '세' : ''}(${f.born}생) · ${f.color} · ${f.country}산`);
  L.push(`혈통: 부마 ${f.sire || '?'} · 모마 ${f.dam || '?'}${f.damSire ? ` · 외조부 ${f.damSire}` : ''}`);
  if (f.trainer || f.place) L.push(`소속: ${f.trainer || '-'} · 지금 소재지 ${f.place || '-'}${f.placeSince ? `(${f.placeSince}~)` : ''}`);
  const races = (h.data.race || []).filter(r => /^\d{2}-\d{2}-\d{2}$/.test(r.date));
  L.push(`경주: ${f.record || races.length + '전'}${f.grade ? ` · ${f.grade}` : ''}`);
  for (const r of races.slice(0, 8)) L.push(`  ${yy(r.date)} ${r.park || ''} ${r.dist}m ${r.grade} ${r.rank}착/${r.runners}두(차 ${r.margin}) ${r.time} · S1F ${r.s1f} · G3F ${r.g3f} · G1F ${r.g1f} · ${r.track} · 마체중 ${r.body}`);
  const tr = (h.data.train || []).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r.date));
  if (tr.length) {
    const recent = tr.filter(r => days(r.date, at) <= 30 && days(r.date, at) >= 0);
    const ride = recent.filter(r => !/수영/.test(r.rider));
    const mins = ride.reduce((a, r) => a + (parseInt(r.min, 10) || 0), 0);
    const jockey = ride.filter(r => r.rider && !/관리사|조교사|수영/.test(r.rider)).length;
    L.push(`말혈통정보 조교(최근 30일): ${new Set(ride.map(r => r.date)).size}일·${mins}분(기수 기승 ${jockey}회·관리사 ${ride.filter(r => /관리사/.test(r.rider)).length}회)·수영 ${recent.filter(r => /수영/.test(r.rider)).length}회 · 마지막 조교 ${tr[0].date}`);
  }
  if (trn) L.push(`공공데이터 조교(${trn.from}~${trn.to}, ${trn.n}일): 조교 ${trn.days}일·${trn.minutes}분·습보 ${trn.gallops}회·구보 ${trn.canters}회 · 마지막 습보 ${trn.lastGallop || '없음'} · 마지막 조교 ${trn.lastTraining || '-'}`);
  const tests = h.data.test || [];
  if (tests.length) L.push(`조교검사: ${tests.slice(-6).map(t => `${t.date} ${t.kind} ${t.pass}${t.time ? ` ${t.time}` : ''}${t.why ? `(${t.why})` : ''}`).join(' / ')}`);
  const cl = (h.data.clinic || []).filter(c => days(c.date, at) <= 365);
  if (cl.length) L.push(`진료(최근 1년): ${cl.map(c => `${c.date} ${c.name}`).join(' / ')}`);
  else if (h.data.clinic) L.push('진료(최근 1년): 없음');
  const bv = (h.data.bv || []);
  const lastYm = bv.length ? bv.map(x => x.ym).sort().pop() : '';
  if (lastYm) L.push(`혈통 육종가(${lastYm}): ` + bv.filter(x => x.ym === lastYm).map(x => `${x.kind} 단거리 ${x.sp}·중장거리 ${x.lg}·전체 ${x.all}`).join(' / '));
  if (h.data.profile) L.push(...profile.kinText(h.data.profile, knicks.mstnFinder()));
  const ent = (h.data.entry || []).filter(e => e.date >= at);
  if (ent.length) L.push(`출주 예정: ${ent.map(e => `${e.date} ${e.park} ${e.no}경주 ${e.dist}m`).join(', ')}`);
  if (places.length && f.place && !/\d+조/.test(f.place)) L.push(`※ 지금 경마공원 밖(${f.place}${f.placeSince ? `, ${f.placeSince}~` : ''})에 있음`);
  if (h.login.length) L.push(`(로그인이 필요해 못 읽은 탭: ${h.login.join(', ')}${h.loginWhy ? ` — ${h.loginWhy}` : ''})`);
  if (h.failed.length) L.push(`(못 읽은 탭: ${h.failed.join(', ')})`);
  return L.join('\n');
}

module.exports = { TABS, MORE, resolve, search, searchOpen, pickSame, collect, parse, rowsOf, pairsOf, facts, brief, readPage, pedigree5, parsePedigree, idsOf, urlOf, padNo, LoginNeeded, DIR, base, PACE };
