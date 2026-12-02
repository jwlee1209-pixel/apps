// 찾기 엔진(src/core/*.js, 작업자 90- 빼고)을 Node vm 에서 불러온다
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function load(extra = {}) {
  const dir = path.join(__dirname, '..', 'src', 'core');
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.js') && !f.startsWith('90-')).sort();
  const src = files.map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n;\n');
  const ctx = vm.createContext({ console, Date, Math, Map, Set, TextDecoder, Intl, Uint8Array, Promise, ...extra });
  const names = new Set([...src.matchAll(/^(?:const|let|function|class|async function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  return vm.runInContext('(function(){\n' + src + '\n;return {' + [...names].join(',') + '};\n})()', ctx);
};
