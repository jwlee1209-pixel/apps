'use strict';
// 말혈통정보 자동 로그인(kra-login.js): 가짜 한국마사회 로그인 화면 + 가짜 말혈통정보(세션 쿠키가 있어야 프로필·마명 검색이 열림)
// 아이디·비밀번호·말 이름·마번은 모두 지어낸 것
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { tempHome, serve, CHROME } = require('./helpers');
const { fakeTelegram, fakeClaude } = require('./fakes');
const home = tempHome();
process.env.GILNAVI_NO_OPEN = '1';
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();

const ID = 'tester01', PW = 'Pw!2#가9x', WRONG = 'wrong-pass-77';
const posts = [], evil = [];            // 가짜 로그인 화면이 받은 로그인 요청
const mode = { captcha: false, noKeys: false, prefill: false };   // noKeys: 키 입력이 칸에 닿지 않음, prefill: 칸에 다른 값이 미리 들어 있음
let epoch = 1;                          // 말혈통정보 세션 번호: 올리면 지금 세션이 풀림(로그아웃)
let kra, sb, tg, cl, app, base;

const html = (title, body) => `<!doctype html><html><head><meta charset=utf-8><title>${title}</title></head><body>${body}</body></html>`;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// 실제 한국마사회 로그인 화면 모양: 보이는 칸(fe_loginId·fe_loginPwd)과 숨은 폼(frm: returnURL·loginId·loginPwd), 단추는 fnLogin()
const loginPage = (ret, action) => html('한국마사회 회원 로그인', `<a href="/memb/login.do">로그인</a>
  <form id=frm method=post><input type=hidden name=returnURL id=returnURL value="${esc(ret)}"><input type=hidden name=loginId id=loginId><input type=hidden name=loginPwd id=loginPwd></form>
  <div class=box>아이디 <input type=text id=fe_loginId name=fe_loginId${mode.prefill ? ' value="olduser"' : ''}${mode.noKeys ? ' onbeforeinput="event.preventDefault()"' : ''}>
  비밀번호 <input type=password id=fe_loginPwd name=fe_loginPwd onkeydown="if (event.keyCode == 13) fnLogin();"${mode.prefill ? ' value="oldpass-1234"' : ''}${mode.noKeys ? ' onbeforeinput="event.preventDefault()"' : ''}>
  <button class=btn onclick="fnLogin();">로그인</button>${mode.captcha ? ' <img id=captchaImg src="/captcha.png" alt="보안 문자">' : ''}</div>
  <script>
  function enc(s) { return btoa(unescape(encodeURIComponent(s))).split('').reverse().join(''); }
  function fnLogin() {
    var i = document.getElementById('fe_loginId').value, p = document.getElementById('fe_loginPwd').value;
    if (!i) { alert('아이디를 입력해 주세요.'); return; }
    if (!p) { alert('비밀번호를 입력해 주세요.'); return; }
    document.getElementById('loginId').value = enc(i); document.getElementById('loginPwd').value = enc(p);
    var f = document.getElementById('frm'); f.action = '${action}'; f.submit();
  }
  </script>`);
const dec = s => Buffer.from(String(s || '').split('').reverse().join(''), 'base64').toString('utf8');
const form = async req => { let s = ''; for await (const c of req) s += c; return new URLSearchParams(s); };

test.before(async () => {
  tg = await fakeTelegram();
  cl = await fakeClaude();
  kra = await serve(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/memb/login.do') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(loginPage(u.searchParams.get('returnurl') || '/', '/memb/loginProc.do')); }
    if (u.pathname === '/memb/loginProc.do' && req.method === 'POST') {
      const f = await form(req);
      const id = dec(f.get('loginId')), pw = dec(f.get('loginPwd'));
      posts.push({ id, ok: id === ID && pw === PW, pwOk: pw === PW });
      if (id === ID && pw === PW) { res.writeHead(302, { location: f.get('returnURL') }); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(html('로그인', "<script>alert('아이디 또는 비밀번호가 일치하지 않습니다.'); history.back();</script>"));
    }
    res.writeHead(404); res.end();
  });
  sb = await serve(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const send = (title, body) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html(title, body)); };
    if (u.pathname === '/login_proc.jsp') { res.writeHead(302, { 'set-cookie': `SBSESS=${epoch}; Path=/`, location: u.searchParams.get('_returnUrl') }); return res.end(); }
    // 다른 곳의 로그인 화면(설정한 한국마사회 로그인 주소가 아님) — 여기에는 넣으면 안 됨
    if (u.pathname === '/memb/login.do') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(loginPage('/', '/memb/evil.do')); }
    if (u.pathname === '/memb/evil.do') { evil.push(1); return send('x', 'x'); }
    if (u.pathname.endsWith('s_evil.jsp')) { res.writeHead(302, { location: '/memb/login.do?r=1' }); return res.end(); }
    const jsp = (u.pathname.match(/\/(\w+)\.jsp$/) || [])[1] || '';
    const loggedIn = (req.headers.cookie || '').split(/;\s*/).includes(`SBSESS=${epoch}`);
    if (['s_hr_profile', 'stud_s_mapil_retrieve', 's_select_horse'].includes(jsp) && !loggedIn) {
      const ret = `${sb.url}/login_proc.jsp?_returnUrl=${encodeURIComponent(sb.url + u.pathname + u.search)}`;
      res.writeHead(302, { location: `${kra.url}/memb/login.do?returnurl=${encodeURIComponent(ret)}` });
      return res.end();
    }
    if (jsp === 's_hr_profile') return send('말혈통정보', `<div id=contents><p>프로필 — 가짜말 강한 끝걸음</p></div>`);
    if (jsp === 'stud_s_mapil_retrieve') return send('말혈통정보', `<div id=contents><form name=form action="s_select_horse.jsp" method=get>마명 <input name=mabun>
      <input type=radio name=sel value=1><input type=radio name=sel value=2><input type=submit value="검색"></form></div>`);
    if (jsp === 's_select_horse') return send('말혈통정보', `<div id=contents><p>검색어 : ${esc(u.searchParams.get('mabun') || '')}</p><table><tr><th>마명</th><th>마번</th><th>생년</th><th>성별</th><th>생산국</th><th>부마</th><th>모마</th><th>용도</th></tr>
      <tr><td>가짜말</td><td>0099001</td><td>2024</td><td>수</td><td>한국</td><td>가짜부마</td><td>가짜모마</td><td>경주</td></tr></table></div>`);
    return send('말혈통정보', '<div id=contents><p>해당 내용이 없습니다</p></div>');
  });
  config.update({ port: 0, endpoints: { anthropic: cl.url, telegram: tg.url, studbook: sb.url, studbookPaceMs: 5, kraLogin: `${kra.url}/memb/login.do`, kraLoginGapMs: 0, kraLoginWaitMs: 8000 } });
  const secrets = require('../src/secrets');
  await secrets.load();
  await secrets.set({ anthropicKey: 'sk-ant-test', telegramToken: 'TESTTOKEN' });
  app = await require('../src/main').main();
  base = `http://127.0.0.1:${app.server.port}`;
});
test.after(async () => {
  await require('../src/tools/browser').shutdown(true);
  await app.stopAll();
  for (const s of [tg, cl, kra, sb]) { s.srv.closeAllConnections(); s.srv.close(); }
});

