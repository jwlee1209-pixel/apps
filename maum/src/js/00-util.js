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
    else if (k === 'html') el.innerHTML = v;              // 앱 안에서 만든 고정 SVG 문자열만(들린 말·Claude 의 글은 늘 글자로 넣는다)
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : String(c)); }
  return el;
}
// 선 그림(24×24)
const IC = {
  back: '<path d="M15 5l-7 7 7 7"/>', close: '<path d="M6 6l12 12M18 6 6 18"/>', next: '<path d="M9.5 5.5l6.5 6.5-6.5 6.5"/>', down: '<path d="M6 9.5l6 6 6-6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', hush: '<path d="M4 12c2.200 3 4.900 4.500 8 4.500s5.800-1.500 8-4.500M12 16.500v3M6.600 15.300 5 17.800M17.400 15.300l1.600 2.500"/>', bright: '<path d="M3 12c2.400-3.800 5.400-5.700 9-5.700s6.600 1.900 9 5.700c-2.400 3.800-5.400 5.700-9 5.700S5.400 15.800 3 12z" stroke-linejoin="round"/><circle cx="12" cy="12" r="2.600"/>',
  mic: '<rect x="9" y="3" width="6" height="11.500" rx="3"/><path d="M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7"/>', stop: '<rect x="6.500" y="6.500" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
  ear: '<path d="M5.500 9.200a6.500 6.500 0 0 1 13 0c0 5.300-5.600 5.700-5.600 9.200a3.200 3.200 0 0 1-6.200 1"/><path d="M9.200 9.600a2.800 2.800 0 0 1 5.600 0c0 2.200-2.600 2.300-2.600 4.700"/>', heart: '<path d="M12 19.500s-7.500-4.500-7.500-10A4.200 4.200 0 0 1 12 6.800a4.200 4.200 0 0 1 7.500 2.700c0 5.500-7.500 10-7.500 10z" stroke-linejoin="round"/>', list: '<path d="M9 7h11M9 12h11M9 17h11"/><circle cx="4.800" cy="7" r="1.200" fill="currentColor" stroke="none"/><circle cx="4.800" cy="12" r="1.200" fill="currentColor" stroke="none"/><circle cx="4.800" cy="17" r="1.200" fill="currentColor" stroke="none"/>',
  star: '<path d="M12 4.200l2.400 5 5.500.700-4 3.800 1 5.400-4.900-2.700-4.900 2.700 1-5.400-4-3.800 5.500-.700z" stroke-linejoin="round"/>', starOn: '<path d="M12 4.200l2.400 5 5.500.700-4 3.800 1 5.400-4.900-2.700-4.900 2.700 1-5.400-4-3.800 5.500-.700z" stroke-linejoin="round" fill="currentColor"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>', big: '<path d="M14.500 4H20v5.500M20 4l-6.500 6.500M9.500 20H4v-5.500M4 20l6.500-6.500"/>', trash: '<path d="M4 7h16M9 7V4.500h6V7M6.500 7l1 13h9l1-13"/>', retry: '<path d="M4 12a8 8 0 1 0 2.400-5.700"/><path d="M4 4v4h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>', talk: '<path d="M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8a1.500 1.500 0 0 1-1.500 1.500h-7.500L7 20v-3.500H5A1.500 1.500 0 0 1 3.500 15V7A1.500 1.500 0 0 1 5 5.500z" stroke-linejoin="round"/>',
  person: '<circle cx="12" cy="8" r="3.800"/><path d="M4.500 20c.8-4 3.600-6 7.500-6s6.700 2 7.500 6"/>', knot: '<path d="M5 6.500h14M5 12h9M5 17.500h6"/><path d="M17 14.500v5M14.500 17h5"/>', why: '<path d="M5 4.500h9.500L19 9v10.500H5z" stroke-linejoin="round"/><path d="M8.500 11.500h7M8.500 15h5"/>',
  phone: '<rect x="6" y="2.500" width="12" height="19" rx="2.600"/><path d="M12 6.800v6.400M9.400 10.700 12 13.300l2.600-2.600M10.600 17.900h2.800"/>', copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 8.500V6A1.500 1.500 0 0 0 14 4.500H6A1.500 1.500 0 0 0 4.500 6v8A1.500 1.500 0 0 0 6 15.500h2.500"/>', share: '<path d="M12 3.500v11M8 7.500l4-4 4 4"/><path d="M8.500 10.500h-2v10h11v-10h-2"/>',
  mute: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor" stroke-linejoin="round"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>', sound: '<path d="M4 9.500h3.500L12 5.500v13l-4.500-4H4z" fill="currentColor" stroke-linejoin="round"/><path d="M15.500 9a4 4 0 0 1 0 6M18 6.500a7.500 7.500 0 0 1 0 11"/>', get: '<path d="M12 4v11M7.500 11 12 15.500l4.500-4.500M5 19.500h14"/>', call: '<path d="M6.500 4.500h3l1.500 4-2 1.500a11 11 0 0 0 5 5l1.500-2 4 1.500v3a2 2 0 0 1-2.200 2A15.500 15.500 0 0 1 4.500 6.700a2 2 0 0 1 2-2.200z" stroke-linejoin="round"/>',
};
const ic = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const icEl = (n, size) => h('span', { class: 'ic', html: ic(n, size) });
const btn = (id, text, onclick, cls = '', icon) => h('button', { id: id || null, type: 'button', class: ('btn ' + cls).trim(), onclick }, icon ? icEl(icon, 18) : null, text);
const iconBtn = (id, label, icon, onclick) => h('button', { id: id || null, type: 'button', class: 'iconbtn', 'aria-label': label, title: label, onclick, html: ic(icon) });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const WEB_URL = 'https://jwlee1209-pixel.github.io/apps/maum/', DIR_NAME = 'maum';
// 같은 주소의 다른 앱에 넣어 둔 Claude 키: 단추를 보일 때와 눌렀을 때만 읽는다(읽기만 한다)
const OTHER_KEYS = [['talk.key', '영어 통역'], ['tsuyaku.key', '일본어 통역'], ['kouyi.key', '중국어 통역'], ['deutsch.key', '독일어 통역'], ['espanol.key', '스페인어 통역'], ['francais.key', '불어 통역'], ['italiano.key', '이탈리아어 통역'], ['indonesia.key', '인도네시아어 통역'], ['nihongo.ai', '나란히 일본어']];

