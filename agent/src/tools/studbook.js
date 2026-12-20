'use strict';
// 말혈통정보(studbook.kra.co.kr) 개별말정보 — 마번 하나로 열리는 탭들을 비서용 크롬으로 읽어 표로 정리한다.
// 마번 찾기: 주인이 준 마번 → K-NICKS 결과 표 → 받아 둔 공공데이터 조교 자료(서울 마필의 마명·마번) → 말혈통정보 마명 검색.
// 프로필 탭과 마명 검색은 마사회 로그인이 필요할 수 있다 — 로그인 화면으로 넘겨지면 설정에 저장한 아이디·비밀번호로
// 자동 로그인하고(kra-login.js) 한 번 다시 연다. 저장하지 않았으면 비서용 크롬에서 직접 로그인해 두면 된다.
const fs = require('fs');
const path = require('path');
const browser = require('./browser');
const kra = require('./kra-login');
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
  ['entry', '출주정보', 's_rc_program_I'], ['profile', '프로필', 's_hr_profile'],
];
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
  return JSON.stringify({ url: location.href, title: document.title, text: String(root.innerText || '').slice(0, 80000), tables, pages });
})()`;

// why: 자동 로그인을 못 한 까닭, none: 아이디·비밀번호를 저장하지 않음
class LoginNeeded extends Error { constructor(why = '', none = false) { super(why || '말혈통정보 로그인이 필요합니다'); this.why = why; this.none = none; } }
const isLogin = u => kra.needsLogin(u);
// 로그인이 필요한 탭을 못 읽었을 때 덧붙일 말
const loginNote = r => (!r ? '' : r.none ? '설정 ⑬에 한국마사회 회원 아이디·비밀번호를 저장하면 자동 로그인' : `자동 로그인 못 함: ${r.why}`);

async function readPage(url) {
  let at = await browser.gotoTrusted(url);
  if (isLogin(at)) {
    const r = await kra.login(url, at);
    if (!r.ok) return { login: true, url: at, why: r.why, none: !!r.none };
    at = r.url;
  }
  if (isLogin(at) || !String(at).startsWith(base())) return { login: true, url: at };
  let r = null;
  for (let i = 0; i < 20; i++) {   // 표가 늦게 그려지는 경우를 기다림
    r = JSON.parse(String(await browser.evalTrusted(READ)));
    if (r.tables.length || /해당 내용이 없습니다|검색결과가 없습니다/.test(r.text)) break;
    await sleep(300);
  }
  if (isLogin(r.url)) return { login: true, url: r.url };
  return r;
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
    case 'profile': return { text: pg.text.slice(0, 6000) };
    default: return null;
  }
}

// ── 마번 찾기
async function search(name, again = true) {
  // 말혈통정보 마명 검색(동일마명) — 검색 단추를 눌러 사이트 자체 검사(valid_mabun)를 거쳐 보낸다
  const target = `${base()}${IND}stud_s_mapil_retrieve.jsp`;
  const at = await browser.gotoTrusted(target);
  if (isLogin(at)) {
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
    if (isLogin(u)) {   // 검색을 보내자 로그인 화면 → 로그인하고 한 번만 다시 검색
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
  try {
    const r = await search(nm);
    const exact = r.list.filter(x => String(x.name).replace(/\s+/g, '').replace(/\(.*$/, '') === nm);
    const pick = exact.length === 1 ? exact[0] : exact.filter(x => /경주/.test(x.use || '')).length === 1 ? exact.find(x => /경주/.test(x.use || '')) : null;
    if (pick) return { hrNo: pick.hrNo, name: nm, how: '말혈통정보 검색' };
    if (exact.length > 1) return { candidates: exact };
    return { error: `마명 ‘${nm}’의 마번을 찾지 못했습니다${r.why ? ` — ${r.why}` : ''}. 마번(7자리)을 알려 주세요.` };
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
  for (const [k, label, jsp] of TABS) {
    if (!keys.includes(k)) continue;
    let pg;
    try {
      pg = await readPage(urlOf(jsp, hrNo));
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
  if (!out.name && out.login.length === keys.length) {
    const p = Object.values(out.pages).find(x => x && x.login && x.why) || {};
    throw new Error(`말혈통정보가 로그인을 요구합니다. ${!p.why || p.none ? `${kra.SETUP_HINT}(또는 집 PC의 비서용 크롬에서 studbook.kra.co.kr 에 직접 로그인해 두면 다시 모을 수 있습니다).` : p.why}`);
  }
  // 원문 저장(주인 참고용 — 사람 이름 포함)
  const txt = [`말혈통정보 개별말정보 — ${out.name || ''} (${hrNo}) · 모은 때 ${fmtKst(new Date(out.at))}`, ''];
  for (const [k, label, jsp] of TABS) {
    const pg = out.pages[k];
    if (!pg) continue;
    txt.push(`==================== ${label} (${urlOf(jsp, hrNo)})`);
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
  const ent = (h.data.entry || []).filter(e => e.date >= at);
  if (ent.length) L.push(`출주 예정: ${ent.map(e => `${e.date} ${e.park} ${e.no}경주 ${e.dist}m`).join(', ')}`);
  if (places.length && f.place && !/\d+조/.test(f.place)) L.push(`※ 지금 경마공원 밖(${f.place}${f.placeSince ? `, ${f.placeSince}~` : ''})에 있음`);
  if (h.login.length) L.push(`(로그인이 필요해 못 읽은 탭: ${h.login.join(', ')}${h.loginWhy ? ` — ${h.loginWhy}` : ''})`);
  if (h.failed.length) L.push(`(못 읽은 탭: ${h.failed.join(', ')})`);
  return L.join('\n');
}

module.exports = { TABS, resolve, search, collect, parse, rowsOf, pairsOf, facts, brief, readPage, urlOf, padNo, LoginNeeded, DIR };
