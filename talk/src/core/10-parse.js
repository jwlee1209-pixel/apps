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
// 계속 듣기의 답: ‘토막 번호|우리말’이 한 줄씩 → [{ n, ko, done }]. 오고 있는 마지막 줄도 담는다(done 아님). count 는 보낸 토막 수
function parseLive(text, count = 1) {
  const out = [], rows = String(text || '').replace(/```[a-z]*/gi, '').split('\n'), un = s => squash(s).replace(/^["“”']+|["“”']+$/g, '').trim();
  rows.forEach((row, i) => {
    const m = /^\s*[[(#]?(\d{1,2})\s*[|｜.:)\]]+\s*(.*)$/.exec(row), n = m ? +m[1] : 0, last = out[out.length - 1], done = i < rows.length - 1;
    if (n >= 1 && n <= count && (!last || n >= last.n)) { if (last && last.n === n) { last.ko = squash(last.ko + ' ' + un(m[2])); last.done = done; } else { if (last) last.done = true; out.push({ n, ko: un(m[2]), done }); } }
    else if (hasHangul(row) && !/^\s*[[(#]?\d{1,2}\s*[|｜]/.test(row)) { if (last) { last.ko = squash(last.ko + ' ' + un(row)); last.done = done; } else if (count === 1) out.push({ n: 1, ko: un(row), done }); }   // 번호를 빼먹었거나 줄을 바꿔 쓴 것(없는 번호를 단 줄은 버린다 — 앞줄에 붙이면 엉뚱한 번역이 된다)
  });
  return out.filter(x => hasHangul(x.ko) || /\d/.test(x.ko) && !/[a-z]{3}/i.test(x.ko));   // 영어로 답한 줄은 버린다(다시 묻게)
}
// 번역만 달라고 한 답(글 한 줄): 감싼 따옴표·머리말을 뗀다
function plainKo(text) {
  const s = squash(String(text || '').replace(/```[a-z]*/gi, ' ')).replace(/^(번역|korean|translation)\s*[:：]\s*/i, '').replace(/^["“”']+|["“”']+$/g, '').trim();
  return hasHangul(s) ? clip(s, 1200) : '';
}
// 영어 한마디만 달라고 한 답: 감싼 것과 머리말, 덧붙인 설명 줄을 뗀다. 영어가 없거나(물음표 하나는 ‘무슨 말인지 모르겠다’는 뜻) 우리말이 섞였으면 ''
function plainEn(text) {
  const j = scanObjects(text).objs.map(tryJson).find(x => x && typeof x.en === 'string');
  const rows = String(j ? j.en : text || '').replace(/```[a-z]*/gi, '\n').split('\n').map(squash).filter(r => r && !/^[(*[]|^(note|explanation)\b.*:/i.test(r));
  const s = squash(rows.join(' ')).replace(/^(english|translation|en)\s*[:：]\s*/i, '').replace(/^["“”']+|["“”]+$/g, '').trim();
  return /[A-Za-z0-9]/.test(s) && !hasHangul(s) ? clip(s, 1500) : '';
}
