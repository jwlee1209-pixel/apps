// 코드 검사: node test/lint.js
//  · DOM append/prepend/before/after 에 null·false 가 바로 들어가면 화면에 ‘null’ 글자가 보인다(h() 안에서는 건너뛰지만 DOM 은 글자로 바꾼다)
//  · 다섯 말마다 모든 파일이 한 함수 안에 이어 붙는다 → 맨 바깥의 이름이 둘이면 안 된다(함수는 뒤의 것이 소리 없이 이긴다)
//  · 깨진 글자, 다른 말의 글자가 섞인 곳, 공개 저장소에 두면 안 되는 말
const fs = require('fs'), path = require('path'), { APPS } = require('../src/apps'), { filesOf } = require('./load');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), js = fs.readdirSync(path.join(SRC, 'js')).filter(f => f.endsWith('.js')).sort();
let bad = 0;
const say = s => { bad++; console.log(s); };
let acorn, walk;
try { acorn = require('acorn'); walk = require('acorn-walk'); } catch (e) { console.log('acorn 없음 — null 검사는 건너뜀'); }
if (acorn) for (const f of js) {
  const src = fs.readFileSync(path.join(SRC, 'js', f), 'utf8'), ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true });
  walk.simple(ast, { CallExpression(n) {
    const c = n.callee;
    if (c.type !== 'MemberExpression' || c.computed || !['append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren'].includes(c.property.name)) return;
    const nullish = a => (a.type === 'Literal' && a.value === null) || (a.type === 'Identifier' && a.name === 'undefined') || (a.type === 'ConditionalExpression' && (nullish(a.consequent) || nullish(a.alternate))) || (a.type === 'LogicalExpression' && a.operator === '&&');
    for (const a of n.arguments) if (a.type !== 'SpreadElement' && nullish(a)) say(`${f}:${a.loc.start.line}  화면에 null 이 보일 수 있음: ${src.slice(a.start, Math.min(a.end, a.start + 90)).replace(/\s+/g, ' ')}`);
  } });
}
for (const { id } of APPS) {
  const at = {}, decl = f => { const src = fs.readFileSync(f, 'utf8'), out = []; if (acorn) { for (const n of acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true }).body) { if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') out.push(n.id.name); if (n.type === 'VariableDeclaration') for (const d of n.declarations) { const go = p => { if (p.type === 'Identifier') out.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(q => go(q.value || q.argument)); else if (p.type === 'ArrayPattern') p.elements.forEach(q => q && go(q)); else if (p.type === 'AssignmentPattern') go(p.left); }; go(d.id); } } } else for (const m of src.matchAll(/^(?:const|let|(?:async )?function\*?|class) ([A-Za-z_$][\w$]*)/gm)) out.push(m[1]); return out; };
  for (const f of [...filesOf(id), ...js.map(f => path.join(SRC, 'js', f))]) for (const n of decl(f)) { if (at[n]) say(`${id}: 이름이 겹침 ${n} — ${path.basename(at[n])}, ${path.basename(f)}`); at[n] = f; }
}
// 정의하지 않은 이름: 다섯 말의 소스를 이어 붙여 본다(eslint 가 있을 때만). 그 말에서만 도는 길에 있으면 눌러 보기 전에는 드러나지 않는다
let Linter, globals;
try { ({ Linter } = require('eslint')); globals = require('globals'); } catch (e) { console.log('eslint 없음 — 정의하지 않은 이름 검사는 건너뜀(npm i eslint globals)'); }
// 영어 통역에서 묶어 오는 것(koen.js)에 빠진 이름이 없는지: 영어 통역의 파일이 나뉘거나 이름이 바뀌면 여기서 걸린다
if (Linter) for (const x of new Linter({ configType: 'flat' }).verify(require('../koen')(), [{ languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: globals.browser }, rules: { 'no-undef': 'error' } }])) if (x.severity === 2) say(`koen.js: ${x.message}(talk/src/core 가 바뀌었으면 koen.js 가 묶는 파일을 볼 것)`);
if (Linter) for (const { id } of APPS) {
  const src = [...filesOf(id), ...js.map(f => path.join(SRC, 'js', f))].map(f => fs.readFileSync(f, 'utf8')).join('\n'), data = Object.keys(require('../data').table(id));
  const known = Object.fromEntries([...data, 'APP_VER', 'APP_NAME', 'QR_SVG', 'Translator', 'KOEN'].map(k => [k, 'readonly']));
  for (const x of new Linter({ configType: 'flat' }).verify(src, [{ languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, ...known } }, rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error' } }])) if (x.severity === 2) say(`${id}: ${x.message} — ${src.split('\n')[x.line - 1].trim().slice(0, 100)}`);
}
const all = []; (function go(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!/^(?:dist|out|node_modules|__pycache__)$/.test(f.name)) go(p); } else if (/\.(?:js|txt|html|md|json|py|tpl|svg)$/.test(f.name)) all.push(p); } })(ROOT);
// 공개 저장소라 두지 않는 것: 키·전화번호 같은 것과 사는 곳·일하는 곳의 이름. 낱말은 이 파일에도 적지 않는다(적으면 그것이 새는 것이다) → 바깥의 목록(있으면)으로 본다
const deny = process.env.DENY && fs.existsSync(process.env.DENY) ? fs.readFileSync(process.env.DENY, 'utf8').split('\n').map(x => x.trim()).filter(Boolean) : [];
for (const w of deny) if (require('../koen')().includes(w)) say('koen.js 가 영어 통역에서 묶어 오는 글  두면 안 되는 말');
for (const f of all) {
  const t = fs.readFileSync(f, 'utf8'), name = path.relative(ROOT, f);
  t.split('\n').forEach((l, i) => {
    if (l.includes('\ufffd')) say(`${name}:${i + 1}  깨진 글자(U+FFFD)`);
    if (/sk-ant-(?!test|admin01-x|로)[\w-]{12,}|AIza(?!FAKE|SyFAKE)[\w-]{20,}|-{5}BEGIN/.test(l)) say(`${name}:${i + 1}  키처럼 생긴 것`);
    for (const w of deny) if (l.includes(w)) say(`${name}:${i + 1}  두면 안 되는 말`);
  });
  if (/src\/(?:data|lang|core|js)\//.test(name) && /[\u4e00-\u9fff\u3040-\u30ff]/.test(t.replace(/\/\/.*$/gm, ''))) say(`${name}  한자나 가나가 섞임`);
}
console.log(bad ? `\n${bad}곳` : '모두 통과');
process.exit(bad ? 1 : 0);
