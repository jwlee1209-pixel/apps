// ───────────────────────── 문제 만들기 ─────────────────────────
// 문제: { type, key 기록 열쇠, ask 물음, face 크게 보일 것, sub 곁들일 글, a 답, opts 보기, ai 답의 자리, target 손으로 쓸 글자(쓰는 문제), why 풀이 }
const pick = (L, rnd) => L[Math.floor(rnd() * L.length)];
function shuffled(L, rnd) { const a = [...L]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// 시험은 그 급수에서 새로 배우는 글자를 많이 낸다: 목표 급수 55%, 바로 아래 25%, 그 아래 20%
function levelPick(lv, rnd) { const x = rnd(); return x < 0.55 || lv === 0 ? lv : x < 0.8 || lv === 1 ? lv - 1 : Math.floor(rnd() * (lv - 1)); }
// 보기 만들기: cands 에서 앞선 것부터 겹치지 않게 n 개
function withOpts(a, cands, rnd, n = 4, bad = () => false) {
  const out = [a]; for (const c of cands) { if (out.length >= n) break; if (c && !out.includes(c) && !bad(c)) out.push(c); }
  const opts = shuffled(out, rnd); return { a, opts, ai: opts.indexOf(a) };
}
const near2 = o => { const f = familyOf(o); return [...new Set([...alikeOf(o.c), ...(f ? f.list.map(x => x.c) : []), ...(f && CH.has(f.key) ? [f.key] : [])])]; };
// 모양·소리·부수·급수가 가까운 글자들(헷갈릴 만한 차례)
function rivals(o, lv, rnd) {
  const top = Math.max(lv, o.lv), ok = c => CH.has(c) && CH.get(c).lv <= top && c !== o.c;
  return [...new Set([...shuffled(near2(o).filter(ok), rnd), ...shuffled((BYRAD.get(o.rad) || []).filter(x => Math.abs(x.n - o.n) <= 2 && ok(x.c)).map(x => x.c), rnd).slice(0, 3), ...shuffled(CBYLV[o.lv].filter(x => Math.abs(x.n - o.n) <= 3 && ok(x.c)).map(x => x.c), rnd).slice(0, 6), ...shuffled(CBYLV[Math.max(0, o.lv - 1)].map(x => x.c).filter(ok), rnd).slice(0, 6)])];
}
const sameHun = (a, b) => a.hun.some(x => b.hun.some(y => x.e === y.e && x.h.some(h => y.h.includes(h))));
// 소리 하나와 헷갈릴 만한 소리들
function soundRivals(c, e, rnd) {
  const o = CH.get(c), a = new Set(); if (o) { for (const x of near2(o)) if (CH.has(x)) for (const s of soundsOf(CH.get(x))) a.add(s); for (const s of soundsOf(o)) a.add(s); const k = compOf(o); if (k && k.kind === 'sound') { const p = partName(k.sound).slice(-1); if (p) a.add(p); } }
  const i = e.charCodeAt(0) - 0xac00, near = [...BYSOUND.keys()].filter(s => { const j = s.charCodeAt(0) - 0xac00; return s !== e && (i % 588 === j % 588 || Math.floor(i / 28) === Math.floor(j / 28)); });
  a.delete(e); return [...shuffled([...a], rnd), ...shuffled(near, rnd)];
}
// 두음법칙: 첫소리 ㄴ·ㄹ 이 바뀐 꼴도 같은 소리로 본다
function initialForm(e) {
  const i = e.charCodeAt(0) - 0xac00, a = Math.floor(i / 588), b = Math.floor(i % 588 / 28), r = i % 28, y = [2, 3, 6, 7, 12, 17, 20].includes(b), mk = x => String.fromCharCode(0xac00 + x * 588 + b * 28 + r);
  return a === 5 ? mk(y ? 11 : 2) : a === 2 && y ? mk(11) : e;
}
function eumOpts(w, rnd) {
  const L = [], s = [...w.s], cs = [...w.w];
  const alts = cs.map((c, i) => soundRivals(c, s[i], rnd).map(x => (i === 0 ? initialForm(x) : x)).filter(x => x !== s[i] && x !== (i === 0 ? initialForm(s[i]) : s[i])).slice(0, 5));
  for (let t = 0; t < 40 && L.length < 8; t++) { const i = Math.floor(rnd() * cs.length), v = [...s]; if (!alts[i].length) continue; v[i] = alts[i][Math.min(alts[i].length - 1, Math.floor(rnd() * rnd() * alts[i].length + (t > 12 ? 1 : 0)))]; if (rnd() < 0.3) { const j = (i + 1) % cs.length; if (alts[j].length) v[j] = pick(alts[j], rnd); } const x = v.join(''); if (x !== w.s && !w.alt.includes(x) && !L.includes(x)) L.push(x); }
  return withOpts(w.s, L, rnd);
}
const easyWords = (lv, rnd, f = () => true) => { for (let t = 0; t < 60; t++) { const L = WBYLV[levelPick(lv, rnd)]; if (!L.length) continue; const w = pick(L, rnd); if (w.ez <= (t < 30 ? 4 : 5) && f(w)) return w; } return null; };
const exLine = (w, mark) => (w.ex ? w.ex.replace('^', mark) : '');

const QUIZ = {
  eum(w, lv, rnd) { return Object.assign({ type: 'eum', key: 'm' + w.w, ask: '읽는 소리는?', face: w.w, ex: w.ex, word: w, why: w.g }, eumOpts(w, rnd)); },
  hun(o, lv, rnd) { const a = hunMain(o); return Object.assign({ type: 'hun', key: 'r' + o.c, ask: '훈과 음은?', face: o.c, char: o, why: '' }, withOpts(a, rivals(o, lv, rnd).filter(c => !sameHun(CH.get(c), o)).map(c => hunMain(CH.get(c))), rnd)); },
  wri(w, lv, rnd) {
    const L = (WSOUND.get(w.s) || []).filter(x => x.w !== w.w && x.lv <= lv && x.w.length === w.w.length).map(x => x.w), mix = [];
    for (let t = 0; t < 30 && mix.length < 6; t++) { const i = Math.floor(rnd() * w.w.length), c = rivals(CH.get(w.w[i]), lv, rnd).find((x, k) => k >= t % 3 && !WMAP.has(w.w.slice(0, i) + x + w.w.slice(i + 1))); if (c) mix.push(w.w.slice(0, i) + c + w.w.slice(i + 1)); }
    return Object.assign({ type: 'wri', key: 'q' + w.w, ask: '한자로 쓰면?', face: w.s, hangul: true, sub: w.g, ex: w.ex, word: w, target: w.w, why: w.g }, withOpts(w.w, [...shuffled(L, rnd).slice(0, 2), ...mix], rnd));
  },
  opp(p, lv, rnd) { return pairQuiz('opp', 'o', p, OPPOF, lv, rnd); },
  syn(p, lv, rnd) { return pairQuiz('syn', 's', p, SYNOF, lv, rnd); },
  idi(x, lv, rnd) {
    const i = Math.floor(rnd() * 4), c = x.w[i], o = CH.get(c), same = (BYSOUND.get(x.s[i]) || []).filter(y => y.lv <= Math.max(lv, o.lv) && y.c !== c).map(y => y.c), rest = shuffled([...x.w].filter(y => y !== c), rnd).slice(0, 1);
    const bad = y => IDMAP.has(x.w.slice(0, i) + y + x.w.slice(i + 1)) || [...x.w].includes(y);
    return Object.assign({ type: 'idi', key: 'i' + x.w, ask: '빈칸에 들어갈 글자는?', face: x.w, hole: i, sub: x.s, idiom: x, target: c, why: x.g }, withOpts(c, [...shuffled(same, rnd).slice(0, 2), ...rivals(o, lv, rnd), ...rest], rnd, 4, bad));
  },
  rad(o, lv, rnd) {
    const k = compOf(o), inside = k ? (k.kind === 'parts' ? k.parts : [k.mean, k.sound]) : [], parts = [...new Set([...inside, ...STROKE_PARTS(o.c)])].filter(r => r !== o.rad && RADS.has(r) && r !== o.c), others = shuffled(['口', '一', '人', '木', '土', '八', '大', '日', '又', '十', '心', '亠', '二', '田', '目', '女', '止', '夕', '丿', '白', '寸', '力'], rnd).filter(r => r !== o.rad);
    return Object.assign({ type: 'rad', key: 'b' + o.c, ask: '이 글자의 부수는?', face: o.c, char: o, target: o.rad, why: `${o.rad} ${RADS.get(o.rad) || ''}` }, withOpts(o.rad, [...parts, ...others], rnd));
  },
  hom(w, lv, rnd) {
    const L = (WSOUND.get(w.s) || []).filter(x => x.w !== w.w && x.lv <= Math.max(lv, w.lv) && x.w.length === w.w.length), other = [...L].sort((a, b) => a.ez - b.ez)[0]; if (!other) return null;
    const mix = []; for (let t = 0; t < 20 && mix.length < 4; t++) { const i = Math.floor(rnd() * w.w.length), c = pick((BYSOUND.get(soundsOf(CH.get(w.w[i])).find(e => e === w.s[i] || initialForm(e) === w.s[i]) || w.s[i]) || []).filter(x => x.lv <= lv), rnd); if (c && c.c !== w.w[i]) mix.push(w.w.slice(0, i) + c.c + w.w.slice(i + 1)); }
    return Object.assign({ type: 'hom', key: 'h' + w.w, ask: '소리가 같고 뜻이 다음과 같은 낱말은?', face: other.w, sub: w.g, word: w, other, target: w.w, why: `${w.w}(${w.s}): ${w.g}` }, withOpts(w.w, [...shuffled(L, rnd).filter(x => x.w !== other.w && x.g !== w.g).map(x => x.w), ...mix], rnd, 4, x => x !== w.w && x === other.w));
  },
  mean(w, lv, rnd) {
    const same = [...new Set([...w.w].flatMap(c => (WBY.get(c) || []).filter(x => x.lv <= Math.max(lv, w.lv) && x.w !== w.w && x.w.length === w.w.length && x.ez <= 4)))], syn = WSYNOF.get(w.w) || new Set();
    const L = [...shuffled(same, rnd).slice(0, 2), ...shuffled(WBYLV[w.lv], rnd).filter(x => x.w.length === w.w.length && x.ez <= 4).slice(0, 6)].filter(x => !syn.has(x.w) && x.g !== w.g && x.s !== w.s);
    return Object.assign({ type: 'mean', key: 'v' + w.w, ask: '이 뜻을 가진 한자어는?', face: w.g, text: true, word: w, why: `${w.w}(${w.s})` }, withOpts(w.w, L.map(x => x.w), rnd));
  },
  yak(c, lv, rnd) {
    const a = YAK.get(c), o = CH.get(c), L = near2(o).map(x => YAK.get(x)).filter(Boolean), more = shuffled([...YAK], rnd).filter(([x]) => { const p = CH.get(x); return p && p.lv <= lv && (p.rad === o.rad || Math.abs(p.n - o.n) <= 2); }).map(x => x[1]);
    return Object.assign({ type: 'yak', key: 'y' + c, ask: '이 글자의 약자는?', face: c, char: o, target: a, why: `${c} → ${a}` }, withOpts(a, [...L, ...more, ...shuffled([...YAK.values()], rnd).slice(0, 4)], rnd));
  },
  gil(w, lv, rnd) {
    const L = []; for (let t = 0; t < 200 && L.length < 3; t++) { const x = pick(WBYLV[levelPick(lv, rnd)] || [], rnd); if (x && !x.long && x.ez <= 3 && x.w.length === 2 && x.s[0] !== w.s[0] && CH.get(x.w[0]).len === 'S' && !L.includes(x.w)) L.push(x.w); }
    return Object.assign({ type: 'gil', key: 'l' + w.w, ask: '첫소리를 길게 읽는 낱말은?', face: '', word: w, why: `${w.w}[${w.s[0]}ː${w.s.slice(1)}]` }, withOpts(w.w, L, rnd));
  },
  ord(c, lv, rnd) {
    const ms = strokesOf(c), n = ms.length, i = 1 + Math.floor(rnd() * (n - 1)), a = String(i + 1), L = shuffled(range(1, n + 1).filter(x => x !== i + 1), rnd).sort((x, y) => Math.abs(x - i - 1) - Math.abs(y - i - 1)).slice(0, 4), opts = shuffled(L, rnd).slice(0, 3).concat(i + 1).sort((x, y) => x - y).map(String);
    return { type: 'ord', key: 'n' + c, ask: '붉은 획은 몇 번째에 쓰나요?', face: c, stroke: i, char: CH.get(c), a, opts, ai: opts.indexOf(a), why: `${n}획 가운데 ${i + 1}번째` };
  },
};
// 짝(상대자·유의자)의 한쪽을 비운다
function pairQuiz(type, k, p, map, lv, rnd) {
  const i = p.w[0] === p.w[1] ? 1 : Math.floor(rnd() * 2), c = p.w[i], keep = p.w[1 - i], set = map.get(keep) || new Set(), o = CH.get(c), same = [...(type === 'opp' ? SYNOF : OPPOF).get(keep) || []].filter(x => readIn(x, Math.max(lv, p.lv)));
  const L = [...shuffled(same, rnd).slice(0, 1), ...rivals(o, lv, rnd).slice(0, 2), ...shuffled(CBYLV[Math.min(o.lv, lv)], rnd).slice(0, 8).map(x => x.c)];
  return Object.assign({ type, key: k + p.w, ask: type === 'opp' ? '뜻이 맞서는 글자를 넣으면?' : '뜻이 비슷한 글자를 넣으면?', face: p.w, hole: i, sub: p.s, target: c, pair: p, why: `${keep}(${hunMain(CH.get(keep))}) ${type === 'opp' ? '↔' : '='} ${c}(${hunMain(o)})` }, withOpts(c, L, rnd, 4, x => x !== c && (set.has(x) || x === keep)));
}
// 상대되는 낱말·비슷한 낱말(4급부터): face 의 짝을 고른다. face 를 주면 그 쪽을 묻는다
const WPAIR = { opp: [WOPP, WOPPOF, 'p'], syn: [WSYN, WSYNOF, 'e'] };
function wpairQuiz(type, p, lv, rnd, face) {
  const a = face || (rnd() < 0.5 ? p.a : p.b), b = a === p.a ? p.b : p.a, [, map, k] = WPAIR[type], set = map.get(a) || new Set(), wb = WMAP.get(b), ok = x => x.lv <= Math.max(lv, p.lv) && x.w.length === b.length && x.ez <= 4;
  const far = (type === 'opp' ? WSYNOF : WOPPOF).get(a), near = shuffled([...new Set([...a + b].flatMap(c => WBY.get(c) || []))].filter(ok), rnd).slice(0, 3), L = [...(far ? [...far].filter(x => WMAP.get(x).lv <= lv) : []).slice(0, 1), ...near.map(x => x.w), ...shuffled(WBYLV[wb.lv], rnd).filter(ok).slice(0, 5).map(x => x.w)];
  return Object.assign({ type, key: `${k}${p.a}-${p.b}`, ask: type === 'opp' ? '뜻이 맞서는 낱말은?' : '뜻이 비슷한 낱말은?', face: a, from: WMAP.get(a), word: wb, why: `${a}(${WMAP.get(a).s}) ${type === 'opp' ? '↔' : '='} ${b}(${wb.s})` }, withOpts(b, L, rnd, 4, x => x !== b && (set.has(x) || x === a || (type === 'syn' && (WMAP.get(x) || {}).g === WMAP.get(a).g))));
}
// 글자 속에 보이는 부수: 부수 문제의 헷갈리는 보기
const SEEN_IN = { 相: '木', 聞: '門', 問: '門', 開: '廾', 年: '千', 出: '屮', 北: '匕', 南: '冂', 東: '日', 西: '一', 前: '月', 後: '彳', 勝: '力', 致: '至', 頭: '豆', 顔: '彡', 所: '斤', 色: '巴', 歸: '止', 穀: '殳', 幕: '艸', 準: '十', 舊: '臼', 興: '同', 奧: '米', 報: '幸', 執: '丸', 承: '了', 鼻: '田', 務: '矛', 街: '土', 穴: '八', 奪: '寸', 染: '木', 贊: '先' };
const STROKE_PARTS = c => [...(SEEN_IN[c] || '')];
// 유형마다 낼 수 있는 것
const quizWord = (w, lv) => w.ez <= 4 && w.g.length <= 60 && !/사람$|이름$/.test('') && w.lv <= lv;
const GILOK = w => w.long && w.ez <= 3 && w.w.length === 2 && CH.get(w.w[0]).len !== 'S';
const POOL = {
  opp: (lv, w) => OPP.filter(p => p.lv <= lv && (!w || (writeIn(p.w[0], lv) && writeIn(p.w[1], lv)))), syn: lv => SYN.filter(p => p.lv <= lv), idi: lv => IDIOMS.filter(x => x.lv <= lv),
  rad: lv => READSET(lv).filter(o => RADS.has(o.rad) && o.c !== o.rad), yak: lv => READSET(lv).filter(o => YAK.has(o.c)).map(o => o.c), ord: lv => READSET(lv).filter(o => strokeQuizOk(o.c) && o.n >= 4 && !hasGrass(o.c)).map(o => o.c),
};
const hasGrass = c => { const o = CH.get(c); return o.rad === '艸' || /艹/.test(o.comp); };
const topHeavy = (L, lv, rnd, f) => { const hi = L.filter(x => f(x) >= lv - 1); return hi.length > 4 && rnd() < 0.7 ? pick(hi, rnd) : pick(L, rnd); };
// 유형 type 의 새 문제 하나. used 는 이번에 이미 나온 열쇠
function makeQuiz(type, lv, rnd = Math.random, used = new Set()) {
  for (let t = 0; t < 80; t++) {
    let q = null;
    if (type === 'eum') { const w = easyWords(lv, rnd, x => t > 40 || (!/^[가-힣]{0,3} ?이름$/.test(x.g))); q = w && QUIZ.eum(w, lv, rnd); }
    else if (type === 'hun') q = QUIZ.hun(pick(CBYLV[levelPick(lv, rnd)], rnd), lv, rnd);
    else if (type === 'wri') { const wl = lv === 12 ? 11 : WRITE_TOP[lv]; if (wl < 0) return null; const w = easyWords(wl, rnd, x => [...x.w].every(c => writeIn(c, lv)) && x.ez <= 3); q = w && QUIZ.wri(w, lv, rnd); }
    else if (type === 'hom') { const w = easyWords(lv, rnd, x => x.ez <= 4 && x.w.length === 2 && x.g.length <= 44 && (WSOUND.get(x.s) || []).some(y => y.w !== x.w && y.lv <= lv && y.w.length === 2)); q = w && QUIZ.hom(w, lv, rnd); }
    else if (type === 'mean') { const w = easyWords(lv, rnd, x => x.g.length <= 44 && x.g.length >= 4 && !x.g.includes(x.s)); q = w && QUIZ.mean(w, lv, rnd); }
    else if (type === 'gil') { const w = easyWords(lv, rnd, GILOK); q = w && QUIZ.gil(w, lv, rnd); }
    else if (WPAIR[type] && lv >= 8 && rnd() < (type === 'opp' ? 0.4 : 0.25)) { const L = WPAIR[type][0].filter(p => p.lv <= lv && WMAP.get(p.a).ez <= 4 && WMAP.get(p.b).ez <= 4); q = wpairQuiz(type, topHeavy(L, lv, rnd, x => x.lv), lv, rnd); }
    else { const L = POOL[type](lv); if (!L.length) return null; q = QUIZ[type](topHeavy(L, lv, rnd, x => (typeof x === 'string' ? CH.get(x).lv : x.lv)), lv, rnd); }
    if (q && q.opts.length >= (type === 'ord' ? 3 : 4) && !used.has(q.key)) { used.add(q.key); return q; }
  }
  return null;
}
// 기록 열쇠로 다시 묻는 문제(전에 틀린 것)
function quizOfKey(key, lv, rnd = Math.random) {
  const k = key[0], x = key.slice(1), w = WMAP.get(x);
  if (k === 'r') return CH.has(x) ? QUIZ.hun(CH.get(x), lv, rnd) : null;
  if (k === 'm') return w ? QUIZ.eum(w, lv, rnd) : null;
  if (k === 'q') return w ? QUIZ.wri(w, lv, rnd) : null;
  if (k === 'h') return w ? QUIZ.hom(w, lv, rnd) : null;
  if (k === 'v') return w ? QUIZ.mean(w, lv, rnd) : null;
  if (k === 'l') return w ? QUIZ.gil(w, lv, rnd) : null;
  if (k === 'i') return IDMAP.has(x) ? QUIZ.idi(IDMAP.get(x), lv, rnd) : null;
  if (k === 'o' || k === 's') { const p = (k === 'o' ? OPP : SYN).find(y => y.w === x); return p ? QUIZ[k === 'o' ? 'opp' : 'syn'](p, lv, rnd) : null; }
  if (k === 'p' || k === 'e') { const ty = KIND_TYPE[k], p = WPAIR[ty][0].find(y => `${y.a}-${y.b}` === x); return p ? wpairQuiz(ty, p, lv, rnd) : null; }
  if (k === 'y') return YAK.has(x) ? QUIZ.yak(x, lv, rnd) : null;
  if (k === 'b') return CH.has(x) ? QUIZ.rad(CH.get(x), lv, rnd) : null;
  if (k === 'n') return strokesOf(x) ? QUIZ.ord(x, lv, rnd) : null;
  return null;
}
