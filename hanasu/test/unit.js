// 핵심 코드 시험: node test/unit.js — 내용(읽기·글자 표·박)·자주 틀리는 꼴·채점 규칙·글 채점·하루 짜기·복습·코치·홈 화면 안내
const assert = require('assert'), fs = require('fs'), path = require('path'), H = require('./load.js')();
let fails = 0, n = 0; const t = (name, fn) => { n++; try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', String(e.message).slice(0, 700)); } };
const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m), S = k => { const s = H.SENT_BY.get(k); assert(s, '없는 문장 ' + k); return s; }, ALL = [...H.SENT_BY.entries()];
// 일꾼의 결과를 흉내: 모두 맞음에서 시작해 바꾼다
const good = (T, f) => { const cs = T.task.chunks, r = { heard: cs.map(c => c.w[0] + c.jp).join(''), d: 0, form: cs.map(c => c.w[0] + c.jp), parts: cs.map(c => ({ d: 0, del: -12, heard: c.w[0] + c.jp })), jps: cs.map((c, i) => (c.ps.length ? { c: i, m: 9, by: c.ps[0] } : null)).filter(Boolean), slips: cs.flatMap((c, i) => c.slips.map((_, k) => ({ c: i, k, m: 30 }))), sec: 1.5, ms: 300 }; if (f) f(r, cs); return r; };

console.log('내용');
t('단원 37개, 단원마다 문장이 다섯 이상', () => { assert.equal(H.UNITS.length, 37); for (let u = 0; u < 37; u++) { const d = H.daySents(u); assert.equal(new Set(d).size, 5, `${u + 1}단원 ${d.length}`); d.forEach(S); } });
t('모든 문장의 읽기에 한자가 남지 않는다', () => { for (const [k, s] of ALL) for (const c of s.chunks) assert(!H.hasKanji(H.furiKana(c.ja)), k + ' ' + c.ja); });
t('모든 글과 표기를 인식기의 글자 표로 적을 수 있다', () => {
  const f = path.join(require('../../nihongo/test/kit-server.js').KITDIR, require('../build.js').earFiles().find(x => x.id === 'tok').sha); if (!fs.existsSync(f)) { console.log('      (모형이 없어 건너뜀: node ../nihongo/test/kit-server.js)'); return; }
  const V = new Set(fs.readFileSync(f, 'utf8').split('\n').map(l => l.replace(/\s+\d+\s*$/, ''))), bad = [], see = (w, k) => { for (const c of w) if (!V.has(c)) bad.push(`${k}: ${w}의 ${c}`); };
  for (const [k, s] of ALL) { const T = H.taskOf(s, { all: true }); T.task.chunks.forEach(c => { see(c.w[0] + c.jp, k); c.slips.forEach(x => { see(x.right, k); see(x.wrong, k); }); c.ps.forEach(p => see(p, k)); }); }
  for (const p of H.POINTS) for (const pr of p.pairs || []) for (const w of pr.map(H.pairWord)) assert(H.pairForms(w).some(x => [...x].every(c => V.has(c))), w.text);
  eq(bad, []);
});
t('높낮이: 모든 문장에 있고 박 수와 맞는다', () => { const no = ALL.filter(([, s]) => !H.accentOf(s)).map(x => x[0]); eq(no, []); eq(H.accentOf(S('雨が降ります')), [[1, 0, 0], [0, 1, 1, 0]]); });
t('문형 20개: 낱말마다 문장이 다르고 갈아 끼운 자리가 맞다', () => { assert.equal(H.PATS.length, 20); for (const p of H.PATS) { const L = H.patItems(p.id); assert(L.length >= 5, p.id); assert.equal(new Set(L.map(x => H.sentText(x.s))).size, L.length, p.id); for (const x of L) if (x.slot >= 0) assert(x.s.chunks[x.slot], p.id); } });
t('문형의 우리말 조사가 받침에 맞다', () => { const ko = id => H.patItems(id).map(x => x.s.chunks.map(c => c.ko + (c.kp || '')).join(' ')); assert(ko('kudasai').includes('물을 주세요') && ko('kudasai').includes('커피를 주세요')); assert(ko('to').includes('선생님과 갑니다') && ko('to').includes('친구와 갑니다')); assert(ko('doko').includes('역은 어디입니까')); });
t('탈것은 に, 좋아하는 것·할 수 있는 것은 が', () => { for (const x of H.patItems('noru')) assert.equal(x.s.chunks[0].jp, 'に'); for (const id of ['suki', 'dekiru']) for (const x of H.patItems(id)) assert.equal(x.s.chunks[0].jp, 'が'); });
t('발음 포인트 15개: 짝은 읽기가 다르거나(높낮이만 같음) 뜻이 다르다', () => { assert.equal(H.POINTS.length, 15); for (const p of H.POINTS) { assert(p.pairs || p.items, p.id); for (const [a, b] of p.pairs || []) { const x = H.pairWord(a), y = H.pairWord(b); assert(x.ko !== y.ko); if (p.id === 'pitch') { assert.equal(x.kana, y.kana); assert(H.PITCH_CLIP[x.ja] && H.PITCH_CLIP[y.ja]); assert.notEqual(H.PITCH_CLIP[x.ja].p, H.PITCH_CLIP[y.ja].p); } else assert.notEqual(H.toHira(x.kana), H.toHira(y.kana)); } } });
t('시험 문장의 소리가 있다', () => { S(H.EAR_CLIP.s); assert(H.EAR_CLIP.b64.length > 4000); });

