// 코드 검사: node test/lint.js
//  · DOM append/replaceChildren 에 null·false 가 바로 들어가면 화면에 ‘null’ 글자가 보인다(h() 안에서는 건너뛰지만 DOM 은 글자로 바꾼다)
//  · 모든 파일이 한 함수 안에 이어 붙는다 → 맨 바깥의 이름이 둘이면 안 된다(함수는 뒤의 것이 소리 없이 이긴다)
//  · 정의하지 않은 이름, 쓰지 않는 이름, 깨진 글자, 공개 저장소에 두면 안 되는 말, 화면 글에 나오는 단추 이름이 정말 있는지
const fs = require('fs'), path = require('path'), { files } = require('./load');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), js = fs.readdirSync(path.join(SRC, 'js')).filter(f => f.endsWith('.js')).sort().map(f => path.join(SRC, 'js', f));
let bad = 0;
const say = s => { bad++; console.log(s); }, read = f => fs.readFileSync(f, 'utf8');
let acorn, walk, Linter, globals;
try { acorn = require('acorn'); walk = require('acorn-walk'); } catch (e) { console.log('acorn 없음 — null 검사는 건너뜀'); }
const opt = { ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true };
if (acorn) for (const f of js) {
  const src = read(f);
  walk.simple(acorn.parse(src, opt), { CallExpression(n) {
    const c = n.callee;
    if (c.type !== 'MemberExpression' || c.computed || !['append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren'].includes(c.property.name)) return;
    const nullish = a => (a.type === 'Literal' && a.value === null) || (a.type === 'Identifier' && a.name === 'undefined') || (a.type === 'ConditionalExpression' && (nullish(a.consequent) || nullish(a.alternate))) || (a.type === 'LogicalExpression' && a.operator === '&&');
    for (const a of n.arguments) if (a.type !== 'SpreadElement' && nullish(a)) say(`${path.basename(f)}:${a.loc.start.line}  화면에 null 이 보일 수 있음: ${src.slice(a.start, Math.min(a.end, a.start + 90)).replace(/\s+/g, ' ')}`);
  } });
}
const at = {}, decl = f => { const src = read(f), out = []; if (acorn) { for (const n of acorn.parse(src, opt).body) { if (n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') out.push(n.id.name); if (n.type === 'VariableDeclaration') for (const d of n.declarations) { const go = p => { if (p.type === 'Identifier') out.push(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(q => go(q.value || q.argument)); else if (p.type === 'ArrayPattern') p.elements.forEach(q => q && go(q)); else if (p.type === 'AssignmentPattern') go(p.left); }; go(d.id); } } } else for (const m of src.matchAll(/^(?:const|let|(?:async )?function\*?|class) ([A-Za-z_$][\w$]*)/gm)) out.push(m[1]); return out; };
for (const f of [...files(), ...js]) for (const n of decl(f)) { if (at[n]) say(`이름이 겹침 ${n} — ${path.basename(at[n])}, ${path.basename(f)}`); at[n] = f; }
try { ({ Linter } = require('eslint')); globals = require('globals'); } catch (e) { console.log('eslint 없음 — 정의하지 않은 이름 검사는 건너뜀(npm i eslint globals)'); }
const whole = [...files(), ...js].map(read).join('\n'), data = Object.keys(require('../data').table());
if (Linter) {
  const known = Object.fromEntries([...data, 'APP_VER'].map(k => [k, 'readonly']));
  for (const x of new Linter({ configType: 'flat' }).verify(whole, [{ languageOptions: { ecmaVersion: 'latest', sourceType: 'script', globals: { ...globals.browser, ...known } }, rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error' } }])) if (x.severity === 2) say(`${x.message} — ${whole.split('\n')[x.line - 1].trim().slice(0, 100)}`);
}
// 쓰지 않는 이름: 한 번만 나오는 것(시험만 쓰는 것은 아래에 적는다)
const test = ['unit.js', 'e2e.js', 'e2e-own.js'].map(f => path.join(__dirname, f)).filter(fs.existsSync).map(read).join('\n');
for (const n of Object.keys(at)) { const k = (whole.match(new RegExp('(?<![\\w$])(?<!(?<!\\.\\.)\\.)' + n.replace(/\$/g, '\\$') + '(?![\\w$])', 'g')) || []).length; if (k < 2) say(`쓰지 않는 이름 ${n} — ${path.basename(at[n])}${new RegExp('\\b' + n + '\\b').test(test) ? ' (시험에서만 씀)' : ''}`); }
// ‘…’ 로 가리키는 단추·칸의 이름이 앱 안에 그대로 있는지
const own = whole.replace(/\/\/.*$/gm, ''), names = own + JSON.stringify(require('../data').table()), ELSE = new Set(['허용', '홈 화면에 추가', '설치', '추가', 'Chrome에서 열기', '바로가기 만들기', 'Create key', 'Somewhere else', 'you', '텍스트 음성 변환', '확인', '설치하기', '~일 수 있어요', '~일 때가 많아요', '멈춤|-']);
for (const m of own.matchAll(/‘([^’]{2,18})’/g)) if (!ELSE.has(m[1]) && !m[1].includes('${') && names.split(m[1]).length < 3) say(`가리키는 이름이 앱에 없음: ‘${m[1]}’`);
const all = []; (function go(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!/^(?:dist|out|node_modules|__pycache__)$/.test(f.name)) go(p); } else if (/\.(?:js|txt|html|md|json|py|tpl|svg)$/.test(f.name)) all.push(p); } })(ROOT);
// 공개 저장소라 두지 않는 것: 키·전화번호 같은 것과 사는 곳·일하는 곳의 이름. 낱말은 이 파일에도 적지 않는다(적으면 그것이 새는 것이다) → 바깥의 목록(DENY=파일, 있으면)으로 본다
const deny = process.env.DENY && fs.existsSync(process.env.DENY) ? read(process.env.DENY).split('\n').map(x => x.trim()).filter(Boolean) : [];
for (const f of all) read(f).split('\n').forEach((l, i) => {
  const name = path.relative(ROOT, f);
  if (l.includes('\ufffd')) say(`${name}:${i + 1}  깨진 글자(U+FFFD)`);
  if (/sk-ant-(?!test|admin|로)[\w-]{12,}|AIza(?!FAKE)[\w-]{20,}|-{5}BEGIN|01[016789]-?\d{3,4}-?\d{4}/.test(l)) say(`${name}:${i + 1}  키나 전화번호처럼 생긴 것`);
  for (const w of deny) if (l.includes(w)) say(`${name}:${i + 1}  두면 안 되는 말`);
});
console.log(bad ? `\n${bad}곳` : '모두 통과');
process.exit(bad ? 1 : 0);
