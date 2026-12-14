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
};
const ic = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const icEl = (n, size) => h('span', { class: 'ic', html: ic(n, size) });

// 저장(이 브라우저). 못 쓰면(비공개 창 등) 메모리에만
const STORE_KEY = 'speak.v1';
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
function freshStore(d) {
  d = obj(d);
  // rate 보통 빠르기, slow 천천히, accent 'us'·'gb'(인식·목소리), dvoice 기기 목소리, vSrc 'dev'·'gc', gvoice 구글 목소리,
  // auto 문장이 나오면 먼저 들려주기, ko 우리말 뜻 보기, notes 발음 도움말 보기, warm 발음 포인트로 시작, rev 하루 복습 최대
  d.settings = Object.assign({ rate: 1, slow: 0.7, accent: 'us', dvoice: '', vSrc: 'dev', gvoice: '', auto: true, ko: true, notes: true, warm: true, rev: 12, theme: 'auto' }, obj(d.settings));
  if (!['us', 'gb'].includes(d.settings.accent)) d.settings.accent = 'us';
  if (d.settings.vSrc !== 'gc') d.settings.vSrc = 'dev';
  d.cycle = Math.max(1, d.cycle | 0);
  d.days = obj(d.days);       // '4' → { n 마친 횟수, at 마지막 날, sc 따라 말하기 평균, rc 우리말 보고 말하기 통과 수 }
  d.cards = obj(d.cards);     // '4-2' → { b 상자, d 다음 날, n, best, last, ok }
  d.log = obj(d.log);         // 날 번호 → { said 말한 횟수, sec 연습 초, done 그날 학습 마침 }
  d.streak = Object.assign({ last: 0, n: 0 }, obj(d.streak));
  d.weak = obj(d.weak);       // 낱말 → { n 틀림, ok 맞음, c 원인, g 들린 말, l 날 }
  d.focus = obj(d.focus);     // 발음 포인트 → { n 연습 횟수, l 날 }
  d.ses = d.ses && typeof d.ses === 'object' && Array.isArray(d.ses.steps) ? d.ses : null;
  d.mine = Array.isArray(d.mine) ? d.mine.filter(x => x && x.en) : [];
  return d;
}
let store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
let saveWarned = false;
function save() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); }
  catch (e) { if (!saveWarned) { saveWarned = true; toast('기록을 저장하지 못했어요(비공개 창이거나 저장 공간이 꽉 참). 이번에 연습한 것은 창을 닫으면 사라져요.', 6000); } }
}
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
