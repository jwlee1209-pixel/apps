// ───────────────────────── 홈 화면에 추가(v2.1): 처음 화면 카드 · 안내 창 · 설정 칸 ─────────────────────────
// 방법 고르기·안내 글은 src/core/98-install.js. 웹 주소로 연 휴대폰 브라우저에서만 카드가 보인다
// (내려받은 파일·Claude 아티팩트·이미 홈 화면 앱으로 연 때·컴퓨터에서는 보이지 않는다)
const A2HS_KEY = 'speak.a2hs.v1';   // 카드를 숨길 때(이 시각까지). 이 브라우저에만 — 연습 기록(store)과 따로
const A2ENV = a2hsEnvOf(navigator.userAgent, navigator.maxTouchPoints);
// 앱 아이콘(src/web/icon.svg 와 같은 그림): 보라 바탕 + 말풍선 + 강세 리듬 막대
const APP_MARK = '<svg viewBox="0 0 512 512" aria-hidden="true"><rect width="512" height="512" rx="112" fill="#5B3FD9"/><path d="M152 112h208a56 56 0 0 1 56 56v136a56 56 0 0 1-56 56H226l-74 62v-62a56 56 0 0 1-56-56V168a56 56 0 0 1 56-56z" fill="none" stroke="#fff" stroke-width="26" stroke-linejoin="round"/><path d="M178 214v44M282 214v44" stroke="#fff" stroke-width="30" stroke-linecap="round"/><path d="M230 174v124M334 174v124" stroke="#FFB547" stroke-width="30" stroke-linecap="round"/></svg>';
let installEvt = null;   // 크롬이 준 설치 창(한 번 쓰면 끝)
let a2g = null;          // 열려 있는 안내 { kind }
let a2hsDone = false;    // 이번에 홈 화면에 추가함

const isStandalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
// 웹 주소(https)로 열었고 앱 설명서(manifest)가 있을 때만 홈 화면에 추가할 수 있다
const webApp = () => !IN_CLAUDE && window.isSecureContext && /^https?:$/.test(location.protocol) && !!document.querySelector('link[rel="manifest"]');
const a2hsOffer = () => webApp() && A2ENV.mobile && !isStandalone() && !a2hsDone;   // 휴대폰에서만(컴퓨터는 주소창의 설치 아이콘)
const a2hsHidden = () => { try { return +localStorage.getItem(A2HS_KEY) > Date.now(); } catch (e) { return false; } };
const hideA2hs = days => { try { localStorage.setItem(A2HS_KEY, String(Date.now() + days * 864e5)); } catch (e) { /* 저장 못 하면 이번만 */ } };
const pageUrl = () => location.origin + location.pathname;
const hasRecords = () => Object.keys(store.log).length > 0 || store.mine.length > 0 || store.evals.length > 0;

window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();   // 브라우저 자체 알림 대신 처음 화면 카드·안내의 단추로 띄운다
  installEvt = e;
  a2hsChanged();
});
window.addEventListener('appinstalled', () => {
  installEvt = null;
  a2hsAdded();
  toast('홈 화면에 추가했어요. 다음부터는 아이콘을 눌러 여세요.', 4000);
});
function a2hsAdded() {
  a2hsDone = true;
  hideA2hs(3650);   // 이 브라우저로 다시 열어도 카드는 보이지 않게
  closeA2hsGuide();
  a2hsChanged();
}
// 설치 창이 오거나 추가가 끝났을 때: 열린 안내를 다시 그리고, 필요 없어진 카드만 뺀다(보던 자리 유지)
function a2hsChanged() {
  if (a2g) renderA2hsGuide();
  const card = $('#a2hsCard');
  if (card && !(a2hsOffer() && !a2hsHidden())) card.remove();
  if (VIEW === 'settings' && a2hsDone) refreshView();
}

