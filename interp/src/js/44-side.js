// ───────────────────────── 내 자리: 답 보기 · 예시 문구, 그리고 메뉴 ─────────────────────────
// 내가 할 말은 두 목록에서 고른다. 위의 이름을 누르면 바뀐다
//  · 답 보기: 방금 들은 상대 말에 맞춘 것(흔한 말이면 정해 둔 것, 아니면 Claude, 안 되면 문장 은행)
//  · 예시 문구: 상황마다 묶음으로 나눠 늘 두는 것(core/38-lines.js). 아직 상대 말이 없으면 이것만 보인다. 맨 끝 ‘기본’은 어디서나 쓰는 한마디
// 상대가 새로 말하면 저절로 답 보기로 돌아온다(T.tab = '')
function renderSide() {
  const side = $('#side'), quick = $('#chips');
  if (!side) return;
  quick.hidden = !!T.make || !(T.item || T.live || flowOn());   // 한마디 넷은 상대가 말하기 시작한 뒤부터(그 밖의 한마디는 예시 문구의 ‘기본’)
  const F = flowOn(), base = T.make ? 'make' : F && (!F.t || !(T.busy || T.opts.length || T.err)) ? 'flow' : !F && T.st === 'hear' && T.live ? 'live' : T.item ? 'reply:' + (T.item.t || T.item.id) : 'start';
  const key = T.tab === 'ex' && (base === 'flow' || base.startsWith('reply:')) ? 'ex' : base;
  if (side.dataset.key === key && (key === 'flow' || key === 'ex' || key.startsWith('reply:'))) { if (key.startsWith('reply:')) paintReply(); return; }
  side.dataset.key = key;
  if (key === 'make') side.replaceChildren(...makeSide().flat().filter(Boolean));
  else if (key === 'live') side.replaceChildren(h('p', { class: 'hint' }, '말이 멈추면 번역과 답 보기가 나와요.'));
  else if (key === 'ex') side.replaceChildren(sideHead(), ...exList());
  else if (key === 'flow') side.replaceChildren(...[sideHead(), h('p', { class: 'hint' }, store.settings.flowAsk ? '상대가 묻거나 말을 멈추면 여기에 답 보기가 나와요. 바로 답하려면 ‘듣는 중’ 단추를 누르세요.' : '답하려면 ‘듣는 중’ 단추를 누르세요. 듣기를 끝내고 답 보기를 만들어요.'), !aiOn() ? setupCard(true) : null].filter(Boolean));
  else if (key === 'start') { side.offer = offerNow(); side.replaceChildren(...startSide(side.offer).flat().filter(Boolean)); }
  else { side.replaceChildren(sideHead(), h('div', { id: 'sNote' }), h('div', { id: 'sDrill' }), h('div', { class: 'opts', id: 'opts' }), h('div', { id: 'sFoot' })); paintReply(); }
}
// 두 목록의 이름. 오른쪽 끝(#sMore)은 ‘다른 답’ 자리
function sideHead() {
  const tab = (k, id, label) => h('button', { id, type: 'button', role: 'tab', class: T.tab === k ? 'on' : null, 'aria-selected': String(T.tab === k), onclick: () => setTab(k) }, label);
  return h('div', { class: 'shead', id: 'sHead' }, h('div', { class: 'tabs', role: 'tablist', 'aria-label': '내가 할 말' }, tab('', 'tabRe', '답 보기'), tab('ex', 'tabEx', '예시 문구')), h('span', { id: 'sMore' }));
}
function setTab(k) {
  if (T.tab === k) return;
  const sc = $('#scroll'), top = () => { const e = $('#sHead'); return e ? e.getBoundingClientRect().top : 0; }, y = top(), wide = getComputedStyle(sc).display === 'grid';
  T.tab = k;
  renderSide();
  const b = $(k ? '#tabEx' : '#tabRe');
  if (b) b.focus({ preventScroll: true });
  if (wide) { $('#side').scrollTop = 0; return; }
  sc.scrollTop += top() - y;                               // 누른 이름이 손가락 밑에서 움직이지 않게
  const B = sc.getBoundingClientRect(), low = top() - B.top - B.height * 0.45;
  if (low > 0) { SCROLL.until = Date.now() + 700; try { sc.scrollBy({ top: low, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { sc.scrollTop += low; } }   // 이름이 화면 아래쪽이면 목록이 보이게 올린다
}
function paintReply() {
  const n = store.settings.nopt, basic = T.basic && T.opts.length > 0;
  const canMore = !T.busy && !T.more && T.opts.length < 15 && (T.basic && (!aiOn() || T.err) ? T.opts.length <= n : true);
  const none = !T.opts.length, more = $('#sMore'), word = canMore && !none ? '다른 답' : '';
  if (more.key !== word) { more.key = word; more.replaceChildren(...(word ? [textBtn('btnMore', word, 'retry', moreOpts)] : [])); }   // 바뀔 때만 다시 만든다(누르던 손가락을 놓치지 않게)
  $('#sNote').replaceChildren(...[noticeOf(T.err, () => (T.item.t ? replyTalk() : runTurn(T.item))), !aiOn() && !T.err ? setupCard(true) : null].filter(Boolean));
  paintDrill();
  growOpts($('#opts'), T.opts, T.busy ? n - T.opts.length : T.more ? 2 : 0);
  $('#sFoot').replaceChildren(...[
    T.busy && none ? textBtn('btnBasic', '기다리지 않고 기본 답 보기', '', skipWait) : null,
    canMore && none && !T.err ? h('button', { id: 'btnMore', class: 'btn', type: 'button', onclick: moreOpts }, icEl('retry', 17), '답 보기 만들기') : null,   // 앱을 다시 열었거나 지난 대화를 이어서 할 때
    basic && !T.set ? h('p', { class: 'fine' }, '기본 답 보기예요. 상대 말의 갈래에 맞춘 문장이라 꼭 맞지 않을 수 있어요.') : T.set && aiOn() ? h('p', { class: 'fine' }, '정해 둔 답이에요. ‘다른 답’을 누르면 Claude가 더 만들어요.') : null].filter(Boolean));
}
// 연습 중: 몇 번째인지와 다음 문장 단추(그 상황의 문장을 다 하면 처음부터). 누르던 단추를 놓치지 않게 문장이 바뀔 때만 다시 만든다
function paintDrill() {
  const box = $('#sDrill'), id = T.item && T.drill === T.item.id ? T.drill : '';
  if ((box.dataset.id || '') === id) return;
  box.dataset.id = id;
  const n = drillOf(cur().sit).length, done = (DRILL.at - 1 + n) % n + 1;
  box.replaceChildren(...(id ? [h('div', { class: 'drill' }, h('span', null, '연습 ', h('b', null, `${done}/${n}`)), h('button', { id: 'btnNext', class: 'btn small', type: 'button', onclick: demo }, icEl('sound', 17), done < n ? '다음 연습 문장' : '처음부터 다시'))] : []));
}
// 답이 늦을 때: 번역은 계속 기다리고, 답은 문장 은행에서 바로
function skipWait() { T.basic = true; T.busy = false; T.skip = true; T.wait = !T.item.ko; T.opts = bankReplies(T.item.fo, store.settings.nopt, cur().sit); renderSide(); }

// 급할 때 거는 번호(‘경찰 110 · 구급차 120’): 누르면 전화 앱이 열린다. 거는 것은 사람이 한다
const telRow = tel => (tel ? h('span', { class: 'tels' }, tel.split(' · ').map(x => { const n = x.split(' ').pop(); return h('a', { class: 'tel', href: 'tel:' + n.replace(/-/g, '') }, x); })) : null);
// ── 첫 화면: 권하는 카드 하나(있으면)와 그 상황의 예시 문구 ──
function startSide(offer) {
  const sit = sitOf(cur().sit);
  return [
    offer === 'install' ? installCard() : /^(setup|own|mt)$/.test(offer) ? setupCard(false) : null,
    sit.note ? h('p', { class: 'sitsub', id: 'sitNoteLine' }, sit.note, telRow(sit.tel)) : null,
    h('div', { class: 'shead' }, h('h2', { id: 'exHead' }, `${sit.ko} 예시 문구`)),
    ...exList(true),
    h('p', { class: 'fine' }, '기계 통역이라 틀릴 수 있어요. 돈·약·계약 이야기는 숫자를 화면으로 보여 주며 한 번 더 확인하세요.')];
}
// ── 예시 문구 ── 묶음 이름을 누르면 그 묶음만 보인다. 상황을 바꾸면 첫 묶음부터
const EX = { sit: '', g: 0 };
function exList(start) {
  const id = cur().sit, groups = linesOf(id);
  if (EX.sit !== id) Object.assign(EX, { sit: id, g: 0 });
  const bar = h('div', { class: 'grps', id: 'grps', role: 'tablist', 'aria-label': '예시 문구 묶음' }), box = h('div', { class: 'opts', id: 'starters' });
  const draw = () => {
    const base = EX.g >= groups.length, intro = INTRO[store.settings.listen];
    [...bar.children].forEach((b, i) => { b.classList.toggle('on', i === EX.g); b.setAttribute('aria-selected', String(i === EX.g)); });
    box.classList.toggle('two', base);
    box.replaceChildren(...(base ? [Object.assign({}, intro, { tag: INTRO_NAME }), ...QUICK].map(quickCell)
      : [start && !EX.g ? introRow(intro) : null, ...groups[EX.g].list.map((o, i) => optRow(o, i, 'start'))].filter(Boolean)));
  };
  bar.append(...[...groups.map(g => g.name), '기본'].map((name, i) => h('button', { type: 'button', role: 'tab', dataset: { g: i }, onclick: () => { EX.g = i; draw(); } }, name)));
  draw();
  return [bar, box];
}
// 처음 만났을 때 먼저 하는 말: 통역 앱을 쓴다고 알리기
const INTRO_NAME = '통역 앱을 쓴다고 알리기';
const introRow = o => h('div', { class: 'opt whole plain intro' }, h('button', { id: 'btnIntro', class: 'say', type: 'button', onclick: () => tap(o) }, h('span', { class: 'tx' }, h('span', { class: 'ko' }, icEl('sound', 17), INTRO_NAME), h('span', { class: 'fo', lang: LANG.tag }, o.fo))));
const quickCell = (o, i) => h('div', { class: 'opt whole plain', dataset: { i } }, h('button', { class: 'say', type: 'button', onclick: () => tap(o) }, h('span', { class: 'tx' }, h('span', { class: 'ko' }, o.tag), h('span', { class: 'fo', lang: LANG.tag }, o.fo), readLine(o))));

// ── 메뉴: 가끔 쓰는 것은 모두 여기에. 상대 문장의 ‘…’도 같은 모양 ──
function menuRow(id, icon, name, sub, f, cls = '') { return h('button', { id, class: 'mrow ' + cls, type: 'button', onclick: () => { closeDialog(); f(); } }, icEl(icon, 22), h('span', null, h('b', null, name), sub ? h('small', null, sub) : null)); }
// 설치: 그 자리에서 설치하거나 QR 을 보이고, 파일 판에서는 웹 주소로 간다
function phoneRow() {
  const kind = a2hsKind(), name = '휴대폰에 앱으로 설치', sub = kind === 'qr' ? 'QR을 휴대폰 카메라로 비추세요' : '홈 화면 아이콘으로 바로 열어요';
  if (kind !== 'link') return menuRow('btnPhone', 'phone', name, sub, () => openInstall(true));
  return h('a', { id: 'btnPhone', class: 'mrow', href: INSTALL_URL, target: '_blank', rel: 'noopener', onclick: () => setTimeout(closeDialog, 0) }, icEl('phone', 22), h('span', null, h('b', null, name), h('small', null, sub)));
}
function openMenu() {
  const n = allTalks().length;
  openDialog(h('div', { class: 'dlgbox menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': '메뉴' },
    menuRow('btnLog', 'clock', '지난 대화', n ? `${n}개 있어요` : '아직 없어요', () => go('log')),
    menuRow('btnSet', 'gear', '설정', '번역, 듣기, 목소리, 화면', () => go('settings')),
    a2hsOffer() ? phoneRow() : null,
    menuRow('btnReset', 'retry', '초기화', '대화나 설정을 처음으로', () => go('settings', true, 'reset'))), null, 'drop');
}
// 상대가 한 문장 하나로 할 수 있는 일
function openAct(it) {
  if (!it) return;
  openDialog(h('div', { class: 'dlgbox menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': '이 문장' }, h('p', { class: 'menuq', lang: LANG.tag }, clip(it.fo, 160)),
    menuRow('bPlay', 'sound', '외국어 소리로 듣기', '', () => replay(it)),
    menuRow('bFix', 'pen', '잘못 들은 글 고치기', '', () => openMake('fix', it.fo, '', it)),
    menuRow('bBig', 'big', '크게 보기', '', () => openBig(it)),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'actNo', class: 'btn small', type: 'button', onclick: closeDialog }, '닫기'))));
}
