// ───────────────────────── 밤 띠 그림 ─────────────────────────
// 하룻밤이 천 한 조각: 왼쪽 끝이 누운 때, 오른쪽 끝이 일어난 때. 빛깔은 아침에 고른 잠의 느낌, 하얀 금은 깬 때, 동그라미는 화장실. 아래의 땀은 코골이(10분에 하나, 길수록 오래 곪)
const tall = v => 2 + v * 14;      // 땀의 길이: 그 10분을 내내 골았으면 가장 길다
const FEEL = ['', '설쳤어요', '얕았어요', '그저 그래요', '괜찮아요', '푹 잤어요'];
const spanOf = nights => { let a = 1e9, b = -1e9; for (const n of nights) { const z = +dateOf(n.id); a = Math.min(a, n.bed - z); b = Math.max(b, (n.up || n.bed) - z); } return [Math.floor(a / HOUR) * HOUR, Math.ceil(b / HOUR) * HOUR]; };
function ribbon(n, { span = spanOf([n]), axis = false, sel = -1 } = {}) {
  const W = 340, z = +dateOf(n.id), x = t => clamp((t - z - span[0]) / (span[1] - span[0]) * W, 0, W), H = 28, slots = slotsOf(n), t0 = n.earAt || n.bed, lane = slots.length ? 24 : 0, top = axis ? 20 : 0, all = top + H + lane;
  const svg = sv('svg', { viewBox: `0 0 ${W} ${all}`, class: 'ribbon', 'aria-hidden': 'true' });
  if (axis) for (let u = Math.ceil(span[0] / HOUR / 3) * 3; u * HOUR <= span[1]; u += 3) { const X = x(z + u * HOUR), hh = mod(u, 24); if (X < 12 || X > W - 12) continue; svg.append(sv('path', { d: `M${X} 16v${all - 16}`, class: 'tick' }), sv('text', { x: X, y: 11, class: 'tlab', 'text-anchor': 'middle' }, `${hh % 12 || 12}시`)); }
  const a = x(n.bed), b = Math.max(a + 3, x(n.up || n.bed)), q = n.am ? n.am.q || 0 : 0;
  svg.append(sv('rect', { x: a, y: top + 1, width: b - a, height: H - 2, rx: 4, class: 'cloth q' + q }));
  for (const w of wakesOf(n)) { const X = clamp(x(w.a), a + 3, b - 3); svg.append(sv('path', { d: `M${X} ${top + 3}v${H - 6}`, class: 'cut' })); if (w.wc) svg.append(sv('circle', { cx: X, cy: top + H / 2, r: 4.6, class: 'wc' })); }
  const sw = 10 * MIN / (span[1] - span[0]) * W;
  slots.forEach((s, i) => {
    const X = x(t0 + s.at * MIN); if (X >= W) return;
    if (s.heard > 0.2) svg.append(sv('path', { d: `M${X} ${all - 1.5}h${Math.max(1, sw - 1)}`, class: 'base' }));
    if (s.snore > 0.02) svg.append(sv('rect', { x: X + 0.4, y: all - 2.5 - tall(s.snore), width: Math.max(1.6, sw - 1.6), height: tall(s.snore), rx: 1, class: 'stitch' + (s.gap ? ' gap' : '') + (i === sel ? ' sel' : '') }));
    if (s.gap && s.snore > 0.02) svg.append(sv('circle', { cx: X + sw / 2, cy: all - 5.6 - tall(s.snore), r: 1.7, class: 'stitch gap' }));      // 빛깔을 못 가려도 알아보게 점을 하나 얹는다
  });
  return svg;
}
const RIBKEY = [['cut', '깬 때'], ['wc', '화장실'], ['stitch', '코골이'], ['stitch gap', '끊겼다 이어진 코골이']];
const ribKey = () => h('p', { class: 'ribkey' }, RIBKEY.map(([c, t]) => h('span', null, h('i', { class: 'k ' + c.replace(' ', '-') }), t)));
const ribText = n => { const s = sumOf(n), a = []; a.push(s.wake ? `${times(s.wake)} 깸` : '안 깸'); if (s.wc) a.push(`화장실 ${times(s.wc)}`); if (s.ear) a.push(s.ear.snore >= 1 ? `코골이 ${lenText(s.ear.snore)}` : '코골이 거의 없음'); if (s.ear && s.ear.gaps) a.push(`끊김 ${times(s.ear.gaps)}`); return a.join(', '); };

