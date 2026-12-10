'use strict';
// 장보기·쇼핑 도우미: 여러 쇼핑몰 검색 결과 비교(쿠폰·단품/묶음 단가), 실사용 후기 거르기(광고·협찬 제외), 보유 제품 목록.
// 장바구니 담기·결제 화면 열기는 비서용 크롬 도구로 하고, 결제 버튼은 누르지 않는다(주인이 직접).
const crypto = require('crypto');
const browser = require('./browser');
const safety = require('../safety');
const config = require('../config');
const { htmlToText } = require('./web');
const { dataPath, readJson, writeJson, sleep, log, note, clip } = require('../core');

const won = n => (n == null ? '?' : `${Math.round(n).toLocaleString('ko-KR')}원`);

// ── 쇼핑몰 검색 주소(네이버는 약관상 자동 수집 금지라 넣지 않음)
const PLATFORMS = {
  쿠팡: 'https://www.coupang.com/np/search?q={q}',
  '11번가': 'https://search.11st.co.kr/Search.tmall?kwd={q}',
  G마켓: 'https://browse.gmarket.co.kr/search?keyword={q}',
  옥션: 'https://browse.auction.co.kr/search?keyword={q}',
  SSG: 'https://www.ssg.com/search.ssg?target=all&query={q}',
  컬리: 'https://www.kurly.com/search?sword={q}',
  롯데ON: 'https://www.lotteon.com/search/search/search.ecn?render=search&platform=pc&q={q}',
  홈플러스: 'https://front.homeplus.co.kr/search?entry=direct&keyword={q}',
  다나와: 'https://search.danawa.com/dsearch.php?query={q}',
};
const ALIAS = { 쓱: 'SSG', 이마트: 'SSG', 이마트몰: 'SSG', ssg: 'SSG', 마켓컬리: '컬리', kurly: '컬리', coupang: '쿠팡', gmarket: 'G마켓', 지마켓: 'G마켓', auction: '옥션', '11st': '11번가', 롯데온: '롯데ON', lotteon: '롯데ON', danawa: '다나와' };
const DEFAULT_GROCERY = ['쿠팡', 'SSG', '컬리', '홈플러스', 'G마켓'];
const DEFAULT_GOODS = ['쿠팡', '11번가', 'G마켓', 'SSG', '다나와'];
function template(name) {
  const t = ((config.get().endpoints || {}).shopTemplates || {})[name];
  return t || PLATFORMS[name];
}

// ── 단품·묶음 단가: 제목의 용량·개수로 100g·100ml·1개·1매당 값을 추정
function unitOf(title) {
  const t = String(title || '').replace(/\s+/g, ' ');
  const am = t.match(/(\d+(?:\.\d+)?)\s*(kg|g|ml|mL|ML|l|L|리터|매|구)(?![a-zA-Z가-힣])/);
  let amount = null, unit = '개';
  if (am) {
    const v = +am[1], u = am[2].toLowerCase();
    if (u === 'kg') { amount = v * 1000; unit = 'g'; }
    else if (u === 'g') { amount = v; unit = 'g'; }
    else if (u === 'l' || u === '리터') { amount = v * 1000; unit = 'ml'; }
    else if (u === 'ml') { amount = v; unit = 'ml'; }
    else { amount = v; unit = u; }
  }
  const rest = am ? t.slice(0, am.index) + ' ' + t.slice(am.index + am[0].length) : t;
  const maxOf = re => { let v = 0; for (const m of rest.matchAll(re)) v = Math.max(v, +m[1]); return v; };
  // 안쪽 개수(개입·입) × 바깥 묶음(x N, N팩·박스·세트). 단위 없는 ‘x N’만 바깥 묶음, ‘x 20개’는 개수로 본다.
  const inner = maxOf(/(\d{1,4})\s*(?:개입|입)(?![가-힣])/g);
  const plain = maxOf(/(\d{1,4})\s*(?:개(?!입)|병|캔|봉지|봉|EA|ea|포|롤|통|정|알)(?![가-힣])/g);
  const outer = Math.max(maxOf(/[x×*X]\s*(\d{1,4})(?!\s*(?:개입|입|개|병|캔|봉지|봉|EA|ea|포|롤|통|정|알|팩|박스|세트|묶음|케이스|g|kg|ml|l|L|매|구|%|원|\d))/g),
    maxOf(/(\d{1,4})\s*(?:팩|박스|세트|묶음|케이스)(?![가-힣])/g));
  let count = (inner || plain || 1) * (outer || 1);
  const plus = t.match(/(?:^|[^\d])(\d)\s*\+\s*(\d)(?!\d)/);
  if (plus) count *= (+plus[1] + +plus[2]) / +plus[1];
  if (amount == null) return { total: count, unit: '개', count };
  return { total: amount * count, unit, count };
}
function unitPrice(price, u) {
  if (!price || !u || !u.total) return null;
  const base = u.unit === 'g' || u.unit === 'ml' ? 100 : 1;
  const v = (price / u.total) * base;
  return { value: v, label: `${base === 100 ? '100' + u.unit : '1' + u.unit}당 ${won(v)}` };
}

