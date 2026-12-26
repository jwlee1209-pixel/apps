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
  back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', next: '<path d="M9 6l6 6-6 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  slow: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/><path d="M15.5 10.2a2.6 2.6 0 0 1 0 3.6"/>',
  mic: '<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="1" fill="currentColor" stroke="none"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', x: '<path d="M7 7l10 10M17 7 7 17"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  retry: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>', trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', load: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  share: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M8.5 10.5h-2v10h11v-10h-2"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5zM4 20.5A2.5 2.5 0 0 0 6.5 21H20"/>',
  swap: '<path d="M4 8.5h13M14 5l3.5 3.5L14 12M20 15.5H7M10 12l-3.5 3.5L10 19"/>',
  lips: '<path d="M2.5 12c2.2-3.2 4.6-5 6.6-5 1.2 0 1.9.8 2.9.8s1.7-.8 2.9-.8c2 0 4.4 1.8 6.6 5-2.4 3.6-5.6 5.5-9.5 5.5S4.9 15.6 2.5 12z"/><path d="M2.5 12c3.4.9 6.3 1.3 9.5 1.3s6.1-.4 9.5-1.3"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  box: '<rect x="4" y="9" width="16" height="11.5"/><path d="M6.5 6h11M9 3h6"/>', list: '<path d="M8.5 6h11M8.5 12h11M8.5 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
};
const ic = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const icEl = (n, size) => h('span', { class: 'ic', html: ic(n, size) });
const APP_ICON = '@ICON@';
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 저장(이 브라우저). 못 쓰면(비공개 창 등) 메모리에만
const STORE_KEY = 'hanasu.v1';
function freshStore(d) {
  d = obj(d);
  // beat 박 칸·높낮이, furi 후리가나, yomi 한글 발음, auto 문장이 나오면 먼저 들려주기, rate·slow 빠르기, rest 말이 끝났다고 보는 쉼(초), strict 채점 세기(0 너그럽게·1 보통·2 꼼꼼하게), rev 하루 복습 최대
  // eng 알아듣기('' 저절로: 앱 인식기 → 브라우저 → 스스로 확인, 'own'·'web'·'self'), kit 'no' 받기를 권하지 않음, vSrc 'dev'·'gc', vMix 여러 목소리, vDev·vGc 고른 목소리 차례
  d.settings = Object.assign({ beat: true, furi: true, yomi: true, auto: true, rate: 0.9, slow: 0.65, rest: 1.2, strict: 1, rev: 8, eng: '', kit: '', theme: 'auto', vSrc: 'dev', vMix: false, vDev: [], vGc: [] }, obj(d.settings));
  for (const k of ['vDev', 'vGc']) if (!Array.isArray(d.settings[k])) d.settings[k] = [];
  if (d.settings.vSrc !== 'gc') d.settings.vSrc = 'dev';
  d.units = obj(d.units);     // 말해 본 단원 '7' → { d 마지막 날, n 횟수, sc 따라 말하기 평균 }
  d.cards = obj(d.cards);     // 복습 카드 's:문장'·'p:문형' → { b 상자, d 다음 날, n, best, last, ok }
  d.fol = obj(d.fol);         // 문장 → 따라 말하기 점수 { b 최고, l 마지막, g 마지막이 잘 말함인지, n 횟수 }
  d.pts = obj(d.pts);         // 발음 포인트 → { n 횟수, l 마지막 날, ok, of }
  d.pats = obj(d.pats);       // 문형 → { n, l, w: { 낱말: 횟수 } }
  d.log = obj(d.log);         // 날 번호 → { said 말한 횟수, sec 연습 초, done 한 칸이라도 마침, blk { 칸: true } }
  d.day = d.day && typeof d.day === 'object' && Array.isArray(d.day.sents) ? d.day : null;      // 오늘의 15분(70-plan.js planDay)
  d.ses = d.ses && typeof d.ses === 'object' && Array.isArray(d.ses.steps) ? d.ses : null;       // 하던 연습
  d.rec = Array.isArray(d.rec) ? d.rec : [];      // 채점 기록(최근 300) { t 때, s 글, h 들린 글, sc 점수, n 숫자들, ok 맞게 말했다고 알림 }
  return d;
}
let store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
let saveWarned = false;
function save() {
  const days = Object.keys(store.log).map(Number).sort((a, b) => a - b);
  for (const k of days.slice(0, Math.max(0, days.length - 400))) delete store.log[k];
  if (store.rec.length > 300) store.rec = store.rec.slice(-300);
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { if (!saveWarned) { saveWarned = true; toast('기록을 저장하지 못했어요(비공개 창이거나 저장 공간이 꽉 참). 창을 닫으면 이번 연습이 사라져요.', 6000); } }
}
const today = () => dayNo();
function logToday() { const k = today(); return (store.log[k] = Object.assign({ said: 0, sec: 0, done: false, blk: {} }, obj(store.log[k]))); }
// 나란히 일본어에서 배운 단원 수(읽기만). 기록이 없으면 0
function learnedUnits() { try { const x = JSON.parse(localStorage.getItem('nihongo.v1') || 'null'); return x ? clamp(x.next | 0, 0, UNITS.length) : 0; } catch (e) { return 0; } }