// ───────────────────────── 첫 화면 ─────────────────────────
const today = () => nightId(Date.now());
const lastDone = () => slept(allNights()).filter(n => n.am).pop() || null;
// 어젯밤에 누웠고 아직 아침 기록을 적지 않은 밤
const waiting = () => slept(allNights()).filter(n => n.up && !n.am && Date.now() - n.up < 36 * HOUR).pop() || null;
function viewHome() {
  const app = $('#app'), H = new Date().getHours(), L = nightLeft(), W = waiting(), eve = H >= 15 || H < 4, N = lastDone();
  const parts = [];
  if (L) parts.push(resumeCard(L));
  else if (W) parts.push(h('section', { class: 'card now', id: 'wait' }, h('h2', { class: 'ser' }, '잘 주무셨어요?'), h('p', null, `${dayText(W.id)} 밤, ${tellNight(W)[0] || ''}`), btn('아침 기록 적기', () => go('morning', true, W.id), 'gold big', { id: 'goMorning' })));
  const tonight = h('section', { class: 'tonight', id: 'tonight' }, h('h1', { class: 'ser' }, '오늘 밤'), h('p', { class: 'lead' }, `${clockText(S().bed)}에 누워 ${clockText(S().up)}에 일어나요.`),
    btn('잠자리에 들기', nightGo, 'gold big', { id: 'goNight' }), h('button', { type: 'button', class: 'under', id: 'goSound', onclick: () => go('listen') }, S().first ? `누우면 ${playOf(S().play).name}, ${S().mins}분 뒤 꺼져요` : '누울 때는 소리 없이, 깨면 두 번 두드리기'), kitLine());
  const night = N ? h('section', { class: 'card', id: 'last' }, h('div', { class: 'headrow' }, h('h2', { class: 'ser' }, N.id === addDays(today(), -1) || (H < 12 && N.id === today()) ? '지난밤' : dayText(N.id)), h('button', { type: 'button', class: 'textbtn', onclick: () => openNight(N.id) }, '자세히')), h('button', { type: 'button', class: 'ribbtn', 'aria-label': `${dayText(N.id)} 밤 자세히: ${ribText(N)}`, onclick: () => openNight(N.id) }, ribbon(N, { axis: true })), ribKey(), h('p', { class: 'tell' }, tellNight(N).join(' '))) : null;
  parts.push(...(eve || L || W ? [tonight, careStrip(), prepCard(), goalCard(), night] : [night, tonight, careStrip(), goalCard(), prepCard()]).filter(Boolean));
  if (!N && !W) parts.push(h('p', { class: 'fine', id: 'firstNote' }, '하룻밤을 자고 나면 여기에 밤 띠가 하나 생겨요. 며칠 모이면 무엇이 잠을 깨우는지 견줘 볼 수 있어요.'));
  app.replaceChildren(topBar(), a2hsCardOn() ? installCard() : '', h('main', { class: 'page', id: 'home' }, parts), tabs('home'));
}
const topBar = () => h('header', { class: 'top' }, h('span', { class: 'brand ser' }, '단잠 길잡이'), h('span', { class: 'grow' }), iconBtn('btnGear', '설정', 'gear', () => go('settings')));
const TABS = [['home', '오늘', 'moon'], ['log', '기록', 'rows'], ['listen', '듣기', 'book'], ['care', '진료', 'care']];
const tabs = now => h('nav', { class: 'tabs', 'aria-label': '메뉴' }, TABS.map(([v, t, i]) => h('button', { type: 'button', id: 'tab_' + v, class: v === now ? 'on' : '', 'aria-current': v === now ? 'page' : null, onclick: () => go(v) }, icEl(i, 23), h('span', null, t))));
// 밤에 쓸 이야기와 코골이 파일을 받는 중인지
function kitLine() {
  const el = h('p', { class: 'fine kitline', id: 'kitLine' }), f = async () => {
    if (!el.isConnected && el.dataset.on) { SND.watch.delete(f); return; }
    el.dataset.on = '1';
    if (AUD.busy) { el.textContent = `밤에 들을 이야기를 받는 중 ${AUD.done}/${AUD.all}`; return; }
    const have = await audHave();
    if (have >= STORY.length) { el.replaceChildren(); return; }
    el.replaceChildren(AUD.err || (onCell() ? '와이파이가 아니에요. ' : '이야기를 아직 다 받지 않았어요. '), h('button', { type: 'button', class: 'textbtn', id: 'getAud', onclick: () => { audAll(true); f(); } }, `${Math.round(audSize() / 1e6)}MB 받아 두기`));
  };
  SND.watch.add(f); setTimeout(f, 0);
  return el;
}
// 저녁에 할 일: 표시는 그날 저녁만
function prepCard() {
  const id = idOf(new Date(Date.now() - 4 * HOUR)), L = prepOf(S().bed, S().has, S().pap);      // 새벽 4시부터는 다가올 저녁의 것
  if (store.prep.id !== id) store.prep = { id, done: [], old: store.prep.id ? { id: store.prep.id, done: store.prep.done } : null };      // 어제저녁 것은 아침 기록이 되읽는다
  const now = minOf(Date.now()), past = p => p.at != null && mod(now - p.at, DAYM) < mod(S().bed + 120 - p.at, DAYM);      // 지금 지키는 중인 것
  return h('section', { class: 'card', id: 'prep' }, h('h2', { class: 'ser' }, '저녁에 할 일'), h('ul', { class: 'plist' }, L.map(p => { const on = store.prep.done.includes(p.id); return h('li', null, h('label', { class: 'prow' + (on ? ' done' : '') }, h('input', { type: 'checkbox', checked: on ? true : null, dataset: { p: p.id }, onchange: e => { const d = store.prep.done.filter(x => x !== p.id); if (e.target.checked) d.push(p.id); store.prep.done = d; e.target.closest('.prow').classList.toggle('done', e.target.checked); save(); } }), h('span', null, h('small', { class: past(p) ? 'now' : '' }, prepWhen(p)), h('b', null, p.text)))); })));
}
// 이번 주에 해 볼 것 하나
function goalCard() {
  if (!store.goal) { store.goal = { id: nextGoal(S().has, S().pap, store.past), from: today() }; save(); }
  const r = goalRun(store.goal, slept(allNights()), S()), g = r.g;
  const turn = () => { store.past[g.id] = today(); store.goal = { id: nextGoal(S().has, S().pap, store.past, slept(allNights()), S()), from: today() }; save(); refreshView(); };
  return h('section', { class: 'card', id: 'goal', dataset: { g: g.id } }, h('p', { class: 'over' }, '이번 주에 해 볼 것 하나'), h('h2', { class: 'ser' }, g.name), h('p', null, g.how), h('p', { class: 'why' }, g.why, ' ', h('button', { type: 'button', class: 'textbtn', onclick: () => openFact(g.fact) }, '근거 보기')),
    r.days ? h('p', { class: 'dots', 'aria-label': `${r.days}일 가운데 ${r.good}일 해냈어요` }, Array.from({ length: 7 }, (_, i) => h('i', { class: i < r.good ? 'on' : i < r.days ? 'miss' : '' })), h('span', null, `${r.days}일 가운데 ${r.good}일`)) : null,
    h('div', { class: 'row' }, r.over ? btn('다음 것 해 보기', turn, 'primary', { id: 'goalNext' }) : h('button', { type: 'button', class: 'textbtn', id: 'goalSkip', onclick: turn }, '다른 것으로 바꾸기')));
}
// 무호흡·코골이가 있으면 검사가 먼저
function careStrip() {
  const x = S(); if (!(x.has.apnea || x.has.snore) || x.pap === 'use' || x.doc === 'care' || x.doc === 'test') return null;
  return h('button', { type: 'button', class: 'strip', id: 'careStrip', onclick: () => go('care') }, icEl('care', 24), h('span', null, h('b', null, x.doc === 'book' ? '진료 때 보여 줄 요약을 만들어 두세요' : '가장 먼저 할 일은 수면 검사예요'), h('small', null, x.doc === 'book' ? '두 주 기록을 Word 한 부로' : '코골이와 숨 멈춤은 앱으로 고칠 수 없어요')), icEl('next', 20));
}
function openFact(id) { const f = factOf(id); openDialog(dlgBox(f.t, ...f.p.map(t => h('p', null, t)), h('p', { class: 'src' }, '출처 ', f.src.map(([t, u], i) => [i ? ', ' : '', h('a', { href: u, target: '_blank', rel: 'noopener' }, t)])), h('div', { class: 'dlgbtns' }, btn('닫기', closeDialog, '', { id: 'dlgClose' })))); }
