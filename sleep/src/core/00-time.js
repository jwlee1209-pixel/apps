// ───────────────────────── 시각과 날짜(화면 없이 도는 부분) ─────────────────────────
// 하룻밤은 ‘저녁의 날짜’로 부른다: 30일 밤 11시에 누워도, 31일 0시 20분에 누워도 30일 밤. 낮 12시에 다음 밤으로 넘어간다
// 시각은 그날 0시부터의 분(0~1439)으로 다룬다
const MIN = 60000, HOUR = 3600000, DAYM = 1440;
const p2 = n => String(n).padStart(2, '0');
const mod = (a, n) => ((a % n) + n) % n;
const idOf = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const nightId = ms => idOf(new Date(ms - 12 * HOUR));
const dateOf = id => { const [y, m, d] = id.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };      // 같은 날 두 번째 잠은 id 뒤에 ~2 가 붙는다
const addDays = (id, n) => { const d = dateOf(id); d.setDate(d.getDate() + n); return idOf(d); };
// 그 밤의 min 분이 가리키는 때(낮 12시 앞의 시각은 이튿날 아침)
const atMin = (id, min) => { const d = dateOf(id); d.setDate(d.getDate() + (min < 720 ? 1 : 0)); d.setHours(Math.floor(min / 60), min % 60, 0, 0); return +d; };
const minOf = ms => { const d = new Date(ms); return d.getHours() * 60 + d.getMinutes(); };
const WEEK = '일월화수목금토';
const dayText = id => { const d = dateOf(id); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEK[d.getDay()]}요일`; };
// 1350 → ‘밤 10시 30분’
function clockText(min) {
  min = mod(Math.round(min), DAYM);
  const h = Math.floor(min / 60), m = min % 60;
  const part = h === 0 ? '밤' : h < 5 ? '새벽' : h < 11 ? '아침' : h < 12 ? '오전' : h < 13 ? '낮' : h < 18 ? '오후' : h < 21 ? '저녁' : '밤';
  return `${part} ${h % 12 || 12}시${m ? ` ${m}분` : ''}`;
}
const clockAt = ms => clockText(minOf(ms));
// 길이: 432 → ‘7시간 12분’
function lenText(min) {
  min = Math.max(0, Math.round(min));
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h}시간${m ? ` ${m}분` : ''}` : `${m}분`;
}
const NUMK = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const times = n => (n > 0 && n <= 10 ? `${NUMK[n]} 번` : `${n}번`);
// 받침에 맞는 조사: josa('물', '을/를') → ‘물을’
function josa(w, pair) {
  const [a, b] = pair.split('/'), c = String(w).trim().slice(-1).charCodeAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) { const t = (c - 0xac00) % 28; return w + (t && !(a === '으로' && t === 8) ? a : b); }
  if (/[0-9]$/.test(w)) return w + ('013678'.includes(String(w).slice(-1)) && !(a === '으로' && /[178]$/.test(w)) ? a : b);
  return w + b;
}
