'use strict';
// 전화 대행(v1.6): 가짜 ElevenLabs·Twilio·텔레그램·Claude 로 승인·발신·결과·거절·한도·끊기를 시험
const test = require('node:test');
const assert = require('node:assert');
const { tempHome } = require('./helpers');
const { fakeTelegram, fakeClaude, fakeEleven, until } = require('./fakes');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
process.env.GILNAVI_PHONE_POLL_MS = '40';

const OWNER = 6001;
let tg, cl, el, app, base, phone, config;
const api = (path, body) => fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-token': app.server.token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const texts = () => tg.sent.filter(x => x.method === 'sendMessage').map(x => x.text);
const lastCall = () => phone._load().calls.at(-1);

test.before(async () => {
  tg = await fakeTelegram();
  cl = await fakeClaude();
  el = await fakeEleven();
  require('../src/core').ensureDirs();
  config = require('../src/config');
  config.load();
  config.update({ port: 0, endpoints: { anthropic: cl.url, telegram: tg.url, elevenlabs: el.url, twilio: el.url } });
  const secrets = require('../src/secrets');
  await secrets.load();
  await secrets.set({ anthropicKey: 'sk-ant-test', telegramToken: 'TESTTOKEN' });
  app = await require('../src/main').main();
  base = `http://127.0.0.1:${app.server.port}`;
  phone = require('../src/tools/phone');
  const r = await api('/api/pair', {});
  tg.msg(OWNER, `/start ${r.code}`);
  await until(() => texts().some(t => /연결됐습니다/.test(t)), 5000, '텔레그램 연결');
});
test.after(async () => {
  await app.stopAll();
  for (const s of [tg, cl, el]) { s.srv.closeAllConnections(); s.srv.close(); }
});

test('전화번호 규칙: 국내 번호만, 긴급·특수·유료 번호는 막음', () => {
  assert.deepEqual(phone.normalize('02-123-4567'), { e164: '+8221234567', display: '02-123-4567', kind: '일반전화', warn: '' });
  assert.equal(phone.normalize('010 1234 5678').e164, '+821012345678');
  assert.equal(phone.normalize('+82 10-1234-5678').display, '010-1234-5678');
  assert.equal(phone.normalize('031-123-4567').e164, '+82311234567');
  assert.equal(phone.normalize('070-1234-5678').kind, '인터넷전화');
  assert.match(phone.normalize('1588-1234').warn, /대표번호/);
  for (const bad of ['112', '119', '114', '1330', '060-700-1234', '+1 212 555 0100', '없음']) assert.throws(() => phone.normalize(bad), phone.PhoneError, bad);
  assert.equal(phone.normalizeOwn('+1 (202) 555-0123'), '+12025550123');
  const p = { hours: '9-21' };
  assert.throws(() => phone.checkHours(p, new Date('2026-12-12T08:30:00+09:00')), /전화하지 않는 시간/);
  assert.throws(() => phone.checkHours(p, new Date('2026-12-12T21:00:00+09:00')), /전화하지 않는 시간/);
  assert.doesNotThrow(() => phone.checkHours(p, new Date('2026-12-12T12:00:00+09:00')));
});

