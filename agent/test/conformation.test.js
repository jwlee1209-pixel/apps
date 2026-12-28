'use strict';
// 1세마 체형·보행 평가: 프로그램·자료 받기, 텔레그램 사진·영상·카탈로그 → 프로그램 돌리기 → Word 평가서, 한도·멈춤·다른 말 확인, PC 폴더, 기록
//   평가 프로그램은 fixtures/conf-program.js 의 지어낸 것(실제 프로그램·자료·채점 기준은 저장소에 없음). 말 이름·점수도 모두 지어낸 것.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { tempHome, serve, CHROME } = require('./helpers');
const { fakeTelegram, fakeClaude, until } = require('./fakes');
const HOME = tempHome();
process.env.GILNAVI_NO_OPEN = '1';
process.env.GILNAVI_ALLOW_LOCAL = '1';
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();
const secrets = require('../src/secrets');
const claude = require('../src/claude');
const conf = require('../src/tools/conformation');
const { parseJson, store, TIERS } = require('../src/tools/conformation-host');
const { Bot } = require('../src/bot');
const F = require('./fixtures/conf-program');

const ME = 7001, PC = fs.mkdtempSync(path.join(os.tmpdir(), 'gnpc-'));
let tg, cl, bot, mid = 500;
test.before(async () => {
  tg = await fakeTelegram(); cl = await fakeClaude();
  await secrets.load(); await secrets.set({ telegramToken: 'TESTTOKEN', anthropicKey: 'sk-test' });
  config.update({ telegram: { ownerChatId: ME }, endpoints: { telegram: tg.url, anthropic: cl.url }, dailyBudgetUsd: 20, conformation: { folder: PC } });
  bot = new Bot(); await bot.start();
  fs.writeFileSync(path.join(PC, 'hip_41.png'), F.png()); fs.writeFileSync(path.join(PC, 'hip_42.mp4'), Buffer.alloc(900));
});
test.after(async () => {
  await bot.stop(); await require('../src/tools/browser').shutdown(true);
  for (const s of [tg, cl]) { s.srv.closeAllConnections(); s.srv.close(); }
});

const send = (extra, g) => tg.push({ message: { message_id: ++mid, chat: { id: ME, type: 'private' }, from: { id: ME }, ...(g ? { media_group_id: g } : {}), ...extra } });
const doc = (id, name, mime, buf, more = {}) => { tg.files['docs/' + id] = buf; return { document: { file_id: id, file_name: name, mime_type: mime, file_size: buf.length, ...more } }; };
const texts = () => tg.sent.filter(m => m.method === 'sendMessage').map(m => m.text);
const docs = () => tg.sent.filter(m => m.method === 'sendDocument').map(m => m.document.name);
const said = body => body.messages.flatMap(m => (Array.isArray(m.content) ? m.content : [{ type: 'text', text: m.content }])).flatMap(b => (b.type === 'text' ? [b.text] : b.type === 'tool_result' ? [].concat(b.content).map(x => (typeof x === 'string' ? x : x.text || '')) : [])).join('\n');
const J = o => () => ({ id: 'm', type: 'message', role: 'assistant', stop_reason: 'end_turn', content: [{ type: 'text', text: typeof o === 'string' ? o : JSON.stringify(o) }], usage: { input_tokens: 1000, output_tokens: 200 } });
const E = (status, message, type = 'api_error') => () => ({ status, json: { type: 'error', error: { type, message } } });
const LM = { points: { a: [1, 2] } }, GAIT = { ok: 1 }, SCORE = { scores: { a: 4, b: 3 } }, TEXT = { overall: '가짜 종합 의견임.', strong: '가짜 강점', check: '가짜 확인', apt: '가짜 거리' };
const task = c => ((c.body.messages[0].content || []).map(b => b.text || '').join('').match(/\[task:(\w+)\]/) || [])[1];
const idle = () => until(() => !bot.agent.busy && !cl.script.length, 60000, '일 끝나기');

