// ───────────────────────── 화면 도우미·저장 ─────────────────────────
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;              // 앱 안에서 만든 고정 SVG 문자열만
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : String(c)); }
  return el;
}
// 선 그림(24×24)
const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-linejoin="round"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  slow: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-linejoin="round"/><path d="M15.5 10.2a2.6 2.6 0 0 1 0 3.6"/>',
  mic: '<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>',
  rec: '<circle cx="12" cy="12" r="6" fill="currentColor" stroke="none"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M7 7l10 10M17 7 7 17"/>',
  retry: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  wave: '<path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  load: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  up: '<path d="M5 18 18 6M10 6h8v8"/>',
  down: '<path d="M5 6l13 12M18 10v8h-8"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 21H20"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  cal: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  // 처음 화면 메뉴(v2.1): 계기판·초시계·퍼즐·헤드폰·모래시계·말풍선 둘·편지·깃발·되풀이·입술·카드 상자
  gauge: '<path d="M5.64 18.36a9 9 0 1 1 12.72 0"/><path d="M12 12l3.6-3.6"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/>',
  stopwatch: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.8M9.5 2.8h5M12 2.8V6M18.3 7.2l1.2-1.2"/>',
  puzzle: '<path d="M4.5 8.5h4a2 2 0 1 1 3.2 0h4.8v4.4a2 2 0 1 1 0 3.2v4.4h-12z"/>',
  phones: '<path d="M5.25 13.5V12a6.75 6.75 0 0 1 13.5 0v1.5"/><rect x="3" y="13.5" width="4.5" height="7" rx="1.8"/><rect x="16.5" y="13.5" width="4.5" height="7" rx="1.8"/>',
  hourglass: '<path d="M6.5 3.5h11M6.5 20.5h11M8 3.5v2.8c0 2.2 4 3.9 4 5.7 0 1.8-4 3.5-4 5.7v2.8M16 3.5v2.8c0 2.2-4 3.9-4 5.7 0 1.8 4 3.5 4 5.7v2.8"/>',
  chat: '<path d="M4.5 4h9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9.5L6 16v-3H4.5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M18.5 9.5h1a2 2 0 0 1 2 2V16a2 2 0 0 1-2 2h-1v3L15 18h-3.5"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3.8 7.5 12 13.5l8.2-6"/>',
  flag: '<path d="M6 21V4M6 4.8h11l-2.6 3.6 2.6 3.6H6"/>',
  repeat: '<path d="M4.5 11V9.5A3.5 3.5 0 0 1 8 6h11M16 3l3 3-3 3M19.5 13v1.5A3.5 3.5 0 0 1 16 18H5M8 21l-3-3 3-3"/>',
  lips: '<path d="M2.5 12c2.2-3.2 4.6-5 6.6-5 1.2 0 1.9.8 2.9.8s1.7-.8 2.9-.8c2 0 4.4 1.8 6.6 5-2.4 3.6-5.6 5.5-9.5 5.5S4.9 15.6 2.5 12z"/><path d="M2.5 12c3.4.9 6.3 1.3 9.5 1.3s6.1-.4 9.5-1.3"/>',
  box: '<rect x="4" y="9" width="16" height="11.5" rx="2"/><path d="M6.5 6h11M9 3h6"/>',
  share: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M8.5 10.5h-2v10h11v-10h-2"/>',
};
const ic = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const icEl = (n, size) => h('span', { class: 'ic', html: ic(n, size) });

// claude.ai 아티팩트 안에서 열렸는지: 그러면 Claude 목소리·Claude 음성 입력·Claude 저장소(내 칸)를 쓴다
const IN_CLAUDE = typeof window !== 'undefined' && !!(window.claude && typeof window.claude.use === 'function');
// tts·dict: Claude 기능(없으면 null), *Ready: 알아봤는지, dictOff: 음성 입력을 허락하지 않음, dictLang: 음성 입력 언어
// sample: Claude에게 묻기(내 문장 다듬기), sampleOff: 허락하지 않음
const CL = { tts: null, dict: null, perm: null, dl: null, sample: null, sampleOff: false, ttsReady: !IN_CLAUDE, dictReady: !IN_CLAUDE, dictOff: false, dictLang: '' };