console.log('박과 소리');
t('박 세기', () => { for (const [k, v] of [['とうきょう', 4], ['ちょっと', 3], ['コーヒー', 4], ['ほん', 2], ['がっこう', 4], ['しんぶん', 4], ['おばあさん', 5], ['きゃく', 2]]) assert.equal(H.moraCount(k), v, k); });
t('긴소리·っ·ん 을 가린다. 낱말 경계는 잇지 않는다', () => { const f = k => H.morasOf(k).map(x => x.kind || '-').join(' '); assert.equal(f('とうきょう'), '- long - long'); assert.equal(f('ビール'), '- long -'); assert.equal(f('きって'), '- soku -'); assert.equal(f('ほん'), '- n'); assert.equal(f('て+います'), '- - - -'); assert.equal(f('えいが'), '- long -'); });
t('목소리에 읽힐 글: 한자는 두고, 잘못 읽기 쉬운 것만 가나로', () => { const f = k => S(k).chunks.map(c => H.speakOf(c.ja, c.jp) + c.jp).join(''); assert.equal(f('母は英語が分かります'), '母は英語が分かります'); assert.equal(f('雨が降ります'), '雨がふります'); assert.equal(f('朝家を出ます'), '朝いえを出ます'); assert.equal(f('昨日友達と映画を見ました'), 'きのう友達と映画を見ました'); });
t('조사는 소리대로', () => { const c = S('私は学生です').chunks[0]; assert.equal(H.chunkMoras(c).map(x => x.m).join(''), 'わたしわ'); });
t('자주 틀리는 꼴', () => { const w = k => H.slipsOf(k).map(x => x.kind + ':' + x.wrong); eq(w('がっこう'), ['dak:かっこう', 'soku:がこう', 'long:がっこ']); eq(w('ぞう'), ['za:じょう', 'long:ぞ']); eq(w('つくえ'), ['tsu:ちゅくえ']); eq(w('ビール'), ['dak:ピール', 'long:ビル']); });
t('자주 틀리는 꼴은 맞는 꼴과 늘 다르다', () => { for (const [k, s] of ALL) for (const x of H.sentSlips(s)) assert.notEqual(x.right + (x.eat ? s.chunks[x.c].jp : ''), x.wrong, k + x.key); });

