'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, serve, CHROME } = require('./helpers');
const { fakeTelegram, fakeClaude, until } = require('./fakes');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
process.env.GILNAVI_ALLOW_LOCAL = '1';
process.env.GILNAVI_BROWSER = CHROME;
process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox';

const OWNER = 5551, STRANGER = 7777;
let tg, cl, app, site, base;
const api = (path, body, headers = {}) => fetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'x-token': app.server.token, 'content-type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
const texts = () => tg.sent.filter(x => x.method === 'sendMessage').map(x => x.text);

test.before(async () => {
  tg = await fakeTelegram();
  cl = await fakeClaude();
  site = await serve((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end('<title>가온 식당</title><p>12/12 19:00 4명 가능</p><button onclick="document.title=\'예약완료\'">예약하기</button>'); });
  const core = require('../src/core');
  core.ensureDirs();
  const config = require('../src/config');
  config.load();
  config.update({ port: 0, endpoints: { anthropic: cl.url, telegram: tg.url } });
  const secrets = require('../src/secrets');
  await secrets.load();
  await secrets.set({ anthropicKey: 'sk-ant-test', telegramToken: 'TESTTOKEN' });
  app = await require('../src/main').main();
  base = `http://127.0.0.1:${app.server.port}`;
});
test.after(async () => {
  await require('../src/tools/browser').shutdown(true);
  await app.stopAll();
  for (const s of [tg, cl, site]) { s.srv.closeAllConnections(); s.srv.close(); }
});

test('설정 화면 보호: 토큰·Host 검사', async () => {
  assert.equal((await fetch(base + '/api/state')).status, 403);
  assert.equal((await api('/api/state', null, { 'x-token': 'nope' })).status, 403);
  const r = await fetch(base + '/', { headers: {} });
  assert.match(await r.text(), /다시 실행하면 열립니다/);
  const ok = await fetch(app.server.url());
  assert.match(await ok.text(), /Claude API 키/);
  const st = await (await api('/api/state')).json();
  assert.equal(st.keys.anthropic, '…test');
  assert.ok(!JSON.stringify(st).includes('sk-ant-test'), '비밀 값은 화면에 나가지 않음');
  const ping = await (await fetch(base + '/ping')).json();
  assert.equal(ping.app, 'gilnavi-agent');
});

test('설정 저장: 비밀 값은 끝 4자만, 잘못된 값은 무시', async () => {
  const r = await (await api('/api/save', { model: 'claude-opus-5-5', dailyBudgetUsd: '4', ownerName: '길동', gmailAddress: ' me@example.com ', gmailAppPassword: 'abcd efgh ijkl mnop', naverId: 'myid@naver.com' })).json();
  assert.ok(r.ok);
  assert.equal(r.state.model, 'claude-opus-5-5');
  assert.equal(r.state.dailyBudgetUsd, 4);
  assert.equal(r.state.gmail.address, 'me@example.com');
  assert.equal(r.state.naver.id, 'myid');
  assert.equal(r.state.keys.gmail, '…mnop');
  assert.ok(r.state.gmail.ready);
  const bad = await (await api('/api/save', { model: 'gpt-5; rm -rf', dailyBudgetUsd: 1e9 })).json();
  assert.equal(bad.state.model, 'claude-opus-5-5');
  assert.equal(bad.state.dailyBudgetUsd, 4);
  const cl2 = await (await api('/api/save', { clear: ['gmailAppPassword'], model: 'claude-sonnet-5-5' })).json();
  assert.equal(cl2.state.keys.gmail, '');
  assert.equal(cl2.state.gmail.ready, false);
});

test('텔레그램 짝 맺기: 낯선 사람 무시', async () => {
  const r = await (await api('/api/pair', {})).json();
  assert.ok(r.ok && /^\d{6}$/.test(r.code));
  tg.msg(STRANGER, '/start 000000');
  await until(() => texts().some(t => /6자리 연결 코드/.test(t)), 5000, '코드 안내');
  tg.msg(OWNER, `/start ${r.code}`);
  await until(() => texts().some(t => /연결됐습니다, 길동님/.test(t)), 5000, '연결');
  const config = require('../src/config');
  assert.equal(config.get().telegram.ownerChatId, OWNER);
  // 연결 뒤 낯선 사람 말은 대답하지 않음
  const n = tg.sent.length;
  tg.msg(STRANGER, '내 메일 보여줘');
  await new Promise(r => setTimeout(r, 1200));
  assert.equal(tg.sent.length, n);
  assert.equal(cl.calls.length, 0);
});

