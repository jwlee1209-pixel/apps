'use strict';
// 인터넷 최저가: 상품 페이지에서 지금 가격을 읽고(구조화 자료·메타·화면 글) 가격 알림을 건다.
// 찾기(후보 모으기)는 Claude 의 웹 검색이 하고, 이 도구는 후보 페이지의 실제 가격을 확인한다.
// 네이버: 2026년 검색 API(쇼핑) 종료·약관상 스크립트 수집 금지 → 가격 알림(자동 반복 확인)은 걸지 않는다.
const crypto = require('crypto');
const browser = require('./browser');
const safety = require('../safety');
const config = require('../config');
const { dataPath, readJson, writeJson, kst, sleep, log, note, clip, fmtKst } = require('../core');

const NO_AUTO = /(^|\.)naver\.com$/i;
const FILE = () => dataPath('price_watches.json');
const won = n => (n == null ? '?' : `${Math.round(n).toLocaleString('ko-KR')}원`);
const every = () => Math.max(3, Math.min(48, +((config.get().price || {}).intervalHours) || 6)) * 3600e3;

const READ = `(() => {
  const num = v => { if (v == null) return null; const n = Number(String(v).replace(/[^0-9.]/g, '')); return isFinite(n) && n > 0 ? n : null; };
  const out = { title: document.title || '', url: location.href, ld: [], meta: {}, cands: [], ship: null };
  const walk = (o, d) => {
    if (!o || d > 8) return;
    if (Array.isArray(o)) { o.forEach(x => walk(x, d + 1)); return; }
    if (typeof o !== 'object') return;
    const t = [].concat(o['@type'] || []).join(',');
    if (/Product|Offer/.test(t)) out.ld.push({ type: t, name: String(o.name || ''), price: num(o.price), low: num(o.lowPrice), high: num(o.highPrice), cur: String(o.priceCurrency || ''), avail: String(o.availability || '').split('/').pop() });
    for (const k in o) if (o[k] && typeof o[k] === 'object') walk(o[k], d + 1);
  };
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(s.textContent), 0); } catch (e) {} }
  for (const m of document.querySelectorAll('meta[property], meta[name], meta[itemprop]')) {
    const k = String(m.getAttribute('property') || m.getAttribute('name') || m.getAttribute('itemprop') || '').toLowerCase();
    if (/price|og:title|availability/.test(k)) out.meta[k] = m.getAttribute('content');
  }
  const text = (document.body ? document.body.innerText : '').slice(0, 80000);
  const re = /(최저가|판매가|할인가|쿠폰\\s*적용가|혜택가|최대\\s*혜택가|정가|배송비)?[^\\n0-9]{0,10}?([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{4,9})\\s*원/g;
  let m, i = 0;
  while ((m = re.exec(text)) && i < 80) { i++; out.cands.push({ label: (m[1] || '').replace(/\\s+/g, ''), v: num(m[2]) }); }
  if (/무료\\s*배송|배송비\\s*무료/.test(text)) out.ship = 0;
  const h = document.querySelector('h1') || document.querySelector('h2');
  out.h1 = h ? String(h.innerText || '').trim().slice(0, 120) : '';
  return out;
})()`;

// 읽은 것에서 가격 하나 고르기: 구조화 자료 → 메타 → 화면 글(최저가·할인가·판매가 순)
function pick(r) {
  const ld = r.ld.filter(x => !x.cur || /KRW|원/i.test(x.cur));
  const agg = ld.find(x => x.low);
  const off = ld.filter(x => x.price);
  const name = (ld.find(x => /Product/.test(x.type) && x.name) || {}).name || r.meta['og:title'] || r.h1 || r.title;
  const avail = (ld.find(x => x.avail) || {}).avail || r.meta['product:availability'] || '';
  let price = null, src = '';
  if (agg) { price = agg.low; src = '구조화 자료(최저)'; }
  else if (off.length) { price = Math.min(...off.map(x => x.price)); src = '구조화 자료'; }
  else {
    const mk = ['product:price:amount', 'og:price:amount', 'price', 'product:sale_price:amount'].map(k => r.meta[k]).find(Boolean);
    const mv = mk ? Number(String(mk).replace(/[^0-9.]/g, '')) : NaN;
    if (mv > 0) { price = mv; src = '페이지 정보'; }
  }
  const ship = r.cands.find(c => c.label === '배송비');
  if (price == null) {
    const by = l => r.cands.filter(c => c.label === l).map(c => c.v);
    for (const l of ['최저가', '쿠폰적용가', '최대혜택가', '혜택가', '할인가', '판매가']) {
      const v = by(l);
      if (v.length) { price = Math.min(...v); src = `화면 ‘${l}’`; break; }
    }
    if (price == null) {
      const any = r.cands.filter(c => c.label !== '배송비' && c.label !== '정가' && c.v >= 100).map(c => c.v);
      if (any.length) { price = any[0]; src = '화면 첫 가격(확인 필요)'; }
    }
  }
  return { title: clip(String(name || '').trim(), 100), url: r.url, price, src, shipping: r.ship === 0 ? 0 : ship ? ship.v : null, avail };
}

async function readPages(urls) {
  const list = [];
  for (const u of urls) list.push((await safety.checkPublicUrl(u)).href);
  return browser.withTab(async tab => {
    const out = [];
    for (const u of list) {
      try {
        await tab.goto(u);
        let r = await tab.eval(READ, 20000), p = pick(r);
        if (p.price == null) { await sleep(2500); r = await tab.eval(READ, 20000); p = pick(r); }
        out.push(p);
      } catch (e) { out.push({ url: u, error: e.message }); }
      await sleep(700);
    }
    return out;
  });
}

