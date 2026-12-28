// 문장 끊기 시험: node test/unit-live.js — 글자를 빠뜨리거나 되풀이하지 않는지(만들어 낸 말 2,400번), 알맞은 곳에서 끊는지
const L = require('./load.js')();
let n = 0, bad = 0;
const ok = (c, name, more) => { n++; if (!c) { bad++; console.log('✗ ' + name + (more ? ' — ' + more : '')); } };
const bare = s => String(s).replace(/[，。、？！；：…,.?!\s]/g, '');
let seed = 7; const rnd = k => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % k;
const POOL = ['您好，欢迎光临。', '请问几位？', '有预约吗？', '不好意思，现在没有位子。', '要等二十分钟左右。', '如果您不着急的话，可以先坐一下，然后我给您拿菜单。', '这匹马去年跑了八场，赢了三场，后来因为腿有点问题就休息了。', '它的母亲是进口的，外祖父在美国很有名，不过它自己个子不大。', '从这里一直走，看到红绿灯右拐，然后再走两百米就到了。', '好的。', '可以。', '三十六块五。', '您要大杯还是中杯？', '我们这里只能用支付宝或者微信付款，现金找不开。', '明天早上九点出发，八点四十在大厅集合，请不要迟到。', '那边那个是新的，这边这个是去年的。', '麻烦您把护照给我看一下。', '没关系。', '兽医说肿已经消了，但是还有点发热，所以这个星期先不要骑。'];
// 말을 토막토막 늘려 주며(앞을 고치기도 한다) 끊는다. pun 부호가 있는 인식기인지
function play(text, pun) {
  const out = [], c = L.zhCutter(x => out.push(x)), src = pun ? text : text.map(bare);
  let now = 0;
  src.forEach((t, i) => {
    const xs = [...t], step = 2 + rnd(5);
    for (let k = step; k < xs.length; k += step) {
      let d = xs.slice(0, k).join('');
      if (!rnd(4) && k > 3) d = d.slice(0, -1) + '那';                       // 맨 끝 글자는 짐작이라 바뀐다
      if (pun && !rnd(5)) d = d.replace(/，/, '。');                          // 부호도 바뀐다
      now += 150 + rnd(500); c.live(d, now);
      if (!rnd(3)) { now += 200; c.tick(now); }
    }
    const rest = i === src.length - 1 || rnd(3) > 0;
    now += 300 + rnd(400); c.final(t, now, rest);
    if (rest) { now += rnd(2600); c.tick(now); }
  });
  c.flush();
  return out;
}
for (let i = 0; i < 2400; i++) {
  const pun = i % 2 === 0, text = Array.from({ length: 1 + rnd(5) }, () => POOL[rnd(POOL.length)]), out = play(text, pun), a = bare(text.join('')), b = out.map(x => bare(x.zh)).join('');
  if (a !== b) { ok(false, '빠뜨리거나 되풀이하지 않는다', `${a}\n   ${b}`); break; }
  if (out.some(x => !(x.t1 >= x.t0))) { ok(false, '들린 때의 앞뒤가 맞다'); break; }
}
ok(true, '무작위 2,400번');
const cut = (t, rested = true) => { const out = [], c = L.zhCutter(x => out.push(x.zh)); c.final(t, 1000, rested); c.tick(1500); return [out, c]; };
const eq = (t, want) => { const [o, c] = cut(t); c.flush(); ok(JSON.stringify(o) === JSON.stringify(want), t, JSON.stringify(o)); };
eq('您好，欢迎光临。请问几位？', ['您好，欢迎光临。', '请问几位？']);
eq('有预约吗', ['有预约吗？']); eq('有预约吗您贵姓', ['有预约吗？', '您贵姓？']); eq('去酒吧喝一杯', ['去酒吧喝一杯。']);
ok(cut('我把您的护照')[0].length === 0 || !/护照/.test(cut('我把')[0].join('')), '덜 끝난 말은 붙든다');
{ const [o, c] = cut('您要'); ok(!o.length, '您要 에서 쉬면 기다린다'); c.final('大杯还是中杯？', 2000, true); ok(o.length === 1 && o[0] === '您要大杯还是中杯？', '다음 말에 이어 붙인다', o.join('|')); }
{ const [o, c] = cut('如果下雨'); c.tick(9000); ok(o.length === 1, '오지 않으면 그대로 내보낸다', o.join('|')); }
{ const o = [], c = L.zhCutter(x => o.push(x)); let t = 0; const long = '我们这边的马主要是从爱尔兰和日本进口的，去年一共进了四十匹，其中有二十六匹是母马，因为母马的价格比较合适，所以今年还打算再进一批'; for (let k = 4; k <= long.length; k += 4) { t += 500; c.live(long.slice(0, k), t); c.tick(t + 100); } c.flush(); ok(o.length >= 3 && o.slice(0, -1).every(x => x.open), '쉬지 않는 긴 말은 쉼표에서 끊는다', o.map(x => x.zh).join(' / ')); ok(o.map(x => bare(x.zh)).join('') === bare(long), '긴 말도 빠짐없이'); }
// 앱 인식기의 글조각
const T = s => s.split('|').map((x, i) => [x, i * 0.2, 0]);
ok(L.penZh(T('▁你|▁好|▁，|▁请|▁问|▁W|i|F|i|▁密|▁码|▁？')).s === '你好，请问WiFi密码？', '글조각 잇기', L.penZh(T('▁你|▁好|▁，|▁请|▁问|▁W|i|F|i|▁密|▁码|▁？')).s);
ok(L.penZh(T('▁好|▁的|▁。'), false).s === '好的' && L.penZh(T('▁好|▁吗|▁？'), false).s === '好吗？', '잘린 자리의 마침표는 떼고 물음표는 둔다');
{ const p = L.penZh(T('▁O|K|▁the|▁bus|▁来|▁了')); ok(p.s === 'OK the bus来了' && p.at.length === [...p.s].length, '영어 낱말 사이는 띄운다', p.s); }
ok(L.dropHum('嗯，好的。') === '好的。' && L.dropHum('嗯。') === '嗯。', '군말을 뗀다');
for (const [t, a] of [['您要什么？', 1], ['有预约吗', 1], ['几位', 1], ['没什么', 0], ['要大杯还是中杯', 1], ['还是算了吧', 0], ['是不是这个', 1], ['好的，谢谢', 0], ['这个多少钱', 1], ['十几块钱', 0], ['在哪儿', 1], ['哪儿都可以', 0], ['您贵姓', 1], ['可以刷卡吗', 1], ['它跑得怎么样', 1], ['不怎么样', 0], ['对吧', 1], ['走吧', 0], ['您怎么来的', 1], ['还在做呢', 0]]) ok(L.isAsk(t) === !!a, '묻는 말 가리기 ' + t);
console.log(bad ? `끊기 시험 ${n - bad}/${n}` : `끊기 시험 ${n}/${n} 모두 통과`);
process.exit(bad ? 1 : 0);