// 검색 결과 화면에서 상품 카드 읽기(쇼핑몰마다 모양이 달라 일반 규칙으로): 링크를 감싼 가장 가까운 ‘가격이 있는 상자’
const CARDS = `(() => {
  const P = /([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,9})\\s*원/;
  const boxes = [], out = [];
  for (const a of document.querySelectorAll('a[href]')) {
    if (!/^https?:/.test(a.href)) continue;
    if (!(a.innerText || '').trim() && !a.querySelector('img')) continue;
    let el = a, box = null;
    for (let i = 0; i < 7 && el && el !== document.body; i++, el = el.parentElement) {
      const t = el.innerText || '';
      if (t.length > 1500) break;
      if (P.test(t)) { box = el; break; }
    }
    if (!box || boxes.some(b => b === box || b.contains(box) || box.contains(b))) continue;
    boxes.push(box);
    const lines = String(box.innerText).split('\\n').map(s => s.replace(/\\s+/g, ' ').trim()).filter(Boolean);
    const img = box.querySelector('img');
    out.push({ url: a.href, lines: lines.slice(0, 30), img: img ? (img.currentSrc || img.src || '') : '' });
    if (out.length >= 80) break;
  }
  return out;
})()`;
const NOISE = /^(로켓|무료|오늘|내일|새벽|도착|쿠폰|광고|AD|품절|최대|적립|무배|배송|판매자|스마일|쓱|샛별|\d+%|[\d,.]+원|\(|별점|리뷰|구매|찜|할인|원가|정가|판매가|즉시|카드)/i;
function parseCard(c) {
  const lines = c.lines;
  const titles = lines.slice(0, 10).filter(l => l.length >= 6 && /[가-힣a-zA-Z]/.test(l) && !NOISE.test(l) && !/당\s*[\d,]+\s*원/.test(l));
  if (!titles.length) return null;
  const title = titles.reduce((a, b) => (b.length > a.length ? b : a));
  const nums = [];
  for (const l of lines) {
    if (/당\s*[\d,]+\s*원/.test(l) || /배송비|이상\s*무료|적립|캐시/.test(l)) continue;
    for (const m of l.matchAll(/([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{3,9})\s*원/g)) {
      const v = +m[1].replace(/,/g, '');
      if (v >= 100) nums.push({ v, coupon: /쿠폰|혜택|최종/.test(l) });
    }
  }
  if (!nums.length) return null;
  const price = Math.min(...nums.map(x => x.v));
  const orig = Math.max(...nums.map(x => x.v));
  const joined = lines.join(' ');
  const shownUnit = joined.match(/\(?\s*(\d+(?:\.\d+)?\s*(?:g|kg|ml|l|개|매|구|정|포|롤))\s*당\s*([\d,]+)\s*원/i);
  const rating = joined.match(/(\d(?:\.\d)?)\s*\(\s*([\d,]+)\s*\)/) || joined.match(/별점\s*(\d(?:\.\d)?)/);
  const reviews = (joined.match(/리뷰\s*([\d,]+)/) || joined.match(/\(\s*([\d,]{2,})\s*\)/) || [])[1];
  const badges = [...new Set(joined.match(/로켓배송|로켓프레시|로켓와우|무료배송|오늘출발|새벽배송|스마일배송|쓱배송|샛별배송|내일도착|도착보장|당일배송/g) || [])];
  const coupon = (joined.match(/(\d+%\s*쿠폰|쿠폰\s*\d+%|[\d,]+원\s*쿠폰|쿠폰\s*할인|쿠폰적용가)/) || [])[0] || (nums.some(x => x.coupon) ? '쿠폰가 표시' : '');
  const u = unitOf(title);
  const up = shownUnit ? { value: null, label: `${shownUnit[1].replace(/\s+/g, '')}당 ${shownUnit[2]}원(쇼핑몰 표시)` } : unitPrice(price, u);
  return { title: clip(title, 90), url: c.url, price, orig: orig > price ? orig : null, unit: up, rating: rating ? rating[1] : null, reviews: reviews || null,
    badges, coupon, ad: lines.some(l => /^(AD|광고)$/i.test(l)), soldout: /품절|일시품절|매진/.test(joined), img: c.img };
}

async function shopSearch({ query, platforms, kind = 'goods', limit = 5 } = {}) {
  const q = String(query || '').trim();
  if (!q) throw new Error('찾을 상품(query)을 주세요');
  const names = ([].concat(platforms || []).length ? [].concat(platforms) : kind === 'grocery' ? DEFAULT_GROCERY : DEFAULT_GOODS)
    .map(p => ALIAS[String(p).toLowerCase()] || ALIAS[p] || p).filter(p => template(p));
  if (!names.length) throw new Error(`쇼핑몰 이름을 알아듣지 못했습니다. 쓸 수 있는 곳: ${Object.keys(PLATFORMS).join(', ')}`);
  const lim = Math.max(1, Math.min(10, +limit || 5));
  const results = await browser.withTab(async tab => {
    const out = [];
    for (const name of names.slice(0, 8)) {
      const url = template(name).replace('{q}', encodeURIComponent(q));
      try {
        await tab.goto(url);
        let cards = [];
        for (let i = 0; i < 8 && cards.length < 3; i++) { cards = await tab.eval(CARDS, 20000); if (cards.length < 3) await sleep(700); }
        const items = cards.map(parseCard).filter(Boolean).filter(x => !x.ad);
        out.push({ name, url, items: items.slice(0, lim), total: items.length, blocked: !items.length });
      } catch (e) { out.push({ name, url, items: [], error: e.message }); }
      await sleep(800);
    }
    return out;
  });
  note('장보기', `‘${q}’ ${names.join('·')} 비교`);
  const all = results.flatMap(r => r.items.map(x => ({ ...x, platform: r.name }))).filter(x => !x.soldout);
  const byUnit = all.filter(x => x.unit && x.unit.value).sort((a, b) => a.unit.value - b.unit.value);
  const lines = [`쇼핑몰 검색 ‘${q}’ (광고 상품 제외, 각 쇼핑몰 검색 순서대로 위 ${lim}개):`];
  for (const r of results) {
    if (r.error || r.blocked) { lines.push(`■ ${r.name}: 읽지 못함${r.error ? `(${clip(r.error, 60)})` : '(로그인·차단 또는 화면 형식 다름)'} — ${r.url}`); continue; }
    lines.push(`■ ${r.name}`);
    r.items.forEach((x, i) => lines.push(`${i + 1}. ${x.title} — ${won(x.price)}${x.orig ? `(원래 ${won(x.orig)})` : ''}${x.unit ? ` · ${x.unit.label}` : ''}${x.coupon ? ` · ${x.coupon}` : ''}${x.badges.length ? ` · ${x.badges.join('/')}` : ''}${x.rating ? ` · ★${x.rating}` : ''}${x.reviews ? `(${x.reviews})` : ''}${x.soldout ? ' · 품절' : ''}\n   ${x.url}`));
  }
  if (byUnit.length) lines.push(`단가가 가장 싼 것(추정): ${byUnit[0].platform} ${byUnit[0].title} — ${byUnit[0].unit.label}`);
  lines.push('주의: 단가는 제목의 용량·개수로 계산한 추정입니다. 쿠폰·카드할인·회원가·배송비(무료배송 기준 금액)는 상품 페이지와 장바구니에서 다시 확인하세요.');
  return { results, text: lines.join('\n') };
}

// ── 후기 거르기: 광고·협찬 표시가 있는 글을 가려낸다(표시가 없다고 광고가 아니라는 보장은 없음)
const AD = /(#?광고|#?협찬|유료\s*광고|원고료|소정의\s*(원고료|수수료|대가)|제품을\s*(무상으로\s*)?(제공|지원)\s*받|제공\s*받아\s*작성|지원\s*받아\s*작성|체험단|서포터즈|업체(로부터|에서)\s*(제공|지원)|경제적\s*(대가|지원)|대가를\s*받|sponsored|#ad\b|paid\s*partnership|유료\s*프로모션)/i;
const AFF = /(쿠팡\s*파트너스|파트너스\s*활동|수수료를\s*제공\s*받|제휴\s*(마케팅|링크)|어필리에이트|affiliate)/i;
const OWN = /(내돈내산|내\s*돈\s*주고|직접\s*구매|자비로\s*구매|협찬\s*아님|광고\s*아님|내돈\s*내산)/;
function classify(text, paid) {
  const t = String(text || '');
  const ad = (t.match(AD) || [])[0];
  const aff = (t.match(AFF) || [])[0];
  const own = (t.match(OWN) || [])[0];
  if (paid) return { kind: '광고·협찬', why: '유료 광고 포함 표시' };
  if (ad && !(own && /아님/.test(own))) return { kind: '광고·협찬', why: ad.trim() };
  if (aff) return { kind: '제휴 링크', why: aff.trim() };
  if (own) return { kind: '실사용(본인 구매 표시)', why: own };
  return { kind: '표시 없음', why: '' };
}
const UA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36', 'accept-language': 'ko-KR,ko;q=0.9' };
async function fetchText(u) {
  const res = await fetch(u, { headers: UA, redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.text();
}
function naverMobile(u) {
  const m = u.match(/blog\.naver\.com\/(?:PostView\.naver\?blogId=)?([\w-]+)(?:\/|&logNo=)(\d+)/) || u.match(/blogId=([\w-]+).*?logNo=(\d+)/);
  return m ? `https://m.blog.naver.com/${m[1]}/${m[2]}` : u;
}
function ytParse(url, html) {
  const title = ((html.match(/<meta name="title" content="([^"]*)"/) || [])[1] || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  let desc = '';
  const dm = html.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
  if (dm) { try { desc = JSON.parse(`"${dm[1]}"`); } catch { desc = dm[1]; } }
  const ch = (html.match(/"ownerChannelName":"([^"]*)"/) || [])[1] || '';
  const paid = /"paidContentOverlay"|"isPaidPromotion"\s*:\s*true|유료 광고 포함/.test(html);
  return { url, title: title || '(유튜브)', source: `유튜브${ch ? ' · ' + ch : ''}`, text: `${title}\n${desc}`, paid };
}
async function readOne(u) {
  const url = (await safety.checkPublicUrl(u)).href;
  const target = /blog\.naver\.com/.test(url) ? naverMobile(url) : url;
  let title = '', text = '';
  try {
    const html = await fetchText(target);
    if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(new URL(url).hostname) || html.includes('ytInitialPlayerResponse')) return ytParse(url, html);
    const r = htmlToText(html);
    title = r.title; text = r.text;
  } catch (e) { log('후기 읽기(fetch) 실패', e.message); }
  if (text.length < 300) {
    const got = await browser.withTab(async tab => { await tab.goto(target); return tab.eval('({ t: document.title, x: document.body ? document.body.innerText : "" })'); });
    title = got.t || title; text = got.x || text;
  }
  return { url, title: title || url, source: new URL(url).hostname.replace(/^www\./, ''), text, paid: false };
}
const GIST = /(장점|단점|아쉬|좋았|좋은\s*점|별로|불편|만족|후회|재구매|추천|비추|가성비|내구|냄새|발림|자극|트러블|흡수|지속력|소음|배터리|발열|사용감|한\s*달|몇\s*주|개월)/;
async function reviewCheck({ urls } = {}) {
  const us = [].concat(urls || []).map(String).filter(Boolean).slice(0, 8);
  if (!us.length) throw new Error('후기 글·영상 주소(urls)를 주세요(최대 8개)');
  const out = [];
  for (const u of us) {
    try {
      const r = await readOne(u);
      const c = classify(r.text, r.paid);
      const body = r.text.replace(/\n{2,}/g, '\n');
      const gist = body.split('\n').filter(l => GIST.test(l) && l.length > 8).slice(0, 12).map(l => clip(l.trim(), 160));
      out.push({ ...r, ...c, gist, head: clip(body.slice(0, 700).replace(/\s+/g, ' '), 700) });
    } catch (e) { out.push({ url: u, title: '', kind: '읽지 못함', why: e.message, gist: [], head: '' }); }
    await sleep(400);
  }
  note('후기', `${out.length}개 확인(광고·협찬 ${out.filter(x => x.kind === '광고·협찬').length})`);
  const lines = [`후기 ${out.length}개 — 광고·협찬 ${out.filter(x => x.kind === '광고·협찬').length} · 제휴 링크 ${out.filter(x => x.kind === '제휴 링크').length} · 표시 없음/본인 구매 ${out.filter(x => /표시 없음|실사용/.test(x.kind)).length}`,
    '(광고·협찬은 요약에서 빼세요. 표시가 없어도 숨은 광고일 수 있으니 지나친 칭찬 일색·할인 코드·구매 링크 도배는 조심스럽게 보세요.)'];
  out.forEach((x, i) => {
    lines.push(`${i + 1}. [${x.kind}${x.why ? `: ${clip(x.why, 30)}` : ''}] ${clip(x.title, 80)} (${x.source || ''})\n   ${x.url}`);
    if (x.kind !== '광고·협찬' && x.kind !== '읽지 못함') {
      if (x.gist.length) lines.push('   핵심 줄: ' + x.gist.join(' / '));
      else lines.push('   앞부분: ' + x.head);
    }
  });
  return lines.join('\n');
}

// ── 보유 제품(사진으로 알아본 것 포함): 겹치는 구매를 막고 궁합을 따질 때 쓴다
const OWNED = () => dataPath('owned.json');
const ownedAll = () => readJson(OWNED(), []);
function ownedAdd({ items } = {}) {
  const l = ownedAll();
  const add = [];
  for (const it of [].concat(items || [])) {
    const name = String(it.name || '').trim().slice(0, 80);
    if (!name) continue;
    const brand = String(it.brand || '').trim().slice(0, 40);
    const key = (brand + ' ' + name).toLowerCase().replace(/\s+/g, '');
    if (l.some(x => (x.brand + ' ' + x.name).toLowerCase().replace(/\s+/g, '') === key)) continue;
    const x = { id: 'o' + crypto.randomBytes(3).toString('hex'), name, brand, category: String(it.category || '기타').trim().slice(0, 20), note: String(it.note || '').trim().slice(0, 120), added: Date.now() };
    l.push(x); add.push(x);
  }
  if (l.length > 300) l.splice(0, l.length - 300);
  writeJson(OWNED(), l);
  if (add.length) note('보유 제품', add.map(x => x.name).join(', '));
  return add.length ? `보유 제품에 ${add.length}개를 넣었습니다: ${add.map(x => `${x.brand ? x.brand + ' ' : ''}${x.name}(${x.category})`).join(', ')}` : '새로 넣을 것이 없습니다(이미 있음).';
}
function ownedList({ category } = {}) {
  const l = ownedAll().filter(x => !category || x.category.includes(category));
  if (!l.length) return '보유 제품이 없습니다. 가진 제품 사진을 보내 주시면 알아보고 넣어 둡니다.';
  const g = new Map();
  for (const x of l) { if (!g.has(x.category)) g.set(x.category, []); g.get(x.category).push(x); }
  return [...g].map(([c, xs]) => `■ ${c}: ` + xs.map(x => `${x.brand ? x.brand + ' ' : ''}${x.name}${x.note ? `(${x.note})` : ''}`).join(', ')).join('\n');
}
function ownedRemove({ name } = {}) {
  const l = ownedAll();
  const s = String(name || '').trim().toLowerCase();
  const i = l.findIndex(x => x.id === name || x.name.toLowerCase() === s || (x.brand + ' ' + x.name).toLowerCase() === s || x.name.toLowerCase().includes(s));
  if (!s || i < 0) throw new Error('그런 보유 제품이 없습니다: ' + name);
  const [x] = l.splice(i, 1);
  writeJson(OWNED(), l);
  return `보유 제품에서 뺐습니다: ${x.brand ? x.brand + ' ' : ''}${x.name}`;
}
function ownedBrief(max = 60) {
  const l = ownedAll().slice(-max);
  return l.map(x => `${x.brand ? x.brand + ' ' : ''}${x.name}(${x.category})`).join(', ');
}

module.exports = { shopSearch, reviewCheck, classify, unitOf, unitPrice, parseCard, ownedAdd, ownedList, ownedRemove, ownedAll, ownedBrief, PLATFORMS, naverMobile };
