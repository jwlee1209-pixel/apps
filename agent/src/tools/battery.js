'use strict';
// 휴대폰 배터리 방전 대비
//   ‘배터리 10%’라고만 보내면 Claude 를 부르지 않고 바로 할 일과 단추를 보낸다(곧 꺼질 휴대폰이라 짧고 빠르게).
//   외출 일정이 있으면 전날 밤에 충전하라고 알린다(캘린더 연결 필요, 하루 한 번).
// 충전돼지 대여소 위치는 충전돼지 앱에서만 볼 수 있다(공개 자료 없음, 카카오맵에는 본사만 — 2026-12-22 확인) → 위치를 지어내지 않고 앱을 여는 단추를 준다.
const config = require('../config');
const calendar = require('./calendar');
const { dataPath, readJson, writeJson, kst, kstDate, p2, KST_MS, clip, log } = require('../core');

const APP = 'https://play.google.com/store/apps/details?id=com.panda.charge';   // 안드로이드 스토어의 앱 화면 — 깔려 있으면 ‘열기’
const STORES = 'https://map.kakao.com/link/search/' + encodeURIComponent('편의점');
const cfg = () => config.get().battery || {};
const buttons = (stores = true) => ({ inline_keyboard: [[{ text: '충전돼지 앱 열기', url: APP }], ...(stores ? [[{ text: '가까운 편의점(카카오맵)', url: STORES }]] : [])] });

// 짧은 말만 알아듣는다(긴 말·쇼핑 이야기는 Claude 에게). { pct } 배터리 안내, { ready } 미리 해 둘 것
function isCall(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 30) return null;
  const s = t.replace(/[\s.!~?…,ㅠㅜ]+/g, '').replace(/^(지금)?(핸드폰|휴대폰|휴대전화|스마트폰|폰)?(이|의|은)?(?=배터리|밧데리|빳데리|베터리|방전|곧|꺼)/, '');
  const B = '(?:배터리|밧데리|빳데리|베터리)';
  if (new RegExp(`^(?:${B}|방전)(?:방전)?(?:대비|준비)(?:하기|방법)?$`).test(s)) return { ready: true };
  const m = s.match(new RegExp(`^${B}(?:가|이|잔량)?(\\d{1,3})(?:%|퍼센트|퍼|프로)?(?:남았어|남음|남았다|밖에없어|밖에안남았어|야|이야|임|뿐이야)?$`));
  if (m) return +m[1] <= 40 ? { pct: +m[1] } : null;
  if (new RegExp(`^${B}(?:가|이)?(?:거의|얼마|다|곧)?(?:안?남았어|없어|없다|없네|없음|부족|부족해|나가|나갔어|닳았어|떨어졌어|떨어져|방전|방전돼|방전될것같아|방전됐어)?$`).test(s)) return { pct: null };
  if (/^곧?(?:방전|방전돼|방전될것같아|방전직전|꺼질것같아|꺼지려고해|꺼진다)$/.test(s)) return { pct: null };
  if (/^(?:가까운|근처|주변|여기)?(?:충전돼지|보조배터리(?:대여|대여소|빌리는곳|빌릴곳))(?:는|가)?(?:어디|어디야|어디있어|찾아줘|좀찾아줘|위치|어딨어)?$/.test(s)) return { pct: null };
  return null;
}

function card({ pct } = {}) {
  const text = `**배터리${pct != null && pct !== '' ? ` ${pct}%` : ''} — 꺼지기 전에 이 순서로**\n` +
    '1. **절전 모드** 켜기(화면 위쪽을 쓸어내리면 있음)\n' +
    '2. 아래 **충전돼지 앱 열기** → 스토어 화면에서 ‘열기’ → 지도에서 가까운 대여소. 휴대폰으로 빌리는 것이라 **꺼지면 못 빌립니다.** 편의점(GS25·CU·세븐일레븐·이마트24)·영화관·지하철역 등에 있습니다(모든 지점은 아님)\n' +
    '3. 못 빌리고 꺼지면 **편의점에서 보조배터리와 케이블 사기**(카드나 현금)';
  return { text, markup: buttons() };
}

