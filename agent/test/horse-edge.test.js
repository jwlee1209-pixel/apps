'use strict';
// 말 종합평가 — 자료가 빠진 말(미출주·결과 표에 없음·부모 자료 없음)·같은 이름·인증키 없음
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

test('자료가 거의 없는 2세(결과 표에 없음·미출주·부모 유전자형 없음): 빈 값을 지어내지 않고 보고서까지', { skip: !CHROME }, async () => {
  const said = [], n = posts.length;
  const r = await horse.evaluate({ name: '노을별' }, { progress: t => said.push(t) });
  assert.equal(said.length, 1);
  assert.deepEqual(posts.slice(n), [{ ok: true }]);
  const again = await only(['majuck', 'profile'], () => horse.evaluate({ hr_no: '0099002' }));
  assert.ok(again.A.prof && again.A.prof.anc);
  assert.equal(posts.length, n + 1, '로그인이 살아 있으면 다시 로그인하지 않음');
  for (const re of [/MSTN 실측: 없음\(이 말이 K-NICKS 결과 표에 없음\)/, /부마 모름부마\(미확인\) × 모마 모름모마\(미확인\)/, /5대 혈통표: 못 읽음/, /종합등급 - · GCV - · 배합등급 - · 추정 스피드유전자형 자료 없음 · 자마 체고 - · 자마 체중 -\n/,
    /부마 육종가 -·스피드 -·체고형 -·평균우승거리 -/, /경주: 국내 출전 없음/, /공공데이터 조교: 최근 45일 조교 기록이 없음/, /진료\(최근 1년\): 없음/]) assert.match(r.text, re);
  assert.ok(!/undefined|NaN|null/.test(r.text), r.text);
  clean(r.text, '평가 자료');
  assert.deepEqual(horse.board(r.A)[0].slice(0, 3), ['경주', '경주성적', '없음']);
  const d = await report.build(r.A, { summary: '미출주라 유전·조교 자료만으로 본 잠정 의견임' }), t = docxText(d.buf);
  assert.ok(!/undefined|NaN|null/.test(horse.board(r.A).flat().join(' ')));
  for (const s of ['노을별(MSTN 미확인) 종합평가', '5대 혈통표를 읽지 못했음', '3대 조상의 경주 성적', '모름부마(미확인)', '경주 성적 없음(미출주)', '최근 4주 조교 기록 없음', '진료(최근 1년): 없음']) assert.ok(t.includes(s), `보고서에 ‘${s}’ 없음`);
  assert.ok(!t.includes('본마 유전 평가'));
  assert.ok(!/undefined|NaN|null/.test(t));
  clean(t, '보고서');
});

test('같은 이름이 여럿이면 후보를 돌려주고, 마번으로 다시 부르면 그 말 · 부모 마번이 없으면 까닭을 적음', { skip: !CHROME }, () => only(['majuck', 'blood'], async () => {
  const q = await horse.evaluate({ name: '쌍둥이별' });
  assert.equal(q.ask, true);
  assert.match(q.text, new RegExp(`- 마번 0099004 · 쌍둥이별 · ${Y - 4}년생 암 · 한국 · 부마 가짜부마 · 모마 가짜모마`));
  const r = await horse.evaluate({ hr_no: '99003' });
  assert.equal(r.A.horse.hrNo, '0099003');
  assert.equal(r.A.racing, false);
  assert.equal(r.A.k3.foal.grade, 'D');
  const b = await horse.evaluate({ name: '바람결' });
  assert.match(b.text, /K-NICKS III: 못 붙임 — 부마·모마 마번이 말혈통정보에 없음/);
  assert.ok(docxText((await report.build(b.A, {})).buf).includes('조회하지 못했음: 부마·모마 마번이 말혈통정보에 없음'));
  await assert.rejects(horse.evaluate({ name: '없는말' }), /이 마명이 없습니다: 없는말\. 이름을 확인하거나 마번/);
  await assert.rejects(horse.evaluate({ hr_no: '0099999' }), /마적사항을 말혈통정보에서 읽지 못했습니다/);
}));

test('인증키가 없으면 공공데이터 조교만 빼고(까닭을 적음), 보고서 도구는 평가 자료가 없으면 먼저 모으라고 함', { skip: !CHROME }, () => only(['majuck', 'train'], async () => {
  await setKey('');
  const n = api.length, r = await horse.evaluate({ name: '가온마루' });
  assert.equal(api.length, n, '키 없이 부르지 않음');
  assert.match(r.text, /공공데이터 조교: 공공데이터포털 인증키가 없음\(설정 ⑧\)/);
  const { Agent } = require('../src/agent'), a = new Agent({ send: async () => {}, sendDocument: async () => {}, typing() {}, approve: async () => false });
  const e = await a.exec({ id: 't1', name: 'horse_report', input: { horse: '다른말', summary: 'x' } });
  assert.equal(e.is_error, true);
  assert.match(e.content, /먼저 horse_evaluate/);
}));
