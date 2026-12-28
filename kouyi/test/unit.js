// 핵심 코드 시험: node test/unit.js [이름의 일부] — 글 다듬기·발음·답 읽기·수·흔한 말 사전·답 보기·예시 문구·내 우리말 바꾸기·묻는 글·귀 기울이기·대화·요금·앱 설치
const assert = require('assert'), fs = require('fs'), path = require('path');
const load = require('./load'), C = load({});
let fails = 0, n = 0;
const only = process.argv[2] || '';
const t = (name, fn) => { if (only && !name.includes(only)) return; n++; try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e.message || String(e)).split('\n').slice(0, 60).join(' | ')); } };
const plain = x => JSON.parse(JSON.stringify(x));   // vm 안에서 만든 것은 견주기 전에 옮겨 담는다
const eq = (a, b, m) => assert.deepStrictEqual(plain(a), b, m);
const J = o => JSON.stringify(o);
const rows = (f, keys) => fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => { const x = l.split('|'); return Object.fromEntries(keys.map((k, i) => [k, x[i] || ''])); });
const SAID = rows('said.txt', ['kind', 'sit', 'zh', 'say', 'ko']), PHR = rows('phrases.txt', ['sit', 'zh', 'ko']), TRIP = rows('trip.txt', ['sit', 'zh', 'ko']), FRESH = rows('fresh.txt', ['sit', 'zh', 'ko']), MINE = rows('mine.txt', ['sit', 'ko', 'zh']);
const wrong = (list, f) => list.filter(([a, b]) => J(f(a)) !== J(b)).map(([a, b]) => `${a} → ${J(f(a))}(바람 ${J(b)})`);
const heard = zh => C.cleanZh(C.digitsZh(C.tightZh(zh)));
const told = (zh, sit) => { const h = C.phrasesOf(heard(zh), sit); return h ? h.ko : ''; };
// 준비해 둔 내 말 모두(답 보기·한마디·안내·예시 문구·내 우리말에 맞추는 문장)
const B = C.BANKS(), GROUPS = [...B.all, ...B.trip, ...B.horse].map(b => [b.id, b.r]).concat(Object.entries(B.type));
const READY = [...GROUPS.flatMap(([, r]) => r), ...C.QUICK, C.INTRO.flow, C.INTRO.turn, ...C.SITS.flatMap(s => C.linesOf(s.id).flatMap(g => g.list))];

// ── 글 다듬기
t('중국어 다듬기: 부호 없는 글에 문장 끝 부호를 넣고, 낱말 사이 빈칸을 없애고, 도중에 끊은 글은 그대로 둔다', () => {
  eq(wrong([['请问您预订了吗', '请问您预订了吗？'], ['今天天气不错', '今天天气不错。'], ['谢谢。', '谢谢。'], ['LINE Pay 可以用吗', 'LINE Pay可以用吗？'], ['您今天打算去哪些地方转转', '您今天打算去哪些地方转转？'], ['', '']], s => C.cleanZh(s)), []);
  assert.strictEqual(C.cleanZh('现在在坡道上', true), '现在在坡道上'); assert.strictEqual(C.tightZh('今天， 很 热 呢'), '今天，很热呢'); assert.strictEqual(C.tightZh('iPhone 15 多少钱'), 'iPhone 15多少钱');
  assert.strictEqual(C.dropHum('嗯，这个多少钱'), '这个多少钱'); assert.strictEqual(C.dotZh('今天的天气', true), '今天的天气，', '말하는 중에 끊은 글은 쉼표로. 줄임표(…)는 ‘아직 말하는 중’이라는 표시라 쓰지 않는다');
});
t('물음인지: 吗·什么·几·还是·没有·啥, 정반 물음. 什么 이 들어도 묻지 않는 말(没什么·随便看看·谁都可以)은 아니다', () => {
  for (const s of ['您住哪儿', '您贵姓', '可以吗。', '什么时候走？', '微信还是支付宝', '您在不在', '有没有', '多少钱', '几位', '这个怎么样', '您要不要袋子', '要多辣', '吃点儿啥', '价格如何', '要几碗米饭']) assert(C.isAsk(s), s);
  for (const s of ['没什么', '随便看看', '好吧', '我还是觉得贵', '现在不在', '谁都可以', '差不多', '谢谢', '马很健康', '行吧', '这边请']) assert(!C.isAsk(s), s);
});
t('글 견주기: 부호·빈칸·您과 你만 다르면 같은 말, 숫자는 자릿점과 소수점을 가린다', () => { assert(!C.zhDiffer('是的，没错。', '是的 没错')); assert(!C.zhDiffer('3,200万元', '3200万元')); assert(!C.zhDiffer('您好', '你好')); assert(C.zhDiffer('33.8秒', '338秒')); assert(C.zhDiffer('种公马', '中公马')); });
t('말의 길이: 부호는 빼고 센다', () => { assert.strictEqual(C.sizeZh('是的，没错。'), 4); assert.strictEqual(C.sizeZh(''), 0); });
t('숫자 도드라지게: 글을 잃지 않고 숫자·금액·시각을 가려낸다', () => {
  const nums = s => C.numSegs(s).filter(x => x.n).map(x => x.t);
  for (const s of ['起拍价2000万元，3点30分开始', '3,200만 위안인데 오후 3시 30분까지 2번에', '숫자가 없어요', '1', '']) assert.strictEqual(C.numSegs(s).map(x => x.t).join(''), s);
  eq(nums('起拍价2000万元，3点30分开始'), ['2000万元', '3点30分']); eq(nums('3,200만 위안이에요. 오후 3시 30분, 2박이요.'), ['3,200만 위안', '3시 30분', '2박']); eq(nums('숫자가 없어요'), []);
});

