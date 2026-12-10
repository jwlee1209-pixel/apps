'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { tempHome, serve, CHROME } = require('./helpers');
tempHome();
process.env.GILNAVI_BROWSER = CHROME;
process.env.GILNAVI_BROWSER_ARGS = '--headless=new|--no-sandbox';
const core = require('../src/core');
core.ensureDirs();
const config = require('../src/config');
config.load();

// 가짜 당근: 검색 결과 카드(제목·동네·올린 때·가격·상태), 더보기 단추, 다른 검색어는 JSON-LD 로만
const ITEMS = [
  ['삼천리 하이브리드 자전거', '가온동 · 3시간 전', '120,000원', '', 'a1b2c3d4e5'],
  ['접이식 자전거 팝니다', '나래동 · 1일 전', '80,000원', '예약중', 'b1b2c3d4e5'],
  ['자전거 부품 일괄', '가온동 · 2일 전', '15,000원', '', 'c1b2c3d4e5'],
  ['로드 자전거 카본', '다온동 · 5분 전', '450,000원', '', 'd1b2c3d4e5'],
  ['아이 자전거 나눔', '가온동 · 끌올 20분 전', '나눔', '', 'e1b2c3d4e5'],
  ['미니벨로 자전거', '나래동 · 3주 전', '95,000원', '거래완료', 'f1b2c3d4e5'],
];
const MORE = [['전기 자전거 배터리 포함', '가온동 · 4시간 전', '300,000원', '', 'g1b2c3d4e5']];
let extra = [], hits = [];
const card = ([t, r, p, st, id]) => `<a href="/kr/buy-sell/${encodeURIComponent(t.replace(/\s+/g, '-'))}-${id}/"><img src="/img/${id}.jpg"><div>${st ? `<span>${st}</span>` : ''}<div>${t}</div><div>${r}</div><div><b>${p}</b></div><div>채팅 2 · 관심 5</div></div></a>`;
let srv;
test.before(async () => {
  srv = await serve((req, res) => {
    const u = new URL(req.url, 'http://x');
    hits.push(u.pathname + u.search);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    const q = u.searchParams.get('q') || u.searchParams.get('search') || '';
    if (/의자/.test(q)) {
      return res.end(`<!doctype html><title>당근</title><script type="application/ld+json">${JSON.stringify({ '@type': 'ItemList', itemListElement: [{ '@type': 'ListItem', item: { '@type': 'Product', name: '사무용 의자', url: '/kr/buy-sell/chair-h1b2c3d4e5/', image: '/img/h.jpg', offers: { '@type': 'Offer', price: 40000 } } }] })}</script><p>검색 결과</p>`);
    }
    if (!/자전거/.test(q)) return res.end('<!doctype html><p>검색 결과가 없어요</p>');
    res.end(`<!doctype html><title>당근 검색</title><main id=list>${[...extra, ...ITEMS].map(card).join('')}</main><button id=more>더보기</button>
      <script>document.getElementById('more').onclick=()=>{document.getElementById('list').insertAdjacentHTML('beforeend', ${JSON.stringify(MORE.map(card).join(''))});document.getElementById('more').remove();}</script>`);
  });
  config.update({ endpoints: { daangn: srv.url } });
});
test.after(async () => { await require('../src/tools/browser').shutdown(true); srv.srv.closeAllConnections(); srv.srv.close(); });

const daangn = require('../src/tools/daangn');

test('검색 주소: 내 동네 주소가 있으면 검색어만 바꿔 씀', () => {
  config.update({ daangn: { regionUrl: 'https://www.daangn.com/kr/buy-sell/?in=%EA%B0%80%EC%98%A8%EB%8F%99-123&search=%EC%B1%85' } });
  const u = daangn.searchUrls('자전거');
  assert.equal(decodeURIComponent(u[0]), `${srv.url}/kr/buy-sell/?in=가온동-123&search=자전거`);
  assert.match(u[1], /\/kr\/search\/buy-sell\/\?q=/);
  config.update({ daangn: { regionUrl: '' } });
  assert.throws(() => daangn.setRegion({ url: 'https://evil.example/kr/buy-sell/' }), /daangn.com/);
});

test('글줄 읽기: 상태·가격·나눔·동네·올린 때', () => {
  const p = daangn.parseItem({ url: 'https://www.daangn.com/kr/buy-sell/x-a1b2c3d4e5/', lines: ['예약중', '접이식 자전거', '나래동 · 1일 전', '80,000원', '채팅 2 · 관심 5'] });
  assert.deepEqual([p.id, p.title, p.price, p.status, p.region, p.ago, p.mins], ['a1b2c3d4e5', '접이식 자전거', 80000, '예약중', '나래동', '1일 전', 1440]);
  assert.equal(daangn.parseItem({ url: 'https://www.daangn.com/kr/buy-sell/x-e1b2c3d4e5/', lines: ['아이 자전거 나눔', '가온동 · 끌올 20분 전', '나눔'] }).price, 0);
  assert.equal(daangn.parseItem({ url: 'https://www.daangn.com/kr/buy-sell/', lines: ['x'] }), null);
});

