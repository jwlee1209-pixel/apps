// 앱 인식기가 얼마나 알아듣는지 재기: python3 tools/say.py 로 소리를 만든 뒤 node tools/hear.js [묶음…] [--show] [--bare 귀 기울이기 없이] [--live 말하는 도중의 초벌까지] [--one a|b]
//  · 문장마다 ‘꼭 들어야 할 말’이 들린 글(고치기 표와 수를 숫자로 바꾼 뒤)에 들어 있는 몫. 소리는 둘: a 깨끗한 것, b 빠르고 낮은 목소리에 잡음을 섞고 작게 한 것
//  · 지어낸 목소리라 사람 말과는 다르다. 판을 고친 뒤 나빠지지 않았는지 견줄 때 쓴다. 첫 판의 값은 관리대장에
const fs = require('fs'), path = require('path'), os = require('os');
const { M, openEar, hear, pcm, said } = require('./lab.js');
(async () => {
  const args = process.argv.slice(2), has = x => args.includes(x), only = has('--one') ? args[args.indexOf('--one') + 1] : 'ab', kinds = args.filter(x => /^(trip|tour|horse|again|plain)$/.test(x));
  const L = M(), E = await openEar(), dir = path.join(os.tmpdir(), 'tsuyaku-said'), sum = {}, flat = s => L.digitsJa(s).normalize('NFKC').replace(/[\s、。，．,.？！?!・「」]/g, '');
  let ms = 0, sec = 0;
  for (const r of said()) {
    if (kinds.length && !kinds.includes(r.kind)) continue;
    const sit = r.sit || 'horse', horse = L.isHorse(sit);
    E.words(has('--bare') ? [] : L.earWords(sit, '', ''));
    for (const v of only) {
      const x = pcm(path.join(dir, `${r.no}.${v}.pcm`)), h = await hear(E, x, has('--live')), raw = h.w.map(w => w[0]).join(''), t = flat(has('--bare') ? raw : L.fixHeard(raw, sit)), miss = r.need.filter(alts => !alts.some(a => t.includes(flat(a)))), S = sum[r.kind] = sum[r.kind] || { n: 0, ok: 0, all: 0, whole: 0, ko: 0 };
      ms += h.ms; sec += x.length / 16000; S.n += r.need.length; S.ok += r.need.length - miss.length; S.all++; if (!miss.length) S.whole++;
      const said = L.phrasesOf(L.cleanJa(L.digitsJa(L.fixHeard(raw, sit))), sit), same = !!said && !!r.ko && said.ko === r.ko; if (same) S.ko++; else if (r.kind === 'tour' && has('--show')) console.log(`우리말 ${v} ${said ? said.ko : '(사전에 없음)'} ${t}\n        ${r.ja}`);
      if (miss.length && has('--show')) console.log(`${r.kind} ${v} [${miss.map(m => m.join('/')).join(', ')}] ${t}\n        ${r.ja}`);
    }
  }
  for (const k in sum) console.log(`${k.padEnd(6)} 꼭 들어야 할 말 ${(sum[k].ok / sum[k].n * 100).toFixed(1)}% (${sum[k].ok}/${sum[k].n})  다 맞은 문장 ${sum[k].whole}/${sum[k].all}${/^t/.test(k) ? `  사전의 우리말까지 맞은 것 ${sum[k].ko}/${sum[k].all}` : ''}`);
  console.log(`빠르기: 말의 ${(sec / (ms / 1000)).toFixed(1)}배${has('--live') ? '(초벌까지 넣어)' : ''}`);
})();
