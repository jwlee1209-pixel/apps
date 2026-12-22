'use strict';
// 말혈통정보 자동 로그인 — 통합 로그인 화면(ssodmz, 스크립트로 저절로 넘어감)과 첫 방문 쿠키 화면을 거치는 경우. 가짜 서버는 fixtures/kra-site.js
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, CHROME } = require('./helpers');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
process.env.GILNAVI_ALLOW_LOCAL = '1';   // browser_open 으로 가짜 서버를 열 수 있게
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();
const X = require('./fixtures/kra-site');
const { ID, PW, posts, mode, api, profile, studbook } = X;

test.before(() => X.start());
test.after(() => X.stop());

test('통합 로그인 화면(빈 화면이 조금 뒤 스스로 넘어감)과 첫 방문 쿠키 화면을 거쳐도 끝까지 기다려 로그인 — 중간 주소를 ‘이미 로그인됨’으로 알지 않음', { skip: !CHROME }, async () => {
  await api('/api/save', { kraId: ID, kraPassword: PW });
  mode.sso = 'on'; mode.first = 'jsCheckA';
  X.logout();
  const n = posts.length;
  const t = await api('/api/test', { what: 'kra' });
  assert.equal(t.ok, true, t.message);
  assert.match(t.message, /^로그인했습니다/);
  assert.deepEqual(posts.slice(n), [{ id: ID, ok: true, pwOk: true }]);
  assert.match((await api('/api/test', { what: 'kra' })).message, /이미 로그인되어 있습니다/);
  X.logout(); mode.first = 'jsCheckB';   // 몇 시간 뒤: 프로필을 읽다가 스스로 다시 로그인
  const h = await studbook().collect('0099001', ['profile']);
  assert.deepEqual(h.login, []);
  assert.match(h.data.profile.text, /가짜말 강한 끝걸음/);
  assert.equal(posts.length, n + 2);
  // 통합 로그인이 살아 있으면 로그인 화면 없이 들어감
  X.logout(); mode.sso = 'alive';
  assert.match((await studbook().readPage(profile())).text, /가짜말/);
  assert.equal(posts.length, n + 2);
});

test('비서가 browser_open 으로 말혈통정보 화면을 열어도 프로그램이 스스로 로그인해 그 화면을 돌려줌 — 아이디·비밀번호는 비서에게 보이지 않음', { skip: !CHROME }, async () => {
  const open = require('../src/tools/index').BROWSER.find(t => t.name === 'browser_open').run;
  X.logout(); mode.sso = 'on';
  const n = posts.length, out = await open({ url: profile() });
  assert.match(out, /페이지: 말혈통정보/);
  assert.match(out, /가짜말 강한 끝걸음/);
  assert.equal(posts.length, n + 1);
  assert.match(await open({ url: profile() }), /가짜말/);
  assert.equal(posts.length, n + 1);
  // 말혈통정보가 아닌 주소(로그인 화면을 바로 연 경우)는 건드리지 않음
  assert.ok(!/자동 로그인/.test(await open({ url: X.loginUrl() })));
  assert.equal(posts.length, n + 1);
  // 저장하지 않았으면 까닭만 덧붙임
  await require('../src/secrets').set({ kraPassword: null });
  X.logout();
  const no = await open({ url: profile() });
  assert.match(no, /한국마사회 회원 로그인/);
  assert.match(no, /말혈통정보 자동 로그인 못 함 — 설정 화면 ⑬/);
  for (const t of [out, no]) assert.ok(!t.includes(ID) && !t.includes(PW));
  await api('/api/save', { kraId: ID, kraPassword: PW });
});

test('확인 화면에서 넘어가지 않으면 까닭을 알리고, 비밀번호가 틀린 것으로 치지 않음', { skip: !CHROME }, async () => {
  config.update({ endpoints: { kraLandMs: 1500, kraLoginWaitMs: 3000 } });
  try {
    X.logout(); mode.sso = 'hang';
    const n = posts.length;
    const a = await studbook().readPage(profile());
    assert.equal(a.login, true);
    assert.match(a.why, /로그인 확인 화면\(127\.0\.0\.1:\d+\)에서 넘어가지 않았습니다/);
    assert.equal(posts.length, n, '로그인 화면이 아니면 넣지 않음');
    assert.match((await api('/api/test', { what: 'kra' })).message, /넘어가지 않았습니다/, '로그인된 것으로 말하지 않음');
    mode.sso = 'hangAfter';   // 로그인은 됐는데 말혈통정보로 돌아오지 못함
    config.update({ endpoints: { kraLandMs: 4000 } });
    const b = await studbook().readPage(profile());
    assert.match(b.why, /로그인한 뒤 확인 화면\(127\.0\.0\.1:\d+\)에서 말혈통정보로 넘어가지 않았습니다/);
    assert.equal(posts.length, n + 1);
    assert.equal((await api('/api/state')).kraLogin.blocked, false);
    mode.sso = 'on';          // 풀리면 다시 넣지 않고 그대로 들어감
    assert.match((await studbook().readPage(profile())).text, /가짜말/);
    assert.equal(posts.length, n + 1);
    for (const s of [a.why, b.why]) assert.ok(!s.includes(ID) && !s.includes(PW));
  } finally { mode.sso = ''; mode.first = ''; config.update({ endpoints: { kraLandMs: 15000, kraLoginWaitMs: 8000 } }); }
});
