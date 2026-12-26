// 핵심 코드(나란히 일본어의 것 + src/core/*.js)를 Node vm 에서 불러와 시험한다(함수 안에 넣어 이름을 돌려받는다)
const fs = require('fs'), vm = require('vm'), { coreFiles } = require('../build.js');
module.exports = function load(extra = {}, edit) {
  let src = coreFiles().map(f => fs.readFileSync(f, 'utf8')).join('\n;\n');
  if (edit) { const next = edit(src); if (next === src) throw new Error('바꿀 곳을 찾지 못함'); src = next; }      // 일부러 망가뜨려 보는 시험(test/break.js)
  const ctx = vm.createContext({ console, Date, Math, Map, Set, JSON, ...extra });
  const names = new Set([...src.matchAll(/^(?:const|let|function|class|async function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  for (const m of src.matchAll(/^const\s+(.+)$/gm)) for (const k of m[1].matchAll(/(?:^|, )([A-Z_][A-Z0-9_]*) = /g)) names.add(k[1]);
  return vm.runInContext('(function(){\n' + src + '\n;return {' + [...names].join(',') + '};\n})()', ctx);
};