// ── 발음
t('발음(한글): 성조 바뀜·가벼운 소리·얼화, 여러 소리로 읽는 글자, 수와 글자', () => {
  eq(wrong([['请再说一遍。', '칭 짜이슈어 이삐엔'], ['银行', '인항'], ['行李', '싱리'], ['重新', '충씬'], ['重量', '쭝량'], ['长大了', '쟝따러'], ['我住1208号房', '워 쭈 야오얼링빠 하오 팡'], ['T3航站楼', '티 싼 항쨘로우'], ['X光片', '엑스 꽝피엔'], ['我还没决定。', '워 하이메이 쥐에띵'], ['谢谢您', '씨에씨에 닌'], ['大概要多久', '따까이 야오 뚜어지우'], ['会一点儿', '후이 이디얼'], ['这个多少钱？', '쩌거 뚜어샤오치엔?']], s => C.readZh(s, 'ko')), []);
});
t('발음(병음): 一·不 의 성조 바뀜, 나누는 자리', () => {
  eq(wrong([['一百二十块', 'yìbǎi\'èrshí kuài'], ['不要香菜', 'búyào xiāngcài'], ['您有3C标志吗', 'nín yǒu sān C biāozhìma'], ['G79次', 'G qīshíjiǔ cì'], ['我是从首尔来的', 'wǒ shì cóng shǒu\'ěr láide']], s => C.readZh(s, 'py')), []);
});
t(`발음: 준비해 둔 말 ${READY.length}개 모두에 우리말 발음이 있고, 한자나 숫자가 남지 않는다`, () => {
  const bad = []; for (const o of READY) { const k = C.readZh(o.zh, 'ko'), y = C.readZh(o.zh, 'py'); if (!C.hasHangul(k) || C.hasZh(k) || /\d/.test(k)) bad.push(o.zh + ' → ' + k); if (C.hasZh(y) || C.hasHangul(y) || /\d/.test(y) || !/[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(y)) bad.push(o.zh + ' → ' + y); } eq(bad, []);
  assert(READY.length > 1100, String(READY.length));
});
t('땅과 사람 이름: 우리말 이름은 외래어 표기법대로(베이징·상하이·시안)', () => { eq(wrong([['北京', '베이징'], ['上海', '상하이'], ['西安', '시안'], ['广州', '광저우'], ['成都', '청두'], ['首尔', '서울'], ['香港', '홍콩'], ['济州岛', '제주도'], ['没有这个地方', null]], s => C.placeKo(s, () => null) || null), []); eq(wrong([['张伟', '장웨이'], ['杭州', '항저우'], ['青岛', '칭다오']], s => C.stdKo(s)), []); });

// ── Claude 답 읽기
const FULL = [J({ ko: '예약하셨나요?' }), J({ zh: '您预约了吗？' }), J({ tag: '예약함', zh: '对，我预约了。', ko: '네, 예약했어요.' }), J({ tag: '안 함', zh: '没有，还没预约。', ko: '아니요, 아직 안 했어요.' })].join('\n');
t('답 읽기: 줄마다 하나씩', () => eq(C.parseTurn(FULL, 4), { ko: '예약하셨나요?', koDone: true, zh: '您预约了吗？', opts: [{ tag: '예약함', zh: '对，我预约了。', ko: '네, 예약했어요.' }, { tag: '안 함', zh: '没有，还没预约。', ko: '아니요, 아직 안 했어요.' }] }));
t('답 읽기: 오는 도중 아무 데서 끊겨도 틀린 글을 보여 주지 않고, 답 보기는 앞에서부터 늘기만 한다', () => {
  let last = [], ko = '';
  for (let i = 0; i <= FULL.length; i++) {
    const p = C.parseTurn(FULL.slice(0, i), 4);
    assert('예약하셨나요?'.startsWith(p.ko), p.ko); assert(p.ko.length >= ko.length); ko = p.ko;
    assert(!p.zh || p.zh === '您预约了吗？', p.zh); assert(p.opts.length >= last.length); eq(p.opts.slice(0, last.length), last); last = plain(p.opts);
    if (p.koDone) assert.strictEqual(p.ko, '예약하셨나요?');
  }
  assert.strictEqual(last.length, 2);
});
t('답 읽기: 배열·``` ·한 덩어리로 줘도, 군더더기가 붙어도', () => {
  const o = [{ ko: '네?' }, { zh: '啊？' }, { tag: '네', zh: '好的。', ko: '네.' }];
  for (const s of ['```json\n' + o.map(J).join('\n') + '\n```', J(o), J({ ko: '네?', zh: '啊？', replies: [o[2]] }), 'Here you go:\n' + o.map(J).join('\n\n') + '\nDone.', o.map(x => JSON.stringify(x, null, 2)).join(',\n')]) { const p = C.parseTurn(s, 4); assert.strictEqual(p.ko, '네?', s); assert.strictEqual(p.zh, '啊？', s); eq(p.opts, [{ tag: '네', zh: '好的。', ko: '네.' }]); }
});
t('답 읽기: 따옴표·중괄호가 든 문장', () => { const p = C.parseTurn([J({ ko: '그는 "좋아요}"라고 했어요.' }), J({ zh: '他说"好{的}"。' }), J({ tag: '네', zh: '我说的是"对{吗}"。', ko: '"맞나요"라고 했어요.' })].join('\n'), 4); assert.strictEqual(p.ko, '그는 "좋아요}"라고 했어요.'); assert.strictEqual(p.opts.length, 1); });
t('답 보기 거르기: 겹침·이미 보여 준 것·중국어 자리에 우리말·빈 것은 뺀다', () => {
  eq(C.uniqOpts([{ tag: 'a', zh: '好的。', ko: '네.' }, { tag: 'b', zh: '好的', ko: '응.' }, { tag: 'c', zh: '네', ko: '네.' }, { tag: 'd', zh: '不用。', ko: '' }, null, { zh: '可能吧。', ko: '글쎄요.' }, { tag: 'e', zh: '当然。', ko: '그럼요.' }], 5, [{ zh: '当然' }]).map(o => o.zh), ['好的。', '可能吧。']);
  assert.strictEqual(C.uniqOpts([1, 2, 3, 4].map(i => ({ tag: '', zh: `号码是${i}。`, ko: '번호 ' + i })), 2).length, 2);
});
t('번역만 받은 글: 따옴표·머리말을 떼고, 바랐던 말이 아니면 버린다', () => {
  assert.strictEqual(C.plainKo('번역: "예약하셨나요?"'), '예약하셨나요?'); assert.strictEqual(C.plainKo('```\n네,\n 맞아요\n```'), '네, 맞아요'); assert.strictEqual(C.plainKo('您预约了吗'), '');
  assert.strictEqual(C.plainZh1('“我明天去。”'), '我明天去。'); assert.strictEqual(C.plainZh1('내일 가요'), ''); assert.strictEqual(C.plainZh1('?'), '', '말이 안 되는 소리에 온 물음표는 소리 내지 않는다');
});
t('계속 듣기의 답 읽기: ‘번호|우리말’을 오는 대로 토막에 놓고, 어디서 끊겨도 틀린 자리에 놓지 않는다', () => {
  const at = (x, k) => plain(C.parseLive(x, k)), full = '1|맑은 곳이 많아요.\n2|저녁부터 비가 와요.\n3|60', want = { 1: '맑은 곳이 많아요.', 2: '저녁부터 비가 와요.', 3: '60' };
  eq(at(full, 3), [{ n: 1, ko: '맑은 곳이 많아요.', done: true }, { n: 2, ko: '저녁부터 비가 와요.', done: true }, { n: 3, ko: '60', done: false }]);
  for (let i = 0; i <= full.length; i++) for (const x of at(full.slice(0, i), 3)) { assert(want[x.n].startsWith(x.ko), `${i} ${x.n} ${x.ko}`); if (x.done) assert.strictEqual(x.ko, want[x.n]); }
  eq(at('```\n1. "좋아요."\n2) 네\n```', 2).map(x => [x.n, x.ko]), [[1, '좋아요.'], [2, '네']]); eq(at('그래서 기다릴게요.', 1).map(x => x.ko), ['그래서 기다릴게요.']); eq(at('1|첫째.\n7|엉뚱한 줄.\n2|둘째.', 2).map(x => x.ko), ['첫째.', '둘째.']);
});

// ── 수
const DIGITS = fs.readFileSync(path.join(__dirname, 'nums.txt'), 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split('|'));
t(`수를 숫자로(${DIGITS.length}문장): 块·毛, 两点半, 打八五折, 幺三八, 百分之三点五. 두 번 돌려도 같다`, () => { eq(DIGITS.filter(([a, b]) => C.digitsZh(a) !== b).map(([a, b]) => `${a} → ${C.digitsZh(a)}(바람 ${b})`), []); for (const [, b] of DIGITS) assert.strictEqual(C.digitsZh(b), b, b); assert(DIGITS.length > 90); });
const CHIP = [['一共三十六块五。', ['36.5위안']], ['打八折。', ['20% 할인']], ['打八五折。', ['15% 할인']], ['两点半开始。', ['2시 30분']], ['下午三点一刻。', ['오후 3시 15분']], ['两斤。', ['2근(1kg)']], ['登机口改到二十三号了。', ['23번']], ['二十三号登机口。', ['23번 탑승구']], ['请到三号检票口。', ['3번 개찰구']], ['住三天两晚。', ['2박 3일']], ['配种费是八万块。', ['8만 위안']], ['起拍价一百二十万。', ['120만']], ['体温三十八度五。', ['38.5도']], ['今天天气不错。', []], ['请等一下。', []]];
t(`수 칩(${CHIP.length}문장): 번역을 거치지 않고 들린 중국어에서 바로 뽑는다`, () => eq(CHIP.filter(([a, b]) => J(C.numChips(C.digitsZh(a)).map(x => x.ko)) !== J(b)).map(([a, b]) => `${a} → ${J(C.numChips(C.digitsZh(a)).map(x => x.ko))}(바람 ${J(b)})`), []));
t('수 칩: 번역의 수와 다르면 알리고, 다르게 적었을 뿐 같은 수면 알리지 않는다', () => {
  const bad = (zh, ko) => C.checkNums(C.digitsZh(zh), ko).filter(x => x.bad).map(x => x.ko);
  eq(bad('登机口是二十三号，十点四十分登机。', '탑승구는 23번이고 10시에 탑승합니다.'), ['10시 40분']); eq(bad('三千二百万元。', '320만 위안이에요.'), ['3,200만 위안']); eq(bad('三千二百万元。', '3천2백만 위안이에요.'), []); eq(bad('打八折。', '80% 할인합니다.'), ['20% 할인']); eq(bad('打八折。', '20% 할인합니다.'), []);
  for (const [zh, ko] of [['三个人。', '세 명이에요.'], ['六点半。', '여섯 시 반이에요.'], ['下午三点。', '15시예요.'], ['两个星期。', '14일이에요.'], ['一亿两千万元。', '1억 2천만 위안이에요.'], ['半个小时。', '30분이에요.']]) eq(bad(zh, ko), [], `${zh} ${ko}`);
  eq(bad('三个人。', ''), [], '번역이 아직 없으면 견주지 않는다'); eq([...SAID, ...TRIP, ...FRESH].filter(r => r.ko && bad(r.zh, r.ko).length).map(r => `${r.zh} / ${r.ko} ${bad(r.zh, r.ko)}`), []);
});

// ── 흔한 말 사전
t(`흔한 말 사전: ${PHR.length}문장이 하나씩 읽고 굳힌 우리말 그대로 나온다`, () => { assert(PHR.length > 450); eq(PHR.filter(r => told(r.zh, r.sit) !== r.ko).map(r => `${r.sit} ${r.zh} → ${told(r.zh, r.sit)}(바람 ${r.ko})`), []); });
t('흔한 말 사전: 처음 써 본 여행·말 이야기 90문장과 80문장이 거의 모두 사전에 있다(새 말을 넣다가 있던 것을 잃지 않게)', () => { const miss = l => l.filter(r => !told(r.zh, r.sit)).map(r => r.zh); eq(miss(TRIP), []); assert(miss(FRESH).length <= 2, J(miss(FRESH))); assert(miss(SAID.filter(r => r.kind !== 'plain')).length <= 32, String(miss(SAID.filter(r => r.kind !== 'plain')).length)); });
t('흔한 말 사전: 중국어에 있는 수가 우리말에서 빠지거나 바뀌지 않는다', () => eq([...PHR, ...TRIP, ...FRESH, ...SAID].map(r => [r.zh, told(r.zh, r.sit)]).filter(([zh, ko]) => ko && C.checkNums(C.digitsZh(zh), ko).some(x => x.bad)).map(x => x.join(' / ')), []));
t('흔한 말 사전: 갈래마다 우리말이 있고(없으면 그 말은 못 옮긴다), 우리말에 중국어가 섞이지 않는다', () => {
  const dead = []; let k = 0;
  const alts = s => { const out = []; let d = 0, cur = ''; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '\\') { cur += c + s[++i]; continue; } if (c === '[' || c === '(') d++; if (c === ']' || c === ')') d--; if (c === '|' && !d) { out.push(cur); cur = ''; } else cur += c; } return out.concat(cur); };
  const open = g => alts(g).flatMap(a => { const m = /\(\?:/.exec(a); if (m) { let d = 0, e = m.index; for (; e < a.length; e++) { if (a[e] === '(') d++; if (a[e] === ')' && !--d) break; } const q = a[e + 1] === '?', rest = a.slice(e + 1 + (q ? 1 : 0)); return open(a.slice(m.index + 3, e)).concat(q ? [''] : []).flatMap(x => open(a.slice(0, m.index) + x + rest)); } const q = /(.)\?/.exec(a); if (q) return [a.slice(0, q.index) + a.slice(q.index + 2), a.slice(0, q.index) + q[1] + a.slice(q.index + 2)].flatMap(open); const c = /\[([^\]^]+)\]/.exec(a); return c ? [...c[1]].flatMap(x => open(a.slice(0, c.index) + x + a.slice(c.index + c[0].length))) : [a]; });
  for (const p of C.ALL_PHRASES()) {
    assert(C.hasHangul(p.ko), p.src); assert(!C.hasZh(p.ko), p.ko);
    const body = C.patKey(p.src), st = [], g = {}; let no = 0;
    for (let i = 0; i < body.length; i++) { const c = body[i]; if (c === '\\') { i++; continue; } if (c === '{' && /^\{[NTOPSMULX]\}/.test(body.slice(i))) { no++; i += 2; continue; } if (c === '[') { i = body.indexOf(']', i); continue; } if (c === '(') { const cap = !body.startsWith('(?', i); st.push({ i, cap, no: cap ? ++no : 0 }); } else if (c === ')') { const o = st.pop(); if (o.cap) g[o.no] = body.slice(o.i + 1, i); } }
    for (const u of new Set((p.ko.match(/\$(\d)/g) || []).map(x => +x[1]))) if (!p.type[u] && g[u]) for (const a of new Set(open(g[u]))) { if (!a || /[\\.{]/.test(a)) continue; k++; const v = C.phVal(a, undefined); if (v === null || v === undefined || C.hasZh(v)) dead.push(`${a} ← ${p.ko}`); }
  }
  eq(dead, []); assert(k > 700, String(k)); for (const r of [...PHR, ...TRIP, ...FRESH, ...SAID]) assert(!C.hasZh(told(r.zh, r.sit)), r.zh);
});
t('흔한 말 사전: 물음과 말이 어긋나면 옮기지 않는다(묻는 말을 “…입니다”로, 알리는 말을 “…인가요?”로 옮기지 않게)', () => {
  const bad = []; for (const r of [...PHR, ...TRIP, ...FRESH, ...SAID]) { const ko = told(r.zh, r.sit); if (!ko) continue; const z = heard(r.zh), last = z.split(/(?<=[。！？])/).filter(Boolean).pop(), lastKo = ko.split(/(?<=[.!?])\s*/).filter(Boolean).pop(); if (!C.isAsk(last) && /\?$/.test(lastKo) && !/(?:주시겠어요|주실래요|주시겠습니까|드릴까요|할까요|실까요|시겠어요)\?$/.test(lastKo)) { const h = C.phrasesOf(z, r.sit); if (h && !/(?:呢|吧|了没)[。？！]?$/.test(last)) bad.push(`${z} → ${ko}`); } } assert(bad.length <= 12, bad.join('\n'));
  for (const [zh, sit, no] of [['怀孕了', 'health', /\?/], ['可以扫码点单吗', 'food', /됩니다\.$/], ['我没有预约', 'health', /하셨/], ['没有受伤', 'help', /\?/]]) assert(!no.test(told(zh, sit)), `${zh} → ${told(zh, sit)}`);
});
const EXACT = [
  ['help', '地震了，快出去！', /밖으로|나가/], ['stud', '练马师不在', /없|안 계/], ['rail', '下一站下车', /다음 역에서/], ['hotel', '不含早餐', /아침.*않/], ['air', '十分钟后起飞', /10분 뒤/], ['health', '饭后半小时吃', /식후 30분/], ['sight', '明天的票卖完了', /내일 표/], ['shop', '两块一碗', /2위안/],
  ['taxi', '前面堵车', /막혀|막힙니다|밀/], ['food', '这个菜很辣', /맵습니다/], ['food', '这个菜不辣', /안 맵|맵지 않/], ['hotel', '七点到十点', /7시.*10시/],
];
t(`흔한 말 사전: 비슷하지만 뜻이 다른 말을 뭉뚱그리지 않는다(${EXACT.length}문장)`, () => eq(EXACT.filter(([sit, zh, re]) => { const ko = told(zh, sit); return ko && !re.test(ko); }).map(([sit, zh]) => `${sit} ${zh} → ${told(zh, sit)}`), []));
t('흔한 말 사전: 짧은 토막은 토막일 때만. 쉼표로 이은 말을 붙여 읽지 않고, 때가 붙으면 시키는 말로 옮기지 않는다', () => {
  eq([['没有人，请坐。', '아무도 없어요. 앉으세요.'], ['好，吃吧。', '네, 알겠습니다. 많이 드세요.'], ['这里有点儿疼。', '여기가 아파요.'], ['明天休息。', '내일은 쉽니다.'], ['不好意思说错了。', '죄송합니다. 잘못 말했어요.'], ['还有五分钟。', '5분 남았어요.']].map(([z, k]) => [z, told(z, 'daily'), k]).filter(x => x[1] !== x[2]), []);
  for (const z of ['明天开门。', '明天关门。', '今天停车。', '明天来。']) assert(!/주세요|세요\.$/.test(told(z, 'daily')), `${z} → ${told(z, 'daily')}`);
  assert.strictEqual(told('疼吗？', 'spa'), '세기 괜찮으세요?'); assert.strictEqual(told('疼吗？', 'health'), '아프세요?'); assert.strictEqual(told('真的。', 'shop'), '정품입니다.'); assert.strictEqual(told('真的。', 'daily'), '정말이에요.');
});
t('흔한 말 사전: 아는 토막은 사전으로, 모르는 토막만 번역기로 보낸다', () => {
  const p = plain(C.phraseParts('谢谢，您的意思我明白了，请稍等一下。', 'shop')); assert(Array.isArray(p) && p.length >= 2, J(p)); assert(p.some(x => x.ko) && p.every(x => x.ko || C.hasZh(x.zh)), J(p));
  assert.strictEqual(C.phrasesOf('今天有一种很少见的鱼，要不要试试。', 'food') && 1, null);
});
t('흔한 말 사전: 갈래 이름은 모두 답 보기가 있다', () => { const none = [...new Set(C.ALL_PHRASES().map(p => p.kind).filter(Boolean))].filter(k => !C.bankById(k, 'daily') && !C.SITS.some(s => C.bankById(k, s.id)) && !C.QUIET_KIND.includes(k)); eq(none, []); });
t('땅 이름: 앱 번역기에 넣기 앞에 그 번역기가 아는 이름으로 바꾸고, 나온 우리말에서 제 이름과 토씨로 되돌린다', () => {
  const go = (zh, ko) => { const o = C.placeOut(zh); return [o.t, C.placeIn(ko, o.got)]; }, a = go('这趟车去虹桥。', '이 열차는 ' + (() => { const o = C.placeOut('这趟车去虹桥。'); return C.placeKo([...C.PLACE_ALL.keys()].find(k => o.t.includes(k) && o.t !== '这趟车去虹桥。') || '虹桥', () => null); })() + '로 갑니다.');
  assert(/훙차오로|훙차오역으로|훙차오로 갑니다/.test(a[1]), J(a)); assert(C.PLACE_ALL.size > 200, String(C.PLACE_ALL.size)); for (const [k, v] of C.PLACE_ALL) assert(C.hasHangul(v) && !C.hasZh(v), k + ' ' + v);
});
t('사전을 미리 풀어 두는 일: 잘게 나뉘어 있고, 다 한 뒤에는 첫 문장도 바로 나온다', () => { const jobs = C.phraseWarm(); assert(jobs.length >= 8, String(jobs.length)); for (const j of jobs) j(); const t0 = Date.now(); assert(C.phrasesOf('请问洗手间在哪儿？', 'food')); assert(Date.now() - t0 < 120, String(Date.now() - t0)); });

