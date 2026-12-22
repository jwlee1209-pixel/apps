'use strict';
// 말혈통정보 자동 로그인(kra-login.js) — 가짜 서버는 fixtures/kra-site.js, 통합 로그인 화면을 거치는 경우는 kra-sso.test.js
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, CHROME } = require('./helpers');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();
const X = require('./fixtures/kra-site');
const { ID, PW, WRONG, posts, evil, mode, api, profile, studbook, browser, noPlainPassword } = X;

test.before(() => X.start());
test.after(() => X.stop());

test('아이디·비밀번호를 저장하지 않았으면 로그인 화면에 아무것도 넣지 않고, 저장하라고 알려 줌', { skip: !CHROME }, async () => {
  const pg = await studbook().readPage(profile());
  assert.equal(pg.login, true);
  assert.equal(pg.none, true);
  assert.match(pg.why, /설정 화면 ⑬/);
  assert.equal(posts.length, 0);
  const h = await studbook().collect('0099001', ['majuck', 'profile']);
  assert.deepEqual(h.login, ['프로필']);
  assert.match(studbook().brief(h), /로그인이 필요해 못 읽은 탭: 프로필 — 설정 ⑬에 한국마사회 회원 아이디·비밀번호를 저장하면 자동 로그인/);
  const st = await api('/api/state');
  assert.equal(st.kraLogin.saved, false);
  assert.equal(st.keys.kra, '');
});

test('저장하면 한국마사회 로그인 화면에 넣어 로그인하고, 원래 화면(프로필)을 다시 열어 읽음 — 비밀번호는 화면·기록에 남지 않음', { skip: !CHROME }, async () => {
  const r = await api('/api/save', { kraId: ID, kraPassword: PW });
  assert.equal(r.ok, true);
  assert.equal(r.state.keys.kra, '●●●●', '비밀번호는 끝 네 글자도 보이지 않음');
  assert.equal(r.state.kraLogin.id, ID);
  assert.ok(!JSON.stringify(r.state).includes(PW));
  const h = await studbook().collect('0099001', ['majuck', 'profile']);
  assert.deepEqual(h.login, []);
  assert.match(h.data.profile.text, /가짜말 강한 끝걸음/);
  assert.equal(posts.length, 1);
  assert.deepEqual(posts[0], { id: ID, ok: true, pwOk: true }, '아이디·비밀번호(특수문자·한글 포함)가 그대로 들어감');
  // 로그인한 뒤에는 다시 로그인하지 않음
  const pg = await studbook().readPage(profile());
  assert.match(pg.text, /가짜말/);
  assert.equal(posts.length, 1);
  const st = await api('/api/state');
  assert.equal(st.kraLogin.blocked, false);
  assert.ok(st.activity.some(a => a.text === '말혈통정보 자동 로그인'));
  noPlainPassword();
});

test('세션이 풀리면(몇 시간 뒤) 다시 자동 로그인 — 마명 검색도', { skip: !CHROME }, async () => {
  X.logout();
  const r = await studbook().search('가짜말');
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].hrNo, '0099001');
  assert.equal(posts.length, 2);
  X.logout();
  const who = await studbook().resolve({ name: '가짜말' });
  assert.equal(who.hrNo, '0099001');
  assert.equal(posts.length, 3);
});

test('비밀번호가 틀리면 한 번만 시도하고 사이트 알림을 알려 줌 — 같은 비밀번호로는 다시 시도하지 않음(계정 잠김 방지)', { skip: !CHROME }, async () => {
  await api('/api/save', { kraPassword: WRONG });
  X.logout();
  const n = posts.length;
  const pg = await studbook().readPage(profile());
  assert.equal(pg.login, true);
  assert.match(pg.why, /일치하지 않습니다/);
  assert.match(pg.why, /다시 시도하지 않습니다/);
  assert.ok(!pg.why.includes(WRONG) && !pg.why.includes(ID));
  assert.equal(posts.length, n + 1);
  assert.equal(posts[n].pwOk, false);
  // 로그인 칸은 비어 있음(아이디가 화면에 남지 않음)
  assert.equal(await browser()._evaluate("(document.getElementById('fe_loginId') || {}).value || ''"), '');
  // 다시 열어도 같은 비밀번호로는 시도하지 않음
  const again = await studbook().readPage(profile());
  assert.equal(again.login, true);
  assert.match(again.why, /앞서 자동 로그인이 되지 않았습니다/);
  const h = await studbook().collect('0099001', ['majuck', 'profile']);
  assert.deepEqual(h.login, ['프로필']);
  assert.match(studbook().brief(h), /프로필 — 자동 로그인 못 함: 앞서 자동 로그인이 되지 않았습니다/);
  await assert.rejects(studbook().collect('0099001', ['profile']), /말혈통정보가 로그인을 요구합니다\. 앞서 자동 로그인이 되지 않았습니다/);
  assert.equal(posts.length, n + 1);
  const st = await api('/api/state');
  assert.equal(st.kraLogin.blocked, true);
  noPlainPassword();
});

