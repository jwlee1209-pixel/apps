// 도구들이 쓸 글 목록: 모든 문장(단원 문장·낱말 예문·문형 문장)과 발음 포인트의 낱말. node tools/export.js 나갈파일.json
const fs = require('fs'), L = require('../test/load.js')();
const chunk = c => ({ w: L.furiText(c.ja), jp: c.jp, t: L.furiText(c.ja) + c.jp, sp: L.speakOf(c.ja, c.jp) + c.jp, kana: L.furiKana(c.ja) + c.jp, wk: L.furiKana(c.ja), mo: L.chunkMoras(c).map(m => (m.kind === 'long' ? 'ー' : m.m)), yomi: L.chunkYomi(c), ko: c.ko + (c.kp && c.kp[0] !== '(' ? c.kp : '') });
const sents = [...L.SENT_BY.entries()].map(([text, s], i) => ({ i, text, unit: s.unit != null ? s.unit + 1 : 0, from: s.pat ? 'pat:' + s.pat : s.from, ch: s.chunks.map(chunk), slips: L.sentSlips(s) }));
const items = L.POINTS.flatMap(p => (p.items || []).map(src => { const s = L.parseSent(src), text = L.sentText(s); return L.SENT_BY.has(text) ? null : { i: -1, text, unit: 0, from: 'point:' + p.id, ch: s.chunks.map(chunk), slips: L.sentSlips(s) }; })).filter(Boolean);
items.forEach(x => { x.i = sents.length; sents.push(x); });
const pairs = L.POINTS.filter(p => p.pairs).flatMap(p => p.pairs.map((q, k) => ({ id: p.id + k, kind: p.kind, a: L.pairWord(q[0]), b: L.pairWord(q[1]) })));
if (require.main === module) { fs.writeFileSync(process.argv[2], JSON.stringify({ sents, pairs })); console.log('문장', sents.length, '짝', pairs.length); }
module.exports = { sents, pairs };
