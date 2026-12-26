// ───────────────────────── 채점: 일꾼이 준 숫자 → 덩이마다 맞음·흐림·다름·빠짐, 조사, 소리 ─────────────────────────
// 기준값은 모두 여기 BAR 한 곳에 있다. 지어낸 목소리 여섯(일본어 발음)과 여섯(한국 사람처럼 읽은 일본어)으로 재어 정했다(tools/gate.js, README ‘기준값’)
//  d    ‘정해진 글의 점수 − 들린 글의 점수’. 0 이면 들린 글이 곧 그 글이고, 낮을수록 멀다
//  gone 그 덩이를 뺀 글이 소리와 잘 맞음 = 빠뜨림(일꾼이 정한다)
//  m    조사·소리는 ‘맞는 쪽 − 틀린 쪽’. 낮으면 틀린 쪽으로 들린 것
const BAR = {
  ok: -7, near: -11,                    // 덩이: ok 보다 높으면 맞음, near 보다 높으면 흐림(자신 없음), 그 아래는 다름
  one: -11, oneNear: -14,               // 덩이 하나만 말할 때. 앞뒤 말이 없으면 같은 말도 더 낮게 나온다
  jp: 0, jpDim: 2,                      // 조사: jp 아래면 다른 조사, jpDim 아래면 흐림
  slip: 0,                              // 소리: 문장별 기준(src/data/gate.js)에 더하는 값
  pair: 0, pairDim: -1.5,               // 짝 낱말: pair 아래면 다른 쪽. 그 사이(pairDim 까지)는 ‘헷갈리게 들림’
  strict: [{ ok: -3, jp: -2, slip: -2 }, { ok: 0, jp: 0, slip: 0 }, { ok: 2, jp: 1, slip: 1.5 }],      // 채점 세기: 너그럽게·보통·꼼꼼하게
};
const GOOD = 85;                        // 이 점수부터 ‘잘 말함’(소리·조사 실수가 없을 때)
const VAL = { ok: 1, near: 0.5, slip: 0.25, sub: 0, miss: 0 };
const JP_WRONG = 0.4, CAP = { jp: 70, miss: 70, sub: 70, slip: 84 };      // 조사가 틀린 덩이의 값, 실수가 있을 때 점수의 천장(통과는 75)
const verdictOf = (score, good) => (good ? '잘 말했어요' : score >= 75 ? '거의 맞아요' : score >= 50 ? '조금만 더' : '다시 해 봐요');
const jpKo = p => ({ は: 'は(와)', へ: 'へ(에)', を: 'を(오)' })[p] || p;
// ‘맞게 말했어요’를 누른 문장: 그때 나온 숫자까지는 맞게 보도록 그 덩이·조사·소리의 기준을 내린다(한없이 내리지는 않음). { d: { 덩이: 값 }, j: { 덩이: 값 }, s: { 소리 열쇠: 값 } }
const EASE_MIN = { d: -16, j: -6, s: -14 };
function easeFrom(T, r, old) {
  const e = JSON.parse(JSON.stringify(old || {})), off = T.s.of ? T.s.a : 0, low = (k, id, v, min) => { e[k] = e[k] || {}; e[k][id] = Math.max(min, Math.min(e[k][id] == null ? 0 : e[k][id], Math.round((v - 0.5) * 10) / 10)); };
  (r.parts || []).forEach((p, i) => { if (p.d < BAR.ok) low('d', T.a + i + off, p.d, EASE_MIN.d); });
  for (const j of r.jps || []) if (j.m < BAR.jp) low('j', T.a + j.c + off, j.m, EASE_MIN.j);
  for (const z of r.slips || []) { const q = T.meta[z.c] && T.meta[z.c].slips[z.k], bar = q && slipGate(T.s, q, T.a === T.b); if (bar != null && z.m < bar) low('s', q.key, z.m, EASE_MIN.s); }
  return e;
}
// 들린 글을 덩이들의 글과 글자끼리 맞춰 본다 → 덩이마다 { same 그대로 들렸는지, heard 그 자리에 들린 글자 }
//  다른 말로 바꾼 덩이 옆에서는 시간으로 나눈 자리가 밀려 옆 덩이까지 낮게 나온다. 글자가 그대로 들렸으면 그 덩이는 맞은 것
function matchText(form, heard) {
  const A = [], who = []; form.forEach((t, i) => { for (const c of t) { A.push(c); who.push(i); } }); const B = [...heard], n = A.length, m = B.length, C = Array.from({ length: n + 1 }, (_, i) => { const r = new Uint16Array(m + 1); r[0] = i; return r; });
  for (let j = 1; j <= m; j++) C[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) C[i][j] = Math.min(C[i - 1][j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1), C[i - 1][j] + 1, C[i][j - 1] + 1);
  const out = form.map(() => ({ hit: 0, gap: 0, heard: '' })), put = (k, c) => { out[k].heard = c + out[k].heard; }, edge = [], full = k => out[k].hit === [...form[k]].length; let i = n, j = m;
  while (i || j) {
    if (i && j && A[i - 1] === B[j - 1] && C[i][j] === C[i - 1][j - 1]) { out[who[i - 1]].hit++; put(who[i - 1], B[j - 1]); i--; j--; } else if (i && j && C[i][j] === C[i - 1][j - 1] + 1) { put(who[i - 1], B[j - 1]); i--; j--; } else if (i && C[i][j] === C[i - 1][j] + 1) i--;
    else { const l = i ? who[i - 1] : -1, r = i < n ? who[i] : -1; if (l === r) { out[l].gap++; put(l, B[j - 1]); } else edge.push([l, r, B[j - 1]]); j--; }
  }
  for (const [l, r, c] of edge) { if (l >= 0 && !full(l)) out[l].tail = c + (out[l].tail || ''); else if (r >= 0 && !full(r)) out[r].head = c + (out[r].head || ''); }      // 덩이 사이에 끼어든 글자는 틀린 쪽의 것(앞뒤에 붙은 ‘ええと’ 는 넘어간다)
  return out.map((x, k) => ({ same: full(k) && !x.gap, heard: (x.head || '') + x.heard + (x.tail || '') }));
}
// 문장(또는 a~b 덩이)의 결과. T: taskOf 가 준 것, r: 일꾼의 결과, ease: 위의 것
function judgeOf(T, r, strict = 1, ease = null) {
  const X = BAR.strict[strict] || BAR.strict[1], M = r && r.form && r.heard ? matchText(r.form, r.heard) : null, g = gateOf(T.s.of || T.s), cs = T.s.chunks.slice(T.a, T.b + 1), alone = cs.length === 1, off = T.s.of ? T.s.a : 0;
  if (!r || !r.heard) return { heard: '', tips: [], score: 0, good: false, unsure: true, raw: r, verdict: r ? '잘 안 들렸어요. 한 번 더 말해 주세요' : '말소리가 없었어요', chunks: cs.map(() => ({ st: 'miss', slips: [], jp: '', heard: '' })) };
  const ok = (alone ? BAR.one : BAR.ok) + X.ok, near = (alone ? BAR.oneNear : BAR.near) + X.ok, dOf = i => (r.parts && r.parts[i] ? r.parts[i].d : r.d);
  // 살핀 소리마다: 틀리게 들렸는지(hit). 덩이가 낮아도 틀린 꼴로 적은 글이 들린 소리와 맞으면(fits) ‘다른 말’이 아니라 그 실수라고 알려 준다
  const fits = (i, m) => dOf(i) - m >= BAR.ok + X.ok, jps = (r.jps || []).map(j => { const e = ease && ease.j && ease.j[T.a + j.c + off]; return { c: j.c, m: j.m, by: j.by, bad: j.m < BAR.jp + X.jp && !(e != null && j.m >= e), easy: e != null && j.m >= e }; });
  const slips = (r.slips || []).map(z => { const q = T.meta[z.c] && T.meta[z.c].slips[z.k], bar = q ? slipGate(T.s, q, alone) : null, e = q && ease && ease.s && ease.s[q.key]; return { c: z.c, m: z.m, q, hit: bar != null && z.m < bar + BAR.slip + X.slip && !(e != null && z.m >= e) }; }).filter(z => z.q);
  // ‘ほんを’를 이어 ‘ほの’라고 하면 を 가 の 로 들린다. 이어 말한 꼴이 더 그럴듯하면 조사가 아니라 ん 을 알려 준다
  for (const j of jps) { const z = j.bad && slips.find(z => z.c === j.c && z.q.eat && z.m < j.m); if (z) { z.hit = true; j.bad = false; j.easy = true; } }
  const chunks = cs.map((c, i) => {
    const p = r.parts[i] || { d: r.d, del: 0, heard: r.heard }, d = p.d, at = T.a + i + off, low = Math.min(0, (g && g.d && g.d[at]) || 0), let0 = ease && ease.d && ease.d[at], x = { st: 'ok', slips: [], jp: '', heard: '', w: chunkMoras(c).length };
    if ((M && M[i].same && !p.gone) || d >= ok + low || (let0 != null && d >= let0)) x.st = 'ok';
    else if (p.gone) x.st = 'miss';
    else if (slips.some(z => z.c === i && z.hit && fits(i, z.m))) x.st = 'ok';
    else x.st = d >= near + low ? 'near' : 'sub';
    if (x.st !== 'ok' && x.st !== 'miss') x.heard = M ? M[i].heard : p.heard || '';
    return x;
  });
  for (const j of jps) {
    const x = chunks[j.c]; if (!x || x.st === 'miss' || j.easy || (x.st === 'sub' && !(j.bad && fits(j.c, j.m)))) continue;
    if (j.bad) { x.jp = j.by; if (x.st === 'ok') x.st = 'sub'; x.jpOnly = true; } else if (j.m < BAR.jpDim + X.jp && x.st === 'ok') x.dim = true;
  }
  for (const { c, q, hit } of slips) { const x = chunks[c]; if (hit && x && x.st !== 'miss' && (x.st !== 'sub' || x.jpOnly)) x.slips.push({ i: q.i, kind: q.kind, key: q.key, right: q.right }); }
  return scoreRows(T, cs, chunks, r.heard, r);
}
// 덩이들의 판정 → 점수·알림. 점수는 덩이의 박 수로 무게를 둔다
function scoreRows(T, cs, chunks, heard, raw) {
  let sum = 0, all = 0, cap = 100; const tips = [];
  chunks.forEach((x, i) => {
    const v = x.st === 'miss' ? 0 : x.jpOnly ? JP_WRONG : x.st === 'sub' ? 0 : x.slips.length ? VAL.slip : VAL[x.st], c = cs[i], word = furiText(c.ja).replace(/\+/g, '');
    sum += v * x.w; all += x.w;
    if (x.jp) cap = Math.min(cap, CAP.jp); else if (x.st === 'miss' || x.st === 'sub') cap = Math.min(cap, CAP[x.st]);
    if (x.slips.length) cap = Math.min(cap, CAP.slip);
    if (x.jp) tips.push({ kind: 'jp', c: i, text: x.jp === '-' || x.jp === '?' ? `조사 ‘${jpKo(c.jp)}’가 들리지 않았어요: ${word}${c.jp}` : `조사 ‘${jpKo(c.jp)}’가 ‘${jpKo(x.jp)}’로 들렸어요: ${word}${c.jp}` });
    else if (x.st === 'miss') tips.push({ kind: 'miss', c: i, text: `‘${word}${c.jp}’를 빠뜨린 것 같아요.` });
    if (x.st === 'sub' && !x.jpOnly && x.heard) tips.push({ kind: 'sub', c: i, text: `‘${word}${c.jp}’가 ‘${x.heard}’로 들렸어요.` });
    if (x.st === 'near' && !x.jp) tips.push({ kind: 'near', c: i, text: `‘${word}${c.jp}’가 또렷하게 들리지 않았어요. 듣기를 누르고 견줘 보세요.` });
    const seen = new Set(); for (const q of x.slips) { if (seen.has(q.kind)) continue; seen.add(q.kind); tips.push({ kind: q.kind, c: i, text: slipTip(q) }); }
  });
  const score = Math.round(Math.min(cap, all ? sum / all * 100 : 0)), good = score >= GOOD && chunks.every(x => x.st === 'ok' && !x.slips.length);
  const same = heard === cs.map(c => furiText(c.ja).replace(/\+/g, '') + c.jp).join('');      // 글은 그대로 들렸는데 소리만 짧은 때도 있다
  return { heard, same, chunks, tips: tips.slice(0, 3), score, good, unsure: false, verdict: verdictOf(score, good), raw };
}
const SLIP_SAY = { long: '긴소리가 짧게 들렸어요', soku: 'っ에서 막는 박이 짧았어요', dak: '첫소리가 센소리·거센소리로 들렸어요', za: '‘자·주·조’처럼 들렸어요', tsu: 'つ가 ‘추·츄’처럼 들렸어요', yoon: '작은 글자가 따로 들렸어요', n: 'ん이 다음 소리에 이어졌어요' };
// 틀린 박에 표시를 해서: おば[あ]さん
function slipTip(q) {
  const ms = moraSplit(q.right).filter(([m]) => m !== '+').map(([m, k]) => (k ? toKata(m) : m));
  return `${SLIP_SAY[q.kind]}: ${ms.map((m, i) => (i === q.i ? `[${m}]` : m)).join('')}. ${SLIP[q.kind].tip}`;
}
// 짝 낱말의 표기들(인식기가 적을 만한 것)과 기준값
const pairForms = w => [...new Set([w.text, w.kana, toHira(w.kana), toKata(w.kana)])];
const pairBar = (id, k, j) => (typeof PAIR_GATE !== 'undefined' && PAIR_GATE[`${id}${k}${j ? 'b' : 'a'}`]) || 0;
// 짝 낱말: a 를 말하려 했을 때 → { ok, unsure, close 어느 쪽인지 헷갈림, other 다른 쪽으로 들림 }. bar: 짝마다의 기준(src/data/gate.js PAIR_GATE)
function judgePair(r, bar = 0, strict = 1) {
  if (!r || !r.heard) return { ok: false, unsure: true, other: false, heard: '' };
  const X = BAR.strict[strict] || BAR.strict[1];
  if (r.top < -14) return { ok: false, unsure: false, other: false, heard: r.heard };      // 두 낱말 어느 쪽도 아님
  const m = r.m - bar - BAR.pair - X.slip;
  return { ok: m >= 0, unsure: false, close: m < 0 && m >= BAR.pairDim, other: m < BAR.pairDim, heard: r.heard };
}
// 우리말 보고 한 덩이씩: 말과 조사가 맞았으면 넘어간다(짧아진 긴소리 같은 소리 실수는 알리기만 한다)
const saidOk = v => !v.unsure && v.chunks.every(c => c.st === 'ok');
// 기록에 남길 날 숫자(나중에 기준값을 고칠 때 쓴다)
function rawOf(T, r) {
  if (!r) return null;
  const n = v => Math.round(v * 10) / 10;
  return { d: n(r.d || 0), p: (r.parts || []).map(p => [n(p.d), n(Math.max(-99, p.del))]), j: (r.jps || []).map(j => [j.c, n(j.m), j.by]), s: (r.slips || []).map(z => [T.meta[z.c] && T.meta[z.c].slips[z.k] ? T.meta[z.c].slips[z.k].key : '', n(z.m)]) };
}