let toastT = 0;
function toast(msg, ms = 2800) {
  let el = $('.toast');
  if (!el) { el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, ms);
}
// 아래에서 올라오는 창. build(box, close). 뒤로 단추·Esc·바깥을 눌러도 닫힌다
let sheetOpen = null, ownPop = 0;
function sheet(title, build, { onClose } = {}) {
  if (sheetOpen) sheetOpen();
  const from = document.activeElement;
  let closed = false;
  // pop: 휴대폰의 뒤로 단추로 닫히는 것. 아니면 창을 열 때 쌓은 기록 한 칸을 되돌린다
  const close = pop => { if (closed) return; closed = true; sheetOpen = null; bg.remove(); if (pop !== 'pop' && history.state && history.state.sheet) { ownPop++; history.back(); } if (onClose) onClose(); if (from && from.isConnected && from.focus) from.focus({ preventScroll: true }); };
  const box = h('div', { class: 'box', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '알림', tabindex: '-1' }, title ? h('h2', { text: title }) : null);
  const bg = h('div', { class: 'dlg', onclick: e => { if (e.target === bg) close(); } }, box);
  build(box, close);
  $('#layer').append(bg);
  box.focus({ preventScroll: true });
  try { history.pushState(Object.assign({}, history.state, { sheet: 1 }), ''); } catch (e) { /* 파일 판 등 */ }
  bg.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('button, a[href], input, select, textarea, summary')].filter(x => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement);
    if (!f.length) return;
    if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  });
  sheetOpen = close;
  return close;
}
function ask(title, text, { ok = '확인', cancel = '취소', danger = false } = {}) {
  return new Promise(res => sheet(title, (box, close) => {
    box.append(h('p', { text }), h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', text: cancel, onclick: () => { res(false); close(); } }),
      h('button', { class: 'btn' + (danger ? ' danger' : ' primary'), type: 'button', text: ok, onclick: () => { res(true); close(); } })));
  }, { onClose: () => res(false) }));
}
function seg(name, opts, cur, onPick) {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': name }), draw = v => $$('button', box).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
  for (const [v, t] of opts) box.append(h('button', { type: 'button', dataset: { v: String(v) }, text: t, onclick: () => { draw(v); onPick(v); } }));
  draw(cur);
  return box;
}
function switchRow(id, title, sub, on, onChange) {
  return h('label', { class: 'sw', for: id }, h('span', null, title, sub ? h('small', { text: sub }) : null), h('input', { type: 'checkbox', id, checked: on || null, onchange: e => onChange(e.target.checked) }));
}
function applyTheme() { const t = store.settings.theme; if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t); }
const fmtN = n => Number(n || 0).toLocaleString('ko-KR');
async function copyText(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg || '복사했어요.'); return true; } catch (e) { toast('복사하지 못했어요. 글을 길게 눌러 복사해 주세요.', 4000); return false; } }
// 어떤 기기·브라우저인지(나란히 일본어에서 옮김)
const DEV = (() => {
  const ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const brands = (navigator.userAgentData && navigator.userAgentData.brands) || [], edge = /Edg(?:A|iOS)?\//.test(ua), samsung = /SamsungBrowser\//.test(ua);
  return { ios, android, mobile: ios || android || /Mobile/.test(ua), chrome: +((/Chrome\/(\d+)/.exec(ua) || [])[1] || 0), other: edge || samsung || brands.length > 0 && !brands.some(b => b.brand === 'Google Chrome'), name: edge ? '엣지' : samsung ? '삼성 인터넷' : '' };
})();
// 안드로이드에서 이 화면을 크롬으로 여는 주소
const chromeUrl = () => (DEV.android && /^https?:$/.test(location.protocol) ? `intent://${location.host}${location.pathname}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome')};end` : '');
const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* 무시 */ } };
