// ───────────────────────── 공부 기록 ─────────────────────────
// cards: 열쇠 → [안정, 어려움, 마지막에 본 때, 다음에 볼 때, 본 횟수, 틀린 횟수, 1이면 ‘아는 글자’로 골라낸 것]. 때는 분
// 열쇠의 첫 글자: r 글자 읽기(훈음) · w 글자 쓰기 · m 낱말 독음 · q 낱말 쓰기 · i 성어 · o 상대자 · s 유의자 · y 약자 · b 부수 · l 장단음 · h 동음이의어 · v 뜻풀이 · n 필순 · p 상대되는 낱말 · e 비슷한 낱말
const KINDS = 'rwmqiosyblhvnpe', KIND_TYPE = { p: 'opp', e: 'syn', r: 'hun', w: 'wri', m: 'eum', q: 'wri', i: 'idi', o: 'opp', s: 'syn', y: 'yak', b: 'rad', l: 'gil', h: 'hom', v: 'mean', n: 'ord' };
const TYPE_KIND = { hun: 'r', eum: 'm', wri: 'q', idi: 'i', opp: 'o', syn: 's', yak: 'y', rad: 'b', gil: 'l', hom: 'h', mean: 'v', ord: 'n' };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const ymdOk = s => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
// 하루는 새벽 4시에 바뀐다(밤 12시를 넘겨 공부해도 같은 날)
const DAY_AT = 4 * 60;
const dayKey = min => ymd(new Date((min - DAY_AT) * 60000));
const dayStart = min => { const d = new Date((min - DAY_AT) * 60000); d.setHours(4, 0, 0, 0); return Math.round(d.getTime() / 60000); };
const addDays = (min, n) => { const d = new Date(min * 60000); d.setDate(d.getDate() + n); return Math.round(d.getTime() / 60000); };
const minOfYmd = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(new Date(y, m - 1, d, 4).getTime() / 60000); };
const daysBetween = (a, b) => Math.round((b - a) / DAY);

function freshStore(x) {
  x = isObj(x) ? x : {};
  const st = { v: 1 };
  // goal 목표 급수(0~12, -1 아직 안 고름), exam 시험 보는 날, per 하루 새 글자, perW 하루 새 쓰기, theme 밝기, size 글자 크기, hand 쓰기 연습을 할지, limit 하루 복습 상한
  const s = Object.assign({ goal: -1, exam: '', per: 10, perW: 5, theme: '', size: 'm', hand: true, limit: 120 }, isObj(x.set) ? x.set : {});
  s.goal = clamp(Math.round(num(s.goal, -1)), -1, TOP); s.exam = ymdOk(s.exam) ? s.exam : ''; s.per = clamp(Math.round(num(s.per, 10)), 0, 60); s.perW = clamp(Math.round(num(s.perW, 5)), 0, 30);
  s.theme = ['', 'light', 'dark'].includes(s.theme) ? s.theme : ''; s.size = ['m', 'l'].includes(s.size) ? s.size : 'm'; s.hand = s.hand !== false; s.limit = clamp(Math.round(num(s.limit, 120)), 20, 999);
  st.set = s;
  st.cards = {};
  for (const [k, c] of Object.entries(isObj(x.cards) ? x.cards : {})) if (KINDS.includes(k[0]) && k.length > 1 && Array.isArray(c) && c.length >= 6 && c.every(Number.isFinite) && c[0] > 0) st.cards[k] = c;
  st.days = isObj(x.days) ? x.days : {};                               // 날 → [새로 배운 글자, 다시 보거나 푼 것, 그 가운데 맞은 것, 초, 새로 쓴 글자, 새 성어]
  st.types = isObj(x.types) ? x.types : {};                            // 유형 → 최근 결과 글자(1 맞음·0 틀림, 뒤가 새것, 40개까지)
  st.sift = isObj(x.sift) ? x.sift : {};                               // 급수 → [가려낸 수, 그 가운데 안 수]
  st.want = Array.isArray(x.want) ? x.want.filter(c => CH.has(c)) : [];       // 가려내기에서 모른다고 한 글자(먼저 배운다)
  st.place = isObj(x.place) && Number.isFinite(x.place.th) ? x.place : null;  // 실력 재기 { th 실력, sd, at 날, n 문항 }
  st.tests = Array.isArray(x.tests) ? x.tests.filter(t => isObj(t) && Number.isFinite(t.at)).slice(-60) : [];
  st.tips = isObj(x.tips) ? x.tips : {};
  return st;
}
const cardOf = (st, key) => { const c = st.cards[key]; return c ? { s: c[0], d: c[1], last: c[2], due: c[3], reps: c[4], laps: c[5], sift: !!c[6] } : null; };
const recallNow = (st, key, now) => { const c = st.cards[key]; return c ? recallOf(c[0], (now - c[2]) / DAY) : null; };
const r2 = v => Math.round(v * 100) / 100;

