// ───────────────────────── 말하기 평가(v2.0): 말한 영어를 글로 바꾸고 문법·발음·유창성 자동 평가 ─────────────────────────
// 과제 열쇠(주소): 'q:q12' 질문에 답하기 · 't:b3' 주제로 말하기(4-3-2 주제 열쇠) · 'r:3-2.5-7.12-1' 소리 내어 읽기(문장 id를 .으로) · 'f' 자유롭게
//   끝에 ':초'(30·60·120)를 붙이면 그 시간으로. 4-3-2 마지막 라운드는 같은 평가를 화면 안에서(assessBox)
const AS_KIND = { q: '질문에 답하기', t: '주제로 말하기', r: '소리 내어 읽기', f: '자유롭게 말하기', flu: '4-3-2 마지막 라운드' };
const AS_READ_MAX = 90;
const asLen = () => (AS_TIMES.includes(+store.settings.asLen) ? +store.settings.asLen : 60);
function asTask(key) {
  const [k0, ref = '', s] = String(key || 'f').split(':');
  const kind = AS_KIND[k0] && k0 !== 'flu' ? k0 : 'f';
  const sec = AS_TIMES.includes(+s) ? +s : asLen();
  if (kind === 'q') { const q = qOf(ref); if (q) return { kind, key, sec, q: q.q, ko: q.ko, topic: q.q }; }
  if (kind === 't') { const tp = fluTopic(ref); if (tp) return { kind, key, sec, topic: tp.t, ko: tp.ko, guide: tp.guide || [] }; }
  if (kind === 'r') {
    const ss = ref.split('.').map(id => sentOf(id)).filter(Boolean).slice(0, 4);
    if (ss.length) return { kind, key, sec: AS_READ_MAX, read: ss, P: parseMarkup(ss.map(x => x.src).join(' ')), topic: `Day ${ss[0].d} 문장 읽기` };
  }
  return { kind: 'f', key: 'f', sec, topic: '' };
}
// 과제 고르기: 질문은 최근 평가에 안 나온 것, 주제는 오늘 요일 주제(없으면 아무거나), 읽기는 해 본 날 문장 셋
function asPickQ() {
  const used = new Set((store.evals || []).slice(-30).map(e => e.topic));
  const pool = QUESTIONS.filter(q => !used.has(q.q));
  const list = pool.length ? pool : QUESTIONS;
  return list[Math.floor(Math.random() * list.length)].id;
}
function asPickTopic(skip) {
  const wd = WEEKDAY[weekdayOf(today())];
  if (wd.flu != null && skip == null) return 'b' + wd.flu;
  const all = FLU_TOPICS.map((_, i) => 'b' + i).concat((store.ftopics || []).map(x => x.id)).filter(k => k !== skip);
  return all[Math.floor(Math.random() * all.length)];
}
function asPickRead() {
  const done = Object.keys(store.days).map(Number).filter(d => DAYS[d - 1]);
  const d = done.length ? done[Math.floor(Math.random() * done.length)] : 1;
  const ids = shuffled(DAYS[d - 1].s.map((_, i) => `${d}-${i + 1}`).filter(id => normWords(parseMarkup(sentOf(id).src).text).length >= 4)).slice(0, 3);
  return ids.sort((a, b) => +a.split('-')[1] - +b.split('-')[1]).join('.');
}

