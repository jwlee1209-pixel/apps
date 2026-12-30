// ───────────────────────── 기록: 밤 이불 ─────────────────────────
let logN = 14;
function viewLog() {
  const all = slept(allNights()).filter(n => n.up), N = all.slice(-logN).reverse(), D = all.filter(n => n.am), week = D.filter(n => n.id > addDays(today(), -8)), v = week.length ? avgOf(week) : null, tr = weekTrend(all, today());
  const parts = [h('h1', { class: 'ser' }, '지난 밤들')];
  if (!all.length) parts.push(h('p', { class: 'lead' }, '아직 적은 밤이 없어요. 오늘 밤 ‘잠자리에 들기’를 누르면 첫 조각이 생겨요.'), addNightBtn());
  else {
    const span = spanOf(N);
    if (v) parts.push(h('div', { class: 'tiles', id: 'tiles' }, tile('깬 수', v.wake, '번', tr && [tr.was.wake, tr.now.wake]), tile('화장실', v.wc, '번', tr && [tr.was.wc, tr.now.wc]), v.heardN ? tile('코골이', Math.round(v.snore), '분', tr && tr.was.heardN >= 3 && tr.now.heardN >= 3 && [tr.was.snore, tr.now.snore], 10) : tile('잠의 느낌', v.q, '/ 5', null)), h('p', { class: 'fine' }, `${week.length >= 7 ? '최근 7일 평균' : `최근 7일 가운데 ${week.length}일 평균`}${tr ? '. 화살표는 그 앞 7일과 견준 것' : ''}`));
    parts.push(h('div', { class: 'quilt', id: 'quilt' }, h('div', { class: 'qaxis', 'aria-hidden': 'true' }, axisRow(span)), N.map(n => h('button', { type: 'button', class: 'qrow', dataset: { id: n.id }, 'aria-label': `${dayText(n.id)} 밤, ${n.am ? FEEL[n.am.q] + ', ' : ''}${ribText(n)}`, onclick: () => openNight(n.id) }, h('span', { class: 'qday' }, h('b', null, String(dateOf(n.id).getDate())), WEEK[dateOf(n.id).getDay()]), h('span', { class: 'qrib' }, ribbon(n, { span }), h('small', null, n.am ? ribText(n) : '아침 기록을 적지 않았어요'))))), h('div', { class: 'qkey' }, h('span', { class: 'ramp', 'aria-hidden': 'true' }, [1, 2, 3, 4, 5].map(q => h('i', { class: 'sw q' + q }))), '설침에서 푹 잠까지'), ribKey());
    parts.push(h('div', { class: 'row' }, all.length > logN ? btn('더 보기', () => { logN += 28; refreshView(); }, '', { id: 'logMore' }) : null, addNightBtn()));
    const C = comparisons(all);
    parts.push(h('section', { class: 'card', id: 'compare' }, h('h2', { class: 'ser' }, '무엇이 잠을 바꿨나'), C.length ? h('ul', { class: 'cmp' }, C.map(c => h('li', { dataset: { tag: c.tag, m: c.m } }, h('p', null, h('b', null, c.name)), pairBar(c)))) : h('p', null, '술을 마신 밤과 안 마신 밤처럼, 다른 밤이 셋씩은 모여야 견줄 수 있어요. 뚜렷한 차이가 생기면 여기에 나와요.'), h('p', { class: 'fine' }, '함께 일어난 일을 견준 것이라 까닭이라고 단정할 수는 없어요.')));
  }
  $('#app').replaceChildren(topBar(), h('main', { class: 'page', id: 'log' }, parts), tabs('log'));
}
const tile = (name, v, unit, tr, big = 0.4) => { const d = tr && tr[0] != null && tr[1] != null ? tr[1] - tr[0] : 0, on = Math.abs(d) >= big; return h('div', { class: 'tile' }, h('span', null, name), h('b', { class: 'ser' }, v == null ? '-' : String(v), h('small', null, unit)), on ? h('em', { class: d < 0 ? 'good' : 'more' }, `${d < 0 ? '▼' : '▲'} ${Math.abs(big >= 5 ? Math.round(d) : r1(d))}${unit}`) : h('em', null, tr ? '비슷함' : '')); };
function axisRow(span) { const W = 340, g = sv('svg', { viewBox: `0 0 ${W} 16`, class: 'ribbon' }); for (let u = Math.ceil(span[0] / HOUR / 3) * 3; u * HOUR <= span[1]; u += 3) { const X = (u * HOUR - span[0]) / (span[1] - span[0]) * W, k = mod(u, 24); if (X < 24 || X > W - 24) continue; g.append(sv('text', { x: X, y: 12, class: 'tlab', 'text-anchor': 'middle' }, `${k === 0 ? '밤 12' : k < 6 ? `새벽 ${k}` : k < 12 ? `아침 ${k}` : `밤 ${k - 12}`}시`)); } return g; }
function pairBar(c) { const top = Math.max(c.a, c.b, 0.001), row = (name, v, text, n, cls) => h('div', { class: 'pbar' }, h('span', null, `${name} (${n}일)`), h('i', null, h('u', { class: cls, style: `width:${Math.max(2, v / top * 100)}%` })), h('b', null, text)); return h('div', null, row(c.yes, c.a, c.aText, c.na, 'one'), row(c.no, c.b, c.bText, c.nb, 'two')); }
// 앱을 켜지 않고 잔 밤 적기
function addNightBtn() {
  const id = [0, 1, 2, 3].map(k => addDays(today(), -k)).find(d => !NIGHTS.get(d) || !NIGHTS.get(d).bed);
  if (!id || (id === today() && new Date().getHours() >= 12)) return null;
  return btn(`${id === addDays(today(), -1) ? '어젯밤' : dayText(id) + ' 밤'} 적기`, async () => { const n = Object.assign(NIGHTS.get(id) || newNight(id), { hand: true }); n.bed = atMin(id, S().bed); n.up = atMin(id, S().up); if (n.up <= n.bed) n.up += DAYM * MIN; if (n.up > Date.now()) n.up = Date.now(); NIGHTS.set(id, n); go('morning', true, id); }, '', { id: 'addNight' });
}
// ── 하룻밤 자세히 ──
async function openNight(id) {
  const n = NIGHTS.get(id); if (!n) return;
  let sel = -1; const s = sumOf(n), slots = slotsOf(n), span = spanOf([n]), box = h('div', { class: 'bigrib' }), say = h('p', { class: 'pick', role: 'status' }), clips = h('div', { id: 'clips' });
  const draw = () => { box.replaceChildren(ribbon(n, { span, axis: true, sel })); };
  draw();
  if (slots.length) { say.textContent = '코골이 땀을 누르면 그때를 볼 수 있어요.'; box.classList.add('tap'); box.onclick = e => { const r = box.getBoundingClientRect(), t = +dateOf(n.id) + span[0] + (e.clientX - r.left) / r.width * (span[1] - span[0]), i = Math.floor((t - (n.earAt || n.bed)) / MIN / 10), q = slots.findIndex(x => x.at === i * 10); if (q < 0) return; sel = q; const x = slots[q]; say.textContent = `${clockAt((n.earAt || n.bed) + x.at * MIN)}부터 10분: ${x.heard < 0.2 ? '듣지 못함' : x.snore > 0.02 ? `코골이 ${Math.max(1, Math.round(x.snore * x.heard * 10))}분${x.gap ? `, 끊겼다 이어진 것 ${times(x.gap)}` : ''}` : '코골이 없음'}`; draw(); }; }
  const e = s.ear, lost = e ? Math.max(0, s.tib - e.heard - e.masked) : 0;
  openDialog(h('div', { class: 'dlgbox wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlgT' }, h('h2', { id: 'dlgT', class: 'ser' }, `${dayText(n.id)} ${n.nap ? '낮잠' : '밤'}`), box, ribKey(), say,
    h('p', { class: 'tell' }, tellNight(n).join(' ')), n.am ? h('p', { class: 'muted' }, [FEEL[n.am.q], ...(n.am.tags || []).map(t => TAGNAME[t])].join(', ')) : null,
    e && lost > 30 ? h('p', { class: 'fine' }, `${lenText(lost)} 동안은 듣지 못했어요. 전원 단추로 화면을 끄거나 다른 앱을 쓰면 듣기가 멈춰요.`) : null,
    e && e.gaps ? h('p', { class: 'fine' }, '끊긴 동안 숨을 쉬었는지는 소리로 알 수 없어요. 적게 나와도 무호흡이 없다는 뜻은 아니에요.') : null, clips,
    h('div', { class: 'dlgbtns' }, h('button', { type: 'button', class: 'textbtn danger', id: 'delNight', onclick: () => askFirst('이 밤을 지울까요?', '기록과 코골이 소리가 함께 지워지고 되돌릴 수 없어요.', '지우기', async () => { await dropNight(n.id); toast('지웠어요.'); refreshView(); }, true) }, '지우기'), btn(n.am ? '고치기' : '아침 기록 적기', () => { closeDialog(); go('morning', true, n.id); }, '', { id: 'editNight' }), btn('닫기', closeDialog, 'primary', { id: 'dlgClose' }))), () => clipStop());
  const C = await clipsOf(n.id);
  if (!C.length || !clips.isConnected) return;
  const rows = () => C.map(c => h('li', null, h('button', { type: 'button', class: 'cplay', 'aria-label': HEAR.key === c.key ? '멈추기' : '듣기', onclick: () => clipPlay(c), html: ic(HEAR.key === c.key ? 'stop' : 'play', 22) }), h('span', null, h('b', null, clockAt(c.t)), h('small', null, c.kind === 'gap' ? `${Math.round(c.d)}초 끊겼다 이어짐` : '크게 곤 때')), h('button', { type: 'button', class: 'iconbtn', 'aria-label': '소리 파일로 저장', onclick: () => saveFile(`코골이_${c.night.slice(0, 10)}_${hm(c.t).replace(':', '')}.wav`, wavOf(c), 'audio/wav'), html: ic('get', 20) })));
  const ul = h('ul', { class: 'cliplist' }, rows()), f = () => { if (!ul.isConnected) { SND.watch.delete(f); return; } ul.replaceChildren(...rows()); };
  SND.watch.add(f);
  clips.append(h('h3', null, '남겨 둔 소리'), ul, h('p', { class: 'fine' }, `이 휴대폰 안에만 있고 ${CLIP_DAYS}일 뒤 저절로 지워져요. 진료 때 들려줄 것은 파일로 저장해 두세요.`));
}
