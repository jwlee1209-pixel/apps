// 화면 없이 도는 부분의 시험: node test/unit.js [이름 일부]
const fs = require('fs'), path = require('path'), assert = require('assert'), L = require('./load')();
const only = process.argv[2] || ''; let n = 0, bad = 0;
function test(name, f) { if (only && !name.includes(only)) return; n++; try { f(); } catch (e) { bad++; console.log(`✗ ${name}\n   ${String(e.message || e).split('\n').slice(0, 12).join('\n   ')}`); } }
const { PLACES, NOW, TALK, HEARD, MINDS } = L, eq = assert.deepStrictEqual, ok = assert.ok;
const cases = f => fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').filter(l => l.trim() && l[0] !== '#').map(l => l.split('=>').map(x => x.trim()));
const sets = PLACES.flatMap(p => p.who.map(w => ({ p, w, at: `${p.id}/${w.id}` })));
// 내가 하는 말 모두(상대의 답은 뺀다)
const mineAll = [...sets.flatMap(({ w, at }) => [...w.open.flatMap(o => [o.s, o.a[1], o.b[1]]), ...w.more.map(x => x.s), ...w.end.map(x => x.s)].map(s => ({ s, at, lv: w.lv }))), ...NOW.flatMap(o => [o.s, o.a[1], o.b[1]].map(s => ({ s, at: 'now ' + o.when.join('&'), lv: o.lv.join() }))),
  ...Object.entries(TALK).flatMap(([lv, t]) => [...t.open.flatMap(o => [o.s, o.a[1], o.b[1]]), ...t.more.map(x => x.s), ...t.end.map(x => x.s)].map(s => ({ s, at: 'talk ' + lv, lv }))),
  ...HEARD.flatMap(e => e.r.map(x => ({ s: x.s, at: 'heard ' + e.id, lv: '' }))), ...MINDS.flatMap(e => e.r.map(x => ({ s: x.s, at: 'minds ' + e.id, lv: '' }))), ...Object.values(L.GENERIC).flat().map(x => ({ s: x[1], at: 'generic', lv: '' }))];

