// ───────────────────────── 휴대폰에 앱으로 설치: 처음 화면 카드 · 설치 화면 · QR · 설정 칸 ─────────────────────────
// 어디서 열었는지에 따라 방법을 고르는 것은 src/core/98-install.js
// · 웹 주소로 연 휴대폰: 설치 화면(크롬은 단추 하나로, 다른 브라우저·앱 안 화면은 크롬으로 옮겨서, 아이폰은 순서 안내)
// · 컴퓨터(웹 판·Claude 판): 휴대폰 카메라로 비출 QR. Claude 휴대폰 앱에서는 웹 판을 여는 단추
const A2HS_KEY = 'talk.a2hs.v1';   // 카드를 숨길 때(이 시각까지)
const APP_MARK = '/*@ICON@*/', QR_MARK = '/*@QR@*/';   // 빌드가 src/web/icon.svg·qr.svg 를 넣는다
const INSTALL_URL = WEB_URL + A2HS_ASK;
// evt 브라우저가 준 설치 창(한 번 쓰면 끝), kind 열려 있는 설치 화면의 종류, step 크롬 설치 단추의 상태('' 누르기 전·wait 준비 중·late 안 옴·no 취소했거나 못 띄움·ing 설치 중·done), had 이미 설치돼 있음
const INST = { evt: null, kind: '', step: '', had: false, tick: 0, at: 0, need: 30 };
const isStandalone = () => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
// 웹 주소(https)로 열었고 앱 설명서(manifest)가 있을 때만 그 자리에서 설치할 수 있다
const webApp = () => !IN_CLAUDE && window.isSecureContext && /^https?:$/.test(location.protocol) && !!document.querySelector('link[rel="manifest"]');
const a2hsKind = () => (A2ENV.mobile && !webApp() ? 'link' : a2hsKindOf(A2ENV));
const a2hsOffer = () => !A2ENV.mobile || (!isStandalone() && !INST.had && INST.step !== 'done' && INST.step !== 'ing');   // 컴퓨터에서는 늘 휴대폰용 QR을 보여 준다
const a2hsHidden = () => { try { return +localStorage.getItem(A2HS_KEY) > Date.now(); } catch (e) { return false; } };
const hideA2hs = days => { try { localStorage.setItem(A2HS_KEY, String(Date.now() + days * 864e5)); } catch (e) { /* 저장 못 하면 이번만 */ } };
const pageUrl = () => location.origin + location.pathname;
const canPrompt = () => !!INST.evt || (webApp() && typeof navigator.install === 'function');   // 새 크롬(컴퓨터 158부터)은 기다리지 않고 바로 설치 창을 띄울 수 있다

window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); INST.evt = e; if (['wait', 'late', 'no'].includes(INST.step)) INST.step = ''; paintInstall(true); });
window.addEventListener('appinstalled', () => { INST.evt = null; installed('done'); });
function installed(step) {
  if (!A2ENV.mobile) { if (step === 'done') toast('이 기기에 설치했어요.', 4000); paintInstall(); return; }
  if (step === 'ing' && INST.step === 'done') return;   // ‘설치됨’ 알림이 먼저 온 때
  INST.step = step;
  hideA2hs(3650);
  const c = $('#a2hsCard');
  if (c) c.remove();
  if (INST.kind) paintInstall(); else toast(step === 'done' ? '설치했어요. 홈 화면이나 앱 목록에서 ‘영어 통역’을 여세요.' : '설치하는 중이에요. 잠시 뒤 아이콘이 생겨요.', 5000);
  if (VIEW === 'settings') refreshView();
}