console.log('채점(일꾼의 숫자)');
const s4 = S('スーパーで野菜や果物を買いました'), T4 = H.taskOf(s4, { all: true });
t('다 맞으면 100점', () => { const v = H.judgeOf(T4, good(T4)); assert.equal(v.score, 100); assert(v.good && !v.tips.length); });
t('조사를 바꾸면 그 조사를 짚고 통과하지 못한다', () => { const v = H.judgeOf(T4, good(T4, r => { const j = r.jps.find(x => x.c === 2); j.m = -5; j.by = 'が'; })); assert.equal(v.chunks[2].jp, 'が'); assert(v.score <= 70 && !v.good); assert(/を\(오\).*が/.test(v.tips[0].text)); });
t('덩이를 빠뜨리면 빠짐, 옆 덩이는 그대로', () => { const v = H.judgeOf(T4, good(T4, r => { r.parts[1] = { d: -28, del: 30, heard: '', gone: true }; r.heard = 'スーパーで果物を買いました'; })); eq(v.chunks.map(c => c.st), ['ok', 'miss', 'ok', 'ok']); assert(v.score < 75 && /빠뜨린/.test(v.tips[0].text)); });
t('다른 말을 하면 다름, 들린 글을 보여 준다', () => { const v = H.judgeOf(T4, good(T4, r => { r.parts[2].d = -18; r.parts[3].d = -9; r.heard = 'スーパーで野菜や新聞を買いました'; })); eq(v.chunks.map(c => c.st), ['ok', 'ok', 'sub', 'ok']); assert.equal(v.chunks[2].heard, '新聞を'); assert(/果物を.*新聞を.*들렸어요/.test(v.tips[0].text)); });
t('자신 없으면 틀림이 아니라 흐림', () => { const v = H.judgeOf(T4, good(T4, r => { r.parts[0].d = -8.5; r.heard = 'スーバで野菜や果物を買いました'; })); assert.equal(v.chunks[0].st, 'near'); assert(/또렷/.test(v.tips[0].text)); });
t('소리 실수는 문장별 기준이 있을 때만, 그 기준과 견줘 본다', () => { let on = 0, off = 0; for (const [k, s] of ALL) { const T = H.taskOf(s, { all: true }); T.meta.forEach((m, c) => m.slips.forEach((x, q) => { const bar = H.slipGate(s, x), low = v => H.judgeOf(T, good(T, r => { r.slips.find(z => z.c === c && z.k === q).m = v; })); if (bar == null) { off++; assert(low(-60).good, k + x.key); return; } on++; const a = low(bar - 1), b = low(bar + 1); assert(!a.good && a.score < 85 && a.tips[0].kind === x.kind, k + x.key); assert(b.good, k + x.key); })); } console.log(`      (살피는 소리 ${on}곳, 살피지 않는 소리 ${off}곳)`); });
t('말이 없거나 못 들었으면 점수를 매기지 않는다', () => { assert(H.judgeOf(T4, { heard: '' }).unsure); assert(H.judgeOf(T4, null).unsure); });
t('채점 세기: 꼼꼼하게가 더 엄하다', () => { const r = good(T4, r => { r.parts[0].d = -6; r.heard = 'スパーで野菜や果物を買いました'; }); assert(H.judgeOf(T4, r, 1).good && !H.judgeOf(T4, r, 2).good); });
t('맞게 말했다고 알리면 다음부터 그만큼은 봐준다(한없이는 아님)', () => { const r = good(T4, r => { r.parts[0].d = -12; r.jps[0].m = -3; r.heard = 'スパーで野菜や果物を買いました'; }), e = H.easeFrom(T4, r, null); assert(!H.judgeOf(T4, r).good); assert(H.judgeOf(T4, r, 1, e).good); const far = good(T4, r => { r.parts[0].d = -40; r.heard = '電車で野菜や果物を買いました'; }); assert(!H.judgeOf(T4, far, 1, H.easeFrom(T4, far, e)).good); });
t('덩이가 낮아도 작은 실수 하나로 설명되면 그 실수를 알려 준다', () => {
  const R = (d, jm, by, heard) => H.judgeOf(T4, good(T4, r => { r.parts[2].d = d; const j = r.jps.find(x => x.c === 2); j.m = jm; j.by = by; r.heard = heard; }));
  const jp = R(-16, -15, 'が', 'スーパーで野菜や果物が買いました'); assert.equal(jp.chunks[2].jp, 'が'); assert(jp.tips.length === 1 && /조사/.test(jp.tips[0].text)); const sub = R(-30, -5, 'が', 'スーパーで野菜や電車が買いました'); assert(!sub.chunks[2].jp && sub.chunks[2].st === 'sub' && /電車が/.test(sub.tips[0].text));
  const s = S('友達に本を貸しました'), T = H.taskOf(s), k = T.meta[1].slips.findIndex(x => x.kind === 'n'); assert(k >= 0); const V = (d, jm, nm) => H.judgeOf(T, good(T, r => { r.parts[1].d = d; const j = r.jps.find(x => x.c === 1); j.m = jm; j.by = 'の'; r.slips.find(z => z.c === 1 && z.k === k).m = nm; r.heard = '友達にほの貸しました'; })), c = v => v.chunks[1];
  const link = V(-18, -5, -16); eq([c(link).st, c(link).jp, c(link).slips.map(x => x.kind)], ['ok', '', ['n']]); assert(link.tips.length === 1 && /ほ\[ん\]/.test(link.tips[0].text) && !link.good); const no = V(-6, -5, 4); eq([c(no).jp, c(no).slips.length], ['の', 0]); });
