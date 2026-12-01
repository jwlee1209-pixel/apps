// ───────────────────────── 첫 화면·지난 대국·설정·화면 옮기기 ─────────────────────────
function go(name, push = true) {
  stopAI();
  if (name !== 'review') stopReview();
  if (push) { try { history.pushState({ s: name }, ''); } catch (e) { /* 무시 */ } }
  if (name === 'home') showHome();
  else if (name === 'game') showGame();
  else if (name === 'lessons') showLessons();
  else if (name === 'problems') showProblems();
  else if (name === 'records') showRecords();
  window.scrollTo(0, 0);
}
function glyph(kind) {
  // 첫 화면 칸의 작은 그림: 판 위 돌 몇 개(그 칸이 하는 일을 보여 준다)
  const g = s('svg', { class: 'glyph', viewBox: '0 0 40 40', 'aria-hidden': 'true' });
  g.append(s('rect', { x: 1, y: 1, width: 38, height: 38, rx: 6, fill: 'var(--wood)' }));
  for (let i = 0; i < 4; i++) { const v = 8 + i * 8; g.append(s('line', { x1: 8, y1: v, x2: 32, y2: v, stroke: 'var(--grid)', 'stroke-width': 0.9 }), s('line', { x1: v, y1: 8, x2: v, y2: 32, stroke: 'var(--grid)', 'stroke-width': 0.9 })); }
  const st = (x, y, c) => g.append(s('circle', { cx: 8 + x * 8, cy: 8 + y * 8, r: 3.7, fill: c ? '#151515' : '#F6F5F1', stroke: c ? 'none' : '#777', 'stroke-width': 0.6 }));
  if (kind === 'play') { st(1, 1, 1); st(2, 1, 0); st(2, 2, 1); st(1, 2, 0); }
  else if (kind === 'learn') { st(1, 1, 0); st(0, 1, 1); st(1, 0, 1); st(2, 1, 1); g.append(s('circle', { cx: 16, cy: 24, r: 3.4, fill: 'none', stroke: 'var(--mark)', 'stroke-width': 1.6 })); }
  else if (kind === 'prob') { st(0, 0, 0); st(1, 0, 0); st(0, 1, 0); st(2, 0, 1); st(1, 1, 1); st(0, 2, 1); g.append(s('path', { d: 'M28 28l4 4M32 28l-4 4', stroke: 'var(--mark)', 'stroke-width': 1.8 })); }
  else { st(1, 1, 1); st(2, 2, 0); st(3, 1, 1); g.append(s('polyline', { points: '8,30 16,22 24,26 32,12', fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2 })); }
  return g;
}
function showHome() {
  const app = $('#app');
  app.textContent = '';
  const cur = store.cur && !store.cur.result ? store.cur : null;
  const ld = LESSONS.filter(l => store.lessons[l.id]).length, pd = PROBLEMS.filter(p => store.probs[p.id] === 'solved').length;
  const tile = (cls, kind, title, sub, fn, meter) => h('button', { class: 'tile ' + (cls || ''), type: 'button', onclick: fn },
    glyph(kind), h('span', null, h('b', { text: title }), h('small', { text: sub }), meter != null ? h('span', { class: 'meter', style: 'display:block;margin-top:8px' }, h('i', { style: `width:${Math.round(meter * 100)}%` })) : null));
  app.append(h('section', { class: 'screen', id: 'home' },
    h('header', { class: 'top' }, h('span', { style: 'flex:1' }), h('button', { class: 'iconbtn', type: 'button', 'aria-label': '설정', id: 'btnSettings', onclick: settingsSheet, html: ic('gear') })),
    h('div', { class: 'body' },
      h('div', { class: 'home-hero' }, h('h1', { text: '바둑 배움터' }), h('p', { text: 'AI와 두고, 규칙과 수읽기를 하나씩 익힙니다.' })),
      cur ? h('button', { class: 'cont', type: 'button', id: 'btnContinue', onclick: () => go('game') }, miniBoard(cur.n, cur.setup, cur.moves),
        h('span', null, h('b', { text: '두던 대국 이어 두기' }), h('span', { class: 'num', text: `${cur.n}줄 · ${LEVEL_NAMES[cur.level]} · ${cur.moves.length}수 · ${fmtDate(cur.updated)}` }))) : null,
      h('div', { class: 'tiles' },
        tile('tile--main', 'play', 'AI와 대국', '9·13·19줄 · 입문부터 상급까지 · 힌트와 복기', () => newGameSheet()),
        tile('', 'learn', '규칙 배우기', `${ld}/${LESSONS.length}과 마침`, () => go('lessons'), ld / LESSONS.length),
        tile('', 'prob', '문제 풀기', `${pd}/${PROBLEMS.length} 맞힘`, () => go('problems'), pd / PROBLEMS.length),
        tile('tile--wide', 'rec', '지난 대국', store.games.length ? `${store.games.length}판 · AI 복기로 실수한 수 찾기` : '끝난 대국을 AI 복기로 다시 봅니다', () => go('records'))),
      h('p', { class: 'foot', text: 'AI는 몬테카를로 트리 탐색(신경망 이전 방식)으로 둡니다. 기록은 이 기기의 브라우저에만 저장됩니다.' }))));
}
function showRecords() {
  const app = $('#app');
  app.textContent = '';
  const list = h('div', { class: 'list' });
  if (!store.games.length) list.append(h('p', { class: 'hint', text: '아직 끝난 대국이 없습니다. AI와 한 판 두어 보세요.' }));
  for (const g of store.games) {
    const res = g.result ? (g.result.by === 'resign' ? `${colorName(g.result.winner)} 불계승` : g.result.text) : '';
    const win = g.human && g.result ? (g.result.winner === g.human ? '승' : '패') : '';
    list.append(h('button', { class: 'item', type: 'button', style: 'grid-template-columns:56px 1fr auto', onclick: () => openReview(g) },
      miniBoard(g.n, g.setup, g.moves, 52),
      h('span', null, h('b', { text: `${g.n}줄 · ${LEVEL_NAMES[g.level]}${g.handicap ? ` · ${g.handicap}점` : ''} · ${res}` }), h('small', { class: 'num', text: `${fmtDate(g.created)} · ${g.moves.length}수${g.review && g.review.complete ? ' · 복기 끝' : ''}` })),
      h('span', { class: 'tag ' + (win === '승' ? 'tag--good' : win ? 'tag--bad' : ''), text: win })));
  }
  app.append(h('section', { class: 'screen', id: 'records' },
    h('header', { class: 'top' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': '처음 화면', onclick: () => go('home'), html: ic('back') }), h('h1', { text: '지난 대국' })),
    h('div', { class: 'body' }, list)));
}
function applyTheme() {
  const t = store.settings.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
}
function settingsSheet() {
  const st = store.settings;
  sheet('설정', (box, close) => {
    const sw = (key, title, sub) => h('label', { class: 'switch' }, h('span', null, title, sub ? h('small', { text: sub }) : null),
      h('input', { type: 'checkbox', checked: st[key] ? true : null, onchange: e => { st[key] = e.target.checked; save(); if (store.cur && $('#game')) renderGame(); } }));
    box.append(
      sw('sound', '돌 놓는 소리'),
      sw('coords', '좌표 보이기', '판 위에 A~·1~ 좌표(다시 열면 바뀝니다)'),
      sw('wrbar', '승률 막대', '대국 중 AI 가 본 흑 승률'),
      sw('numbers', '수 번호', '돌 위에 둔 차례'),
      h('div', { class: 'field', style: 'margin-top:14px' }, h('div', { class: 'lab', text: '두 번 눌러 두기' }),
        seg([['auto', '13·19줄만'], ['on', '늘'], ['off', '안 함']], st.confirm, v => { st.confirm = v; save(); }, '두 번 눌러 두기'),
        h('p', { class: 'hint', text: '처음 누르면 흐린 돌이 보이고, 같은 곳을 한 번 더 누르면 놓입니다. 작은 화면에서 잘못 두는 일을 줄입니다.' })),
      h('div', { class: 'field' }, h('div', { class: 'lab', text: '화면' }), seg([['auto', '기기 설정'], ['light', '밝게'], ['dark', '어둡게']], st.theme, v => { st.theme = v; save(); applyTheme(); }, '화면 밝기')),
      h('div', { class: 'menu', style: 'margin-top:6px' },
        h('button', { type: 'button', class: 'danger', onclick: async () => {
          close();
          if (await ask('지난 대국·배우기·문제 기록을 모두 지울까요?', { ok: '모두 지우기', danger: true })) { store.games = []; store.lessons = {}; store.probs = {}; store.cur = null; save(); go('home'); toast('기록을 지웠습니다'); }
        } }, h('span', { html: ic('trash') }), '기록 모두 지우기')));
  });
}