// 저장은 이 브라우저(localStorage)에만. 열쇠 이름을 바꾸지 말 것(쌓인 기록이 안 보이게 된다)
// 상대가 한 말은 저장하지 않는다: 대화는 화면을 여는 동안만 T.items 에 있다
const STORE_KEY = 'maum.v1';
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const listOf = (x, ok, max) => (Array.isArray(x) ? x.filter(y => y && typeof y === 'object' && ok(y)) : []).slice(0, max);
const KEEP_MAX = 200, OWN_MAX = 12, NOTE_KEEP = 60, LOG_MAX = 400;
function freshStore(d) {
  d = obj(d);
  // flow 이어 듣기, nopt 답 보기 수, mode 답 만드는 방식(fast·best), tone 내 말투(yo 해요체·ni 합니다체), me 나에 대해, size 글자, theme 밝기(auto·light·dark), buzz 답 보기가 나오면 살짝 떨림
  // eng 무엇으로 듣나(''=아직 고르지 않음·own 이 기기 안의 인식기·web 브라우저 인식기), dvoice 연습 상대의 목소리, psound 연습 상대의 말을 소리로
  d.settings = Object.assign({ flow: false, nopt: 4, mode: 'fast', tone: 'yo', me: '', size: 'm', theme: 'auto', buzz: true, eng: '', dvoice: '', psound: true }, obj(d.settings));
  const S = d.settings;
  S.nopt = oneOf(S.nopt, [3, 4, 5], 4); S.mode = oneOf(S.mode, ['fast', 'best'], 'fast'); S.tone = oneOf(S.tone, ['yo', 'ni'], 'yo'); S.size = oneOf(S.size, ['m', 'l', 'xl'], 'm'); S.theme = oneOf(S.theme, ['auto', 'light', 'dark'], 'auto');
  S.eng = oneOf(S.eng, ['', 'own', 'web'], ''); S.psound = S.psound !== false; S.flow = S.flow === true; S.buzz = S.buzz !== false; if (typeof S.me !== 'string') S.me = '';
  d.at = obj(d.at);                                          // 고른 자리 { p, w }
  d.quiet = d.quiet === true;                                // 조용한 화면
  d.seen = obj(d.seen);                                      // 한 번만 보이는 안내 { hello, hear, key }
  d.mine = listOf(d.mine, x => typeof x.s === 'string' && x.s, KEEP_MAX);      // 간직한 말 { id, s, k 단계(open·more·end·reply·mind), p, w, tag, from 고치기 전의 말, at }
  d.own = listOf(d.own, x => x.id && x.name && Array.isArray(x.who) && x.who.length, OWN_MAX);      // 직접 적은 자리(표의 자리와 같은 꼴)
  d.notes = listOf(d.notes, x => typeof x.what === 'string' && x.what, NOTE_KEEP);      // 이어 갈 이야기 { id, who, what, at }
  d.log = listOf(d.log, x => +x.at, LOG_MAX);                // 맺은 대화 { at, p, w, n 내가 건넨 말 수 }. 무슨 말을 했는지는 남기지 않는다
  d.intro = obj(d.intro);                                    // 내 소개 { name, work, why, like }
  d.use = obj(d.use);                                        // 내 키로 Claude 에게 물은 양 'YYYY-MM' → { n, qi, qo, di, do }
  return d;
}
let store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
let saveWarned = false;
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { if (!saveWarned) { saveWarned = true; toast('저장하지 못했어요(비공개 창이거나 저장 공간이 꽉 참). 창을 닫으면 사라져요.', 6000); } } }
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const monthKey = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
const dayLabel = t => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일`; };

let toastT = 0;
function toast(msg, ms = 2800) {
  let el = $('#toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), ms);
}
const THEME_BAR = { light: '#46374F', dark: '#2B2233', quiet: '#000000' };
function applyLook() {
  const r = document.documentElement, t = store.settings.theme, dark = t === 'dark' || t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches;
  r.dataset.theme = store.quiet ? 'quiet' : dark ? 'dark' : 'light';
  r.dataset.size = store.settings.size;
  const m = $('meta[name=theme-color]');
  if (m) m.content = THEME_BAR[r.dataset.theme];
}
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg, 3500); return true; }
  catch (e) {
    const ta = h('textarea', { class: 'offs', readonly: true }); ta.value = text; document.body.append(ta); ta.select();      // 복사 기능이 막힌 화면: 옛 방식으로 한 번 더
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove();
    toast(ok ? msg : '이 화면에서는 복사할 수 없어요. 글을 길게 눌러 복사하세요.', 4000);
    return ok;
  }
}
// 답 보기가 나왔다고 손에만 알린다(소리는 내지 않는다)
function buzz() { if (store.settings.buzz && navigator.vibrate) try { navigator.vibrate(35); } catch (e) { /* 무시 */ } }
// 화면이 꺼지지 않게(듣는 동안, 조용한 화면, 연습)
let lockWant = false, lock = null;
async function keepAwake() { lockWant = true; if (lock || !navigator.wakeLock || document.visibilityState !== 'visible') return; try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); if (!lockWant) letSleep(); } catch (e) { lock = null; } }
function letSleep() { lockWant = false; if (lock) { const l = lock; lock = null; l.release().catch(() => {}); } }

// 휴대폰의 ‘뒤로’ 단추로 앱이 닫히지 않고 열어 둔 것만 닫히게(크롬·엣지의 CloseWatcher, 없으면 그대로)
const BACK = {};
function disarmBack(k) { const w = BACK[k]; delete BACK[k]; if (w) try { w.destroy(); } catch (e) { /* 이미 닫힘 */ } }
function armBack(k, close) {
  disarmBack(k);
  if (typeof CloseWatcher === 'undefined') return;
  try { const w = new CloseWatcher(); BACK[k] = w; w.onclose = () => { if (BACK[k] === w) delete BACK[k]; close(); }; } catch (e) { /* 무시 */ }
}
// ── 창 하나 ── 닫으면 누른 단추로 돌아가고 Tab 은 창 안에서만 돈다. at 'drop' 이면 오른쪽 위(메뉴)
const DLG = { from: null, onClose: null };
function openDialog(box, onClose, at = '') {
  let host = $('#dialog');
  if (!host) { host = h('div', { id: 'dialog', class: 'dlg', hidden: true }); document.body.append(host); }
  if (host.hidden) DLG.from = document.activeElement;
  DLG.onClose = onClose || null;
  host.className = 'dlg' + (at ? ' ' + at : '');
  host.replaceChildren(box);
  host.hidden = false; host.scrollTop = 0;
  host.onclick = e => { if (e.target === host) closeDialog(); };
  host.onkeydown = e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeDialog(); return; }
    if (e.key !== 'Tab') return;
    const fs = $$('button,a[href],input,textarea,select', box).filter(x => !x.disabled), i = fs.indexOf(document.activeElement);
    if (!fs.length) return;
    e.preventDefault();
    fs[e.shiftKey ? (i <= 0 ? fs.length - 1 : i - 1) : (i + 1) % fs.length].focus();
  };
  armBack('dialog', closeDialog);
  box.setAttribute('tabindex', '-1');
  box.focus({ preventScroll: true });
}
function closeDialog() {
  const host = $('#dialog');
  if (!host || host.hidden) return;
  host.hidden = true;
  disarmBack('dialog');
  host.replaceChildren();
  const f = DLG.onClose, from = DLG.from;
  DLG.onClose = null; DLG.from = null;
  if (f) f();
  if (from && from.isConnected && from.focus) from.focus({ preventScroll: true });
}
const dialogOpen = () => { const d = $('#dialog'); return !!(d && !d.hidden); };
const dlgBox = (title, ...kids) => h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlgT' }, h('h2', { id: 'dlgT' }, title), ...kids);
function askFirst(title, text, yes, onYes) { openDialog(dlgBox(title, h('p', null, text), h('div', { class: 'dlgbtns' }, btn('dlgNo', '그만두기', closeDialog), btn('dlgYes', yes, () => { closeDialog(); onYes(); }, 'danger')))); }
// 여럿 가운데 하나 고르기
function seg(name, opts, now, onPick) { return h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name }, opts.map(([v, label]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === now), class: v === now ? 'on' : '', dataset: { v: String(v) }, onclick: () => onPick(v) }, label))); }
const linkTo = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