test('당근 검색: 판매완료 빼고 최신순·가격 범위·뺄 낱말·더보기', { skip: !CHROME }, async () => {
  let r = await daangn.search({ query: '자전거' });
  assert.equal(r.all.length, 7, '더보기로 늘어난 매물 포함');
  assert.deepEqual(r.list.map(x => x.id), ['d1b2c3d4e5', 'e1b2c3d4e5', 'a1b2c3d4e5', 'g1b2c3d4e5', 'b1b2c3d4e5', 'c1b2c3d4e5']);
  assert.match(r.text, /조건에 맞는 매물 6개\(검색 결과 7개\) · 가격 최저 15,000원 · 중간 120,000원 · 최고 450,000원/);
  assert.match(r.text, /1\. 로드 자전거 카본 — 450,000원 · 다온동 · 5분 전\n   http/);
  assert.match(r.text, /접이식 자전거 팝니다 — 80,000원 · 나래동 · 1일 전 · 예약중/);
  r = await daangn.search({ query: '자전거', max_price: 130000, min_price: 50000, exclude: ['부품'], sort: 'price' });
  assert.deepEqual(r.list.map(x => x.title), ['접이식 자전거 팝니다', '삼천리 하이브리드 자전거']);
  r = await daangn.search({ query: '자전거', include_sold: true, must: ['미니벨로'] });
  assert.equal(r.list[0].status, '거래완료');
  r = await daangn.search({ query: '의자' });
  assert.deepEqual([r.list[0].title, r.list[0].price], ['사무용 의자', 40000], 'JSON-LD 로만 있는 매물');
  assert.match(r.text, /동네를 정하지 않아/);
  await assert.rejects(daangn.search({ query: '없는물건' }), /읽지 못했습니다/);
});

test('찾는 물건: 지금 매물은 알리지 않고 새 매물만 알림', { skip: !CHROME }, async () => {
  const a = await daangn.watchAdd({ query: '자전거', max_price: 200000, exclude: ['부품'] });
  assert.match(a.text, /찾는 물건으로 걸었습니다\(d[0-9a-f]{6}\): ‘자전거’ 200,000원 이하/);
  assert.match(daangn.watchList(), /‘자전거’ 200,000원 이하 · 제외 부품/);
  const sent = [], pics = [];
  assert.equal(await daangn.watchCheck({ send: async t => sent.push(t), photos: async p => pics.push(p), force: true }), 0);
  extra = [['스트라이다 자전거', '가온동 · 방금 전', '170,000원', '', 'n1b2c3d4e5'], ['자전거 부품 새것', '가온동 · 방금 전', '9,000원', '', 'n2b2c3d4e5'], ['고급 로드', '가온동 · 방금 전', '900,000원', '', 'n3b2c3d4e5']];
  assert.equal(await daangn.watchCheck({ send: async t => sent.push(t), photos: async p => pics.push(p), force: true }), 1);
  assert.match(sent[0], /🥕 당근 새 매물 ‘자전거’ 1개\n1\. 스트라이다 자전거 — 170,000원 · 가온동 · 방금 전/);
  assert.match(pics[0][0].url, /\/img\/n1b2c3d4e5\.jpg$/);
  assert.equal(await daangn.watchCheck({ send: async t => sent.push(t), force: true }), 0, '한 번 알린 매물은 다시 알리지 않음');
  // 시간 간격·밤에는 확인하지 않음
  assert.equal(await daangn.watchCheck({ send: async t => sent.push(t), now: Date.now() + 3600e3 }), 0);
  const night = Date.parse('2026-12-11T00:30:00+09:00');
  assert.equal(await daangn.watchCheck({ send: async t => sent.push(t), now: night + 10 * 3600e3 * 0 }), 0);
  assert.match(daangn.watchRemove({ id: '자전거' }), /지웠습니다/);
});

test('비서 두뇌에서 daangn_search: 사진·Word 정리표를 주인에게', { skip: !CHROME }, async () => {
  const sent = [];
  const { Agent } = require('../src/agent');
  const ag = new Agent({ send: async t => sent.push(['text', t]), sendDocument: async (b, n) => sent.push(['doc', n, b.length]), sendPhotos: async p => sent.push(['photos', p.length]), sendPhoto: async () => {}, typing: () => {}, approve: async () => false });
  const r = await ag.exec({ id: 't1', name: 'daangn_search', input: { query: '자전거', photos: true, report: true, limit: 3 } });
  assert.ok(!r.is_error, r.content);
  assert.match(r.content, /사진 3장을 보냈습니다/);
  assert.match(r.content, /Word 정리표 당근 ‘자전거’ 매물 정리_\d{8}\.docx/);
  assert.deepEqual(sent.map(x => x[0]), ['photos', 'doc']);
});
