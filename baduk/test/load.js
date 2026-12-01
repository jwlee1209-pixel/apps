// 엔진 소스(src/engine/*.js)를 Node vm 에서 불러와 시험한다(함수 안에 넣어 — vm 의 전역 찾기는 느리다)
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function load(extra = {}) {
  const dir = path.join(__dirname, '..', 'src', 'engine');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js') && !f.startsWith('90-')).sort();
  const src = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n');
  const ctx = vm.createContext({ console, Date, Math, Map, Set, ...extra });
  // 맨 앞 이름 + 한 줄에 여럿 선언한 상수(const EMPTY = 0, BLACK = 1 …)
  const names = new Set([...src.matchAll(/^(?:const|let|function|class|async function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  for (const m of src.matchAll(/^const\s+([A-Z_][A-Z0-9_]*\s*=\s*[^,;\n]+(?:,\s*[A-Z_][A-Z0-9_]*\s*=\s*[^,;\n]+)+);/gm)) for (const k of m[1].matchAll(/([A-Z_][A-Z0-9_]*)\s*=/g)) names.add(k[1]);
  return vm.runInContext('(function(){\n' + src + '\n;return {' + [...names].join(',') + '};\n})()', ctx);
};