// ── 시험일 ── 남은 날(오늘이 시험일이면 0, 지났거나 없으면 null)
function daysLeft(st, now) { if (!st.set.exam) return null; const n = daysBetween(dayStart(now), minOfYmd(st.set.exam)); return n < 0 ? null : n; }
// 시험이 있으면 그 전에 한 번은 다시 보게 한다: 시험 뒤로 잡힌 것을 시험 1~10일 앞으로
function capDue(st, due, now, rnd) {
  const left = daysLeft(st, now); if (left === null || left < 2) return due;
  const x = minOfYmd(st.set.exam); if (due < x) return due;
  const back = 1 + Math.floor(rnd() * Math.min(10, Math.max(1, left * 0.4))), d = addDays(x, -back); return d > dayStart(now) ? d : due;
}
function touchDay(st, now, i, v = 1) { const k = dayKey(now), d = st.days[k] || (st.days[k] = [0, 0, 0, 0, 0]); d[i] = (d[i] || 0) + v; return d; }
function noteType(st, id, ok) { st.types[id] = ((st.types[id] || '') + (ok ? '1' : '0')).slice(-40); }
// 하나를 풀고 점수를 매긴다. 돌려주는 것은 다음에 볼 날까지의 날수
function gradeCard(st, key, g, now, rnd = Math.random) {
  const c = cardOf(st, key), n = fsrsNext(c, g, now), today = dayStart(now), again = c && dayKey(c.last) === dayKey(now) && c.reps > 0;
  let days = Math.max(1, Math.round(n.s * (n.s < 2.5 ? 1 : 0.94 + rnd() * 0.12))); days = Math.min(days, 365);
  const due = capDue(st, addDays(today, days), now, rnd);
  st.cards[key] = [r2(n.s), r2(n.d), now, due, (c ? c.reps : 0) + 1, (c ? c.laps : 0) + (g === 1 ? 1 : 0)];
  if (!c && key[0] === 'r') touchDay(st, now, 0); else if (!c && key[0] === 'w') touchDay(st, now, 4); else if (!again) { touchDay(st, now, 1); if (g > 1) touchDay(st, now, 2); }
  if (!c && key[0] === 'i') touchDay(st, now, 5);
  const w = st.want.indexOf(key.slice(1)); if (key[0] === 'r' && w >= 0) st.want.splice(w, 1);
  return daysBetween(today, due);
}
// 가려내기: 안다고 한 글자는 두 주~두 달 사이에 한 번 확인하도록 넣고, 모른다고 한 글자는 먼저 배울 차례에 넣는다
function siftKnown(st, c, now, rnd = Math.random) { const key = 'r' + c; if (st.cards[key]) return; st.cards[key] = [40, 5, now, capDue(st, addDays(dayStart(now), 14 + Math.floor(rnd() * 47)), now, rnd), 1, 0, 1]; }
function siftNote(st, c, known) { const lv = CH.get(c).lv, a = st.sift[lv] || (st.sift[lv] = [0, 0]); a[0]++; if (known) a[1]++; if (!known && !st.want.includes(c) && !st.cards['r' + c]) st.want.push(c); }

// 글자판의 진하기 0(아직)~5(오래 안 잊음)
function inkOf(st, c, now) {
  const k = st.cards['r' + c]; if (!k) return 0;
  const s = k[0], lv = s < 2 ? 1 : s < 7 ? 2 : s < 21 ? 3 : s < 60 ? 4 : 5;
  return recallOf(s, (now - k[2]) / DAY) < 0.75 ? Math.max(1, lv - 1) : lv;
}
// 잇달아 공부한 날수(오늘 아직이면 어제까지)
function streakOf(st, now) { let n = 0, d = dayStart(now); const on = m => { const x = st.days[dayKey(m + DAY_AT)]; return !!x && x[0] + x[1] + (x[4] || 0) > 0; }; if (!on(d)) d = addDays(d, -1); while (on(d)) { n++; d = addDays(d, -1); } return n; }