t('덩이 하나만 말하면 기준이 따로 있다', () => {
  let on = 0; for (const [k, s] of ALL) if (s.chunks.length > 1) s.chunks.forEach((c, i) => { const T = H.taskOf(s, { a: i, b: i }), J = f => H.judgeOf(T, good(T, f)); assert(J().good, k); T.meta[0].slips.forEach((x, q) => { const bar = H.slipGate(s, x, true); assert(bar != null, k + x.key); on++; const v = J(r => { r.slips[q].m = bar - 1; }); assert(!v.good && v.chunks[0].slips[0].key === x.key && H.saidOk(v), k + x.key); assert(J(r => { r.slips[q].m = bar + 1; }).good, k + x.key); }); });
  const T = H.taskOf(s4, { a: 2, b: 2 }), v = (d, h, f) => H.judgeOf(T, good(T, r => { r.parts[0].d = r.d = d; r.heard = h; if (f) f(r); })); assert(H.saidOk(v(-10, 'くだものう')) && !H.saidOk(v(-12, '下だもの')) && v(-12, '下だもの').chunks[0].st === 'near' && v(-20, '新聞を').chunks[0].st === 'sub'); assert(!H.saidOk(v(-2, '果物が', r => { r.jps[0].m = -2; }))); assert(!H.saidOk(H.judgeOf(T, null))); console.log(`      (덩이 하나에서 살피는 소리 ${on}곳)`); });
t('덩이만 떼어 낸 문장도 채점한다', () => { const T = H.taskOf(s4, { a: 2, b: 3, all: true }), v = H.judgeOf(T, good(T)); assert.equal(v.chunks.length, 2); assert.equal(v.score, 100); });
t('짝 낱말', () => { const j = (m, bar) => H.judgePair({ heard: 'x', m, top: -1 }, bar || 0); assert(j(5).ok && !j(-5).ok && j(-5).other); assert(j(-1).close && !j(-1).other && !j(-1).ok && !j(0.5).close); assert(!j(5, 7).ok); assert(H.judgePair({ heard: '' }).unsure); const z = H.judgePair({ heard: 'x', m: 3, top: -30 }); assert(!z.ok && !z.other); });
t('들린 글과 덩이 맞추기', () => { const f = (a, b) => H.matchText(a, b).map(x => (x.same ? '=' : '') + x.heard); eq(f(['父も', '母も', '先生です'], '父も母も休みます'), ['=父も', '=母も', '休みます']); eq(f(['私は', '学校に'], 'ええと私は学校に'), ['=私は', '=学校に']); eq(f(['私は', '学校に'], '学校に'), ['', '=学校に']); });

