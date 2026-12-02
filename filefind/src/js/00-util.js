// ───────────────────────── 작은 도구 ─────────────────────────
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// h('button.cls#id', { onclick, title, ... }, 자식…) — 문자열 자식은 글(textContent)로만 넣는다
function h(tag, props, ...kids) {
  const m = tag.match(/^([a-z0-9]+)((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m ? m[1] : tag);
  if (m && m[2]) for (const p of m[2].match(/[.#][\w-]+/g)) { if (p[0] === '.') el.classList.add(p.slice(1)); else el.id = p.slice(1); }
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && k !== 'list' && k !== 'type' && !k.includes('-')) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
// 작은 그림(선 아이콘). d: path 들
function icon(name, size = 18) {
  const P = ICONS[name] || '';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false'); s.classList.add('ic');
  s.innerHTML = P;
  return s;
}
const ICONS = {
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2h8.8A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  x: '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  search: '<circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  gear: '<path d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M19.4 13.5l1.6 1.2-1.8 3.1-1.9-.7a7.6 7.6 0 0 1-2 1.2l-.3 2h-3.6l-.3-2a7.6 7.6 0 0 1-2-1.2l-1.9.7-1.8-3.1 1.6-1.2a7.5 7.5 0 0 1 0-2.9L3.4 9.3l1.8-3.1 1.9.7a7.6 7.6 0 0 1 2-1.2l.3-2h3.6l.3 2a7.6 7.6 0 0 1 2 1.2l1.9-.7 1.8 3.1-1.6 1.2a7.5 7.5 0 0 1 0 2.9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  help: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8v.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="16.9" r="1.1" fill="currentColor"/>',
  chev: '<path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  up: '<path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  down: '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  copy: '<rect x="8" y="8" width="11" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 15.5V5.5A1.5 1.5 0 0 1 6.5 4H15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  refresh: '<path d="M19 12a7 7 0 1 1-2.05-4.95M19 4.5V8h-3.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  file: '<path d="M6.5 3.5h7l4 4v12a1 1 0 0 1-1 1h-10a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z M13.5 3.5v4h4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
  save: '<path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  wrap: '<path d="M4 6h16M4 12h13a3 3 0 0 1 0 6h-4m0 0l2-2m-2 2l2 2M4 18h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
};

const fmtN = n => n.toLocaleString('ko-KR');
function fmtSize(b) {
  if (b < 1024) return b + 'B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(b < 10240 ? 1 : 0) + 'KB';
  if (b < 1024 * 1024 * 1024) return (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + 'MB';
  return (b / 1073741824).toFixed(1) + 'GB';
}
// 고친 때: 오늘은 시각, 올해는 월·일, 그 전은 연도까지
function fmtDate(ms) {
  if (!ms) return '';
  const d = new Date(ms), now = new Date();
  const p = n => String(n).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return `오늘 ${p(d.getHours())}:${p(d.getMinutes())}`;
  if (d.getFullYear() === now.getFullYear()) return `${d.getMonth() + 1}월 ${d.getDate()}일`;
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}
function fmtDateFull(ms) {
  const d = new Date(ms), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function fmtSec(ms) { return ms < 10 ? '0.01초 안' : ms < 1000 ? (ms / 1000).toFixed(ms < 100 ? 2 : 1) + '초' : ms < 60000 ? (ms / 1000).toFixed(1) + '초' : Math.round(ms / 1000) + '초'; }

// 글에 강조 구간(ranges: [[s,e] …])을 <mark> 로
function marked(text, ranges, cls) {
  const frag = document.createDocumentFragment();
  let at = 0;
  for (const [s, e] of ranges || []) {
    if (s > at) frag.append(text.slice(at, s));
    const m = document.createElement('mark');
    if (cls) m.className = cls;
    m.textContent = text.slice(s, e);
    frag.append(m);
    at = e;
  }
  if (at < text.length) frag.append(text.slice(at));
  return frag;
}

function debounce(fn, ms) {
  let t = 0;
  const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  d.cancel = () => clearTimeout(t);
  return d;
}
// 문자열 → 32비트 수(작업자 고르기)
function hash32(s) {
  let x = 2166136261;
  for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
  return x >>> 0;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));

let toastTimer = 0;
function toast(msg, ms = 2400) {
  let el = $('#toast');
  if (!el) { el = h('div#toast.toast', { role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

async function copyText(s, msg) {
  try { await navigator.clipboard.writeText(s); toast(msg || '복사했습니다'); return true; } catch (e) { /* 아래 */ }
  const ta = h('textarea', { value: s, style: { position: 'fixed', left: '-9999px', top: '0' } });
  document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* 없음 */ }
  ta.remove();
  toast(ok ? (msg || '복사했습니다') : '복사하지 못했습니다');
  return ok;
}

// 파일로 저장: 크롬·엣지는 저장 창(이름·위치를 고름), 그 밖에는 내려받기
async function download(name, text, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type });
  if (typeof window.showSaveFilePicker === 'function') {
    let fh;
    try { fh = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: 'CSV 파일', accept: { 'text/csv': ['.csv'] } }] }); }
    catch (e) { if (e && e.name === 'AbortError') return false; fh = null; }
    if (fh) {
      try { const w = await fh.createWritable(); await w.write(blob); await w.close(); toast('저장했습니다: ' + (fh.name || name)); return true; }
      catch (e) { toast('저장하지 못했습니다: ' + (e && e.message || e)); return false; }
    }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

// ───────────────────────── 설정(이 브라우저에 저장) ─────────────────────────
const PREF_KEY = 'filefind.prefs.v1';
const DEFAULT_SKIP = '.git, node_modules, .Rproj.user, renv, packrat, __pycache__, .venv, venv, .ipynb_checkpoints, $RECYCLE.BIN, System Volume Information';
const DEF = {
  exts: ['txt', 'sql', 'r', 'rmd'], custom: [], allFiles: false,
  cs: false, word: false, regex: false, mode: 'phrase', scope: 'both', since: 0,
  ctx: 0, sort: 'path', wrap: true,
  skip: DEFAULT_SKIP, skipDot: true, maxMB: 20, fallback: 'euc-kr', theme: 'auto',
  recentQ: [], lastQ: '', moreExt: false,
};
function loadPrefs() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}') || {}; } catch (e) { p = {}; }
  const out = { ...DEF };
  for (const k of Object.keys(DEF)) if (p[k] !== undefined && typeof p[k] === typeof DEF[k] && Array.isArray(p[k]) === Array.isArray(DEF[k])) out[k] = p[k];
  return out;
}
function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(S.prefs)); } catch (e) { /* 저장 못 해도 쓸 수는 있다 */ } }
