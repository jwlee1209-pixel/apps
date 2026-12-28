// ───────────────────────── 수: 들린 수 칩, 번역의 수와 견주기, 도드라지게 ─────────────────────────
// 금액·시각·날짜·번호는 번역을 거치지 않고 들린 외국어에서 바로 뽑아 보인다. 유럽 말에는 헷갈리는 수가 많다:
//  halb 7 = 6시 30분 · 1.200 € = 1,200유로 · 1. Stock·1er étage·primera planta = 우리나라식 2층 · quinze jours = 2주
// 낱말로 말한 수를 숫자로 바꾸는 것(digitsFo)과 칩의 꼴(NUM_CHIPS)은 src/lang/*/06-num.js
const comma = n => String(n).replace(/^\d+/, x => x.replace(/\B(?=(\d{3})+$)/g, ','));
const round2 = v => Math.round(v * 100) / 100;
const p2 = n => String(n).padStart(2, '0');
const NS = '[\\s\\u00a0\\u202f]';                          // 빈칸(좁은 빈칸도)
const N_FO = '(\\d{1,3}(?:[.\\u00a0\\u202f ]\\d{3})+(?:,\\d+)?|\\d+(?:[.,]\\d+)?)';        // 1.200,50 · 12,50 · 1 200
// 글로 적힌 수의 값. 유럽에서는 점이 천 자리, 쉼표가 소수점이다. 중남미 가운데 멕시코 쪽은 거꾸로 쓴다
function numVal(s) {
  s = String(s || '').replace(/[\s\u00a0\u202f]/g, '');
  if (WHO.place() === 'la' && /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(s)) return +s.replace(/,/g, '');
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(s)) return +s.replace(/\./g, '').replace(',', '.');
  return +s.replace(',', '.');
}
// 값 → 우리말 자리: 75000 → 75,000 · 1200000 → 120만 · 2500000 → 250만
const numKoOf = v => (v >= 1e6 && v % 1e4 === 0 ? (v >= 1e8 ? `${comma(Math.floor(v / 1e8))}억${v % 1e8 ? ` ${comma(v % 1e8 / 1e4)}만` : ''}` : comma(v / 1e4) + '만') : comma(round2(v)));
const moneyKo = (v, u) => `${Number.isInteger(v) ? numKoOf(v) : comma(v.toFixed(2))}${/[만억]$/.test(numKoOf(v)) ? ' ' : ''}${u}`;       // 12.50유로
// 시각 → { ko, v }. 오후의 24시간 꼴이면 우리가 쓰는 말도: 20시 15분(저녁 8시 15분)
function clockKo(h, m = 0, part = '') {
  h = +h; m = +m;
  const mm = m ? ` ${m}분` : '';
  if (h > 24 || m > 59) return null;
  if (h === 0 || h === 24) return { ko: `밤 12시${mm}(0시${mm})`, v: [[0, 12, 24], ...(m ? [m] : [])] };
  if (h > 12) return { ko: `${h}시${mm}(${h >= 21 ? '밤' : h >= 18 ? '저녁' : '오후'} ${h - 12}시${mm})`, v: [[h, h - 12], ...(m ? [m] : [])] };
  return { ko: `${part ? part + ' ' : ''}${h}시${mm}`, v: [/오후|저녁|밤/.test(part) && h < 12 ? [h, h + 12] : h, ...(m ? [m] : [])] };
}
// 유럽의 층: 1층이 우리나라의 2층
const floorKo = n => ({ ko: `${n}층(우리나라식 ${+n + 1}층)`, v: [[+n, +n + 1]] });
const daysKo = n => ({ ko: +n === 8 ? '8일(일주일이라는 뜻일 때가 많아요)' : +n === 15 || +n === 14 ? `${n}일(2주라는 뜻일 때가 많아요)` : `${n}일`, v: [+n === 8 ? [8, 7, 1] : +n === 15 || +n === 14 ? [+n, 2, 14, 15] : +n] });
// 1분 36.5초(경주 기록). 앞의 분이 숫자가 아니면(eine Minute) 1분
const minSecKo = (m, s) => { const v = +String(s).replace(',', '.'); return { ko: `${m || 1}분 ${v}초`, v: [+(m || 1), Number.isInteger(v) ? v : [v, Math.floor(v)]] }; };
let chipList = null;
const CHIP_LIST = () => chipList || (chipList = NUM_CHIPS.map(([re, f]) => [new RegExp(`(?:${re})(?![\\p{L}\\p{N}])`, 'iuy'), f]));
// 들린 글(수는 이미 숫자) → [{ ko 보일 글, v 견줄 값들(하나가 배열이면 그 가운데 어느 것이든), fo 맞은 글, at 자리 }]. all 같은 것이 되풀이되어도 모두
function numChips(fo, all) {
  const s = String(fo || ''), out = [];
  for (let i = 0; i < s.length;) {
    if (i && /[\p{L}\p{N}]/u.test(s[i - 1]) && /[\p{L}\p{N}]/u.test(s[i])) { i++; continue; }      // 낱말의 첫머리에서만
    let hit = null;
    for (const [re, f] of CHIP_LIST()) { re.lastIndex = i; const m = re.exec(s); if (!m) continue; const r = f(...m.slice(1), m[0]); if (r) { hit = Array.isArray(r) ? { ko: r[0], v: r.slice(1), fo: m[0] } : { ko: r.ko, v: r.v, fo: m[0] }; break; } }
    if (!hit) { i++; continue; }
    if (hit.ko && (all || !out.some(x => x.ko === hit.ko))) out.push(Object.assign(hit, { at: i }));
    i += Math.max(1, hit.fo.length);
  }
  return out;
}
// 우리말 번역에 나온 수: 숫자, 만·억이 붙은 것, 우리말 수(두 명·세 시·사흘)
const KO_ONE = { 한: 1, 두: 2, 세: 3, 석: 3, 네: 4, 넉: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12, 스무: 20 }, KO_DAYS = { 하루: 1, 하룻밤: 1, 이틀: 2, 사흘: 3, 나흘: 4, 닷새: 5, 엿새: 6, 이레: 7, 여드레: 8, 아흐레: 9, 열흘: 10, 보름: 15, 일주일: 7, 첫: 1, 하나: 1, 둘: 2, 셋: 3, 넷: 4, 정오: 12, 자정: 0 };
function koValues(ko) {
  const t = String(ko || '').replace(/(\d),(?=\d{3})/g, '$1'), s = [t, numKo(t), CASH_KO(t).replace(/(\d),(?=\d{3})/g, '$1')].filter((x, i, a) => a.indexOf(x) === i).join(' / '), out = new Set();      // 우리말로 적은 수(천팔백 유로)도 숫자로 바꾸어 함께 본다
  for (const m of s.matchAll(/((?:\d+(?:\.\d+)?\s?조\s?)?(?:\d+(?:\.\d+)?\s?억\s?)?(?:\d+(?:\.\d+)?\s?[천백]?만\s?)?(?:\d+(?:\.\d+)?)?)/g)) {
    if (!/\d/.test(m[0])) continue;
    let v = 0, any = false;
    for (const x of m[0].matchAll(/(\d+(?:\.\d+)?)\s?(조|억|천만|백만|만)?/g)) { v += +x[1] * ({ 조: 1e12, 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4 }[x[2]] || 1); out.add(+x[1]); any = true; }
    if (any) out.add(Math.round(v * 1000) / 1000);
  }
  for (const m of s.matchAll(/(?:(\d+)\s?만\s?)?(\d+)\s?천(?![만억])/g)) out.add((+m[1] || 0) * 1e4 + m[2] * 1000);
  for (const m of s.matchAll(/(?:(\d+)\s?만\s?)?(?:(\d+)\s?천\s?)?(\d+)\s?백(?!\s?[만억\d])/g)) out.add((+m[1] || 0) * 1e4 + (+m[2] || 0) * 1000 + m[3] * 100);      // 1천8백
  for (const m of s.matchAll(/(\d+)\s?(?:초|점)\s?(\d)(?!\d)/g)) out.add(+`${m[1]}.${m[2]}`);      // 49초 3
  for (const m of s.matchAll(/(\d+)\s?천\s?(\d+)\s?백\s?만/g)) out.add((+m[1] * 1000 + +m[2] * 100) * 1e4);
  for (const m of s.matchAll(/(열한|열두|스무|다섯|여섯|일곱|여덟|아홉|열|한|두|세|석|네|넉)\s?(?=시|명|분|개|번|장|살|마리|박|층|주|달|잔|알|곳|벌|대|배|해|정거장|필|군데|주일|가지|시간|사람|병|그릇|접시|근|캔|봉|상자|인분|자리|칸|켤레|발|다리|손가락|걸음|바퀴|식구|쪽|번째|두(?=\s|[가를은이의와]|$))/g)) out.add(KO_ONE[m[1]]);
  for (const k in KO_DAYS) if (s.includes(k)) out.add(KO_DAYS[k]);
  if (/\d\s?시\s?반|(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두)\s?시\s?반|시간\s?반/.test(s)) out.add(30);
  for (const m of s.matchAll(/(일|이|삼)\s?등(?=석|칸|급|실|으로|$)/g)) out.add({ 일: 1, 이: 2, 삼: 3 }[m[1]]);
  if (/반값|절반/.test(s)) { out.add(50); out.add(5); }
  if (/반년/.test(s)) out.add(6);
  for (const m of s.matchAll(/(한두|두세|서너|네댓|네다섯|대여섯|예닐곱|일고여덟|일이|이삼|삼사|사오|오륙|육칠|칠팔)\s?(?=[가-힣])/g)) { const n = { 한두: 1, 일이: 1, 두세: 2, 이삼: 2, 서너: 3, 삼사: 3, 네댓: 4, 네다섯: 4, 사오: 4, 대여섯: 5, 오륙: 5, 예닐곱: 6, 육칠: 6, 일고여덟: 7, 칠팔: 7 }[m[1]]; out.add(n); out.add(n + 1); }
  return out;
}
// 칩마다 번역에 그 수가 있는지 → 없으면 bad. 번역이 아직 없으면 견주지 않는다
function checkNums(fo, ko) {
  const chips = numChips(fo);
  if (!chips.length || !hasHangul(ko)) return chips;
  const has = koValues(ko);
  return chips.map(c => Object.assign(c, { bad: !c.v.every(x => (Array.isArray(x) ? x.some(y => has.has(y)) : has.has(x))) }));
}
// 화면에서 도드라지게 할 수. [{ t 글, n 숫자인지 }]
const NUM_KO = '(?:(?:시간|시|년)\\s?반(?!드|대|응|갑|복|환|납|나)|퍼센트|달러|유로|루피아|센트|페소|프랑|파운드|원|만|천|억|시간|시|분|초|일|월|년|개월|주|박|명|개|마리|두|살|세마|세|번|호실|호차|호선|호|층|마일|킬로미터|킬로그램|킬로|미터|센티미터|센티|펄롱|배|장|잔|알|승|패|착|위|대|건|곳|회|틀|그릇|병|접시|인분|정거장)';
let numRe = null;
const NUM_RE = () => numRe || (numRe = new RegExp(`[€$£]?\\d(?:[\\d.,:/]*\\d)?(?:\\s?(?:%|€|${NUM_KO}|${LANG.units})(?![\\p{Script=Latin}]))*`, 'gu'));
function numSegs(text) {
  const s = String(text || ''), out = [];
  let i = 0;
  for (const m of s.matchAll(NUM_RE())) {
    const gap = s.slice(i, m.index), last = out[out.length - 1];
    i = m.index + m[0].length;
    if (gap === ' ' && last && last.n && last.t.length + m[0].length < 16) { last.t += gap + m[0]; continue; }   // ‘3시 30분’은 한 덩어리로
    if (gap) out.push({ t: gap, n: false });
    out.push({ t: m[0], n: true });
  }
  if (i < s.length) out.push({ t: s.slice(i), n: false });
  return out;
}
// 인식기가 하나씩 부른 번호를 “0, 1, 7, 6” 처럼 쉼표로 끊어 적는다 → 네 개 넘게 이어지면 쉼표를 뗀다. w 그 말의 0~9 낱말
const calledOut = (s, w) => s.replace(new RegExp(`(?<![\\p{L}\\p{N}.,])(?:${w}|\\d)(?:,? (?:${w}|\\d)){3,}(?![\\p{L}\\p{N}]|[.,]\\d)`, 'giu'), m => (m.includes(',') ? m.replace(/,/g, '') : m));
