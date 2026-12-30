// ───────────────────────── 지금에 맞는 말: 날짜·명절·요일·하루의 때 ─────────────────────────
// 표는 src/data/now.txt. 위에 있는 것이 먼저다
const DAY_MS = 864e5;
// 음력은 브라우저에 든 우리나라 음력(dangi)으로 센다. 없는 브라우저면 명절 말만 건너뛴다
const LUNAR = (() => { try { const f = new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Seoul' }); return f.resolvedOptions().calendar === 'dangi' ? f : null; } catch (e) { return null; } })();
function lunarOf(d) {
  if (!LUNAR) return '';
  const o = {};
  for (const x of LUNAR.formatToParts(d)) o[x.type] = x.value;
  return /^\d+$/.test(o.month) ? `${o.month}/${o.day}` : '';      // 윤달(‘4bis’)은 명절이 아니다
}
const FEST = { seol: '1/1', chu: '8/15' }, FEST_MEMO = new Map();
// 명절까지 며칠: 이레 전이면 -7, 이틀 뒤면 2, 열흘 안에 없으면 null
function festGap(d, name) {
  const key = `${name}|${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  if (!FEST_MEMO.has(key)) {
    const noon = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime();
    let gap = null;
    for (let i = 0; i <= 10 && gap === null; i++) for (const s of i ? [i, -i] : [0]) if (lunarOf(new Date(noon + s * DAY_MS)) === FEST[name]) { gap = s ? -s : 0; break; }
    FEST_MEMO.set(key, gap);
  }
  return FEST_MEMO.get(key);
}
function whenFits(cond, d) {
  let m = /^(\d+)\/(\d+)-(\d+)\/(\d+)$/.exec(cond);
  if (m) { const x = (d.getMonth() + 1) * 100 + d.getDate(); return x >= m[1] * 100 + +m[2] && x <= m[3] * 100 + +m[4]; }
  m = /^(seol|chu)([+-]\d+)\.\.([+-]\d+)$/.exec(cond);
  if (m) { const g = festGap(d, m[1]); return g !== null && g >= +m[2] && g <= +m[3]; }
  const w = d.getDay(), h = d.getHours() + d.getMinutes() / 60;
  return { mon: w === 1, fri: w === 5, weekend: w === 0 || w === 6, am: h >= 6 && h < 11, noon: h >= 11 && h < 13, pm: h >= 14 && h < 18, eve: h >= 17.5 && h < 22 }[cond] === true;
}
const nowLines = (d, lv) => NOW.filter(x => x.lv.includes(lv) && x.when.every(c => whenFits(c, d)));
const NOW_TAG = '오늘 어울리는 말';
const DOW = ['일', '월', '화', '수', '목', '금', '토'], hourName = h => (h < 6 ? '새벽' : h < 11 ? '아침' : h < 14 ? '점심때' : h < 18 ? '오후' : h < 21 ? '저녁' : '밤');
const whenLabel = d => `${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일 ${hourName(d.getHours())}`;