test('설정 저장·연결하기: 잘못된 값 거부, 한국어 목소리·음성 에이전트·발신 번호 준비', async () => {
  const tools = require('../src/tools');
  assert.ok(!tools.available().some(t => t.name === 'phone_call'), '연결 전에는 전화 도구 없음');
  assert.match(require('../src/agent').systemPrompt(), /전화는 아직 걸 수 없습니다/);
  let r = await api('/api/save', { phoneNumber: '12345' });
  assert.equal(r.ok, false);
  assert.match(r.message, /\+국가번호/);
  r = await api('/api/save', { twilioSid: 'XX12' });
  assert.equal(r.ok, false);
  r = await api('/api/save', { phoneHourFrom: '20', phoneHourTo: '9' });
  assert.equal(r.ok, false);
  assert.match((await api('/api/phone/connect', {})).message, /ElevenLabs API 키/);
  r = await api('/api/save', { elevenlabsKey: 'el-key', phoneProvider: 'twilio', twilioSid: 'AC1234567890abcdef', twilioToken: 'tw-token', phoneNumber: '+1 202 555 0123',
    bookingName: '이진우', phoneCallback: '01012345678', phoneHourFrom: '0', phoneHourTo: '24', phoneMaxMinutes: '5', phoneDailyMax: '10' });
  assert.ok(r.ok, r.message);
  assert.equal(r.state.phone.number, '+12025550123');
  assert.equal(r.state.phone.callback, '010-1234-5678');
  assert.equal(r.state.keys.elevenlabs, '…-key');
  assert.ok(!JSON.stringify(r.state).includes('tw-token') && !JSON.stringify(r.state).includes('el-key'), '비밀 값은 화면에 나가지 않음');
  assert.equal(r.state.phone.ready, false);

  const c1 = await api('/api/phone/connect', {});
  assert.ok(c1.ok, c1.message);
  assert.match(c1.message, /한국어 목소리: 지은/);
  assert.match(c1.message, /발신 번호 \+12025550123 연결/);
  assert.equal(c1.state.phone.ready, true);
  assert.equal(c1.state.phone.voiceName, '지은');
  const ag = el.st.agents.agent_1;
  assert.equal(ag.conversation_config.agent.language, 'ko');
  assert.equal(ag.conversation_config.agent.disable_first_message_interruptions, true);
  assert.equal(ag.conversation_config.agent.prompt.llm, 'claude-haiku-5-5');
  assert.equal(ag.conversation_config.agent.prompt.built_in_tools.end_call.params.system_tool_type, 'end_call');
  assert.equal(ag.conversation_config.tts.voice_id, 'vc_added');
  assert.equal(ag.conversation_config.tts.model_id, 'eleven_flash_v2_5');
  assert.equal(ag.conversation_config.conversation.max_duration_seconds, 300);
  const ov = ag.platform_settings.overrides.conversation_config_override;
  assert.ok(ov.agent.first_message && ov.agent.prompt.prompt && ov.conversation.max_duration_seconds, '통화마다 첫마디·안내·시간을 바꿀 수 있게');
  assert.equal(ag.platform_settings.data_collection.refused_ai.type, 'boolean');
  assert.equal(ag.platform_settings.summary_language, 'ko');
  assert.equal(ag.platform_settings.privacy.record_voice, false);
  assert.equal(el.st.reqs.find(x => x.path === '/v1/shared-voices').query.language, 'ko');
  const num = el.st.numbers[0].body;
  assert.deepEqual([num.provider, num.phone_number, num.sid, num.token], ['twilio', '+12025550123', 'AC1234567890abcdef', 'tw-token']);
  assert.ok(el.st.reqs.every(x => x.path.startsWith('/2010') || x.key === 'el-key'));

  // 다시 연결: 에이전트는 고치기(PATCH)만, 번호는 다시 넣지 않음
  const c2 = await api('/api/phone/connect', {});
  assert.ok(c2.ok, c2.message);
  assert.equal(Object.keys(el.st.agents).length, 1);
  assert.equal(el.st.numbers.length, 1);
  assert.ok(el.st.reqs.some(x => x.method === 'PATCH' && x.path === '/v1/convai/agents/agent_1'));
  assert.ok(tools.available().some(t => t.name === 'phone_call'));
  assert.match(require('../src/agent').systemPrompt(), /전화\(phone_call\)/);
  assert.match((await api('/api/test', { what: 'phone' })).message, /ElevenLabs 키 맞음 \(요금제 starter\).*전화 연결됨/);
});