// ── 처음 화면 맨 위의 카드 ──
function installCard() {
  if (!a2hsOffer() || a2hsHidden()) return null;
  const kind = a2hsKind(), link = kind === 'link';
  const sub = { chrome: '아이콘을 눌러 바로 열어요', tochrome: '크롬으로 옮겨서 설치해요', leave: '휴대폰 브라우저로 옮겨서 설치해요', ios: '홈 화면에 아이콘을 만들어요', link: '크롬에서 열어 설치해요', qr: 'QR을 휴대폰 카메라로 비추면 돼요' }[kind];
  return h('div', { class: 'a2hs', id: 'a2hsCard' },
    h(link ? 'a' : 'button', Object.assign({ class: 'a2hs-main', id: 'btnA2hs' }, link ? { href: INSTALL_URL, target: '_blank', rel: 'noopener' } : { type: 'button', onclick: () => openInstall(true) }),
      h('span', { class: 'a2hs-mark', html: APP_MARK }),
      h('span', { class: 'a2hs-txt' }, h('b', null, '휴대폰에 앱으로 설치'), h('small', null, sub)),
      h('span', { class: 'a2hs-go' }, kind === 'qr' ? 'QR 보기' : '설치')),
    iconBtn('btnA2hsX', '설치 카드 닫기', 'close', () => { hideA2hs(A2HS_HIDE_DAYS); const c = $('#a2hsCard'); if (c) c.remove(); toast('설정에서 언제든 설치할 수 있어요.', 3500); }));
}

