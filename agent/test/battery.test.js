'use strict';
// 휴대폰 배터리 방전 대비: 짧은 말 알아듣기, 바로 보내는 안내와 단추, 오늘 남은 일정, 외출 전날 밤 충전 알림, 설정 ⑮, 위치 메시지(일정·장소는 모두 지어낸 것)
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, serve } = require('./helpers');
const { fakeTelegram, fakeClaude, until } = require('./fakes');
tempHome();
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();
const secrets = require('../src/secrets');
const calendar = require('../src/tools/calendar');
const battery = require('../src/tools/battery');
const { Bot } = require('../src/bot');

const ME = 7100, KST = 9 * 3600e3, D = 86400e3;
let tg, cl, goo, bot, items = [], down = false, asked = [];
const day0 = Math.floor((Date.now() + KST) / D) * D - KST;             // 오늘 0시(한국)
const at = (d, h, m = 0) => new Date(day0 + d * D + h * 3600e3 + m * 60e3);
const ev = (summary, s, e, more = {}) => ({ id: 'e' + (items.length + 1) + summary, summary, start: { dateTime: s.toISOString() }, end: { dateTime: e.toISOString() }, ...more });
const allDay = (summary, d, more = {}) => { const f = n => core.kstDate(at(n, 12)); return { id: 'a' + summary, summary, start: { date: f(d) }, end: { date: f(d + 1) }, ...more }; };
test.before(async () => {
  tg = await fakeTelegram(); cl = await fakeClaude();
  goo = await serve((q, r) => {
    const send = (c, j) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(j)); };
    if (q.url === '/token') return send(200, { access_token: 'AT', expires_in: 3600 });
    if (down) return send(500, { error: { message: '잠깐 멈춤' } });
    const u = new URL(q.url, 'http://x'), a = Date.parse(u.searchParams.get('timeMin')), b = Date.parse(u.searchParams.get('timeMax'));
    asked.push([a, b]);
    const t = x => Date.parse(x.dateTime || x.date + 'T00:00:00+09:00');
    send(200, { items: items.filter(x => t(x.end) > a && t(x.start) < b) });
  });
  await secrets.load(); await secrets.set({ telegramToken: 'TESTTOKEN', anthropicKey: 'sk-test' });
  config.update({ telegram: { ownerChatId: ME }, endpoints: { telegram: tg.url, anthropic: cl.url, googleToken: goo.url + '/token', googleApi: goo.url } });
  bot = new Bot(); await bot.start();
});
test.after(async () => { await bot.stop(); for (const s of [tg, cl, goo]) { s.srv.closeAllConnections(); s.srv.close(); } });
const connect = async on => { config.update({ googleCal: { clientId: 'cid', connected: on } }); await secrets.set({ googleClientSecret: 'sec', googleRefreshToken: on ? 'RT' : '' }); calendar._reset(); };
const sent = () => tg.sent.filter(m => m.method === 'sendMessage');

test('짧은 말만 알아듣고, 긴 말·쇼핑·배터리가 넉넉한 말은 Claude 에게 넘긴다', () => {
  for (const [t, pct] of [['배터리', null], ['배터리 10%', 10], ['핸드폰 배터리 7프로 남았어', 7], ['폰 배터리가 얼마 없어', null], ['배터리 없어ㅠㅠ', null], ['방전될 것 같아', null], ['폰이 곧 꺼질 것 같아', null], ['충전돼지', null], ['가까운 충전돼지 어디 있어?', null], ['보조배터리 대여소 찾아 줘', null]]) assert.deepEqual(battery.isCall(t), { pct }, t);
  for (const t of ['방전 대비', '배터리 준비 방법', '핸드폰 배터리 방전 대비']) assert.deepEqual(battery.isCall(t), { ready: true }, t);
  for (const t of ['', '배터리 80%', '보조배터리 최저가 찾아 줘', '노트북 배터리 후기', '자동차 배터리 방전됐는데 보험 불러야 해?', '꺼져', '충전돼지 회사는 어디 회사야', '배터리 없는 시계 추천해 줘']) assert.equal(battery.isCall(t), null, t);
});

