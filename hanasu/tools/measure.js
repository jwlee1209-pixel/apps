// 소리를 채점 일꾼에 넣어 날 숫자를 잰다: node tools/measure.js 폴더 묶음 목소리,… → 폴더/raw/<묶음>_<목소리>.json
//  ORT_NODE=onnxruntime-node 폴더 를 주면 웹어셈블리보다 서너 배 빠르다(숫자는 같다)
const fs = require('fs'), path = require('path'), H = require('../test/load.js')(), { openMouth, pcm, hear } = require('./lab.js'), [root, name, voices] = process.argv.slice(2);
(async () => {
  const M = await openMouth(1), items = JSON.parse(fs.readFileSync(path.join(root, 'list', name + '.json'), 'utf8')); fs.mkdirSync(path.join(root, 'raw'), { recursive: true });
  const n1 = v => Math.round(Math.max(-99, v) * 10) / 10, pairOf = id => { const m = /^([a-z]+)(\d)$/.exec(id); return H.POINT[m[1]].pairs[+m[2]].map(H.pairWord).map(H.pairForms); };
  for (const v of voices.split(',')) {
    const out = [];
    for (const x of items) {
      const f = path.join(root, 'snd', name, v, x.id + '.pcm'); if (!fs.existsSync(f)) continue;
      if (x.m.pr) { const [a, b] = pairOf(x.m.pr), r = await hear(M, pcm(f), { pair: { a, b } }); out.push(r ? { v, ...x.m, h: r.heard, d: n1(r.m), top: n1(r.top) } : { v, ...x.m, none: 1 }); continue; }
      const s = H.SENT_BY.get(x.m.t); if (!s) continue; const T = H.taskOf(s, x.m.a != null ? { a: x.m.a, b: x.m.a, all: true } : { all: true }), r = await hear(M, pcm(f), T.task); if (!r) { out.push({ v, ...x.m, none: 1 }); continue; }
      out.push({ v, ...x.m, h: r.heard, d: n1(r.d), form: r.form, parts: r.parts.map(q => [n1(q.d), n1(q.del), q.heard, q.gone ? 1 : 0]), jps: r.jps.map(j => [j.c, n1(j.m), j.by]), slips: r.slips.map(z => [T.meta[z.c].slips[z.k].key, n1(z.m)]) });
    }
    fs.writeFileSync(path.join(root, 'raw', `${name}_${v}.json`), JSON.stringify(out)); console.log(name, v, out.length);
  }
})();
