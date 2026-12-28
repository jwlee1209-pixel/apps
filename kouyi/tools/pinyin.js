// 앱이 말하는 중국어 문장을 모두 ‘문장|병음’ 줄로 낸다: node tools/pinyin.js > 파일 → python3 tools/pinyin.py --check 파일
const L = require('../test/load.js')();
const B = L.BANKS(), all = new Set([...B.all, ...B.trip, ...B.horse].flatMap(x => x.r.map(r => r.zh)).concat(Object.values(B.type).flat().map(r => r.zh), Object.values(L.LINES).flat().flatMap(g => g.list.map(x => x.zh)), L.QUICK.map(x => x.zh), Object.values(L.INTRO).map(x => x.zh), L.SITS.flatMap(s => s.drill.map(d => d.zh))));
for (const zh of all) console.log(L.sayNumsZh(zh) + '|' + L.hanOf(L.sayNumsZh(zh)).filter(x => x.p).map(x => (x.er ? 'er5' : x.p)).join(' '));
