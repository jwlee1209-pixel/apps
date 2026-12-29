// 우리말 → 영어(인터넷 없이): 영어 통역(../talk)의 것을 빌드할 때 그대로 읽어 이름 공간 KOEN 하나로 묶는다. 여기서 고치지 말 것 — 영어 통역에서 고치면 다음 빌드에 따라온다
//  이음말에서 나누기(clauseKo), 뜻이 여럿인 말을 쉬운 말로(forEn), 수·때·‘아니다’·빠진 낱말을 견주어 다시 옮기기(sayLine), 정해 둔 문장(36-say.js), 되옮긴 우리말에 내 낱말이 남아 있는지(backLost), 소리가 비슷한지(sameSound). 다섯 앱은 여기서 나온 영어를 외국어로 옮긴다(35-mt.js 의 foOf)
//  영어 통역의 예시 문구·답 보기 은행은 이 앱에 제 것이 있으므로 비워 둔다
const fs = require('fs'), path = require('path'), D = path.join(__dirname, '..', 'talk', 'src', 'core'), read = f => fs.readFileSync(path.join(D, f), 'utf8');
const nums = () => { const t = read('54-pieces.js'), a = t.indexOf('// ── 수를 숫자로 ──'), b = t.indexOf('// ── 앱 번역기(이 기기 안, 영→한)의 글'); if (a < 0 || b < a) throw new Error('koen.js: talk/src/core/54-pieces.js 에서 toDigits 자리를 찾지 못함'); return t.slice(a, b); };
// 곳 이름은 다섯 앱의 표(src/data/places.txt)에 있는 것과 우리나라의 광역시·도만 남긴다: 그 밖의 곳(미국의 도시 따위)은 이 앱들에서 쓸 일이 드물다. from ~ to 사이의 ‘우리말=영어’ 만 거른다
const KEEP = new Set([...'대구 대전 광주 울산 제주도 경기도 강원도 경상도 전라도 충청도'.split(' '), ...fs.readFileSync(path.join(__dirname, 'src/data/places.txt'), 'utf8').split('\n').filter(l => l && !l.startsWith('//')).map(l => l.split('|')[0].trim())]);
const places = (t, from, to, sep) => { const a = t.indexOf(from) + from.length, b = t.indexOf(to, a); if (a < from.length || b < a) throw new Error('koen.js: 영어 통역에서 곳 이름 자리를 찾지 못함 ' + from.trim()); return t.slice(0, a) + t.slice(a, b).split(sep).filter(x => KEEP.has(x.split('=')[0].trim())).join(sep) + t.slice(b); };
module.exports = () => `// ── talk/src/core 의 우리말 → 영어(koen.js 가 묶음)
const KOEN = (() => {
const QUICK = [], BANK = [], PHRASES = {}, TERMS_MAX = 900, setOf = s => new Set(s.split(' '));
${[read('00-text.js'), nums(), read('32-sits.js'), read('36-say.js'), places(read('36-words.js'), '[곳]\n', '\n[', ';'), places(read('37-koen.js'), '지름길=shortcut|', '|우리말=Korean', '|')].join('\n;\n')}
return { sayLine, sayOne, koParts, noScrap, sitSay, cleanEn, koMood, clauseKo, backLost, sameSound };
})();`;