test('프로그램 알아보기: 제목·판 번호, 가장 새 판 쓰기, 모양이 다른 판은 거절', () => {
  assert.equal(conf.inspect(Buffer.from('<!doctype html><title>출마표 예상 S4 v1.3</title>' + ' '.repeat(300))), null);
  assert.equal(conf.current(), null);
  assert.throws(() => conf.saveProgram(Buffer.from(F.html(9, { drop: 'bDocx' }))), /bDocx/);
  const a = conf.saveProgram(Buffer.from(F.html(8)));
  assert.deepEqual([a.no, a.active, conf.verT(a)], [8, true, '8판']);
  const b = conf.saveProgram(Buffer.from(F.html(7)));
  assert.equal(b.active, false);
  assert.match(conf.programText(b), /7판을 저장했습니다\. 더 새 판\(8판\)/);
  for (const n of [9, 10, 11]) conf.saveProgram(Buffer.from(F.html(n)));
  assert.deepEqual(conf.programs().map(p => p.no), [11, 10, 9], '최근 세 판만 남긴다');
});

test('AI 답에서 JSON 읽기, 모델 나누기', () => {
  assert.deepEqual(parseJson('{"a":1}').value, { a: 1 });
  assert.deepEqual(parseJson('네.\n```json\n{"a":[1,2]}\n```').value, { a: [1, 2] });
  assert.deepEqual(parseJson('결과는 {"a":"}"} 입니다').value, { a: '}' });
  assert.equal(parseJson('없음').ok, false);
  assert.deepEqual(TIERS(), { default: 'claude-sonnet-5-6', complex: 'claude-opus-5-6' });
});

test('자료 묶음: 프로그램이 읽는 자리에 넣고, 이 PC 의 것이 더 새것이면 둔다', () => {
  assert.equal(conf.isData(Buffer.from('{"format":"다른 것"}' + ' '.repeat(80))), false);
  assert.ok(conf.isData(F.data()));
  assert.deepEqual(conf.importData(F.data(12)), { n: 4, kept: 0 });
  assert.deepEqual(conf.dataStatus(), { evals: 1, ledger: 12, field: 1, sales: ['2099 가짜 경매'] });
  assert.deepEqual(conf.importData(F.data(5, '2025-01-01T00:00:00Z')), { n: 0, kept: 4 });
  assert.equal(conf.dataStatus().ledger, 12);
  assert.throws(() => conf.importData(Buffer.from('{"format":"gilnavi-conformation-data"')), /깨짐/);
  store.set('evals1y', '../나쁜/이름', { a: 1 });   // 문서 이름이 폴더 밖으로 나가지 않는다
  assert.deepEqual(store.get('evals1y', '../나쁜/이름'), { a: 1 });
  assert.ok(fs.readdirSync(path.join(HOME, 'conformation', 'db')).every(f => /^[\w~%.-]+$/.test(f)));
  store.del('evals1y', '../나쁜/이름');
  assert.equal(conf.dataStatus().evals, 1);
});

test('프로그램 옆 ‘체형평가’ 폴더에서 한 번만 가져오기', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gnexe-'));
  fs.mkdirSync(path.join(d, '체형평가'));
  fs.writeFileSync(path.join(d, '체형평가', '평가.html'), F.html(12));
  fs.writeFileSync(path.join(d, '체형평가', '자료.json'), F.data(20, '2026-03-01T00:00:00Z'));
  fs.writeFileSync(path.join(d, '다른것.html'), '<title>예상</title>' + ' '.repeat(300));
  assert.deepEqual(conf.importNear(d).sort(), ['자료.json', '평가.html'].sort());
  assert.equal(conf.current().no, 12);
  assert.equal(conf.dataStatus().ledger, 20);
  assert.deepEqual(conf.importNear(d), []);
  assert.deepEqual(conf.importNear(path.join(d, '없는폴더')), []);
});