function ready() {
  const text = '**배터리가 떨어지기 전에 해 둘 것**\n' +
    '1. **충전돼지 앱** 깔고 가입·결제 수단까지 넣기 — 배터리 3%에서 가입하기는 어렵습니다\n' +
    '2. 갤럭시면 20% 아래에서 저절로 알리게 하기: 설정 → 모드 및 루틴 → 루틴 → ＋\n' +
    '   · 언제: **배터리 잔량** 20 **미만**, 하나 더 **충전 상태 → 충전 중 아님**\n' +
    '   · 무엇을: **절전 모드 켜짐**, 하나 더 **맞춤 알림** “지금 충전돼지 빌리기”\n' +
    '3. **사무실 PC에 텔레그램** 로그인해 두기 — 휴대폰이 꺼져도 그 PC에서 저에게 말을 걸 수 있습니다\n' +
    '4. 가족 전화번호 한두 개를 **종이에 적어 지갑에** 넣기';
  return { text, markup: buttons(false) };
}

// ── 일정
const dayStart = (now, plus = 0) => new Date((Math.floor((now + KST_MS) / 86400e3) + plus) * 86400e3 - KST_MS);
const hm = d => { const k = kst(d); return `${p2(k.h)}:${p2(k.mi)}`; };
const tel = e => (`${e.location || ''} ${e.memo || ''}`.match(/(?<!\d)(?:0\d{1,2}[-\s.]\d{3,4}[-\s.]\d{4}|1[568]\d{2}-\d{4})(?!\d)/) || [''])[0];
const line = (e, from) => `• ${e.allDay ? '종일' : e.start < from ? `~${hm(e.end)}` : hm(e.start)} ${clip(e.title || '(제목 없음)', 60)}${e.location ? ` — ${clip(e.location, 60)}` : ''}${tel(e) && !String(e.location || '').includes(tel(e)) ? ` ☎ ${tel(e)}` : ''}`;

// 오늘 남은 일정: 꺼지기 전에 보고 외우거나 적어 두게. 없거나 캘린더가 연결되지 않았으면 빈 글
async function today(now = Date.now()) {
  if (!calendar.connected()) return '';
  const { evs } = await calendar.events(new Date(now), dayStart(now, 1));
  const l = evs.filter(e => !e.allDay || e.location);
  if (!l.length) return '';
  return `**오늘 남은 일정** — 꺼지기 전에 적어 두세요\n${l.slice(0, 8).map(e => line(e, new Date(now))).join('\n')}`;
}

// 밖에 나가는 일정인지: 장소가 있거나(온라인·회의실 빼고) 제목이 이동·외출을 뜻하면
const INSIDE = /zoom|(?:^|[^가-힣])줌(?:$|[^가-힣]|으로|회의)|온라인|화상|비대면|teams|meet\.google|webex|회의실|사무실|집무실|본관|별관|자택|재택|https?:/i;
const OUTSIDE = /출장|여행|공항|비행|항공|KTX|SRT|기차|열차|등산|산행|캠핑|골프|라운딩|세미나|학회|워크숍|워크샵|컨퍼런스|콘퍼런스|포럼|박람회|전시회|견학|답사|방문|투어|콘서트|공연|야구|축구|경기 관람|결혼식|장례|문상|성묘/i;
const goesOut = e => (e.location ? !INSIDE.test(`${e.location} ${e.title || ''}`) : OUTSIDE.test(e.title || '') && !INSIDE.test(e.title || ''));
async function tomorrow(now = Date.now()) {
  const from = dayStart(now, 1), to = dayStart(now, 2);
  const { evs, bad } = await calendar.events(from, to);
  const l = evs.filter(goesOut);
  if (!l.length) { if (bad.length && !evs.length) throw new Error(bad.join(' / ')); return ''; }
  const timed = l.filter(e => !e.allDay), a = Math.min(...timed.map(e => +e.start)), b = Math.max(...timed.map(e => Math.min(+e.end, +to))), hours = timed.length ? Math.round((b - Math.max(a, +from)) / 3600e3) : 0;
  const long = hours >= 6 || l.some(e => e.allDay);
  return `**내일 나가시는 일정이 있습니다.** 오늘 밤 ${long ? '휴대폰과 보조배터리를' : '휴대폰을'} 충전해 두세요.\n${l.slice(0, 6).map(e => line(e, from)).join('\n')}` +
    (long ? `\n${hours >= 6 ? `밖에 ${hours}시간쯤 계시니 ` : ''}보조배터리와 케이블도 챙기세요.` : '');
}

