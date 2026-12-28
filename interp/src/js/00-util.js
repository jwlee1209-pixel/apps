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
    else if (k === 'html') el.innerHTML = v;              // 앱 안에서 만든 고정 SVG 문자열만(들린 말·번역은 늘 글자로 넣는다)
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
  mic: '<rect x="9" y="3" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor" stroke="none"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  get: '<path d="M12 4v11M7.5 11 12 15.5l4.5-4.5M5 19.5h14"/>',
  plane: '<path d="M10.5 13.5 3.5 11l1.2-1.4 6.8.6 4.8-5.3c.8-.8 2-1.2 2.6-.7.6.6.2 1.8-.6 2.6L13 11.6l.6 6.8-1.4 1.2-2.4-7" stroke-linejoin="round"/><path d="m8.6 14.9-3.2.4"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  retry: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
  share: '<path d="M12 3.5v11M8 7.5l4-4 4 4"/><path d="M8.5 10.5h-2v10h11v-10h-2"/>',
  kbd: '<rect x="2.5" y="6" width="19" height="12.5" rx="2.5"/><path d="M6.3 10h.01M9.2 10h.01M12 10h.01M14.8 10h.01M17.7 10h.01M6.3 12.8h.01M17.7 12.8h.01M9 15.4h6"/>',
  big: '<path d="M14.5 4H20v5.5M20 4l-6.5 6.5M9.5 20H4v-5.5M4 20l6.5-6.5"/>',
  flip: '<path d="M4 9h14M14.5 5.5 18 9l-3.5 3.5M20 15.5H6M9.5 12 6 15.5 9.5 19"/>',
  phone: '<rect x="6" y="2.5" width="12" height="19" rx="2.6"/><path d="M12 6.8v6.4M9.4 10.7 12 13.3l2.6-2.6M10.6 17.9h2.8"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  dots: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  next: '<path d="M9.5 5.5l6.5 6.5-6.5 6.5"/>',
  fresh: '<path d="M20 12.5V17a2.5 2.5 0 0 1-2.5 2.5H8.5L4 22V7a2.5 2.5 0 0 1 2.5-2.5H12"/><path d="M17.8 2.8v7M14.3 6.3h7"/>',
};
const ic = (n, size = 22) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;
const icEl = (n, size) => h('span', { class: 'ic', html: ic(n, size) });

const WEB_URL = 'https://jwlee1209-pixel.github.io/apps/' + LANG.dir + '/';