t('재어 둔 소리로 다시 채점해도 성적이 떨어지지 않는다', () => {
  const C = require('../tools/cal.js'), all = C.load(), out = [], low = []; let n = 0; const is = (name, set, f, min, held) => { const [k, m] = C.rate(H, C.pick(all, set, held), f); n += m; const p = k / m * 100; out.push(`${name} ${p.toFixed(1)}`); if (!(p >= min)) low.push(`${name} ${p.toFixed(1)}% (${min}% 넘어야 함)`); }, { good, pass, core, jp, miss, sub } = C.IS;
  is('맞는 말', 'rightJ', good, 99.5); is('쓰지 않은 목소리', 'rightJ', good, 97.5, true); is('한국 억양 덩이·조사', 'rightK', core, 96.5); is('한국 억양 통과', 'rightK', pass, 87); is('덩이 하나', 'oneJ', core, 99); is('덩이 하나 한국 억양', 'oneK', core, 92.5);
  is('바꾼 조사', 'partJ', jp, 98.5); is('바꾼 조사 한국 억양', 'partK', jp, 94); is('빠진 덩이', 'missJ', miss, 98.5); is('빠진 덩이 한국 억양', 'missK', miss, 95); is('다른 말', 'subJ', sub, 97); is('다른 말 한국 억양', 'subK', sub, 98);
  console.log(`      (${n}마디: ${out.join(' · ')})`); assert(!low.length, low.join(' / ')); });
console.log('채점(글만)');
t('제 글은 모두 100점(한자로도, 가나로도)', () => { const bad = []; for (const [k, s] of ALL) { const T = H.taskOf(s); if (H.judgeText(T, k).score !== 100) bad.push(k); if (H.judgeText(T, s.chunks.map(c => H.furiKana(c.ja) + c.jp).join('')).score !== 100) bad.push('가나 ' + k); } eq(bad, []); });
t('조사·긴소리·빠진 덩이를 짚는다', () => { const f = x => { const v = H.judgeText(T4, x); return [v.score >= 75, v.chunks.map(c => c.st + (c.jp ? c.jp : '') + (c.slips[0] ? '/' + c.slips[0].kind : '')).join(' ')]; }; eq(f('スーパーで野菜や果物が買いました'), [false, 'ok ok subが ok']); eq(f('スーパーで果物を買いました'), [false, 'ok miss ok ok']); assert(/long/.test(f('スパーで野菜や果物を買いました')[1])); });
t('여러 후보 가운데 가장 맞는 것으로, 띄어쓰기·문장 부호는 넘어간다', () => { assert(H.judgeText(T4, ['スーパーでやさしい', 'スーパー で 野菜 や 果物 を 買いました。']).good); });

