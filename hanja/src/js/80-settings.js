// ───────────────────────── 설정: 하루 분량·화면·기록 옮기기·설치·안내 ─────────────────────────
function viewSettings() {
  const main = h('div', { id: 'settings', class: 'view' }), s = S(), exam = daysLeft(store, nowMin()) !== null, put = (k, v) => { s[k] = v; save(); applyLook(); };
  main.append(h('header', { class: 'top sub' }, iconBtn('btnBack', '앞으로', 'back', () => goBack()), h('h1', null, '설정')),
    h('section', null, h('h2', null, '공부'), h('div', { class: 'field' }, h('span', null, '목표'), btn(`${LEVELS[s.goal]}${s.exam ? `, ${dateText(s.exam)} 시험` : ''}`, openGoal, '', { id: 'setGoal' })),
      exam ? h('p', { class: 'muted' }, `시험일이 있어서 하루 새 글자(${Math.min(PACE_MAX, paceOf(store, nowMin()).per)}자)는 남은 날에 맞추어 저절로 정해요.`) : h('div', { class: 'field' }, h('span', null, '하루 새 글자'), stepper('setPer', s.per, { min: 0, max: 40, label: '하루 새 글자' }, v => put('per', v))),
      EXAM[s.goal].write ? check('setHand', s.hand, '손으로 쓰기도 공부하기', `쓰기 범위 ${comma(EXAM[s.goal].write)}자를 화면에 써서 외워요.`, v => { put('hand', v); refreshView(); }) : null,
      EXAM[s.goal].write && s.hand && !exam ? h('div', { class: 'field' }, h('span', null, '하루 새 쓰기'), stepper('setPerW', s.perW, { min: 0, max: 20, label: '하루 새 쓰기' }, v => put('perW', v))) : null,
      h('div', { class: 'field' }, h('span', null, '하루 복습 상한'), stepper('setLimit', s.limit, { min: 20, max: 400, step: 20, unit: '개', label: '하루 복습 상한' }, v => put('limit', v))),
      h('div', { class: 'row' }, btn('실력 다시 재기', () => startPlace(), '', { id: 'setPlace' }))),
    h('section', null, h('h2', null, '화면'), h('div', { class: 'field' }, h('span', null, '밝기'), seg('setTheme', [['', '휴대폰 따라'], ['light', '밝게'], ['dark', '어둡게']], s.theme, v => put('theme', v), '밝기')), h('div', { class: 'field' }, h('span', null, '글씨'), seg('setSize', [['m', '보통'], ['l', '크게']], s.size, v => put('size', v), '글씨 크기'))),
    a2hsReady() ? h('section', null, h('h2', null, '휴대폰에 설치'), a2hsSettings()) : '',
    h('section', null, h('h2', null, '기록 옮기기'), h('p', { class: 'muted' }, '기록은 이 휴대폰의 이 브라우저 안에만 있어요. 휴대폰을 바꾸거나 브라우저 자료를 지우기 전에 파일로 저장해 두세요.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', id: 'setOut', onclick: exportAll }, icEl('get', 18), '파일로 저장'), h('button', { type: 'button', class: 'btn', id: 'setIn', onclick: () => $('#inFile').click() }, icEl('put', 18), '파일에서 가져오기')), h('input', { type: 'file', id: 'inFile', accept: '.json,application/json', hidden: true, onchange: importAll }),
      h('div', { class: 'row' }, btn('기록 모두 지우기', () => askFirst('기록을 모두 지울까요?', '외운 글자와 시험 기록이 모두 사라지고 되돌릴 수 없어요.', '모두 지우기', () => { store = freshStore(null); saveMock(null); saveNow(); BOARD.lv = -1; go('home', false); }, true), 'small danger', { id: 'setWipe' }))),
    h('section', null, h('h2', null, '안내'), h('div', { class: 'row' }, btn('시험은 어떻게 나오나요', openExamInfo, 'small', { id: 'setInfo' }), btn('답안 쓰는 법', openRules, 'small', { id: 'setRules' }), btn('자료 출처', openSources, 'small', { id: 'setSrc' })), h('p', { class: 'fine' }, `한자 눈 트기 ${APP_VER}`)));
  setMain(main, '');
}
function exportAll() { saveNow(); saveFile(`한자눈트기_기록_${ymd(new Date())}.json`, JSON.stringify({ app: 'hanja', at: new Date().toISOString(), store }), 'application/json'); toast('저장했어요. 내려받기 폴더를 보세요.', 3500); }
async function importAll(e) {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; let d = null; try { d = JSON.parse(await f.text()); } catch (x) { d = null; }
  if (!d || d.app !== 'hanja' || !isObj(d.store)) { toast('한자 눈 트기의 기록 파일이 아니에요.', 4000); return; } const s = freshStore(d.store), n = Object.keys(s.cards).length;
  askFirst('기록을 가져올까요?', `파일에는 기록 ${comma(n)}개가 있어요. 지금 이 휴대폰의 기록은 파일의 것으로 바뀌어요.`, '가져오기', () => { store = s; saveNow(); BOARD.lv = -1; applyLook(); go('home', false); toast('기록을 가져왔어요'); }, true);
}
function openExamInfo() {
  const e = EXAM[S().goal];
  openDialog(dlgBox(`${e.name} 시험`, h('p', null, levelLine(e.lv)), h('div', { class: 'tbars' }, typesOf(e.lv).map(t => h('div', { class: 'tbar' }, h('span', null, t.name), h('span', { class: 'bar' }, h('i', { style: `width:${e.n[t.id] / 50 * 100}%` })), h('span', { class: 'tn' }, `${e.n[t.id]}문항`)))),
    h('p', { class: 'fine' }, '3급Ⅱ부터 1급까지가 국가공인이에요. 정기시험은 2026년에는 2·5·8·11월에 있었어요. 문항 수와 일정은 바뀔 수 있으니 접수하기 전에 한국어문회 누리집(hanja.re.kr)에서 확인하세요.'), h('p', { class: 'fine' }, '1급 쓰기 범위 2,005자 가운데 2급의 188자는 앱이 가려 뽑은 것이라 몇 자는 공식 목록과 다를 수 있어요.'), h('div', { class: 'dlgbtns' }, btn('닫기', closeDialog, 'primary'))));
}
function openRules() {
  const L = ['훈음은 대표 훈으로, 움직임이나 모습을 나타내는 훈은 ‘배울 학’처럼 끝을 맞추어 적어요.', '낱말의 소리는 두음법칙대로 적고(女子 여자), 글자의 훈음에는 본음을 적어요(계집 녀).', '독음 문제에 훈까지 적으면 틀린 것으로 채점해요.', '한자는 정자로 써요. 정자로 쓰라는 말이 없으면 약자도 맞지만, 중국 간체자는 안 돼요.', '초두머리는 네 획(十十)으로, 보일 시 변은 示로 쓰는 것이 안전해요.', '쓰기 문제에서 쓴 차례는 보지 않아요. 필순은 8급부터 5급까지 번호로 묻는 문제가 따로 나와요.', '장단음은 첫소리만 물어요. 앱의 장단음은 표준국어대사전의 발음이라 시험의 기준과 다른 낱말이 있을 수 있어요.'];
  openDialog(dlgBox('답안 쓰는 법', h('ul', { class: 'rules' }, L.map(t => h('li', null, t))), h('div', { class: 'dlgbtns' }, btn('닫기', closeDialog, 'primary'))));
}
function openSources() {
  const L = [['급수별 한자와 훈음', '한국어문회 배정한자(공개된 표를 정리한 hanja-grade-dataset). 이 앱은 한국어문회와 관계가 없어요.'], ['낱말 뜻과 예문', '국립국어원 한국어기초사전·표준국어대사전에서 가려 뽑아 줄임. CC BY-SA 2.0 KR 이고, 줄인 것도 같은 조건으로 쓸 수 있어요.'], ['획과 필순', 'AnimCJK, Make Me a Hanzi. Arphic Public License. 한국 급수표의 획수에 맞게 일부를 바꿨어요.'], ['한자 짜임', 'Make Me a Hanzi 의 분석을 바탕으로 손질. 외우기 좋게 간추린 것이라 글자의 실제 유래와 다를 수 있어요.'], ['낱말 빈도', 'libhangul. BSD 라이선스'], ['글꼴', 'Noto Serif KR·JP·SC, 송명. SIL Open Font License 1.1'], ['복습 간격', 'FSRS-5(공개된 셈법)']];
  openDialog(dlgBox('자료 출처', h('dl', { class: 'src' }, L.map(([a, b]) => [h('dt', null, a), h('dd', null, b)])), h('p', { class: 'fine' }, h('a', { href: WEB_URL + 'LICENSES.txt', target: '_blank', rel: 'noopener' }, '사용 조건 전문 보기')), h('div', { class: 'dlgbtns' }, btn('닫기', closeDialog, 'primary'))));
}