test('맞는 비밀번호로 다시 저장하면 한 번 더 — 설정 화면 ‘로그인 시험’', { skip: !CHROME }, async () => {
  await api('/api/save', { kraPassword: PW });
  const n = posts.length;
  const t = await api('/api/test', { what: 'kra' });
  assert.equal(t.ok, true, t.message);
  assert.match(t.message, /로그인했습니다/);
  assert.equal(posts.length, n + 1);
  const t2 = await api('/api/test', { what: 'kra' });
  assert.match(t2.message, /이미 로그인되어 있습니다/);
  assert.equal(posts.length, n + 1);
});

test('키 입력이 칸에 닿지 않거나(주인 PC v1.8.3 에서 실패한 경우) 칸에 다른 값이 미리 들어 있어도 정확히 넣어 로그인', { skip: !CHROME }, async () => {
  X.logout();
  mode.noKeys = true; mode.prefill = true;
  const n = posts.length;
  try {
    const pg = await studbook().readPage(profile());
    assert.ok(!pg.login, pg.why);
    assert.match(pg.text, /가짜말/);
    assert.equal(posts.length, n + 1);
    assert.deepEqual(posts[n], { id: ID, ok: true, pwOk: true });
  } finally { mode.noKeys = false; mode.prefill = false; }
});

test('보안 문자가 보이면 넣지 않음, 한국마사회가 아닌 곳의 로그인 화면에도 넣지 않음', { skip: !CHROME }, async () => {
  X.logout();
  mode.captcha = true;
  const n = posts.length;
  const pg = await studbook().readPage(profile());
  mode.captcha = false;
  assert.equal(pg.login, true);
  assert.match(pg.why, /보안 문자/);
  assert.equal(posts.length, n);
  assert.equal(await browser()._evaluate("document.getElementById('fe_loginId').value + '|' + document.getElementById('fe_loginPwd').value"), '|');
  const other = await studbook().readPage(X.evilPage());
  assert.equal(other.login, true);
  assert.match(other.why, /한국마사회 회원 로그인 화면이 아니어서/);
  assert.equal(evil.length, 0);
  assert.equal(await browser()._evaluate("document.getElementById('fe_loginId').value + '|' + document.getElementById('fe_loginPwd').value"), '|');
  assert.equal((await api('/api/state')).kraLogin.blocked, false, '시도하지 않은 것은 실패로 치지 않음');
});

test('로그인하자마자 다시 로그인을 요구하면 되풀이하지 않음', { skip: !CHROME }, async () => {
  config.update({ endpoints: { kraLoginGapMs: 60000 } });
  try {
    require('../src/tools/kra-login').reset();
    X.logout();
    const n = posts.length;
    assert.match((await studbook().readPage(profile())).text, /가짜말/);
    assert.equal(posts.length, n + 1);
    X.logout();
    const pg = await studbook().readPage(profile());
    assert.equal(pg.login, true);
    assert.match(pg.why, /조금 전에 로그인했는데/);
    assert.equal(posts.length, n + 1);
  } finally { config.update({ endpoints: { kraLoginGapMs: 0 } }); }
});

test('설정 화면: 저장한 아이디·이퀴미터 기준값이 칸에 채워지고, 비밀번호 칸은 비어 있음(‘저장됨 ●●●●’)', { skip: !CHROME }, async () => {
  await api('/api/save', { eq_v200: '41.5', eq_org: '가짜연구소' });
  await browser().gotoTrusted(X.settings());
  let v = null;
  for (let i = 0; i < 40 && !v; i++) { await new Promise(r => setTimeout(r, 150)); v = await browser()._evaluate("document.getElementById('kraId').value || ''"); }
  assert.equal(v, ID);
  assert.equal(await browser()._evaluate("document.getElementById('eq_v200').value"), '41.5', '⑬ 기준값 칸이 채워짐(전에는 늘 비어 있었음)');
  assert.equal(await browser()._evaluate("document.getElementById('eq_org').value"), '가짜연구소');
  assert.equal(await browser()._evaluate("document.getElementById('kraPassword').value"), '');
  assert.match(await browser()._evaluate("document.getElementById('kraPassword').placeholder"), /저장됨 ●●●●/);
  assert.match(await browser()._evaluate("document.getElementById('s13').querySelector('.state').textContent"), /자동 로그인 켜짐/);
});