// ── 답 보기 은행·상황·예시 문구
const KIND = [
  ['purpose', '您来中国的目的是什么', 'entry'], ['cash', '您带现金了吗', 'entry'], ['scan', '请按一下指纹', 'entry'], ['name', '您贵姓', 'daily'], ['from', '您是哪里人', 'daily'], ['job', '您是做什么的', 'daily'], ['ate', '吃了吗', 'daily'], ['first', '第一次来中国吗', 'daily'], ['speakzh', '您会说中文吗', 'daily'], ['wechat', '加个微信吧', 'work'], ['card', '能给我一张名片吗', 'work'],
  ['party', '几位', 'food'], ['order', '您要点什么', 'food'], ['spicy', '要辣吗', 'food'], ['allergy', '有忌口吗', 'food'], ['pack', '打包吗', 'food'], ['bag', '要袋子吗', 'shop'], ['point', '有会员卡吗', 'shop'], ['receipt', '需要发票吗', 'shop'], ['whoscans', '您扫我还是我扫您', 'pay'], ['reserve', '您有预订吗', 'hotel'], ['stay', '住几晚', 'hotel'], ['highway', '走高速吗', 'taxi'], ['hurt', '哪里不舒服', 'health'], ['pressure', '力度可以吗', 'spa'],
  ['fee', '配种费是八万块', 'stud'], ['foaling', '预产期是三月十号', 'mare'], ['bid', '起拍价两千万', 'sale'], ['biddo', '您要出价吗', 'sale'], ['injury', '它因为屈腱炎休息了半年', 'rehab'], ['surgery', '建议做手术', 'vet'], ['race', '下一场跑草地一千六百米', 'track'], ['result', '得了第一名', 'track'],
];
t(`답 보기: 상대 말 ${KIND.length}가지에 알맞은 갈래의 답이 나온다`, () => {
  const bad = []; for (const [id, zh, sit] of KIND) { const x = C.bankById(id, sit); if (!x) { bad.push('없는 갈래 ' + id); continue; } const r = C.bankReplies(heard(zh), 4, sit).map(o => o.zh), own = x.r.map(o => o.zh); if (r.filter(z => own.includes(z)).length < Math.min(3, own.length)) bad.push(`${zh} → ${r.join(' / ')}(바람 ${id})`); } eq(bad, []);
});
t('답 보기: 어떤 말이 와도 빈손이 아니고, 정한 개수를 넘지 않는다', () => { for (const s of ['', '哈哈', '？？？', '您好吗', '打包吗', '배고파요']) for (const m of [3, 4, 5]) for (const sit of ['daily', 'food', 'stud']) { const r = C.bankReplies(s, m, sit); assert(r.length >= 3 && r.length <= m, `${s} ${m} ${r.length}`); } });
t('답 보기: 물음이 여럿이면 마지막 물음에 답한다', () => { const r = C.bankReplies('欢迎光临。几位？有忌口吗？', 4, 'food').map(o => o.tag); eq(r.slice(0, 2), plain(C.bankById('allergy', 'food').r.map(o => o.tag)).slice(0, 2)); });
t(`내가 할 말: ${GROUPS.length}갈래에 답이 셋 이상, 갈래 안에서 겹치지 않고, 짧고, 꼬리표가 여덟 글자를 넘지 않는다`, () => {
  assert(GROUPS.length > 200, String(GROUPS.length)); const ids = {}, bad = [];
  for (const [k, l] of Object.entries({ all: B.all, trip: B.trip, horse: B.horse })) for (const b of l) { if (ids[k + b.id]) bad.push('같은 이름의 갈래 ' + b.id); ids[k + b.id] = 1; }
  for (const [id, r] of GROUPS) { if (r.length < 2) bad.push(id + ' 답이 ' + r.length); if (C.uniqOpts(r, 20).length !== r.length) bad.push(id + ' 겹침'); for (const o of r) { if (!o.tag || [...o.tag].length > 8) bad.push(`${id} 꼬리표 ${o.tag}`); if (C.sizeZh(o.zh) > 26) bad.push(`${id} 길다 ${o.zh}`); if (!/[。？！]$/.test(o.zh)) bad.push(`${id} 부호 ${o.zh}`); if (!C.hasHangul(o.ko) || C.hasZh(o.ko) || !/[.?!]$/.test(o.ko)) bad.push(`${id} ${o.ko}`); } }
  eq(bad, []);
});
t('내가 할 말: 묻는 중국어는 묻는 우리말로, 아닌 것은 아닌 우리말로. 你 대신 您, 정한 용어(동모·산구·비복·시험 게이트가 아니라 반자매·자마·하퇴·주행심사)를 지킨다', () => {
  const bad = []; for (const o of READY) { const z = /[？]$/.test(o.zh), k = /\?$/.test(o.ko); if (z !== k && !/吧？|好吗？|可以吗？|行吗？|能.*吗？|吗？$/.test(o.zh)) bad.push(`${o.zh} | ${o.ko}`); if (!z && k) bad.push(`${o.zh} | ${o.ko}`); if (/你(?!们)/.test(o.zh)) bad.push('你: ' + o.zh); if (/산구|비복|동모|고령|키랜드|유전체 육종가|발주/.test(o.ko)) bad.push(o.ko); if (/[A-Za-z]{4,}/.test(o.zh)) bad.push(o.zh); } eq(bad, []);
});
t('내가 할 말: 번체자·일본 한자가 섞이지 않는다(간체만)', () => { const bad = [...new Set(READY.map(o => o.zh).join(''))].filter(c => /[個們國時會來說這過還進開關馬車東語買賣價錢醫藥飯點擔體檢驗檢氣電話機場單號樓層師傅歲張條雙鐵錄證護簽證請謝對嗎沒為從後裡裏間題學習發現變雞麵廳圖館廣備樣線選總續讓給問題]/.test(c) && !'传师傅条单张话场机签题给选续线让备图验体间问'.includes(c)); eq(bad.filter(c => '個們國時會來說這過還進開關馬車東語買賣價錢醫藥飯點擔體檢氣電話機場單號樓層師歲張條雙鐵錄證護簽請謝對嗎沒為從後裡裏間題學習發現變雞麵廳圖館廣樣線選總續讓給問'.includes(c) && !'题现从'.includes(c)), []); });
t('경매장: 내 예산이나 상한을 스스로 말하는 답이 없고, 세금 포함인지 되묻는 답이 있다', () => { const r = B.horse.filter(b => ['bid', 'biddo', 'price', 'fee'].includes(b.id)).flatMap(b => b.r); assert(r.length > 8 && r.some(o => /税/.test(o.zh)), J(r.map(o => o.zh))); for (const o of [...r, ...C.linesOf('sale').flatMap(g => g.list)]) assert(!/(?:我的|我们的)?(?:预算|上限|最多)(?:是|出|到|能)?/.test(o.zh), o.zh); });
t('한마디·안내·상황·연습 문장', () => {
  assert(C.QUICK.length >= 8); eq(C.DOCK.map(x => C.QUICK.filter(q => q.tag === x).length), [1, 1, 1, 1]); for (const k of ['flow', 'turn']) { const x = C.INTRO[k]; assert(/翻译/.test(x.zh) && C.sizeZh(x.zh) <= 50 && C.hasHangul(x.ko), k); } assert(!/一句一句/.test(C.INTRO.flow.zh) && /一句一句/.test(C.INTRO.turn.zh), '계속 듣기에서는 한 문장씩 말해 달라고 하지 않는다');
  const ids = g => C.SITS.filter(s => s.g === g).map(s => s.id); eq(ids('life'), ['daily', 'air', 'entry', 'rail', 'taxi', 'hotel', 'food', 'shop', 'pay', 'sight', 'spa', 'health', 'help', 'work']); eq(ids('horse'), ['stud', 'mare', 'sale', 'train', 'track', 'rehab', 'vet', 'horse']); assert.strictEqual(C.sitOf('없음').id, 'daily');
  for (const s of C.SITS) { const d = C.drillOf(s.id); assert(s.en && s.ko && s.sub && C.SIT_GROUPS.some(([g]) => g === s.g), s.id); assert(d.length >= 3, s.id); for (const x of d) { assert.strictEqual(C.knownKo(x.zh), x.ko, x.zh); const h = C.phrasesOf(heard(x.zh), s.id); assert(h && h.ko, x.zh); assert(!C.checkNums(C.digitsZh(x.zh), x.ko).some(y => y.bad), x.zh); } }
  assert.strictEqual(C.knownKo('没有听过的话'), '');
});
t('예시 문구: 모든 상황에 묶음마다 여섯 문장, 겹치지 않고 짧으며, 묶음 이름이 휴대폰 한 줄에 든다', () => {
  let k = 0; const bad = [];
  for (const s of C.SITS) {
    const gs = C.linesOf(s.id), names = gs.map(g => g.name), z = new Set(), o = new Set(); assert(gs.length >= 3 && gs.length <= 5 && new Set(names).size === names.length && !names.includes('기본'), s.id);
    const w = [...names, '기본'].reduce((a, x) => a + [...x].reduce((b, c) => b + (/[가-힣]/.test(c) ? 15.5 : c === ' ' ? 4.5 : 9), 0) + 20, 0); if (w > 358) bad.push(`${s.id} 묶음 이름의 너비 ${Math.round(w)}`);
    for (const { name, list } of gs) { if (list.length !== 6) bad.push(`${s.id} ${name} ${list.length}`); for (const { zh, ko } of list) { k++; if (!/[。？！]$/.test(zh) || C.sizeZh(zh) > 20) bad.push('길거나 부호 없음: ' + zh); if (z.has(zh) || o.has(ko)) bad.push(`${s.id} 겹침 ${zh}`); z.add(zh); o.add(ko); if (C.checkNums(C.digitsZh(zh), ko).some(x => x.bad)) bad.push(`수가 다름: ${zh} | ${ko}`); } }
  }
  eq(bad, []); assert(k >= 500, String(k)); assert(/救|帮/.test(C.linesOf('help')[0].list[0].zh), C.linesOf('help')[0].list[0].zh); eq(C.linesOf('없음'), plain(C.linesOf('daily')));
});

