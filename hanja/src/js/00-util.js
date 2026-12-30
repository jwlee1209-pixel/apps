// ───────────────────────── 화면 도우미·저장 ─────────────────────────
const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
function h(tagName, props, ...kids) {
  const el = document.createElement(tagName);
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
const NS = 'http://www.w3.org/2000/svg';
function sv(tagName, props, ...kids) { const el = document.createElementNS(NS, tagName); for (const k in props || {}) if (props[k] != null) el.setAttribute(k, props[k]); for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : String(c)); return el; }
// 선 그림(24×24)
const IC = {
  close: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9.500 5.500l6.500 6.500-6.500 6.500"/>', check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>',
  undo: '<path d="M8.500 5 4.500 9l4 4"/><path d="M5 9h8.500a5.500 5.500 0 0 1 0 11H9"/>', find: '<circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5"/>',
  study: '<path d="M5 4h14v16H5z"/><path d="M12 4v16M5 12h14" stroke-dasharray="1.500 2.600"/>', exam: '<path d="M6 3.500h12v17H6z"/><path d="M9 8.500h6M9 12.500h6M9 16.500h3"/>', book: '<path d="M4 5.500c3-1 5.500-.600 8 1.200 2.500-1.800 5-2.200 8-1.200v13c-3-1-5.500-.600-8 1.200-2.500-1.800-5-2.200-8-1.200zM12 6.700v13"/>',
  log: '<path d="M4 20h16M6.500 20v-6M11 20V9M15.500 20v-8M20 20V5"/>', pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>', play: '<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>',
  get: '<path d="M12 4v11M7.500 11 12 15.500l4.500-4.500M5 19.500h14"/>', put: '<path d="M12 15.500v-11M7.500 8.500 12 4l4.500 4.500M5 19.500h14"/>', copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500V6A1.500 1.500 0 0 0 14 4.500H6A1.500 1.500 0 0 0 4.500 6v8A1.500 1.500 0 0 0 6 15.500h2.500"/>',
  share: '<path d="M12 3.500v11M8 7.500l4-4 4 4"/><path d="M8.500 10.500h-2v10h11v-10h-2"/>', phone: '<rect x="6" y="2.500" width="12" height="19" rx="2.600"/><path d="M12 6.800v6.400M9.400 10.700 12 13.300l2.600-2.600M10.600 17.900h2.800"/>', trash: '<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13"/>',
  // 채점 표시: 맞음 ○, 가물가물 △, 틀림 ／
  o: '<path d="M12.600 3.800c-5-.500-8.700 3.400-8.600 8.300.100 4.700 3.700 8.200 8.200 8.100 4.700-.100 8.200-3.900 7.900-8.600-.300-4.300-3.600-7.700-8.600-7.600"/>', d: '<path d="M12.300 4 3.800 19.200l16.600-.300z"/>', x: '<path d="M18.500 4 5.500 20"/>',
};
const ic = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const icEl = (n, size) => h('span', { class: 'ic', html: ic(n, size) });
const btn = (text, onclick, cls = '', props = {}) => h('button', Object.assign({ type: 'button', class: ('btn ' + cls).trim(), onclick }, props), text);
const iconBtn = (id, label, icon, onclick) => h('button', { id, type: 'button', class: 'iconbtn', 'aria-label': label, title: label, onclick, html: ic(icon) });

const WEB_URL = 'https://jwlee1209-pixel.github.io/apps/hanja/';
// 기록은 모두 이 브라우저의 localStorage 에. 이름을 바꾸지 말 것(쌓인 기록이 안 보이게 된다)
const STORE_KEY = 'hanja.v1', MOCK_KEY = 'hanja.mock.v1';
let store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
const S = () => store.set, nowMin = () => Math.floor(Date.now() / 60000);
let saveWarned = false, saveT = 0;
function saveNow() { clearTimeout(saveT); saveT = 0; try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { if (!saveWarned) { saveWarned = true; toast('이 창에서는 기록이 남지 않아요. 미리보기나 비공개 창이면 내려받은 파일을 크롬으로 여세요.', 7000); } } }
function save() { if (!saveT) saveT = setTimeout(saveNow, 400); }          // 잇달아 바뀌는 것은 모아서 한 번에
window.addEventListener('pagehide', () => { if (saveT) saveNow(); });
const loadMock = () => { try { const m = JSON.parse(localStorage.getItem(MOCK_KEY) || 'null'); return m && Array.isArray(m.qs) && Array.isArray(m.ans) ? m : null; } catch (e) { return null; } };
function saveMock(m) { try { if (m) localStorage.setItem(MOCK_KEY, JSON.stringify(m)); else localStorage.removeItem(MOCK_KEY); } catch (e) { /* 이어 풀기만 안 된다 */ } }

