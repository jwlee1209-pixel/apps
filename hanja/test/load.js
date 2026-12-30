// 논리 코드를 Node 에서 부르기: 자료와 src/core 를 한 함수로 이어 붙인다(빌드와 같은 차례)
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
const list = d => fs.readdirSync(path.join(root, d)).filter(f => f.endsWith('.js')).sort().map(f => path.join(root, d, f));
const data = list('src/data').map(f => fs.readFileSync(f, 'utf8')).join('\n'), names = [...data.matchAll(/^const (D_[A-Z]+)/gm)].map(m => m[1]);
globalThis.HANJA_DATA = new Function(`${data}\nreturn {${names.join(',')}};`)();
const core = list('src/core').map(f => `// ${path.basename(f)}\n` + fs.readFileSync(f, 'utf8')).join('\n;\n');
const tops = [...core.matchAll(/^(?:const|let|(?:async )?function\*?) ([A-Za-z_$][\w$]*)/gm)].map(m => m[1]), more = [...core.matchAll(/^const (.+)$/gm)].flatMap(m => [...m[1].matchAll(/, ([A-Za-z_$][\w$]*) = /g)].map(x => x[1]));
const uniq = [...new Set([...tops, ...more])];
module.exports = vm.runInThisContext(`(() => {'use strict';\n${core}\n;const $x = {}; for (const [k, f] of [${uniq.map(n => `['${n}', () => ${n}]`).join(',')}]) try { $x[k] = f(); } catch (e) { /* 안쪽 이름 */ } return $x; })()`, { filename: 'core.js' });
