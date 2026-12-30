// ───────────────────────── Claude 답 읽기: 한 줄에 하나, 칸은 | ─────────────────────────
// 오는 대로 읽으므로, 아직 끝나지 않은 마지막 줄은 done 이 참일 때만 읽는다
// 모델이 번호나 줄표를 붙이거나 따옴표로 싸도 읽는다. 칸이 모자란 줄은 버린다
const cleanCell = s => squash(s).replace(/^(?:[-*•·]\s+|\d+[.)]\s+)/, '').replace(/^["'“‘]+|["'”’]+$/g, '').replace(/\*\*/g, '').trim();
function rowsOf(text, done) {
  const all = String(text || '').replace(/\r/g, '').split('\n'), use = done ? all : all.slice(0, -1);
  return use.map(l => l.trim()).filter(l => l.includes('|') && !/^\|?[\s|:-]+\|?$/.test(l)).map(l => l.replace(/^\||\|$/g, '').split('|').map(cleanCell));
}
const SAY_MAX = 120;      // 이보다 긴 말은 흘깃 보고 말할 수 없다
const okSay = s => !!s && s.length <= SAY_MAX && /[가-힣]/.test(s) && !/당신/.test(s);
// 겹치는 말 빼기. avoid 이미 보여 준 말들
function uniqSay(list, avoid = []) {
  const seen = avoid.map(x => bareKo(x.s || x)), out = [];
  for (const o of list) { const k = bareKo(o.s); if (!k || seen.includes(k)) continue; seen.push(k); out.push(o); }
  return out;
}
// 답 보기: { who '' 모름·'me'·'you'(이어 듣기), m 이런 뜻일 수 있어요, opts [{ tag, s }] }
function parseReply(text, done) {
  const out = { who: '', m: '', opts: [] };
  for (const r of rowsOf(text, done)) {
    if (r[0] === '누구') { out.who = /나/.test(r[1] || '') ? 'me' : 'you'; continue; }
    if (r[0] === '뜻') { const m = r.slice(1).join(' ').trim(); if (m && !/^[-–—.]*$/.test(m)) out.m = clip(m, 120); continue; }
    if (r.length === 2 && okSay(r[1])) out.opts.push({ tag: clip(r[0], 12), s: r[1] });
  }
  out.opts = uniqSay(out.opts);
  return out;
}
// 속마음 → 건넬 말: { stop 말보다 도움이 먼저인 글인지, opts, tip }
function parseMind(text, done) {
  const out = { stop: false, opts: [], tip: '' };
  for (const r of rowsOf(text, done)) {
    if (r[0] === '멈춤') { out.stop = true; continue; }
    if (r[0] === '요령') { const t = r.slice(1).join(' ').trim(); if (t && !/^[-–—.]*$/.test(t)) out.tip = clip(t, 120); continue; }
    if (r.length === 2 && okSay(r[1])) out.opts.push({ tag: clip(r[0], 12), s: r[1] });
  }
  out.opts = uniqSay(out.opts);
  return out;
}
// 여는 말 한 줄: 문장 | 까닭 | 짧은 답 | 이어 할 말 | 긴 답 | 이어 할 말
function openOf(c) {
  if (c.length < 2 || !okSay(c[0])) return null;
  const o = { s: c[0], ai: true };
  if (c[1] && !/^[-–—]*$/.test(c[1])) o.why = clip(c[1], 80);
  if (c.length >= 6 && okSay(c[3]) && okSay(c[5]) && c[2] && c[4]) { o.a = [clip(c[2], 80), c[3]]; o.b = [clip(c[4], 80), c[5]]; }
  return o;
}
const parseOpen = (text, done) => uniqSay(rowsOf(text, done).map(c => openOf(c[0] === '열기' ? c.slice(1) : c)).filter(Boolean));
// 직접 적은 자리 하나: { tip, open, more, end }
function parsePlace(text, done) {
  const out = { tip: '', open: [], more: [], end: [] };
  for (const r of rowsOf(text, done)) {
    if (r[0] === '요령') out.tip = clip(r.slice(1).join(' ').trim(), 100);
    else if (r[0] === '열기') { const o = openOf(r.slice(1)); if (o) { delete o.ai; out.open.push(o); } } else if (r[0] === '잇기' && r.length >= 3 && okSay(r[2])) out.more.push({ tag: clip(r[1], 12), s: r[2] });
    else if (r[0] === '맺기' && okSay(r[1])) out.end.push({ s: r[1] });
  }
  for (const k of ['open', 'more', 'end']) out[k] = uniqSay(out[k]);
  return out;
}
// 연습 상대가 한 말: 앞에 붙은 ‘상대:’와 따옴표, 몸짓 설명(괄호)을 뺀다
const cleanTalk = t => squash(String(t || '').replace(/\([^)]*\)|\*[^*]*\*/g, ' ')).replace(/^(?:상대|나)\s*[:：]\s*/, '').replace(/^["'“‘]+|["'”’]+$/g, '').trim();
// 연습 뒤 돌아보기: [{ k 'good'·'next'·'say', t }]
const parseCoach = text => rowsOf(text, true).map(r => ({ k: { '잘한 점': 'good', '다음에는': 'next', '이렇게도': 'say' }[r[0]], t: clip(r.slice(1).join(' ').trim(), 160) })).filter(x => x.k && x.t);