// 처음 화면 맨 위의 카드(보일 때가 아니면 null)
function installCard() {
  if (!a2hsOffer() || a2hsHidden()) return null;
  const sub = A2ENV.kakao ? '카카오톡에서는 휴대폰 브라우저로 옮겨서 추가해요'
    : A2ENV.inapp ? '앱 안 화면에서는 휴대폰 브라우저로 옮겨서 추가해요'
      : '아이콘을 눌러 앱처럼 바로 열어요';
  return h('div', { class: 'a2hs', id: 'a2hsCard' },
    h('button', { class: 'a2hs-main', type: 'button', id: 'btnA2hs', onclick: addToHome },
      h('span', { class: 'a2hs-mark', html: APP_MARK }),
      h('span', { class: 'a2hs-txt' }, h('b', null, '홈 화면에 추가'), h('small', null, sub)),
      h('span', { class: 'a2hs-go' }, '추가')),
    h('button', { class: 'iconbtn a2hs-x', type: 'button', id: 'btnA2hsX', 'aria-label': '홈 화면 추가 카드 닫기', html: ic('close', 18),
      onclick: () => { hideA2hs(A2HS_HIDE_DAYS); const c = $('#a2hsCard'); if (c) c.remove(); toast('설정에서 언제든 홈 화면에 추가할 수 있어요.', 3500); } }));
}

// ‘홈 화면에 추가’ 단추
function addToHome() {
  if (A2ENV.inapp) { leaveInApp(); return; }
  if (installEvt) { promptInstall(); return; }
  openA2hsGuide(a2hsKindOf(A2ENV));
}
// 앱 안 화면 → 휴대폰 브라우저. 못 옮기면(모르는 앱이거나 2초 뒤에도 이 화면이면) 메뉴 안내
function leaveInApp() {
  const target = a2hsExternalOf(A2ENV, pageUrl());
  if (!target) { openA2hsGuide('inapp'); return; }
  window.__lastExternal = target;   // 시험용
  try { location.href = target; } catch (e) { /* 아래에서 안내 */ }
  setTimeout(() => { if (document.visibilityState === 'visible') openA2hsGuide('inapp'); }, 2000);
}
async function promptInstall() {
  const ev = installEvt;
  if (!ev) { openA2hsGuide(a2hsKindOf(A2ENV)); return; }
  installEvt = null;   // 설치 창은 한 번만 띄울 수 있다
  try {
    await ev.prompt();
    const r = await ev.userChoice;
    if (r && r.outcome === 'accepted') { a2hsAdded(); toast('홈 화면에 추가하는 중이에요. 잠시 뒤 아이콘이 생겨요.', 4000); }
    else if (a2g) renderA2hsGuide();
  } catch (e) {
    openA2hsGuide(a2hsKindOf(A2ENV));
  }
}
// 다른 앱(카카오톡 등)에서 ‘홈 화면에 추가’로 옮겨 왔으면(?add=home) 바로 안내를 띄운다
function initA2hs() {
  let q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('add') !== 'home') return;
  q.delete('add'); q.delete('openExternalBrowser');
  const rest = q.toString();
  try { history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) { /* 주소는 그대로 */ }
  if (!webApp() || !A2ENV.mobile || isStandalone() || A2ENV.inapp) return;
  setTimeout(() => { if (!a2g && !isStandalone() && !a2hsDone) openA2hsGuide(a2hsKindOf(A2ENV)); }, 600);
}