// 저장: 이 브라우저(localStorage) + 아티팩트 안에서는 Claude 저장소의 내 칸(기기끼리 이어짐)
const STORE_KEY = 'speak.v1';
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
function freshStore(d) {
  d = obj(d);
  // rate 보통 빠르기, slow 천천히, accent 'us'·'gb'(인식·목소리), dvoice 기기 목소리, vSrc 'dev'·'gc'·'claude', vSet 목소리를 직접 골랐는지,
  // cvoice Claude 목소리, gvoice 구글 목소리, auto 문장이 나오면 먼저 들려주기, ko 우리말 뜻, notes 발음 도움말, warm 발음 포인트로 시작, rev 하루 복습 최대, pnew 하루 새 패턴
  // qn 즉문즉답 질문 수, qsec 목표 초, qtext 질문 글 먼저 보기, qwarm 시간 버는 표현으로 준비 운동
  // shn 쉐도잉 문장 수, fluLen 4-3-2 길이(short 2·1.5·1분, long 4·3·2분), talkText 상황 대화 상대 말 글 먼저 보기, coachIntro 코치 지시문 내 소개
  // asLen 말하기 평가 시간(초: 30·60·120)
  d.settings = Object.assign({ rate: 1, slow: 0.7, accent: 'us', dvoice: '', vSrc: 'dev', vSet: false, cvoice: 'buttery', gvoice: '', auto: true, ko: true, notes: true, warm: true, rev: 12, pnew: 3, qn: 10, qsec: 3, qtext: false, qwarm: true,
    shn: 3, fluLen: 'short', talkText: false, coachIntro: '', asLen: 60, theme: 'auto' }, obj(d.settings));
  if (!['us', 'gb'].includes(d.settings.accent)) d.settings.accent = 'us';
  if (!['dev', 'gc', 'claude'].includes(d.settings.vSrc)) d.settings.vSrc = 'dev';
  d.cycle = Math.max(1, d.cycle | 0);
  d.days = obj(d.days);       // '4' → { n 마친 횟수, cy 마친 바퀴, at 마지막 날, sc 따라 말하기 평균, rc 우리말 보고 말하기 통과 수 }
  d.cards = obj(d.cards);     // '4-2' → { b 상자, d 다음 날, n, best, last, ok }
  d.log = obj(d.log);         // 날 번호 → { said 말한 횟수, sec 연습 초, done 그날 학습 마침 }
  d.streak = Object.assign({ last: 0, n: 0 }, obj(d.streak));
  d.weak = obj(d.weak);       // 낱말 → { n 틀림, ok 맞음, c 원인, g 들린 말, l 날 }
  d.focus = obj(d.focus);     // 발음 포인트 → { n 연습 횟수, l 날 }
  d.fol = obj(d.fol);         // 문장 → 따라 말하기 점수 { b 최고, l 마지막, n 횟수 }
  d.ses = d.ses && typeof d.ses === 'object' && Array.isArray(d.ses.steps) ? d.ses : null;
  d.mine = Array.isArray(d.mine) ? d.mine.filter(x => x && x.en) : [];
  d.pcards = obj(d.pcards);   // 핵심 패턴 'p3' → 복습 카드 { b 상자, d 다음 날, n, best, last, ok }
  d.pown = Array.isArray(d.pown) ? d.pown.filter(x => x && x.en && x.p) : [];   // 패턴으로 만든 내 문장 { id, p, en, ko, at }
  d.pday = d.pday && typeof d.pday === 'object' && Array.isArray(d.pday.ids) ? d.pday : null;   // 오늘의 패턴 { d 날, ids, done }
  d.qa = obj(d.qa);   // 즉문즉답 'q3' → { n 답한 수, ok 목표 안, best·last 답 시작까지 ms(null = 답 없음), d 마지막 날 }
  d.shd = obj(d.shd);   // 쉐도잉 'h3' → { n, cap 글 없이 들었을 때 들린 낱말 %, d }
  d.roles = obj(d.roles);   // 상황 대화 'r7' → { n, best, last, d, free Claude 대화에서 목표 달성 }
  const arr = (x, f) => (Array.isArray(x) ? x.filter(f) : []);
  d.talks = arr(d.talks, x => x && x.id);   // Claude와 상황 대화 { id, d, r, sec, turns, task }
  d.flu = arr(d.flu, x => x && x.id);   // 4-3-2 { id, d, topic, len, rounds: [{ sec, words, wpm, pauses, fills, longest }] }
  d.fixes = arr(d.fixes, x => x && x.id && x.en);   // 교정 문장 { id, said, en, hint, why, ko, src, at, n, ok }
  d.ftopics = arr(d.ftopics, x => x && x.id && x.t);   // 4-3-2 내 주제 { id, t, ko }
  d.kpi = obj(d.kpi);   // 달마다 성과지표 'YYYY-MM' → { at, resp, listen, pause, pat, talk, task, ev: { g, p, f, n } 그달 말하기 평가 평균 }
  d.evals = arr(d.evals, x => x && x.id && x.m);   // 말하기 평가 { id, d, ts, task, topic, sec, words, g 문법, p 발음, f 유창성, t 종합, lv, src, e 오류 수, m 유창성 지표, x 말한 글 }
  d.ts = +d.ts || 0;          // 이 기록을 마지막으로 바꾼 때
  d.syncTs = +d.syncTs || 0;  // Claude 저장소와 마지막으로 맞춘 기록의 ts
  return d;
}
let store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
// 기록이 한없이 커지지 않게(Claude 저장소 한 문서는 256 KiB까지): 날 기록 400일, 약한 낱말 400개, 내 문장 200개, 패턴 내 문장 200개
function trimStore(st) {
  const days = Object.keys(st.log).map(Number).sort((a, b) => a - b);
  for (const k of days.slice(0, Math.max(0, days.length - 400))) delete st.log[k];
  const ws = Object.keys(st.weak);
  if (ws.length > 400) ws.sort((a, b) => ((st.weak[a].n || 0) - (st.weak[a].ok || 0)) - ((st.weak[b].n || 0) - (st.weak[b].ok || 0)) || (st.weak[a].l || 0) - (st.weak[b].l || 0)).slice(0, ws.length - 400).forEach(w => delete st.weak[w]);
  if (st.mine.length > 200) st.mine = st.mine.slice(0, 200);
  if (st.pown.length > 200) st.pown = st.pown.slice(0, 200);
  if (st.talks.length > 100) st.talks = st.talks.slice(-100);
  if (st.flu.length > 100) st.flu = st.flu.slice(-100);
  if (st.fixes.length > 150) st.fixes = st.fixes.slice(0, 150);
  if (st.evals.length > 100) st.evals = st.evals.slice(-100);
}
let saveWarned = false;
const DB = { doc: null, state: IN_CLAUDE ? 'wait' : 'off', pending: false, busy: false, again: false, t: 0 };
function saveLocal() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); return true; } catch (e) { return false; } }
function save() {
  store.ts = Date.now();
  trimStore(store);
  const ok = saveLocal();
  if (DB.doc) { DB.pending = true; clearTimeout(DB.t); DB.t = setTimeout(dbFlush, 1200); return; }
  if (!ok && !saveWarned && DB.state === 'off') { saveWarned = true; toast('기록을 저장하지 못했어요(비공개 창이거나 저장 공간이 꽉 참). 이번에 연습한 것은 창을 닫으면 사라져요.', 6000); }
}
// Claude 저장소에 쓰기: 한 번에 하나씩. 쓰기 전에 읽어서 다른 기기가 그새 바꿨으면 합친 뒤 쓴다
async function dbFlush() {
  if (!DB.doc || !DB.pending) return;
  if (DB.busy) { DB.again = true; return; }
  DB.busy = true; DB.again = false; DB.pending = false;
  try {
    const snap = await DB.doc.get();
    if (snap && snap.metadata && snap.metadata.fromCache) { DB.pending = true; setTimeout(dbFlush, 5000); return; }
    const d = snap && snap.exists ? snap.data() : null, rts = d ? +d.ts || 0 : 0;
    if (d && rts && rts !== store.syncTs && typeof d.state === 'string') {
      let remote = null;
      try { remote = freshStore(JSON.parse(d.state)); remote.ts = rts; } catch (e) { remote = null; }
      if (remote) { const ses = store.ses; store = freshStore(mergeStore(store, remote)); store.ses = ses; store.ts = Date.now(); }
    }
    store.syncTs = store.ts;
    const json = JSON.stringify(store);
    await DB.doc.set({ state: json, ts: store.ts });
    saveLocal();
  } catch (e) { DB.pending = true; }
  finally { DB.busy = false; if (DB.again || DB.pending) { DB.again = false; if (DB.pending) setTimeout(dbFlush, 3000); else { DB.pending = true; dbFlush(); } } }
}
// 처음 열 때: Claude 저장소의 내 기록과 이 브라우저의 기록을 맞춘다
async function dbInit(db, user) {
  if (!db || !user) { DB.state = 'off'; return; }
  let id = null;
  try { id = await user.id(); } catch (e) { id = null; }
  if (!id) { DB.state = 'off'; return; }
  let doc = null, snap = null;
  try {
    doc = db.collection('data/users/' + id).doc('state');
    snap = await Promise.race([doc.get(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
  } catch (e) { DB.state = 'off'; return; }
  DB.doc = doc; DB.state = 'on';
  const d = snap && snap.exists ? snap.data() : null;
  let remote = null;
  if (d && typeof d.state === 'string') { try { remote = freshStore(JSON.parse(d.state)); remote.ts = +d.ts || remote.ts || 0; } catch (e) { remote = null; } }
  const cached = !!(snap && snap.metadata && snap.metadata.fromCache);
  if (remote) {
    const localChanged = (store.ts || 0) > (store.syncTs || 0);
    if (!localChanged) { store = remote; store.syncTs = remote.ts; saveLocal(); }
    else if (remote.ts === store.syncTs) { DB.pending = true; dbFlush(); }
    else { const ses = store.ses; store = freshStore(mergeStore(store, remote)); store.ses = ses || store.ses; store.syncTs = remote.ts; store.ts = Date.now(); saveLocal(); DB.pending = true; dbFlush(); }
  } else if (!cached && store.ts) { DB.pending = true; dbFlush(); }
  applyTheme();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && DB.pending) { clearTimeout(DB.t); dbFlush(); } });
const today = () => dayNo();
function logToday() { const k = today(); return (store.log[k] = Object.assign({ said: 0, sec: 0, done: false }, obj(store.log[k]))); }

let toastT = 0;
function toast(msg, ms = 2600) {
  let el = $('#toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), ms);
}
function applyTheme() {
  const t = store.settings.theme;
  document.documentElement.dataset.theme = t === 'dark' || t === 'light' ? t : '';
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmtMin = sec => (sec < 60 ? `${Math.max(1, Math.round(sec))}초` : `${Math.round(sec / 60)}분`);
