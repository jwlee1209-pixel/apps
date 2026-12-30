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
  close: '<path d="M6 6l12 12M18 6 6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9.5 5.5l6.5 6.5-6.5 6.5"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke-linejoin="round"/>', stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
  moon: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z" stroke-linejoin="round"/>', book: '<path d="M4 5.5c3-1 5.5-.6 8 1.2 2.500-1.800 5-2.200 8-1.200v13c-3-1-5.500-.600-8 1.200-2.500-1.800-5-2.200-8-1.200zM12 6.700v13" stroke-linejoin="round"/>',
  rows: '<path d="M4 6.500h16M4 12h16M4 17.500h16" stroke-width="3"/>', ear: '<path d="M7 9a5 5 0 0 1 10 0c0 4-4 4.500-4 8a3 3 0 0 1-5.600 1.500M10 9.500a2 2 0 0 1 4 0c0 1.500-1.500 1.800-1.500 3.300"/>',
  care: '<path d="M12 20s-7.500-4.500-7.500-10A4.200 4.200 0 0 1 12 7.300 4.200 4.200 0 0 1 19.500 10c0 5.500-7.500 10-7.500 10z" stroke-linejoin="round"/><path d="M8.500 12h2l1-2 1.500 4 1-2h1.500"/>',
  get: '<path d="M12 4v11M7.500 11 12 15.500l4.500-4.500M5 19.500h14"/>', copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500V6A1.500 1.500 0 0 0 14 4.500H6A1.500 1.500 0 0 0 4.500 6v8A1.500 1.500 0 0 0 6 15.500h2.500"/>',
  share: '<path d="M12 3.500v11M8 7.500l4-4 4 4"/><path d="M8.500 10.500h-2v10h11v-10h-2"/>', phone: '<rect x="6" y="2.500" width="12" height="19" rx="2.600"/><path d="M12 6.800v6.400M9.400 10.700 12 13.300l2.600-2.600M10.600 17.900h2.800"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>', trash: '<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13"/>', plug: '<path d="M9 3v5M15 3v5M6.500 8h11v3.500a5.500 5.500 0 0 1-11 0zM12 17v4"/>',
};
const ic = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const icEl = (n, size) => h('span', { class: 'ic', html: ic(n, size) });
const btn = (text, onclick, cls = '', props = {}) => h('button', Object.assign({ type: 'button', class: ('btn ' + cls).trim(), onclick }, props), text);
const iconBtn = (id, label, icon, onclick) => h('button', { id, type: 'button', class: 'iconbtn', 'aria-label': label, title: label, onclick, html: ic(icon) });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const WEB_URL = 'https://jwlee1209-pixel.github.io/apps/sleep/';
// 설정은 localStorage 에, 밤의 기록과 코골이 소리는 IndexedDB ‘danjam’ 에(이 브라우저 안에만). 이름을 바꾸지 말 것(쌓인 기록이 안 보이게 된다)
const STORE_KEY = 'danjam.v1', ON_KEY = 'danjam.on';
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
function freshStore(d) {
  d = obj(d);
  // ready 처음 묻는 것을 마쳤는지, bed·up 눕고 일어나는 때(분), has 해당 사항, pap 양압기 ''(모름)·use·no, doc 검사 ''·book 예약함·test 받음·care 치료 중
  // voice 목소리 f·m, play 깼을 때 들려줄 것, noise 소리 종류, under 이야기 밑에 까는 소리, mins 저절로 꺼지는 때(분), vol 크기 0~1, first 누울 때도 틀기, again 화장실에서 돌아오면 틀기, ear 코골이 듣기, alarm 깨워 주기, theme 밝기, size 글자
  d.set = Object.assign({ ready: false, bed: 1410, up: 420, has: {}, pap: '', doc: '', voice: 'f', play: 'story', noise: 'low', under: true, mins: 20, vol: 0.6, first: true, again: true, ear: true, alarm: false, theme: '', size: 'm' }, obj(d.set));
  const S = d.set;
  S.has = obj(S.has);
  S.bed = clamp(S.bed | 0, 0, 1439); S.up = clamp(S.up | 0, 0, 1439);
  S.pap = oneOf(S.pap, ['use', 'no', ''], ''); S.doc = oneOf(S.doc, ['book', 'test', 'care', ''], '');
  S.voice = oneOf(S.voice, ['f', 'm'], 'f'); S.play = oneOf(S.play, PLAYS.map(p => p.id), 'story'); S.noise = oneOf(S.noise, NOISES.map(n => n.id), 'low');
  S.mins = oneOf(S.mins, [10, 15, 20, 30, 45, 60], 20); S.vol = clamp(+S.vol || 0.6, 0.05, 1); S.size = oneOf(S.size, ['m', 'l'], 'm');
  d.goal = d.goal && goalOf(d.goal.id) ? d.goal : null;      // 이번 주에 해 볼 것 { id, from }
  d.past = obj(d.past);                                      // 해 본 것 { id: 마친 날 }
  d.seen = obj(d.seen);                                      // 이야기를 마지막으로 들은 때
  d.prep = obj(d.prep);                                      // 저녁에 할 일에 친 표시 { id 저녁 날짜, done: [] }
  d.tips = obj(d.tips);                                      // 한 번만 보이는 안내
  return d;
}
let store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
const S = () => store.set;
let saveWarned = false;
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { if (!saveWarned) { saveWarned = true; toast('설정을 저장하지 못했어요(비공개 창이거나 저장 공간이 꽉 참).', 6000); } } }

