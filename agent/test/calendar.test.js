'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { tempHome, serve } = require('./helpers');
const home = tempHome();
const config = require('../src/config');
const secrets = require('../src/secrets');
const core = require('../src/core');
core.ensureDirs();
const cal = require('../src/tools/calendar');

const RPORT = 15232;
let rad, google, gEvents = [], tokenCalls = [];
test.before(async () => {
  const rdir = path.join(home, 'radicale');
  fs.mkdirSync(rdir);
  fs.writeFileSync(path.join(rdir, 'users'), 'naverid:apppw123\n');
  fs.writeFileSync(path.join(rdir, 'config'), `[server]\nhosts = 127.0.0.1:${RPORT}\n[auth]\ntype = htpasswd\nhtpasswd_filename = ${rdir}/users\nhtpasswd_encryption = plain\n[storage]\nfilesystem_folder = ${rdir}/col\n[logging]\nlevel = warning\n`);
  rad = spawn('python3', ['-m', 'radicale', '--config', path.join(rdir, 'config')], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${RPORT}/`); break; } catch { await core.sleep(200); } }
  // 캘린더 하나 만들기
  const auth = 'Basic ' + Buffer.from('naverid:apppw123').toString('base64');
  const r = await fetch(`http://127.0.0.1:${RPORT}/naverid/cal1/`, { method: 'MKCALENDAR', headers: { authorization: auth, 'content-type': 'application/xml' },
    body: '<?xml version="1.0"?><C:mkcalendar xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav"><D:set><D:prop><D:displayname>내 캘린더</D:displayname></D:prop></D:set></C:mkcalendar>' });
  assert.ok(r.status < 300, 'MKCALENDAR ' + r.status);
  google = await serve(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const send = (code, j) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(j ? JSON.stringify(j) : ''); };
    if (req.url === '/token') {
      const p = new URLSearchParams(body); tokenCalls.push(Object.fromEntries(p));
      if (p.get('grant_type') === 'authorization_code') return p.get('code') === 'good' && p.get('code_verifier') ? send(200, { access_token: 'AT1', refresh_token: 'RT1', expires_in: 3600 }) : send(400, { error: 'invalid_grant' });
      return p.get('refresh_token') === 'RT1' ? send(200, { access_token: 'AT2', expires_in: 3600 }) : send(400, { error: 'invalid_grant' });
    }
    if (!/^Bearer AT/.test(req.headers.authorization || '')) return send(401, { error: { message: 'no auth' } });
    if (req.method === 'POST' && req.url === '/calendars/primary/events') { const e = { id: 'g' + (gEvents.length + 1), ...JSON.parse(body) }; gEvents.push(e); return send(200, e); }
    if (req.method === 'GET' && req.url.startsWith('/calendars/primary/events?')) return send(200, { items: gEvents });
    if (req.method === 'DELETE') { gEvents = gEvents.filter(e => !req.url.endsWith('/' + e.id)); return send(204); }
    send(404, { error: { message: 'nf' } });
  });
  config.load();
  config.update({ naver: { id: 'naverid' }, naverCal: { enabled: true }, googleCal: { clientId: 'cid' },
    endpoints: { naverCalDav: `http://127.0.0.1:${RPORT}/`, googleToken: google.url + '/token', googleApi: google.url, googleAuth: google.url + '/auth' } });
  await secrets.set({ naverAppPassword: 'apppw123', googleClientSecret: 'sec' });
});
test.after(() => { rad.kill(); google.srv.close(); });