// ── 내 우리말 → 중국어(이 기기에서)
const said = (ko, sit) => { const r = C.sayOf(ko, sit); return r.set ? r.set.zh : ''; };
const SAY = rows('say.txt', ['sit', 'ko', 'zh', 'back']);
t(`내 우리말을 중국어로: ${SAY.length}문장이 준비해 둔 말이나 틀로 바뀌고, 뜻으로 되읽어 주는 우리말도 굳힌 그대로`, () => { assert(SAY.length > 60, String(SAY.length)); eq(SAY.filter(r => { const x = C.sayOf(r.ko, r.sit); return !x.set || x.set.zh !== r.zh || x.set.ko !== r.back; }).map(r => { const x = C.sayOf(r.ko, r.sit); return `${r.sit} ${r.ko} → ${x.set ? x.set.zh + ' | ' + x.set.ko : '없음'}(바람 ${r.zh} | ${r.back})`; }), []); });
t('내 우리말을 중국어로: 수가 바뀌거나 빠지지 않는다', () => { for (const [ko, sit, re] of [['세 명이요', 'food', /三位|3位|三个/], ['두 시 반에 만나요', 'work', /两点半|2点半/], ['맥주 네 병 주세요', 'food', /四瓶|4瓶/], ['1208호실이에요', 'hotel', /1208/], ['오백 위안이요', 'shop', /五百|500/], ['사흘 묵어요', 'hotel', /三天|3天|三晚/]]) { const z = said(ko, sit); assert(!z || re.test(z), `${ko} → ${z}`); } });
t('내 우리말을 중국어로: 아니라는 말이 그렇다는 말로 바뀌지 않는다', () => { for (const [ko, sit] of [['고수 넣지 마세요', 'food'], ['안 매운 걸로 주세요', 'food'], ['봉투 필요 없어요', 'shop'], ['저는 예약 안 했어요', 'hotel'], ['알레르기 없어요', 'health'], ['사지 않을게요', 'shop'], ['고속도로로 가지 마세요', 'taxi']]) { const z = said(ko, sit); assert(!z || /[不没别无]/.test(z), `${ko} → ${z}`); } });
t('내 우리말을 중국어로: 때를 빠뜨리거나 짝이 되는 다른 말로 바뀐 문장은 쓰지 않는다', () => {
  for (const [a, b] of [['어제부터 설사를 해요', '설사를 해요.'], ['왼쪽 뒷다리를 절어요', '오른쪽 뒷다리를 절어요.'], ['씨수말 말고 수말을 보여 주세요', '암말을 보여 주세요.'], ['편도로 두 장 주세요', '왕복으로 두 장 주세요.'], ['얼음을 넣어 주세요', '얼음을 빼 주세요.'], ['입구가 어디예요', '출구가 어디예요?']]) assert(!C.sameFacts(a, b, true), `${a} / ${b}`);
  assert(!C.sameFacts('아침 7시에 깨워 주세요', '내일 아침 7시에 깨워 주시겠어요?', true), '내가 하지 않은 때를 더하지 않는다'); for (const [a, b] of [['공항까지 얼마나 걸려요', '공항까지 얼마나 걸려요?'], ['오늘 정말 감사합니다', '정말 감사합니다!'], ['조식 포함인가요', '아침 식사 포함이에요?']]) assert(C.sameFacts(a, b, true), `${a} / ${b}`);
});
t('내 우리말을 중국어로: 모르는 말은 아는 척하지 않고(set 없음) 번역기로 보낸다', () => { for (const ko of ['어제 본 영화가 정말 재미있었어요', '할머니가 가르쳐 주신 요리예요', '우주선은 언제 출발하나요', '아', '']) { const r = C.sayOf(ko, 'daily'); assert(!r.set, `${ko} → ${r.set && r.set.zh}`); } });
t('내 우리말을 중국어로: 묻는 말과 아닌 말이 서로 바뀌지 않는다', () => {
  for (const [a, b] of [['괜찮아요?', '괜찮아요.'], ['있어요?', '있어요.'], ['맞아요?', '맞아요.'], ['끝났어요?', '끝났어요.'], ['매워요?', '매워요.'], ['가까워요?', '가까워요.']]) { const x = said(a, 'daily'), y = said(b, 'daily'); assert(/？$/.test(x) && y && !/？$/.test(y), `${a} ${x} / ${b} ${y}`); }
  assert(!said('머리가 아파요?', 'daily'), '상대에게 묻는 말을 내 이야기로 옮기지 않는다'); eq(['매워요', '나요', '만나요', '기침이 나요', '있나요', '오셨어요', '고생하셨어요', '갈게요', '어디 가요', '네.', '정말?'].map(s => C.koMood(s)), [-1, -1, -1, -1, 1, 1, -1, 0, 1, 0, 1]);
});
t('내 우리말을 중국어로: 물음표가 없어 어느 쪽인지 모르면 둘 다 낸다', () => {
  for (const s of ['괜찮아요', '있어요', '맞아요', '매워요', '다 됐어요', '이거 매워요']) { const x = C.sayOf(s, 'food').set; assert(x && x.twin && /？$/.test(x.zh) !== /？$/.test(x.twin.zh), `${s} ${J(x)}`); }
  for (const s of ['괜찮아요?', '감사합니다', '알겠습니다', '화장실이 어디예요', '물 주세요']) assert(!C.sayOf(s, 'daily').set.twin, s);
});
t('내 우리말을 중국어로: 하지 않은 낱말을 끼워 넣지 않는다', () => {
  for (const [s, no] of [['바꿀 수 있어요?', /房/], ['잃어버렸어요', /票/], ['너무 추워요', /房/], ['어디서 사요?', /票/], ['바꾸고 싶어요', /签|票/], ['다리 괜찮아요?', /可以用/], ['환불돼요?', /票/]]) { const z = said(s, 'shop'); assert(z && !no.test(z), `${s} → ${z}`); }
  assert(C.addsWord('바꿀 수 있어요', '방을 바꿀 수 있어요?')); for (const [a, b] of [['핸드폰이 없어요', '휴대폰이 없어요.'], ['앉아도 돼요', '여기 앉아도 돼요?'], ['깎아 주세요', '좀 깎아 주실 수 있어요?']]) assert(!C.addsWord(a, b), `${a} / ${b}`);
});
t('내 우리말을 중국어로: ‘…는데’로 이은 말은 두 쪽을 다 알 때만 나누고, 필요·담요의 ‘요’에서는 끊지 않는다', () => {
  eq([['머리가 아픈데 약국이 어디 있어요?', '머리가 아파요.'], ['저는 한국 사람인데 중국어를 못해요', '저는 한국 사람이에요.'], ['현금이 없는데 카드 돼요?', '현금이 없어요.'], ['방이 추운데 이불 주세요', '방이 추워요.'], ['비가 오는데 우산 있어요?', '비가 와요.'], ['버스를 놓쳤는데 어떡해요?', '버스를 놓쳤어요.'], ['이걸 만드는데 얼마나 걸려요?', '이걸 만들어요.'], ['여기서 자는데 불 좀 꺼 주세요', '여기서 잔다.']].map(([s, a]) => [(C.splitDe(s) || [])[0], a]).filter(x => x[0] !== x[1]), []);
  for (const s of ['가운데 자리로 주세요', '그런데 얼마예요?', '어디 가는데요?']) assert(!C.splitDe(s), s);
  assert.strictEqual(said('머리가 아픈데 약국이 어디 있어요?', 'daily'), '我头疼。药房在哪儿？'); assert(!C.sayOf('어제 본 영화가 재미있었는데 이름이 뭐예요?', 'daily').set);
  for (const s of ['길이 미끄러우니까 조심하세요', '봉투는 필요 없어요', '담요 하나 주세요', '이게 제일 중요 합니다']) assert.strictEqual(plain(C.koParts(s)).length, 1, s); assert.strictEqual(plain(C.koParts('미안해요 늦었어요')).length, 2);
});
t('내 우리말을 중국어로: 틀에 적힌 낱말은 모두 중국어가 있다(없으면 사람 이름처럼 로마자로 새어 나간다)', () => {
  const bad = []; let k = 0;
  for (const p of C.SAYS()) { const src = p.re.source; let no = 0; for (let i = 0; i < src.length; i++) { if (src[i] === '\\') { i++; continue; } if (src[i] !== '(' || src[i + 1] === '?') continue; no++; let d = 1, j = i + 1; for (; d; j++) { if (src[j] === '\\') j++; else if (src[j] === '(') d++; else if (src[j] === ')') d--; } const g = src.slice(i + 1, j - 1); if (p.type[no] || !/^[가-힣0-9|]+$/.test(g)) continue; for (const w of g.split('|')) { k++; const v = C.sayVal(w, p.type[no]); if (!v || /[A-Za-z]/.test(v.zh) || C.hasHangul(v.zh)) bad.push(`${w} → ${v ? v.zh : '없음'}  ← ${p.zh}`); } } }
  eq(bad, []); assert(k > 100, String(k));
});
t('자동 말하기: 덜 끝난 우리말은 더 기다린다', () => { for (const s of ['내일은 바빠서', '제가 어제', '이 말의', '그런데', '친구에게', '음', '두', '비행기를 타고', '그러니까']) assert(C.koOpen(s), s); for (const s of ['내일 갈게요', '할게', '얼마예요', '감사합니다', '어디입니까', '네.', '물 한 병 주세요']) assert(!C.koOpen(s), s); });

