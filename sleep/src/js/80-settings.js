// ───────────────────────── 처음 묻기·설정 ─────────────────────────
const HAS = [['snore', '코를 골아요'], ['apnea', '자다가 숨이 멎는대요'], ['wc', '밤에 화장실에 가요'], ['tube', '깨면 유튜브를 틀어요']];
const hasChips = () => h('div', { class: 'chips', id: 'hasChips' }, HAS.map(([k, t]) => h('button', { type: 'button', class: 'chip' + (S().has[k] ? ' on' : ''), dataset: { k }, 'aria-pressed': String(!!S().has[k]), onclick: e => { const on = !S().has[k]; S().has[k] = on; e.currentTarget.classList.toggle('on', on); e.currentTarget.setAttribute('aria-pressed', String(on)); save(); } }, t)));
let setupAt = 0;
function viewSetup() {
  const x = S(), next = () => { setupAt++; viewSetup(); window.scrollTo(0, 0); }, done = () => { x.ready = true; store.goal = { id: nextGoal(x.has, x.pap, {}), from: today() }; save(); audAll(false); go('home', false); };
  const pages = [
    () => [h('h1', { class: 'ser' }, '언제 눕고 언제 일어나세요?'), h('p', { class: 'lead' }, '저녁에 할 일의 때를 여기에서 거꾸로 세어요. 나중에 바꿀 수 있어요.'), clockPick('suBed', '눕는 때', x.bed, v => { x.bed = v; save(); }), clockPick('suUp', '일어나는 때', x.up, v => { x.up = v; save(); }), btn('다음', next, 'gold big wide', { id: 'suNext' })],
    () => [h('h1', { class: 'ser' }, '해당하는 것을 모두 고르세요'), h('p', { class: 'lead' }, '고른 것에 맞춰 할 일과 화면이 달라져요. 이 휴대폰 안에만 저장돼요.'), hasChips(), btn('다음', next, 'gold big wide', { id: 'suNext' })],
    () => { const st = h('p', { class: 'fine', id: 'suMic', role: 'status' }, '소리는 휴대폰 밖으로 나가지 않아요. 듣는 동안 화면 위에 작은 초록 점이 켜질 수 있는데, 마이크를 쓴다는 휴대폰의 표시예요. 곁에서 주무시는 분에게도 알려 주세요.'); return [h('h1', { class: 'ser' }, '밤에 코골이를 들어 둘까요?'), h('p', { class: 'lead' }, '언제 많이 골았는지, 10초 넘게 끊겼다 이어진 적이 있는지 아침에 보여 드려요. 진료 때도 쓸 수 있어요.'), st, btn('켜기', async e => { const b = e.currentTarget; b.disabled = true; st.textContent = '마이크를 확인하고, 가려내는 파일(11MB)을 받는 중이에요.'; const ok = await earStart(null, () => {}); await earEnd(); x.ear = ok; save(); if (ok) done(); else { st.textContent = earMsgOf(); b.disabled = false; } }, 'gold big wide', { id: 'suEar' }), btn('지금은 안 할래요', () => { x.ear = false; save(); done(); }, 'wide', { id: 'suNo' })]; },
  ];
  $('#app').replaceChildren(h('main', { class: 'page setup', id: 'setup' }, h('p', { class: 'brand ser' }, '단잠 길잡이'), pages[Math.min(setupAt, 2)](), h('p', { class: 'prog', 'aria-label': `${setupAt + 1}번째, 모두 세 가지` }, [0, 1, 2].map(i => h('i', { class: i === setupAt ? 'on' : '' })))));
}
const earMsgOf = () => EAR_MSG[EAR.why] || '켜지 못했어요.';
function viewSettings() {
  const x = S(), test = h('div', { id: 'earTest' });
  $('#app').replaceChildren(h('header', { class: 'top' }, iconBtn('btnBack', '뒤로', 'back', goBack), h('span', { class: 'ttl' }, '설정'), h('span', { class: 'pad' })),
    h('main', { class: 'page', id: 'settings' },
      h('section', null, h('h2', null, '잠자는 때'), clockPick('setBed', '눕는 때', x.bed, v => { x.bed = v; save(); }), clockPick('setUp', '일어나는 때', x.up, v => { x.up = v; save(); }),
        check('setAlarm', x.alarm, '일어나는 때에 깨우기', '화면이 천천히 밝아지고 종소리가 작게 시작해요. 앱이 닫히면 울리지 않으니 휴대폰 알람도 켜 두세요.', v => { x.alarm = v; save(); })),
      h('section', null, h('h2', null, '해당하는 것'), hasChips()),
      h('section', null, h('h2', null, '코골이 듣기'), check('setEar', x.ear, '잘 때 코골이 듣기', '소리는 이 휴대폰 안에서만 살펴요. 짧은 도막만 두 주 동안 남겨요.', v => { x.ear = v; save(); }), h('div', { class: 'row' }, btn('잘 들리는지 시험하기', () => earTry(test), '', { id: 'earTry' })), test),
      h('section', null, h('h2', null, '화면'), seg('setTheme', [['', '저절로'], ['light', '밝게'], ['dark', '어둡게']], x.theme, v => { x.theme = v; save(); applyLook(); }, '화면 밝기'), h('p', { class: 'fine' }, '저절로는 저녁 7시부터 어두워져요.'), seg('setSize', [['m', '보통 글자'], ['l', '큰 글자']], x.size, v => { x.size = v; save(); applyLook(); }, '글자 크기')),
      h('section', null, h('h2', null, '휴대폰에 설치'), a2hsSettings()),
      h('section', null, h('h2', null, '기록'), h('p', { class: 'fine' }, '기록은 이 브라우저 안에만 있어요. 휴대폰을 바꾸거나 브라우저를 비우기 전에 파일로 저장해 두세요. 코골이 소리는 파일에 담기지 않아요.'), h('div', { class: 'row' }, btn('파일로 저장', backup, '', { id: 'setSave' }), btn('파일에서 불러오기', () => $('#setFile').click(), '', { id: 'setLoad' }), h('input', { type: 'file', id: 'setFile', accept: '.json,application/json', hidden: true, onchange: e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); } })), h('div', { class: 'row' }, h('button', { type: 'button', class: 'textbtn danger', id: 'setErase', onclick: () => askFirst('기록을 모두 지울까요?', '모든 밤의 기록과 코골이 소리가 지워지고 되돌릴 수 없어요. 눕는 때 같은 설정은 남아요.', '모두 지우기', async () => { if (!DB.off) { await DB.run('nights', 'readwrite', s => s.clear()); await DB.run('clips', 'readwrite', s => s.clear()); } NIGHTS.clear(); store.goal = null; store.past = {}; save(); toast('모두 지웠어요.'); refreshView(); }, true) }, '기록 모두 지우기'))),
      h('p', { class: 'fine foot' }, `단잠 길잡이 v${APP_VER}`, h('br'), '코골이를 가려내는 데 구글의 YAMNet을, 이야기 목소리에 Supertonic 3을 썼어요. ', h('a', { href: 'ear/NOTICE.txt', target: '_blank', rel: 'noopener' }, '출처와 사용 조건'))));
}
// 시험해 보기: 코 고는 소리를 흉내 내 보게 하고 들은 것을 바로 알려 준다
async function earTry(box) {
  if (EAR.st) { await earEnd(); box.replaceChildren(); return; }
  const bar = h('i'), say = h('p', { role: 'status' }, '켜는 중이에요. 처음이면 11MB를 받아요.');
  box.replaceChildren(h('div', { class: 'meter' }, bar), say, h('div', { class: 'row' }, btn('그만', () => earTry(box), '', { id: 'earStop' })));
  let hit = 0;
  const ok = await earStart(null, m => { if (!m.ev) return; if (m.ev.snore >= 0.3) { hit++; say.textContent = hit < 3 ? `코골이로 들은 소리 ${times(hit)}. 몇 번 더 해 보세요.` : '코골이로 잘 들려요. 여기에 두고 주무시면 돼요.'; } else if (!hit) say.textContent = '소리는 들리는데 코골이와 달라요. 입을 다물고 코로 들이마시며 골아 보세요.'; });
  if (!box.isConnected) { await earEnd(); return; }
  if (!ok) { say.textContent = earMsgOf(); return; }
  say.textContent = '잘 때 둘 자리에 휴대폰을 놓고, 코 고는 소리를 숨 쉬듯 네다섯 번 내 보세요.';
  const t0 = Date.now();
  let an = null; const loop = () => { if (!box.isConnected || EAR.st !== 'on') { if (!box.isConnected && EAR.st && !NT.on) earEnd(); return; } if (!an && EAR.ctx && EAR.mic) { an = EAR.ctx.createAnalyser(); an.fftSize = 2048; EAR.ctx.createMediaStreamSource(EAR.mic).connect(an); } if (an) { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); let s = 0; for (const v of d) s += v * v; bar.style.width = clamp((10 * Math.log10(s / d.length + 1e-10) + 75) / 60 * 100, 1, 100) + '%'; } if (Date.now() - t0 > 180000) { earTry(box); return; } setTimeout(loop, 120); };
  loop();
}
function backup() { saveFile(`단잠길잡이_기록_${idOf(new Date())}.json`, JSON.stringify({ app: 'danjam', v: 1, at: Date.now(), set: store.set, goal: store.goal, past: store.past, seen: store.seen, nights: allNights() }), 'application/json'); toast('다운로드 폴더에 저장했어요.'); }
async function restore(f) {
  let d = null; try { d = JSON.parse(await f.text()); } catch (e) { d = null; }
  const ok = d && d.app === 'danjam' && Array.isArray(d.nights) && d.nights.every(n => n && /^\d{4}-\d\d-\d\d(~\d+)?$/.test(n.id));
  if (!ok) { toast('이 앱에서 저장한 기록 파일이 아니에요.', 4500); return; }
  const fresh = d.nights.filter(n => { const o = NIGHTS.get(n.id); return !o || (!o.am && n.am) || ((n.am && n.am.at || 0) > (o.am && o.am.at || 0)); });
  askFirst('기록을 불러올까요?', `파일에 ${d.nights.length}일 밤이 있어요. 새로 들어오거나 더 새것인 ${fresh.length}일을 넣고, 지금 있는 다른 기록은 그대로 두어요.`, '불러오기', async () => { for (const n of fresh) await putNight(Object.assign(newNight(n.id), n, { ev: Array.isArray(n.ev) ? n.ev : [] })); if (!store.goal && d.goal) store.goal = d.goal; save(); toast(`${fresh.length}일을 불러왔어요.`); refreshView(); });
}
