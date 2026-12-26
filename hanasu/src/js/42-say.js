// ───────────────────────── 말하고 채점받기: 따라 말하기 · 코치 · 스스로 확인 ─────────────────────────
// 이 문장을 맞게 말했다고 알린 적이 있으면 그 덩이·소리의 기준을 그만큼 너그럽게(56-judge.js 의 ease)
const easeOf = s => obj(store.ease)[sentText(s)] || null;
function disputeOf(s, T, v, x, rec) {
  rec.ok = 1; if (x.r && !x.r.alt) { store.ease = obj(store.ease); store.ease[sentText(s)] = easeFrom(T, x.r, store.ease[sentText(s)]); }
  save();
}
// 마이크로 문장 하나 말하기. o { s 문장, onDone(판정) 맞게 말했거나 채점이 끝났을 때마다, line 결과를 그릴 문장 자리, hideText 채점 전에는 글을 감춤, coach }
function sayBox(ctx, o) {
  const { s } = o, T = taskOf(s), box = h('div', { class: 'saybox' }), res = h('div'), n = s.chunks.length;
  if (earEng() === 'self') { box.append(selfBox(o)); return { el: box, start() {} }; }
  const show = (v, x, rec) => {
    o.line.replaceChildren(sentEl(s, { r: v.unsure ? null : v }));
    res.replaceChildren(resultEl(v, { onDispute: () => {
      disputeOf(s, T, v, x, rec); const w = Object.assign({}, v, { score: 100, good: true, tips: [], verdict: verdictOf(100, true), chunks: v.chunks.map(c => Object.assign({}, c, { st: 'ok', slips: [], jp: '', heard: '' })) });
      o.line.replaceChildren(sentEl(s, { r: w })); res.replaceChildren(resultEl(w), h('p', { class: 'hint', text: '맞게 말한 것으로 고쳤어요. 이 문장은 다음부터 이만큼은 봐줘요.' })); o.onDone(w, true);
    } }));
    seeEl(res.firstChild);
    if (!v.unsure && !v.good && o.coach !== false) res.append(coachEl(s, v, w => { o.line.replaceChildren(sentEl(s, { r: w })); res.replaceChildren(resultEl(w, { tips: !w.good })); o.onDone(w); }));
  };
  const M = micButton({ T, s, onText: o.onText, hint: o.hint, onResult: (v, x) => { const rec = keepRec(sentText(s), v, x, T); show(v, x, rec); o.onDone(v); M.btn.setAttribute('aria-label', '다시 말하기'); } });
  box.append(M.el, res);
  return { el: box, start: M.start, mic: M };
}
// 스스로 확인: 말해 보고 → 답을 보고 → 어땠는지 고른다
function selfBox(o) {
  const box = h('div', { class: 'self' }), rate = () => {
    o.line.replaceChildren(sentEl(o.s)); saySent(o.s);
    box.replaceChildren(h('p', { class: 'hint', text: '소리를 듣고 내가 한 말과 견줘 보세요.' }), h('div', { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: () => pick(40, false) }, h('span', null, '어려웠어요')), h('button', { class: 'btn primary', type: 'button', onclick: () => pick(90, true) }, h('span', null, '잘 말했어요'))));
  }, pick = (score, good) => { logToday().said++; save(); box.replaceChildren(h('p', { class: 'hint', role: 'status', text: good ? '좋아요. 다음으로 넘어가세요.' : '복습에서 다시 만나요.' })); o.onDone({ score, good, unsure: false, heard: '', chunks: o.s.chunks.map(() => ({ st: 'ok', slips: [], jp: '' })), tips: [], self: true }); };
  box.append(h('p', { class: 'hint', text: '마이크 없이 연습하고 있어요. 소리 내어 말한 다음 눌러 주세요.' }), h('button', { class: 'btn primary wide big', type: 'button', onclick: rate }, h('span', null, o.hideText ? '말했어요. 답 보기' : '말했어요')));
  return box;
}
// 결과가 화면 아래로 숨지 않게(아래에 붙은 단추 위까지 올린다)
function seeEl(el) { if (!el || !el.isConnected) return; const r = el.getBoundingClientRect(), low = innerHeight - 96; if (r.bottom > low) window.scrollBy({ top: Math.min(r.bottom - low, r.top - 70), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
// ── 코치 ── 틀린 덩이만 → 앞뒤 덩이를 붙여 → 문장 전체
function coachEl(s, v, onAll) {
  const steps = coachSteps(s.chunks.length, v), box = h('section', { class: 'coach' });
  if (steps.length < 2) { box.append(h('p', { class: 'hint', text: '듣기를 한 번 누르고, 위의 마이크로 다시 말해 보세요.' })); return box; }
  const list = h('ol', { class: 'csteps' }), rows = [];
  steps.forEach((x, k) => {
    const sub = subSent(s, x.a, x.b), T = x.kind === 'all' ? taskOf(s) : taskOf(s, { a: x.a, b: x.b }), res = h('div', { class: 'res', role: 'status' }), line = h('div', null, sentEl(sub, { size: 'sm', yomi: x.kind !== 'all' && store.settings.yomi, ko: false }));
    const M = micButton({ T, small: true, label: `${COACH_KO[x.kind]} 말하기`, onHint: t => { if (/않|꺼|못|없/.test(t)) res.textContent = t; }, onResult: (w, y) => {
      if (x.kind === 'all') keepRec(sentText(s), w, y, T);
      if (w.unsure) { res.textContent = w.verdict; return; }
      line.replaceChildren(sentEl(sub, { size: 'sm', yomi: x.kind !== 'all' && store.settings.yomi, ko: false, r: w }));
      if (w.score >= PASS && w.chunks.every(c => c.st !== 'sub' && c.st !== 'miss')) { li.classList.add('done'); res.replaceChildren(h('span', { class: 'good', text: w.good ? '좋아요!' : '거의 맞아요. 다음으로 가도 돼요.' })); cur(k + 1); if (x.kind === 'all') onAll(w); }
      else res.replaceChildren(w.tips[0] ? mixEl(w.tips[0].text) : mixEl(`‘${w.heard}’로 들렸어요. 듣고 다시 해 보세요.`));
    } });
    const li = h('li', { class: 'cstep' }, h('div', null, h('small', { class: 'muted', text: COACH_KO[x.kind] }), line), h('div', { class: 'ctl' }, playBtn(sayKey(sub) + '#' + k, () => saySent(sub, false, { key: sayKey(sub) + '#' + k })), M.el), res);
    rows.push(li); list.append(li);
  });
  const cur = k => rows.forEach((r, i) => r.classList.toggle('cur', i === k));
  cur(0);
  box.append(h('h3', { text: '틀린 덩이부터 짧게' }), h('p', { class: 'hint', text: '듣고 → 이 덩이만 → 옆 덩이를 붙여서 → 문장 전체.' }), list);
  return box;
}

// 처음 한 번: 박 칸과 높낮이 선 읽는 법
function legendEl() {
  if (store.tip || !store.settings.beat) return '';
  const box = h('div', { class: 'note', id: 'legend' }, h('div', null, beatsEl(morasOf('がっこう'), { pitch: [0, 1, 1, 1] })), h('p', { text: '한 칸이 한 박이에요. 옅게 칠한 칸(っ·긴소리·ん)도 한 박을 꼭 채우고, 위에 선이 있는 칸은 높게 말해요.' }),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', id: 'legendOk', onclick: () => { store.tip = 1; save(); box.remove(); } }, h('span', null, '알겠어요'))));
  return box;
}
// ── 따라 말하기 ──
STEP.s = ctx => {
  const s = SENT_BY.get(ctx.st.s); if (!s) { ctx.next(); return; }
  const line = h('div', { id: 'line' }, sentEl(s));
  const say = sayBox(ctx, { s, line, onDone: v => { if (v.unsure) return; keepFollow(sentText(s), v); ctx.score(v.score, v.good); if (v.good) ctx.ready(); } });
  ctx.body.append(h('p', { class: 'ask' }, '듣고 따라 말하세요'), line, sentBtns(s), say.el, legendEl());
  if (s.note) ctx.body.append(mixEl(s.note, 'p', { class: 'hint' }));
  if (earEng() === 'self') ctx.ready();
  if (store.settings.auto) saySent(s);
};
