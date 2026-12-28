// 앱 인식기를 시험 문장(test/said.txt)의 소리로 재 본다: node tools/hear.js 소리폴더 [--bias] [--live] [갈래]
//  · 문장마다 두 벌(번호-a.s16 또렷한 소리, 번호-b.s16 먼 소리)을 앱처럼 끊어 듣고, 꼭 들어야 할 말이 들렸는지와 글자가 얼마나 다른지를 낸다
//  · --bias 는 그 상황의 용어에 귀 기울이기를 켠다(앱은 늘 켠다)
const fs = require('fs'), path = require('path'), L = require('./lab.js');
const [dir, ...rest] = process.argv.slice(2), bias = rest.includes('--bias'), live = rest.includes('--live'), kind = rest.find(x => !x.startsWith('--'));
const bare = s => s.replace(/[，。？！、,.?!\s]/g, '').toLowerCase();
function dist(a, b) { a = [...a]; b = [...b]; let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; } return p[b.length]; }
(async () => {
  const ear = await L.openEar('zh'), M = bias ? require('../test/load.js')() : null, sum = {}, out = [];
  for (const x of L.said()) {
    if (kind && x.kind !== kind) continue;
    if (M) ear.terms(M.earWords(x.sit, '', ''));
    for (const v of ['a', 'b']) {
      const f = path.join(dir, `${x.no}-${v}.s16`);
      if (!fs.existsSync(f)) continue;
      const h = await L.hear(ear, L.pcm(f), live), t = L.joinW(h.w), fixed = M ? M.digitsZh(M.fixHeard(t, x.sit)) : t, hay = bare(t) + '|' + bare(fixed), miss = x.need.filter(o => !o.some(w => hay.includes(bare(w)))), s = sum[x.kind + v] = sum[x.kind + v] || { n: 0, need: 0, miss: 0, e: 0, len: 0 };
      s.n++; s.need += x.need.length; s.miss += miss.length; s.e += dist(bare(x.say), bare(t)); s.len += [...bare(x.say)].length;
      out.push(`${x.no}${v} ${x.kind} ${miss.length ? '✗ ' + miss.map(o => o[0]).join(',') : 'ok'} | ${x.say} | ${t}`);
    }
  }
  if (process.env.SHOW) console.log(out.filter(l => process.env.SHOW === 'all' || l.includes('✗')).join('\n'));
  for (const k in sum) { const s = sum[k]; console.log(`${k} 문장 ${s.n} · 꼭 들을 말 ${s.need - s.miss}/${s.need} (${((1 - s.miss / s.need) * 100).toFixed(1)}%) · 글자 틀림 ${(s.e / s.len * 100).toFixed(1)}%`); }
})();
