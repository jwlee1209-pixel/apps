'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, serve, CHROME } = require('./helpers');

tempHome();
process.env.GILNAVI_ALLOW_LOCAL = '1';
process.env.GILNAVI_BROWSER = CHROME;

const PAGES = {
  '/': `<!doctype html><meta charset=utf-8><title>식당 예약</title>
    <h1>가온 식당</h1><p>오늘 저녁 자리 있음</p>
    <form id=f action="/done" onsubmit="event.preventDefault(); document.getElementById('out').textContent='제출됨:' + document.getElementById('nm').value">
      <label for=nm>이름</label><input id=nm name=name>
      <input id=pw type=password placeholder="비밀번호">
      <input id=card name=cardNumber placeholder="카드번호">
      <select id=ppl><option>1명</option><option>2명</option><option>3명</option></select>
      <button type=submit>예약하기</button>
    </form>
    <button onclick="document.getElementById('out').textContent='더보기 눌림'">더보기</button>
    <a href="/second">다음 페이지</a>
    <button onclick="if(confirm('정말 삭제하시겠습니까?')) document.getElementById('out').textContent='삭제됨'">기록 정리</button>
    <div id=out></div>`,
  '/second': `<!doctype html><meta charset=utf-8><title>둘째</title><p>두 번째 페이지 내용</p><a href="/" target="_blank">새 창으로 처음</a>`,
  '/train': `<!doctype html><meta charset=utf-8><title>열차 조회</title><table><tr><td>KTX 101 08:00</td><td><button onclick="document.title='예매시작'">예매</button></td></tr></table>
    <button onclick="document.body.dataset.q='1'">조회하기</button><input name=txtMember placeholder="회원번호">`,
};

let srv, url, browser;
test.before(async () => {
  ({ srv, url } = await serve((req, res) => {
    const p = PAGES[req.url.split('?')[0]];
    res.writeHead(p ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(p || 'no');
  }));
  process.env.GILNAVI_BROWSER_ARGS = ['--headless=new', '--no-sandbox', `--host-resolver-rules=MAP www.letskorail.com 127.0.0.1`].join('|');
  browser = require('../src/tools/browser');
});
test.after(async () => { await browser.shutdown(true); srv.closeAllConnections(); srv.close(); });

test('열기·목록·입력·고르기', { skip: !CHROME }, async () => {
  const snap = await browser.open(url + '/');
  assert.match(snap, /가온 식당/);
  assert.match(snap, /입력칸\(text\) "이름"/);
  assert.match(snap, /버튼 "예약하기"/);
  const id = n => snap.match(new RegExp('\\[(\\d+)\\] [^\\n]*' + n))[1];
  assert.match(await browser.type(id('"이름"'), '홍길동'), /입력했습니다/);
  await assert.rejects(browser.type(id('입력칸\\(password\\)'), 'x'), /비밀번호/);
  await assert.rejects(browser.type(id('"카드번호"'), '1234'), /카드번호/);
  assert.match(await browser.select(id('선택칸'), '2명'), /2명/);
  // 예약하기: 승인 거절 → 제출 안 됨
  const asked = [];
  browser.setApprover(async q => { asked.push(q); return false; });
  assert.match(await browser.click(id('버튼 "예약하기"')), /승인하지 않았습니다/);
  assert.equal(asked.length, 1);
  assert.ok(asked[0].photo && asked[0].photo.length > 1000, '승인 요청에 화면 사진');
  assert.equal(await browser._evaluate('document.getElementById("out").textContent'), '');
  // 승인 → 제출됨
  browser.setApprover(async () => true);
  await browser.click(id('버튼 "예약하기"'));
  assert.equal(await browser._evaluate('document.getElementById("out").textContent'), '제출됨:홍길동');
  // 일반 버튼은 승인 없이
  browser.setApprover(async () => { throw new Error('묻지 말아야 함'); });
  const s2 = await browser.snapshot();
  const more = s2.match(/\[(\d+)\] 버튼 "더보기"/)[1];
  await browser.click(more);
  assert.equal(await browser._evaluate('document.getElementById("out").textContent'), '더보기 눌림');
});

test('대화상자·새 탭·뒤로', { skip: !CHROME }, async () => {
  let s = await browser.open(url + '/');
  const btn = s.match(/\[(\d+)\] 버튼 "기록 정리"/)[1];
  s = await browser.click(btn);
  assert.match(s, /대화상자/);
  let asked = 0;
  browser.setApprover(async () => { asked++; return true; });
  s = await browser.handleDialog(true);
  assert.equal(asked, 1);
  assert.equal(await browser._evaluate('document.getElementById("out").textContent'), '삭제됨');
  s = await browser.open(url + '/second');
  const a = s.match(/\[(\d+)\] 링크 "새 창으로 처음"/)[1];
  s = await browser.click(a);
  assert.match(s, /가온 식당/, '새 탭을 따라감');
  const shot = await browser.screenshot();
  assert.ok(shot[0] === 0xff && shot[1] === 0xd8, 'jpeg');
});

test('기차표 사이트: 조회만', { skip: !CHROME }, async () => {
  const s = await browser.open(`http://www.letskorail.com:${new URL(url).port}/train`);
  assert.match(s, /KTX 101/);
  const yemae = s.match(/\[(\d+)\] 버튼 "예매"/)[1];
  await assert.rejects(browser.click(yemae), /예매는 주인이/);
  const member = s.match(/\[(\d+)\] 입력칸\(text\) "회원번호"/)[1];
  await assert.rejects(browser.type(member, '123'), /로그인하지 않습니다/);
  const q = s.match(/\[(\d+)\] 버튼 "조회하기"/)[1];
  const t0 = Date.now();
  await browser.click(q);
  assert.ok(Date.now() - t0 >= 3000, '기차표 사이트는 천천히');
});