test('텔레그램으로 시키면: 승인 → 전화 → 결과·통화기록(Word) → Claude 가 이어서', async () => {
  el.st.script.push([{ status: 'initiated' }, { status: 'in-progress' }, { status: 'processing' }, el.done({
    outcome: '완료', confirmed: '12/13(토) 19:00 4명, 이진우', summary: '토요일 저녁 7시 4명 예약을 확정함',
    lines: [['agent', '안녕하세요, 이진우 님의 AI 비서입니다.', 1], ['user', '네 가온식당입니다. 몇 분이세요?', 5], ['agent', '토요일 저녁 7시에 4명 예약 가능할까요?', 8], ['user', '네 됩니다.', 12]],
  })]);
  cl.script.push(cl.tool('phone_call', { to: '02-123-4567', name: '가온식당', topic: '저녁 예약', goal: '12월 13일(토) 저녁 7시 4명 예약',
    details: '창가 자리 가능하면 부탁', limits: '18:30~20:00 사이면 확정, 4명 고정, 예약금이 있으면 확정하지 말 것', share_callback: true }, '가온식당에 전화해 볼게요.'));
  let toolResult = '';
  cl.script.push(b => { toolResult = JSON.stringify(b.messages.at(-1).content); return cl.reply('예약됐습니다. 일정에 넣을까요?')(); });
  tg.msg(OWNER, '가온식당에 전화해서 토요일 7시 4명 예약해줘');
  const ap = await until(() => tg.sent.find(x => x.method === 'sendMessage' && /전화를 걸까요/.test(x.text || '') && x.reply_markup), 8000, '승인 요청');
  assert.match(ap.text, /받는 곳: 가온식당 · 02-123-4567/);
  assert.match(ap.text, /밝힐 정보: 이름 이진우 · 회신 번호 010-1234-5678/);
  assert.match(ap.text, /첫마디: “안녕하세요, 이진우 님의 AI 비서입니다\. 저녁 예약 때문에 대신 전화드렸어요\. 통화 내용은 기록됩니다/);
  assert.match(ap.text, /해외 번호\(\+12025550123\)/);
  assert.equal(el.st.calls.length, 0, '승인 전에는 걸지 않음');
  tg.press(OWNER, ap.reply_markup.inline_keyboard[0][0].callback_data, ap.message_id);
  await until(() => texts().includes('예약됐습니다. 일정에 넣을까요?'), 15000, 'Claude 마무리');
  const call = el.st.calls[0];
  assert.equal(call.path, '/v1/convai/twilio/outbound-call');
  assert.equal(call.agent_id, 'agent_1');
  assert.equal(call.agent_phone_number_id, 'pn_1');
  assert.equal(call.to_number, '+8221234567');
  assert.equal(call.call_recording_enabled, false);
  assert.equal(call.telephony_call_config.ringing_timeout_secs, 40);
  const ov = call.conversation_initiation_client_data.conversation_config_override;
  assert.equal(ov.agent.language, 'ko');
  assert.match(ov.agent.first_message, /AI 비서입니다.*기록됩니다/);
  for (const piece of ['가온식당', '12월 13일(토) 저녁 7시 4명 예약', '예약금이 있으면 확정하지 말 것', '010-1234-5678', '이진우', '사람인 척하지 않습니다', 'end_call']) assert.ok(ov.agent.prompt.prompt.includes(piece), piece);
  assert.equal(ov.conversation.max_duration_seconds, 300);
  assert.ok(texts().some(t => /📞 가온식당\(02-123-4567\)에 전화를 겁니다/.test(t)));
  const card = texts().find(t => /통화 끝 — 가온식당/.test(t));
  assert.match(card, /통화 끝 — 가온식당 · 1분 35초\n결과: 완료\n확정: 12\/13\(토\) 19:00 4명, 이진우/);
  const doc = tg.sent.find(x => x.method === 'sendDocument');
  assert.match(doc.document.name, /^통화기록 가온식당_\d{8}\.docx$/);
  assert.match(toolResult, /\[전화 결과\] 가온식당 02-123-4567/);
  assert.match(toolResult, /확정된 내용: 12\/13/);
  assert.match(toolResult, /\[0:05\] 상대: 네 가온식당입니다/);
  const rec = lastCall();
  assert.deepEqual([rec.status, rec.outcome, rec.duration, rec.dialed], ['done', '완료', 95, true]);
});

