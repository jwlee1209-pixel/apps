'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, serve, CHROME } = require('./helpers');
tempHome();
process.env.GILNAVI_ALLOW_LOCAL = '1';
process.env.GILNAVI_BROWSER = CHROME;
process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox';
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();

// 가짜 쇼핑몰 두 곳(모양이 다른 카드) + 막힌 곳, 후기 글(협찬·내돈내산·제휴), 가짜 유튜브(유료 광고 표시)
const SHOP_A = `<header><a href="/event">무료배송 19,800원 이상</a></header><ul>
  <li><a href="/p/1"><img src="/i/1.jpg"><div>광고</div><div>신라면 120g x 40개</div><div>10% 28,000원 25,200원</div></a></li>
  <li><a href="/p/2"><img src="/i/2.jpg"><div>신라면 120g x 20개</div><div>14,900원</div><div>(100g당 621원)</div><div>로켓배송</div><div>4.8 (12,345)</div></a></li>
  <li><a href="/p/3"><div>신라면 멀티팩 120g 5개입 x 4팩</div><div>쿠폰 적용가 13,500원</div><div>15,000원</div><div>무료배송</div></a></li>
</ul>`;
const SHOP_B = `<div class=list>
  <div class=item><a href="/goods/9"><span>[1+1] 신라면 120g 10개입</span></a><p>판매가 <b>12,800원</b></p><p>배송비 3,000원</p><p>리뷰 532</p></div>
  <div class=item><a href="/goods/8"><span>신라면 컵 65g 6개</span></a><p><b>5,400원</b></p><p>품절</p></div>
</div>`;
const BLOG_AD = `<title>선크림 한 달 후기</title><div class=post><p>발림이 좋아요. 끈적임이 없고 흡수가 빨라요.</p><p>단점은 백탁이 조금 있어요.</p><p>본 포스팅은 업체로부터 제품을 제공받아 작성되었습니다.</p></div>`;
const BLOG_OWN = `<title>내돈내산 선크림 후기</title><div class=post><p>내돈내산으로 3개월 썼습니다. 장점: 자극이 없어요. 단점: 지속력이 아쉬워 오후에 덧발라야 해요.</p><p>재구매 의사 있어요.</p>${'<p>일상 이야기 계속 이어집니다.</p>'.repeat(20)}</div>`;
const BLOG_AFF = `<title>선크림 비교</title><p>세 제품 비교: 발림은 A가 좋아요.</p><p>이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p>${'<p>본문</p>'.repeat(30)}`;
const YT = `<html><head><meta name="title" content="선크림 리뷰 영상"></head><body><script>var ytInitialPlayerResponse = {"videoDetails":{"shortDescription":"이 선크림 정말 좋아요\\n지속력 최고","ownerChannelName":"뷰티채널"},"paidContentOverlay":{"text":"유료 광고 포함"}};</script></body></html>`;
let srv;
test.before(async () => {
  srv = await serve((req, res) => {
    const p = req.url.split('?')[0];
    const page = { '/a': SHOP_A, '/b': SHOP_B, '/blocked': '<h1>Access Denied</h1>', '/r/ad': BLOG_AD, '/r/own': BLOG_OWN, '/r/aff': BLOG_AFF }[p];
    if (p === '/watch') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(YT); }
    res.writeHead(page ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(page ? `<!doctype html><meta charset=utf-8>${page}` : 'no');
  });
  config.update({ endpoints: { shopTemplates: { 쿠팡: srv.url + '/a?q={q}', SSG: srv.url + '/b?q={q}', 컬리: srv.url + '/blocked?q={q}' } } });
});
test.after(async () => { await require('../src/tools/browser').shutdown(true); srv.srv.closeAllConnections(); srv.srv.close(); });
const shop = require('../src/tools/shop');