test('글로 받은 카탈로그를 글자 있는 PDF 로 만들기', () => {
  const s = conf.textPdf('Hip No. 7\nBy GAON STAR (2018). “Sample” winner — $1\n1st dam\n' + 'long words '.repeat(40)).toString('latin1');
  assert.match(s, /^%PDF-1\.4/);
  assert.match(s, /\(By GAON STAR \\\(2018\\\)\. "Sample" winner - \$1\) Tj/);
  const at = [...s.matchAll(/^(\d{10}) 00000 n $/gm)].map(m => +m[1]);
  at.forEach((o, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, o), `객체 ${i + 1} 위치`));
});

test('텔레그램: 사진·영상·카탈로그 묶음 → 평가 → Word 평가서', { skip: !CHROME }, async () => {
  const calls0 = cl.calls.length;
  cl.script.push(body => {
    const t = said(body), n = k => (t.match(new RegExp(`\\d{8}-\\d{6}-\\w\\w_${k}`)) || [])[0];
    assert.match(t, /hip_31_-_colt\.png \(사진\)/); assert.match(t, /hip_31_walk\.mp4 \(영상 21초, /); assert.match(t, /cat\.pdf \(PDF\)/);
    assert.ok(body.tools.some(x => x.name === 'conformation_evaluate'));
    return cl.tool('conformation_evaluate', { photo: n('hip_31_-_colt.png'), video: n('hip_31_walk.mp4'), catalog: n('cat.pdf'), mstn: 'AG', sale: '2099 가짜 경매' }, '평가를 시작합니다.')();
  });
  let last = null;
  cl.script.push(J('설명 없이 JSON 만 달라고 했는데도 덧붙인 말'), J(LM), J(GAIT), J(SCORE), J(TEXT));   // 첫 답이 깨지면 한 번 더 묻는다
  cl.script.push(body => { last = body; return cl.reply('Hip 31(AG) B 64.3점입니다.')(); });
  send({ ...doc('V1', 'hip_31_walk.mp4', 'video/mp4', Buffer.alloc(3000, 7)), animation: { file_id: 'V1', file_name: 'hip_31_walk.mp4', mime_type: 'video/mp4', duration: 21, file_size: 3000 } }, 'G1');   // 소리 없는 영상
  send(doc('P1', 'hip_31_-_colt.png', 'image/png', F.png()), 'G1');
  send(doc('C1', 'cat.pdf', 'application/pdf', Buffer.from('%PDF-1.4\n(BY GAON STAR, sample) Tj\n%%EOF')), 'G1');
  await until(() => texts().some(t => /Hip 31\(AG\) B/.test(t)), 60000, '답');
  await idle();
  const name = docs().find(n => /^Hip31_체형보행평가_\d{8}\.docx$/.test(n));
  assert.ok(name, docs().join());
  const saved = fs.readFileSync(path.join(HOME, 'reports', name)).toString();
  assert.ok(saved.length > 1500000, '큰 파일도 그대로 받는다');
  const got = JSON.parse(saved.slice(8));
  assert.deepEqual([got.info.hip, got.info.mstn, got.info.sale, got.info.sire, got.led, got.text], ['31', 'AG', '2099 가짜 경매', 'GAON STAR', 20, '가짜 종합 의견임.']);
  // AI 물음: 정밀 단계는 Opus, 나머지는 Sonnet. 그림은 이름표와 함께, 온도 없이
  const qs = cl.calls.slice(calls0).filter(c => task(c));
  assert.deepEqual(qs.map(c => [task(c), c.body.model]), [['lm', 'claude-opus-5-6'], ['lm', 'claude-opus-5-6'], ['gait', 'claude-sonnet-5-6'], ['score', 'claude-opus-5-6'], ['text', 'claude-sonnet-5-6']]);
  assert.deepEqual(qs[0].body.messages[0].content.map(b => b.type), ['text', 'image', 'text', 'image', 'text']);
  assert.equal(qs[0].body.messages[0].content[1].source.media_type, 'image/jpeg');
  assert.ok(qs.every(c => c.body.temperature === undefined && !c.body.tools && c.body.output_config.effort === 'medium'));
  assert.match(qs[2].body.messages[0].content[0].text, /hip_31_walk\.mp4 3000/);
  // 진행은 메시지 하나를 고쳐 가며
  const prog = tg.sent.filter(m => m.method === 'editMessageText');
  assert.ok(prog.length >= 1 && new Set(prog.map(m => m.message_id)).size === 1);
  assert.match(prog[prog.length - 1].text, /✓ 기준점\n✓ 걸음\n✓ 채점\n✓ 문장/);
  const r = said(last);
  assert.match(r, /De Meric B · 64\.3점 · 등급 범위 B~B\+\(63\.3~65\.3점\) · FotoSelect 추정 P2\(범위 P1~P3, 대장 20두\)/);
  assert.match(r, /오버트랙 0\.11 H\(2회\)/); assert.match(r, /\[종합 의견\] 가짜 종합 의견임\./); assert.match(r, /AI 5번/); assert.match(r, /MSTN AG/);
  assert.ok(claude.todayUsd() > 0.02);
  // 기록과 다시 받기
  assert.equal(conf.dataStatus().evals, 2);
  assert.match(conf.records({ query: '31' }).text, /평가 기록 2건[\s\S]*Hip 31 · GAON STAR · MSTN AG · B 64\.3점[\s\S]*MSTN GG · C 55\.5점/);
  assert.equal(conf.records({ query: 'hip 31', send: 'word' }).file.name, name);
  assert.match(conf.records({ query: '31', send: 'json' }).file.name, /^Hip31_평가_\d{8}\.json$/);
  assert.match(conf.records({ query: '999' }).text, /없습니다/);
  assert.equal(fs.readdirSync(path.join(HOME, 'inbox')).length, 3);
});

test('텔레그램: 카탈로그가 뒤따라 오면 시작 전에 기다렸다 함께 넣고, 없으면 그대로 시작한다', { skip: !CHROME }, async () => {
  config.update({ endpoints: { conformationWaitMs: 6000 } });
  const pick = (body, n) => (said(body).match(new RegExp(`\\d{8}-\\d{6}-\\w\\w_${n}`)) || [])[0];
  const go = body => cl.tool('conformation_evaluate', { photo: pick(body, 'hip_33\\.png'), video: pick(body, 'hip_33_walk\\.mp4'), ...(pick(body, 'cat33\\.pdf') ? { catalog: pick(body, 'cat33\\.pdf') } : {}) })();
  let again = null, n0 = tg.sent.length;
  cl.script.push(go, body => { again = body; return go(body); }, J(LM), J(GAIT), J(SCORE), J(TEXT), cl.reply('33 끝.'));
  send(doc('P33', 'hip_33.png', 'image/png', F.png()), 'G33'); send(doc('V33', 'hip_33_walk.mp4', 'video/mp4', Buffer.alloc(2500, 3)), 'G33');
  await until(() => tg.sent.slice(n0).some(m => /아직 받지 못한 것: 카탈로그\n[\s\S]*6초 뒤/.test(m.text || '')), 15000, '기다린다는 말');
  send(doc('C33', 'cat33.pdf', 'application/pdf', Buffer.from('%PDF-1.4\n(BY NARAE SOL, sample) Tj\n%%EOF')));
  await until(() => texts().includes('33 끝.'), 60000, '답'); await idle();
  assert.match(said(again), /아직 시작하지 않았습니다[\s\S]*cat33\.pdf/);
  const j = JSON.parse(conf.records({ query: '33', send: 'json' }).file.buf.toString());
  assert.equal(j.info.sire, 'NARAE SOL');
  assert.equal(tg.sent.slice(n0).filter(m => /아직 받지 못한 것/.test(m.text || '')).length, 1, '한 번만 기다린다');
  // 더 오지 않으면 받은 것만으로. 파일 없이 말로 시킨 차례에는 기다리지 않는다
  config.update({ endpoints: { conformationWaitMs: 700 } }); n0 = tg.sent.length;
  cl.script.push(body => cl.tool('conformation_evaluate', { photo: pick(body, 'hip_34\\.png') })(), J(LM), J(SCORE), J(TEXT), cl.reply('34 끝.'));
  send(doc('P34', 'hip_34.png', 'image/png', F.png(), {}));
  await until(() => texts().includes('34 끝.'), 60000, '답'); await idle();
  assert.match(tg.sent.slice(n0).map(m => m.text || '').join('\n'), /아직 받지 못한 것: 걸음걸이 영상·카탈로그/);
  n0 = tg.sent.length;
  cl.script.push(cl.tool('conformation_evaluate', { photo: 'hip_41.png' }), J(LM), J(SCORE), J(TEXT), cl.reply('41 끝.'));
  send({ text: 'PC 폴더의 hip 41 평가' });
  await until(() => texts().includes('41 끝.'), 60000, '답'); await idle();
  assert.doesNotMatch(tg.sent.slice(n0).map(m => m.text || '').join('\n'), /아직 받지 못한 것/);
});

test('마번이 다른 파일: 주인이 거절하면 시작하지 않고, 승인하면 그대로 한다', { skip: !CHROME }, async () => {
  const asks = [];
  await assert.rejects(conf.evaluate({ photo: 'hip_41.png', video: 'hip_42.mp4' }, { approve: async q => { asks.push(q); return false; } }), /같은 말의 파일이 아니라고/);
  assert.match(asks[0].detail, /Hip이 서로 다릅니다 — 41 · 42[\s\S]*승인 → ‘같은 말이 맞음 — 그대로 올리기’[\s\S]*거절 → ‘올리지 않음’/);
  // 말씀하신 마번과 파일 이름이 다르면 시작 전에 한 번만 묻는다
  asks.length = 0;
  await assert.rejects(conf.evaluate({ photo: 'hip_41.png', hip: '043' }, { approve: async q => { asks.push(q); return false; } }), /마번과 파일 이름이 달라/);
  assert.match(asks[0].detail, /Hip 43인데 파일 이름은 hip_41\.png\(Hip 41\)/);
  cl.script.push(J(LM), J(GAIT), J(SCORE), J(TEXT));
  asks.length = 0;
  const r = await conf.evaluate({ photo: 'hip_41.png', video: 'hip_42.mp4', hip: '41' }, { approve: async q => { asks.push(q); return true; } });
  assert.equal(asks.length, 1);
  assert.match(r.text, /\[주인에게 물은 것\][^\n]*그대로 올리기/);
  assert.equal(r.R.score, 64.3);
});

test('파일 이름: 마번 읽기, 이름 없는 사진은 말마다 다르게, 말씀하신 마번 붙이기', () => {
  for (const [n, h] of [['hip_0118_-_colt.jpg', '118'], ['keesep99_77_walk.mp4', '77'], ['0077modified (1).jpg', '77'], ['20261222_193000.mp4', ''], ['IMG_1234.MOV', ''], ['photo1.jpg', ''], ['chip_12.jpg', '']]) assert.equal(conf.nameHip(n), h, n);
  assert.equal(conf.workName('photo1.jpg', '20260102-030405-ab', ''), 'photo1_20260102-030405-ab.jpg');
  assert.equal(conf.workName('photo1.jpg', '20260102-030405-ab', '118'), 'hip_118_photo1_20260102-030405-ab.jpg');
  assert.equal(conf.workName('gaon star x maru.jpg', 's', '118'), 'hip_118_gaon star x maru.jpg');
  assert.equal(conf.workName('hip_77.jpg', 's', '118'), 'hip_77.jpg');
});

test('실패한 단계는 한 번 이어서, 쓸 수 없는 모델은 기본 모델로, 키 문제는 바로 알림', { skip: !CHROME }, async () => {
  config.update({ model: 'claude-sonnet-5-5' });   // 기본 두뇌를 이전 판으로 두어, 어느 쪽으로 바뀌었는지 보이게
  cl.script.push(E(404, 'model: claude-opus-5-6 not found', 'not_found_error'), J(LM), E(400, 'bad prompt', 'invalid_request_error'), J(TEXT), J(SCORE), J(TEXT));
  const n0 = cl.calls.length, r = await conf.evaluate({ photo: 'hip_41.png' });
  const m = cl.calls.slice(n0).map(c => `${task(c)} ${c.body.model.replace('claude-', '')}`);
  assert.deepEqual(m, ['lm opus-5-6', 'lm sonnet-5-5', 'score sonnet-5-5', 'text sonnet-5-6', 'score sonnet-5-5'], '문장은 5분 안의 같은 물음이라 다시 묻지 않는다');
  cl.script.length = 0;
  assert.match(r.text, /기본 모델로 계산/); assert.match(r.text, /영상이 없어 ‘사진만’/); assert.equal(r.R.state.done, true);
  cl.script.push(E(401, 'invalid x-api-key', 'authentication_error'));
  await assert.rejects(conf.evaluate({ photo: 'hip_41.png' }), /API 키를 쓸 수 없습니다/);
});

test('하루 한도: 모자라면 시작하지 않고, 도중에 닿으면 미완료로 밝힘', { skip: !CHROME }, async () => {
  config.update({ dailyBudgetUsd: +(claude.todayUsd() + 0.3).toFixed(2) });
  await assert.rejects(conf.evaluate({ photo: 'hip_41.png' }), /남은 금액이 약 \$0\.\d+라[\s\S]*\/budget/);
  config.update({ dailyBudgetUsd: 20 });
  cl.script.push(() => { config.update({ dailyBudgetUsd: 0.001 }); return J(LM)(); });
  const r = await conf.evaluate({ photo: 'hip_41.png' });
  config.update({ dailyBudgetUsd: 20 });
  assert.match(r.text, /하루 한도에 닿아/); assert.match(r.text, /\[미완료\]/); assert.equal(r.word, null);
});

test('멈추기: 도중에 멈추면 평가 탭을 닫고 알림', { skip: !CHROME }, async () => {
  const ctl = new AbortController();
  cl.script.push(() => { setTimeout(() => ctl.abort(), 200); return J(LM)(); }, J(SCORE), J(TEXT));
  await assert.rejects(conf.evaluate({ photo: 'hip_41.png' }, { signal: ctl.signal }), /멈췄습니다/);
  cl.script.length = 0;
});

test('PC 폴더·주소에서 파일 찾기, 잘못 준 파일 알리기', async t0 => {
  fs.mkdirSync(path.join(PC, '세일'), { recursive: true });
  fs.writeFileSync(path.join(PC, '세일', 'hip_0118_-_walk.mov'), Buffer.alloc(2000));
  fs.writeFileSync(path.join(PC, 'hip_1118.mp4'), Buffer.alloc(10)); fs.writeFileSync(path.join(PC, '메모.txt'), 'x');
  const t = conf.pcFiles({ query: 'Hip 118' });
  assert.match(t, /1개\):\n1\) 세일\/hip_0118_-_walk\.mov \(영상, 2KB/);
  assert.doesNotMatch(conf.pcFiles({}), /메모/);
  assert.match(conf.pcFiles({ query: '없는말' }), /없습니다/);
  await assert.rejects(conf.evaluate({ video: '../../etc/passwd' }), /찾지 못했습니다/);
  await assert.rejects(conf.evaluate({ photo: 'hip_1118.mp4' }), /사진 파일이 아닙니다/);
  await assert.rejects(conf.evaluate({ catalog_text: 'Hip No. 5 '.repeat(20) }), /사진이나 걸음걸이 영상이 있어야/);
  const web = await serve((q, r) => { if (q.url === '/go') { r.writeHead(302, { location: '/hip_9.png' }); return r.end(); } r.writeHead(200, { 'content-type': q.url.endsWith('.png') ? 'image/png' : 'text/html' }); r.end(q.url.endsWith('.png') ? F.png() : '<p>웹 페이지</p>'); });
  t0.after(() => { web.srv.closeAllConnections(); web.srv.close(); });
  await assert.rejects(conf.evaluate({ photo: web.url + '/page' }), /사진 파일이 아닙니다\(text\/html\)/);
  if (CHROME) {
    cl.script.push(J(LM), J(SCORE), J(TEXT));
    const r = await conf.evaluate({ photo: web.url + '/go' });
    assert.equal(r.R.info.hip, '9');
  }
});

