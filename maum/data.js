// 표(src/data/*.txt)를 앱에 넣을 자료로 읽는다. 빌드(build.js)·시험(test/load.js)·도구(tools/font.py 는 글자만)가 함께 쓴다
// 적는 법은 표마다 맨 위에 있다. 틀린 줄이 있으면 어느 파일 몇째 줄인지 알리고 멈춘다
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, 'src', 'data');
const rows = f => fs.readFileSync(path.join(DIR, f), 'utf8').split('\n').map((t, i) => ({ t: t.trim(), at: `${f}:${i + 1}` })).filter(x => x.t);
const bad = (x, why) => { throw new Error(`${x.at} ${why}: ${x.t}`); };
const cut = (x, s, n, sep = '|') => { const p = s.split(sep).map(t => t.trim()); if (p.length !== n || p.some(t => !t)) bad(x, `칸이 ${n}개여야 함`); return p; };
// 여는 말과 그 뒤: > 말 / # 까닭 / . 짧은 답 => 이어 할 말 / : 긴 답 => 이어 할 말
function openRow(x, last) {
  const c = x.t[0], v = x.t.slice(1).trim();
  if (c === '#') { last.why = v; return true; }
  if (c === '.' || c === ':') { if (last[c === '.' ? 'a' : 'b']) bad(x, '같은 줄이 둘'); last[c === '.' ? 'a' : 'b'] = cut(x, v, 2, '=>'); return true; }
  return false;
}
const done = (x, o) => { if (o && !(o.a && o.b)) throw new Error(`${x.at} 앞의 여는 말에 . 이나 : 줄이 없음: ${o.s}`); };
const LV = ['new', 'know', 'up', 'down', 'kin', 'pal'];
function places() {
  const out = []; let p = null, w = null, o = null, x0 = null;
  for (const x of rows('places.txt')) {
    x0 = x;
    if (x.t.startsWith('== ')) { done(x, o); o = w = null; const [id, name, g] = cut(x, x.t.slice(3), 3); p = { id, name, g, who: [] }; out.push(p); continue; }
    if (x.t.startsWith('-- ')) { done(x, o); o = null; const [id, name, lv] = cut(x, x.t.slice(3), 3); if (!LV.includes(lv)) bad(x, '모르는 사이'); w = { id, name, lv, tip: '', open: [], more: [], end: [] }; p.who.push(w); continue; }
    if (!w) { if (x.t[0] === '#') continue; bad(x, '자리 앞에 온 줄'); }
    const c = x.t[0], v = x.t.slice(1).trim();
    if (c === '>') { done(x, o); o = { s: v }; w.open.push(o); } else if (o && openRow(x, o)) continue; else if (c === '!') w.tip = v; else if (c === '+') { done(x, o); o = null; const [tag, s] = cut(x, v, 2); w.more.push({ tag, s }); } else if (c === '*') { done(x, o); o = null; w.end.push({ s: v }); } else bad(x, '모르는 줄');
  }
  done(x0, o);
  return out;
}
function now() {
  const out = []; let head = null, o = null, x0 = null;
  for (const x of rows('now.txt')) {
    x0 = x;
    if (x.t.startsWith('== ')) { done(x, o); o = null; const [when, lv] = cut(x, x.t.slice(3), 2); head = { when: when.split('&').map(t => t.trim()), lv: lv.split(/\s+/) }; for (const l of head.lv) if (!LV.includes(l)) bad(x, '모르는 사이'); continue; }
    if (!head) continue;
    if (x.t[0] === '>') { done(x, o); o = Object.assign({ s: x.t.slice(1).trim() }, head); out.push(o); } else if (!o || !openRow(x, o)) bad(x, '모르는 줄');
  }
  done(x0, o);
  return out;
}
// 어느 자리에서나 쓸 수 있는 말: 사이마다 { open, more, end }. 같은 사이가 여러 번 나오면 이어 붙인다
function talk() {
  const out = Object.fromEntries(LV.map(l => [l, { open: [], more: [], end: [] }])); let lv = null, o = null, x0 = null;
  for (const x of rows('talk.txt')) {
    x0 = x;
    if (x.t.startsWith('== ')) { done(x, o); o = null; lv = x.t.slice(3).trim().split(/\s+/); for (const l of lv) if (!LV.includes(l)) bad(x, '모르는 사이'); continue; }
    if (!lv) { if (x.t[0] === '#') continue; bad(x, '사이 앞에 온 줄'); }
    const c = x.t[0], v = x.t.slice(1).trim(), put = (k, y) => { for (const l of lv) out[l][k].push(y); };
    if (c === '>') { done(x, o); o = { s: v }; put('open', o); } else if (o && openRow(x, o)) continue; else if (c === '+') { done(x, o); o = null; const [tag, s] = cut(x, v, 2); put('more', { tag, s }); } else if (c === '*') { done(x, o); o = null; put('end', { s: v }); } else bad(x, '모르는 줄');
  }
  done(x0, o);
  return out;
}
// 상대 말(heard)·속마음(minds): 규칙은 여러 줄을 하나로 잇는다. m 이런 뜻일 수 있어요, tip 요령
function pairs(f, mark, key) {
  const out = []; let e = null;
  for (const x of rows(f)) {
    if (x.t.startsWith('== ')) { const [id, name, g] = cut(x, x.t.slice(3), 3); e = { id, name, g, re: [], r: [] }; out.push(e); continue; }
    if (x.t[0] === '#') continue;
    if (!e) bad(x, '이름 앞에 온 줄');
    const c = x.t[0], v = x.t.slice(1).trim();
    if (c === '~') { try { new RegExp(v); } catch (err) { bad(x, '규칙이 틀림 ' + err.message); } e.re.push(v); } else if (c === mark) e[key] = v; else if (c === '-') { const i = v.indexOf('|'); if (i < 0) bad(x, '칸이 둘이어야 함'); e.r.push({ tag: v.slice(0, i).trim(), s: v.slice(i + 1).trim() }); } else bad(x, '모르는 줄');
  }
  return out.map(e2 => Object.assign(e2, { re: e2.re.join('|') }));
}
const table = () => ({ PLACES: places(), NOW: now(), TALK: talk(), HEARD: pairs('heard.txt', '?', 'm'), MINDS: pairs('minds.txt', '!', 'tip') });
const dataCode = () => Object.entries(table()).map(([k, v]) => `const ${k} = ${JSON.stringify(v)};`).join('\n');
module.exports = { table, dataCode, LV };
if (require.main === module) { const t = table(); console.log(t.PLACES.length, '자리', t.PLACES.flatMap(p => p.who).length, '상대', t.PLACES.flatMap(p => p.who).flatMap(w => w.open).length, '여는 말', t.NOW.length, '지금에 맞는 말', Object.values(t.TALK).map(x => x.open.length + x.more.length + x.end.length).join('·'), '어느 자리에서나(사이마다)', t.HEARD.length, '상대 말', t.HEARD.flatMap(e => e.r).length, '답', t.MINDS.length, '속마음', t.MINDS.flatMap(e => e.r).length, '건넬 말'); }
