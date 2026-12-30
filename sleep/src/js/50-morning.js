// ───────────────────────── 아침 기록 ─────────────────────────
const CHIPS = [['alcohol', '술'], ['coffee', '오후 커피'], ['water', '저녁 물·국물'], ['snack', '야식'], ['nap', '낮잠'], ['tube', '누워서 유튜브'], ['side', '옆으로 잠'], ['pap', '양압기 씀']];
const AMCHIPS = [['head', '머리가 아픔'], ['dry', '입이 마름']];
function viewMorning(id) {
  const n = NIGHTS.get(id); if (!n) { go('home', false); return; }
  const g = guessOf(n), was = n.am, a = was ? JSON.parse(JSON.stringify(was)) : { q: 0, sol: 15, wake: g.wake, wc: g.wc, waso: [0, 15, 30, 60, 90].reduce((p, q) => (Math.abs(q - g.waso) < Math.abs(p - g.waso) ? q : p), 0), tags: [], sleepy: 0 };
  if (!was && prepDid(n, 'side')) a.tags.push('side');
  if (!was && prepDid(n, 'mask')) a.tags.push('pap');
  const step = (key, label, id2) => { const v = h('b', { id: id2 }, String(a[key])), set = d => () => { a[key] = clamp(a[key] + d, 0, 20); v.textContent = a[key]; }; return h('div', { class: 'stepper' }, h('span', null, label), h('button', { type: 'button', 'aria-label': `${label} 하나 줄이기`, onclick: set(-1) }, '−'), v, h('button', { type: 'button', 'aria-label': `${label} 하나 늘리기`, onclick: set(1) }, '+')); };
  const chips = list => h('div', { class: 'chips' }, list.map(([t, name]) => h('button', { type: 'button', class: 'chip' + (a.tags.includes(t) ? ' on' : ''), 'aria-pressed': String(a.tags.includes(t)), dataset: { t }, onclick: e => { const on = !a.tags.includes(t); a.tags = on ? [...a.tags, t] : a.tags.filter(x => x !== t); e.currentTarget.classList.toggle('on', on); e.currentTarget.setAttribute('aria-pressed', String(on)); } }, name)));
  const feel = h('div', { class: 'feels', role: 'radiogroup', 'aria-label': '잠은 어땠어요' }, [1, 2, 3, 4, 5].map(q => h('button', { type: 'button', role: 'radio', 'aria-checked': String(a.q === q), class: a.q === q ? 'on' : '', dataset: { q }, onclick: () => { a.q = q; for (const b of $$('button', feel)) { const on = +b.dataset.q === q; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); } $('#amMsg').textContent = ''; } }, h('i', { class: 'sw q' + q }), FEEL[q])));
  const tell = h('p', { class: 'tell', id: 'amTell' }), retell = () => { tell.textContent = tellNight(n).join(' ') || '이 밤은 앱을 켜지 않았어요.'; }; retell();
  const setT = key => m => { const t = atMin(n.id, m); if (key === 'bed') n.bed = t; else n.up = t; if (n.up <= n.bed) n.up += DAYM * MIN; retell(); };
  $('#app').replaceChildren(h('header', { class: 'top' }, iconBtn('btnBack', '뒤로', 'back', goBack), h('span', { class: 'ttl' }, '아침 기록'), h('span', { class: 'pad' })),
    h('main', { class: 'page', id: 'morning' }, h('h1', { class: 'ser' }, was ? `${dayText(n.id)} 밤` : '잘 주무셨어요?'), tell,
      h('details', { class: 'more' }, h('summary', null, '누운 때와 일어난 때 고치기'), clockPick('amBed', '누운 때', minOf(n.bed), setT('bed')), clockPick('amUp', '일어난 때', minOf(n.up || Date.now()), setT('up'))),
      h('h2', null, '잠은 어땠어요?'), feel, h('h2', null, '몇 번 깼어요?'), step('wake', '깬 수', 'amWake'), step('wc', '화장실', 'amWc'),
      h('h2', null, '처음 잠드는 데'), seg('amSol', [[5, '금방'], [15, '15분쯤'], [30, '30분쯤'], [60, '1시간 넘게']], a.sol, v => { a.sol = v; }, '처음 잠드는 데 걸린 시간'),
      h('h2', null, '자다 깨어 있던 시간을 모두 더하면'), seg('amWaso', [[0, '거의 없음'], [15, '15분쯤'], [30, '30분쯤'], [60, '1시간쯤'], [90, '더 길게']], a.waso, v => { a.waso = v; }, '자다 깨어 있던 시간'),
      h('h2', null, '어제와 지난밤에 있던 것'), chips(CHIPS.filter(c => c[0] !== 'pap' || S().pap === 'use')), h('h2', null, '일어났을 때'), chips(AMCHIPS),
      h('h2', null, '어제 낮에 졸렸나요?'), seg('amSleepy', [[0, '아니요'], [1, '조금'], [2, '꽤'], [3, '참기 어려움']], a.sleepy, v => { a.sleepy = v; }, '낮 졸림'),
      h('div', { class: 'savebar' }, h('p', { id: 'amMsg', class: 'nwarn', role: 'status' }), btn('저장', async () => { if (!a.q) { $('#amMsg').textContent = '잠이 어땠는지 하나를 골라 주세요.'; feel.scrollIntoView({ block: 'center' }); return; } a.at = Date.now(); n.am = a; await putNight(n); toast('저장했어요.'); go('home'); if (a.sleepy === 3) setTimeout(sleepyWarn, 400); }, 'gold big wide', { id: 'amSave' }))));
}
const prepDid = (n, k) => [store.prep, store.prep.old].some(p => p && p.id === n.id && (p.done || []).includes(k));
function sleepyWarn() { openDialog(dlgBox('낮에 참기 어려울 만큼 졸리면', h('p', null, '오늘은 운전을 하지 마세요. 졸음운전 사고는 무호흡이 있는 사람에게 더 잦아요.'), h('p', null, '이런 날이 되풀이되면 수면 검사를 미루지 마세요.'), h('div', { class: 'dlgbtns' }, btn('닫기', closeDialog), btn('진료 준비하기', () => { closeDialog(); go('care'); }, 'primary', { id: 'warnCare' })))); }
