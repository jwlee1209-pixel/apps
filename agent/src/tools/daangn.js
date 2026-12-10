'use strict';
// 당근(daangn.com) 중고거래: 필요한 물건을 찾아 가격·상태·동네·올린 때로 정리하고,
// ‘찾는 물건’으로 걸어 두면 새 매물이 올라올 때 알려 준다. 채팅·거래·결제는 주인이 당근 앱에서 직접 한다.
const crypto = require('crypto');
const browser = require('./browser');
const config = require('../config');
const { dataPath, readJson, writeJson, kst, sleep, log, note, clip, fmtKst } = require('../core');

const BASE = () => String((config.get().endpoints || {}).daangn || 'https://www.daangn.com').replace(/\/$/, '');
const settings = () => ({ regionUrl: '', intervalHours: 3, ...(config.get().daangn || {}) });
const WATCHES = () => dataPath('daangn_watches.json');
const won = n => (n == null ? '가격 없음' : n === 0 ? '나눔' : `${n.toLocaleString('ko-KR')}원`);

// 검색 주소: 주인이 넣은 ‘동네를 고른 당근 주소’가 있으면 검색어만 바꿔 쓴다
function searchUrls(query) {
  const urls = [];
  const { regionUrl } = settings();
  if (regionUrl) {
    try {
      const u = new URL(regionUrl);
      if (!/(^|\.)daangn\.com$/i.test(u.hostname)) throw new Error('not daangn');
      const key = ['q', 'search', 'query', 'keyword'].find(k => u.searchParams.has(k)) || (u.pathname.includes('/search/') ? 'q' : 'search');
      u.searchParams.set(key, query);
      urls.push(`${BASE()}${u.pathname}?${u.searchParams}`);
    } catch { log('당근 동네 주소를 읽지 못함'); }
  }
  const q = encodeURIComponent(query);
  urls.push(`${BASE()}/kr/search/buy-sell/?q=${q}`, `${BASE()}/kr/buy-sell/?search=${q}`);
  return [...new Set(urls)];
}

// 화면에서 매물 읽기: JSON-LD 와 매물 링크(/buy-sell/이름-번호/)의 글줄·사진
const EXTRACT = `(() => {
  const out = new Map();
  const abs = h => { try { return new URL(h, location.href).href.split('#')[0]; } catch { return null; } };
  const isItem = u => { try { return /\\/buy-sell\\/[^/?#]*-[0-9a-z]{6,}\\/?$/i.test(new URL(u).pathname); } catch { return false; } };
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const j = JSON.parse(s.textContent);
      const list = [].concat(j['@graph'] || j.itemListElement || j).map(x => (x && x.item) || x);
      for (const it of list) {
        const url = it && abs(it.url || (it.offers && it.offers.url) || '');
        if (!url || !isItem(url) || !it.name) continue;
        out.set(url, { url, title: String(it.name), price: it.offers && it.offers.price != null ? +it.offers.price : null, img: [].concat(it.image || [])[0] || '', lines: [] });
      }
    } catch (e) {}
  }
  for (const a of document.querySelectorAll('a[href]')) {
    const url = abs(a.getAttribute('href'));
    if (!url || !isItem(url)) continue;
    const lines = String(a.innerText || '').split('\\n').map(x => x.replace(/\\s+/g, ' ').trim()).filter(Boolean);
    const img = a.querySelector('img');
    const o = out.get(url) || { url, lines: [] };
    if (lines.length > o.lines.length) o.lines = lines;
    if (!o.img && img) o.img = img.currentSrc || img.src || '';
    out.set(url, o);
  }
  return [...out.values()].slice(0, 300);
})()`;
const MORE = `(() => { const b = [...document.querySelectorAll('button, a[role=button]')].find(x => /^\\s*(더\\s*보기|더보기|매물 더보기)\\s*$/.test(x.innerText || '')); if (b) { b.click(); return true; } return false; })()`;