test('주인이 승인하지 않으면 걸지 않음', async () => {
  const n = el.st.calls.length;
  let asked = null;
  const r = await phone.call({ to: '02-555-1234', name: '나래병원', topic: '진료 예약', goal: '월요일 오전 진료 예약' }, { approve: async q => { asked = q; return false; } });
  assert.match(asked.title, /전화를 걸까요/);
  assert.match(asked.detail, /회신 번호는 알리지 않음/);
  assert.match(r.text, /승인하지 않았습니다/);
  assert.equal(el.st.calls.length, n);
  assert.equal(lastCall().status, 'rejected');
});

test('상대가 AI 통화를 원하지 않으면 끊고, 그 번호에는 다시 걸지 않음', async () => {
  el.st.script.push([el.done({ outcome: 'AI 통화 거절', refused: true, duration: 14, summary: '상대가 AI와 통화하지 않겠다고 함',
    lines: [['agent', '안녕하세요, 이진우 님의 AI 비서입니다.', 1], ['user', 'AI랑은 통화 안 합니다.', 6], ['agent', '불편을 드려 죄송합니다.', 9]] })]);
  const sent = [];
  const r = await phone.call({ to: '031-777-8888', name: '다온한의원', topic: '진료 문의', goal: '토요일 진료 여부 묻기' }, { approve: async () => true, send: async t => sent.push(t) });
  assert.match(r.text, /거절 목록에 넣었음/);
  assert.ok(sent.some(t => /AI 전화를 원하지 않아 끊었습니다.*031-777-8888/s.test(t)));
  let asked = false;
  await assert.rejects(phone.call({ to: '031-777-8888', name: '다온한의원', topic: '진료 문의', goal: '다시' }, { approve: async () => { asked = true; return true; } }), /AI 전화를 원하지 않았습니다/);
  assert.equal(asked, false, '거절 목록이면 승인도 묻지 않음');
  const st = await api('/api/state');
  assert.equal(st.phone.noAi[0].display, '031-777-8888');
  const after = await api('/api/phone/noai/remove', { to: '+82317778888' });
  assert.equal(after.state.phone.noAi.length, 0);
});

test('Twilio 가 막으면 원인을 우리말로', async () => {
  el.st.outboundFail = 'Account not authorized to call +8221234567. Perhaps you need to enable some international permissions: https://www.twilio.com/console/voice/calls/geo-permissions/low-risk';
  await assert.rejects(phone.call({ to: '02-123-4567', name: '가온식당', topic: '문의', goal: '영업시간 묻기' }, { approve: async () => true }), /Geo permissions 에서 South Korea/);
  assert.equal(lastCall().status, 'failed');
});

test('하루 한도·같은 번호 횟수', async () => {
  config.update({ phone: { dailyMax: 2 } });
  try {
    await assert.rejects(phone.call({ to: '02-999-0000', name: '어디', topic: '문의', goal: '문의' }, { approve: async () => true }), /오늘 전화 한도\(2통\)/);
  } finally { config.update({ phone: { dailyMax: 10 } }); }
  for (let i = 0; i < 3; i++) {
    el.st.script.push([el.done({ outcome: '완료', lines: [['user', '네', 2]] })]);
    await phone.call({ to: '02-321-4321', name: '라온', topic: '문의', goal: '문의' }, { approve: async () => true });
  }
  await assert.rejects(phone.call({ to: '02-321-4321', name: '라온', topic: '문의', goal: '문의' }, { approve: async () => true }), /하루 3번까지만/);
});

