// 핵심 코드(src/core)를 화면 없이 불러온다. 이어 붙이는 차례는 build.js 와 같다
const fs = require('fs'), path = require('path'), { coreFiles } = require('../build.js');
const code = coreFiles().map(f => fs.readFileSync(f, 'utf8')).join('\n;\n');
const names = [...new Set([...code.matchAll(/^(?:const|let|(?:async )?function\*?) (?:\{ )?([A-Za-z_$][\w$]*)/gm)].map(m => m[1]).concat([...code.matchAll(/^const ([^=\n]+?=[^=\n;]+(?:, [A-Za-z_$][\w$]* = [^,\n;]+)+);/gm)].flatMap(m => [...m[1].matchAll(/(?:^|, )([A-Za-z_$][\w$]*) = /g)].map(x => x[1]))))];
module.exports = new Function(code + `\n;return { ${names.map(n => `${n}: typeof ${n} === 'undefined' ? undefined : ${n}`).join(', ')} };`)();