console.log('하루 15분·복습');
const st = () => ({ units: {}, pts: {}, pats: {}, cards: {}, settings: { rev: 8 } });
t('첫날은 1단원, 배운 데까지 차례로', () => { const x = st(), p = H.planDay(x, 100, 0); assert.equal(p.u, 0); assert.equal(p.sents.length, 5); assert.equal(p.words.length, 5); x.units[0] = { d: 100 }; assert.equal(H.nextUnit(x.units), 1); for (let u = 0; u < 37; u++) x.units[u] = { d: 200 - u }; assert.equal(H.nextUnit(x.units), 36); });
t('시작 단원을 정하면 거기부터 이어 간다', () => { const x = st(); x.settings.unit = 11; assert.equal(H.planDay(x, 100, 3).u, 11); x.units[11] = { d: 100 }; assert.equal(H.planDay(x, 101, 3).u, 12); for (let u = 11; u < 37; u++) x.units[u] = { d: 100 }; assert.equal(H.nextUnit(x.units, 11), 0); assert.equal(H.planDay(x, 102, 3, 20).u, 20); });
t('명사는 배운 낱말부터', () => { for (const p of H.PATS) { const w = H.patWords(p.id, 20); assert.equal(new Set(w).size, w.length); const known = H.patItems(p.id).filter(x => H.WORD[x.w].unit < 20).length; assert(w.filter(x => H.WORD[x].unit < 20).length >= Math.min(5, known), p.id); } });
t('다섯 칸의 단계가 만들어진다', () => { const x = st(); x.cards['s:' + H.sentText(s4)] = { b: 0, d: 90 }; x.cards['p:kudasai'] = { b: 0, d: 95 }; x.cards['s:없는 문장'] = { b: 0, d: 1 }; const p = H.planDay(x, 100, 5); eq(p.due, ['s:' + H.sentText(s4), 'p:kudasai']); const N = Object.fromEntries(H.BLOCKS.map(b => [b.id, H.blockSteps(p, b.id).map(z => z.t).join('')])); assert.equal(N.sound, 'pipqpqpqps'); assert.equal(N.follow, 'sssss'); assert.equal(N.recall, 'kkkkk'); assert.equal(N.swap, 'ninnnnn'); assert.equal(N.review, 'rr'); });
t('발음 포인트마다 단계가 있다', () => { for (const p of H.POINTS) { const L = H.pointSteps(p.id); assert(L.length >= 3, p.id); assert(p.kind !== 'pitch' || !L.some(x => x.t === 'ps')); } });
t('복습 상자 1·2·4·7·15·30·60일', () => { let c = H.newCard(70, 10); eq([c.b, c.d], [0, 11]); const seen = []; let d = 11; for (let i = 0; i < 8; i++) { c = H.gradeCard(c, true, 90, d); seen.push(c.d - d); d = c.d; } eq(seen, [2, 4, 7, 15, 30, 60, 60, 60]); c = H.gradeCard(c, false, 40, d); eq([c.b, c.d - d], [0, 1]); eq([H.newCard(90, 10).b, H.newCard(90, 10).d], [1, 12]); });
t('연속 일수', () => { const L = { 8: { done: true }, 9: { done: true }, 10: { done: true } }; assert.equal(H.streakOf(L, 10), 3); assert.equal(H.streakOf(L, 11), 3); assert.equal(H.streakOf(L, 12), 0); assert.equal(H.streakOf({}, 5), 0); });
t('코치: 틀린 덩이 → 붙여서 → 전체', () => { const C = (n, bad) => H.coachSteps(n, { chunks: Array.from({ length: n }, (_, i) => ({ st: bad.includes(i) ? 'sub' : 'ok', slips: [], jp: '' })) }).map(x => `${x.a}${x.b}`); eq(C(4, [2]), ['22', '23', '13', '03']); eq(C(2, [0]), ['00', '01']); eq(C(1, [0]), ['00']); eq(C(3, [2]), ['22', '12', '02']); eq(C(4, [0]), ['00', '01', '03']); eq(C(4, [1, 3]), ['11', '33', '12', '02', '03']); });

console.log('홈 화면에 추가');
t('브라우저 가리기와 순서 안내', () => { const E = u => H.a2hsKindOf(H.a2hsEnvOf(u, 5)); assert.equal(E('Mozilla/5.0 (Linux; Android 15) Chrome/159.0 Mobile Safari/537.36'), 'android'); assert.equal(E('Mozilla/5.0 (Linux; Android 15) SamsungBrowser/29.0 Chrome/136 Mobile Safari/537.36'), 'samsung'); assert.equal(E('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1'), 'ios'); assert.equal(E('Mozilla/5.0 (Linux; Android 15; wv) KAKAOTALK 11.0'), 'inapp'); assert(/크롬/.test(H.a2hsNoteOf('samsung', {}, {}))); });

console.log('두 앱이 함께 쓰는 것');
t('인식기 목록이 나란히 일본어와 같다(주소·지문·크기)', () => { const B = require('../build.js'), src = fs.readFileSync(path.join(B.NI, 'src', 'js', '53-kit.js'), 'utf8'); for (const f of B.earFiles()) assert(src.includes(f.sha) && src.includes(`dl: ${f.dl}`)); });
console.log(fails ? `\n${fails}개 실패 / ${n}` : `\n모두 통과(${n})`); process.exit(fails ? 1 : 0);
