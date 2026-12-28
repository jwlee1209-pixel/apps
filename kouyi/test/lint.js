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
// 깨진 글자(U+FFFD)가 소스에 그대로 들어 있지 않은지(코드에서는 '\\ufffd' 로 쓴다)
let broken = 0;
const SRC = path.join(__dirname, '..', 'src');
for (const f of ['page.html', ...['core', 'js'].flatMap(d => fs.readdirSync(path.join(SRC, d)).map(x => d + '/' + x))]) fs.readFileSync(path.join(SRC, f), 'utf8').split('\n').forEach((l, i) => { if (l.includes('\ufffd')) { broken++; console.log(`${f}:${i + 1}  깨진 글자(U+FFFD)`); } });
// 모든 파일이 한 함수 안에 이어 붙으므로, 같은 이름의 함수가 둘이면 뒤의 것이 소리 없이 이긴다(소스 시험은 통과하고 화면에서만 틀린다)
let twice = 0;
const where = {};
for (const f of ['core', 'js'].flatMap(d => fs.readdirSync(path.join(SRC, d)).filter(x => x.endsWith('.js')).map(x => d + '/' + x))) for (const m of fs.readFileSync(path.join(SRC, f), 'utf8').matchAll(/^(?:async )?function\*? ([A-Za-z_$][\w$]*)/gm)) { if (where[m[1]]) { twice++; console.log(`함수 이름이 겹침: ${m[1]} — ${where[m[1]]}, ${f}`); } where[m[1]] = f; }
if (bad) console.log(`\n${bad}곳 — 조건식의 null 을 '' 로`);
if (broken) console.log(`\n${broken}곳 — 깨진 글자를 지우거나 '\\ufffd' 로`);
if (!bad && !broken && !twice) console.log('모두 통과');
process.exit(bad || broken || twice ? 1 : 0);
