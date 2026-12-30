// ───────────────────────── 밤 화면 ─────────────────────────
// 밤에는 단추 하나면 된다: 화면을 두 번 두드리면 바로 소리가 나온다. 한 번 누르면 어두운 단추 셋(다시 잠들기·화장실·잠이 안 와요)
//  · 검은 화면으로 밤새 켜 둔다(화면이 꺼지면 마이크가 끊기고 깨워 주지 못한다). 올레드 화면은 검은 곳에 불이 들어오지 않는다
//  · 시각은 보이지 않는다. 몇 시인지 헤아리는 것이 잠을 쫓는다
//  · 누른 자취만 적는다(ev). 몇 번 깼는지, 얼마나 깨어 있었는지는 아침에 고칠 수 있다
const ALARM_FADE = 10;      // 깨울 때의 이만큼(분) 앞부터 화면이 천천히 밝아진다
const PADS_MS = 14000, DOUBLE_MS = 650, BRIEF = 20;      // 두 번 두드리기는 넉넉하게(잠결이고 눈을 감았다)
const NT = { on: false, n: null, view: '', lock: null, lockT: 0, tap: 0, hide: 0, beat: 0, up: 0, rang: false, ring: null, snooze: 0, low: false, batt: null, busy: false };
const nightEl = () => $('#night');
const mark = (k, more) => { if (!NT.n) return; NT.n.ev.push(Object.assign({ t: Date.now(), k }, more)); putNight(NT.n); };
async function lockOn() {
  if (!NT.on || NT.low || NT.lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { const l = await navigator.wakeLock.request('screen'); if (!NT.on) { l.release().catch(() => {}); return; } NT.lock = l; NT.lockBad = false; l.addEventListener('release', () => { if (NT.lock === l) NT.lock = null; }); } catch (e) { NT.lock = null; NT.lockBad = true; }
}
function full(on) { try { if (on) { if (!document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) { /* 아이폰 등 */ } }
const upAt = (n = NT.n) => { let t = atMin(n.id, S().up); if (t <= n.bed) t += DAYM * MIN; return t; };
// ── 잠자리에 들기 ──
// 첫날 밤에 한 번: 휴대폰을 어떻게 두는지
function nightGo() {
  if (store.tips.bed) { nightStart(); return; }
  openDialog(h('div', { class: 'dlgbox', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlgT', id: 'firstBed' }, h('h2', { id: 'dlgT', class: 'ser' }, '눕기 전에 네 가지'), h('ol', { class: 'tolist' }, [
    ['충전기를 꽂으세요', '밤새 화면을 까맣게 켜 두어요.'], ['머리맡 탁자에 놓으세요', '팔을 뻗어 닿는 곳에. 베개나 이불 밑은 뜨거워질 수 있어 안 돼요.'], ['방해 금지를 켜세요', '밤에 오는 알림에 깨지 않게요. 아침 알람은 지금처럼 휴대폰에 맞춰 두세요.'], ['전원 단추는 누르지 마세요', '화면이 꺼지면 두드려도 소리가 나오지 않고 코골이도 듣지 못해요.'],
  ].map(([a, b]) => h('li', null, h('span', null, h('b', null, a), h('small', null, b))))), h('div', { class: 'dlgbtns' }, btn('아직이요', closeDialog), btn('잠자리에 들기', () => { store.tips.bed = 1; save(); closeDialog(); nightStart(); }, 'gold', { id: 'bedGo' }))));
}
async function nightStart(again) {
  if (NT.on || NT.busy) return;
  NT.busy = true;
  full(true); sndCtx();                                  // 누른 그 자리에서만 되는 것부터
  const now = Date.now(), old = NIGHTS.get(nightId(now));
  let id = nightId(now), n = again || (old && old.bed && !old.am && now - (old.up || old.bed) < 4 * HOUR ? old : null);      // 잠깐 일어났다가 다시 눕는 것은 같은 밤
  if (!n) { for (let k = 2; NIGHTS.has(id) && NIGHTS.get(id).bed; k++) id = `${nightId(now)}~${k}`; const H = new Date(now).getHours(); n = Object.assign(NIGHTS.get(id) || newNight(id), { bed: now }); if (id.includes('~') || (H >= 8 && H < 19)) n.nap = true; }      // 이미 적은 밤을 덮어쓰지 않는다
  if (!n.ev) n.ev = [];
  delete n.up;
  if (store.goal) n.goal = store.goal.id;
  Object.assign(NT, { on: true, n, rang: false, snooze: 0, low: false, tap: 0 });
  try { history.pushState({ s: 'home' }, ''); } catch (e) { /* 무시 */ }      // 뒤로 단추에 앱이 닫히지 않게
  const stay = () => { if (!NT.on) return; if (NT.view !== 'ring') nightView('black'); armBack('night', stay); }; armBack('night', stay);
  NT.up = upAt(n);
  SND.heard = [];
  await putNight(n); beat();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if (S().ear) earStart(n).then(() => { if (NT.view === 'lie') nightView('lie'); });
  if (S().first && !again) { mark('calm', { first: 1 }); sndPlay({}); }
  lockOn(); watchBattery();
  clearInterval(NT.beat); NT.beat = setInterval(nightTick, 5000);
  nightView(again ? 'black' : 'lie');
  NT.busy = false;
}
const beat = () => { try { localStorage.setItem(ON_KEY, JSON.stringify({ id: NT.n.id, t: Date.now() })); } catch (e) { /* 무시 */ } };
let beatAt = 0;
function nightTick() {
  if (!NT.on) return;
  const now = Date.now();
  if (now - beatAt > 55000) { beatAt = now; beat(); }
  lockOn(); earCare();
  if (S().alarm && !NT.rang) {
    const t = NT.snooze || NT.up;
    if (now >= t) { NT.rang = true; nightView('ring'); } else if (!NT.snooze && t - now < ALARM_FADE * MIN && ['black', 'dawn'].includes(NT.view)) { if (NT.view !== 'dawn') nightView('dawn'); dawnPaint((ALARM_FADE * MIN - (t - now)) / (ALARM_FADE * MIN)); }
  }
  if (now > NT.up + 4 * HOUR) nightEnd(NT.up);          // 끄지 않고 나간 날
}
async function watchBattery() {
  if (!navigator.getBattery) return;
  try {
    const b = NT.batt = await navigator.getBattery(), look = () => {
      if (!NT.on) return;
      if (NT.view === 'lie') nightView('lie');
      if (!b.charging && b.level < 0.15 && !NT.low) { NT.low = true; earDrop(); EAR.st = ''; EAR.n = null; if (NT.lock) NT.lock.release().catch(() => {}); mark('low'); }      // 남은 배터리를 아침까지 아낀다
      if (b.charging && NT.low) { NT.low = false; lockOn(); if (S().ear) earStart(NT.n); }
    };
    b.onchargingchange = b.onlevelchange = look; look();
  } catch (e) { /* 모름 */ }
}
// ── 화면 ── black 검은 화면·lie 막 누웠을 때·pads 단추 셋·wc 화장실·hard 잠이 안 올 때·sit 잠깐 일어나기·dawn 밝아지는 중·ring 깨우기
function nightView(v) {
  const el = nightEl(); NT.view = v; clearTimeout(NT.hide);
  el.hidden = false; el.className = 'night v-' + v; el.style.background = '';
  document.body.classList.add('atnight');
  const pad = (id, cls, title, sub, f) => h('button', { id, type: 'button', class: 'pad ' + cls, onclick: e => { e.stopPropagation(); if (Date.now() - NT.tap < DOUBLE_MS) { calm(); return; } f(); } }, h('b', null, title), sub ? h('small', null, sub) : null);
  const link = (id, title, f) => h('button', { type: 'button', class: 'nlink', id, onclick: e => { e.stopPropagation(); if (Date.now() - NT.tap < DOUBLE_MS) { calm(); return; } f(); } }, title);      // 두 번 두드린 것이 여기에 떨어져도 소리가 나오게
  const later = (ms, to = 'black') => { NT.hide = setTimeout(() => { if (NT.on && NT.view === v) nightView(to); }, ms); };
  const nearUp = NT.up - Date.now();
  if (v === 'black' || v === 'dawn') { el.replaceChildren(h('button', { id: 'nBlack', type: 'button', class: 'blackbtn', 'aria-label': '밤 화면. 한 번 누르면 단추가 보이고, 두 번 누르면 소리가 나와요' })); return; }
  if (v === 'lie') {
    const bat = NT.batt && !NT.batt.charging, bad = EAR.st === 'bad';
    el.replaceChildren(h('div', { class: 'lie' }, h('p', { class: 'nbig' }, '곧 화면이 까매져요'),
      h('p', null, '깨면 눈을 감은 채 화면을 두 번 두드리세요. 바로 소리가 나와요.'), h('p', null, '전원 단추로 화면을 끄지 마세요.' + (S().ear ? ' 코골이를 들을 수 없게 돼요.' : '')),
      bat ? h('p', { class: 'nwarn' }, '충전기를 꽂아 주세요. 밤새 켜 두어요.') : null, S().ear && bad ? h('p', { class: 'nwarn' }, earText()) : S().ear ? h('p', { class: 'nsub' }, EAR.st === 'on' ? '코골이도 듣고 있어요.' : '코골이 듣기를 켜는 중이에요.') : null,
      NT.lockBad ? h('p', { class: 'nwarn' }, '화면을 켜 둘 수 없어요. 휴대폰의 절전 모드를 꺼 주세요.') : null));
    later(bat || bad || NT.lockBad ? 16000 : 9000); return;
  }
  if (v === 'pads') {
    const on = SND.on;
    el.replaceChildren(h('div', { class: 'pads' },
      on ? pad('nStop', 'one', '소리 끄기', sndName(), () => { sndStop(1); nightView('black'); }) : pad('nCalm', 'one', '다시 잠들기', `${playOf(S().play).name}, ${S().mins}분 뒤 꺼져요`, () => calm()),
      pad('nWc', '', '화장실', '', () => { mark('wc'); sndStop(1); nightView('wc'); }),
      on ? pad('nOther', '', '다른 소리', '', () => nightView('hard')) : pad('nHard', '', '잠이 안 와요', '', () => { mark('hard'); nightView('hard'); }),
      h('div', { class: 'npfoot' }, on ? [link('nLess', '작게', () => { sndVol(S().vol - 0.12); nightView('pads'); }), link('nMore', '크게', () => { sndVol(S().vol + 0.12); nightView('pads'); })] : null,
        link('nUp', '아침이에요', () => { if (nearUp < 90 * MIN) nightEnd(); else nightView('sure'); }))),
      h('p', { class: 'npnote' }, nearUp > 90 * MIN ? '아직 밤이에요.' : nearUp > 0 ? '곧 일어날 때예요. 이대로 쉬어도 좋아요.' : '일어날 때가 지났어요.'));
    later(PADS_MS); return;
  }
  if (v === 'sure') { el.replaceChildren(h('div', { class: 'pads' }, pad('nNo', 'one', '더 잘래요', '아직 일어날 때가 아니에요', () => nightView('black')), pad('nYes', '', '일어날래요', '오늘 밤 기록을 마쳐요', () => nightEnd()))); later(PADS_MS); return; }
  if (v === 'wc') { NT.wcAt = Date.now(); el.replaceChildren(h('button', { id: 'nBack', type: 'button', class: 'wcbtn', onclick: e => { e.stopPropagation(); back(); } }, h('b', null, '천천히 다녀오세요'), h('span', null, '돌아와 누우면 화면을 누르세요'))); later(15 * MIN); return; }
  if (v === 'hard') {
    el.replaceChildren(h('div', { class: 'pads small' }, ...PLAYS.filter(p => p.id !== 'story').map(p => pad('nP_' + p.id, '', p.name, p.for, () => calm(p.id))), pad('nP_story', '', '다른 이야기', '', () => calm('story')), pad('nSit', '', '잠깐 일어나 앉기', '스무 분 넘게 말똥말똥할 때', () => { mark('sit'); sndStop(1); nightView('sit'); })));
    later(PADS_MS * 2); return;
  }
  if (v === 'sit') { el.replaceChildren(h('div', { class: 'lie' }, h('p', { class: 'nbig' }, '억지로 자지 않아도 돼요'), h('p', null, '어두운 데 편히 앉아 계세요. 불은 낮게, 휴대폰은 여기 두고요.'), h('p', null, '조용한 음악이나 종이책이 좋아요. 하품이 나거나 눈이 감기면 다시 누우세요.'), h('div', { class: 'pads low' }, pad('nLie', 'one', '다시 누웠어요', '', () => calm())))); later(40 * MIN); return; }
  if (v === 'ring') ringOn();
}
function calm(kind) { mark('calm'); sndPlay({ kind }); nightView('black'); }
function back() { mark('back'); if (S().again) sndPlay({}); nightView('black'); }
// 검은 화면을 누름: 잇달아 두 번이면 바로 소리
function nightTap() {
  if (!NT.on) return;
  const now = Date.now(), twice = now - NT.tap < DOUBLE_MS;
  lockOn(); full(true);
  if (SND.ctx && SND.ctx.state !== 'running') SND.ctx.resume().catch(() => {});
  if (['black', 'dawn', 'lie'].includes(NT.view)) { NT.tap = now; nightView('pads'); return; }
  if (NT.view === 'pads') { if (twice) { NT.tap = 0; calm(); } else nightView('black'); return; }
  if (['hard', 'sure'].includes(NT.view)) nightView('black');
}
// ── 아침 ──
function dawnPaint(q) { q = clamp(q, 0, 1); const a = [0, 0, 0], b = [255, 226, 178], u = q * q; nightEl().style.background = `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * u)).join(',')})`; }
function ringOn() {
  const el = nightEl(); let k = 0; sndStop(0.5);
  const go = () => { if (NT.view !== 'ring' || k > 100) { clearInterval(NT.ring); if (NT.view === 'ring') nightView('black'); return; } NT.quiet = chime(Math.min(1, 0.12 + k * 0.09)); if (navigator.vibrate && k > 5) try { navigator.vibrate([200, 300, 200]); } catch (e) { /* 무시 */ } k++; };
  clearInterval(NT.ring); NT.ring = setInterval(go, 6500); go();
  const off = f => e => { e.stopPropagation(); clearInterval(NT.ring); if (NT.quiet) NT.quiet(); f(); };
  el.replaceChildren(h('div', { class: 'ringbox' }, h('p', { class: 'nbig' }, clockText(S().up)), h('p', null, '좋은 아침이에요'), h('button', { id: 'nRise', type: 'button', class: 'btn gold big', onclick: off(() => nightEnd()) }, '일어났어요'), NT.snooze ? null : h('button', { id: 'nSnooze', type: 'button', class: 'nlink dark', onclick: off(() => { NT.snooze = Date.now() + 9 * MIN; NT.rang = false; nightView('black'); }) }, '9분만 더')));
}
async function nightEnd(at) {
  if (!NT.on) return;
  const n = NT.n;
  NT.on = false; disarmBack('night'); clearInterval(NT.beat); clearInterval(NT.ring); clearTimeout(NT.hide);
  n.up = at || Date.now();
  const brief = n.up - n.bed < BRIEF * MIN;               // 잠깐 켜 본 것은 밤으로 남기지 않는다
  sndStop(0.4); full(false);
  if (NT.lock) { NT.lock.release().catch(() => {}); NT.lock = null; }
  nightEl().hidden = true; nightEl().replaceChildren(); document.body.classList.remove('atnight'); NT.view = '';
  try { localStorage.removeItem(ON_KEY); } catch (e) { /* 무시 */ }
  applyLook();
  if (brief) { go('home', false); await earEnd(); await dropNight(n.id); NT.n = null; if (VIEW === 'home') refreshView(); toast(`${BRIEF}분이 안 되어 기록하지 않았어요.`, 3500); return; }
  go('morning', true, n.id);
  await earEnd();
  await putNight(n); sweepClips();
  NT.n = null;
  if (VIEW === 'morning') refreshView();
}
// 밤에 화면이 통째로 닫혔다가 다시 열렸을 때
function nightLeft() { try { const x = JSON.parse(localStorage.getItem(ON_KEY) || 'null'), n = x && NIGHTS.get(x.id); return n && n.bed && !n.up ? { n, t: x.t } : null; } catch (e) { return null; } }
function resumeCard(L) {
  const end = f => () => { try { localStorage.removeItem(ON_KEY); } catch (e) { /* 무시 */ } f(); };
  return h('section', { class: 'card now', id: 'resume' }, h('h2', { class: 'ser' }, '밤이 아직 이어지고 있어요'), h('p', null, `${clockAt(L.n.bed)}에 누웠고, 앱이 ${clockAt(L.t)}쯤 닫혔어요.`),
    h('div', { class: 'row' }, btn('이어서 자기', () => nightStart(L.n), 'gold', { id: 'rGo' }), btn('일어났어요', end(async () => { L.n.up = Math.max(L.t, Math.min(Date.now(), upAt(L.n))); await putNight(L.n); go('morning', true, L.n.id); }), '', { id: 'rUp' })));
}
document.addEventListener('visibilitychange', () => { if (!NT.on) return; if (document.visibilityState === 'hidden') { mark('hide'); return; } mark('show'); lockOn(); earCare(); });
