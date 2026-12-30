// 지어낸 기록: 급수 goal 을 준비하며 며칠 공부한 사람. 화면 시험과 설치 창 사진(tools/shots.js)에 쓴다
const c = require('./load.js');
const seeded = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let x = Math.imul(a ^ a >>> 15, 1 | a); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
const rnd = seeded(5);
function made(goal, { days = 12, exam = '', known = 3 } = {}) {
  const now0 = Math.floor(Date.now() / 60000), s = c.freshStore({ set: { goal, exam } }), from = c.dayStart(now0) + 900 - days * 1440; for (const o of c.CLIST) if (o.lv <= known && o.lv <= goal) c.siftKnown(s, o.c, from, rnd);
  for (let d = 0; d < days; d++) { const now = from + d * 1440, p = c.planOf(s, now); for (const k of p.due) c.gradeCard(s, k, rnd() < 0.85 ? 3 : 1, now, rnd); for (const o of c.newChars(s).slice(0, p.fresh)) { c.siftNote(s, o.c, false); c.gradeCard(s, 'r' + o.c, 3, now, rnd); } for (const o of c.newWrites(s).slice(0, p.wfresh)) c.gradeCard(s, 'w' + o.c, 3, now, rnd); for (const ty of c.pickTypes(s, 10, rnd)) c.noteType(s, ty, rnd() < 0.7); c.touchDay(s, now, 3, 600); } return s;
}
module.exports = { made, seeded, rnd };