test('텔레그램 “배터리 7%”: Claude 없이 바로 단추 달린 안내, 이어서 오늘 남은 일정', async () => {
  await connect(false);
  tg.msg(ME, '배터리 7%');
  await until(() => sent().length >= 1, 5000, '안내');
  const m = sent()[0];
  assert.match(m.text, /<b>배터리 7% — 꺼지기 전에 이 순서로<\/b>[\s\S]*절전 모드[\s\S]*꺼지면 못 빌립니다[\s\S]*모든 지점은 아님[\s\S]*편의점에서 보조배터리와 케이블 사기/);
  const btn = m.reply_markup.inline_keyboard.flat();
  assert.deepEqual(btn.map(b => b.text), ['충전돼지 앱 열기', '가까운 편의점(카카오맵)']);
  assert.ok(btn.every(b => /^https:\/\/(play\.google\.com|map\.kakao\.com)\//.test(b.url)));
  assert.equal(decodeURIComponent(btn[1].url), 'https://map.kakao.com/link/search/편의점');
  await core.sleep(300);
  assert.equal(sent().length, 1, '캘린더가 없으면 일정 글은 보내지 않는다');
  assert.equal(cl.calls.length, 0);
  // 캘린더가 있으면 지금부터 밤 12시까지 남은 일정. 지난 것·장소 없는 종일 일정은 뺀다
  await connect(true);
  const now = Date.now(), end = day0 + D, mid = new Date(now + (end - now) / 2);
  items = [ev('지난 회의', new Date(now - 7200e3), new Date(now - 3600e3)), allDay('가짜 기념일', 0), ev('가온식당 모임', mid, new Date(+mid + 60e3), { location: '가온역 3번 출구', description: '예약 02-0000-1234' }), ev('내일 것', at(1, 9), at(1, 10))];
  tg.msg(ME, '/battery 5');
  await until(() => sent().length >= 3, 5000, '일정');
  assert.match(sent()[1].text, /배터리 5%/);
  assert.match(sent()[2].text, /<b>오늘 남은 일정<\/b> — 꺼지기 전에 적어 두세요\n• \d\d:\d\d 가온식당 모임 — 가온역 3번 출구 ☎ 02-0000-1234$/);
  assert.equal(cl.calls.length, 0);
});

test('미리 해 둘 것: 앱 가입·갤럭시 루틴·사무실 PC 텔레그램·전화번호', async () => {
  const n = sent().length;
  tg.msg(ME, '배터리 방전 대비');
  await until(() => sent().length > n, 5000, '안내');
  const m = sent()[n];
  assert.match(m.text, /결제 수단까지[\s\S]*모드 및 루틴[\s\S]*배터리 잔량<\/b> 20 <b>미만[\s\S]*절전 모드 켜짐[\s\S]*사무실 PC에 텔레그램[\s\S]*지갑에/);
  assert.equal(m.reply_markup.inline_keyboard.flat().length, 1);
  await core.sleep(200); assert.equal(sent().length, n + 1);
});

test('길게 말하면 Claude 가 battery 도구로 — 안내를 먼저 보내고 짧게 답한다, 알림 시각 바꾸기', async () => {
  const n = sent().length;
  let after = null;
  cl.script.push(body => { assert.ok(body.tools.some(t => t.name === 'battery')); assert.match(body.system[0].text, /충전돼지 앱에서만 볼 수 있으니/); return cl.tool('battery', { what: 'now', percent: 12 })(); }, body => { after = body; return cl.reply('꺼지기 전에 앱부터 여세요.')(); });
  tg.msg(ME, '지금 밖인데 폰이 12%밖에 안 남아서 충전돼지를 찾고 싶은데 어디로 가야 하지?');
  await until(() => sent().some(m => /앱부터 여세요/.test(m.text)), 8000, '답');
  const l = sent().slice(n).map(m => m.text);
  assert.match(l[0], /배터리 12%/);
  assert.match(JSON.stringify(after.messages), /한 줄로만 답하세요/);
  cl.script.push(cl.tool('battery', { what: 'night', at: '21:30' }), cl.reply('바꿨습니다.'), cl.tool('battery', { what: 'night', on: false }), cl.reply('껐습니다.'));
  tg.msg(ME, '충전 알림 9시 반으로'); await until(() => sent().some(m => m.text === '바꿨습니다.'), 8000, '답');
  assert.deepEqual([config.get().battery.at, config.get().battery.night], ['21:30', true]);
  tg.msg(ME, '충전 알림 꺼 줘'); await until(() => sent().some(m => m.text === '껐습니다.'), 8000, '답');
  assert.equal(config.get().battery.night, false);
  assert.throws(() => battery.setNight({ at: '25:00' }), /21:30 처럼/);
  assert.match(battery.setNight({ at: '9:05' }), /켜짐, 09:05/);
  battery.setNight({ on: true, at: '22:00' });
});

test('밖에 나가는 일정 가리기', () => {
  const g = (title, location) => battery.goesOut({ title, location });
  for (const a of [['세미나', '가온회관'], ['부산 출장', ''], ['KTX 09:00', undefined], ['저녁', '나래식당'], ['운동', '줌바 교실']]) assert.ok(g(...a), a.join());
  for (const a of [['주간 회의', ''], ['주간 회의', '3층 회의실'], ['온라인 세미나', ''], ['면담', 'Zoom'], ['면담', '줌 회의'], ['보고', '본관 2층'], ['생일', ''], ['검토', 'https://meet.example/abc']]) assert.ok(!g(...a), a.join());
});

test('전날 밤 충전 알림: 정한 시각에 하루 한 번, 나가는 일정이 있을 때만, 못 읽으면 세 번까지 다시', async () => {
  await connect(true);
  const ten = +at(0, 22, 3);
  assert.equal(battery.due(+at(0, 21, 59)), false); assert.equal(battery.due(+at(1, 0, 1)), false);
  assert.equal(battery.due(ten), true);
  items = [ev('조찬 세미나', at(1, 8), at(1, 10), { location: '가온회관' }), ev('현장 방문', at(1, 14), at(1, 17, 30), { location: '나래목장' }), ev('주간 회의', at(1, 11), at(1, 12), { location: '3층 회의실' }), ev('모레 것', at(2, 9), at(2, 10), { location: '가온' })];
  const t = await battery.night(ten);
  assert.match(t, /^\*\*내일 나가시는 일정이 있습니다\.\*\* 오늘 밤 휴대폰과 보조배터리를 충전해 두세요\.\n• 08:00 조찬 세미나 — 가온회관\n• 14:00 현장 방문 — 나래목장\n밖에 10시간쯤 계시니 보조배터리와 케이블도 챙기세요\.\n\(이 알림은/);
  assert.deepEqual(asked[asked.length - 1], [day0 + D, day0 + 2 * D]);
  assert.equal(battery.due(ten + 60e3), false, '하루 한 번');
  // 짧은 외출은 휴대폰만, 나가는 일정이 없으면 조용히
  items = [ev('치과', at(2, 15), at(2, 16), { location: '가온치과' })];
  assert.equal(await battery.night(+at(1, 22)).then(x => x.split('\n')[0]), '**내일 나가시는 일정이 있습니다.** 오늘 밤 휴대폰을 충전해 두세요.');
  items = [ev('주간 회의', at(3, 10), at(3, 11)), allDay('가짜 기념일', 3)];
  assert.equal(await battery.night(+at(2, 22)), '');
  assert.equal(battery.due(+at(2, 22, 5)), false);
  // 캘린더 오류: 5분 뒤 다시, 세 번이면 그날은 그만
  down = true; let x = +at(3, 22);
  for (let i = 0; i < 3; i++) { assert.equal(battery.due(x), true, `${i + 1}번째`); assert.equal(await battery.night(x), ''); assert.equal(battery.due(x + 60e3), false); x += 6 * 60e3; }
  assert.equal(battery.due(x), false); down = false;
  assert.equal(battery.due(+at(4, 22)), true);
  battery.setNight({ on: false }); assert.equal(battery.due(+at(4, 22)), false); battery.setNight({ on: true });
  await connect(false); assert.equal(battery.due(+at(4, 22)), false, '캘린더가 없으면 울리지 않는다');
});

test('비서가 정한 시각에 스스로 보낸다', async () => {
  await connect(true);
  require('fs').rmSync(core.dataPath('battery.json'), { force: true });
  const k = core.kst(new Date()); config.update({ battery: { night: true, at: `${core.p2(k.h)}:${core.p2(k.mi)}` } });
  items = [ev('가온 박람회', at(1, 10), at(1, 12), { location: '가온전시장' })];
  const n = sent().length;
  await bot.tickSchedules(); await bot.tickSchedules();
  await until(() => sent().length > n, 5000, '알림'); await core.sleep(300); await bot.tickSchedules(); await core.sleep(300);
  const l = sent().slice(n);
  assert.equal(l.length, 1); assert.match(l[0].text, /가온 박람회 — 가온전시장/); assert.equal(+l[0].chat_id, ME);
  config.update({ battery: { at: '22:00' } });
});

test('위치를 보내면 Claude 에게 좌표로 넘긴다', async () => {
  let got = '';
  cl.script.push(body => { const m = body.messages[body.messages.length - 1].content; got = m.map(b => b.text || '').join('\n'); return cl.reply('위치를 받았습니다.')(); });
  tg.push({ message: { message_id: 9001, chat: { id: ME, type: 'private' }, from: { id: ME }, location: { latitude: 37.5, longitude: 127.25 }, venue: { title: '가온, 광장', address: '가온로 1', location: {} } } });
  await until(() => sent().some(m => m.text === '위치를 받았습니다.'), 8000, '답');
  assert.match(got, /\[받은 위치\] 가온, 광장 \(가온로 1\), 위도 37\.5, 경도 127\.25 — https:\/\/map\.kakao\.com\/link\/map\/%EA%B0%80%EC%98%A8%20%20%EA%B4%91%EC%9E%A5,37\.5,127\.25/);
  assert.match(got, /글 없이 보냈습니다/);
});

test('설정 화면 ⑮: 상태·저장·미리 보기·안내 보내 보기', async () => {
  const setup = require('../src/setup-server').create({ bot, onQuit: () => {} });
  await setup.listen(0);
  const api = async (p, b) => (await fetch(`http://127.0.0.1:${setup.port}${p}`, { method: b ? 'POST' : 'GET', headers: { 'x-token': setup.token, 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })).json();
  try {
    assert.deepEqual((await api('/api/state')).battery, { night: true, at: '22:00', cal: true });
    const bad = await api('/api/save', { batteryNight: true, batteryAt: '밤 10시' }); assert.equal(bad.ok, false); assert.match(bad.message, /21:30/);
    assert.deepEqual((await api('/api/save', { batteryNight: false, batteryAt: '21:00' })).state.battery, { night: false, at: '21:00', cal: true });
    items = [ev('가온 박람회', at(1, 10), at(1, 12), { location: '가온전시장' })];
    const t = await api('/api/test', { what: 'battery' }); assert.ok(t.ok); assert.match(t.message, /아직 보내지 않음[\s\S]*가온 박람회/); assert.doesNotMatch(t.message, /\*\*/);
    items = []; assert.match((await api('/api/test', { what: 'battery' })).message, /나가시는 일정이 없어/);
    const n = sent().length; assert.ok((await api('/api/battery/card', {})).ok); assert.match(sent()[n].text, /꺼지기 전에/);
    await connect(false); assert.equal((await api('/api/test', { what: 'battery' })).ok, false);
  } finally { await setup.close(); }
});