test('/stop 이면 통화를 끊음(Twilio)', async () => {
  el.st.script.push([{ status: 'in-progress' }]);
  cl.script.push(cl.tool('phone_call', { to: '02-246-8000', name: '마루식당', topic: '점심 예약', goal: '내일 점심 2명 예약', limits: '12시~13시' }));
  tg.msg(OWNER, '마루식당에 내일 점심 2명 예약 전화해줘');
  const ap = await until(() => tg.sent.find(x => x.method === 'sendMessage' && /마루식당 · 02-246-8000/.test(x.text || '') && x.reply_markup), 8000, '승인 요청');
  tg.press(OWNER, ap.reply_markup.inline_keyboard[0][0].callback_data, ap.message_id);
  await until(() => texts().some(t => /마루식당\(02-246-8000\)에 전화를 겁니다/.test(t)), 8000, '거는 중');
  tg.msg(OWNER, '/stop');
  await until(() => texts().some(t => /마루식당 통화를 끊었습니다/.test(t)), 8000, '끊음 안내');
  await until(() => texts().some(t => t === '멈췄습니다.'), 8000, '멈춤');
  const h = el.st.hangups.at(-1);
  assert.match(h.path, /^\/2010-04-01\/Accounts\/AC1234567890abcdef\/Calls\/CA_conv_\d+\.json$/);
  assert.equal(h.body.Status, 'completed');
  assert.equal(h.auth, 'Basic ' + Buffer.from('AC1234567890abcdef:tw-token').toString('base64'));
  assert.equal(lastCall().status, 'stopped');
  await until(() => !app.bot.agent.busy, 5000, '쉬는 상태');
});

test('시험 통화: 설정 화면에서 내 휴대폰으로(승인 없이), 결과는 텔레그램에', async () => {
  el.st.script.push([{ status: 'in-progress' }, el.done({ outcome: '완료', duration: 20, lines: [['agent', '시험 전화입니다.', 1], ['user', '잘 들려요.', 4]] })]);
  const n = el.st.calls.length;
  const r = await api('/api/phone/testcall', {});
  assert.ok(r.ok, r.message);
  await until(() => el.st.calls.length > n, 5000, '시험 발신');
  const call = el.st.calls.at(-1);
  assert.equal(call.to_number, '+821012345678');
  assert.match(call.conversation_initiation_client_data.conversation_config_override.agent.first_message, /시험 전화/);
  assert.equal(call.conversation_initiation_client_data.conversation_config_override.conversation.max_duration_seconds, 60);
  await until(() => texts().some(t => /통화 끝 — 내 휴대폰\(시험\)/.test(t)), 8000, '시험 결과');
  const st = await api('/api/state');
  assert.equal(st.phone.calls[0].name, '내 휴대폰(시험)');
  assert.equal(st.phone.calls[0].status, '통화함');
});

test('설정을 바꾸면 다음 통화 때 에이전트를 다시 맞춤', async () => {
  const before = el.st.reqs.filter(x => x.method === 'PATCH' && x.path === '/v1/convai/agents/agent_1').length;
  const r = await api('/api/save', { phoneLlm: 'claude-sonnet-5-5', phoneMaxMinutes: '3' });
  assert.ok(r.ok, r.message);
  el.st.script.push([el.done({ outcome: '완료', lines: [['user', '네', 2]] })]);
  await phone.call({ to: '02-135-7911', name: '바다횟집', topic: '문의', goal: '주차 되는지 묻기' }, { approve: async () => true });
  const patches = el.st.reqs.filter(x => x.method === 'PATCH' && x.path === '/v1/convai/agents/agent_1');
  assert.equal(patches.length, before + 1);
  assert.equal(patches.at(-1).body.conversation_config.agent.prompt.llm, 'claude-sonnet-5-5');
  assert.equal(el.st.calls.at(-1).conversation_initiation_client_data.conversation_config_override.conversation.max_duration_seconds, 180);
});

