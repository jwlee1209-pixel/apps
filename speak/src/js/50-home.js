// ───────────────────────── 처음 화면 · 날 보기 · 발음 연습실 · 내 문장 ─────────────────────────
function todayPlan() {
  const t = today(), d = nextDayNum(store) || 1, doneToday = !!(store.log[t] && store.log[t].done);
  const due = dueIds(store.cards, t, store.settings.rev, d).length, dueAll = dueIds(store.cards, t, 999).length;
  return { t, d, doneToday, due, dueAll };
}
function viewHome() {
  const p = todayPlan(), day = DAYS[p.d - 1], first = parseMarkup(day.s[0][0]);
  const gear = h('button', { class: 'iconbtn', type: 'button', 'aria-label': '설정', onclick: () => go('settings'), html: ic('gear') });
  const el = screen('home', h('header', { class: 'top home-top' }, h('h1', { class: 'brand' }, '영어 입 트기'), gear));
  // 홈 화면에 추가(웹 주소로 연 휴대폰 브라우저에서만)
  const a2 = installCard();
  if (a2) el.append(a2);
  // 하던 연습
  if (store.ses && store.ses.steps && store.ses.steps[store.ses.i]) {
    const s = store.ses, what = s.kind === 'day' ? `Day ${s.d} ${DAYS[s.d - 1].t}` : s.kind === 'review' ? '복습' : s.kind === 'focus' ? `발음 연습 ${FOCUS[s.fid] ? FOCUS[s.fid].name : ''}` : s.kind === 'follow' ? `문장 따라하기${s.label ? ' ' + s.label : ''}` : s.kind === 'pattern' ? `핵심 패턴${s.label ? ' · ' + s.label : ''}` : s.kind === 'quick' ? `3초 즉문즉답${s.label ? ' · ' + s.label : ''}` : s.kind === 'shadow' ? '쉐도잉' : s.kind === 'role' ? `상황 대화 · ${s.label}` : s.kind === 'fix' ? '교정 및 반복' : '연습';
    el.append(h('section', { class: 'resume' },
      h('p', null, h('b', null, '하던 연습이 있어요'), h('span', { class: 'muted' }, ` ${what} — ${s.i + 1}/${s.steps.length - 1}단계`)),
      h('div', { class: 'row' },
        h('button', { id: 'resumeBtn', class: 'btn primary', type: 'button', onclick: () => { SS.ses = store.ses; SS.tick = Date.now(); go('lesson'); } }, h('span', null, '이어서 하기')),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => { store.ses = null; save(); viewHome(); } }, h('span', null, '그만두기')))));
  }
  // 하루 30분 프로그램
  el.append(today30El());
  // 오늘의 문장(소리 악보)
  const hero = h('section', { class: 'hero' },
    h('div', { class: 'herotag' }, h('span', { class: 'daypill' }, `Day ${p.d}`), h('span', null, day.t), store.cycle > 1 ? h('span', { class: 'muted' }, `${store.cycle}회차`) : null),
    scoreEl(first, { size: 'hero' }),
    h('p', { class: 'ko' }, day.s[0][1]),
    h('div', { class: 'herofoot' }, playBtn(() => first.text, { text: '들어 보기', cls: 'ghost' }), h('span', { class: 'focusname' }, '오늘의 발음 ', h('b', null, FOCUS[day.f].name))));
  el.append(hero);
  const cta = h('section', { class: 'cta' });
  if (!p.doneToday) {
    cta.append(h('button', { id: 'startToday', class: 'btn primary wide big', type: 'button', onclick: () => startDay(p.d) }, h('span', null, '오늘 연습 시작')),
      h('p', { class: 'muted center' }, `새 문장 10${p.due ? ` · 복습 ${p.due}` : ''} · 약 ${12 + Math.round(p.due * 0.4)}분`));
  } else {
    cta.append(h('p', { class: 'donebadge' }, icEl('check', 18), h('span', null, '오늘 연습을 마쳤어요. 내일 또 만나요!')),
      h('div', { class: 'row' },
        p.dueAll ? h('button', { class: 'btn', type: 'button', onclick: startReview }, h('span', null, `복습 ${p.dueAll}문장 더`)) : null,
        h('button', { id: 'aheadBtn', class: 'btn ghost', type: 'button', onclick: () => startDay(p.d) }, h('span', null, `Day ${p.d} 미리 하기`))));
  }
  if (!canListen() && CL.dictReady) cta.append(h('p', { class: 'warn' }, noListenMsg() + (IN_CLAUDE ? '' : ' 듣기·녹음·억양 비교는 됩니다.')));
  el.append(cta);
  // 연속 학습 달력(5주)
  const t = p.t, st = streakFromLog(store.log, t);
  const cal = h('div', { class: 'cal', role: 'img', 'aria-label': `최근 5주 연습 기록, 연속 ${st}일` });
  const wd = new Date(t * 86400000).getUTCDay(), start = t - wd - 28;
  for (const w of WEEKDAY_KO) cal.append(h('span', { class: 'wd' }, w));
  for (let k = start; k < start + 35; k++) {
    const lg = store.log[k], cls = k > t ? 'fut' : lg && lg.done ? 'done' : lg && lg.said ? 'some' : '';
    cal.append(h('i', { class: cls + (k === t ? ' now' : ''), title: dateOfNo(k) }));
  }
  const wk = Object.keys(store.log).map(Number).filter(k => k > t - 7 && store.log[k].done).length;
  const total = Object.keys(store.log).filter(k => store.log[k].done).length;
  el.append(h('section', { class: 'streak' }, h('h2', { class: 'sec' }, st ? `연속 ${st}일째` : '연습 기록'),
    h('div', { class: 'streakbox' }, cal, h('p', { class: 'muted' }, total ? `최근 7일 중 ${wk}일, 모두 ${total}일 연습했어요. 하루 한 번 15분이면 충분해요.` : '하루에 한 번, 15분씩 매일 하는 것이 가장 효과가 커요. 마친 날은 보라색으로 채워져요.'))));
  // 약한 낱말
  const weak = weakList(store.weak, 10);
  if (weak.length) el.append(h('section', { class: 'weak' }, h('h2', { class: 'sec' }, '자주 틀리는 낱말'), h('p', { class: 'muted' }, '눌러서 들어 보세요. 세 번 맞게 말하면 빠져요.'),
    h('div', { class: 'chips' }, weak.map(x => h('button', { class: 'chip', type: 'button', lang: 'en', title: x.g ? `‘${x.g}’처럼 들렸어요` : '', onclick: () => { speak(x.w, store.settings.rate * 0.9); if (x.c && CAT[x.c]) toast(`${x.w}${x.g ? ` — ‘${x.g}’처럼 들렸어요` : ''}. ${CAT[x.c].tip}`, 6500); } }, icEl('sound', 16), h('span', null, x.w), x.c ? h('small', null, CAT[x.c].name) : null)))));
  // 도구
  const pt = patToday(), qsum = quickSummary(store.log, today(), 7);
  el.append(h('section', { class: 'tools' },
    toolBtn('assess', '말하기 평가', (() => { const e = store.evals[store.evals.length - 1]; return `말하면 글로 바꿔 문법·발음·유창성 자동 평가${e ? ` · 마지막 ${e.t}점(${e.lv})` : ''}`; })(), () => go('assess')),
    toolBtn('quick', '3초 즉문즉답', `질문을 듣고 ${qSec()}초 안에 답 시작${qsum.avg != null ? ` · 최근 평균 ${fmtSec(qsum.avg)}초` : ' · 시간 버는 표현'}`, () => go('quick')),
    toolBtn('pat', '핵심 패턴 100', `앞부분은 덩어리로, 뒷부분만 바꿔 말하기 · 입에 붙음 ${pt.prog.auto}/100${pt.due.length ? ` · 복습 ${pt.due.length}` : ''}${pt.done ? ' · 오늘 마침' : ''}`, () => go('pat')),
    toolBtn('shadow', '쉐도잉 5단계', '글 없이 듣기 → 글 확인 → 따라 5번 → 보지 않고 → 바꿔 말하기', () => startShadow()),
    toolBtn('flu', '4-3-2 말하기', '같은 주제를 시간을 줄여 세 번 — 멈춤·머뭇거림 줄이기', () => go('flu')),
    toolBtn('role', '상황 대화', `조교사 통화·경매장·입국심사 등 10가지${canTalk() ? ' · Claude와 자유 대화' : ''}`, () => go('role')),
    toolBtn('mail', '이메일로 말하기', '받은 업무 이메일에 영어로 먼저 답해 보기', () => go('mail')),
    toolBtn('goal', '6개월 로드맵·성과', '응답 순발력·듣기·유창성 등 6가지 지표', () => go('goal')),
    toolBtn('follow', '문장 따라하기', '문장을 골라 듣고 따라 말하기만. 잘 안 되면 요령과 단계별 연습', () => go('follow')),
    toolBtn('lab', '발음 연습실', '헷갈리는 소리 30가지를 따로 연습', () => go('lab')),
    toolBtn('mine', '내 문장 연습', '회의·통화에 쓸 문장을 넣고 연습', () => go('mine')),
    p.dueAll ? toolBtn('review', `복습만 하기`, `오늘 복습할 문장 ${p.dueAll}개`, startReview) : null));
  // 30일 과정
  const list = h('ol', { class: 'course' });
  DAYS.forEach((dy, i) => {
    const d = i + 1, e = store.days[d], cur = d === p.d;
    list.append(h('li', { class: (e && e.cy >= store.cycle ? 'done' : '') + (cur ? ' cur' : '') },
      h('button', { type: 'button', class: 'dayrow', dataset: { d }, onclick: () => go('day', true, d) },
        h('span', { class: 'dnum' }, e && e.cy >= store.cycle ? h('span', { html: ic('check', 16) }) : String(d)),
        h('span', { class: 'dtxt' }, h('b', null, dy.t), h('small', null, FOCUS[dy.f].name)),
        h('span', { class: 'dsc' }, e && e.sc != null ? `${e.sc}점` : cur ? '오늘' : ''))));
  });
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '30일 과정'), list));
  el.append(h('footer', { class: 'foot' }, h('p', null, `영어 입 트기 v${APP_VER}${IN_CLAUDE ? ' · Claude 판' : ''}`), h('p', null, IN_CLAUDE
    ? `말소리는 Claude 음성 입력이 글로 바꿔 이 화면에는 글만 와요. 목소리는 ${engine() === 'claude' ? 'Claude 목소리' : '기기 목소리'}예요. 기록은 ${DB.state === 'on' ? 'Claude 저장소의 내 칸(나만 볼 수 있음)에 저장돼 PC·휴대폰 어디서 열어도 이어져요.' : DB.state === 'wait' ? '불러오는 중이에요.' : '이 브라우저에만 저장돼요.'}`
    : '음성 인식은 브라우저 기능이라 크롬에서는 말소리가 구글 인식 서버로 가서 글로 바뀌어요. 녹음(억양 비교)은 이 기기 밖으로 나가지 않아요. 기록은 이 브라우저에만 저장돼요.')));
}
// 메뉴 단추: 앞에 그림 아이콘(v2.1), 제목·설명, 끝에 화살표
const TOOL_IC = { assess: 'gauge', quick: 'stopwatch', pat: 'puzzle', shadow: 'phones', flu: 'hourglass', role: 'chat', mail: 'mail', goal: 'flag', follow: 'repeat', lab: 'lips', mine: 'pen', review: 'box', hard: 'target', today: 'cal' };
function toolBtn(id, title, sub, fn) {
  return h('button', { class: 'tool', type: 'button', id: 'tool-' + id, onclick: fn }, h('span', { class: 'tic', html: ic(TOOL_IC[id] || 'next', 22) }), h('b', null, title), h('small', null, sub), icEl('next', 18));
}
// 날 보기: 열 문장 미리 듣기 + 이 날 연습하기
function viewDay(d) {
  const day = DAYS[d - 1];
  if (!day) { go('home', false); return; }
  const f = FOCUS[day.f], e = store.days[d];
  const el = screen('day', topBar(`Day ${d} ${day.t}`, { back: () => history.back() }));
  el.append(h('section', { class: 'dayhead' },
    h('p', null, '발음 포인트 ', h('b', null, f.title)),
    e ? h('p', { class: 'muted' }, `${e.n || 0}번 연습 · 따라 말하기 평균 ${e.sc != null ? e.sc + '점' : '—'} · 우리말 보고 말하기 ${e.rc != null ? e.rc + '/10' : '—'}`) : null));
  const list = h('ol', { class: 'sents' });
  day.s.forEach(([src, ko], i) => {
    const P = parseMarkup(src), c = store.cards[`${d}-${i + 1}`];
    list.append(h('li', null, playBtn(() => P.text, { text: '', cls: 'ghost round', label: '듣기' }), h('div', null, scoreEl(P, { size: 'sm' }), h('p', { class: 'ko' }, ko), c ? h('small', { class: 'muted' }, `복습 상자 ${c.b + 1} · 다음 ${c.d <= today() ? '오늘' : dateOfNo(c.d).slice(5).replace('-', '/')}`) : null)));
  });
  el.append(list);
  el.append(h('footer', { class: 'stepfoot' },
    h('button', { id: 'dayFollow', class: 'btn', type: 'button', onclick: () => startFollow(day.s.map((_, i) => `${d}-${i + 1}`), `Day ${d}`) }, icEl('mic', 18), h('span', null, '따라하기만')),
    h('button', { id: 'dayStart', class: 'btn primary wide', type: 'button', onclick: () => startDay(d) }, h('span', null, '이 날 연습하기'))));
}
// 발음 연습실: 30가지 발음 포인트
function viewLab() {
  const el = screen('lab', topBar('발음 연습실', { back: () => history.back() }));
  el.append(h('p', { class: 'muted pad' }, '한국어 화자가 자주 헷갈리는 소리예요. 듣고 고르기와 말해 보기로 따로 연습할 수 있어요.'));
  const list = h('ol', { class: 'course lab' });
  DAYS.forEach((dy, i) => {
    const f = FOCUS[dy.f], r = store.focus[dy.f];
    list.append(h('li', null, h('button', { type: 'button', class: 'dayrow', dataset: { f: dy.f }, onclick: () => startFocus(dy.f) },
      h('span', { class: 'dnum' }, String(i + 1)), h('span', { class: 'dtxt' }, h('b', null, f.name), h('small', null, f.title)), h('span', { class: 'dsc' }, r && r.n ? `${r.n}회` : ''))));
  });
  el.append(list);
}
// 내 문장: 영어(필수)와 뜻(선택)을 넣어 두고 연습
function viewMine() {
  const el = screen('mine', topBar('내 문장 연습', { back: () => history.back() }));
  const en = h('textarea', { id: 'mineEn', rows: 2, lang: 'en', placeholder: 'Could you send me the details by Friday?', autocapitalize: 'sentences', spellcheck: 'true' });
  const ko = h('input', { id: 'mineKo', type: 'text', placeholder: '뜻(선택) — 금요일까지 자세한 내용을 보내 주시겠어요?' });
  const add = () => {
    const t = en.value.replace(/\s+/g, ' ').trim();
    if (!t) { toast('영어 문장을 넣어 주세요.'); return; }
    if (!/[a-z]/i.test(t)) { toast('영어로 써 주세요.'); return; }
    store.mine.unshift({ id: 'm' + Date.now().toString(36), en: t.slice(0, 300), ko: ko.value.trim().slice(0, 200) });
    save();
    viewMine();
  };
  el.append(h('section', { class: 'mineform' },
    h('label', { for: 'mineEn' }, '영어 문장'), en, h('label', { for: 'mineKo' }, '우리말 뜻'), ko,
    h('button', { id: 'mineAdd', class: 'btn primary', type: 'button', onclick: add }, icEl('plus', 18), h('span', null, '넣기')),
    h('p', { class: 'muted' }, '강세 표시 없이 문장 그대로 연습해요. 듣기·따라 말하기 점수·억양 비교는 똑같이 돼요.')));
  if (store.mine.length) {
    el.append(h('div', { class: 'row pad' }, h('button', { id: 'mineAll', class: 'btn', type: 'button', onclick: () => startMine(store.mine.map(x => x.id)) }, icEl('mic', 18), h('span', null, `모두 연습하기 (${store.mine.length})`))));
    el.append(h('ol', { class: 'sents mine' }, store.mine.map(m => h('li', null,
      playBtn(() => m.en, { text: '', cls: 'ghost round', label: '듣기' }),
      h('button', { class: 'minetxt', type: 'button', onclick: () => startMine([m.id]) }, h('span', { lang: 'en' }, m.en), m.ko ? h('small', null, m.ko) : null),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': '지우기', html: ic('trash', 18), onclick: () => { store.mine = store.mine.filter(x => x.id !== m.id); save(); viewMine(); } })))));
  } else el.append(h('p', { class: 'muted pad' }, '아직 넣은 문장이 없어요.'));
}

// 문장 따라하기: 어려웠던 문장 · 오늘 문장 · 날마다 열 문장
function viewFollow() {
  const el = screen('follow', topBar('문장 따라하기', { back: () => history.back() }));
  const p = todayPlan(), hard = hardIds(10);
  el.append(h('p', { class: 'muted pad' }, '듣고 바로 따라 말하는 연습만 해요. 80점이 안 되거나 소리 실수가 있으면 무엇이 문제였는지 요령을 알려 주고, 낱말 → 덩어리 → 전체 순서로 단계별로 따라 하게 해요.'));
  const quick = h('section', { class: 'tools' });
  if (hard.length) quick.append(toolBtn('hard', `어려웠던 문장 ${hard.length}개`, '점수가 낮았던 문장부터', () => startFollow(hard, '어려웠던 문장')));
  quick.append(toolBtn('today', `오늘 문장 (Day ${p.d})`, DAYS[p.d - 1].t, () => startFollow(DAYS[p.d - 1].s.map((_, i) => `${p.d}-${i + 1}`), `Day ${p.d}`)));
  el.append(quick);
  const list = h('ol', { class: 'course' });
  DAYS.forEach((dy, i) => {
    const d = i + 1, ids = dy.s.map((_, k) => `${d}-${k + 1}`), sc = ids.map(id => store.fol[id]).filter(Boolean);
    const avg = sc.length ? Math.round(sc.reduce((a, e) => a + (e.b || 0), 0) / sc.length) : null;
    const learned = store.days[d] && store.days[d].cy;
    list.append(h('li', { class: learned ? 'done' : '' }, h('button', { type: 'button', class: 'dayrow', dataset: { fd: d }, onclick: () => startFollow(ids, `Day ${d}`) },
      h('span', { class: 'dnum' }, learned ? h('span', { html: ic('check', 16) }) : String(d)),
      h('span', { class: 'dtxt' }, h('b', null, dy.t), h('small', null, `${dy.s.length}문장${sc.length ? ` · ${sc.length}문장 따라 해 봄` : ''}`)),
      h('span', { class: 'dsc' }, avg != null ? `${avg}점` : ''))));
  });
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '날마다 열 문장'), list));
}
