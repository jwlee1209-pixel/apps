// ───────────────────────── 화면 도우미 ─────────────────────────
const $ = (s, el = document) => el.querySelector(s);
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
const SVGNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  if (attrs) for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return el;
}
// 그림(선 그림, 24×24)
const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  map: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/><path d="M6.5 6.5h3v3h-3z" fill="currentColor" stroke="none"/><path d="M14.5 14.5h3v3h-3z" fill="currentColor" stroke="none"/>',
  pass: '<path d="M5 12h11"/><path d="m12 7 5 5-5 5"/><path d="M20 5v14"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  flag: '<path d="M6 21V4M6 4h11l-2 4 2 4H6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  first: '<path d="M6 5v14M18 6l-8 6 8 6"/>',
  last: '<path d="M18 5v14M6 6l8 6-8 6"/>',
  prev: '<path d="M15 6l-6 6 6 6"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
  puzzle: '<path d="M10 3h4v3a2 2 0 1 0 4 0V3h3v7h-3a2 2 0 1 0 0 4h3v7h-7v-3a2 2 0 1 0-4 0v3H3v-7h3a2 2 0 1 0 0-4H3V3z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  coord: '<path d="M4 20V4M4 20h16"/><path d="M8 8h.01M12 12h.01M16 16h.01"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  retry: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const ic = (n, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;

// 저장(이 브라우저). 못 쓰면(비공개 창 등) 메모리에만
const STORE_KEY = 'baduk.v1';
const store = (() => {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; }
  d = d && typeof d === 'object' ? d : {};
  d.settings = Object.assign({ size: 9, color: 'B', level: 2, handicap: 0, confirm: 'auto', coords: true, sound: true, wrbar: true, numbers: false, theme: 'auto' }, d.settings || {});
  d.games = Array.isArray(d.games) ? d.games : [];
  d.lessons = d.lessons || {};
  d.probs = d.probs || {};
  return d;
})();
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* 꽉 차면 그만 */ } }

let toastT = 0;
function toast(msg, ms = 2400) {
  let el = $('.toast');
  if (!el) { el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, ms);
}

// 돌 놓는 소리: 짧은 나무 소리(합성)
let actx = null;
function clack() {
  if (!store.settings.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain(), f = actx.createBiquadFilter();
    o.type = 'triangle'; o.frequency.setValueAtTime(950, t); o.frequency.exponentialRampToValueAtTime(380, t + 0.05);
    f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(f).connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.1);
  } catch (e) { /* 소리 없이 */ }
}

// 아래에서 올라오는 칸
function sheet(title, build, { onClose } = {}) {
  const layer = $('#layer');
  const close = () => { bg.remove(); if (onClose) onClose(); };
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, title ? h('h2', { text: title }) : null);
  const bg = h('div', { class: 'sheet-bg', onclick: e => { if (e.target === bg) close(); } }, box);
  build(box, close);
  layer.append(bg);
  const f = box.querySelector('button, input, select');
  if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 무시 */ }
  bg.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  return close;
}
function ask(text, { ok = '확인', cancel = '취소', danger = false } = {}) {
  return new Promise(res => {
    sheet('', (box, close) => {
      box.append(h('p', { style: 'margin:0 0 16px;font-size:17px;font-weight:700', text }),
        h('div', { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: () => { res(false); close(); }, text: cancel }),
          h('button', { class: 'btn btn--primary', type: 'button', style: danger ? 'background:var(--bad);border-color:var(--bad)' : null, onclick: () => { res(true); close(); }, text: ok })));
    }, { onClose: () => res(false) });
  });
}
function seg(options, value, onChange, label) {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': label || '' });
  const draw = v => box.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
  for (const [v, t] of options) box.append(h('button', { type: 'button', dataset: { v: String(v) }, text: t, onclick: () => { draw(v); onChange(v); } }));
  draw(value);
  return box;
}
const fmtDate = ts => { const d = new Date(ts); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const colorName = c => (c === BLACK ? '흑' : '백');
const pct = v => `${Math.round(v * 100)}%`;