test('도구 쓰고 답하기(예약 알림)·진행 글·출처', async () => {
  cl.script.push(cl.tool('schedule_add', { kind: 'remind', text: '치과 가기', at: '2099-01-02T09:00' }, '알림을 맞춰 둘게요.'));
  cl.script.push(cl.reply('1월 2일 오전 9시에 알려 드릴게요.', { citations: [{ type: 'web_search_result_location', url: 'https://example.com/x', title: '예시 출처', cited_text: 'x' }] }));
  tg.msg(OWNER, '2099년 1월 2일 9시에 치과 가라고 알려줘');
  await until(() => texts().some(t => /오전 9시에 알려/.test(t)), 8000, '답');
  assert.ok(texts().some(t => t === '알림을 맞춰 둘게요.'), '중간 글');
  assert.ok(texts().some(t => /출처: <a href="https:\/\/example.com\/x">예시 출처<\/a>/.test(t)), '출처 링크');
  const first = cl.calls[0];
  assert.equal(first.headers['anthropic-version'], '2026-10-21');
  assert.equal(first.headers['x-api-key'], 'sk-ant-test');
  assert.ok(!('temperature' in first.body));
  assert.equal(first.body.tools[0].type, 'web_search_20250305');
  assert.equal(first.body.system[0].cache_control.type, 'ephemeral');
  assert.match(first.body.system[0].text, /길잡이 비서/);
  const second = cl.calls[1];
  const tr = second.body.messages.at(-1).content[0];
  assert.equal(tr.type, 'tool_result');
  assert.match(tr.content, /예약했습니다/);
  assert.equal(second.body.messages.at(-1).content.at(-1).cache_control.type, 'ephemeral');
  assert.match(require('../src/tools/schedule').listText(), /치과 가기/);
  // 생각 블록 묶음: 어긋나면 API가 버리게, 베타 머리글과 함께
  assert.deepEqual(first.body.thinking, { type: 'adaptive', block_binding: { prefix_mismatch_behavior: 'drop_block' } });
  assert.equal(first.headers['anthropic-beta'], 'thinking-binding-controls-2026-08-01');
  // 한 차례 안에서는 시스템 안내가 같아야 한다(분 단위 시각을 넣지 않음), 시각은 주인 말 앞에
  assert.equal(first.body.system[0].text, second.body.system[0].text);
  assert.doesNotMatch(first.body.system[0].text, /\d{2}:\d{2}/);
  assert.match(first.body.messages[0].content[0].text, /^\[받은 시각 \d{4}-\d{2}-\d{2}\(.\) \d{2}:\d{2}\]$/);
  assert.match(first.body.messages[0].content[1].text, /치과 가라고/);
});

