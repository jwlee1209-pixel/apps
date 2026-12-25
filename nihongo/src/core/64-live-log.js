// ───────────────────────── 실시간 자막: 들은 말 남기기 ─────────────────────────
// 한 번 들은 것 = { id, t 시작한 때(ms), u 마지막으로 들은 때(ms), sec 들은 시간(초), src 'mic'·'tab'·'tube', name, lines: [{ id, s, e(초), ja, ko, by 옮긴 곳 }] }
const LOG_MAX = 20, LOG_CHARS = 300000;   // 같은 사이트의 앱들이 저장 칸을 나눠 쓰므로 욕심내지 않는다
const talkName = t => { const d = new Date(t); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}에 들은 말`; };
const r1 = x => Math.round((+x || 0) * 10) / 10;
const packTalk = T => ({ id: T.id, t: T.t, u: T.u || T.t, sec: Math.round(T.sec || 0), src: T.src, name: T.name, l: T.lines.map(x => [r1(x.s), r1(x.e), x.ja, x.by ? x.ko || '' : '', x.by || '']) });   // 오다 만 번역은 남기지 않는다
function unpackTalk(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.l) || !p.id) return null;
  return { id: String(p.id), t: +p.t || 0, u: +p.u || +p.t || 0, sec: +p.sec || 0, src: ['tab', 'tube'].includes(p.src) ? p.src : 'mic', name: String(p.name || talkName(+p.t || 0)),
    lines: p.l.filter(a => Array.isArray(a) && a[2]).map((a, i) => ({ id: `${p.id}.${i}`, s: +a[0] || 0, e: +a[1] || 0, ja: String(a[2]), ko: String(a[3] || ''), by: String(a[4] || '') })) };
}
// 새것부터 LOG_MAX 개, 글자 수 LOG_CHARS 안에서만 남긴다(맨 앞의 것은 늘 남긴다)
function trimTalks(list, max = LOG_MAX, chars = LOG_CHARS) {
  let sum = 0;
  return list.slice(0, max).filter((T, i) => { sum += T.lines.reduce((a, x) => a + x.ja.length + (x.ko || '').length + 24, 60); return i === 0 || sum <= chars; });
}
const clockOf = sec => { const s = Math.max(0, Math.floor(sec || 0)), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60, ss = String(s % 60).padStart(2, '0'); return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`; };
const talkText = T => `${T.name}\n\n${T.lines.map(x => `[${clockOf(x.s)}] ${x.ja}${x.ko ? '\n' + x.ko : ''}`).join('\n\n')}\n`;
// 줄마다 끝은 다음 줄이 시작하기 전까지(적어도 1초)
const cueEnd = (L, i) => { const x = L[i], n = L[i + 1]; let e = Math.max(x.e, x.s + 1); if (n && n.s > x.s) e = Math.min(Math.max(e, x.s + 1), n.s); return Math.max(e, x.s + 0.5); };
const srtTime = sec => { const ms = Math.round(sec * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
const talkSrt = T => T.lines.map((x, i) => `${i + 1}\n${srtTime(x.s)} --> ${srtTime(cueEnd(T.lines, i))}\n${x.ja}${x.ko ? '\n' + x.ko : ''}\n`).join('\n');
// ‘한 줄씩 공부’로 넘길 대사
const talkCues = T => T.lines.map((x, i) => ({ s: x.s, e: cueEnd(T.lines, i), ja: x.ja, ko: x.ko || '', song: false, mk: '', who: '' }));
