'use strict';
// 말혈통정보 자동 로그인 시험용 가짜 서버 — 한국마사회 로그인 화면·통합 로그인 화면·말혈통정보(세션 쿠키가 있어야 프로필·마명 검색이 열림)
// 아이디·비밀번호·말 이름·마번은 모두 지어낸 것. 부르는 시험 파일이 tempHome()·크롬 설정을 먼저 해 둔다
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { serve } = require('../helpers');
const { fakeTelegram, fakeClaude } = require('../fakes');
const config = require('../../src/config');
const home = process.env.GILNAVI_AGENT_HOME;

const ID = 'tester01', PW = 'Pw!2#가9x', WRONG = 'wrong-pass-77';
const posts = [], evil = [];            // 가짜 로그인 화면이 받은 로그인 요청
const mode = { captcha: false, noKeys: false, prefill: false,     // noKeys: 키 입력이 칸에 닿지 않음, prefill: 칸에 다른 값이 미리 들어 있음
  sso: '', first: '' };                 // sso: 통합 로그인 화면을 거침(on 켜짐 · alive 이미 로그인됨 · hang 멈춤 · hangAfter 로그인한 뒤 멈춤), first: 첫 방문에 심는 쿠키 이름
let epoch = 1;                          // 말혈통정보 세션 번호: 올리면 지금 세션이 풀림
const logout = () => { epoch++; };      // 몇 시간 지나 로그인이 풀린 것처럼
let kra, sso, sb, tg, cl, app, base;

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
const has = (req, c) => (req.headers.cookie || '').split(/;\s*/).includes(c);
const dec = s => Buffer.from(String(s || '').split('').reverse().join(''), 'base64').toString('utf8');
const form = async req => { let s = ''; for await (const c of req) s += c; return new URLSearchParams(s); };