test('두뇌 고르기: 5.6 두 모델이 목록 맨 앞에 있고, 바꾸면 다음 일부터 그 모델로 부르고 그 요금으로 셈함', async () => {
  const claude = require('../src/claude'), config = require('../src/config'), was = config.get().model;
  const html = await (await fetch(app.server.url())).text(), ids = [...html.match(/<select id="model">([\s\S]*?)<\/select>/)[1].matchAll(/value="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-sonnet-5-5', 'claude-opus-5-5']);
  for (const id of ids) assert.ok(claude.PRICES[id], id);
  const r = await (await api('/api/save', { model: 'claude-opus-5-6' })).json();
  assert.equal(r.state.model, 'claude-opus-5-6');
  const n = cl.calls.length;
  cl.script.push(() => ({ ...cl.reply('5.6으로 답합니다.')(), usage: { input_tokens: 1000, output_tokens: 2000, cache_creation_input_tokens: 4000, cache_read_input_tokens: 100000 } }));
  const usd = claude.todayUsd();
  tg.msg(OWNER, '안녕');
  await until(() => texts().some(t => t === '5.6으로 답합니다.'), 8000, '답');
  const c = cl.calls[n];
  assert.equal(c.body.model, 'claude-opus-5-6');
  // 5.6 이 받지 않는 것(강제 도구·온도·생각 끄기·앞에 적어 둔 답)을 보내지 않음, 지난 차례의 생각 블록이 어긋나면 API 가 버리게
  assert.ok(!('tool_choice' in c.body) && !('temperature' in c.body) && c.body.messages.at(-1).role === 'user');
  assert.deepEqual([c.body.thinking.type, c.body.thinking.block_binding.prefix_mismatch_behavior, c.headers['anthropic-beta']], ['adaptive', 'drop_block', 'thinking-binding-controls-2026-08-01']);
  // 요금: 입력 4·출력 20·캐시 쓰기 5·캐시 읽기 0.2 달러(백만 토큰당)
  assert.ok(Math.abs(claude.todayUsd() - usd - (1000 * 4 + 2000 * 20 + 4000 * 5 + 100000 * 0.2) / 1e6) < 1e-4);
  assert.equal(+claude.costOf('claude-sonnet-5-6', { input_tokens: 1e6, output_tokens: 1e6, cache_creation_input_tokens: 1e6, cache_read_input_tokens: 1e6 }).toFixed(6), 14.6);
  await api('/api/save', { model: was });
});

test('생각 블록 서명 오류·묶음 설정 거부에서 스스로 회복', async () => {
  const sig = { type: 'thinking', thinking: '생각', signature: 'SIG1' };
  const err = message => () => ({ status: 400, json: { type: 'error', error: { type: 'invalid_request_error', message } } });
  // 1) 도구 차례 뒤 서명 오류 → 생각 블록을 빼고 다시 보내서 끝냄
  cl.script.push(() => ({ id: 'm', type: 'message', role: 'assistant', stop_reason: 'tool_use',
    content: [sig, { type: 'text', text: '찾아볼게요.' }, { type: 'tool_use', id: 'tu_x1', name: 'memory_list', input: {} }], usage: { input_tokens: 10, output_tokens: 5 } }));
  cl.script.push(err('messages.1.content.0: Invalid `signature` in `thinking` block. The block is bound to a different conversation. Remove the block, or set `thinking.block_binding.prefix_mismatch_behavior` to "drop_block".'));
  let retried = null;
  cl.script.push(b => { retried = b; return cl.reply('메모를 확인했습니다.')(); });
  const n = cl.calls.length;
  tg.msg(OWNER, '메모 보여줘');
  await until(() => texts().some(t => t === '메모를 확인했습니다.'), 8000, '회복한 답');
  assert.equal(cl.calls.length, n + 3);
  assert.ok(retried.messages.every(m => !Array.isArray(m.content) || m.content.every(b => b.type !== 'thinking')), '다시 보낼 때 생각 블록 없음');
  assert.ok(retried.messages.some(m => m.role === 'assistant' && m.content.some(b => b.type === 'tool_use' && b.id === 'tu_x1')), '도구 짝은 그대로');
  // 2) 묶음 설정을 받지 않는 계정 → 설정 없이 다시, 다음부터도 보내지 않음
  cl.script.push(err('thinking.block_binding: Extra inputs are not permitted'));
  cl.script.push(b => cl.reply(b.thinking ? '설정이 남아 있음' : '설정 없이 됨')());
  tg.msg(OWNER, '안녕?');
  await until(() => texts().some(t => /설정 없이 됨|설정이 남아 있음/.test(t)), 8000, '설정 끄고 다시');
  assert.ok(texts().includes('설정 없이 됨'));
  assert.equal(cl.calls.at(-1).headers['anthropic-beta'], undefined);
});

test('예약 버튼은 텔레그램 승인 후에만 누름', { skip: !CHROME }, async () => {
  cl.script.push(cl.tool('browser_open', { url: site.url + '/' }));
  cl.script.push(b => {
    const snap = b.messages.at(-1).content[0].content;
    const id = +snap.match(/\[(\d+)\] 버튼 "예약하기"/)[1];
    return cl.tool('browser_click', { id })();
  });
  cl.script.push(b => cl.reply(/눌렀습니다/.test(b.messages.at(-1).content[0].content) ? '예약을 마쳤습니다.' : '승인이 없어 멈췄습니다.')());
  tg.msg(OWNER, '가온 식당 12일 7시 4명 예약해줘');
  const ap = await until(() => tg.sent.find(x => x.method === 'sendPhoto' && /예약하기/.test(x.caption || '')), 20000, '승인 요청 사진');
  assert.match(ap.reply_markup, /ap:[0-9a-f]+:y/);
  const data = JSON.parse(ap.reply_markup).inline_keyboard[0][0].callback_data;
  tg.press(STRANGER, data, ap.message_id);
  await new Promise(r => setTimeout(r, 600));
  tg.press(OWNER, data, ap.message_id);
  await until(() => texts().some(t => t === '예약을 마쳤습니다.'), 20000, '예약 끝');
  assert.equal(await require('../src/tools/browser')._evaluate('document.title'), '예약완료');
  assert.ok(tg.sent.some(x => x.method === 'editMessageReplyMarkup' && /승인함/.test(JSON.stringify(x.reply_markup))));
});

test('웹 검색이 꺼진 계정·pause_turn·일하는 중 끼어들기', async () => {
  const before = cl.calls.length;
  cl.script.push(() => ({ status: 400, json: { type: 'error', error: { type: 'invalid_request_error', message: 'web search is not enabled for this organization' } } }));
  cl.script.push(b => ({ id: 'm', type: 'message', role: 'assistant', stop_reason: 'pause_turn', content: [{ type: 'text', text: '' }], usage: { input_tokens: 10, output_tokens: 1 } }));
  cl.script.push(cl.tool('schedule_list', {}));
  cl.script.push(b => cl.reply(JSON.stringify(b.messages.at(-1).content).includes('주인이 일하는 중에 보낸 말') ? '끼어든 말 반영' : '반영 안 됨')());
  cl.script.push(cl.reply('뒤이어 온 말에 답함'));   // 끼어든 말이 한발 늦으면 다음 차례로 처리됨
  tg.msg(OWNER, '예약 목록 보여줘');
  await until(() => cl.calls.length >= before + 3, 8000, 'pause 뒤 호출');
  tg.msg(OWNER, '그리고 하나 더');
  await until(() => texts().some(t => /끼어든 말 반영|반영 안 됨/.test(t)), 8000, '답');
  assert.ok(texts().some(t => /웹 검색이 꺼져/.test(t)));
  assert.equal(cl.calls[before + 1].body.tools.some(t => t.type === 'web_search_20250305'), false);
  // pause_turn 뒤에는 assistant 로 끝난 대화를 그대로 다시 보냄
  assert.equal(cl.calls[before + 2].body.messages.at(-1).role, 'assistant');
  if (texts().some(t => t === '반영 안 됨')) await until(() => texts().includes('뒤이어 온 말에 답함'), 8000, '다음 차례');
  await until(() => !app.bot.agent.busy && !app.bot.agent.queue.length, 8000, '쉬는 상태');
  cl.script.length = 0;
});

test('텔레그램으로 보낸 HTML 은 경마 예상기로 저장(Claude 를 부르지 않음)', async () => {
  const n = cl.calls.length;
  tg.files['docs/F1'] = Buffer.from('<!doctype html><title>출마표 예상 S4 v1.3</title>');
  tg.msg(OWNER, '', { text: undefined, document: { file_id: 'F1', file_name: '출마표_예상_S4_v1.3_20261210.html', mime_type: 'text/html' } });
  await until(() => texts().some(t => /예상기 파일로 저장했습니다: 출마표_예상_S4_v1.3_20261210.html/.test(t)), 5000, '저장 안내');
  const race = require('../src/tools/race');
  assert.deepEqual(race.models().map(m => m.name), ['출마표_예상_S4_v1.3_20261210.html']);
  assert.equal(cl.calls.length, n);
  const st = await (await api('/api/state')).json();
  assert.deepEqual(st.models.active, ['출마표_예상_S4_v1.3_20261210.html']);
  const add = await (await api('/api/models/add', { files: [{ name: '출마표_예상_C_v2.1.html', data: Buffer.from('<title>C</title>').toString('base64') }] })).json();
  assert.ok(add.ok);
  assert.equal(add.state.models.active.length, 2);
  const rm = await (await api('/api/models/remove', { name: '출마표_예상_C_v2.1.html' })).json();
  assert.equal(rm.state.models.active.length, 1);
});

test('하루 한도·/budget·/status·오류 후에도 대화가 이어짐', async () => {
  const config = require('../src/config');
  config.update({ dailyBudgetUsd: 0.0001 });
  const n = cl.calls.length;
  tg.msg(OWNER, '아무거나');
  await until(() => texts().some(t => /오늘 쓸 수 있는 금액/.test(t)), 5000, '한도 안내');
  assert.equal(cl.calls.length, n);
  tg.msg(OWNER, '/budget 7');
  await until(() => texts().some(t => /\$7 로 바꿨습니다/.test(t)), 5000);
  tg.msg(OWNER, '/status');
  await until(() => texts().some(t => /오늘 쓴 돈 약 \$/.test(t)), 5000);
  cl.script.push(() => ({ status: 401, json: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } }));
  tg.msg(OWNER, '안녕');
  await until(() => texts().some(t => /API 키가 맞지 않습니다/.test(t)), 5000);
  cl.script.push(b => {
    const roles = b.messages.map(m => m.role);
    const alternating = roles.every((r, i) => i === 0 || r !== roles[i - 1]);
    return cl.reply(alternating && roles[0] === 'user' ? '대화 정상' : '대화 꼬임:' + roles.join(','))();
  });
  tg.msg(OWNER, '다시 안녕');
  await until(() => texts().some(t => /대화 정상|대화 꼬임/.test(t)), 5000);
  assert.ok(texts().includes('대화 정상'), texts().filter(t => /대화/.test(t)).join('|'));
});