function agoMinutes(s) {
  if (/방금/.test(s)) return 0;
  const m = String(s).match(/(\d+)\s*(초|분|시간|일|주|개월|달|년)/);
  if (!m) return null;
  return +m[1] * { 초: 1 / 60, 분: 1, 시간: 60, 일: 1440, 주: 10080, 개월: 43200, 달: 43200, 년: 525600 }[m[2]];
}
function parseItem(o) {
  let id;
  try { id = (new URL(o.url).pathname.match(/-([0-9a-z]{6,})\/?$/i) || [])[1]; } catch {}
  if (!id) return null;
  let price = Number.isFinite(o.price) ? o.price : null, status = '', region = '', ago = '', title = o.title || '';
  for (const raw of o.lines || []) {
    let l = raw;
    const st = l.match(/^(예약\s*중|거래\s*완료|판매\s*완료|나눔\s*완료)\s*/);
    if (st) { status = st[1].replace(/\s+/g, ''); l = l.slice(st[0].length).trim(); if (!l) continue; }
    const pm = l.match(/^([\d,]+)\s*원$/);
    if (pm) { if (price == null) price = +pm[1].replace(/,/g, ''); continue; }
    if (/^나눔(\s*🧡)?$/.test(l)) { if (price == null) price = 0; continue; }
    const rm = l.match(/^(.+?)\s*[·∙・•]\s*(.*(전|끌올|방금).*)$/);
    if (rm && !region) { region = rm[1].trim(); ago = rm[2].trim(); continue; }
    if (/^(채팅|관심|댓글|조회)\s*\d+/.test(l) || /^[\d\s·∙]+$/.test(l) || /^가격\s*제안/.test(l)) continue;
    if (!title) title = l;
  }
  if (!title) return null;
  return { id, url: o.url, title: clip(title, 80), price, status, region, ago, mins: agoMinutes(ago), img: o.img || '' };
}

async function fetchList(query) {
  return browser.withTab(async tab => {
    for (const url of searchUrls(query)) {
      await tab.goto(url);
      let items = [];
      for (let i = 0; i < 10 && !items.length; i++) {
        items = await tab.eval(EXTRACT);
        if (!items.length) await sleep(500);
      }
      if (!items.length) continue;
      for (let k = 0; k < 2; k++) {
        if (!(await tab.eval(MORE))) break;
        await sleep(1500);
        items = await tab.eval(EXTRACT);
      }
      return { url, items };
    }
    return { url: null, items: [] };
  });
}

function filterSort(list, { min_price, max_price, include_sold = false, exclude = [], must = [], sort = 'recent' } = {}) {
  const ex = [].concat(exclude || []).map(s => String(s).toLowerCase()).filter(Boolean);
  const mu = [].concat(must || []).map(s => String(s).toLowerCase()).filter(Boolean);
  const seen = new Set();
  let out = list.filter(x => {
    if (seen.has(x.id)) return false;
    seen.add(x.id);
    const t = x.title.toLowerCase();
    if (!include_sold && /완료/.test(x.status)) return false;
    if (ex.some(w => t.includes(w))) return false;
    if (mu.some(w => !t.includes(w))) return false;
    if (min_price != null && !(x.price != null && x.price >= +min_price)) return false;
    if (max_price != null && !(x.price != null && x.price <= +max_price)) return false;
    return true;
  });
  if (sort === 'price') out.sort((a, b) => (a.price ?? 1e15) - (b.price ?? 1e15));
  else if (sort === 'recent') out.sort((a, b) => (a.mins ?? 1e12) - (b.mins ?? 1e12));
  return out;
}
function stats(list) {
  const ps = list.map(x => x.price).filter(p => p != null && p > 0).sort((a, b) => a - b);
  if (!ps.length) return null;
  return { n: ps.length, min: ps[0], med: ps[Math.floor((ps.length - 1) / 2)], max: ps[ps.length - 1] };
}
const line = (x, i) => `${i + 1}. ${x.title} — ${won(x.price)}${x.region ? ` · ${x.region}` : ''}${x.ago ? ` · ${x.ago}` : ''}${x.status ? ` · ${x.status}` : ''}\n   ${x.url}`;

async function search(opts = {}) {
  const query = String(opts.query || '').trim();
  if (!query) throw new Error('찾을 물건(query)을 주세요');
  const { url, items } = await fetchList(query);
  if (!url) throw new Error('당근 검색 결과를 읽지 못했습니다. 비서용 크롬에서 daangn.com 이 열리는지 확인해 주세요.');
  const all = items.map(parseItem).filter(Boolean);
  const list = filterSort(all, opts);
  const st = stats(list);
  const limit = Math.max(1, Math.min(30, +opts.limit || 12));
  note('당근', `‘${query}’ ${list.length}개`);
  const head = `당근 ‘${query}’: 조건에 맞는 매물 ${list.length}개(검색 결과 ${all.length}개)` +
    (st ? ` · 가격 최저 ${won(st.min)} · 중간 ${won(st.med)} · 최고 ${won(st.max)}` : '') +
    (settings().regionUrl ? '' : '\n(동네를 정하지 않아 당근 기본 지역 결과입니다. 설정 화면 ⑨에 내 동네 당근 주소를 넣을 수 있습니다)');
  return { query, url, all, list, shown: list.slice(0, limit), stats: st, text: [head, ...list.slice(0, limit).map(line)].join('\n') };
}