// ── 안내 창 ──
function dialogBox() {
  let box = $('#dialog');
  if (!box) { box = h('div', { id: 'dialog', class: 'dlg', hidden: true }); document.body.append(box); }
  return box;
}
function openA2hsGuide(kind) { a2g = { kind, from: a2g ? a2g.from : document.activeElement }; renderA2hsGuide(); }
function closeA2hsGuide() {
  if (!a2g) return;
  const from = a2g.from;
  a2g = null;
  const box = $('#dialog');
  if (box) { box.hidden = true; box.replaceChildren(); }
  if (from && from.isConnected && from.focus) from.focus({ preventScroll: true });   // 누른 단추로 돌아감
}
const a2hsSeg = x => (typeof x === 'string' ? x : x.b ? h('b', null, x.b) : x.k === 'share' ? h('span', { class: 'a2g-key', role: 'img', 'aria-label': '공유', html: ic('share', 16) }) : h('span', { class: 'a2g-key' }, x.k));
function renderA2hsGuide() {
  const box = dialogBox(), kind = a2g.kind;
  const quick = kind !== 'inapp' && !!installEvt;   // 크롬이 설치 창을 주면 단추 하나로
  const lead = quick ? '아래 단추를 누르면 바로 추가돼요. 다음부터는 홈 화면 아이콘으로 열어요.'
    : kind === 'inapp' ? `${A2ENV.kakao ? '카카오톡' : '앱'} 안 화면에서는 홈 화면에 추가할 수 없어요. 휴대폰 브라우저로 옮겨서 추가하세요.`
      : '한 번 추가하면 홈 화면 아이콘으로 바로 열리고, 주소창 없이 넓은 화면으로 써요.';
  const note = quick ? '' : a2hsNoteOf(kind, A2ENV, { has: hasRecords(), hear: !!SR_CLASS });
  const btns = [];
  if (quick) btns.push(h('button', { class: 'btn primary', type: 'button', id: 'a2gInstall', onclick: promptInstall }, h('span', null, '홈 화면에 추가')));
  if (kind === 'inapp') btns.push(h('button', { class: 'btn', type: 'button', id: 'a2gCopy', onclick: () => copyText(pageUrl(), '주소를 복사했어요. 크롬이나 Safari 주소창에 붙여 넣으세요.') }, icEl('copy', 18), h('span', null, '주소 복사')));
  btns.push(h('button', { class: 'btn ' + (quick || kind === 'inapp' ? 'ghost' : 'primary'), type: 'button', id: 'a2gClose', onclick: closeA2hsGuide }, h('span', null, quick ? '나중에' : '닫기')));
  const dlg = h('div', { class: 'dlgbox a2g', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'a2gTitle', dataset: { kind }, tabindex: '-1' },
    h('div', { class: 'a2g-head' },
      h('span', { class: 'a2hs-mark lg', html: APP_MARK }),
      h('div', null, h('h2', { id: 'a2gTitle' }, '홈 화면에 추가'), h('p', { class: 'a2g-lead' }, lead))),
    quick ? null : h('ol', { class: 'a2g-steps' }, a2hsStepsOf(kind, A2ENV).map(s => h('li', null, h('span', null, s.map(a2hsSeg))))),
    kind === 'inapp' ? h('p', { class: 'a2g-url' }, pageUrl()) : null,
    note ? h('p', { class: 'a2g-note' }, note) : null,
    h('div', { class: 'dlgbtns' }, btns));
  box.replaceChildren(dlg);
  box.hidden = false;
  box.onclick = e => { if (e.target === box) closeA2hsGuide(); };
  box.onkeydown = e => {
    if (e.key === 'Escape') { closeA2hsGuide(); return; }
    if (e.key !== 'Tab') return;   // Tab 은 창 안의 단추끼리만 돈다
    const bs = [...dlg.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
    if (!bs.length) return;
    e.preventDefault();
    bs[e.shiftKey ? (i <= 0 ? bs.length - 1 : i - 1) : (i + 1) % bs.length].focus();
  };
  dlg.focus({ preventScroll: true });   // 화면 읽기·키보드는 창 안에서 시작
}
async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg, 3500); }
  catch (e) { toast(text, 6000); }   // 복사를 막는 화면: 주소를 보여 준다
}

// 설정의 ‘홈 화면에 추가’ 칸: 어디서 열었는지에 따라 단추 또는 안내
function a2hsSettings() {
  const box = h('section', { class: 'set', id: 'a2hsSet' }, h('h2', { class: 'sec' }, '홈 화면에 추가'));
  if (isStandalone()) box.append(h('p', { class: 'muted' }, '지금 홈 화면 앱으로 열려 있어요.'));
  else if (a2hsDone) box.append(h('p', { class: 'muted' }, '홈 화면에 추가했어요. 다음부터는 아이콘을 눌러 여세요.'));
  else if (a2hsOffer()) box.append(h('p', { class: 'muted' }, '휴대폰 홈 화면에 아이콘을 두고 앱처럼 바로 열 수 있어요.'),
    h('div', { class: 'row' }, h('button', { id: 'setA2hs', class: 'btn', type: 'button', onclick: addToHome }, icEl('plus', 18), h('span', null, '홈 화면에 추가'))));
  else if (webApp()) box.append(h('p', { class: 'muted' }, '휴대폰에서 이 주소를 열면 홈 화면에 아이콘으로 둘 수 있어요. 컴퓨터의 크롬·엣지에서는 주소창 오른쪽의 설치 아이콘으로 앱처럼 설치할 수 있어요.'));
  else box.append(h('p', { class: 'muted' }, '휴대폰 홈 화면에 아이콘으로 두려면 ', h('a', { href: WEB_URL, target: '_blank', rel: 'noopener' }, '웹 판'),
    '을 휴대폰 브라우저(안드로이드는 크롬, 아이폰은 Safari)에서 열고 ‘홈 화면에 추가’를 누르세요.' + (IN_CLAUDE ? ' 웹 판의 기록은 따로예요.' : '')));
  return box;
}