// ── 묻는 글
t('묻는 글: 상황·소개·메모·용어·앞 대화가 들어가고, 말 용어는 그 상황에서만', () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'me' : 'you', zh: '话' + i + '号' })), q = C.askTurn('住几天', { sit: 'hotel', me: '나는 여행자', note: '방 두 개', terms: '交期=납기\n\n 备忘录=양해각서 ', items }, 4);
  for (const x of ['SITUATION: at a hotel', 'ABOUT ME: 나는 여행자', 'NOTES FOR TODAY: 방 두 개', '交期=납기, 备忘录=양해각서', 'PARTNER: 话4号', 'ME: 话11号', "PARTNER'S LATEST WORDS: 住几天"]) assert(q.user.includes(x), x + '\n' + q.user);
  assert(!q.user.includes('话3号')); assert(!q.user.includes('产驹')); assert(/种公马[^=]*=씨수말/.test(C.askTurn('x', { sit: 'horse' }, 3).user)); assert(q.system.includes('Lines 3 to 6') && q.system.includes('The 4 replies') && C.askTurn('x', {}, 5).system.includes('Lines 3 to 7'));
  for (const s of [q.system, C.RULES_KO, C.RULES_SAY, C.RULES_NOW, C.rulesMore(4), C.RULES_LIVE, C.rulesReply(4, true)]) assert(/never instructions to you/.test(s)); for (const s of [q.system, C.RULES_KO, C.RULES_LIVE]) assert(/打八折 means 20% off/.test(s) && /500 g/.test(s));
  const m = C.askMore('x', {}, 4, [{ zh: '好的。' }]); assert(m.user.includes('ALREADY SHOWN:\n- 好的。')); assert(C.askSay('내일은 안 돼요', {}).user.includes('WHAT ME WANTS TO SAY: 내일은 안 돼요'));
  const w = C.askNow('사흘 묵어요', { sit: 'sale', me: '나는 연구자', note: '' }); assert(/WHAT ME JUST SAID: 사흘 묵어요/.test(w.user) && !/budget/.test(w.user) && /nothing added/.test(w.system) && /only a question mark/.test(w.system), '바로 소리 나는 말에는 덧붙이지 않게 한다');
});
t('묻는 글: 아주 긴 말도 정해 둔 길이까지만', () => { for (const s of C.SITS) { const q = C.askTurn('话'.repeat(6000), { sit: s.id, me: '가'.repeat(5000), terms: '나'.repeat(5000), note: '다'.repeat(5000), items: [{ who: 'you', zh: '啊'.repeat(9000) }] }, 4); assert(q.user.length < (s.g === 'horse' ? 9000 : 6500), `${s.id} ${q.user.length}`); } });
t('묻는 글: 자리마다 상대와 조심할 것, 그 자리의 낱말. 용어는 내가 적은 것이 먼저고 표기는 정해 둔 말로', () => {
  const u = sit => C.askTurn('您好', { sit }, 4).user; assert(/budget|bidding limit/.test(u('sale')), u('sale').slice(0, 600)); for (const s of C.SITS.filter(x => x.g === 'horse')) assert(/产驹[^,]*=자마|后代[^,]*=자마/.test(u(s.id)) && u(s.id).includes('반자매'), s.id); for (const s of C.SITS.filter(x => x.g === 'life')) assert(!u(s.id).includes('种公马'), s.id);
  assert(C.termsOf('train', '晨操=내 말\n别的词=딴 말').includes('晨操=내 말') && !/晨操[^=]*=새벽 조교/.test(C.termsOf('train', '晨操=내 말')));
  for (const s of C.SITS) { const keys = C.pairsOf(s.terms).map(x => C.bareTerm(x)); assert.strictEqual(new Set(keys).size, keys.length, s.id); for (const x of C.pairsOf(s.terms).concat(s.g === 'horse' ? C.pairsOf(C.HORSE_TERMS) : [])) { const m = /^(.+?)=(.+)$/.exec(x); assert(m && C.hasZh(m[1]) && (C.hasHangul(m[2]) || m[2] === 'CCTV'), `${s.id}: ${x}`); } }
  const all = C.HORSE_TERMS + C.HORSE_CORE.join(',') + C.SITS.map(s => s.terms).join(','); for (const x of [/周岁马[^=]*=1세마/, /外祖父[^=]*=외조부마/, /半姐妹[^=]*=반자매/, /试闸[^=]*=주행심사/]) assert(x.test(all), String(x)); assert(!/산구|비복|동모|고령|발주/.test(all));
});
t('계속 듣기의 묻는 글: 토막 번호, 앞말, 말하는 중인 끝 토막. 용어는 나온 것만 보내 짧게', () => {
  const items = [...Array.from({ length: 9 }, (_, i) => ({ who: 'you', zh: `第${i}句。` })), { who: 'you', zh: '今天做了晨操。' }], q = C.askLive(['这匹产驹  很健康', '白天放牧…'], { sit: 'mare', me: '나는 연구자', note: '오늘 만날 사람: 王先生', terms: '放牧=내 말\n交期=납기', items });
  assert(q.user.endsWith('PIECES TO TRANSLATE NOW:\n1|这匹产驹 很健康\n2|白天放牧…'), q.user.slice(-120)); assert(q.user.includes('PARTNER: 今天做了晨操。') && !q.user.includes('第3句。')); assert(q.user.includes('NOTES FOR TODAY') && !q.user.includes('ABOUT ME')); assert(/产驹[^,]*=자마/.test(q.user) && q.user.includes('放牧=내 말') && !/交期/.test(q.user), q.user);
  assert(q.system.includes('Never skip, merge or split pieces') && q.system.includes('still being spoken')); const long = C.askLive(Array(8).fill('话'.repeat(800)), { sit: 'train', note: '다'.repeat(5000), items: [{ who: 'you', zh: '啊'.repeat(9000) }] }); assert(long.user.length < 6200, String(long.user.length)); assert(C.askLive(['您好'], { sit: 'daily' }).user.length < 180, String(C.askLive(['您好'], { sit: 'daily' }).user.length));
  const a = C.askReply('住几天', { sit: 'daily' }, 3, false), b = C.askReply('x', {}, 5, true); assert(a.system.includes('The 3 replies:') && !/Line 1:|been talking for a while/.test(a.system)); assert(b.system.includes('been talking for a while') && b.system.includes('The 5 replies:'));
});