test('텔레그램: 20MB 넘는 영상 안내, 평가 프로그램·자료 파일 받기, 다른 HTML 은 예상기로', async () => {
  const n0 = tg.sent.length, c0 = cl.calls.length, sentNow = () => tg.sent.slice(n0).filter(m => m.method === 'sendMessage').map(m => m.text);
  send({ video: { file_id: 'BIG', file_name: 'hip_77_walk.mp4', mime_type: 'video/mp4', duration: 60, file_size: 45 * 1024 * 1024 } });
  await until(() => sentNow().some(t => /20MB/.test(t)), 8000, '안내');
  assert.match(sentNow()[0], /‘hip_77_walk\.mp4’\(45\.0MB\)[\s\S]*① [\s\S]*‘동영상’[\s\S]*② [\s\S]*PC 폴더에서 hip 77 평가해 줘[\s\S]*③/);
  send(doc('H1', '체형.html', 'text/html', Buffer.from(F.html(13)))); send(doc('H2', '자료.json', 'application/json', Buffer.concat([F.data(33, '2026-05-01T00:00:00Z'), Buffer.alloc(2.2e6, ' ')])));
  send(doc('H3', '예상.html', 'text/html', Buffer.from('<!doctype html><title>출마표 예상 v1.0</title>' + ' '.repeat(300))));
  await until(() => sentNow().length >= 4, 8000, '저장 알림');
  assert.ok(sentNow().some(t => /체형·보행 평가’ 13판을 저장/.test(t)) && sentNow().some(t => /대장 33두/.test(t)) && sentNow().some(t => /예상기 파일로 저장했습니다: 예상\.html/.test(t)));
  assert.equal(conf.current().no, 13);
  assert.equal(cl.calls.length, c0, '저장만 할 때는 Claude 를 부르지 않는다');
});