// 저장은 이 브라우저(localStorage)에만. 열쇠 이름을 바꾸지 말 것(쌓인 기록이 안 보이게 된다)
const STORE_KEY = LANG.dir + '.v1';
const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
function freshStore(d) {
  d = obj(d);
  // auto 말한 뒤 저절로 이어 듣기, koAuto 자동 말하기(우리말로 말하면 고르지 않고 바로 외국어로), listen 상대 말 듣기(flow 단추를 누를 때까지 바로바로·turn 한마디씩), flowAsk 계속 듣는 중에도 답 보기를 만들지, nopt 답 보기 수, mode 번역 방식(''=fast·fast·best)
  // read 내 말에 한글 발음을 붙일지('ko' 한글·'' 끔), viaEn 기계 번역이면 가운데의 영어도 보일지, size 글자 크기, theme 밝기, rate 읽는 빠르기, vSrc 'dev' 기기 목소리·'gc' 구글, dvoice·gvoice 고른 목소리
  // me 내 소개, terms 용어, keep 대화 기록 남기기, mt 간이 번역(무료 번역 서버)을 켰는지, sex 말하는 사람('m'·'f': perdu·perdue 처럼 말끝이 달라지는 말), place 어디 말로 할지(스페인어: ''=스페인·'la' 중남미)
  // eng 상대 말 알아듣기(''=앱 인식기·web 브라우저 인식기), mine 내 우리말 알아듣기(''=브라우저 인식기, 안 되면 앱 인식기·own 늘 앱 인식기), kit 앱 인식기 받기(''=권함·no 권하지 않음)
  // way 번역을 누가 맡는지(''=Claude 를 쓸 수 있으면 Claude·own 늘 이 기기 안에서)
  d.settings = Object.assign({ auto: true, koAuto: false, listen: 'flow', flowAsk: false, nopt: 4, mode: '', way: '', read: 'ko', viaEn: true, size: 'm', theme: 'auto', rate: 1, vSrc: 'dev', dvoice: '', gvoice: '',
    me: '', terms: '', keep: true, mt: false, eng: '', mine: '', kit: '', sex: 'm', place: '' }, obj(d.settings));
  const S = d.settings;
  if (!['flow', 'turn'].includes(S.listen)) S.listen = 'flow';
  if (!['dev', 'gc'].includes(S.vSrc)) S.vSrc = 'dev';
  if (![3, 4, 5].includes(S.nopt)) S.nopt = 4;
  if (!['m', 'l', 'xl'].includes(S.size)) S.size = 'm';
  if (!['', 'fast', 'best'].includes(S.mode)) S.mode = '';
  if (S.eng !== 'web') S.eng = '';
  if (S.mine !== 'own') S.mine = '';
  if (S.way !== 'own') S.way = '';
  if (!['ko', ''].includes(S.read)) S.read = 'ko';
  if (S.sex !== 'f') S.sex = 'm';
  if (!LANG.places.some(p => p[0] === S.place)) S.place = '';
  S.viaEn = S.viaEn !== false;
  S.koAuto = S.koAuto === true;
  if (S.kit !== 'no') S.kit = '';
  for (const k of ['me', 'terms']) if (typeof S[k] !== 'string') S[k] = '';
  d.sit = sitOf(d.sit).id;
  d.note = typeof d.note === 'string' ? d.note : '';
  d.cur = cleanConv(d.cur);
  d.past = (Array.isArray(d.past) ? d.past.map(cleanConv).filter(Boolean) : []).slice(0, CONV_MAX);
  const lastAt = d.cur && d.cur.items.length ? +d.cur.items[d.cur.items.length - 1].at || 0 : 0;
  if (lastAt && Date.now() - lastAt > CONV_REST) { d.past = pushPast(d.past, d.cur); d.cur = null; }   // 오래 쉰 대화는 접어 두고 새로 시작
  d.use = obj(d.use);   // 내 키로 Claude 에게 물은 양 'YYYY-MM' → { n, qi, qo, di, do }
  d.introAt = d.introAt || '';   // 통역 앱 안내를 말한 대화 id
  // kitBoot 앱 인식기를 켜는 중(켜다가 화면이 통째로 죽었는지 보려고), kitDied 그렇게 죽은 적이 있는 것 { ear, ko, out, my }
  return d;
}
// 고른 곳과 말하는 사람: 상황 이름·예시 문구를 읽을 때마다 본다(core/08-pick.js)
let store = (() => { let d = null; try { d = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { d = null; } return freshStore(d); })();
let saveWarned = false;
function save() {
  const put = () => localStorage.setItem(STORE_KEY, JSON.stringify(store.settings.keep ? store : Object.assign({}, store, { cur: null, past: [] })));   // 기록 남기기를 끄면 대화는 화면에만
  try { put(); }
  catch (e) {
    // 저장 공간이 꽉 찼으면 오래된 대화부터 버리고 한 번 더
    if (store.past.length > 3) { store.past = store.past.slice(0, Math.ceil(store.past.length / 2)); try { put(); return; } catch (e2) { /* 아래 */ } }
    if (!saveWarned) { saveWarned = true; toast('대화를 저장하지 못했어요(비공개 창이거나 저장 공간이 꽉 참). 창을 닫으면 사라져요.', 6000); }
  }
}
let saveT = 0;
const saveSoon = () => { if (!saveT) saveT = setTimeout(() => { saveT = 0; save(); }, 1500); };   // 문장마다 번역이 들어올 때처럼 잦은 저장은 모아서
function cur() { if (!store.cur) store.cur = newConv(store.sit, Date.now()); return store.cur; }
const monthKey = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };

let toastT = 0;
function toast(msg, ms = 2800) {
  let el = $('#toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' }); document.body.append(el); }
  el.textContent = msg;
  el.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('on'), ms);
}
function applyLook() {
  const t = store.settings.theme, r = document.documentElement;
  r.dataset.theme = t === 'dark' || t === 'light' ? t : '';
  r.dataset.size = store.settings.size;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg, 3500); return true; }
  catch (e) {
    // 복사 기능이 막힌 화면: 옛 방식으로 한 번 더
    const ta = h('textarea', { class: 'offs', readonly: true }); ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    ta.remove();
    toast(ok ? msg : '이 화면에서는 복사할 수 없어요. 글을 길게 눌러 복사하세요.', 4000);
    return ok;
  }
}
// 숫자를 도드라지게 넣은 글
const rich = text => numSegs(text).map(s => (s.n ? h('mark', null, s.t) : s.t));

// 휴대폰의 ‘뒤로’ 단추로 앱이 닫히지 않고 열어 둔 것만 닫히게(크롬·엣지의 CloseWatcher, 없으면 그대로)
const BACK = {};
function disarmBack(k) { const w = BACK[k]; delete BACK[k]; if (w) try { w.destroy(); } catch (e) { /* 이미 닫힘 */ } }
function armBack(k, close) {
  disarmBack(k);
  if (typeof CloseWatcher === 'undefined') return;
  try { const w = new CloseWatcher(); BACK[k] = w; w.onclose = () => { if (BACK[k] === w) delete BACK[k]; close(); }; } catch (e) { /* 무시 */ }
}

// ── 창 하나(메뉴·상황 고르기·한 번 더 묻기·설치 안내). 닫으면 누른 단추로 돌아가고 Tab 은 창 안에서만 돈다. at 'drop' 이면 오른쪽 위(메뉴)
const DLG = { from: null, onClose: null };
function openDialog(box, onClose, at = '') {
  let host = $('#dialog');
  if (!host) { host = h('div', { id: 'dialog', class: 'dlg', hidden: true }); document.body.append(host); }
  if (host.hidden) DLG.from = document.activeElement;
  DLG.onClose = onClose || null;
  host.className = 'dlg' + (at ? ' ' + at : '');
  host.replaceChildren(box);
  host.hidden = false;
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

WHO.sex = () => store.settings.sex; WHO.place = () => store.settings.place;
