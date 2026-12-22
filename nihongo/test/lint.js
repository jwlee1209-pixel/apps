// 화면 코드 검사: node test/lint.js — DOM append/prepend/before/after 에 null·false 가 바로 들어가면 화면에 ‘null’ 글자가 보인다.
// (h() 안에서는 null 을 건너뛰지만 DOM 의 append 는 글자로 바꾼다.) acorn 이 없으면 건너뛴다
let acorn, walk;
try { acorn = require('acorn'); walk = require('acorn-walk'); } catch (e) { console.log('acorn 없음 — 건너뜀'); process.exit(0); }
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'src', 'js');
let bad = 0;
for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js')).sort()) {
  const src = fs.readFileSync(path.join(dir, f), 'utf8');
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true });
  walk.simple(ast, {
    CallExpression(n) {
      const c = n.callee;
      if (c.type !== 'MemberExpression' || c.computed || !['append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren'].includes(c.property.name)) return;
      const nullish = a => (a.type === 'Literal' && a.value === null) || (a.type === 'Identifier' && a.name === 'undefined') ||
        (a.type === 'ConditionalExpression' && (nullish(a.consequent) || nullish(a.alternate))) || (a.type === 'LogicalExpression' && a.operator === '&&');
      for (const a of n.arguments) {
        const x = a.type === 'SpreadElement' ? null : a;
        if (x && nullish(x)) { bad++; console.log(`${f}:${a.loc.start.line}  ${src.slice(a.start, Math.min(a.end, a.start + 90)).replace(/\s+/g, ' ')}`); }
      }
    },
  });
}
console.log(bad ? `\n${bad}곳 — 조건식의 null 을 '' 로` : '모두 통과');
process.exit(bad ? 1 : 0);
