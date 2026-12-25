// ───────────────────────── Claude 답 읽기: 한 줄에 하나씩 오는 JSON 을 오는 대로 푼다 ─────────────────────────
// 차례: {"ko": 우리말 번역} → {"en": 문장 부호를 넣은 영어} → {"tag","en","ko"} 답 보기 여러 개
// 모델이 배열로 싸거나 ``` 로 감싸거나 한 덩어리로 줘도 읽는다
function scanObjects(text) {
  const s = String(text || ''), objs = [];
  let depth = 0, start = -1, str = false, esc = false, end = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (str) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') str = false; continue; }
    if (c === '"') { if (depth) str = true; continue; }
    if (c === '{') { if (!depth) start = i; depth++; continue; }
    if (c === '}' && depth) { depth--; if (!depth) { objs.push(s.slice(start, i + 1)); start = -1; end = i + 1; } }
  }
  return { objs, rest: start >= 0 ? s.slice(start) : s.slice(end) };
}
const tryJson = s => { try { return JSON.parse(s); } catch (e) { return null; } };
// 아직 끝나지 않은 {"ko":"… 에서 지금까지 온 글
function partialField(rest, key) {
  const m = new RegExp('"' + key + '"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)').exec(rest || '');
  if (!m) return '';
  const v = tryJson('"' + m[1] + '"');
  return typeof v === 'string' ? v : m[1].replace(/\\u[0-9a-fA-F]{0,3}$/, '').replace(/\\n/g, ' ').replace(/\\(.)/g, '$1');
}
function cleanOpt(x) {
  if (!x || typeof x !== 'object') return null;
  const unq = s => squash(String(s == null ? '' : s)).replace(/^["“”']+|["“”]+$/g, '').trim();
  const en = clip(unq(x.en), 260), ko = clip(unq(x.ko), 240), tag = clip(unq(x.tag), 10);
  if (!/[A-Za-z]/.test(en) || hasHangul(en) || !ko) return null;
  return { tag, en, ko };
}
// 겹치는 보기와 이미 보여 준 보기(avoid)를 뺀다
function uniqOpts(list, max = 6, avoid = []) {
  const seen = new Set(avoid.map(o => wordsOf(o.en || o).join(' '))), out = [];
  for (const x of list) {
    const o = cleanOpt(x);
    if (!o) continue;
    const k = wordsOf(o.en).join(' ');
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(o);
    if (out.length >= max) break;
  }
  return out;
}
// { ko 번역(오는 중이면 지금까지), koDone, en, opts }
function parseTurn(text, max = 6, avoid = []) {
  const { objs, rest } = scanObjects(text), out = { ko: '', koDone: false, en: '', opts: [] }, list = [];
  const eat = o => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(eat); return; }
    for (const k of ['options', 'replies', 'opts', 'answers']) if (Array.isArray(o[k])) o[k].forEach(x => list.push(x));
    if (o.tag != null || (typeof o.en === 'string' && typeof o.ko === 'string' && out.ko)) { if (typeof o.en === 'string') { list.push(o); return; } }
    if (typeof o.ko === 'string' && !out.ko) { out.ko = squash(o.ko); out.koDone = true; }
    if (typeof o.en === 'string' && !out.en) out.en = squash(o.en);
  };
  for (const s of objs) eat(tryJson(s));
  if (!out.ko && !/"tag"\s*:/.test(rest)) { out.ko = squash(partialField(rest, 'ko')); }
  if (!hasHangul(out.ko)) { out.ko = ''; out.koDone = false; }
  if (hasHangul(out.en)) out.en = '';
  out.opts = uniqOpts(list, max, avoid);
  return out;
}
// 계속 듣기의 답: {"n":토막 번호,"en":"…","ko":"…"} 한 줄이 한 문장. 같은 번호가 여럿이면 그 토막에 문장이 여럿 든 것
// → [{ n, en, ko, enDone, koDone }]. 오고 있는 마지막 줄도 담는다. count 는 보낸 토막 수
function parseLines(text, count = 1) {
  const { objs, rest } = scanObjects(text), out = [];
  let seq = 0;
  const add = (o, enDone, koDone) => {
    const en = squash(o.en), ko = squash(o.ko);
    if (!en && !ko) return;
    seq++;
    const n = parseInt(o.n, 10) || (count === 1 ? 1 : seq), last = out[out.length - 1];
    if (n < 1 || n > count || last && last.n === n && en && last.en === en) return;   // 없는 번호, 똑같은 줄을 두 번 준 것
    out.push({ n, en: hasHangul(en) ? '' : en, ko: hasHangul(ko) ? ko : '', enDone, koDone });
  };
  const eat = o => {
    if (!o || typeof o !== 'object') return;
    const list = Array.isArray(o) ? o : ['lines', 'pieces', 'sentences', 'items'].map(k => o[k]).find(Array.isArray);
    if (list) list.forEach(eat); else add(o, true, true);
  };
  for (const s of objs) eat(tryJson(s));
  if (/"(en|ko)"\s*:/.test(rest)) add({ n: (/"n"\s*:\s*"?(\d+)/.exec(rest) || [])[1], en: partialField(rest, 'en'), ko: partialField(rest, 'ko') }, /"en"\s*:\s*"(?:[^"\\]|\\.)*"/.test(rest), false);
  return out;
}
// 번역만 달라고 한 답(글 한 줄): 감싼 따옴표·머리말을 뗀다
function plainKo(text) {
  const s = squash(String(text || '').replace(/```[a-z]*/gi, ' ')).replace(/^(번역|korean|translation)\s*[:：]\s*/i, '').replace(/^["“”']+|["“”']+$/g, '').trim();
  return hasHangul(s) ? clip(s, 1200) : '';
}