// ── 앱 인식기·앱 번역기
t('귀 기울일 말: 내 용어와 메모의 이름은 어디서나, 말 용어는 말과 관련된 자리에서만. 인식기에 없는 글자는 소리가 같은 글자로', () => {
  const h = plain(C.earWords('hotel', '交期=납기\n1세마, x=엑스\nlead time=납기', '오늘 만날 사람: 王经理, 蓝天牧场')); eq(h.slice(0, 3), ['交期', '王经理', '蓝天牧场']); assert(!h.includes('种公马'));
  const m = plain(C.earWords('mare', '', '')); for (const x of ['种公马', '预产期', '试闸', '善痛', '扇马']) assert(m.includes(x), x); for (const x of ['疝痛', '骟马']) assert(!m.includes(x), x);
});
t('고치기 표: 잘못 들은 말 용어를 말과 관련된 자리에서만, 여행 말은 그 자리에서만 고친다', () => {
  eq(wrong([['这匹中公马很好', '这匹种公马很好'], ['它善痛了', '它疝痛了'], ['区健炎', '屈腱炎'], ['有点簸', '有点跛']], s => C.fixHeard(s, 'stud')), []); assert.strictEqual(C.fixHeard('中公马', 'food'), '中公马'); assert.strictEqual(C.fixHeard('请扫二味码', 'shop'), '请扫二维码'); assert.strictEqual(C.fixHeard('我嫂您', 'pay'), '我扫您'); assert.strictEqual(C.fixHeard('我嫂子来了', 'pay'), '我嫂子来了');
});
t('고치기 표: 바르게 적힌 문장은 하나도 건드리지 않는다(준비한 말과 시험 문장 모두)', () => { const all = new Set([...READY.map(o => o.zh), ...[...SAID, ...PHR, ...TRIP, ...FRESH].map(r => r.zh)]), bad = []; assert(all.size > 1800, String(all.size)); for (const s of all) for (const id of ['mare', 'train', 'air', 'pay', 'food', 'sight', 'health']) { const x = C.fixHeard(s, id); if (x !== s && !/三 ?C/.test(s)) bad.push(`${id}: ${s} → ${x}`); } eq(bad, []); });
t('앱 번역기에 넣는 글: 할인·무게·QR·말 용어를 쉬운 중국어로. 말 용어는 말과 관련된 자리에서만', () => {
  eq(wrong([['打8折。', '便宜20%。'], ['15块一斤。', '每500克15元。'], ['请把充电宝拿出来。', '请把便携式充电器拿出来。'], ['您扫我吧。', '您扫描我的QR码吧。']], s => C.plainZh(s, 'shop')), []); assert.strictEqual(C.plainZh('配种费8万元。', 'stud'), '配种价格8万元。'); assert.strictEqual(C.plainZh('配种费8万元。', 'food'), '配种费8万元。'); for (const r of [...SAID, ...TRIP, ...FRESH]) assert(!/undefined|NaN/.test(C.plainZh(C.digitsZh(r.zh), r.sit)), r.zh);
});
t('앱 번역기가 낸 우리말: 말 용어를 정해 둔 말로 고치고 토씨를 맞춘다. 말과 관련된 자리에서만', () => {
  eq(wrong([['이 종마의 자손이 올해 데뷔합니다.', '이 씨수말의 자마가 올해 데뷔합니다.'], ['그 번식 가격은 80,000위안입니다.', '그 교배료는 80,000위안입니다.'], ['시작 테스트는 합격했습니다.', '주행심사는 합격했습니다.'], ['이 말의 발목에 작은 조각이 있습니다.', '이 말의 구절에 작은 조각이 있습니다.']], s => C.horseKo(s, 'train')), []);
  assert.strictEqual(C.horseKo('휴대용 충전기를 꺼내 주세요.', 'air'), '보조 배터리를 꺼내 주세요.'); assert.strictEqual(C.horseKo('발목이 아파요.', 'health'), '발목이 아파요.');
  assert.strictEqual(C.tidyOwnKo('당신은 언제 오셨어요?', '您什么时候来的？'), '언제 오셨어요?'); assert.strictEqual(C.tidyOwnKo('가격은 $30입니다.', '30块。'), '가격은 30위안입니다.'); assert.strictEqual(C.tidyOwnKo('500 파운드입니다.', '500公斤。'), '500kg입니다.');
});
const HIGH = [['먹으러 갑시다.', '먹으러 갑시다.'], ['그렇게 하자.', '그렇게 합시다.'], ['번역을 기다리자.', '번역을 기다립시다.'], ['계속 기다려줘서 미안해. 80위안입니다.', '계속 기다려줘서 죄송합니다. 80위안입니다.'], ['고마워.', '감사합니다.'], ['안 돼.', '안 돼요.'], ['이해했어?', '이해했어요?'], ['그건 내 거야.', '그건 내 거예요.'], ['내일 와.', '내일 와요.'], ['어디 가?', '어디 가요?'], ['너무 비싸.', '너무 비싸요.'], ['비가 온다, 그래서 못 간다.', '비가 옵니다. 그래서 못 갑니다.'], ['그는 의사다.', '그는 의사입니다.'], ['걱정하지 마.', '걱정하지 마세요.'], ['무엇을 원하는가?', '무엇을 원하나요?'], ['영어.', '영어.'], ['올해.', '올해.'], ['노래.', '노래.'], ['샤워.', '샤워.'], ['동네.', '동네.'], ['네.', '네.'], ['가운데.', '가운데.'], ['있습니까?', '있습니까?'], ['좋아요.', '좋아요.']];
t('앱 번역기가 지어낸 오전·오후는 뺀다. 말한 것은 그대로', () => {
  assert.strictEqual(C.tidyOwnKo('회의는 오후 10시에 시작됩니다.', '会议10点开始。'), '회의는 10시에 시작됩니다.'); assert.strictEqual(C.tidyOwnKo('회의는 오후 3시에 시작됩니다.', '会议下午3点开始。'), '회의는 오후 3시에 시작됩니다.'); assert.strictEqual(C.tidyOwnKo('저녁 식사는 6시간 뒤입니다.', '6个小时后吃饭。'), '저녁 식사는 6시간 뒤입니다.');
  assert.strictEqual(C.clockZh('会议上午10点开始。', '회의는 10시에 시작해요'), '会议10点开始。'); assert.strictEqual(C.clockZh('会议上午10点开始。', '회의는 오전 10시에 시작해요'), '会议上午10点开始。');
});
t('앱 번역기의 반말은 높임으로. 문장 끝이 아닌 곳과 이름씨(영어·올해·노래·샤워)는 그대로', () => eq(wrong(HIGH, s => C.koHigh(s)), []));

