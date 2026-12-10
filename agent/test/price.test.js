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
require('../src/config').load();

// 가짜 쇼핑몰 상품 페이지 4가지: 구조화 자료(Offer)·가격비교(AggregateOffer)·메타·화면 글만
let livePrice = 129000;
const P = {
  '/a': () => `<title>가온 무선 이어폰 X2 : 가온몰</title><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: '가온 무선 이어폰 X2', offers: { '@type': 'Offer', price: String(livePrice), priceCurrency: 'KRW', availability: 'https://schema.org/InStock' } })}</script><h1>가온 무선 이어폰 X2</h1><p>배송비 3,000원</p>`,
  '/b': () => `<title>가격비교</title><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: '가온 무선 이어폰 X2 (가격비교)', offers: { '@type': 'AggregateOffer', lowPrice: 119000, highPrice: 149000, priceCurrency: 'KRW', offerCount: 12 } })}</script>`,
  '/c': () => `<head><meta property="og:title" content="나래 이어폰 X2"><meta property="product:price:amount" content="99000"><meta property="product:price:currency" content="KRW"></head><body><p>무료배송</p></body>`,
  '/d': () => `<title>다온샵</title><h1>다온 이어폰 X2</h1><p>정가 180,000원</p><p>판매가 150,000원</p><p>할인가 135,000원</p><p>무료배송</p>`,
  '/e': () => `<title>준비 중</title><p>상품 준비 중입니다</p>`,
};
let srv;
test.before(async () => {
  srv = await serve((req, res) => { const f = P[req.url.split('?')[0]]; res.writeHead(f ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); res.end(f ? `<!doctype html><meta charset=utf-8>${f()}` : 'no'); });
});
test.after(async () => { await require('../src/tools/browser').shutdown(true); srv.srv.closeAllConnections(); srv.srv.close(); });
const price = require('../src/tools/price');

test('가격 고르기 규칙', () => {
  const base = { title: 't', url: 'u', ld: [], meta: {}, cands: [], ship: null, h1: '' };
  assert.equal(price.pick({ ...base, cands: [{ label: '정가', v: 180000 }, { label: '판매가', v: 150000 }, { label: '할인가', v: 135000 }] }).price, 135000);
  assert.equal(price.pick({ ...base, ld: [{ type: 'Offer', price: 50, cur: 'USD' }], cands: [{ label: '판매가', v: 70000 }] }).price, 70000, '원화가 아닌 구조화 자료는 무시');
});

test('상품 페이지 가격 확인(최대 6곳)', { skip: !CHROME }, async () => {
  const t = await price.check({ urls: ['/a', '/b', '/c', '/d', '/e'].map(p => srv.url + p) });
  assert.match(t, /1\. 가온 무선 이어폰 X2 — 129,000원 \[구조화 자료\] · 배송비 3,000원/);
  assert.match(t, /2\. 가온 무선 이어폰 X2 \(가격비교\) — 119,000원 \[구조화 자료\(최저\)\]/);
  assert.match(t, /3\. 나래 이어폰 X2 — 99,000원 \[페이지 정보\] · 무료배송/);
  assert.match(t, /4\. 다온 이어폰 X2 — 135,000원 \[화면 ‘할인가’\] · 무료배송/);
  assert.match(t, /5\. 준비 중 — 가격을 찾지 못함/);
  await assert.rejects(price.check({ urls: [] }), /주소/);
});

test('가격 알림: 내리거나 목표에 닿으면 알림, 네이버는 걸지 않음', { skip: !CHROME }, async () => {
  await assert.rejects(price.watchAdd({ url: 'https://smartstore.naver.com/x/products/1' }), /네이버/);
  const a = await price.watchAdd({ url: srv.url + '/a', target_price: 110000 });
  assert.match(a, /가격 알림을 걸었습니다\(p[0-9a-f]{6}\): 가온 무선 이어폰 X2 — 지금 129,000원 · 목표 110,000원 이하가 되면/);
  const sent = [];
  assert.equal(await price.watchCheck({ send: t => sent.push(t), force: true }), 0, '그대로면 알리지 않음');
  livePrice = 124000;   // 3.9% 내림
  assert.equal(await price.watchCheck({ send: t => sent.push(t), force: true }), 1);
  assert.match(sent[0], /📉 가격 내림: 가온 무선 이어폰 X2\n지금 124,000원 \(전 129,000원 · 이전 최저 129,000원 · 목표 110,000원\) · 배송비 3,000원/);
  livePrice = 123000;   // 0.8% — 작은 변화는 조용히
  assert.equal(await price.watchCheck({ send: t => sent.push(t), force: true }), 0);
  livePrice = 109000;
  assert.equal(await price.watchCheck({ send: t => sent.push(t), force: true }), 1);
  assert.match(sent[1], /📉 가격 목표 도달: .*\n지금 109,000원/);
  assert.match(price.watchList(), /지금 109,000원 · 지금까지 최저 109,000원 · 목표 110,000원/);
  assert.equal(await price.watchCheck({ send: t => sent.push(t), now: Date.now() + 3600e3 }), 0, '확인 간격 전');
  assert.match(price.watchRemove({ id: '가온 무선 이어폰 X2' }), /지웠습니다/);
});