test('네이버(CalDAV): 넣기·보기·지우기', async () => {
  const t = await cal.test('naver');
  assert.ok(t.ok, t.message);
  const r = await cal.add({ calendar: 'naver', title: '치과 정기검진', start: '2026-12-11T15:00', location: '가온치과' });
  assert.match(r, /12\/11\(금\) 15:00~16:00 치과 정기검진 @가온치과/);
  await cal.add({ calendar: 'naver', title: '연차', start: '2026-12-24', all_day: true });
  let l = await cal.list({ from: '2026-12-11', to: '2026-12-31' });
  assert.match(l, /일정 2개/);
  assert.match(l, /12\/24\(목\) 종일 연차/);
  assert.match(l, /\[네이버\] 12\/11\(금\) 15:00~16:00 치과 정기검진/);
  const day = await cal.list({ from: '2026-12-11' });
  assert.match(day, /12\/11\(금\) 일정 1개/);
  const id = l.match(/치과 정기검진 @가온치과 — (naver:\S+)/)[1];
  cal.setApprover(async () => false);
  assert.match(await cal.remove({ id }), /승인하지 않아/);
  cal.setApprover(async () => true);
  assert.match(await cal.remove({ id, title: '치과' }), /지웠습니다/);
  l = await cal.list({ from: '2026-12-11', to: '2026-12-31' });
  assert.match(l, /일정 1개/);
});

// 네이버처럼: 루트·.well-known 의 표준 찾기는 막혀 있고, /principals/users/<아이디>/ 로만 사용자 주소를 준다
test('네이버식 주소: 표준 찾기가 막혀도 /principals/users/아이디/ 로 연결, 못 찾으면 시도한 것을 알려 줌', async () => {
  let mode = 'naver';
  const seen = [];
  const proxy = await serve(async (req, res) => {
    let body = Buffer.alloc(0);
    for await (const c of req) body = Buffer.concat([body, c]);
    const u = new URL(req.url, 'http://x');
    seen.push(`${req.method} ${u.pathname}`);
    if (u.pathname === '/' || u.pathname.startsWith('/.well-known/')) { res.writeHead(403); return res.end('forbidden'); }
    let target = u.pathname;
    if (target.startsWith('/principals/users/naverid')) {
      if (mode === 'none') { res.writeHead(404); return res.end('nf'); }
      target = '/naverid/';
    }
    const h = {};
    for (const k of ['authorization', 'depth', 'content-type', 'if-match', 'if-none-match']) if (req.headers[k]) h[k] = req.headers[k];
    const r = await fetch(`http://127.0.0.1:${RPORT}${target}${u.search}`, { method: req.method, headers: h, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body });
    const out = Buffer.from(await r.arrayBuffer());
    const oh = {};
    for (const k of ['content-type', 'etag', 'location']) if (r.headers.get(k)) oh[k] = r.headers.get(k);
    res.writeHead(r.status, oh);
    res.end(out);
  });
  try {
    config.update({ endpoints: { naverCalDav: proxy.url } });
    const t = await cal.test('naver');
    assert.ok(t.ok, t.message);
    assert.match(t.message, /내 캘린더/);
    assert.ok(seen.some(x => /^PROPFIND \/principals\/users\/naverid\/$/.test(x)), seen.join(', '));
    const l = await cal.list({ from: '2026-12-11', to: '2026-12-31' });
    assert.match(l, /12\/24\(목\) 종일 연차/);
    // 사용자 주소도 없으면: 무엇을 시도했고 서버가 뭐라고 했는지
    mode = 'none';
    cal._resetNaverCache();   // 찾아 둔 주소를 잊고 다시 찾게
    const f = await cal.test('naver');
    assert.equal(f.ok, false);
    assert.match(f.message, /네이버 캘린더 주소를 찾지 못했습니다/);
    assert.match(f.message, /네이버 사용자 주소: 응답 404/);
    assert.match(f.message, /표준 찾기 \/: 응답 403/);
    assert.match(f.message, /서버 응답: \/ → 403 \/ \/\.well-known\/caldav → 403 \/ \/principals\/users\/naverid\/ → 404/);
  } finally {
    config.update({ endpoints: { naverCalDav: `http://127.0.0.1:${RPORT}/` } });
    proxy.srv.close();
  }
});