const fmt = (x, i) => x.error ? `${i + 1}. 읽지 못함: ${clip(x.error, 80)}\n   ${x.url}` :
  `${i + 1}. ${x.title || '(제목 없음)'} — ${x.price == null ? '가격을 찾지 못함' : won(x.price)}${x.price != null ? ` [${x.src}]` : ''}` +
  `${x.shipping === 0 ? ' · 무료배송' : x.shipping ? ` · 배송비 ${won(x.shipping)}` : ''}${/OutOfStock|SoldOut/i.test(x.avail) ? ' · 품절' : ''}\n   ${x.url}`;

async function check({ urls } = {}) {
  const us = [].concat(urls || []).map(String).filter(Boolean).slice(0, 6);
  if (!us.length) throw new Error('확인할 상품 페이지 주소(urls)를 주세요(최대 6개)');
  const r = await readPages(us);
  note('최저가', `${us.length}곳 가격 확인`);
  return `상품 페이지 가격(${fmtKst(new Date())} 확인, 쿠폰·카드할인·회원가·옵션가는 페이지에서 다시 확인 필요):\n` + r.map(fmt).join('\n');
}

// ── 가격 알림
const load = () => readJson(FILE(), []);
const save = l => writeJson(FILE(), l);
async function watchAdd({ url, target_price, label } = {}) {
  const u = await safety.checkPublicUrl(url);
  if (NO_AUTO.test(u.hostname)) throw new Error('네이버 페이지는 가격 알림을 걸 수 없습니다(네이버 약관상 자동 반복 수집 금지). 다른 쇼핑몰 상품 페이지나 다나와 같은 가격비교 상품 페이지로 걸어 주세요. 네이버 앱의 찜·가격 알림을 쓰셔도 됩니다.');
  const l = load();
  if (l.length >= 15) throw new Error('가격 알림은 15개까지입니다');
  const [p] = await readPages([u.href]);
  if (p.error) throw new Error('페이지를 읽지 못했습니다: ' + p.error);
  const w = { id: 'p' + crypto.randomBytes(3).toString('hex'), url: u.href, label: clip(label || p.title || u.hostname, 60), target: target_price ? +target_price : null,
    last: Date.now(), price: p.price, low: p.price, told: null, fails: 0, history: p.price ? [[Date.now(), p.price]] : [] };
  l.push(w);
  save(l);
  note('최저가', `가격 알림: ${w.label}`);
  return `가격 알림을 걸었습니다(${w.id}): ${w.label} — 지금 ${p.price == null ? '가격을 못 읽음' : won(p.price)}${w.target ? ` · 목표 ${won(w.target)} 이하가 되면` : ' · 가격이 내리면'} 알려 드립니다(${every() / 3600e3}시간마다 확인, 밤 제외).`;
}
function watchList() {
  const l = load();
  if (!l.length) return '가격 알림이 없습니다.';
  return l.map(w => `${w.id} | ${w.label} — 지금 ${won(w.price)} · 지금까지 최저 ${won(w.low)}${w.target ? ` · 목표 ${won(w.target)}` : ''} · ${fmtKst(new Date(w.last))} 확인\n   ${w.url}`).join('\n');
}
function watchRemove({ id }) {
  const l = load();
  const i = l.findIndex(w => w.id === id || w.label === id);
  if (i < 0) throw new Error('그런 가격 알림이 없습니다: ' + id);
  const [w] = l.splice(i, 1);
  save(l);
  return `지웠습니다: ${w.label}`;
}
const quiet = (now = new Date()) => { const h = kst(now).h; return h >= 23 || h < 7; };
async function watchCheck({ send, now = Date.now(), force = false } = {}) {
  if (!force && quiet(new Date(now))) return 0;
  const l = load();
  const due = l.filter(w => force || now - w.last >= every());
  if (!due.length) return 0;
  const got = await readPages(due.map(w => w.url));
  let told = 0;
  const say = t => Promise.resolve(send(t)).catch(e => log('가격 알림 보내기 실패', e.message));
  for (let i = 0; i < due.length; i++) {
    const w = due[i], p = got[i];
    w.last = now;
    if (!p || p.error || p.price == null) {
      if (++w.fails === 3) { told++; await say(`⚠ 가격 알림 ‘${w.label}’: 세 번 연속 가격을 읽지 못했습니다. 페이지가 바뀌었는지 확인해 주세요.\n${w.url}`); }
      continue;
    }
    w.fails = 0;
    const prev = w.price;
    w.price = p.price;
    w.history.push([now, p.price]);
    if (w.history.length > 120) w.history.splice(0, w.history.length - 120);
    const lowBefore = w.low;
    w.low = w.low == null ? p.price : Math.min(w.low, p.price);
    const hitTarget = w.target && p.price <= w.target && (w.told == null || p.price < w.told);
    const dropped = prev && p.price <= prev * 0.97;
    if (hitTarget || dropped) {
      w.told = p.price;
      told++;
      await say(`📉 가격 ${hitTarget ? '목표 도달' : '내림'}: ${w.label}\n지금 ${won(p.price)} (전 ${won(prev)}${lowBefore != null ? ` · 이전 최저 ${won(lowBefore)}` : ''}${w.target ? ` · 목표 ${won(w.target)}` : ''})${p.shipping ? ` · 배송비 ${won(p.shipping)}` : ''}\n${w.url}`);
    }
  }
  save(l);
  return told;
}

module.exports = { check, watchAdd, watchList, watchRemove, watchCheck, pick, readPages, load, won };
