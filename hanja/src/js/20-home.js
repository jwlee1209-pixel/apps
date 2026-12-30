// ───────────────────────── 첫 화면: 목표·예상 점수·오늘의 공부·목판 글자판 ─────────────────────────
const HNUM = '〇一二三四五六七八九'; const hanNum = n => (n < 10 ? HNUM[n] : n < 20 ? '十' + (n % 10 ? HNUM[n % 10] : '') : HNUM[Math.floor(n / 10)] + '十' + (n % 10 ? HNUM[n % 10] : ''));
const BOARD = { lv: -1, page: 0 };
// 목판 한 장: 오른쪽 위에서 아래로 백 자. 익힐수록 먹이 진해지고, 오늘 다시 볼 글자에는 붉은 권점이 찍힌다
function boardEl(lv, page, onpick) {
  const L = CBYLV[lv], P = Math.ceil(L.length / 100), now = nowMin(), end = addDays(dayStart(now), 1), part = L.slice(page * 100, page * 100 + 100), rows = Math.min(10, Math.max(5, Math.ceil(part.length / 10)));
  const g = h('div', { class: 'board', style: `--rows:${rows}`, role: 'group', 'aria-label': `${LEVELS[lv]} 글자판 ${page + 1}째 장` });
  for (let i = 0; i < rows * 10; i++) {
    const o = part[i], col = Math.floor(i / rows), place = `grid-column:${col < 5 ? 11 - col : 10 - col};grid-row:${i % rows + 1}`; if (!o) { g.append(h('span', { class: 'bc none', style: place })); continue; }
    const k = store.cards['r' + o.c], ink = inkOf(store, o.c, now);
    g.append(h('button', { type: 'button', class: `bc i${ink}` + (k && k[3] < end ? ' due' : ''), style: place, lang: 'ko-Hani', 'aria-label': hunMain(o), onclick: () => onpick(o, part) }, o.c));
  }
  g.append(h('span', { class: 'fold', style: `grid-row:1/${rows + 1}`, 'aria-hidden': 'true', html: '<svg viewBox="0 0 20 16" class="fish"><path d="M0 0h20v16l-10-7L0 16z" fill="currentColor"/></svg>' }, h('b', { lang: 'ko-Hani' }, LEVEL_HZ[lv]), h('i', { lang: 'ko-Hani' }, hanNum(page + 1)), h('span', { class: 'fishd', html: '<svg viewBox="0 0 20 16" class="fish"><path d="M0 16h20V0L10 7 0 0z" fill="currentColor"/></svg>' })));
  return { el: g, pages: P };
}
const LEVEL_HZ = ['八級', '七級二', '七級', '六級二', '六級', '五級二', '五級', '四級二', '四級', '三級二', '三級', '二級', '一級'];
// 지금 배우는 자리가 있는 장
function boardHome() { const L = newChars(store), g = S().goal, o = L.length ? L[0] : null, lv = o ? o.lv : g; return { lv, page: o ? Math.floor(CBYLV[lv].indexOf(o) / 100) : 0 }; }
function boardBlock() {
  if (BOARD.lv < 0 || BOARD.lv > S().goal) Object.assign(BOARD, boardHome());
  const box = h('section', { class: 'boardbox', id: 'boardBox' });
  const paint = () => {
    const { lv } = BOARD, b = boardEl(lv, BOARD.page, (o, part) => openChar(o.c, part.map(x => x.c))), n = CBYLV[lv].length, got = CBYLV[lv].filter(o => store.cards['r' + o.c]).length;
    const turn = d => { let p = BOARD.page + d, l = lv; if (p < 0) { l = lv - 1; if (l < 0) return; p = Math.ceil(CBYLV[l].length / 100) - 1; } else if (p >= b.pages) { l = lv + 1; if (l > S().goal) return; p = 0; } BOARD.lv = l; BOARD.page = p; paint(); };
    const atEnd = lv === S().goal && BOARD.page === b.pages - 1, atStart = lv === 0 && BOARD.page === 0;
    box.replaceChildren(h('div', { class: 'bhead' }, h('h2', null, `${LEVELS[lv]} 글자판`), h('span', { class: 'bcount' }, `${comma(got)} / ${comma(n)}자`)), b.el,
      h('div', { class: 'bfoot' }, h('button', { type: 'button', class: 'bturn', id: 'bNext', disabled: atEnd || null, 'aria-label': '다음 장', onclick: () => turn(1), html: ic('back', 20) }), h('span', null, `${BOARD.page + 1} / ${b.pages}장`), h('button', { type: 'button', class: 'bturn', id: 'bPrev', disabled: atStart || null, 'aria-label': '앞 장', onclick: () => turn(-1), html: ic('next', 20) })));
    let x0 = null; b.el.ontouchstart = e => { x0 = e.touches[0].clientX; }; b.el.ontouchend = e => { if (x0 === null) return; const d = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(d) > 60) turn(d > 0 ? 1 : -1); };
  };
  paint(); return box;
}
function planLine(p) {
  const L = []; if (p.due.length) L.push(['다시 볼 것', p.due.length]); if (p.fresh) L.push(['새 글자', p.fresh]); if (p.wfresh) L.push(['새 쓰기', p.wfresh]); L.push(['시험 문제', p.types + p.idioms.length]);
  return h('dl', { class: 'plan' }, L.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, comma(b)))));
}
// 예상 점수 자: 눈금 위에 지금 자리와 합격선
function scoreRuler() {
  const s = scoreOf(store, nowMin()); if (!s) return null;
  if (s.sure < 0.12) return h('button', { type: 'button', class: 'scorehint', id: 'btnPlace', onclick: () => startPlace() }, '3분 실력 재기를 하면 예상 점수가 나와요', icEl('next', 17));
  const pct = v => `${clamp(v / s.total * 100, 0, 100)}%`, ok = s.score >= s.pass;
  return h('button', { type: 'button', class: 'ruler', id: 'ruler', onclick: () => openScore(s), 'aria-label': `지금 시험을 보면 ${s.total}문항 가운데 ${s.score}개쯤 맞아요. 합격은 ${s.pass}개` },
    h('span', { class: 'rtop' }, h('span', null, '지금 시험을 보면'), h('b', { class: ok ? 'ok' : '' }, `${s.score}개쯤`), h('span', { class: 'rpass' }, `합격 ${s.pass}개`)),
    h('span', { class: 'rbar' }, h('i', { style: `width:${pct(s.score)}`, class: ok ? 'ok' : '' }), h('em', { style: `left:${pct(s.pass)}` })));
}
function openScore(s) {
  const e = EXAM[S().goal];
  openDialog(dlgBox('예상 점수', h('p', null, `${LEVELS[S().goal]} 시험은 ${e.total}문항, ${e.min}분이고 ${e.pass}개를 맞으면 합격이에요. 지금은 ${s.score}개쯤으로 어림해요.`),
    h('div', { class: 'tbars' }, typesOf(S().goal).map(t => h('div', { class: 'tbar' }, h('span', null, t.name), h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(s.by[t.id] * 100)}%` })), h('span', { class: 'tn' }, `${Math.round(s.by[t.id] * e.n[t.id])} / ${e.n[t.id]}`)))),
    h('p', { class: 'fine' }, '복습 기록으로 셈한 어림이에요. 모의시험을 보면 더 정확히 알 수 있어요.'), h('div', { class: 'dlgbtns' }, btn('모의시험 보기', () => { closeDialog(); go('exam'); }), btn('닫기', closeDialog, 'primary'))));
}
function viewHome() {
  const now = nowMin(), p = planOf(store, now), left = p.pace.left, e = EXAM[S().goal], done = p.due.length === 0 && p.fresh === 0 && p.wfresh === 0 && p.done[1] + p.done[0] > 0;
  const main = h('div', { id: 'home', class: 'view' });
  const day = left === null ? (S().exam ? '시험일이 지났어요' : '시험일 정하기') : left === 0 ? '오늘이 시험일이에요' : `${dateText(S().exam)} 시험까지 ${left}일`;
  main.append(h('header', { class: 'top' }, h('h1', null, '한자 눈 트기'), iconBtn('btnSet', '설정', 'gear', () => go('settings'))),
    h('button', { type: 'button', class: 'goal', id: 'btnGoal', onclick: openGoal }, h('b', null, e.name), h('span', null, day), h('span', { class: 'gn' }, `읽기 ${comma(e.read)}자`, e.write ? `, 쓰기 ${comma(e.write)}자` : '')));
  const r = scoreRuler(); if (r) main.append(r);
  const cta = h('section', { class: 'cta' + (done ? ' done' : '') });
  if (done) cta.append(h('p', { class: 'donemsg' }, h('span', { class: 'seal small', lang: 'ko-Hani', 'aria-hidden': 'true' }, '完'), h('span', null, h('b', null, '오늘 몫을 마쳤어요'), h('small', null, tomorrowLine()))), h('div', { class: 'row' }, btn('새 글자 더 배우기', () => startStudy({ more: 5 }), '', { id: 'btnMore' }), btn('시험 문제 풀기', () => go('exam'))));
  else cta.append(h('button', { type: 'button', class: 'btn primary big', id: 'btnStudy', onclick: () => startStudy() }, h('span', null, '오늘의 공부'), h('small', null, `${p.min}분쯤`)), planLine(p));
  if (p.over) cta.append(h('p', { class: 'fine' }, `다시 볼 것이 ${comma(p.over)}개 더 있어요. 잊기 쉬운 것부터 하루 ${S().limit}개씩 보여 줘요.`));
  if (p.tight && !store.tips.tight) cta.append(h('p', { class: 'warn' }, `시험일까지 모두 보려면 하루 ${p.pace.per}자를 배워야 해요. 하루 ${PACE_MAX}자까지만 넣었으니, 아는 글자를 먼저 빼거나 급수를 낮추는 것도 생각해 보세요.`));
  main.append(cta);
  if (a2hsCardOn()) main.append(installCard());
  const left0 = newChars(store).length;
  if (left0 > 5) main.append(h('button', { type: 'button', class: 'linkrow', id: 'btnSift', onclick: () => startSift() }, h('span', null, h('b', null, '아는 글자 빼기'), h('small', null, `아직 안 본 ${comma(left0)}자를 훑으며 모르는 글자만 골라요`)), icEl('next', 20)));
  main.append(boardBlock());
  setMain(main, 'home');
}
function tomorrowLine() { const end = addDays(dayStart(nowMin()), 2); let n = 0; for (const k in store.cards) if (store.cards[k][3] < end && inScope(k, S().goal)) n++; return n ? `내일 다시 볼 것이 ${comma(n)}개 있어요` : '내일은 새 글자로 시작해요'; }
// 목표 급수와 시험일
function goalPicker(now, onpick) {
  return h('div', { class: 'levels', role: 'radiogroup', 'aria-label': '급수' }, EXAM.map(e => h('button', { type: 'button', role: 'radio', 'aria-checked': String(e.lv === now), class: 'lvb' + (e.lv === now ? ' on' : ''), dataset: { lv: e.lv }, onclick: ev => { for (const b of $$('.lvb')) { const on = b === ev.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); } onpick(e.lv); } }, h('b', null, e.name), h('small', null, `${comma(e.read)}자`))));
}
function openGoal() {
  let lv = S().goal, day = S().exam;
  const info = h('p', { class: 'fine', id: 'goalInfo' }), show = () => { info.textContent = levelLine(lv); }; show();
  const inp = h('input', { type: 'date', id: 'goalDay', value: day, min: ymd(new Date()), onchange: e => { day = ymdOk(e.target.value) ? e.target.value : ''; } });
  openDialog(dlgBox('목표', goalPicker(lv, v => { lv = v; show(); }), info, h('label', { class: 'field' }, h('span', null, '시험 보는 날'), inp), h('div', { class: 'row' }, btn('날짜 지우기', () => { day = ''; inp.value = ''; }, 'small')),
    h('div', { class: 'dlgbtns' }, btn('그만두기', closeDialog), btn('저장', () => { S().goal = lv; S().exam = day; BOARD.lv = -1; saveNow(); closeDialog(); refreshView(); toast(`목표를 ${LEVELS[lv]}${roOf(LEVELS[lv])} 바꿨어요`); }, 'primary', { id: 'goalSave' }))));
}
const levelLine = lv => { const e = EXAM[lv]; return `${e.name}${josa(e.name, '은', '는')} ${comma(e.read)}자를 읽고 ${e.write ? `${comma(e.write)}자를 써요` : '쓰기는 없어요'}. 시험은 ${e.total}문항에 ${e.min}분, ${e.pass}개를 맞으면 합격이에요.${e.nation ? ' 국가공인 급수예요.' : ''}`; };
