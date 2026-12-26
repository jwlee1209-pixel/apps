// ───────────────────────── 화면 도우미·저장 ─────────────────────────
const $ = (q, el = document) => el.querySelector(q);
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
// 그림(선 그림, 24×24)
const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke-linejoin="round"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  next: '<path d="M9 6l6 6-6 6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  retry: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  load: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>',
};
const ic = (n, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;

// 저장(이 브라우저). 못 쓰면(비공개 창 등) 메모리에만
const STORE_KEY = 'nihongo.v1';
function freshStore(d) {
  d = d && typeof d === 'object' ? d : {};
  // lvPick 실시간 자막의 듣는 곳('tube' 앱 안의 유튜브·'tab' 컴퓨터 소리·'mic' 마이크·'' 저절로. v1.4의 lvSrc 는 유튜브가 없을 때 고른 것이라 쓰지 않는다), lvTube 고른 방송(영상 번호, 'url' 이면 lvUrl 의 주소), lvEar 무엇으로 알아듣나('' 앱 안 인식기·'web' 브라우저), lvKoOwn 앱 안 번역기를 쓸지, lvLocal 브라우저 인식기로 들을 때 이 컴퓨터 안에서 알아듣기, lvView 보이는 글('both'·'ja'·'ko'), lvSize 글자 크기, lvTopic 듣는 주제(Claude 번역에만)
  // vSrc 소리 내는 곳('dev' 기기·'gc' 구글 클라우드), vMix 여러 목소리로 듣기, vDev·vGc 고른 목소리 차례(비면 자동)
  d.settings = Object.assign({ yomi: true, furi: true, auto: true, rate: 0.9, kana: true, theme: 'auto', subMT: true, subRep: 2, subSong: false, subHide: false, subHideJa: false, lvPick: '', lvTube: '', lvUrl: '', lvEar: '', lvKoOwn: true, lvLocal: false, lvView: 'both', lvSize: 1, lvTopic: '', vSrc: 'dev', vMix: true, vDev: [], vGc: [] }, d.settings || {});
  for (const k of ['vDev', 'vGc']) if (!Array.isArray(d.settings[k])) d.settings[k] = [];
  if (d.settings.vSrc !== 'gc') d.settings.vSrc = 'dev';
  d.cards = d.cards && typeof d.cards === 'object' ? d.cards : {};   // 낱말 → { b 상자, d 다음 날, n 푼 수, w 틀린 수, l 마지막 날 }
  d.kana = d.kana && typeof d.kana === 'object' ? d.kana : {};       // 가나 → { b, d }
  d.next = d.next | 0;                                                // 다음에 배울 단원(0부터)
  d.kanaNext = d.kanaNext | 0;                                        // 다음에 배울 가나 묶음
  d.units = d.units || {};                                            // 배운 단원 → 날
  d.days = d.days || {};                                              // 날 → { n 푼 문제, ok 맞힌 문제, done 오늘 학습 마침 }
  d.streak = d.streak || { last: 0, n: 0 };
  d.ses = d.ses || null;                                              // 하던 학습(이어 하기)
  d.subs = d.subs && typeof d.subs === 'object' ? d.subs : {};       // 애니 자막별 기록 → { name, at 마지막 줄, mk 줄 → 1 들음·2 다시, off 자막 시간, ts }
  d.saved = Array.isArray(d.saved) ? d.saved : [];                    // 자막에서 모은 문장(애니·실시간)
  d.kuro = !!d.kuro;                                                  // 읽기 사전을 내려받은 적 있음
  return d;
}
const store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* 꽉 차면 그만 */ } }

let toastT = 0;
function toast(msg, ms = 2400) {
  let el = $('.toast');
  if (!el) { el = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.hidden = true; }, ms);
}
// 아래에서 올라오는 칸
function sheet(title, build, { onClose } = {}) {
  const layer = $('#layer');
  let closed = false;
  const close = () => { if (closed) return; closed = true; bg.remove(); if (onClose) onClose(); };
  const box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '알림' }, title ? h('h2', { text: title }) : null);
  const bg = h('div', { class: 'sheet-bg', onclick: e => { if (e.target === bg) close(); } }, box);
  build(box, close);
  layer.append(bg);
  const f = box.querySelector('button, input, select, textarea');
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
function switchRow(title, sub, checked, onChange) {
  const id = 'sw' + Math.random().toString(36).slice(2, 8);
  return h('label', { class: 'switch', for: id }, h('span', null, title, sub ? h('small', { text: sub }) : null),
    h('input', { type: 'checkbox', id, checked: checked || null, onchange: e => onChange(e.target.checked) }));
}
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
function applyTheme() {
  const t = store.settings.theme;
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
}