test('통화별 시간 설정을 받지 않는 계정이면 에이전트를 다시 맞추고 한 번 더 건다', async () => {
  el.st.overrideFail = true;
  el.st.script.push([el.done({ outcome: '완료', lines: [['user', '네', 2]] })]);
  const n = el.st.calls.length;
  const r = await phone.call({ to: '02-468-1357', name: '소나무약국', topic: '문의', goal: '일요일 영업 여부' }, { approve: async () => true });
  assert.match(r.text, /결과: 완료/);
  const tries = el.st.calls.slice(n);
  assert.equal(tries.length, 2);
  assert.ok(tries[0].conversation_initiation_client_data.conversation_config_override.conversation, '처음에는 시간 설정 포함');
  assert.equal(tries[1].conversation_initiation_client_data.conversation_config_override.conversation, undefined, '다시 걸 때는 빼고');
  assert.match(tries[1].conversation_initiation_client_data.conversation_config_override.agent.first_message, /AI 비서/, '첫마디(AI 고지)는 그대로');
});

test('에이전트가 지워졌고 요금제가 일부 설정을 받지 않아도 다시 만들어 연결', async () => {
  el.st.agents = {};
  el.st.rejectFullAgent = true;
  try {
    const r = await api('/api/phone/connect', {});
    assert.ok(r.ok, r.message);
    const id = config.get().phone.agentId;
    assert.notEqual(id, 'agent_1');
    const ag = el.st.agents[id];
    assert.equal(ag.platform_settings.data_collection, undefined, '받지 않는 칸은 빼고');
    assert.ok(ag.platform_settings.overrides.conversation_config_override.agent.first_message, '꼭 필요한 설정은 그대로');
    assert.equal(ag.conversation_config.agent.prompt.built_in_tools.end_call.name, 'end_call');
  } finally { el.st.rejectFullAgent = false; }
});

test('SIP(국내 070) 방식: 번호를 SIP 트렁크로 넣고 SIP 로 건다', async () => {
  let r = await api('/api/save', { phoneProvider: 'sip', phoneNumber: '070-1234-5678', sipAddress: 'sip.example.kr:5060', sipUser: 'gilnavi', sipPassword: 'sip-pass', sipTransport: 'tcp' });
  assert.ok(r.ok, r.message);
  assert.equal(r.state.phone.number, '+827012345678');
  assert.equal(r.state.phone.ready, false, '번호를 바꾸면 다시 연결해야 함');
  r = await api('/api/save', { sipAddress: 'http://bad url' });
  assert.equal(r.ok, false);
  r = await api('/api/phone/connect', {});
  assert.ok(r.ok, r.message);
  const sip = el.st.numbers.find(x => x.provider === 'sip_trunk');
  assert.equal(sip.phone_number, '+827012345678');
  assert.deepEqual(sip.body.outbound_trunk_config, { address: 'sip.example.kr:5060', transport: 'tcp', media_encryption: 'allowed', credentials: { username: 'gilnavi', password: 'sip-pass' } });
  el.st.script.push([el.done({ outcome: '완료', lines: [['user', '네', 2]] })]);
  let asked = null;
  await phone.call({ to: '051-123-4567', name: '부산횟집', topic: '저녁 예약', goal: '금요일 저녁 6시 2명' }, { approve: async q => { asked = q; return true; } });
  assert.doesNotMatch(asked.detail, /해외 번호/, '국내 번호로 걸 때는 해외 번호 안내 없음');
  const call = el.st.calls.at(-1);
  assert.equal(call.path, '/v1/convai/sip-trunk/outbound-call');
  assert.equal(call.async, true);
  assert.equal(call.agent_phone_number_id, sip.phone_number_id);
  assert.equal(call.to_number, '+82511234567');
});