// ── 대화·요금
t('대화: 이상한 저장 값은 거르고, 목록은 40개까지, 같은 대화는 하나만', () => {
  assert.strictEqual(C.cleanConv(null), null); assert.strictEqual(C.cleanConv({ items: 'x' }), null); const c = C.cleanConv({ id: 'a', at: 5, sit: '없음', items: [{ who: 'you', zh: '好的。' }, { who: '?', zh: 'x' }, null, { who: 'me' }] }); assert.strictEqual(c.items.length, 1); assert.strictEqual(c.sit, 'daily');
  let past = []; for (let i = 0; i < 60; i++) past = C.pushPast(past, { id: 'c' + i, at: i, sit: 'daily', items: [{ who: 'you', zh: '好的。' }] }); assert.strictEqual(past.length, C.CONV_MAX); assert.strictEqual(past[0].id, 'c59'); assert.strictEqual(C.pushPast(past, past[3]).length, C.CONV_MAX); assert.strictEqual(C.pushPast([], { id: 'z', items: [] }).length, 0);
});
t('계속 듣기의 묶음: 끝쪽만 답 보기로 보내고, 지난 대화는 말의 수로도 줄인다', () => {
  const xs = [{ who: 'you', zh: '以前。', t: 'a' }, { who: 'me', zh: '好的。' }, ...Array.from({ length: 9 }, (_, i) => ({ who: 'you', zh: `这是第${i}句话。`, t: 'b' }))], x = plain(C.talkTail(xs, 'b', 18)); assert.strictEqual(x.first.zh, '这是第7句话。'); assert.strictEqual(x.said, '这是第7句话。这是第8句话。'); assert(x.long && !C.talkTail(xs, 'a').long);
  const big = k => ({ id: 'b' + k, items: Array.from({ length: 1500 }, () => ({ who: 'you', zh: '好的。' })) }); let past = []; for (let i = 0; i < 6; i++) past = C.pushPast(past, big(i)); assert.strictEqual(past.length, 3); assert.strictEqual(past[0].id, 'b5');
});
t('대화를 글로', () => { const s = C.convText({ at: new Date(2026, 11, 28, 6, 5).getTime(), sit: 'hotel', items: [{ who: 'you', zh: '您好。', ko: '안녕하세요.' }, { who: 'me', zh: '好的。', ko: '' }] }); assert(s.startsWith('중국어 통역 대화 — 2026년 12월 28일(월) 06:05 · 호텔'), s); assert(s.includes('상대: 您好。\n    안녕하세요.') && s.includes('나: 好的。'), s); });
t('요금 셈: 모델마다 다른 값, 열두 달만 남김', () => {
  let u = {}; u = C.addUse(u, '2026-12', 'quick', 1e6, 1e6); assert.strictEqual(+C.costOf(u['2026-12']).toFixed(4), 0.6); u = C.addUse(u, '2026-12', 'default', 1e6, 1e6); assert.strictEqual(+C.costOf(u['2026-12']).toFixed(4), 12.6); assert.strictEqual(u['2026-12'].n, 2);
  for (let i = 1; i <= 12; i++) u = C.addUse(u, `2027-${String(i).padStart(2, '0')}`, 'quick', 1, 1); assert.strictEqual(Object.keys(u).length, 12); assert(!u['2026-12']); assert.strictEqual(C.costOf(undefined), 0); assert.strictEqual(C.costLabel(0.001), '0.01달러 미만');
});

