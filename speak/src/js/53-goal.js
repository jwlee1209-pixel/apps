// ───────────────────────── 6개월 로드맵 · 성과지표 · 하루 30분 ─────────────────────────
const monthKey = dn => dateOfNo(dn).slice(0, 7);
function kpiText(k, x) {
  if (!x) return null;
  if (k.k === 'pat') return `${x.v}개`;
  if (k.k === 'task') return `${x.v} / ${x.n}`;
  return `${x.v}${k.unit}`;
}
// 이 달 기록 남기기(값이 바뀌었을 때만). ev: 그달 말하기 평가 평균
const monthStart = key => dayNo(new Date(key + '-01T12:00:00'));
function saveMonthKpi(vals, t) {
  const key = monthKey(t), flat = { at: t };
  for (const k of KPIS) flat[k.k] = vals[k.k] ? vals[k.k].v : null;
  flat.ev = evalAvg(store.evals, monthStart(key), t);
  const old = store.kpi[key];
  if (old && KPIS.every(k => old[k.k] === flat[k.k]) && JSON.stringify(old.ev || null) === JSON.stringify(flat.ev)) return;
  store.kpi[key] = flat;
  save();
}
function viewGoal() {
  const t = today(), vals = kpiValues(store, t), mo = monthOf(store.log, t);
  saveMonthKpi(vals, t);
  const el = screen('goal', topBar('6개월 로드맵', { back: () => history.back() }));
  el.append(h('section', { class: 'qhead' }, h('p', { class: 'muted' }, `하루 30분 중 20분 넘게 직접 영어로 말하고, 매주 한 번은 내 영어를 재 봐요. 연습 ${Math.min(mo.m, 99)}개월째(${dateOfNo(mo.start).slice(5).replace('-', '/')} 시작).`)));
  // 로드맵
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '6개월 로드맵'), h('ol', { class: 'course roadmap' }, ROADMAP.map(r => h('li', { class: r.m < mo.m ? 'done' : r.m === mo.m ? 'cur' : '' }, h('div', { class: 'rolerow' },
    h('span', { class: 'dnum' }, r.m < mo.m ? h('span', { html: ic('check', 16) }) : `${r.m}월`),
    h('span', { class: 'dtxt' }, h('b', null, r.t), h('small', null, r.goal)),
    h('span', { class: 'dsc' }, r.m === mo.m ? '이번 달' : '')))))));
  // 성과지표
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '성과지표'), h('div', { class: 'kpis' }, KPIS.map(k => {
    const x = vals[k.k], txt = kpiText(k, x), met = x && kpiMet(k, x.v);
    const note = k.k === 'pat' ? `앱에 있는 핵심 패턴은 ${PATTERNS.length}개예요.` : k.k === 'talk' && !canTalk() ? 'Claude 판의 ‘Claude와 상황 대화’로 재요.' : '';
    return h('div', { class: 'kpi' + (met ? ' met' : ''), dataset: { kpi: k.k } },
      h('p', { class: 'kt' }, k.t), h('p', { class: 'kv' }, txt || '–'), h('p', { class: 'kg' }, `6개월 목표 ${k.lower ? `${k.goal}${k.unit} 이하` : k.k === 'task' ? `${k.goal}개 이상` : `${k.goal}${k.unit} 이상`}`, met ? ' ✓' : ''),
      h('p', { class: 'kh muted small' }, k.how + (x && x.n && k.k !== 'pat' && k.k !== 'task' ? ` · 최근 ${x.n}${k.k === 'pause' ? '라운드' : k.k === 'talk' ? '번' : '개'}` : '')), note ? h('p', { class: 'kh muted small' }, note) : null);
  }))));
  el.append(h('section', { class: 'qstart' }, h('h2', { class: 'sec' }, '실력 재기'),
    h('div', { class: 'row wrap' },
      h('button', { id: 'evalQuick', class: 'btn primary', type: 'button', onclick: () => startQuick({ n: 20, warm: false, label: '실력 평가' }) }, h('span', null, '응답 순발력: 질문 20개')),
      h('button', { id: 'evalTalk', class: 'btn', type: 'button', onclick: () => go('assr', true, `t:b${t % FLU_TOPICS.length}:60`) }, h('span', null, '1분 말하기 평가'))),
    h('p', { class: 'muted small' }, '일요일은 ‘주간 복습 및 실력 평가’ 날이에요. 1분 말하기 평가는 문법·발음·유창성을 함께 재고, 3초 넘는 멈춤은 유창성 지표에도 들어가요.')));
  // 말하기 평가 점수(문법·발음·유창성)
  const ev = store.evals || [], av30 = evalAvg(ev, t - 29, t);
  el.append(h('section', { class: 'coursebox', id: 'goalEval' }, h('h2', { class: 'sec' }, '말하기 평가 점수'),
    av30 ? h('p', { class: 'muted small' }, `최근 30일 ${av30.n}번 평균 — 문법 ${av30.g == null ? '–' : av30.g} · 발음 ${av30.p == null ? '–' : av30.p} · 유창성 ${av30.f == null ? '–' : av30.f} · 종합 ${av30.t}`) : h('p', { class: 'muted small' }, '아직 평가 기록이 없어요. 말하면 글로 바꿔 문법·발음·유창성을 자동으로 평가해요.'),
    asChart(ev) || null,
    h('div', { class: 'row' }, h('button', { id: 'goAssess', class: 'btn', type: 'button', onclick: () => go('assess') }, h('span', null, '말하기 평가 하기')))));
  // 달마다 기록
  const months = Object.keys(store.kpi).sort().slice(-6);
  if (months.length) el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '달마다 기록'), h('div', { class: 'tablewrap' }, h('table', { class: 'flustats kpihist' },
    h('thead', null, h('tr', null, h('th', null, ''), ...months.map(m => h('th', null, m.slice(2).replace('-', '.'))))),
    h('tbody', null, KPIS.map(k => h('tr', null, h('th', null, k.t), ...months.map(m => { const v = store.kpi[m][k.k]; return h('td', null, v == null ? '–' : k.k === 'task' ? `${v}/10` : k.k === 'pat' ? String(v) : `${v}${k.unit}`); }))),
      h('tr', null, h('th', null, '말하기 평가(문법·발음·유창성)'), ...months.map(m => { const e = store.kpi[m].ev; return h('td', null, e ? `${e.g == null ? '–' : e.g}·${e.p == null ? '–' : e.p}·${e.f == null ? '–' : e.f}` : '–'); })))))));
  // 하루 30분·요일별 주제(참고)
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '하루 30분 · 요일별 주제'),
    h('ul', { class: 'qnotes left' }, DAY30.map(b => h('li', null, h('b', null, `${b.at} ${b.t}`), ` — ${b.d}`))),
    h('ul', { class: 'qnotes left' }, [1, 2, 3, 4, 5, 6, 0].map(d => h('li', { class: d === weekdayOf(t) ? 'today' : '' }, h('b', null, `${WEEK_KO[d]}요일`), ` — ${WEEKDAY[d].t}`)))));
}
// 처음 화면 ‘오늘의 30분’ 카드
function today30El() {
  const t = today(), wdn = weekdayOf(t), wd = WEEKDAY[wdn], blk = (store.log[t] && store.log[t].blk) || {};
  const n = DAY30.filter(b => blk[b.k]).length;
  const card = h('section', { class: 'today30', 'aria-label': '오늘의 30분' },
    h('div', { class: 't30head' }, h('div', null, h('h2', { class: 'sec' }, '오늘의 30분'), h('p', { class: 'muted small' }, `${WEEK_KO[wdn]}요일 · ${wd.t}`)),
      h('button', { id: 'goalBtn', class: 'btn ghost small', type: 'button', onclick: () => go('goal') }, h('span', null, '로드맵·성과'))));
  const list = h('ol', { class: 't30' });
  for (const [i, b] of DAY30.entries()) {
    const done = !!blk[b.k];
    const extra = [];
    if (b.k === 'talk') {
      if (wd.flu432) extra.push(h('button', { class: 'btn ghost small', type: 'button', dataset: { b: 'flu' }, onclick: () => go('flu') }, h('span', null, '4-3-2')));
      if (wd.eval) extra.push(h('button', { class: 'btn ghost small', type: 'button', dataset: { b: 'assess' }, onclick: () => go('assr', true, `t:b${t % FLU_TOPICS.length}:60`) }, h('span', null, '1분 말하기 평가')));
      if (wd.roles.length) extra.push(h('button', { class: 'btn ghost small', type: 'button', dataset: { b: 'role' }, onclick: () => startRole(wd.roles[t % wd.roles.length]) }, h('span', null, '상황극')));
    }
    list.append(h('li', { class: done ? 'done' : '' },
      h('button', { type: 'button', class: 't30row', dataset: { blk: b.k }, onclick: () => startBlock(b.k) },
        h('span', { class: 'dnum' }, done ? h('span', { html: ic('check', 16) }) : String(i + 1)),
        h('span', { class: 'dtxt' }, h('b', null, `${b.t}`), h('small', null, `${b.at} · ${b.k === 'talk' ? (wd.eval ? '실력 평가: 질문 20개 즉문즉답' : `즉문즉답(${wd.t})`) : b.d}`))),
      extra.length ? h('span', { class: 't30x' }, ...extra) : null));
  }
  card.append(list, h('p', { class: 'muted small t30foot' }, `마친 칸 ${n}/${DAY30.length}` + (n === DAY30.length ? ' — 오늘 30분 완료!' : '')));
  return card;
}
