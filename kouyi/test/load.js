// 핵심 코드(src/core/*.js)를 Node vm 에서 불러와 시험한다(함수 안에 넣어 이름을 돌려받는다)
const fs = require('fs'), vm = require('vm'), path = require('path');
const DIR = path.join(__dirname, '..', 'src', 'core');
module.exports = function load(extra = {}, edit) {
  let src = fs.readdirSync(DIR).filter(f => f.endsWith('.js')).sort().map(f => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n;\n');
  if (edit) { const next = edit(src); if (next === src) throw new Error('바꿀 곳을 찾지 못함'); src = next; }      // 일부러 망가뜨려 보는 시험(test/break.js)
  const ctx = vm.createContext({ console, Date, Math, Map, Set, JSON, Intl, ...extra });
  const names = new Set([...src.matchAll(/^(?:const|let|function|class|async function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  for (const m of src.matchAll(/^const\s+(.+)$/gm)) for (const k of m[1].matchAll(/(?:^|, )([A-Za-z_][A-Za-z0-9_]*) = /g)) names.add(k[1]);
  const all = [...names];
  return vm.runInContext('(function(){\n' + src + '\n;const __o = {};' + all.map(n => `try { __o.${n} = ${n}; } catch (e) { /* 안쪽 이름 */ }`).join('') + 'return __o;\n})()', ctx);
};
