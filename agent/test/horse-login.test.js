'use strict';
// 말 종합평가 — 프로필 탭: 로그인이 풀리면 스스로 다시 로그인, 번식 암말(외국·자마 성적), 로그인하지 못하면 그 부분만 뺌
//   가짜 서버·자료는 fixtures/horse-site.js (말·사람 이름, 마번, 등급, 지수, 성적은 모두 지어낸 것)
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, CHROME } = require('./helpers');
tempHome();
process.env.GILNAVI_NO_OPEN = '1';
if (CHROME) { process.env.GILNAVI_BROWSER = CHROME; process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox'; }
const core = require('../src/core');
core.ensureDirs();
require('../src/config').load();
const X = require('./fixtures/horse-site');
const horse = require('../src/tools/horse');
const report = require('../src/tools/horse-report');
const knicks = require('../src/tools/knicks');
const { setKey, setLogin, ID, PW, posts, clean, docxText, Y, KEY, KN, api } = X;

const only = async (keys, fn) => { const all = [...horse.KEYS]; horse.KEYS.splice(0, all.length, ...keys); try { return await fn(); } finally { horse.KEYS.splice(0, horse.KEYS.length, ...all); } };   // 시간을 줄이려고 탭 몇 개만 읽음

let site;
test.before(async () => { site = await X.start(); knicks.load(Buffer.from(KN.join('\n')), 'k.csv'); await setKey(KEY); await setLogin(ID, PW); });
test.after(() => site.stop());

test('번식 암말: 로그인한 프로필에서 외국 성적과 국내·외국 자마 성적까지', { skip: !CHROME }, () => only(['majuck', 'blood', 'profile'], async () => {
  const n = posts.length;
  X.logout();   // 몇 시간 지나 로그인이 풀린 것처럼
  const r = await horse.evaluate({ hr_no: '0099010' }), P = r.A.prof;
  assert.deepEqual(posts.slice(n), [{ ok: true }]);
  assert.equal(r.A.racing, false);
  for (const re of [/외국 성적: 9전\(2\/1\/1\) · 상금 88,000 USD · 블랙타입 \(1\/0\/0\) · 평균우승거리 1,450m/, /외국 거리별: 1,400m 5전 1-1-0 \/ 1,600m 4전 1-0-1/, new RegExp(`${Y - 9} 미국 1위 Sample's Pride S\\. \\[L\\]\n`),
    /자마 성적\(국내\): 생산 5두·출전 3두·우승 2두\(67%\) · 31전 6승\(승률 19%·복승률 35%\) · 평균우승거리 1,367m/, /자마 성적\(외국\): 생산 1두·출전 1두·우승 1두\(100%\) · 11전 1승/,
    new RegExp(`주요 자마\\(국내, 뛴 2두 가운데 상금순\\): 하늘결\\(GG\\) ${Y - 5}수 부마 SAMPLE's PRIDE 20전 4-3-2 가짜특별 2위 / 나래솔\\(미확인\\)`)]) assert.match(r.text, re);
  assert.deepEqual([P.home, P.foals.list.total, P.foals.list.ran, P.foals.listAbroad.list[0].prize], [null, 3, 2, '24,300 USD']);
  assert.ok(horse.board(r.A).some(x => x[0] === '자마(국내)' && x[2] === '3·2두'));
  assert.deepEqual(horse.board(r.A)[0], ['경주', '경주성적', '없음', '국내 출전 없음 · 외국 9전(2/1/1)']);
  assert.equal(r.A.facts.damSire, 'BLINE 3', '혈통표 탭이 비면 프로필에서');
  assert.ok(!/undefined|NaN|null/.test(r.text), r.text);
  const t = docxText((await report.build(r.A, { summary: '번식마로 본 잠정 의견임' })).buf);
  for (const s of ['외국 경주 성적', '국내 경주 성적 없음(외국 성적은 아래)', '1/0/0(1·2·3위)', '수상·주요 경주', "Sample's Pride S. [L]", '자마 성적', '31전 6승', '주요 자마', '하늘결(GG)', 'Echo Sample(미확인)', '자마 목록의 뛴 자마는 국내 2두로 위 합계(3두)와 다름']) assert.ok(t.includes(s), `보고서에 ‘${s}’ 없음`);
  assert.ok(!t.includes('푸른메아리자마'), '뛰지 않은 자마는 목록에서 뺌');
  assert.ok(t.indexOf('나래솔(미확인)') < t.indexOf('하늘결(GG)'), '마명 가나다순');
  clean(r.text, '평가 자료'); clean(t, '보고서');
}));

test('로그인 정보를 저장하지 않았거나 비밀번호가 틀리면 프로필만 빼고 보고서를 만들고 까닭을 적음 — 틀린 비밀번호로는 한 번만', { skip: !CHROME }, () => only(['majuck', 'profile'], async () => {
  X.logout();
  await setLogin('', '');
  const a0 = await horse.evaluate({ hr_no: '0099001' });
  assert.match(a0.text, /프로필 탭: 못 읽음 — 설정 ⑬에 한국마사회 회원 아이디·비밀번호를 저장하면 자동 로그인/);
  assert.ok(docxText((await report.build(a0.A, {})).buf).includes('자마 성적)은 읽지 못해 빠졌음: 설정 ⑬에'));
  await setLogin(ID, 'wrong-1234');
  const k = posts.length, a1 = await horse.evaluate({ hr_no: '0099001' });
  assert.match(a1.text, /프로필 탭: 못 읽음 — 자동 로그인 못 함: 자동 로그인이 되지 않았습니다\(로그인 화면 알림: “아이디 또는 비밀번호가 일치하지 않습니다\.”\)/);
  const a2 = await horse.evaluate({ hr_no: '0099001' });
  assert.match(a2.text, /앞서 자동 로그인이 되지 않았습니다/);
  assert.deepEqual(posts.slice(k), [{ ok: false }], '틀린 비밀번호로는 한 번만');
  assert.ok(!a1.text.includes('wrong-1234') && !a1.text.includes(ID));
}));
