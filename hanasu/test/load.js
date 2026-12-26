// 핵심 코드(나란히 일본어의 내용 파일 + src/core/*.js + src/data/*.js)를 Node vm 에서 불러와 시험한다(함수 안에 넣어 이름을 돌려받는다)
const fs = require('fs'), path = require('path'), vm = require('vm');
const { coreFiles } = require('../build.js');
module.exports = function load(extra = {}) {
  const src = coreFiles().map(f => fs.readFileSync(f, 'utf8')).join('\n;\n');
  const ctx = vm.createContext({ console, Date, Math, Map, Set, JSON, ...extra });
  const names = new Set([...src.matchAll(/^(?:const|let|function|class|async function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  for (const m of src.matchAll(/^const\s+([A-Z_][A-Z0-9_]*\s*=\s*[^,;\n]+(?:,\s*[A-Z_][A-Z0-9_]*\s*=\s*[^,;\n]+)+);/gm)) for (const k of m[1].matchAll(/([A-Z_][A-Z0-9_]*)\s*=/g)) names.add(k[1]);
  return vm.runInContext('(function(){\n' + src + '\n;return {' + [...names].join(',') + '};\n})()', ctx);
};
