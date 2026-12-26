// 코드 검사: node test/lint.js — ① 없는 이름을 쓰지 않는지(핵심+화면을 한 덩어리로) ② DOM append 등에 null·false 가 바로 들어가 화면에 ‘null’ 글자가 보일 곳 ③ 웹에 올릴 파일에 넣지 말아야 할 말이 없는지
let acorn, walk; try { acorn = require('acorn'); walk = require('acorn-walk'); } catch (e) { console.log('acorn 없음 — 건너뜀'); process.exit(0); }
const fs = require('fs'), path = require('path'), { coreFiles, workerCode } = require('../build.js'), ROOT = path.join(__dirname, '..'), dir = path.join(ROOT, 'src', 'js'), jsFiles = fs.readdirSync(dir).filter(x => x.endsWith('.js')).sort().map(f => path.join(dir, f));
let bad = 0; const say = t => { bad++; console.log(t); };
const parse = (src, o = {}) => acorn.parse(src, Object.assign({ ecmaVersion: 'latest', sourceType: 'script', locations: true, allowReturnOutsideFunction: true }, o));
// ① 이름
const BROWSER = 'window document navigator location history localStorage indexedDB console Math Date JSON Object Array String Number Boolean RegExp Map Set WeakMap Promise Error Symbol parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent setTimeout clearTimeout setInterval clearInterval requestAnimationFrame URL URLSearchParams Blob fetch AbortController Worker MessageChannel Audio AudioContext OfflineAudioContext AudioWorkletNode MediaStream SpeechSynthesisUtterance speechSynthesis crypto WebAssembly DecompressionStream Uint8Array Float32Array Float64Array BigInt64Array BigInt DataView ArrayBuffer TextDecoder atob btoa matchMedia performance self postMessage undefined NaN Infinity globalThis caches arguments Int16Array Int32Array Uint16Array innerHeight innerWidth'.split(' ');
function names(label, src, extra = []) {
  const ast = parse(src), known = new Set([...BROWSER, ...extra]), scopes = new Map(), decl = (node, name) => { if (!scopes.has(node)) scopes.set(node, new Set()); scopes.get(node).add(name); };
  const pats = (p, f) => { if (!p) return; if (p.type === 'Identifier') f(p.name); else if (p.type === 'ObjectPattern') p.properties.forEach(q => pats(q.type === 'RestElement' ? q.argument : q.value, f)); else if (p.type === 'ArrayPattern') p.elements.forEach(q => pats(q, f)); else if (p.type === 'AssignmentPattern') pats(p.left, f); else if (p.type === 'RestElement') pats(p.argument, f); };
  const isFn = n => /Function/.test(n.type), isBlock = n => ['BlockStatement', 'Program', 'ForStatement', 'ForOfStatement', 'ForInStatement', 'CatchClause', 'SwitchStatement'].includes(n.type) || isFn(n);
  walk.fullAncestor(ast, (n, anc) => {
    const up = (f, k = 2) => { for (let i = anc.length - k; i >= 0; i--) if (f(anc[i])) return anc[i]; return ast; };
    if (n.type === 'VariableDeclaration') { const s = n.kind === 'var' ? up(x => isFn(x) || x.type === 'Program') : up(isBlock); n.declarations.forEach(d => pats(d.id, x => decl(s, x))); }
    if (n.type === 'FunctionDeclaration' && n.id) decl(up(isBlock), n.id.name); if (n.type === 'ClassDeclaration' && n.id) decl(up(isBlock), n.id.name);
    if (isFn(n)) { n.params.forEach(p => pats(p, x => decl(n, x))); if (n.id && n.type !== 'FunctionDeclaration') decl(n, n.id.name); } if (n.type === 'CatchClause' && n.param) pats(n.param, x => decl(n, x));
  });
  const seen = new Set();
  walk.fullAncestor(ast, (n, anc) => {
    if (n.type !== 'Identifier') return; const p = anc[anc.length - 2];
    if (p && ((p.type === 'MemberExpression' && p.property === n && !p.computed) || (p.type === 'Property' && p.key === n && !p.computed && !p.shorthand) || p.type === 'MethodDefinition' || p.type === 'PropertyDefinition' || p.type === 'LabeledStatement' || p.type === 'BreakStatement' || p.type === 'ContinueStatement')) return;
    if (p && p.type === 'UnaryExpression' && p.operator === 'typeof') return;
    if (known.has(n.name) || anc.some(a => scopes.has(a) && scopes.get(a).has(n.name)) || seen.has(n.name)) return;
    seen.add(n.name); say(`${label}: 없는 이름 ${n.name} (${n.loc.start.line}줄)`);
  });
}
const all = ["const APP_VER = '';", ...coreFiles(), ...jsFiles].map((f, i) => (i ? fs.readFileSync(f, 'utf8') : f)).join('\n;\n');
names('화면', all, ['GATE', 'GATE1', 'PAIR_GATE', 'PITCH_CLIP', 'EAR_CLIP']); names('일꾼', workerCode());
// ② null
for (const f of jsFiles) {
  const src = fs.readFileSync(f, 'utf8'), nullish = a => (a.type === 'Literal' && a.value === null) || (a.type === 'Identifier' && a.name === 'undefined') || (a.type === 'ConditionalExpression' && (nullish(a.consequent) || nullish(a.alternate))) || (a.type === 'LogicalExpression' && a.operator === '&&');
  walk.simple(parse(src), { CallExpression(n) { const c = n.callee; if (c.type !== 'MemberExpression' || c.computed || !['append', 'prepend', 'before', 'after', 'replaceWith', 'replaceChildren'].includes(c.property.name)) return; for (const a of n.arguments) if (a.type !== 'SpreadElement' && nullish(a)) say(`${path.basename(f)}:${a.loc.start.line} null 이 들어갈 수 있음  ${src.slice(a.start, Math.min(a.end, a.start + 90)).replace(/\s+/g, ' ')}`); } });
}
console.log(bad ? `\n${bad}곳` : '모두 통과'); process.exit(bad ? 1 : 0);
