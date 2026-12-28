// ───────────────────────── Claude 답 읽기: 한 줄에 하나씩 오는 JSON 을 오는 대로 푼다 ─────────────────────────
// 차례: {"ko": 우리말 번역} → {"ja": 문장 부호를 넣은 일본어} → {"tag","ja","yomi","ko"} 답 보기 여러 개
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
// 읽는 소리는 가나여야 한다. 한자가 섞였거나 숫자가 남았으면 버린다(틀린 발음을 보이느니 안 보이는 것이 낫다)
const cleanYomi = (s, max = 200) => { const y = unquote(s).replace(/[．.]/g, '').replace(/[、，,]\s*/g, '、 ').trim(); return /[ぁ-ゖァ-ヺ]/.test(y) && /^[ぁ-ゖァ-ヺー\s、。？！?!・+〜]+$/.test(y) ? clip(y, max) : ''; };
function cleanOpt(x) {
  if (!x || typeof x !== 'object') return null;
  const ja = clip(tightJa(unquote(x.ja)), 160), ko = clip(unquote(x.ko), 240), tag = clip(unquote(x.tag), 10);
  if (!hasJa(ja) || hasHangul(ja) || !hasHangul(ko)) return null;
  return { tag, ja, yomi: cleanYomi(x.yomi), ko };
}
// 겹치는 보기와 이미 보여 준 보기(avoid)를 뺀다
function uniqOpts(list, max = 6, avoid = []) {
  const seen = new Set(avoid.map(o => bareJa(o.ja || o))), out = [];
  for (const x of list) {
    const o = cleanOpt(x);
    if (!o) continue;
    const k = bareJa(o.ja);
    if (!k || seen.has(k)) continue;
    seen.add(k); out.push(o);
    if (out.length >= max) break;
  }
  return out;
}
// { ko 번역(오는 중이면 지금까지), koDone, ja, opts }
function parseTurn(text, max = 6, avoid = []) {
  const { objs, rest } = scanObjects(text), out = { ko: '', koDone: false, ja: '', opts: [] }, list = [];
  const eat = o => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(eat); return; }
    for (const k of ['options', 'replies', 'opts', 'answers']) if (Array.isArray(o[k])) o[k].forEach(x => list.push(x));
    if (o.tag != null || o.yomi != null || (typeof o.ja === 'string' && typeof o.ko === 'string' && out.ko)) { if (typeof o.ja === 'string') { list.push(o); return; } }
    if (typeof o.ko === 'string' && !out.ko) { out.ko = squash(o.ko); out.koDone = true; }
    if (typeof o.ja === 'string' && !out.ja) out.ja = tightJa(o.ja);
  };
  for (const s of objs) eat(tryJson(s));
  if (!out.ko && !/"(?:tag|yomi)"\s*:/.test(rest)) { out.ko = squash(partialField(rest, 'ko')); }
  if (!hasHangul(out.ko)) { out.ko = ''; out.koDone = false; }
  if (hasHangul(out.ja) || !hasJa(out.ja)) out.ja = '';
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
  return out.filter(x => hasHangul(x.ko) || /\d/.test(x.ko) && !hasJa(x.ko) && !/[a-z]{3}/i.test(x.ko));   // 일본어나 영어로 답한 줄은 버린다(다시 묻게)
}
// 번역만 달라고 한 답(글 한 줄): 감싼 따옴표·머리말을 뗀다
function plainKo(text) {
  const s = squash(String(text || '').replace(/```[a-z]*/gi, ' ')).replace(/^(번역|korean|translation)\s*[:：]\s*/i, '').replace(/^["“”']+|["“”']+$/g, '').trim();
  return hasHangul(s) ? clip(s, 1200) : '';
}
// 자동 말하기의 답: {"ja": 소리 낼 일본어} 줄과 {"yomi": 읽는 소리} 줄 → { ja, yomi, bad 소리 내면 안 되는 답(물음표 하나, 우리말·영어로 답함) }
// ja 는 그 줄이 다 온 뒤에만 준다(오다 만 말을 소리 내지 않게). end 답이 끝났는지: JSON 으로 주지 않고 글로만 준 것은 끝난 뒤에 읽는다(여러 줄이면 이어 붙이고, 맨 끝의 가나뿐인 줄은 읽는 소리)
const NOW_MAX = 700;
function parseNow(text, end) {
  const { objs, rest } = scanObjects(text), got = objs.map(tryJson).filter(o => o && typeof o === 'object'), pick = k => { const o = got.find(x => typeof x[k] === 'string'); return o ? o[k] : null; };
  let ja = pick('ja'), yomi = pick('yomi');
  if (ja === null && end) {
    const rows = String(objs.length ? rest : text || '').replace(/```[a-z]*/gi, '\n').split('\n').map(x => x.replace(/^\s*(?:日本語|翻訳|japanese|translation|ja)\s*[:：]\s*/i, '').trim()).filter(x => x && !/^[{}[\]]+$/.test(x));
    const last = rows[rows.length - 1] || '', main = rows.slice(0, -1).join(''), flat = x => bareJa(x).replace(/[はわへえをお]/g, '');      // 읽는 소리는 한자로 쓴 글보다 짧지 않다. 짧으면 이어지는 말이다
    if (main && cleanYomi(last) && bareJa(last).length >= bareJa(main).length && (/[一-鿿]/.test(main) || flat(main) === flat(last))) yomi = rows.pop();
    ja = rows.some(x => /[{}]|"(?:ja|yomi)"/.test(x)) ? '' : rows.join('');      // 오다 만 JSON 은 말이 아니다
  }
  if (ja === null) return { ja: '', yomi: '', bad: !!end };
  const s = clip(tightJa(unquote(ja)), NOW_MAX), ok = hasJa(s) && !hasHangul(s);
  return { ja: ok ? s : '', yomi: ok && yomi ? cleanYomi(yomi, NOW_MAX) : '', bad: !ok };
}
