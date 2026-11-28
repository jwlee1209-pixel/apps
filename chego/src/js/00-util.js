// 공통 도구
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
// 요소 만들기: h('li', { class: 'x', onclick: fn, text: '…' }, 자식…)
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;            // 앱이 만든 고정 문자열에만 쓴다
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}
const svgNS = 'http://www.w3.org/2000/svg';
function s(tag, attrs, ...kids) {
  const e = document.createElementNS(svgNS, tag);
  if (attrs) for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : String(c));
  return e;
}
const pad2 = n => String(n).padStart(2, '0');
function today() { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function stamp() { const d = new Date(); return `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}`; }
// 2026-11-28 → 2026.11.28
const fmtDate = s => s ? s.replace(/-/g, '.') : '';
const fmtCm = v => Number.isFinite(v) ? (Math.round(v * 10) / 10).toFixed(1) : '–';
const byName = (a, b) => a.name.localeCompare(b.name, 'ko') || a.id - b.id;   // 마명 가나다순
const METHOD = { ar: 'AR', photo: '사진', manual: '측정봉' };

let toastTimer = 0;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}
// 고르기 창: choices = [[값, 글, 'primary'|'danger'|''], …] — Promise<값|null>(취소·뒤로는 null)
function choose(msg, choices, cancelText = '취소') {
  const d = $('#dlgAsk');
  $('#askMsg').textContent = msg;
  const box = $('#askBtns');
  box.textContent = '';
  return new Promise(res => {
    let settled = false;
    const fin = v => { if (settled) return; settled = true; if (d.open) d.close(); res(v); };
    if (cancelText) box.append(h('button', { class: 'btn ghost', type: 'button', onclick: e => { e.preventDefault(); fin(null); } }, cancelText));
    for (const [v, label, kind] of choices) {
      box.append(h('button', { class: 'btn ' + (kind === 'danger' ? 'primary danger-bg' : kind || ''), type: 'button', dataset: { v: String(v) }, onclick: e => { e.preventDefault(); fin(v); } }, label));
    }
    d.addEventListener('close', () => fin(null), { once: true });
    openDialog(d);
  });
}
// 확인 창(네/아니오) — Promise<boolean>
const ask = (msg, okText = '확인', danger = false) => choose(msg, [[true, okText, danger ? 'danger' : 'primary']]).then(v => v === true);
// 글 한 줄 묻기 — Promise<string|null>
function askText(msg, value = '', numeric = false) {
  const d = $('#dlgText');
  $('#textMsg').textContent = msg;
  const inp = $('#textInput');
  inp.type = numeric ? 'number' : 'text';
  inp.inputMode = numeric ? 'decimal' : 'text';
  inp.step = numeric ? '0.1' : '';
  inp.value = value;
  return new Promise(res => {
    let settled = false;
    const fin = v => { if (settled) return; settled = true; if (d.open) d.close(); res(v); };
    $('#textOk').onclick = e => { e.preventDefault(); fin(inp.value.trim() || null); };
    $('#textNo').onclick = e => { e.preventDefault(); fin(null); };
    d.addEventListener('close', () => fin(null), { once: true });
    openDialog(d);
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  });
}
// 대화상자는 휴대폰 ‘뒤로’로도 닫히게 기록을 하나 넣는다
function openDialog(d) {
  if (!d.open) d.showModal();
  history.pushState({ ...(history.state || {}), dlg: d.id }, '');
  d.addEventListener('close', () => { if (history.state && history.state.dlg === d.id) history.back(); }, { once: true });
}

function download(blob, name) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
// 휴대폰 ‘공유’(카카오톡·메일·드라이브)로 파일 보내기. 못 하면 false
async function shareFile(blob, name, title) {
  try {
    const f = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return true; }
  return false;
}
// 이 주소를 크롬으로 열기(삼성 인터넷·카카오톡 안 브라우저에서). 크롬이 없으면 지금 브라우저에 그대로 남는다.
function openInChrome() {
  const url = location.href.replace(/#.*$/, '').replace(/[?&]from=[^&]*/, '');
  const ua = navigator.userAgent || '';
  const target = /KAKAOTALK/i.test(ua)
    ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url)
    : 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(url) + ';end';
  window.__lastExternal = target;
  location.href = target;
}
const vibrate = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 진동 없음 */ } };
const blobToDataUrl = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
async function dataUrlToBlob(u) { return (await fetch(u)).blob(); }
