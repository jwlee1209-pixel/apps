// 흔한 말 사전(src/data/heard.txt)의 외국어들을 앱 번역기(외국어→영어)로 실제로 옮겨, 나온 영어를 사전의 영어 열쇠에 보탠다
//  앱 번역기는 외국어→영어→우리말로 옮긴다. 가운데의 영어가 사전에 있으면 사전의 우리말을 쓰므로, 조금 다르게 말해도 어색한 기계 번역 대신 다듬은 우리말이 나온다
//  쓰는 법  CHAIN=…/chain.js node tools/heard-en.js <말> <낼 json>   (말마다 따로, 오래 걸린다)
//           node tools/heard-en.js --merge a.json b.json …          → src/data/heard-en.txt
const fs = require('fs'), path = require('path'), D = require('../data.js'), OUT = path.join(__dirname, '../src/data/heard-en.txt');
const COL = { de: 1, es: 2, fr: 3, it: 4, id: 5 };
if (process.argv[2] === '--merge') {
  // 같은 머리에서 두 번 넘게(다른 말이나 다른 표현에서) 나온 영어만 믿는다: 관용구를 낱말대로 옮긴 엉뚱한 영어(auf Wiedersehen → look again)는 한 번만 나온다
  const all = new Map(), K = D.kit('de');
  for (const f of process.argv.slice(3)) for (const [head, en] of Object.entries(JSON.parse(fs.readFileSync(f, 'utf8')))) { if (!all.has(head)) all.set(head, new Map()); const m = all.get(head); for (const e of en) { const k = K.keyEn(e); if (k) m.set(k, { e, n: (m.get(k) || { n: 0 }).n + 1 }); } }
  // 두 머리가 함께 내는 영어, 너무 짧은 영어(한 낱말), 외국어가 그대로 남은 것, 끊긴 것(cold or), 남의 이야기가 된 것(¿Ha comido? → Did he eat?)도 뺀다
  const seen = new Map(); for (const [h, m] of all) for (const k of m.keys()) seen.set(k, (seen.get(k) || new Set()).add(h));
  const out = ['// tools/heard-en.js 가 만든 것(손으로 고치지 않는다): 우리말 머리 ||| 앱 번역기가 두 번 넘게 낸 영어 / …'];
  for (const [h, m] of all) { const xs = [...m].filter(([k, x]) => x.n > 1 && seen.get(k).size === 1 && k.split(' ').length > 1 && k.length > 5 && k.length < 70 && /^[a-z0-9' ]+$/.test(k) && !/ (?:or|and|the|an?|of|with|to)$/.test(k) && (/@\S*(?:horses|mare|stud|vet|sale|train|track|rehab)/.test(h) || !/\b(?:he|she|him|her|his)\b/.test(k))).map(([, x]) => x.e.toLowerCase().replace(/[()[\]{}|/*?.!,"”“;:]/g, ' ').replace(/\s+/g, ' ').trim()); if (xs.length) out.push(`${h} ||| ${[...new Set(xs)].join(' / ')}`); }
  fs.writeFileSync(OUT, out.join('\n') + '\n'); console.log('줄', out.length - 1, '영어', out.reduce((a, l) => a + l.split(' / ').length, 0));
} else (async () => {
  const [l, file] = process.argv.slice(2), { one } = require(process.env.CHAIN), L = require(path.join(path.dirname(process.env.CHAIN), 'lib.js'))(l), A = await one(l + '-en'), got = {};
  for (const c of D.heardRows()) {
    const ask = /\?(?:\s[#@a-z]|$)/.test(c[0]), vs = D.variants(c[COL[l]]).filter(v => !/[{}]|\.\*/.test(v)), src = new Set();
    vs.forEach((v, i) => { const { q, xs } = D.spread(v, ask), s = [...xs].sort((a, b) => a.length - b.length), put = x => src.add(L.capFo(L.allFo(x)[0]) + (q ? (l === 'fr' ? ' ?' : '?') : '.')); if (s.length) { put(s[0]); if (i < 2) put(s[s.length - 1]); } });
    const en = []; for (const s of src) en.push(await A.run(L.easyFo(s, 'free')));
    if (en.length) got[c[0]] = en;
    fs.writeFileSync(file, JSON.stringify(got));
  }
  console.log(l, '끝', Object.values(got).flat().length);
})();