let toastT = 0;
function toast(msg, ms = 2800) {
  let el = $('#toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
}
const darkNow = () => (S().theme ? S().theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches);
function applyLook() { const r = document.documentElement, dark = darkNow(); r.dataset.theme = dark ? 'dark' : 'light'; r.dataset.size = S().size; const m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#191B1D' : '#E9EBE6'; }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyLook());
async function copyText(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg, 3500); return true; } catch (e) { toast('이 화면에서는 복사할 수 없어요. 글을 길게 눌러 복사하세요.', 4000); return false; } }
function saveFile(name, data, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = h('a', { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); }

// 휴대폰의 ‘뒤로’ 단추로 앱이 닫히지 않고 열어 둔 것만 닫히게(크롬·엣지의 CloseWatcher, 없으면 그대로)
const BACK = {};
function disarmBack(k) { const w = BACK[k]; delete BACK[k]; if (w) try { w.destroy(); } catch (e) { /* 이미 닫힘 */ } }
function armBack(k, close) { disarmBack(k); if (typeof CloseWatcher === 'undefined') return; try { const w = new CloseWatcher(); BACK[k] = w; w.onclose = () => { if (BACK[k] === w) delete BACK[k]; close(); }; } catch (e) { /* 무시 */ } }
// ── 창 하나 ── 닫으면 누른 단추로 돌아가고 Tab 은 창 안에서만 돈다
const DLG = { from: null, onClose: null };
function openDialog(box, onClose) {
  let host = $('#dialog');
  if (!host) { host = h('div', { id: 'dialog', class: 'dlg', hidden: true }); document.body.append(host); }
  if (host.hidden) DLG.from = document.activeElement;
  DLG.onClose = onClose || null;
  host.replaceChildren(box); host.hidden = false; host.scrollTop = 0;
  host.onclick = e => { if (e.target === host) closeDialog(); };
  host.onkeydown = e => {
    e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); closeDialog(); return; }
    if (e.key !== 'Tab') return;
    const fs = $$('button,a[href],input,select', box).filter(x => !x.disabled), i = fs.indexOf(document.activeElement);
    if (!fs.length) return;
    e.preventDefault(); fs[e.shiftKey ? (i <= 0 ? fs.length - 1 : i - 1) : (i + 1) % fs.length].focus();
  };
  armBack('dialog', closeDialog);
  box.setAttribute('tabindex', '-1'); box.focus({ preventScroll: true });
}
function closeDialog() {
  const host = $('#dialog');
  if (!host || host.hidden) return;
  host.hidden = true; disarmBack('dialog'); host.replaceChildren();
  const f = DLG.onClose, from = DLG.from; DLG.onClose = null; DLG.from = null;
  if (f) f();
  if (from && from.isConnected && from.focus) from.focus({ preventScroll: true });
}
const dialogOpen = () => { const d = $('#dialog'); return !!(d && !d.hidden); };
const dlgBox = (title, ...kids) => h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlgT' }, h('h2', { id: 'dlgT' }, title), ...kids);
function askFirst(title, text, yes, onYes, danger) { openDialog(dlgBox(title, h('p', null, text), h('div', { class: 'dlgbtns' }, btn('그만두기', closeDialog), btn(yes, () => { closeDialog(); onYes(); }, danger ? 'danger' : 'primary', { id: 'dlgYes' })))); }
// 여럿 가운데 하나 고르기
function seg(id, items, now, onpick, label) {
  const box = h('div', { id, class: 'seg', role: 'radiogroup', 'aria-label': label });
  for (const [v, t] of items) box.append(h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === now), class: v === now ? 'on' : '', dataset: { v }, onclick: () => { for (const b of $$('button', box)) { const on = b.dataset.v === String(v); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); } onpick(v); } }, t));
  return box;
}
const check = (id, on, title, sub, onpick) => h('label', { class: 'crow' }, h('input', { type: 'checkbox', id, checked: on ? true : null, onchange: e => onpick(e.target.checked) }), h('span', null, h('b', null, title), sub ? h('small', null, sub) : null));
// − 12 + 처럼 수를 고르기
function stepper(id, v, { min = 0, max = 99, step = 1, unit = '자', label }, onpick) {
  const out = h('b', { class: 'stv', 'aria-live': 'polite' }), show = () => { out.textContent = `${v}${unit}`; };
  const move = d => () => { v = clamp(v + d * step, min, max); show(); onpick(v); }; show();
  return h('div', { class: 'step', id }, h('button', { type: 'button', 'aria-label': `${label} 줄이기`, onclick: move(-1) }, '−'), out, h('button', { type: 'button', 'aria-label': `${label} 늘리기`, onclick: move(1) }, '+'));
}
const comma = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
const dateText = s => { const [y, m, d] = s.split('-').map(Number); return `${m}월 ${d}일`; };
const josa = (w, a, b) => (tailOf(w) > 0 ? a : b);          // 받침이 있으면 a