// ── 설치 화면 ──
const a2hsSeg = x => (typeof x === 'string' ? x : x.b ? h('b', null, x.b) : x.k === 'share' ? h('span', { class: 'a2g-key', role: 'img', 'aria-label': '공유', html: ic('share', 16) }) : h('span', { class: 'a2g-key' }, x.k));
const stepList = kind => h('ol', { class: 'a2g-steps' }, a2hsStepsOf(kind, A2ENV).map(s => h('li', null, h('span', null, s.map(a2hsSeg)))));
const copyBtn = () => h('button', { class: 'btn small', type: 'button', id: 'instCopy', onclick: () => copyText((webApp() ? pageUrl() : WEB_URL) + A2HS_ASK, '주소를 복사했어요. 크롬 주소창에 붙여 넣으세요.') }, icEl('copy', 17), '주소 복사');
// tapped: 카드·설정의 단추를 눌러 열었을 때(누른 그 자리라서 크롬의 설치 창이나 다른 브라우저를 바로 열 수 있다)
function openInstall(tapped) {
  const kind = INST.kind = a2hsKind();
  if (INST.step === 'late' || INST.step === 'no') INST.step = '';
  const where = A2ENV.kakao ? '카카오톡' : A2ENV.line ? '라인' : A2ENV.inapp ? '이 앱' : '';
  const lead = {
    chrome: '설치하면 홈 화면과 앱\u00a0목록에 아이콘이 생겨요.', tochrome: '크롬에 설치해야 마이크가 잘 돼요. 크롬으로 옮겨서 설치할게요.', leave: `${where} 안에서는 설치할 수 없어요. 휴대폰 브라우저로 옮겨서 설치해요.`,
    ios: '한 번만 하면 홈 화면 아이콘으로 바로 열려요.', qr: '휴대폰 카메라로 비추고, 화면에 뜨는 주소를 누르세요.' }[kind];
  const body = kind === 'chrome' ? [h('button', { id: 'instGo', class: 'btn primary wide', type: 'button', onclick: goInstall }, h('span', { class: 'fill' }), h('span', { class: 'lb' })), h('p', { id: 'instMsg', class: 'a2g-msg', role: 'status' }),
    h('div', { id: 'instSteps' }, h('h3', null, '메뉴로 바로 설치하기'), stepList('chrome'), h('p', { class: 'a2g-note' }, a2hsNoteOf('chrome')))]
    : kind === 'tochrome' || kind === 'leave' ? [h('button', { id: 'instGo', class: 'btn primary wide', type: 'button', onclick: moveOut }, h('span', { class: 'lb' }, kind === 'tochrome' ? '크롬에서 열어 설치하기' : '휴대폰 브라우저에서 열기')), h('p', { class: 'a2g-msg' }, kind === 'tochrome' ? '크롬이 열리면 ‘설치하기’를 누르세요.' : '옮겨 간 화면에서 ‘설치하기’를 누르세요.'), h('div', { id: 'instSteps', hidden: true })]
      : kind === 'ios' ? [stepList('ios'), h('p', { class: 'a2g-note' }, a2hsNoteOf('ios'))]
        : [h('div', { class: 'qr', role: 'img', 'aria-label': '설치 화면으로 가는 QR 코드', html: QR_MARK }), h('p', { class: 'a2g-msg' }, '휴대폰에 설치 화면이 열리면 ‘설치하기’를 누르세요.'), h('p', { class: 'a2g-url' }, WEB_URL.replace('https://', '')),
          h('div', { class: 'row mid' }, copyBtn(), h('button', { id: 'instHere', class: 'btn small', type: 'button', hidden: true, onclick: goInstall }, '이 기기에도 설치'))];
  openDialog(h('div', { class: 'dlgbox inst', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'instT', dataset: { kind } },
    kind === 'qr' ? null : h('span', { class: 'a2hs-mark lg', html: APP_MARK }), h('h2', { id: 'instT' }, kind === 'qr' ? '휴대폰에 앱으로 설치' : '영어 통역 설치'), h('p', { class: 'a2g-lead', id: 'instLead' }, lead), body,
    h('div', { class: 'dlgbtns mid' }, h('button', { class: 'btn', type: 'button', id: 'a2gClose', onclick: closeDialog }, '닫기'))), () => { INST.kind = ''; clearInterval(INST.tick); if (INST.step === 'wait') INST.step = ''; });
  paintInstall();
  if (tapped && (kind === 'tochrome' || kind === 'leave')) moveOut();
  if (tapped && kind === 'chrome' && canPrompt()) goInstall();
  // 이미 설치돼 있는지(안드로이드 크롬이 알려 준다)
  if (kind === 'chrome' && navigator.getInstalledRelatedApps) navigator.getInstalledRelatedApps().then(a => { if (a && a.length) { INST.had = true; paintInstall(); } }).catch(() => { /* 모르면 그대로 */ });
}
// 크롬 설치 단추의 글과 상태만 고친다(누르던 손가락을 놓치지 않게 새로 만들지 않는다)
function paintInstall(fresh) {
  const here = $('#instHere'); if (here) here.hidden = !canPrompt();
  if (INST.kind !== 'chrome') return;
  const b = $('#instGo'), msg = $('#instMsg'), st = INST.step, ready = canPrompt();
  if (!b) return;
  const left = Math.max(0, Math.ceil(INST.need - performance.now() / 1000));
  b.hidden = st === 'late' || st === 'done' || (INST.had && !ready && st !== 'ing');
  b.disabled = st === 'ing' || st === 'wait';
  $('.lb', b).textContent = st === 'ing' ? '설치하는 중' : st === 'wait' ? '설치 준비 중' : '설치하기';
  $('.fill', b).style.width = st === 'wait' ? `${Math.min(100, Math.round(performance.now() / 10 / INST.need))}%` : '0';
  msg.textContent = st === 'done' ? '설치했어요. 홈 화면이나 앱 목록에서 ‘영어 통역’을 눌러 여세요. 크롬에 넣어 둔 키와 대화는 그대로 이어져요.'
    : st === 'ing' ? '잠시 뒤 홈 화면과 앱 목록에 아이콘이 생겨요. 이 화면은 닫아도 돼요.'
      : st === 'late' ? '이 화면에서는 설치 단추를 쓸 수 없어요. 아래 순서로 설치하세요.'
        : st === 'no' ? '설치하지 않았어요. 다시 누르거나 아래 순서로 설치하세요.'
        : st === 'wait' ? (left ? `크롬이 준비하는 데 ${Math.ceil(left / 5) * 5}초쯤 걸려요. 기다리지 않으려면 아래 순서로 하세요.` : '거의 다 됐어요. 조금만 더 기다려 주세요.')
          : INST.had && !ready ? '이미 설치돼 있어요. 홈 화면이나 앱 목록에서 ‘영어 통역’을 찾아 누르세요. 안 보이면 아래 순서로 다시 설치하세요.'
            : fresh ? '준비됐어요. ‘설치하기’를 누르세요.' : '';
  $('#instSteps').hidden = st === 'done' || st === 'ing' || (ready && st !== 'no');
}
async function goInstall() {
  if (!canPrompt()) {   // 설치 창이 아직 안 왔다: 지금 누른 것과 30초가 조건이라, 기다렸다가 단추를 다시 켠다
    INST.step = 'wait'; INST.at = Date.now();
    clearInterval(INST.tick);
    const end = Math.max(0, INST.need - performance.now() / 1000) + (A2HS_WAIT - 30);
    INST.tick = setInterval(() => { if (INST.step !== 'wait') { clearInterval(INST.tick); return; } if ((Date.now() - INST.at) / 1000 > end) { clearInterval(INST.tick); INST.step = 'late'; } paintInstall(); }, 500);
    paintInstall();
    return;
  }
  const ev = INST.evt;
  INST.evt = null;   // 설치 창은 한 번만 띄울 수 있다
  try {
    if (ev) { await ev.prompt(); const r = await ev.userChoice; if (r && r.outcome === 'accepted') { installed('ing'); return; } }
    else { await navigator.install(); installed('done'); return; }
  } catch (e) { /* 취소했거나 막힘 */ }
  INST.step = 'no';   // 메뉴 순서를 보여 준다
  if (INST.kind === 'qr') toast('이 기기에는 설치하지 않았어요. 주소창 오른쪽의 설치 아이콘으로도 할 수 있어요.', 4500);
  paintInstall();
}
// 크롬·휴대폰 브라우저로 옮기기. 2.5초 뒤에도 이 화면이면 직접 하는 방법을 보여 준다
function moveOut() {
  const target = a2hsExternalOf(A2ENV, pageUrl()), box = $('#instSteps');
  const help = () => {
    if (!box || !box.isConnected || !box.hidden) return;
    box.hidden = false;
    box.replaceChildren(h('h3', null, '저절로 안 열리면'), ...(A2ENV.inapp ? [stepList('leave')] : [h('p', { class: 'a2g-note' }, '주소를 복사해 크롬 주소창에 붙여 넣으세요.')]), h('p', { class: 'a2g-url' }, pageUrl()), h('div', { class: 'row mid' }, copyBtn()));
  };
  if (!target) { help(); return; }
  window.__lastExternal = target;   // 시험용
  try { location.href = target; } catch (e) { /* 아래에서 안내 */ }
  setTimeout(() => { if (document.visibilityState === 'visible') help(); }, 2500);
}
// QR·다른 앱에서 설치하러 왔으면(?add=home) 설치 화면을 바로 띄운다
function initA2hs() {
  let q;
  try { q = new URLSearchParams(location.search); } catch (e) { return; }
  if (q.get('add') !== 'home') return;
  q.delete('add'); q.delete('openExternalBrowser');
  const rest = q.toString();
  try { history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (e) { /* 주소는 그대로 */ }
  if (webApp() && !isStandalone()) setTimeout(() => { if (!dialogOpen()) openInstall(false); }, 250);
}
function a2hsSettings() {
  const kind = a2hsKind(), box = h('section', { class: 'set', id: 'a2hsSet' }, h('h2', null, '휴대폰에 앱으로 설치'));
  if (isStandalone() && A2ENV.mobile) box.append(h('p', { class: 'muted' }, '지금 설치한 앱으로 열려 있어요.'));
  else if (INST.step === 'done' || INST.step === 'ing') box.append(h('p', { class: 'muted' }, '설치했어요. 홈 화면이나 앱 목록에서 ‘영어 통역’을 여세요.'));
  else box.append(h('p', { class: 'muted' }, kind === 'qr' ? '휴대폰 카메라로 QR을 비추면 설치 화면이 열려요.' + (IN_CLAUDE ? ' 휴대폰 앱은 Claude 키를 따로 넣어야 하고, 대화와 설정은 따로예요.' : '') : '홈 화면 아이콘으로 바로 열고, 주소창 없이 넓게 써요.'),
    h('div', { class: 'row' }, kind === 'link' ? h('a', { id: 'setA2hs', class: 'btn', href: INSTALL_URL, target: '_blank', rel: 'noopener' }, icEl('phone', 18), '크롬에서 열어 설치하기') : h('button', { id: 'setA2hs', class: 'btn', type: 'button', onclick: () => openInstall(true) }, icEl('phone', 18), kind === 'qr' ? 'QR 보기' : '설치하기')));
  return box;
}