// ── 평가 계산: 말한 글·시각 → 점수(Claude 판은 Claude에게 문법을 물음) ──
async function assessRun(T, d, onWait) {
  const flu = fluencyOf(d.text, d.marks, d.startAt, d.endAt);
  const R = { kind: T.kind, key: T.key, topic: T.topic || '', P: T.P || null, text: d.text, marks: d.marks || [], segs: d.segs || [], startAt: d.startAt, endAt: d.endAt,
    flu, f: fluScore(flu), g: null, p: null, clar: null, reads: [], errs: [], sus: [], mis: [], said: d.text, corrected: '', src: 'rule', good: '', tip: '', level: '', efs: null, note: '' };
  if (T.kind === 'r') {
    // 읽기: 정해진 글과 맞춰 낱말마다 채점(기존 채점기)
    const j = judge(T.P, [d.text]);
    R.read = j; R.src = 'read'; R.p = j.score; R.corrected = T.P.text;
    R.sus = j.toks.filter(t => (t.st === 'sub' || t.st === 'near') && t.got).map(t => ({ w: t.w, got: t.got, cat: t.cat || '' }));
    return R;
  }
  let ai = null;
  if (canTalk() && normWords(d.text).length >= 3) {
    if (onWait) onWait();
    const r = await claudeJSON(assessPrompt({ q: T.q, topic: T.kind === 't' || T.kind === 'flu' ? T.topic : '', kind: T.kind }, d.text, flu.sec), { modelTier: 'default' });
    if (r.v) ai = cleanAssess(r.v, d.text);
    else if (r.msg) R.note = `Claude 평가를 받지 못해 규칙 검사로 평가했어요 — ${r.msg}`;
  }
  if (ai) {
    Object.assign(R, { src: 'claude', said: ai.said, corrected: ai.corrected, errs: ai.errs, mis: ai.mis, good: ai.good, tip: ai.tip, level: ai.level });
    const c = clarityFromSaid(d.text, ai.said);
    R.clar = c ? c.score : null; R.sus = c ? c.sus : [];
    R.efs = efsOf(ai.said, ai.errs);
  } else {
    R.errs = ruleErrors(d.text);
    R.corrected = applyRuleFixes(d.text, R.errs);
    const c = clarityFromSegs(d.segs);
    R.clar = c.score; R.sus = c.sus;
  }
  R.g = gramScore(R.errs, flu.words);
  R.p = pronScore(R.clar, null);
  if (!R.tip) R.tip = asLocalTip(R);
  return R;
}
// Claude가 없을 때 다음에 할 것: 가장 낮은 점수 쪽
function asLocalTip(R) {
  const xs = [['g', R.g], ['p', R.p], ['f', R.f]].filter(x => x[1] != null).sort((a, b) => a[1] - b[1]);
  if (!xs.length) return '';
  return {
    g: '문법 — 고친 문장을 소리 내어 따라 하고, 교정 및 반복에서 다시 말해 봐요.',
    p: '발음 — 의심 낱말을 천천히 듣고 따라 하고, 쉐도잉으로 리듬을 익혀요.',
    f: '유창성 — 막혀도 멈추지 말고 시간 버는 표현(Well, let me think.)으로 이어 가요. 4-3-2 말하기가 도움이 돼요.',
  }[xs[0][0]];
}
// 평가를 기록하고 교정 문장(큰 오류 먼저 셋)을 ‘교정 및 반복’에 넣는다
function asSave(R, o = {}) {
  const t = today();
  const rec = evalRecord({ ts: Date.now(), d: t, kind: R.kind, topic: R.topic, flu: R.flu, g: R.g, p: R.p, f: R.f, lv: R.level || '', src: R.src, errs: R.errs, text: R.text, keepText: o.keepText !== false });
  store.evals.push(rec);
  R.recId = rec.id;
  const picks = [...R.errs].sort((a, b) => (b.major ? 1 : 0) - (a.major ? 1 : 0)).slice(0, 3);
  R.added = picks.map(e => addFix({ said: e.said, better: e.better, hint: `${e.type} — ${e.hint}`, why: e.why }, o.src || 'eval')).filter(Boolean).length;
  const lg = logToday();
  lg.sec = (lg.sec || 0) + (R.flu.sec || 0);
  lg.done = true; bumpStreak(store.streak, t);
  markBlock('talk');
  save();
}
// 읽기 점수가 바뀌면 기록도
function asUpdateRec(R) {
  const rec = store.evals.find(e => e.id === R.recId);
  if (!rec) return;
  rec.p = R.p; rec.t = totalOf(rec.g, rec.p, rec.f);
  if (!R.level) rec.lv = levelOf(rec.t).lv;
  save();
}

