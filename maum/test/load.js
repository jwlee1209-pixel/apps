// 화면 없이 도는 코드(src/core)와 표(src/data)를 Node 에서 불러와 시험한다: require('./load')() → 이름을 모두 담은 꾸러미
// 앱에 넣을 때와 같은 차례(파일 이름 순)로 이어 붙인다. edit 일부러 망가뜨려 보는 시험(test/break.js)
const fs = require('fs'), path = require('path'), CORE = path.join(__dirname, '../src/core');
const files = () => fs.readdirSync(CORE).filter(f => f.endsWith('.js')).sort().map(f => path.join(CORE, f));
module.exports = edit => {
  let src = require('../data').dataCode() + '\n' + files().map(f => fs.readFileSync(f, 'utf8')).join('\n;\n');
  if (edit) { const next = edit(src); if (next === src) throw new Error('바꿀 곳을 찾지 못함'); src = next; }
  const names = new Set([...src.matchAll(/^(?:const|let|function|class|async function)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]));
  for (const m of src.matchAll(/^const\s+(.+)$/gm)) for (const k of m[1].matchAll(/(?:^|, )([A-Za-z_][A-Za-z0-9_]*) = /g)) names.add(k[1]);
  return new Function(`'use strict';\n${src}\n;const __o = {};${[...names].map(n => `try { __o.${n} = ${n}; } catch (e) { /* 안쪽 이름 */ }`).join('')}return __o;`)();
};
module.exports.files = files;