test('설정 화면 ⑭: 상태·폴더·모델·파일 넣기', async () => {
  const setup = require('../src/setup-server').create({ bot, onQuit: () => {} });
  await setup.listen(0);
  const api = async (p, b) => (await fetch(`http://127.0.0.1:${setup.port}${p}`, { method: b ? 'POST' : 'GET', headers: { 'x-token': setup.token, 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })).json();
  try {
    const s = (await api('/api/state')).conformation;
    assert.deepEqual([s.program.ver, s.data.ledger, s.folder, s.complexModel], ['13판', 33, PC, 'claude-opus-5-6']);
    assert.match((await api('/api/save', { confFolder: '/없는/폴더' })).message, /폴더가 없습니다/);
    const r = await api('/api/save', { confFolder: '', confModel: 'claude-sonnet-5-6' });
    assert.deepEqual([r.ok, r.state.conformation.folderSet, r.state.conformation.complexModel], [true, false, 'claude-sonnet-5-6']);
    assert.match(r.state.conformation.folder, /Downloads$/);
    const a = await api('/api/conformation/add', { files: [{ name: 'x.html', data: Buffer.from(F.html(14)).toString('base64') }] });
    assert.ok(a.ok && a.state.conformation.program.ver === '14판', a.message);
    assert.equal((await api('/api/conformation/add', { files: [{ name: 'x.html', data: Buffer.from('<title>아님</title>').toString('base64') }] })).ok, false);
    if (CHROME) assert.match((await api('/api/test', { what: 'conformation' })).message, /프로그램 14판 열기·AI 연결·Word 부품·영상 풀기 모두 됩니다/);
    config.update({ conformation: { folder: PC, complexModel: 'claude-opus-5-6' } });
  } finally { await setup.close(); }
});