// ── 밤의 기록 ──
const NIGHTS = new Map();
const DB = {
  p: null, off: false,
  open() { return this.p || (this.p = new Promise((ok, no) => { const q = indexedDB.open('danjam', 1); q.onupgradeneeded = () => { q.result.createObjectStore('nights', { keyPath: 'id' }); q.result.createObjectStore('clips', { keyPath: 'key' }); }; q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); })); },
  async run(st, mode, f) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction(st, mode), q = f(t.objectStore(st)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); },
};
async function loadNights() {
  try { for (const n of await DB.run('nights', 'readonly', s => s.getAll())) NIGHTS.set(n.id, n); } catch (e) { DB.off = true; toast('이 창에서는 기록을 남길 수 없어요. 비공개 창이 아닌 곳에서 열어 주세요.', 7000); }
}
const allNights = () => [...NIGHTS.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
const lastNight = () => slept(allNights()).filter(n => n.up).pop() || null;
async function putNight(n) { NIGHTS.set(n.id, n); if (!DB.off) try { await DB.run('nights', 'readwrite', s => s.put(n)); } catch (e) { if (!saveWarned) { saveWarned = true; toast('기록을 저장하지 못했어요. 저장 공간을 확인해 주세요.', 6000); } } }
async function dropNight(id) { NIGHTS.delete(id); await dropClips(c => c.night === id); if (!DB.off) await DB.run('nights', 'readwrite', s => s.delete(id)).catch(() => {}); }
const putClip = c => (DB.off ? Promise.resolve() : DB.run('clips', 'readwrite', s => s.put(c)).catch(() => {}));
const clipsOf = async id => { if (DB.off) return []; try { return (await DB.run('clips', 'readonly', s => s.getAll(IDBKeyRange.bound(id + '#', id + '#\uffff')))).sort((a, b) => a.t - b.t); } catch (e) { return []; } };
async function dropClips(f) { if (DB.off) return; try { const all = await DB.run('clips', 'readonly', s => s.getAll()), bad = all.filter(f); if (bad.length) await DB.run('clips', 'readwrite', s => { for (const c of bad) s.delete(c.key); }); } catch (e) { /* 다음에 */ } }
const CLIP_DAYS = 14;      // 코골이 소리는 이만큼만 두고 지운다(☆ 표시한 것은 남긴다)
const sweepClips = () => { const old = addDays(nightId(Date.now()), -CLIP_DAYS); return dropClips(c => !c.keep && c.night < old); };

let toastT = 0;
function toast(msg, ms = 2800) {
  let el = $('#toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
}
// 저녁 7시부터 아침 6시까지는 저절로 어두운 화면(고른 것이 있으면 그것)
function applyLook() { const r = document.documentElement, t = S().theme, H = new Date().getHours(), dark = t ? t === 'dark' : H >= 19 || H < 6 || matchMedia('(prefers-color-scheme: dark)').matches; r.dataset.theme = dark ? 'dark' : 'light'; r.dataset.size = S().size; const m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#0E1328' : '#E7EBF2'; }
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
// 시각 고르기: 10분씩 앞뒤로, 눌러서 바로 고를 수도
function clockPick(id, label, min, onpick) {
  let v = min; const inp = h('input', { type: 'time', id, value: `${p2(Math.floor(v / 60))}:${p2(v % 60)}`, 'aria-label': label, onchange: e => { const m = /^(\d\d):(\d\d)/.exec(e.target.value); if (!m) return; v = +m[1] * 60 + +m[2]; show(); onpick(v); } });
  const txt = h('b', { class: 'ctext' }), show = () => { txt.textContent = clockText(v); inp.value = `${p2(Math.floor(v / 60))}:${p2(v % 60)}`; }, step = d => () => { v = mod(Math.round((v + d) / 10) * 10, DAYM); show(); onpick(v); };
  show();
  return h('div', { class: 'cpick' }, h('span', { class: 'clab' }, label), h('div', { class: 'cbox' }, h('button', { type: 'button', class: 'cstep', 'aria-label': `${label} 10분 앞으로`, onclick: step(-10) }, '−'), h('div', { class: 'cval' }, txt, inp), h('button', { type: 'button', class: 'cstep', 'aria-label': `${label} 10분 뒤로`, onclick: step(10) }, '+')));
}