test('구글: OAuth 연결·넣기·보기', async () => {
  const st = cal.oauthStart('http://127.0.0.1:47615/oauth/google');
  assert.match(st.url, /code_challenge_method=S256/);
  assert.match(st.url, /access_type=offline/);
  await assert.rejects(cal.oauthFinish('bad', 'http://127.0.0.1:47615/oauth/google', st.verifier), /구글 연결 실패/);
  await cal.oauthFinish('good', 'http://127.0.0.1:47615/oauth/google', st.verifier);
  assert.equal(config.get().googleCal.connected, true);
  assert.equal(secrets.get('googleRefreshToken'), 'RT1');
  cal._reset();
  const r = await cal.add({ calendar: 'google', title: '회의', start: '2026-12-14T10:00', end: '2026-12-14T11:30' });
  assert.match(r, /구글 캘린더에 넣었습니다: 12\/14\(월\) 10:00~11:30 회의/);
  assert.equal(gEvents[0].start.timeZone, 'Asia/Seoul');
  assert.ok(tokenCalls.some(c => c.grant_type === 'refresh_token'), '갱신 토큰으로 접근 토큰 받기');
  const l = await cal.list({ from: '2026-12-14', to: '2026-12-15' });
  assert.match(l, /\[구글\] 12\/14\(월\) 10:00~11:30 회의/);
});

test('네이버 캘린더 시험 실패 안내', async () => {
  await secrets.set({ naverAppPassword: 'wrongpw' });
  let t = await cal.test('naver');
  assert.equal(t.ok, false);
  assert.match(t.message, /로그인을 거부했습니다/);
  assert.match(t.message, /애플리케이션 비밀번호/);
  config.update({ naverCal: { enabled: false } });
  t = await cal.test('naver');
  assert.match(t.message, /체크하고 저장/);
  config.update({ naverCal: { enabled: true } });
  await secrets.set({ naverAppPassword: 'apppw123' });
});

test('CalDAV 응답을 너그럽게 읽기(접두어 없음·다른 접두어)', async () => {
  assert.equal(cal._davHref('<multistatus xmlns="DAV:"><response><propstat><prop><current-user-principal><href>/principals/users/gildong/</href></current-user-principal></prop></propstat></response></multistatus>', 'current-user-principal'), '/principals/users/gildong/');
  assert.equal(cal._davHref('<A:prop><B:calendar-home-set xmlns:B="urn:ietf:params:xml:ns:caldav">\n  <A:href>https://cal.example/calendars/gildong/</A:href></B:calendar-home-set></A:prop>', 'calendar-home-set'), 'https://cal.example/calendars/gildong/');
  const srv = await serve((req, res) => {
    res.writeHead(207, { 'content-type': 'text/xml' });
    res.end(`<?xml version="1.0"?><multistatus xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">
<response><href>/calendars/gildong/</href><propstat><prop><resourcetype><collection/></resourcetype><displayname>모음</displayname></prop></propstat></response>
<response><href>/calendars/gildong/a1/</href><propstat><prop><resourcetype><collection/><C:calendar/></resourcetype><displayname>내 캘린더</displayname><C:supported-calendar-component-set><C:comp name="VEVENT"/></C:supported-calendar-component-set></prop></propstat></response>
<response><href>/calendars/gildong/t1/</href><propstat><prop><resourcetype><collection/><C:calendar/></resourcetype><displayname>할 일</displayname><C:supported-calendar-component-set><C:comp name="VTODO"/></C:supported-calendar-component-set></prop></propstat></response>
</multistatus>`);
  });
  try {
    const list = await cal._davCalendars(srv.url + '/calendars/gildong/', {});
    assert.deepEqual(list.map(c => [new URL(c.url).pathname, c.displayName, c.components.join()]), [['/calendars/gildong/a1/', '내 캘린더', 'VEVENT'], ['/calendars/gildong/t1/', '할 일', 'VTODO']]);
  } finally { srv.srv.close(); }
});
