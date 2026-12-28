// ───────────────────────── Claude 답 읽기: 한 줄에 하나씩 오는 JSON 을 오는 대로 푼다 ─────────────────────────
// 차례: {"ko": 우리말 번역} → {"zh": 문장 부호를 고친 중국어} → {"tag","zh","ko"} 답 보기 여러 개. 읽는 소리는 받지 않고 앱이 만든다(04-pinyin.js)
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
const unquote = s => squash(String(s == null ? '' : s)).replace(/^["“”'「『]+|["“”」』]+$/g, '').trim();
function cleanOpt(x) {
  if (!x || typeof x !== 'object') return null;
  const zh = clip(tightZh(unquote(x.zh)), 160), ko = clip(unquote(x.ko), 240), tag = clip(unquote(x.tag), 10);
  if (!hasZh(zh) || hasHangul(zh) || !hasHangul(ko)) return null;
  return { tag, zh, ko };
}
// 겹치는 보기와 이미 보여 준 보기(avoid)를 뺀다
function uniqOpts(list, max = 6, avoid = []) {
  const seen = new Set(avoid.map(o => bareZh(o.zh || o))), out = [];
  for (const x of list) {
    const o = cleanOpt(x);
    if (!o) continue;
    const k = bareZh(o.zh);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(o);
    if (out.length >= max) break;
  }
  return out;
}
// { ko 번역(오는 중이면 지금까지), koDone, zh, opts }
function parseTurn(text, max = 6, avoid = []) {
  const { objs, rest } = scanObjects(text), out = { ko: '', koDone: false, zh: '', opts: [] }, list = [];
  const eat = o => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(eat); return; }
    for (const k of ['options', 'replies', 'opts', 'answers']) if (Array.isArray(o[k])) o[k].forEach(x => list.push(x));
    if (o.tag != null || (typeof o.zh === 'string' && typeof o.ko === 'string' && out.ko)) { if (typeof o.zh === 'string') { list.push(o); return; } }
    if (typeof o.ko === 'string' && !out.ko) { out.ko = squash(o.ko); out.koDone = true; }
    if (typeof o.zh === 'string' && !out.zh) out.zh = tightZh(o.zh);
  };
  for (const s of objs) eat(tryJson(s));
  if (!out.ko && !/"tag"\s*:/.test(rest)) { out.ko = squash(partialField(rest, 'ko')); }
  if (!hasHangul(out.ko)) { out.ko = ''; out.koDone = false; }
  if (hasHangul(out.zh) || !hasZh(out.zh)) out.zh = '';
  out.opts = uniqOpts(list, max, avoid);
  return out;
}
// 계속 듣기의 답: ‘토막 번호|우리말’이 한 줄씩 → [{ n, ko, done }]. 오고 있는 마지막 줄도 담는다(done 아님). count 는 보낸 토막 수
function parseLive(text, count = 1) {
  const out = [], rows = String(text || '').replace(/```[a-z]*/gi, '').split('\n'), un = s => squash(s).replace(/^["“”']+|["“”']+$/g, '').trim();
  rows.forEach((row, i) => {
    const m = /^\s*[[(#]?(\d{1,2})\s*[|｜.:)\]]+\s*(.*)$/.exec(row), n = m ? +m[1] : 0, last = out[out.length - 1], done = i < rows.length - 1;
    if (n >= 1 && n <= count && (!last || n >= last.n)) { if (last && last.n === n) { last.ko = squash(last.ko + ' ' + un(m[2])); last.done = done; } else { if (last) last.done = true; out.push({ n, ko: un(m[2]), done }); } }
    else if (hasHangul(row) && !/^\s*[[(#]?\d{1,2}\s*[|｜]/.test(row)) { if (last) { last.ko = squash(last.ko + ' ' + un(row)); last.done = done; } else if (count === 1) out.push({ n: 1, ko: un(row), done }); }      // 번호를 빼먹었거나 줄을 바꿔 쓴 것(없는 번호를 단 줄은 버린다)
  });
  return out.filter(x => hasHangul(x.ko) || /\d/.test(x.ko) && !hasZh(x.ko) && !/[a-z]{3}/i.test(x.ko));      // 중국어나 영어로 답한 줄은 버린다(다시 묻게)
}
// 번역만 달라고 한 답(글 한 줄): 감싼 따옴표·머리말을 뗀다
function plainKo(text) {
  const s = squash(String(text || '').replace(/```[a-z]*/gi, ' ')).replace(/^(번역|korean|translation)\s*[:：]\s*/i, '').replace(/^["“”']+|["“”']+$/g, '').trim();
  return hasHangul(s) ? clip(s, 1200) : '';
}
// 자동 말하기: 바로 소리 낼 중국어 한 줄. 물음표 하나(말이 안 된다는 뜻)나 우리말이 섞인 것은 ''
function plainZh1(text) {
  const s = tightZh(String(text || '').replace(/```[a-z]*/gi, ' ').replace(/^\s*(?:中文|翻译|chinese|translation)\s*[:：]\s*/i, '').split('\n').map(x => x.trim()).filter(Boolean)[0] || '').replace(/^["“”'「『]+|["“”」』]+$/g, '').replace(/\s*[（(][^）)]*[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ][^）)]*[）)]\s*$/i, '').trim();
  return hasZh(s) && !hasHangul(s) ? clip(s, 300) : '';
}