async function start() {
  tg = await fakeTelegram();
  cl = await fakeClaude();
  kra = await serve(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/memb/login.do') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(loginPage(u.searchParams.get('returnurl') || '/', '/memb/loginProc.do')); }
    if (u.pathname === '/memb/loginProc.do' && req.method === 'POST') {
      const f = await form(req);
      const id = dec(f.get('loginId')), pw = dec(f.get('loginPwd'));
      posts.push({ id, ok: id === ID && pw === PW, pwOk: pw === PW });
      if (id === ID && pw === PW) { res.writeHead(302, { 'set-cookie': `KRASSO=${epoch}; Path=/`, location: f.get('returnURL') }); return res.end(); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      return res.end(html('로그인', "<script>alert('아이디 또는 비밀번호가 일치하지 않습니다.'); history.back();</script>"));
    }
    res.writeHead(404); res.end();
  });
  // 통합 로그인 화면(2026-12-22 실제로 본 모양): 글이 없는 빈 화면이 조금 뒤 스크립트로 말혈통정보 login_proc.jsp 로 넘어간다. 주소에 login_proc 이 들어 있음
  sso = await serve((req, res) => {
    const to = new URL(req.url.replace(/^\/+/, '/'), 'http://x').searchParams.get('returl') || '/';
    const stay = mode.sso === 'hang' || (mode.sso === 'hangAfter' && has(req, `KRASSO=${epoch}`));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><title></title>${stay ? '' : `<script>setTimeout(function () { location.href = ${JSON.stringify(to)}; }, 1200);</script>`}`);
  });
  const viaSso = back => `${sso.url}//pmi-sso2.jsp?returl=${encodeURIComponent(`${sb.url}/login_proc.jsp?_returnUrl=${encodeURIComponent(back)}`)}`;
  sb = await serve(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const send = (title, body) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html(title, body)); };
    if (u.pathname === '/login_proc.jsp' && mode.sso && mode.sso !== 'alive' && !has(req, `KRASSO=${epoch}`)) {   // 로그인돼 있지 않으면 로그인 화면으로
      res.writeHead(302, { location: `${kra.url}/memb/login.do?returnurl=${encodeURIComponent(viaSso(u.searchParams.get('_returnUrl')))}` });
      return res.end();
    }
    if (u.pathname === '/login_proc.jsp') { res.writeHead(302, { 'set-cookie': `SBSESS=${epoch}; Path=/`, location: u.searchParams.get('_returnUrl') }); return res.end(); }
    // 다른 곳의 로그인 화면(설정한 한국마사회 로그인 주소가 아님) — 여기에는 넣으면 안 됨
    if (u.pathname === '/memb/login.do') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(loginPage('/', '/memb/evil.do')); }
    if (u.pathname === '/memb/evil.do') { evil.push(1); return send('x', 'x'); }
    if (u.pathname.endsWith('s_evil.jsp')) { res.writeHead(302, { location: '/memb/login.do?r=1' }); return res.end(); }
    const jsp = (u.pathname.match(/\/(\w+)\.jsp$/) || [])[1] || '';
    const loggedIn = has(req, `SBSESS=${epoch}`);
    // 첫 방문: 쿠키만 심고 곧바로 다시 여는 빈 화면
    if (jsp && mode.first && !has(req, `${mode.first}=1`)) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(`<html><script>document.cookie = '${mode.first}=1; path=/'; setTimeout(function () { location.reload(); }, 700);</script></html>`); }
    if (['s_hr_profile', 's_hr_profile_all', 'stud_s_mapil_retrieve', 's_select_horse'].includes(jsp) && !loggedIn && mode.sso) { res.writeHead(302, { location: viaSso(sb.url + u.pathname + u.search) }); return res.end(); }
    if (['s_hr_profile', 's_hr_profile_all', 'stud_s_mapil_retrieve', 's_select_horse'].includes(jsp) && !loggedIn) {
      const ret = `${sb.url}/login_proc.jsp?_returnUrl=${encodeURIComponent(sb.url + u.pathname + u.search)}`;
      res.writeHead(302, { location: `${kra.url}/memb/login.do?returnurl=${encodeURIComponent(ret)}` });
      return res.end();
    }
    if (/^s_hr_profile(_all)?$/.test(jsp)) return send('말혈통정보', `<div id=contents><p>프로필 — 가짜말 강한 끝걸음</p><table><tr><th>마명</th><td>가짜말</td></tr></table></div>`);
    if (jsp === 'stud_s_mapil_retrieve') return send('말혈통정보', `<div id=contents><form name=form action="s_select_horse.jsp" method=get>마명 <input name=mabun>
      <input type=radio name=sel value=1><input type=radio name=sel value=2><input type=submit value="검색"></form></div>`);
    if (jsp === 's_select_horse') return send('말혈통정보', `<div id=contents><p>검색어 : ${esc(u.searchParams.get('mabun') || '')}</p><table><tr><th>마명</th><th>마번</th><th>생년</th><th>성별</th><th>생산국</th><th>부마</th><th>모마</th><th>용도</th></tr>
      <tr><td>가짜말</td><td>0099001</td><td>2024</td><td>수</td><td>한국</td><td>가짜부마</td><td>가짜모마</td><td>경주</td></tr></table></div>`);
    return send('말혈통정보', '<div id=contents><p>해당 내용이 없습니다</p></div>');
  });
  config.update({ port: 0, endpoints: { anthropic: cl.url, telegram: tg.url, studbook: sb.url, studbookPaceMs: 5, kraLogin: `${kra.url}/memb/login.do`, kraLoginGapMs: 0, kraLoginWaitMs: 8000 } });
  const secrets = require('../../src/secrets');
  await secrets.load();
  await secrets.set({ anthropicKey: 'sk-ant-test', telegramToken: 'TESTTOKEN' });
  app = await require('../../src/main').main();
  base = `http://127.0.0.1:${app.server.port}`;
}
async function stop() {
  await require('../../src/tools/browser').shutdown(true);
  await app.stopAll();
  for (const s of [tg, cl, kra, sso, sb]) { s.srv.closeAllConnections(); s.srv.close(); }
}

const api = (p, body) => fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'x-token': app.server.token, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
const profile = () => `${sb.url}/html/info/ind/s_hr_profile_all.jsp?mabun=0099001`;
const studbook = () => require('../../src/tools/studbook');
const browser = () => require('../../src/tools/browser');
// 데이터 폴더(비서용 크롬 프로필 제외) 어디에도 비밀번호가 글자 그대로 남지 않음
function noPlainPassword() {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? (e.name === 'chrome-profile' ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]));
  const files = walk(home);
  assert.ok(files.some(f => /secrets\.dat$/.test(f)), '비밀값 파일을 찾지 못함');
  for (const f of files) for (const p of [PW, WRONG]) assert.ok(!fs.readFileSync(f).includes(Buffer.from(p)), `${path.basename(f)} 에 비밀번호가 그대로 있음`);
}

module.exports = { start, stop, logout, ID, PW, WRONG, posts, evil, mode, api, profile, studbook, browser, noPlainPassword, evilPage: () => `${sb.url}/html/info/ind/s_evil.jsp?mabun=0099001`, settings: () => app.server.url(), loginUrl: () => `${kra.url}/memb/login.do` };