// ── 결과 화면 조각 ──
function asScoreHead(R) {
  const total = totalOf(R.g, R.p, R.f), lv = R.level || levelOf(total).lv;
  const m = R.flu;
  const lines = {
    g: R.kind === 'r' ? '읽기 과제는 문법을 보지 않아요' : R.src === 'claude' ? `고칠 곳 ${R.errs.length}개${R.efs != null ? ` · 오류 없는 문장 ${R.efs}%` : ''}` : `자주 틀리는 유형 ${R.errs.length}곳(규칙 검사)`,
    p: R.kind === 'r' ? `읽은 글 낱말 맞춤 ${R.p}점` : `${R.clar != null ? `인식 명료도 ${R.clar}` : '명료도 –'} · ${R.reads.some(x => x != null) ? `읽기 ${readAvgOf(R)}` : '읽기 아직'}`,
    f: `1분에 ${m.wpm}낱말 · 긴 멈춤 ${m.p3}번 · 평균 연속 ${m.mlr}낱말`,
  };
  return h('div', { class: 'asscore' },
    h('div', { class: 'astotal' }, h('p', { class: 'asnum' }, h('b', null, String(total)), h('span', null, '/100')), h('p', { class: 'aslv' }, `${lv} · ${levelKo(lv)}`), h('small', null, '종합 = 점수들의 평균 · 수준은 참고용')),
    h('ul', { class: 'asbars' }, [['g', '문법', R.g], ['p', '발음', R.p], ['f', '유창성', R.f]].map(([k, t, v]) => h('li', { dataset: { k } },
      h('span', { class: 'abl' }, t), h('span', { class: 'abar' }, h('i', { style: `width:${v == null ? 0 : v}%` })), h('b', { class: 'abv' }, v == null ? '–' : String(v)),
      h('small', { class: 'abline' }, lines[k])))));
}
const readAvgOf = R => { const xs = R.reads.filter(x => x != null); return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null; };
// 내가 말한 글: 구간 사이 멈춤(1초+ 짧게, 3초+ 길게), 의심 낱말·되풀이·군말 표시
function asTranscript(R) {
  const p = h('p', { class: 'astext', lang: 'en' });
  const susMap = new Map((R.sus || []).map(s => [String(R.src === 'claude' ? s.got : s.w).toLowerCase(), s]));
  const segs = (R.segs || []).filter(s => s && s.text);
  const parts = segs.length ? segs : [{ t0: R.startAt, t1: R.endAt, text: R.text }];
  let prevEnd = R.startAt, prevTok = '';
  const chip = gap => h('span', { class: 'aspause' + (gap >= AS_LONG ? ' long' : '') }, `${round1(gap / 1000)}초`);
  parts.forEach(sg => {
    const gap = (sg.t0 || 0) - prevEnd;
    if (segs.length && gap >= AS_GAP) p.append(chip(gap), ' ');
    for (const w of String(sg.text).split(/\s+/).filter(Boolean)) {
      const k = w.toLowerCase().replace(/[^a-z0-9']/g, '');
      const s = susMap.get(k);
      const cls = AS_UM.has(k) ? 'asum' : k && k === prevTok ? 'asrep' : s ? 'assus' : '';
      const title = cls === 'asum' ? '군말' : cls === 'asrep' ? '되풀이' : s ? (R.src === 'claude' ? `‘${s.w}’로 말했는데 ‘${s.got}’로 들렸어요` : `‘${s.got}’로 들렸을 수도 있어요`) : '';
      p.append(cls ? h('span', { class: cls, title }, w) : w, ' ');
      prevTok = k;
    }
    prevEnd = Math.max(prevEnd, sg.t1 || 0);
  });
  if (segs.length && R.endAt - prevEnd >= AS_GAP) p.append(chip(R.endAt - prevEnd));
  if (!R.text) p.append(h('span', { class: 'muted' }, '(들린 말이 없어요)'));
  return h('div', { class: 'astextbox' }, p, h('p', { class: 'aslegend muted small' },
    h('span', { class: 'aspause' }, '1.5초'), ' 멈춘 시간(3초+는 진하게) · ', h('span', { class: 'assus' }, 'word'), ' 발음을 의심할 낱말 · ', h('span', { class: 'asrep' }, 'the'), ' 되풀이 · ', h('span', { class: 'asum' }, 'um'), ' 군말'));
}
// 고친 문장(차이 표시)
function asDiff(a, b) {
  return h('p', { class: 'asdiff', lang: 'en' }, wordDiff(a, b).flatMap(x => [x.t === 'same' ? x.w : h(x.t === 'ins' ? 'ins' : 'del', null, x.w), ' ']));
}
function asGram(R) {
  const sec = h('section', { class: 'assec', dataset: { k: 'g' } }, h('h3', { class: 'sub' }, '문법·어휘', h('small', null, R.src === 'claude' ? ' · Claude 평가' : ' · 자주 틀리는 유형 규칙 검사')));
  if (!R.errs.length) {
    sec.append(h('p', { class: 'note' }, icEl('check', 16), h('span', null, R.src === 'claude' ? '고칠 문법 오류가 없어요.' : '자주 틀리는 유형은 보이지 않아요. 규칙 검사라 모든 오류를 찾지는 못해요 — Claude 판에서는 Claude가 모두 봐요.')));
    return sec;
  }
  const types = {};
  R.errs.forEach(e => { types[e.type] = (types[e.type] || 0) + 1; });
  const major = R.errs.filter(e => e.major).length;
  sec.append(h('p', { class: 'muted small' }, `고칠 곳 ${R.errs.length}개(큰 오류 ${major}개) · `, Object.entries(types).map(([k, n]) => `${k} ${n}`).join(' · ')),
    h('p', { class: 'muted small' }, '정답을 보기 전에 힌트만 보고 먼저 고쳐 말해 보세요.'),
    fixListEl(R.errs.map(e => ({ said: e.said, better: e.better, hint: `${e.type} — ${e.hint}`, why: e.why }))));
  if (R.added) sec.append(h('p', { class: 'note' }, icEl('check', 16), h('span', null, `고칠 문장 ${R.added}개를 ‘교정 및 반복’에 넣었어요 — 내일 다시 말해 봐요.`)));
  return sec;
}
// 발음: 의심 낱말(원인) + 고친 문장 소리 내어 읽기(읽으면 발음 점수가 다시 계산됨)
function asPron(R, onChange) {
  const sec = h('section', { class: 'assec', dataset: { k: 'p' } }, h('h3', { class: 'sub' }, '발음'));
  if (R.kind === 'r') {
    sec.append(h('div', { class: 'scorebox' }, scoreEl(R.P, { size: 'md', marks: R.read.words })), h('p', { class: 'grade ' + (R.read.good ? 'good' : 'near') }, `${R.read.score}점 · ${R.read.verdict}`));
    if (R.read.tips.length) sec.append(h('ul', { class: 'tips' }, R.read.tips.map(x => h('li', null, x.text))));
    sec.append(h('div', { class: 'row wrap listen' }, playBtn(() => R.P.text, { text: '듣기', cls: 'ghost' }), playBtn(() => R.P.text, { text: '천천히', slow: true, cls: 'ghost' })));
    return sec;
  }
  sec.append(h('p', { class: 'muted small' }, R.clar != null
    ? `음성 인식이 내 말을 알아들은 정도(명료도) ${R.clar}점. ${R.src === 'claude' ? 'Claude가 문맥으로 고친 ‘실제로 한 말’과 인식된 글을 맞춰 쟀어요.' : '인식기의 확신도로 쟀어요.'} 소리 자체를 분석한 것은 아니라서, 아래 문장을 소리 내어 읽으면 더 정확한 발음 점수가 나와요.`
    : '이 기기는 인식 확신도를 알려 주지 않아요. 아래 문장을 소리 내어 읽으면 발음 점수가 나와요.'));
  if (R.sus.length) {
    sec.append(h('p', { class: 'lbl2' }, R.src === 'claude' ? '다르게 들린 낱말' : '애매하게 들린 낱말'),
      h('ul', { class: 'assus-list' }, R.sus.slice(0, 6).map(s => h('li', null, wordChip(s.w),
        h('span', null, ` → ‘${s.got}’${R.src === 'claude' ? '로 들렸어요' : '로 들렸을 수도'}`),
        s.cat && CAT[s.cat] ? h('small', { class: 'muted' }, `${CAT[s.cat].name}: ${CAT[s.cat].tip}`) : null))));
  }
  const hot = [...R.sus.map(s => s.w), ...R.errs.map(e => e.better.split(' ')[0])];
  const sents = pickRead(R.corrected || R.said, hot, 3);
  if (!sents.length) return sec;
  sec.append(h('p', { class: 'lbl2' }, '고친 문장을 소리 내어 읽기'), h('p', { class: 'muted small' }, '먼저 듣지 말고 읽어요. 끝나면 듣고 비교해요.'));
  const list = h('ol', { class: 'asread' });
  sents.forEach((s, i) => {
    const P = plainSent(s), box = h('div', { class: 'scorebox' }, scoreEl(P, { size: 'md' })), out = h('div', { class: 'sayres', role: 'status' });
    const mic = canListen() ? micButton({ small: true, label: '읽기', maxMs: maxMsFor(P), onResult: alts => {
      const j = judge(P, alts);
      noteSaid(j);
      R.reads[i] = R.reads[i] == null ? j.score : Math.max(R.reads[i], j.score);
      box.innerHTML = ''; box.append(scoreEl(P, { size: 'md', marks: j.words }));
      out.innerHTML = ''; out.append(...scoreSpan(j));
      if (j.tips.length) out.append(h('ul', { class: 'tips' }, j.tips.map(x => h('li', null, x.text))));
      R.p = pronScore(R.clar, readAvgOf(R));
      onChange();
    } }) : null;
    list.append(h('li', null, box, h('div', { class: 'row wrap' }, mic, playBtn(() => P.text, { text: '듣기', cls: 'ghost small' })), out));
  });
  sec.append(list);
  return sec;
}
function asFlu(R) {
  const m = R.flu;
  const goalTxt = x => (x.goal == null ? '' : x.k === 'perMin3' || x.k === 'dis' ? `${x.goal}번 이하` : x.k === 'talk' ? `${x.goal}% 이상` : `${x.goal}개 이상`);
  const rows = FLU_TARGETS.map(x => {
    const v = x.k === 'dis' ? flu100(m) : m[x.k], met = x.goal != null && (x.lower ? v <= x.goal : v >= x.goal);
    return h('tr', { class: met ? 'met' : '' }, h('th', null, x.t), h('td', null, x.fmt(v)), h('td', { class: 'muted' }, goalTxt(x)), h('td', null, met ? '✓' : ''));
  });
  return h('section', { class: 'assec', dataset: { k: 'f' } }, h('h3', { class: 'sub' }, '유창성'),
    h('p', { class: 'muted small' }, `말한 시간 ${fmtClock(m.sec)} · 낱말 ${m.words}개 · 가장 긴 멈춤 ${m.longest}초`),
    h('div', { class: 'tablewrap' }, h('table', { class: 'flustats astable' }, h('thead', null, h('tr', null, h('th', null, ''), h('th', null, '나'), h('th', null, '목표'), h('th', null, ''))), h('tbody', null, rows))),
    h('p', { class: 'muted small' }, '긴 멈춤은 3초 넘게 새 말이 없던 때, 평균 연속 낱말은 멈추지 않고 이어 말한 낱말 수예요. 음성 인식이 글을 보낸 때로 재서 근사치예요.'));
}
// 결과 전체. o.compact: 4-3-2 안(유창성 표는 라운드 표가 대신)
function assessResultEl(R, o = {}) {
  const box = h('div', { class: 'asres' });
  let head = asScoreHead(R);
  box.append(head);
  const redraw = () => { const nh = asScoreHead(R); head.replaceWith(nh); head = nh; asUpdateRec(R); };
  if (R.note) box.append(h('p', { class: 'note warn' }, R.note));
  if (R.flu.words < 15 || R.flu.sec < 15) box.append(h('p', { class: 'note warn' }, '말한 양이 적어 점수가 정확하지 않을 수 있어요. 30초 넘게, 15낱말 넘게 말하면 더 믿을 만해요.'));
  if (R.good) box.append(h('p', { class: 'note' }, icEl('check', 16), h('span', null, R.good)));
  if (R.tip) box.append(h('p', { class: 'note' }, icEl('target', 16), h('span', null, `다음에 할 것: ${R.tip}`)));
  box.append(h('h3', { class: 'sub' }, '내가 말한 글', h('small', null, ' · 음성 인식')), asTranscript(R));
  if (R.kind !== 'r' && R.corrected) {
    const same = normWords(R.said).join(' ') === normWords(R.corrected).join(' ');
    box.append(h('h3', { class: 'sub' }, same ? '고칠 곳 없이 자연스러워요' : '고친 문장', h('small', null, same ? '' : ' · 초록은 넣은 말, 빨강은 뺀 말')),
      same ? h('p', { class: 'asdiff', lang: 'en' }, R.corrected) : asDiff(R.said, R.corrected),
      h('div', { class: 'row wrap' }, playBtn(() => R.corrected, { text: '고친 문장 듣기', cls: 'ghost small' }), playBtn(() => R.corrected, { text: '천천히', slow: true, cls: 'ghost small' })));
  }
  if (R.kind !== 'r') box.append(asGram(R));
  box.append(asPron(R, redraw));
  if (!o.compact) box.append(asFlu(R));
  return box;
}
// 4-3-2 등 다른 화면 안에서: 자동으로 평가하고 결과를 넣는 칸
function assessBox(T, d, o = {}) {
  const box = h('div', { class: 'asbox' }, h('h2', { class: 'sec' }, '자동 평가', h('small', null, ' · 문법·발음·유창성')));
  const wait = h('p', { class: 'muted aswait', role: 'status' }, '평가하는 중…');
  box.append(wait);
  assessRun(T, d, () => { wait.textContent = 'Claude가 문법·어휘를 평가하는 중… (10초쯤 걸려요)'; }).then(R => {
    if (!box.isConnected && !o.force) return;
    asSave(R, { src: o.src });
    wait.remove();
    box.append(assessResultEl(R, { compact: !!o.compact }));
  });
  return box;
}

// ── 말하기 평가 목록 ──
function viewAssessHub() {
  const el = screen('assess', topBar('말하기 평가', { back: () => history.back() }));
  el.append(h('section', { class: 'qhead' },
    h('p', { class: 'muted' }, '말하면 바로 글로 바꿔 보여 주고, 문법·발음·유창성을 자동으로 평가해요. 발음은 음성 인식이 알아들은 정도와 고친 문장을 소리 내어 읽은 점수로 재요.'),
    canTalk() ? h('p', { class: 'muted small' }, 'Claude 판: 문법·어휘는 Claude가 평가해요(처음 한 번 허락을 물어요).') : h('p', { class: 'note' }, icEl('target', 16), h('span', null, '웹 판은 문법을 자주 틀리는 유형만 규칙으로 찾아요. Claude 판에서는 Claude가 문법·어휘를 모두 봐요.')),
    h('div', { class: 'srow col' }, h('span', { class: 'lbl2' }, '말할 시간'), seg('asLen', AS_TIMES.map(s => [String(s), s < 60 ? `${s}초` : `${s / 60}분`]), String(asLen()), v => { store.settings.asLen = +v; save(); viewAssessHub(); }))));
  const tq = qOf(asPickQ()), tk = asPickTopic(), tt = fluTopic(tk);
  const rows = [
    ['q', '질문에 답하기', `“${tq.q}” — 질문을 듣고 답해요`, () => go('assr', true, `q:${tq.id}:${asLen()}`)],
    ['t', '주제로 말하기', `${tt.t}${tt.mine ? ' ★' : ''} — ${tt.ko}`, () => go('assr', true, `t:${tk}:${asLen()}`)],
    ['r', '소리 내어 읽기', '배운 문장 셋을 읽고 낱말마다 발음을 봐요', () => go('assr', true, `r:${asPickRead()}`)],
    ['f', '자유롭게 말하기', '오늘 한 일, 내 일, 요즘 관심사 — 무엇이든', () => go('assr', true, `f::${asLen()}`)],
  ];
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '과제'), h('ol', { class: 'course aslist' }, rows.map(([k, t, sub, fn], i) => h('li', null,
    h('button', { type: 'button', class: 'dayrow', dataset: { as: k }, onclick: fn }, h('span', { class: 'dnum' }, String(i + 1)), h('span', { class: 'dtxt' }, h('b', null, t), h('small', null, sub)), icEl('next', 18)))))));
  const ev = (store.evals || []).slice();
  if (!ev.length) { el.append(h('p', { class: 'muted pad' }, '평가 기록이 쌓이면 여기에 점수 변화가 보여요.')); return; }
  const last = ev[ev.length - 1], avg = evalAvg(ev.slice(-5), -Infinity, Infinity);
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '점수 변화'),
    h('p', { class: 'muted small' }, `마지막 ${dateOfNo(last.d).slice(5).replace('-', '/')} 종합 ${last.t}점(${last.lv}) · 최근 ${avg.n}번 평균 문법 ${avg.g == null ? '–' : avg.g} · 발음 ${avg.p == null ? '–' : avg.p} · 유창성 ${avg.f}`),
    asChart(ev) || h('p', { class: 'muted small' }, '두 번 넘게 평가하면 그래프가 그려져요.'),
    h('h3', { class: 'sub' }, '최근 평가'),
    h('ol', { class: 'aslog' }, ev.slice(-8).reverse().map(e => h('li', null, h('details', null,
      h('summary', null, h('span', null, `${dateOfNo(e.d).slice(5).replace('-', '/')} · ${AS_KIND[e.task] || e.task}`), h('b', null, ` ${e.t}점`), h('small', { class: 'muted' }, ` 문법 ${e.g == null ? '–' : e.g} · 발음 ${e.p == null ? '–' : e.p} · 유창성 ${e.f}`)),
      e.topic ? h('p', { class: 'muted small', lang: 'en' }, e.topic) : null,
      e.x ? h('p', { class: 'astext', lang: 'en' }, e.x) : h('p', { class: 'muted small' }, '말한 글은 남기지 않았어요.'),
      h('p', { class: 'muted small' }, `1분에 ${e.m.wpm}낱말 · 긴 멈춤 ${e.m.p3}번 · 평균 연속 ${e.m.mlr}낱말 · 고칠 곳 ${e.e}개${e.src === 'claude' ? ' · Claude 평가' : e.src === 'rule' ? ' · 규칙 검사' : ''}`)))))));
}
// 점수 변화 그래프(문법·발음·유창성, 최근 20번): 선 2px·점 8px·끝에 이름, 점마다 풍선 도움말, 숫자로 보기
function asChart(list) {
  const xs = list.slice(-20);
  if (xs.length < 2) return null;
  const W = 320, H = 156, L = 26, Rt = 70, T = 10, B = 22, iw = W - L - Rt, ih = H - T - B;
  const x = i => L + (i / (xs.length - 1)) * iw, y = v => T + ih - (v / 100) * ih;
  const S = [['g', '문법', 's1'], ['p', '발음', 's2'], ['f', '유창성', 's3']];
  const parts = [];
  for (const v of [0, 50, 100]) parts.push(`<line class="ac-grid" x1="${L}" x2="${L + iw}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/><text class="ac-y" x="${L - 4}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`);
  const ends = [];
  for (const [k, name, c] of S) {
    let d = '', pen = false;
    xs.forEach((e, i) => { const v = e[k]; if (v == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true; });
    if (!d) continue;
    parts.push(`<path class="ac-line ${c}" d="${d}"/>`);
    xs.forEach((e, i) => {
      const v = e[k];
      if (v == null) return;
      const tip = `${dateOfNo(e.d).slice(5).replace('-', '/')} ${AS_KIND[e.task] || ''} · ${name} ${v}점`;
      parts.push(`<g><title>${escHtml(tip)}</title><circle class="ac-hit" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="9"/><circle class="ac-dot ${c}" cx="${x(i).toFixed(1)}" cy="${y(v).toFixed(1)}" r="4"/></g>`);
    });
    const li = xs.map(e => e[k]).reduce((a, v, i) => (v != null ? i : a), -1);
    ends.push({ name, c, v: xs[li][k], yy: y(xs[li][k]), xx: x(li) });
  }
  // 끝 이름표: 겹치지 않게 12px 이상 떨어뜨림
  ends.sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 12) ends[i].yy = ends[i - 1].yy + 12;
  for (const e of ends) parts.push(`<circle class="ac-key ${e.c}" cx="${(L + iw + 8).toFixed(1)}" cy="${(e.yy - 3.5).toFixed(1)}" r="3"/><text class="ac-lab" x="${(L + iw + 14).toFixed(1)}" y="${e.yy.toFixed(1)}">${e.name} ${e.v}</text>`);
  parts.push(`<text class="ac-y" x="${L}" y="${H - 6}">${dateOfNo(xs[0].d).slice(5).replace('-', '/')}</text><text class="ac-y" x="${L + iw}" y="${H - 6}" text-anchor="end">${dateOfNo(xs[xs.length - 1].d).slice(5).replace('-', '/')}</text>`);
  const label = `최근 ${xs.length}번 말하기 평가의 문법·발음·유창성 점수 변화. 마지막: ${ends.map(e => `${e.name} ${e.v}점`).join(', ')}.`;
  return h('figure', { class: 'qfig achart' },
    h('div', { class: 'aclegend' }, S.map(([, name, c]) => h('span', null, h('i', { class: c }), name))),
    h('div', { html: `<svg class="qchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escHtml(label)}">${parts.join('')}</svg>` }),
    h('details', { class: 'qtable' }, h('summary', null, '숫자로 보기'),
      h('div', { class: 'tablewrap' }, h('table', null, h('thead', null, h('tr', null, ['날', '과제', '문법', '발음', '유창성', '종합'].map(t => h('th', null, t)))),
        h('tbody', null, xs.slice().reverse().map(e => h('tr', null, h('td', null, dateOfNo(e.d).slice(5).replace('-', '/')), h('td', null, AS_KIND[e.task] || e.task), h('td', null, e.g == null ? '–' : String(e.g)), h('td', null, e.p == null ? '–' : String(e.p)), h('td', null, String(e.f)), h('td', null, String(e.t)))))))));
}
const escHtml = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ── 평가 진행: 준비 → 말하기(길게 듣기) → 평가 → 결과 ──
function viewAssessRun(key) {
  const T = asTask(key);
  const el = screen('assr', topBar(AS_KIND[T.kind], { back: () => history.back() }));
  const head = h('section', { class: 'fluhead ashead' });
  if (T.kind === 'q') head.append(h('p', { class: 'flulbl' }, '질문'), h('h2', { class: 'flut', lang: 'en' }, T.q), h('p', { class: 'ko' }, T.ko), h('div', { class: 'row' }, playBtn(() => T.q, { text: '질문 듣기', cls: 'ghost small' })));
  else if (T.kind === 't') head.append(h('p', { class: 'flulbl' }, '주제'), h('h2', { class: 'flut', lang: 'en' }, T.topic), h('p', { class: 'ko' }, T.ko), T.guide.length ? h('p', { class: 'tails' }, '말할 거리: ', T.guide.join(' · ')) : '');
  else if (T.kind === 'r') head.append(h('p', { class: 'flulbl' }, '이 글을 소리 내어 읽어 보세요'), h('div', { class: 'scorebox' }, scoreEl(T.P, { size: 'md' })), h('p', { class: 'muted small' }, '먼저 듣지 말고 읽어요. 다 읽으면 ‘다 읽었어요’를 눌러요.'));
  else head.append(h('p', { class: 'flulbl' }, '자유롭게 말하기'), h('p', { class: 'muted' }, '오늘 한 일, 내 일, 요즘 관심사 — 무엇이든 영어로 말해 보세요. 막히면 시간 버는 표현으로 이어 가요.'));
  const stage = h('section', { class: 'flustage asstage' });
  el.append(head, stage);
  const alive = () => el.isConnected;
  let ctl = null, timer = 0, startAt = 0;
  if (T.kind === 'q' && store.settings.auto) autoSpeak(T.q);
  const limit = T.kind === 'r' ? AS_READ_MAX : T.sec;
  function prep() {
    stage.innerHTML = '';
    if (!canListen()) { stage.append(h('p', { class: 'note warn' }, noListenMsg())); return; }
    stage.append(h('p', { class: 'flulbl' }, T.kind === 'r' ? '읽는 시간을 재요' : `말할 시간 ${fmtClock(limit)}`),
      h('button', { id: 'asGo', class: 'btn primary wide big', type: 'button', onclick: run }, icEl('mic', 20), h('span', null, T.kind === 'r' ? '읽기 시작' : '말하기 시작')));
  }
  function run() {
    stage.innerHTML = '';
    const clock = h('p', { class: 'fluclock' }, fmtClock(T.kind === 'r' ? 0 : limit));
    const live = h('p', { class: 'flulive', lang: 'en' });
    const stopB = h('button', { id: 'asStop', class: 'btn', type: 'button', onclick: () => end() }, h('span', null, T.kind === 'r' ? '다 읽었어요' : '끝내기'));
    const resumeB = h('button', { id: 'asResume', class: 'btn small', type: 'button', hidden: true, onclick: () => { resumeB.hidden = true; if (ctl) ctl.resume(); } }, icEl('mic', 16), h('span', null, '마이크 다시 켜기'));
    stage.append(h('p', { class: 'flulbl' }, T.kind === 'r' ? '읽는 중' : '말하는 중 — 들리는 대로 글로 바뀌어요'), clock, live, h('div', { class: 'row center' }, resumeB, stopB));
    startAt = performance.now();
    ctl = listenLong({ onText: txt => { live.textContent = txt.slice(-260); }, onPaused: () => { resumeB.hidden = false; } });
    clearInterval(timer);
    timer = setInterval(() => {
      if (!alive()) { clearInterval(timer); if (ctl) ctl.stop(); return; }
      const sec = (performance.now() - startAt) / 1000;
      clock.textContent = fmtClock(Math.max(0, T.kind === 'r' ? Math.floor(sec) : Math.ceil(limit - sec)));
      if (sec >= limit) end();
    }, 200);
  }
  async function end() {
    clearInterval(timer);
    if (!ctl) return;
    const endAt = Math.min(performance.now(), startAt + limit * 1000), c = ctl;
    ctl = null;
    const r = await c.stop();
    if (!alive()) return;
    stage.innerHTML = '';
    if (!normWords(r.text).length) {
      stage.append(h('p', { class: 'note warn' }, r.err ? noListenMsg() : '들린 말이 없어요. 마이크 가까이에서 다시 해 보세요.'), h('button', { class: 'btn primary', type: 'button', onclick: prep }, icEl('retry', 18), h('span', null, '다시 하기')));
      return;
    }
    const wait = h('p', { class: 'muted aswait', role: 'status' }, '평가하는 중…');
    stage.append(h('p', { class: 'flutext', lang: 'en' }, r.text), wait);
    const R = await assessRun(T, { text: r.text, marks: r.marks, segs: r.segs, startAt, endAt }, () => { wait.textContent = 'Claude가 문법·어휘를 평가하는 중… (10초쯤 걸려요)'; });
    if (!alive()) return;
    asSave(R);
    stage.innerHTML = '';
    stage.append(assessResultEl(R), h('div', { class: 'row center' },
      h('button', { id: 'asAgain', class: 'btn', type: 'button', onclick: () => viewAssessRun(key) }, icEl('retry', 18), h('span', null, '같은 과제 다시')),
      h('button', { id: 'asCopy', class: 'btn ghost', type: 'button', onclick: () => asCopy(R) }, icEl('copy', 18), h('span', null, '글 복사')),
      h('button', { id: 'asList', class: 'btn primary', type: 'button', onclick: () => go('assess') }, h('span', null, '다른 과제'))));
  }
  prep();
}
async function asCopy(R) {
  const txt = `내가 말한 글:\n${R.text}${R.corrected && R.kind !== 'r' ? `\n\n고친 문장:\n${R.corrected}` : ''}`;
  try { await navigator.clipboard.writeText(txt); toast('복사했어요.'); }
  catch (e) { const el = document.querySelector('#assr .astext'); if (el) { const rg = document.createRange(); rg.selectNodeContents(el); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg); } toast('글을 골라 두었어요. 복사해서 쓰세요.'); }
}