test('표: 자리마다 여는 말 둘 넘게, 잇는 말 하나 넘게, 맺는 말 하나 넘게, 요령 한 줄', () => {
  for (const { w, at } of sets) { ok(w.open.length >= 2 && w.open.length <= 5, at + ' 열기 ' + w.open.length); ok(w.more.length >= 1 && w.end.length >= 1, at); ok(w.tip.length > 8 && w.tip.length <= 62, `${at} 요령 ${w.tip.length}`); }
  ok(PLACES.length >= 14 && sets.length >= 38);
});
test('표: 이름이 겹치지 않음', () => {
  for (const [k, xs] of [['자리', PLACES.map(p => p.id)], ['상대 말', HEARD.map(e => e.id)], ['속마음', MINDS.map(e => e.id)], ...PLACES.map(p => [p.id, p.who.map(w => w.id)])]) eq(xs.length, new Set(xs).size, k);
  for (const { w, at } of sets) { const xs = [...w.open, ...w.more, ...w.end].map(x => L.bareKo(x.s)); eq(xs.length, new Set(xs).size, at + ' 같은 말이 둘'); }
});
test('말: 흘깃 보고 말할 수 있는 길이', () => { for (const x of mineAll) ok(x.s.length <= 62, `${x.at} ${x.s.length}자: ${x.s}`); });
test('말: 문장으로 끝나고, 따옴표·괄호·당신·겹친 빈칸이 없음', () => { for (const x of mineAll) { ok(/[.?!]$/.test(x.s), `${x.at}: ${x.s}`); ok(!/["“”()]|당신|  |\.\.|좋은 하루 되|즐거운 (?:하루|여행) 되/.test(x.s), `${x.at}: ${x.s}`); } });
test('말: 반말은 서로 말을 놓은 사이에서만', () => {
  const polite = /(?:요|죠|까|다|오)[.?!]$/;
  for (const x of mineAll) if (x.lv !== 'pal') for (const s of L.sentencesKo(x.s)) if (!/^(?:네|아니요|아|오|와|음|저요|정말요|하하|아이고|건배|별말씀을요|반갑|맞다[^.]*|아, 맞다|아, 그래요|하나, 둘, 셋|부럽|[^ ]+(?:이요|요)|큰길에서 왼쪽이요)[^가-힣]*$/.test(s)) ok(polite.test(s), `${x.at}: ${s}`);
});
test('말: 윗사람에게는 합니다체로', () => { for (const { w, at } of sets) if (w.lv === 'up' && at !== 'event/speaker') for (const s of [...w.open.flatMap(o => [o.s, o.a[1], o.b[1]]), ...w.more.map(x => x.s), ...w.end.map(x => x.s)]) for (const t of L.sentencesKo(s)) ok(/(?:다|까|오|네)[.?!,]/.test(t.slice(-2)) || /^네[,.]/.test(t), `${at}: ${t}`); });
test('말: 먼저 묻지 않기로 한 것(나이·결혼·돈·종교·정치·외모)을 묻지 않음', () => {
  const no = /나이|연세|몇 살(?!이에요)|결혼(?!식)|애인|자녀|아이는|연봉|월급|집값|종교|교회|선거|대통령|살이 (?:찌|쪘|빠)|몸무게|예쁘시|잘생기|키가/;
  for (const { p, w, at } of sets) for (const s of [...w.open.flatMap(o => [o.s, o.a[1], o.b[1]]), ...w.more.map(x => x.s)]) if (p.id !== 'cere') ok(!no.test(s), `${at}: ${s}`);
  for (const o of NOW) ok(!no.test(o.s), o.s);
});
test('말: 여는 말은 답하기 쉽게 — 물음은 한 번에 하나까지', () => { for (const { w, at } of sets) for (const o of w.open) ok((o.s.match(/\?/g) || []).length <= 2, `${at}: ${o.s}`); });
test('어느 자리에서나 쓸 수 있는 말: 사이마다 넉넉하고, 자리의 말과 겹치지 않고, 윗사람에게는 합니다체, 먼저 묻지 않기로 한 것이 없음', () => {
  const no = /나이|연세|몇 살|결혼|애인|자녀|아이는|연봉|월급|집값|종교|교회|선거|대통령|살이 (?:찌|쪘|빠)|몸무게|예쁘시|잘생기|키가/;
  for (const [lv, t] of Object.entries(TALK)) {
    ok(t.open.length >= 6 && t.more.length >= 6 && t.end.length >= 3, `${lv} ${t.open.length}·${t.more.length}·${t.end.length}`); const all = [...t.open, ...t.more, ...t.end].map(x => L.bareKo(x.s)); eq(all.length, new Set(all).size, lv);
    for (const o of t.open) { ok(!no.test([o.s, o.a[1], o.b[1]].join()), o.s); ok((o.s.match(/\?/g) || []).length <= 2, o.s); if (o.why) ok(o.why.length <= 46, `${o.why.length} ${o.why}`); }
  }
  for (const s of [...TALK.up.open.flatMap(o => [o.s, o.a[1], o.b[1]]), ...TALK.up.more.map(x => x.s), ...TALK.up.end.map(x => x.s)]) for (const x of L.sentencesKo(s)) ok(/(?:다|까|오)[.?!,]/.test(x.slice(-2)) || /^네[,.]/.test(x), x);
  for (const { w, at } of sets) for (const k of ['open', 'more', 'end']) for (const x of w[k]) ok(!TALK[w.lv][k].some(y => L.bareKo(y.s) === L.bareKo(x.s)), `${at} 겹침: ${x.s}`);
});
test('다른 말 더 보기: 보인 말은 빼고, 날마다 다른 것부터, 말이 정해진 자리에는 없음', () => {
  const p = PLACES[0], w = p.who[1], d = new Date(2026, 11, 30, 10), a = L.restLines(p, w, 'open', { d }), b = L.restLines(p, w, 'open', { d: new Date(2026, 11, 31, 10) }); eq(a.length, TALK.know.open.length); ok(a[0].s !== b[0].s && a.every(x => x.src === 'any' && x.a && x.b)); eq(L.restLines(p, w, 'open', { d, shown: [a[0]] }).length, a.length - 1); eq(L.restLines(p, w, 'open', { d: new Date(2026, 11, 30, 0, 5) })[0].s, L.restLines(p, w, 'open', { d: new Date(2026, 11, 30, 23, 50) })[0].s);
  const c = PLACES.find(x => x.id === 'cere'); eq(L.restLines(c, c.who.find(x => x.id === 'mourn'), 'open'), []);
});
test('상대 말의 갈래: 목록에 보이는 차례에 모두 들어 있음', () => { eq([...L.HEARD_GROUPS].sort(), [...new Set(HEARD.filter(e => e.id !== 'dark').map(e => e.g))].sort()); });
test('꼬리표는 짧게', () => { for (const x of [...Object.values(TALK).flatMap(t => t.more), ...sets.flatMap(({ w }) => w.more), ...HEARD.flatMap(e => e.r), ...MINDS.flatMap(e => e.r)]) ok(x.tag.length <= 11, x.tag); });
test('뜻은 짐작으로 적음(단정하지 않음)', () => { for (const e of HEARD) if (e.m) ok(e.m.length <= 72, `${e.id} ${e.m.length}`); ok(HEARD.filter(e => e.m).length > 60); });

test('조사', () => { eq(L.josa('무릎', '은/는'), '무릎은'); eq(L.josa('수', '을/를'), '수를'); eq(L.josa('서울', '으로/로'), '서울로'); eq(L.josa('3', '이/가'), '3이'); });
test('문장 나누기: 부호가 없어도, ‘필요’와 ‘니까’에서는 나누지 않음', () => {
  eq(L.sentencesKo('안녕하세요 오늘 날씨가 좋네요'), ['안녕하세요', '오늘 날씨가 좋네요']); eq(L.sentencesKo('필요 없어요'), ['필요 없어요']); eq(L.sentencesKo('비가 오니까 우산 챙기세요'), ['비가 오니까 우산 챙기세요']); eq(L.sentencesKo('어디 갑니까 지금'), ['어디 갑니까', '지금']); eq(L.sentencesKo(''), []);
});
test('닮은 정도', () => { eq(L.likeness('안녕하세요. 몇 층 눌러 드릴까요?', '안녕하세요 몇층 눌러드릴까요'), 1); ok(L.likeness('오늘 엘리베이터가 늦네요', '강아지가 얌전하네요') < 0.4); eq(L.likeness('', '가'), 0); });
test('상대 말 알아보기: 지어낸 말 전부', () => { const xs = cases('heard.txt'), miss = xs.filter(([t, id]) => { const e = L.heardHit(t); return (e ? e.id : '-') !== id; }); eq(miss.map(x => x[0]), []); ok(xs.length > 300); });
test('속마음 알아보기: 지어낸 말 전부', () => { const xs = cases('minds.txt'), miss = xs.filter(([t, id]) => { const e = L.mindHit(t); return (e ? e.id : '-') !== id; }); eq(miss.map(x => x[0]), []); ok(xs.length > 130); });
test('목록의 이름을 누르면 바로 그것이 나옴', () => { for (const e of MINDS) eq(L.mindHit(e.name).id, e.id, e.name); for (const e of HEARD) { const h = L.heardHit(e.name); eq(h && h.id, e.id, e.name); } });
test('두 문장이 오면 끝의 물음에 답함. 끝이 맞장구뿐이면 그 앞을 봄', () => { eq(L.heardHit('오늘 많이 춥네요. 점심은 드셨어요?').id, 'eaten'); eq(L.heardHit('지난주에 제주도 다녀왔어요 네 그렇죠').id, 'trip'); });
test('가볍게 넘기면 안 되는 말은 어디에 있어도 먼저', () => {
  const r = L.bankReply('요즘 일이 많아요 그냥 다 그만 살고 싶어요 식사하셨어요'); eq([r.id, r.care], ['dark', true]); ok(/109/.test(r.m)); ok(r.opts.some(o => /109/.test(o.s)));
  for (const t of ['죽고 싶다', '그냥 사라지고 싶어', '살기 싫어요']) ok(L.mindDark(t), t);
  for (const t of ['집에 가고 싶어', '배고파 죽겠네', '이 자리에서 사라지면 좋겠다', '회식 가기 싫어 죽겠어']) ok(!L.mindDark(t), t);
  for (const e of [L.DARK]) for (const x of e.r) ok(!/약|칼|줄|뛰어|손목/.test(x.s));
});
test('처음 듣는 말: 갈래를 가리고, 상대가 쓴 낱말로 되물음', () => {
  eq(L.kindOf('이거 어디서 사셨어요'), 'ask'); eq(L.kindOf('같이 하실래요'), 'offer'); eq(L.kindOf('이쪽으로 와 주세요'), 'order'); eq(L.kindOf('어제 지갑을 잃어버렸어요'), 'bad'); eq(L.kindOf('드디어 끝났어요 기뻐요'), 'good'); eq(L.kindOf('저는 도자기를 구워요'), 'tell');
  ok(L.bankReply('저는 요즘 목공을 배워요').opts.some(o => o.s.startsWith('목공이요?'))); ok(L.bankReply('저는 도자기를 구워요').opts.some(o => o.s.startsWith('도자기요?')));
  eq(L.echoOf('저는 그거를 좋아해요'), ''); for (const t of ['네', '음', '', '저는 바둑을 둬요', '이 건물은 지은 지 오래됐대요']) ok(L.bankReply(t).opts.length >= 3, t);
});
test('기다리는 동안의 한마디는 말의 갈래를 따름', () => { eq(L.fillerOf('어제 넘어져서 다쳤어요 너무 아파요').s, '아이고, 그러셨군요.'); eq(L.fillerOf('이거 어떻게 해요?').s, '음, 잠깐 생각해 볼게요.'); });

const D = (y, m, d, h = 10) => new Date(y, m - 1, d, h);
test('때: 날짜·요일·시각', () => {
  ok(L.whenFits('12/15-12/31', D(2026, 12, 30))); ok(!L.whenFits('12/15-12/31', D(2027, 1, 1))); ok(L.whenFits('mon', D(2026, 12, 28))); ok(!L.whenFits('mon', D(2026, 12, 29))); ok(L.whenFits('noon', D(2026, 12, 30, 12))); ok(!L.whenFits('noon', D(2026, 12, 30, 13))); ok(L.whenFits('eve', D(2026, 12, 30, 19))); ok(!L.whenFits('없는 조건', D(2026, 12, 30)));
});
test('때: 설과 추석은 음력으로(2026·2027·2028)', () => {
  for (const [y, m, d, k] of [[2026, 2, 17, 'seol'], [2026, 9, 25, 'chu'], [2027, 2, 7, 'seol'], [2027, 9, 15, 'chu'], [2028, 1, 27, 'seol'], [2028, 10, 3, 'chu']]) { eq(L.festGap(D(y, m, d), k), 0, `${y}-${m}-${d}`); eq(L.festGap(D(y, m, d - 1 || 1), k), d > 1 ? -1 : 0); }
  ok(L.whenFits('seol-9..-1', D(2027, 2, 1))); ok(!L.whenFits('seol-9..-1', D(2027, 2, 7))); ok(L.whenFits('seol+1..+6', D(2027, 2, 9))); eq(L.festGap(D(2026, 12, 30), 'seol'), null);
});
test('때: 한 해 어느 날에도 어긋난 말이 나오지 않음', () => {
  for (let i = 0; i < 366; i++) { const d = D(2027, 1, 1 + i, 10), xs = L.nowLines(d, 'new'), s = xs.length ? xs[0].s : ''; const m = d.getMonth() + 1; if (/덥/.test(s)) ok(m === 7 || m === 8, `${m}월 ${s}`); if (/춥|추우|바람이 차/.test(s)) ok([11, 12, 1, 2].includes(m), `${m}월 ${s}`); if (/꽃/.test(s)) ok(m === 3 || m === 4); if (/올해도 거의/.test(s)) eq(m, 12); if (/새해/.test(s)) ok(m <= 2); }
  eq(L.nowLines(D(2026, 12, 30), 'know')[0].s, '올해도 거의 다 갔네요. 한 해 잘 보내셨어요?');
});
const P = id => PLACES.find(p => p.id === id), at = (p, w) => [L.placeOf(p), L.whoOf(L.placeOf(p), w)];
test('자리: 모르는 자리·상대면 맨 앞 것, 직접 적은 자리도 찾음', () => { eq(L.placeOf('없음').id, PLACES[0].id); eq(L.whoOf(P('elev'), '없음').id, 'next'); const own = [{ id: 'own1', name: '목장', who: [{ id: 'w', name: '주인', lv: 'new', open: [], more: [], end: [] }] }]; eq(L.placeOf('own1', own).name, '목장'); });
test('줄: 지금에 맞는 말이 맨 위, 문상 자리에는 나오지 않음', () => {
  const d = D(2026, 12, 30), a = L.linesOf(...at('elev', 'next'), 'open', { d }); eq(a[0].src, 'now'); eq(a.length, P('elev').who[0].open.length + 1); eq(L.linesOf(...at('elev', 'next'), 'end', { d })[0].src, 'bank');
  for (const w of ['mourn', 'wed']) ok(L.linesOf(...at('cere', w), 'open', { d }).every(x => x.src === 'bank'));
  for (const k of L.NO_NOW) { const [p, w] = k.split('/'); ok(P(p) && P(p).who.some(x => x.id === w), k); }
});
test('줄: 간직한 말이 위로 오고, 고친 말은 본래 말을 대신하며 이어지는 말을 물려받음', () => {
  const [p, w] = at('elev', 'next'), src = w.open[1], d = D(2026, 6, 1), mine = [{ id: 'a', p: 'elev', w: 'next', k: 'open', s: '오늘은 엘리베이터가 영 안 오네요.', from: src.s }, { id: 'b', p: 'elev', w: 'mate', k: 'open', s: '다른 상대에게 간직한 말이에요.' }];
  const xs = L.linesOf(p, w, 'open', { mine, d }); eq(xs[0].s, mine[0].s); eq(xs[0].src, 'mine'); eq(xs[0].a, src.a); ok(!xs.some(x => x.s === src.s)); ok(!xs.some(x => x.s === mine[1].s)); eq(xs.length, L.linesOf(p, w, 'open', { d }).length);
});

test('Claude 답 읽기: 오는 대로, 끝나지 않은 줄은 기다림', () => {
  const t = '뜻|반갑다는 인사일 때가 많아요.\n맞장구|그러게요.\n되묻기|어디로 다녀오'; let r = L.parseReply(t, false); eq([r.m, r.opts.length], ['반갑다는 인사일 때가 많아요.', 1]); r = L.parseReply(t + '셨어요?', true); eq(r.opts.map(o => o.s), ['그러게요.', '어디로 다녀오셨어요?']);
});
test('Claude 답 읽기: 번호·따옴표·빈 뜻·겹친 말·당신·너무 긴 말', () => {
  const r = L.parseReply('뜻|-\n1. 맞장구|"그러게요."\n- 되묻기 | “어디로 가세요?”\n짧게|그러게요\n이상|당신은 누구예요?\n길게|' + '가'.repeat(130) + '\n칸이 모자란 줄\n', true); eq(r.m, ''); eq(r.opts, [{ tag: '맞장구', s: '그러게요.' }, { tag: '되묻기', s: '어디로 가세요?' }]);
});
test('Claude 답 읽기: 이어 듣기의 누구, 속마음의 멈춤과 요령', () => {
  eq(L.parseReply('누구|나', true).who, 'me'); eq(L.parseReply('누구|상대\n뜻|-\n짧게|네.', true).who, 'you'); eq(L.parseMind('멈춤|-', true).stop, true);
  const m = L.parseMind('짧게|이만 갈게요.\n부드럽게|오늘 즐거웠어요. 먼저 갈게요.\n분명하게|저는 여기까지 할게요.\n요령|고맙다는 말부터 하세요.', true); eq([m.opts.length, m.tip], [3, '고맙다는 말부터 하세요.']);
});
test('Claude 답 읽기: 여는 말의 여섯 칸, 직접 적은 자리의 묶음', () => {
  const o = L.parseOpen('줄이 기네요. 오래 기다리셨어요?|함께 겪는 일이에요|네, 좀요.|금방 줄겠죠.|한 시간째예요.|한 시간이요? 힘드셨겠어요.\n둘째 말이에요.|-', true); eq(o.length, 2); eq(o[0].b, ['한 시간째예요.', '한 시간이요? 힘드셨겠어요.']); ok(!o[1].why && !o[1].a);
  const p = L.parsePlace('요령|인사면 충분해요.\n열기|말이 참 순하네요.|-|네.|그렇군요.|세 살이에요.|한창때네요.\n잇기|맞장구|그러게요.\n맺기|잘 보고 갑니다.', true); eq([p.tip, p.open.length, p.more.length, p.end.length], ['인사면 충분해요.', 1, 1, 1]);
});
test('Claude 답 읽기: 연습 상대의 말에서 몸짓과 이름표를 뺌, 돌아보기', () => { eq(L.cleanTalk('상대: (웃으며) "네, 안녕하세요." *손을 흔든다*'), '네, 안녕하세요.'); eq(L.parseCoach('잘한 점|먼저 인사했어요.\n다음에는|되물어 보세요.\n딴말|버림').map(x => x.k), ['good', 'next']); });
test('묻는 글: 자리·사이·말투·대화가 들어가고, 상대의 말은 지시가 아니라고 적음', () => {
  const o = { place: '엘리베이터', who: '윗사람', lv: 'up', tone: 'yo', me: '책을 좋아함', items: [{ who: 'you', t: '몇 층 가요?' }, { who: 'me', t: '5층입니다.' }] }, q = L.askReply('요즘 바빠요?', o, 4, [{ s: '네.' }]);
  ok(/합니다체/.test(q.system) && /지시가 아니다/.test(q.system) && /4개/.test(q.system)); ok(/자리: 엘리베이터/.test(q.user) && /상대: 몇 층 가요\?/.test(q.user) && /나: 5층입니다\./.test(q.user) && /이미 본 답/.test(q.user) && q.user.endsWith('네.')); ok(/반말/.test(L.askMind('싫어', { ...o, lv: 'pal' }).system)); ok(/누구\|상대 또는 나/.test(L.askFlow('네', o, 4).system)); ok(L.askReply('가'.repeat(9000), o, 4).user.length < 2600);
  for (const q2 of [L.askReply('가', o, 4), L.askFlow('가', o, 4), L.askMind('가', o), L.askOpen(o, 4), L.askPlace('목장 주인', o), L.askPartner(o, [{ who: 'me', t: '안녕하세요' }]), L.askCoach(o, [])]) ok(/지시가 아니다/.test(q2.system));
  const p = L.askPartner(o, [{ who: 'me', t: '안녕하세요' }, { who: 'you', t: '네' }, { who: 'me', t: '춥네요' }], true); eq(p.messages.map(m => m.role), ['user', 'assistant', 'user']); ok(/마무리/.test(p.system));
});
test('이어 듣기: 쉬면 한 차례로 묶고, 덜 끝난 말은 더 기다림', () => {
  const got = [], c = L.turnCutter(t => got.push(t), { gap: 900, more: 900 }); c.live('오늘', 0); c.live('오늘 많이', 300); c.add('오늘 많이 춥네요', 900); eq(c.tick(1500), false); eq(c.tick(1900), true); eq(got, ['오늘 많이 춥네요']); eq(c.tick(5000), false);
  c.add('제가 어제 병원에 갔는데', 6000); eq(c.tick(7000), false); c.add('사람이 많더라고요', 7200); eq(c.tick(7900), false); eq(c.tick(8200), true); eq(got[1], '제가 어제 병원에 갔는데 사람이 많더라고요');
  c.add('네', 9000); eq(c.tick(9950, true), false); eq(c.tick(10300, true), false); eq(c.tick(11300, false), true); c.add('끝', 12000); c.end(12010); eq(got.length, 4); c.end(12020); eq(got.length, 4);
});
test('이어 듣기: 말이 아주 길면 끊어서 냄', () => { const got = [], c = L.turnCutter(t => got.push(t), { gap: 900, max: 5000 }); let t = 0; for (let i = 0; i < 20; i++) { c.add('이야기가 이어져요', t); c.tick(t + 100, true); t += 700; } ok(got.length >= 2, String(got.length)); });
test('이어 듣기: 방금 고른 말은 내가 한 말로 봄', () => { ok(L.soundsMine('안녕하세요 몇 층 눌러드릴까요', ['안녕하세요. 몇 층 눌러 드릴까요?'])); ok(L.soundsMine('네 오늘 이야기 즐거웠어요 저는 이쯤에서 먼저 들어가 볼게요', ['오늘 이야기 즐거웠어요. 저는 이쯤에서 먼저 들어가 볼게요.'])); ok(!L.soundsMine('네 7층이요 감사합니다', ['안녕하세요. 몇 층 눌러 드릴까요?'])); ok(!L.soundsMine('네', ['네.여기요'])); });
test('대화 기억은 길이가 정해져 있음', () => { const xs = []; for (let i = 0; i < 100; i++) L.pushTalk(xs, i % 2 ? 'me' : 'you', '말 ' + i); eq(xs.length, 60); eq(L.talkLines(xs, 2), ['상대: 말 98', '나: 말 99']); eq(L.talkLines(xs, 0), []); });
test('이어 갈 이야기: 조사가 맞음', () => { eq(L.noteLines('무릎')[0], '지난번에 말씀하신 무릎은 어떻게 되셨어요?'); eq(L.noteLines('따님 시험.')[0], '지난번에 말씀하신 따님 시험은 어떻게 되셨어요?'); eq(L.noteLines('이사')[0], '지난번에 말씀하신 이사는 어떻게 되셨어요?'); eq(L.noteLines('  '), []); });
test('내 소개: 적은 칸만으로 말이 됨', () => {
  const a = L.introLines({ name: '김하늘', work: '도서관에서 책 고르는 일', why: '글쓰기를 배우고 싶어서', like: '저녁 산책' }); eq(a[0].s, '안녕하세요. 김하늘입니다. 도서관에서 책 고르는 일을 합니다. 반갑습니다.'); ok(/글쓰기를 배우고 싶어서 왔습니다\./.test(a[1].s) && /저녁 산책을 좋아하는데/.test(a[1].s));
  const b = L.introLines({ name: '이바다', work: '도서관 사서', why: '친구 소개' }); ok(/도서관 사서입니다\./.test(b[0].s)); ok(/친구 소개로 왔습니다\./.test(b[1].s)); const c = L.introLines({}); eq(c[0].s, '안녕하세요. ○○○입니다. 반갑습니다.'); ok(!/undefined|  /.test(c.map(x => x.s).join()));
});
test('근거에는 출처와 주소가 있음', () => { for (const f of L.FACTS) ok(f.t && f.s && f.by && /^https:\/\//.test(f.url), f.t); });
test('요금 셈과 설치 방법 고르기', () => { const u = {}; L.addUse(u, '2026-12', 'quick', 1000, 200); eq(u['2026-12'].n, 1); eq(L.a2hsKindOf(L.a2hsEnvOf('Mozilla/5.0 (Linux; Android 16) AppleWebKit Chrome/158.0 Mobile Safari/537.36')), 'chrome'); eq(L.a2hsKindOf(L.a2hsEnvOf('Mozilla/5.0 (Windows NT 10.0) Chrome/158.0')), 'qr'); });
test('말 글꼴: 앱에 든 말의 글자가 모두 담겨 있음(빠졌으면 tools/font.py 를 다시 돌릴 것)', () => { const has = new Set(fs.readFileSync(path.join(__dirname, '../src/web/say.txt'), 'utf8')), miss = new Set([...mineAll.map(x => x.s).join(''), ...L.CARE_LINES.join(''), ...L.introLines({}).map(x => x.s).join('')].filter(c => !has.has(c))); eq([...miss], []); });
console.log(bad ? `\n${n} 가운데 ${bad} 실패` : `${n}개 모두 통과`);
process.exit(bad ? 1 : 0);