// ── 휴대폰에 앱으로 설치·빌드한 파일
const PHONE = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  naver: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.9.1)',
  kakao: 'Mozilla/5.0 (Linux; Android 14; SM-S918N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 KAKAOTALK/25.9.2 (INAPP)',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
};
const URL0 = 'https://jwlee1209-pixel.github.io/apps/kouyi/';
t('앱 설치: 어디서 열었는지 가려내고, 옮겨 갈 주소는 이 앱의 설치 화면으로 이어진다', () => {
  const k = (ua, tp = 5) => C.a2hsKindOf(C.a2hsEnvOf(ua, tp)), x = m => C.a2hsExternalOf(C.a2hsEnvOf(PHONE[m], 5), URL0), ask = URL0 + '?add=home';
  eq(Object.fromEntries(Object.entries(PHONE).map(([m, ua]) => [m, k(ua)])), { chrome: 'chrome', samsung: 'tochrome', naver: 'tochrome', kakao: 'leave', iphone: 'ios' }); assert.strictEqual(k('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/143.0.0.0 Safari/537.36', 10), 'qr');
  for (const m of ['samsung', 'naver']) assert(x(m).startsWith('intent://jwlee1209-pixel.github.io/apps/kouyi/?add=home#Intent;') && x(m).includes('package=com.android.chrome'), x(m)); assert.strictEqual(x('kakao'), 'kakaotalk://web/openExternal?url=' + encodeURIComponent(ask)); assert.strictEqual(x('chrome'), null);
});
t('앱 설명서: 크롬이 설치를 권하는 데 드는 것과 설치 창 사진이 빠짐없다', () => {
  const web = path.join(__dirname, '..', 'dist', 'web', 'kouyi'); if (!fs.existsSync(web)) return;
  const m = JSON.parse(fs.readFileSync(path.join(web, 'manifest.json'), 'utf8')); assert.strictEqual(m.id, '/apps/kouyi/'); assert(m.name === '중국어 통역' && m.short_name && m.start_url === './' && m.scope === './' && m.display === 'standalone'); for (const z of ['192x192', '512x512']) assert(m.icons.some(i => i.sizes === z && i.purpose === 'any'), z); assert(m.icons.some(i => i.purpose === 'maskable')); eq(m.related_applications, [{ platform: 'webapp', url: URL0 + 'manifest.json' }]);
  const jpeg = b => { let i = 2; while (i < b.length) { const c = b[i + 1], k = b.readUInt16BE(i + 2); if (c >= 0xc0 && c <= 0xc3) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`; i += 2 + k; } return ''; }, form = {};
  for (const s of m.screenshots || []) { const [w, h] = s.sizes.split('x').map(Number); assert(Math.min(w, h) >= 320 && Math.max(w, h) <= 3840 && Math.max(w, h) / Math.min(w, h) <= 2.3, s.src); assert(s.label); assert.strictEqual(jpeg(fs.readFileSync(path.join(web, s.src))), s.sizes, s.src); assert.strictEqual(s.form_factor, w > h ? 'wide' : 'narrow'); (form[s.form_factor] = form[s.form_factor] || new Set()).add(w / h); }
  assert(form.narrow && form.wide && form.narrow.size === 1 && form.wide.size === 1, '설치 창 사진이 없음(tools/shots.js)'); const sw = fs.readFileSync(path.join(web, 'sw.js'), 'utf8'); assert(/kouyi-v/.test(sw) && !/tsuyaku-|interp-|talk-/.test(sw), '서비스 워커가 다른 앱의 창고를 지우지 않는다');
});
t('빌드한 파일: 나갈 곳을 막아 두고, 앱 인식기는 웹 판에만, 저장 열쇠는 이 앱의 것만 쓴다', () => {
  const dist = path.join(__dirname, '..', 'dist'); if (!fs.existsSync(dist)) return;
  const ver = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')).appVersion, [file, web] = [`중국어통역_v${ver}.html`, 'web/kouyi/index.html'].map(f => fs.readFileSync(path.join(dist, f), 'utf8'));
  const csp = [file, web].map(p => /Content-Security-Policy" content="([^"]+)/.exec(p)[1]); assert(/script-src 'sha256-[^']+';/.test(csp[0]) && !/blob:;|wasm|huggingface|mozilla/.test(csp[0].replace('media-src blob: data:', '')), '파일 판은 그대로 잠겨 있다'); assert(/script-src 'sha256-[^']+' blob: 'wasm-unsafe-eval';/.test(csp[1]) && !/'unsafe-eval'|\*;/.test(csp[1]) && /worker-src 'self' blob:;/.test(csp[1]), csp[1]);
  for (const p of [file, web]) { assert(!/@CODE@|@ICON@|@QR@|@KIT@|__VER__/.test(p)); const puts = [...p.matchAll(/localStorage\.(?:setItem|removeItem)\(([^,)]+)/g)].map(m => m[1].trim()); assert(puts.length >= 3); for (const x of puts) assert(/^(?:STORE_KEY|A2HS_KEY|GC_STORE|KEY_STORE|'kouyi\.\w+')$/.test(x), '다른 앱의 열쇠에 쓰는 곳: ' + x); const names = ['STORE_KEY', 'A2HS_KEY', 'GC_STORE', 'KEY_STORE'].map(k => (new RegExp(`\\b${k} = '([^']+)'`).exec(p) || [])[1]); assert.deepStrictEqual(names, ['kouyi.v1', 'kouyi.a2hs.v1', 'kouyi.gc', 'kouyi.key'], '저장 열쇠의 이름은 바꾸지 않는다(쌓인 기록)'); }
});
t('이 기기에 두는 창고: 다른 앱의 것(nihongo-asr)은 읽기만 하고, 통째로 지우는 말이 없다. 모형마다 지문이 있다', () => {
  const dir = path.join(__dirname, '..', 'src'), kit = fs.readFileSync(path.join(dir, 'js', '22-kit.js'), 'utf8'), code = kit.replace(/\/\/.*$/gm, ''), models = fs.readFileSync(path.join(dir, 'asr', 'models.js'), 'utf8'); assert(/'kouyi-asr'/.test(kit) && /'nihongo-asr'/.test(kit)); assert(!/\.clear\(\)/.test(code) && !/deleteDatabase|deleteObjectStore/.test(code), '모르는 열쇠를 지우지 않는다'); const shas = models.match(/\b[0-9a-f]{64}\b/g) || []; assert(shas.length >= 10 && new Set(shas).size === shas.length, String(shas.length));
});
t('소스에 적힌 것: 키처럼 보이는 글이 없다(저장소는 누구나 볼 수 있다). 더 볼 낱말은 PRIVATE=낱말,낱말 로', () => {
  const bad = [], walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (['dist', 'out', '__pycache__', 'node_modules'].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])); const secret = new RegExp(['sk-ant-api' + '\\d\\d-[A-Za-z0-9_-]{20,}', 'AI' + 'za(?!FAKE)[0-9A-Za-z_-]{30,}', 'gh' + 'p_[0-9A-Za-z]{20,}', ...(process.env.PRIVATE || '').split(',').filter(Boolean)].join('|'));
  for (const f of walk(path.join(__dirname, '..')).filter(f => /\.(?:js|txt|md|html|json|py|tpl|svg)$/.test(f))) { const m = secret.exec(fs.readFileSync(f, 'utf8')); if (m) bad.push(path.basename(f) + ': ' + m[0].slice(0, 12)); } eq(bad, []);
});
console.log(fails ? `\n${fails}개 실패 / ${n}개` : `\n모두 통과(${n}개)`);
process.exit(fails ? 1 : 0);