// ── 전날 밤 알림: 정한 시각부터 2시간 안에 한 번. 캘린더를 못 읽으면 5분 뒤 다시, 세 번까지
const FILE = () => dataPath('battery.json');
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;
function due(now = Date.now()) {
  const c = cfg(); if (!c.night || !calendar.connected()) return false;
  const [, h, m] = String(c.at || '22:00').match(TIME) || [, 22, 0], k = kst(new Date(now)), past = k.h * 60 + k.mi - (+h * 60 + +m);
  if (past < 0 || past >= 120) return false;
  const s = readJson(FILE(), {});
  return s.last !== kstDate(new Date(now)) && !(s.retry > now);
}
async function night(now = Date.now()) {
  const s = readJson(FILE(), {}), day = kstDate(new Date(now)), done = more => writeJson(FILE(), { sent: s.sent || 0, last: day, ...more });
  let t;
  try { t = await tomorrow(now); }
  catch (e) {
    const tries = s.tryDay === day ? (s.tries || 0) + 1 : 1;
    log('충전 알림: 캘린더를 읽지 못함', tries, e.message);
    if (tries >= 3) done(); else writeJson(FILE(), { ...s, tryDay: day, tries, retry: now + 5 * 60e3 });
    return '';
  }
  done(t ? { sent: (s.sent || 0) + 1 } : {});
  return t && !(s.sent >= 2) ? `${t}\n(이 알림은 “충전 알림 꺼 줘”, “충전 알림 9시로”라고 하면 바뀝니다)` : t;
}
// at: ‘21:30’. 받지 않는 시각이면 오류
function setNight({ on, at } = {}) {
  const p = {};
  if (at) { const m = String(at).trim().match(TIME); if (!m) throw new Error('시각은 21:30 처럼 써 주세요.'); p.at = `${p2(+m[1])}:${m[2]}`; if (on == null) on = true; }
  if (typeof on === 'boolean') p.night = on;
  if (Object.keys(p).length) config.update({ battery: p });
  const c = cfg();
  return c.night ? `외출 전날 밤 충전 알림: 켜짐, ${c.at}${calendar.connected() ? '' : ' (캘린더가 연결되지 않아 아직 울리지 않음 — 설정 ④·⑤)'}` : '외출 전날 밤 충전 알림: 꺼짐';
}
// 설정 화면 시험: 내일 일정으로 보낼 글을 미리 본다(보내지 않음)
async function test() {
  if (!calendar.connected()) return { ok: false, message: '캘린더가 연결되지 않아 충전 알림을 보낼 수 없습니다. ④ 네이버나 ⑤ 구글 캘린더를 연결해 주세요. ‘배터리’라고 보내면 나오는 안내는 캘린더 없이도 됩니다.' };
  const t = await tomorrow();
  return { ok: true, message: t ? `내일 일정으로 보낼 글(아직 보내지 않음):\n${t.replace(/\*\*/g, '')}` : '캘린더는 잘 읽힙니다. 내일은 밖에 나가시는 일정이 없어 알림을 보내지 않습니다.' };
}
const status = () => ({ night: !!cfg().night, at: cfg().at || '22:00', cal: calendar.connected() });

module.exports = { isCall, card, ready, today, tomorrow, due, night, setNight, status, test, goesOut };