test('여러 쇼핑몰 비교: 광고 빼고 단가·쿠폰·배송·평점, 막힌 곳 표시', { skip: !CHROME }, async () => {
  const r = await shop.shopSearch({ query: '신라면', platforms: ['쿠팡', '쓱', '컬리'] });
  const a = r.results.find(x => x.name === '쿠팡').items;
  assert.deepEqual(a.map(x => x.title), ['신라면 120g x 20개', '신라면 멀티팩 120g 5개입 x 4팩'], '광고 상품·배너 제외');
  assert.equal(a[0].unit.label, '100g당621원(쇼핑몰 표시)'.replace('100g당621원', '100g당 621원'));
  assert.deepEqual([a[0].rating, a[0].reviews, a[0].badges.join()], ['4.8', '12,345', '로켓배송']);
  assert.equal(a[1].price, 13500);
  assert.match(a[1].coupon, /쿠폰/);
  assert.equal(a[1].unit.label, '100g당 563원', '120g × 5개입 × 4팩 = 2400g');
  const b = r.results.find(x => x.name === 'SSG').items;
  assert.equal(b[0].title, '[1+1] 신라면 120g 10개입');
  assert.equal(b[0].unit.label, '100g당 533원', '1+1 이면 두 배');
  assert.ok(b[1].soldout);
  assert.match(r.text, /■ 컬리: 읽지 못함/);
  assert.match(r.text, /단가가 가장 싼 것\(추정\): SSG \[1\+1\] 신라면 120g 10개입 — 100g당 533원/);
  await assert.rejects(shop.shopSearch({ query: '라면', platforms: ['없는몰'] }), /알아듣지 못했습니다/);
});

test('후기: 광고·협찬·제휴 가려내기와 핵심 줄', { skip: !CHROME }, async () => {
  const t = await shop.reviewCheck({ urls: ['/r/ad', '/r/own', '/r/aff', '/watch'].map(p => srv.url + p) });
  assert.match(t, /^후기 4개 — 광고·협찬 2 · 제휴 링크 1 · 표시 없음\/본인 구매 1/);
  assert.match(t, /4\. \[광고·협찬: 유료 광고 포함 표시\] 선크림 리뷰 영상 \(유튜브 · 뷰티채널\)/);
  assert.match(t, /1\. \[광고·협찬: 제품을 제공받\] 선크림 한 달 후기/);
  assert.match(t, /2\. \[실사용\(본인 구매 표시\): 내돈내산\] 내돈내산 선크림 후기/);
  assert.match(t, /핵심 줄: [^\n]*내돈내산으로 3개월 썼습니다\. 장점: 자극이 없어요\. 단점: 지속력이 아쉬워/);
  assert.match(t, /3\. \[제휴 링크: 쿠팡 파트너스\]/);
  assert.doesNotMatch(t.split('\n1. ')[1].split('\n2. ')[0], /핵심 줄|앞부분/, '광고 글은 내용을 넘기지 않음');
});

test('보유 제품: 넣기·겹침 막기·목록·빼기·시스템 안내에 붙음', () => {
  assert.match(shop.ownedAdd({ items: [{ name: '비타민C 세럼', brand: '가온랩', category: '스킨케어', note: '반쯤 남음' }, { name: '레티놀 크림', brand: '나래', category: '스킨케어' }, { name: '정수기 필터 A3', category: '소모품' }] }), /3개를 넣었습니다/);
  assert.match(shop.ownedAdd({ items: [{ name: '비타민C  세럼', brand: '가온랩' }] }), /이미 있음/);
  assert.match(shop.ownedList({}), /■ 스킨케어: 가온랩 비타민C 세럼\(반쯤 남음\), 나래 레티놀 크림\n■ 소모품: 정수기 필터 A3/);
  const { systemPrompt } = require('../src/agent');
  assert.match(systemPrompt(), /보유 제품\(최근\): 가온랩 비타민C 세럼\(스킨케어\), 나래 레티놀 크림\(스킨케어\), 정수기 필터 A3\(소모품\)/);
  assert.match(shop.ownedRemove({ name: '레티놀' }), /뺐습니다: 나래 레티놀 크림/);
  assert.throws(() => shop.ownedRemove({ name: '없는것' }), /없습니다/);
});

test('장바구니 흐름의 안전장치: 담기·쿠폰 받기는 그냥, 구매·주문·결제는 승인', () => {
  const { isFinalAction } = require('../src/safety');
  for (const t of ['장바구니 담기', '장바구니', '쿠폰 받기', '쿠폰 다운로드', '옵션 선택', '수량 더하기']) assert.equal(isFinalAction(t), false, t);
  for (const t of ['구매하기', '바로구매', '주문하기', '결제하기', '15,800원 결제하기'.replace(/^[\d,]+원 /, '')]) assert.equal(isFinalAction(t), true, t);
});
