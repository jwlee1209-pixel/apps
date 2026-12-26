// ───────────────────────── 홈 화면에 추가: 처음 화면 카드 · 안내 창 · 설정 칸(영어 입 트기 v2.1의 것을 옮겨 와 고침) ─────────────────────────
// 방법 고르기·안내 글은 src/core/98-install.js. 웹 주소로 연 휴대폰 브라우저에서만 카드가 보인다
const A2HS_KEY = 'hanasu.a2hs.v1';   // 카드를 숨길 때(이 시각까지). 이 브라우저에만 — 연습 기록과 따로
const A2ENV = a2hsEnvOf(navigator.userAgent, navigator.maxTouchPoints);
let installEvt = null, a2hsDone = false, a2gOpen = false;      // 크롬이 준 설치 창(한 번 쓰면 끝), 이번에 추가함, 안내가 열려 있음
const isStandalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
const webApp = () => window.isSecureContext && /^https?:$/.test(location.protocol) && !!document.querySelector('link[rel="manifest"]');
const a2hsOffer = () => webApp() && A2ENV.mobile && !isStandalone() && !a2hsDone;
const a2hsHidden = () => { try { return +localStorage.getItem(A2HS_KEY) > Date.now(); } catch (e) { return false; } };
const hideA2hs = days => { try { localStorage.setItem(A2HS_KEY, String(Date.now() + days * 864e5)); } catch (e) { /* 저장 못 하면 이번만 */ } };
const pageUrl = () => location.origin + location.pathname;
const hasRecords = () => Object.keys(store.log).length > 0;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (a2gOpen) openA2hsGuide(a2hsKindOf(A2ENV)); });
window.addEventListener('appinstalled', () => { installEvt = null; a2hsAdded(); toast('홈 화면에 추가했어요. 다음부터는 아이콘을 눌러 여세요.', 4000); });
function a2hsAdded() { a2hsDone = true; hideA2hs(3650); if (a2gOpen && sheetOpen) sheetOpen(); const c = $('#a2hsCard'); if (c) c.remove(); }
function installCard() {
  if (!a2hsOffer() || a2hsHidden()) return null;
  const sub = A2ENV.kakao ? '카카오톡에서는 휴대폰 브라우저로 옮겨서 추가해요' : A2ENV.inapp ? '앱 안 화면에서는 휴대폰 브라우저로 옮겨서 추가해요' : '아이콘을 눌러 앱처럼 바로 열어요';
  return h('div', { class: 'a2', id: 'a2hsCard' }, h('button', { type: 'button', id: 'btnA2hs', onclick: addToHome }, h('span', { class: 'mark', html: APP_ICON }), h('span', null, h('b', { text: '홈 화면에 추가' }), h('small', { text: sub }))),
    h('button', { class: 'iconbtn', type: 'button', id: 'btnA2hsX', 'aria-label': '홈 화면 추가 카드 닫기', html: ic('close', 18), onclick: () => { hideA2hs(A2HS_HIDE_DAYS); const c = $('#a2hsCard'); if (c) c.remove(); toast('설정에서 언제든 홈 화면에 추가할 수 있어요.', 3500); } }));
}
function addToHome() { if (A2ENV.inapp) { leaveInApp(); return; } if (installEvt) { promptInstall(); return; } openA2hsGuide(a2hsKindOf(A2ENV)); }
// 앱 안 화면 → 휴대폰 브라우저. 못 옮기면(모르는 앱이거나 2초 뒤에도 이 화면이면) 메뉴 안내
function leaveInApp() {
  const target = a2hsExternalOf(A2ENV, pageUrl()); if (!target) { openA2hsGuide('inapp'); return; }
  window.__lastExternal = target;   // 시험용
  try { location.href = target; } catch (e) { /* 아래에서 안내 */ }
  setTimeout(() => { if (document.visibilityState === 'visible') openA2hsGuide('inapp'); }, 2000);
}
async function promptInstall() {
  const ev = installEvt; if (!ev) { openA2hsGuide(a2hsKindOf(A2ENV)); return; }
  installEvt = null;   // 설치 창은 한 번만 띄울 수 있다
  try { await ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'accepted') { a2hsAdded(); toast('홈 화면에 추가하는 중이에요. 잠시 뒤 아이콘이 생겨요.', 4000); } } catch (e) { openA2hsGuide(a2hsKindOf(A2ENV)); }
}
// 다른 앱(카카오톡 등)에서 옮겨 왔으면(?add=home) 바로 안내를 띄운다
function initA2hs() {
  let q; try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('add') !== 'home') return;
  q.delete('add'); q.delete('openExternalBrowser'); const rest = q.toString();
  try { history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) { /* 주소는 그대로 */ }
  if (!webApp() || !A2ENV.mobile || isStandalone() || A2ENV.inapp) return;
  setTimeout(() => { if (!a2gOpen && !isStandalone() && !a2hsDone) openA2hsGuide(a2hsKindOf(A2ENV)); }, 600);
}
const a2hsSeg = x => (typeof x === 'string' ? x : x.b ? h('b', null, x.b) : x.k === 'share' ? h('span', { class: 'key', role: 'img', 'aria-label': '공유', html: ic('share', 16) }) : h('span', { class: 'key' }, x.k));
function openA2hsGuide(kind) {
  const quick = kind !== 'inapp' && !!installEvt, note = quick ? '' : a2hsNoteOf(kind, A2ENV, { has: hasRecords() });
  sheet('홈 화면에 추가', (box, close) => {
    a2gOpen = true; box.id = 'a2g';
    box.append(h('p', { text: quick ? '아래 단추를 누르면 바로 추가돼요. 다음부터는 홈 화면 아이콘으로 열어요.' : kind === 'inapp' ? `${A2ENV.kakao ? '카카오톡' : '앱'} 안 화면에서는 홈 화면에 추가할 수 없어요. 휴대폰 브라우저로 옮겨서 추가하세요.` : '한 번 추가하면 홈 화면 아이콘으로 바로 열리고, 주소창 없이 넓은 화면으로 써요.' }));
    if (!quick) box.append(h('ol', { class: 'a2g' }, a2hsStepsOf(kind, A2ENV).map(s => h('li', null, h('span', null, s.map(a2hsSeg))))));
    if (kind === 'inapp') box.append(h('p', { class: 'hint', text: pageUrl() }));
    if (note) box.append(h('p', { class: 'hint', text: note }));
    box.append(h('div', { class: 'row' }, kind === 'inapp' ? h('button', { class: 'btn', type: 'button', id: 'a2gCopy', onclick: () => copyText(pageUrl(), '주소를 복사했어요. 크롬이나 Safari 주소창에 붙여 넣으세요.') }, icEl('copy', 18), h('span', null, '주소 복사')) : null,
      h('button', { class: 'btn' + (quick ? '' : ' primary'), type: 'button', id: 'a2gClose', onclick: close }, h('span', null, quick ? '나중에' : '닫기')), quick ? h('button', { class: 'btn primary', type: 'button', id: 'a2gInstall', onclick: promptInstall }, h('span', null, '홈 화면에 추가')) : null));
  }, { onClose: () => { a2gOpen = false; } });
}
function a2hsSettings() {
  const box = h('section', { class: 'set', id: 'a2hsSet' }, h('h2', { class: 'sec', text: '홈 화면에 추가' })), p = t => h('p', { class: 'hint', text: t });
  if (isStandalone()) box.append(p('지금 홈 화면 앱으로 열려 있어요.'));
  else if (a2hsDone) box.append(p('홈 화면에 추가했어요. 다음부터는 아이콘을 눌러 여세요.'));
  else if (a2hsOffer()) box.append(p('휴대폰 홈 화면에 아이콘을 두고 앱처럼 바로 열 수 있어요.'), h('div', { class: 'row' }, h('button', { id: 'setA2hs', class: 'btn', type: 'button', onclick: addToHome }, icEl('plus', 18), h('span', null, '홈 화면에 추가'))));
  else if (webApp()) box.append(p('휴대폰에서 이 주소를 열면 홈 화면에 아이콘으로 둘 수 있어요. 컴퓨터의 크롬·엣지에서는 주소창 오른쪽의 설치 아이콘으로 설치해요.'));
  else box.append(h('p', { class: 'hint' }, '휴대폰 홈 화면에 아이콘으로 두려면 ', h('a', { href: WEB_URL, target: '_blank', rel: 'noopener' }, '웹 주소'), '를 휴대폰 브라우저(안드로이드는 크롬, 아이폰은 Safari)에서 열고 추가하세요. 기록은 따로예요.'));
  return box;
}