// ── 찾는 물건(새 매물 알림)
const loadW = () => readJson(WATCHES(), []);
const saveW = l => writeJson(WATCHES(), l);
async function watchAdd(opts = {}) {
  const r = await search({ ...opts, include_sold: false });
  const l = loadW();
  if (l.length >= 20) throw new Error('찾는 물건은 20개까지입니다');
  const w = { id: 'd' + crypto.randomBytes(3).toString('hex'), query: r.query, min_price: opts.min_price ?? null, max_price: opts.max_price ?? null,
    must: [].concat(opts.must || []), exclude: [].concat(opts.exclude || []), created: Date.now(), last: Date.now(), seen: r.all.map(x => x.id).slice(0, 600) };
  l.push(w);
  saveW(l);
  note('당근', `찾는 물건 추가: ${w.query}`);
  return { watch: w, result: r, text: `찾는 물건으로 걸었습니다(${w.id}): ‘${w.query}’${w.max_price != null ? ` ${won(+w.max_price)} 이하` : ''}. 새 매물이 올라오면 ${settings().intervalHours}시간마다 확인해 알려 드립니다(밤 11시~아침 7시 제외).\n\n지금 있는 매물:\n${r.text}` };
}
function watchList() {
  const l = loadW();
  if (!l.length) return '찾는 물건이 없습니다.';
  return l.map(w => `${w.id} | ‘${w.query}’${w.min_price != null ? ` ${won(+w.min_price)} 이상` : ''}${w.max_price != null ? ` ${won(+w.max_price)} 이하` : ''}${w.exclude.length ? ` · 제외 ${w.exclude.join(',')}` : ''} · 마지막 확인 ${fmtKst(new Date(w.last))}`).join('\n');
}
function watchRemove({ id }) {
  const l = loadW();
  const i = l.findIndex(w => w.id === id || w.query === id);
  if (i < 0) throw new Error('그런 찾는 물건이 없습니다: ' + id);
  const [w] = l.splice(i, 1);
  saveW(l);
  return `지웠습니다: ‘${w.query}’`;
}
const quiet = (now = new Date()) => { const h = kst(now).h; return h >= 23 || h < 7; };
// 때가 된 찾는 물건을 확인해 새 매물만 알린다(send: 글, photos: 사진 묶음)
async function watchCheck({ send, photos, now = Date.now(), force = false } = {}) {
  if (!force && quiet(new Date(now))) return 0;
  const every = Math.max(1, +settings().intervalHours || 3) * 3600e3;
  const l = loadW();
  let told = 0;
  for (const w of l) {
    if (!force && now - w.last < every) continue;
    try {
      const r = await search({ query: w.query, min_price: w.min_price, max_price: w.max_price, must: w.must, exclude: w.exclude });
      const seen = new Set(w.seen);
      const fresh = r.list.filter(x => !seen.has(x.id));
      w.seen = [...r.all.map(x => x.id), ...w.seen].filter((v, i, a) => a.indexOf(v) === i).slice(0, 600);
      w.last = now;
      if (fresh.length) {
        told += fresh.length;
        await send(`🥕 당근 새 매물 ‘${w.query}’ ${fresh.length}개\n` + fresh.slice(0, 8).map(line).join('\n'));
        if (photos) await photos(fresh.filter(x => x.img).slice(0, 4).map(x => ({ url: x.img, caption: `${x.title} — ${won(x.price)}${x.region ? ' · ' + x.region : ''}` }))).catch(e => log('당근 사진 보내기 실패', e.message));
        note('당근', `새 매물 ${fresh.length}개: ${w.query}`);
      }
    } catch (e) { log('당근 찾는 물건 확인 실패', w.query, e.message); w.last = now; }
  }
  saveW(l);
  return told;
}

function setRegion({ url }) {
  const u = new URL(String(url || '').trim());
  if (!/(^|\.)daangn\.com$/i.test(u.hostname)) throw new Error('daangn.com 주소를 주세요(당근 웹에서 내 동네를 고른 뒤 주소창의 주소).');
  config.update({ daangn: { regionUrl: u.href } });
  return '당근 동네 주소를 저장했습니다. 이제 이 동네 기준으로 찾습니다.';
}

module.exports = { search, watchAdd, watchList, watchRemove, watchCheck, setRegion, parseItem, filterSort, stats, searchUrls, won, line, loadW };