const api = (p, body) => fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'x-token': app.server.token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const profile = () => `${sb.url}/html/info/ind/s_hr_profile.jsp?mabun=0099001`;
const studbook = () => require('../src/tools/studbook');
const browser = () => require('../src/tools/browser');
// 데이터 폴더(비서용 크롬 프로필 제외) 어디에도 비밀번호가 글자 그대로 남지 않음
function noPlainPassword() {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === 'chrome-profile' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
  for (const f of walk(home)) for (const p of [PW, WRONG]) assert.ok(!fs.readFileSync(f).includes(Buffer.from(p)), `${path.basename(f)} 에 비밀번호가 그대로 있음`);
}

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
  epoch++;
  const r = await studbook().search('가짜말');
  assert.equal(r.list.length, 1);
  assert.equal(r.list[0].hrNo, '0099001');
  assert.equal(posts.length, 2);
  epoch++;
  const who = await studbook().resolve({ name: '가짜말' });
  assert.equal(who.hrNo, '0099001');
  assert.equal(posts.length, 3);
});

test('비밀번호가 틀리면 한 번만 시도하고 사이트 알림을 알려 줌 — 같은 비밀번호로는 다시 시도하지 않음(계정 잠김 방지)', { skip: !CHROME }, async () => {
  await api('/api/save', { kraPassword: WRONG });
  epoch++;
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
  epoch++;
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
  epoch++;
  mode.captcha = true;
  const n = posts.length;
  const pg = await studbook().readPage(profile());
  mode.captcha = false;
  assert.equal(pg.login, true);
  assert.match(pg.why, /보안 문자/);
  assert.equal(posts.length, n);
  assert.equal(await browser()._evaluate("document.getElementById('fe_loginId').value + '|' + document.getElementById('fe_loginPwd').value"), '|');
  const other = await studbook().readPage(`${sb.url}/html/info/ind/s_evil.jsp?mabun=0099001`);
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
    epoch++;
    const n = posts.length;
    assert.match((await studbook().readPage(profile())).text, /가짜말/);
    assert.equal(posts.length, n + 1);
    epoch++;
    const pg = await studbook().readPage(profile());
    assert.equal(pg.login, true);
    assert.match(pg.why, /조금 전에 로그인했는데/);
    assert.equal(posts.length, n + 1);
  } finally { config.update({ endpoints: { kraLoginGapMs: 0 } }); }
});

test('설정 화면: 저장한 아이디·이퀴미터 기준값이 칸에 채워지고, 비밀번호 칸은 비어 있음(‘저장됨 ●●●●’)', { skip: !CHROME }, async () => {
  await api('/api/save', { eq_v200: '41.5', eq_org: '가짜연구소' });
  await browser().gotoTrusted(app.server.url());
  let v = null;
  for (let i = 0; i < 40 && !v; i++) { await new Promise(r => setTimeout(r, 150)); v = await browser()._evaluate("document.getElementById('kraId').value || ''"); }
  assert.equal(v, ID);
  assert.equal(await browser()._evaluate("document.getElementById('eq_v200').value"), '41.5', '⑬ 기준값 칸이 채워짐(전에는 늘 비어 있었음)');
  assert.equal(await browser()._evaluate("document.getElementById('eq_org').value"), '가짜연구소');
  assert.equal(await browser()._evaluate("document.getElementById('kraPassword').value"), '');
  assert.match(await browser()._evaluate("document.getElementById('kraPassword').placeholder"), /저장됨 ●●●●/);
  assert.match(await browser()._evaluate("document.getElementById('s13').querySelector('.state').textContent"), /자동 로그인 켜짐/);
});
