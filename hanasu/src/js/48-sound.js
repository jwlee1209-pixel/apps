// ───────────────────────── 소리 하나: 듣고 고르기 → 말해 보기 ─────────────────────────
const pointWords = p => (p.pairs || []).map(x => x.map(pairWord));
// 짝 낱말 듣기: 높낮이는 앱에 든 소리(PITCH_CLIP), 나머지는 고른 목소리로
function playWord(w, key) {
  const c = typeof PITCH_CLIP === 'undefined' ? null : PITCH_CLIP[w.ja];
  if (c) TTS.clip(c.b, key); else TTS.speak(speakOf(w.ja), { key, same: true, rate: Math.min(store.settings.rate, 0.9) });
}
const pitchOf = w => { const c = typeof PITCH_CLIP === 'undefined' ? null : PITCH_CLIP[w.ja]; return c ? [...c.p].map(Number) : null; };
STEP.pi = ctx => {
  const p = POINT[ctx.st.p];
  ctx.body.append(h('h2', { class: 'ptitle' }, mixEl(p.title)), mixEl(p.what, 'p', { class: 'lead' }), h('ul', { class: 'how' }, p.how.map(t => mixEl(t, 'li'))));
  if (p.pairs) {
    ctx.body.append(h('h3', { class: 'sec', text: '눌러서 견줘 들어 보세요' }));
    pointWords(p).slice(0, 2).forEach((pr, k) => ctx.body.append(h('div', { class: 'pair' }, pr.map((w, j) => { const key = `pi${k}${j}`, b = h('button', { class: 'pw', type: 'button', onclick: () => playWord(w, key) }, pairEl(w, { pitch: pitchOf(w) })); return b; }))));
  } else (p.items || []).slice(0, 2).forEach(src => { const s = parseSent(src); ctx.body.append(h('div', { class: 'sayrow' }, sentEl(s, { size: 'sm' }), playBtn(sayKey(s), () => saySent(s)))); });
  ctx.ready('시작');
};
STEP.pq = ctx => {
  const { p: id, k, say } = ctx.st, p = POINT[id], pr = pointWords(p)[k], key = 'pq' + k + say, fb = h('p', { class: 'fb', role: 'status' }), cells = []; let done = false;
  const play = () => playWord(pr[say], key);
  const pick = j => {
    if (done) { playWord(pr[j], key + j); return; }
    done = true; const ok = j === say; ctx.score(ok ? 100 : 0, ok);
    if (p.clip) cells.forEach((c, q) => c.replaceChildren(...pairEl(pr[q], { pitch: pitchOf(pr[q]) }))); cells[say].classList.add('right'); if (!ok) cells[j].classList.add('wrong');
    fb.className = 'fb ' + (ok ? 'good' : 'bad'); fb.textContent = ok ? '맞았어요' : `‘${pr[say].ko}’였어요. 두 낱말을 눌러 견줘 들어 보세요.`; ctx.ready();
  };
  pr.forEach((w, j) => cells.push(h('button', { class: 'pw', type: 'button', dataset: { k: j }, onclick: () => pick(j) }, pairEl(w, { pitch: null }))));
  ctx.body.append(h('p', { class: 'ask' }, '어느 쪽으로 들리나요?'), h('div', { class: 'center' }, playBtn(key, play, { text: '다시 듣기', cls: 'big' })), h('div', { class: 'pair' }, cells), fb);
  setTimeout(() => { if (ctx.live() && !done) play(); }, 250);
};
// 짝을 하나씩 말해 본다: 어느 쪽으로 들렸는지
STEP.ps = ctx => {
  const { p: id, ks } = ctx.st, p = POINT[id], self = earEng() === 'self', got = {}; let all = 0;
  ctx.body.append(h('p', { class: 'ask' }, '이제 말해 보세요', h('small', { text: self ? '듣고 따라 하세요. 마이크 없이 연습하고 있어요.' : '듣고, 마이크를 누르고 그 낱말만 말해요.' })));
  for (const k of ks) {
    const pr = pointWords(p)[k];
    pr.forEach((w, j) => {
      const key = `ps${k}${j}`, res = h('div', { class: 'res', role: 'status' }), o = pr[1 - j]; all++;
      const M = self ? null : micButton({ pair: { a: pairForms(w), b: pairForms(o) }, bar: pairBar(id, k, j), small: true, wait: 7, rest: 0.8, max: 6, label: `${w.ko} 말하기`, onHint: t => { if (/않|꺼|못|없/.test(t)) res.textContent = t; }, onResult: v => {
        got[key] = got[key] || v.ok; const sc = Math.round(Object.values(got).filter(Boolean).length / all * 100); ctx.score(sc, sc === 100);
        res.replaceChildren(v.ok ? h('span', { class: 'good' }, `맞아요. ‘${w.ko}’로 들렸어요.`) : v.unsure ? '잘 안 들렸어요. 한 번 더 말해 주세요.' : v.close ? h('span', { class: 'near' }, `‘${o.ko}’와 헷갈리게 들렸어요. 조금 더 또렷하게 말해 보세요.`) : v.other ? h('span', { class: 'bad' }, h('span', { lang: 'ja', text: o.text }), `(${o.ko})로 들렸어요. 듣고 다시 해 보세요.`) : h('span', { class: 'near' }, '다른 말로 들렸어요: ', h('span', { lang: 'ja', text: v.heard })));
      } });
      ctx.body.append(h('div', { class: 'sayrow' }, h('div', { class: 'pcol' }, pairEl(w, { pitch: pitchOf(w) })), playBtn(key, () => playWord(w, key)), M ? M.el : h('span'), res));
    });
  }
  ctx.ready();
};
// 듣고 따라 하기(짝이 없는 포인트): 문장 채점 그대로
STEP.pr = ctx => {
  const p = POINT[ctx.st.p], s = parseSent(p.items[ctx.st.k]), line = h('div', { id: 'line' }, sentEl(s));
  const say = sayBox(ctx, { s, line, onDone: v => { if (v.unsure) return; ctx.score(v.score, v.good); if (v.good) ctx.ready(); } });
  ctx.body.append(h('p', { class: 'ask' }, mixEl(p.title)), line, sentBtns(s), say.el, mixEl(p.how[ctx.st.k % p.how.length], 'p', { class: 'hint' }));
  if (earEng() === 'self') ctx.ready();
  if (store.settings.auto) saySent(s);
};
