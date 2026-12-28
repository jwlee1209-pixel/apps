'use strict';
// Claude Messages API (직접 호출). 2026-10-21 판: temperature·top_p·top_k 를 보내지 않는다.
const { sleep, log, dataPath, readJson, writeJson, kstDate } = require('./core');
const config = require('./config');

const VERSION = '2026-10-21';
const base = () => (config.get().endpoints || {}).anthropic || process.env.GILNAVI_ANTHROPIC_URL || 'https://api.anthropic.com';

class ApiError extends Error {
  constructor(status, type, message) { super(message); this.status = status; this.type = type; }
}

async function createMessage(key, body, { signal, beta } = {}) {
  let version = VERSION;
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(base() + '/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': version, ...(beta && beta.length ? { 'anthropic-beta': beta.join(',') } : {}) },
        body: JSON.stringify(body), signal,
      });
    } catch (e) {
      if (signal && signal.aborted) throw e;
      if (attempt < 3) { await sleep(2000 * (attempt + 1)); continue; }
      throw new ApiError(0, 'network', '인터넷 연결 문제로 Claude에 닿지 못했습니다: ' + e.message);
    }
    if (res.ok) return res.json();
    const text = await res.text();
    let err = {};
    try { err = JSON.parse(text).error || {}; } catch {}
    const msg = err.message || text.slice(0, 300);
    if (res.status === 400 && /anthropic-version/i.test(msg) && version !== '2023-06-01') { version = '2023-06-01'; continue; }
    if ((res.status === 429 || res.status === 529 || res.status >= 500) && attempt < 4) {
      const ra = +res.headers.get('retry-after');
      await sleep(ra > 0 && ra < 120 ? ra * 1000 : 3000 * 2 ** attempt);
      continue;
    }
    throw new ApiError(res.status, err.type || 'error', msg);
  }
}

// ── 비용(추정): 백만 토큰당 달러(2026-12-28 공식 요금표). 캐시 쓰기(5분)는 입력의 1.25배, 캐시 읽기(read)는 모델마다 다름
const PRICES = {
  'claude-sonnet-5-6': { in: 2, out: 10, read: 0.1 },
  'claude-opus-5-6': { in: 4, out: 20, read: 0.2 },
  'claude-sonnet-5-5': { in: 2, out: 10, read: 0.1 },
  'claude-opus-5-5': { in: 4, out: 20, read: 0.2 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, read: 0.01 },
};
const SEARCH_USD = 0.01;
function costOf(model, u = {}) {
  const p = PRICES[model] || PRICES['claude-sonnet-5-6'];
  const M = 1e6;
  const searches = (u.server_tool_use && u.server_tool_use.web_search_requests) || 0;
  return ((u.input_tokens || 0) * p.in + (u.cache_creation_input_tokens || 0) * p.in * 1.25 +
    (u.cache_read_input_tokens || 0) * p.read + (u.output_tokens || 0) * p.out) / M + searches * SEARCH_USD;
}

const USAGE = () => dataPath('usage.json');
function usage() {
  const u = readJson(USAGE(), { days: {} });
  const today = kstDate();
  if (!u.days[today]) u.days[today] = { usd: 0, calls: 0, searches: 0 };
  return { u, today };
}
function addUsage(model, raw) {
  const { u, today } = usage();
  const d = u.days[today];
  const usd = costOf(model, raw);
  d.usd = +(d.usd + usd).toFixed(5);
  d.calls++;
  d.searches += (raw.server_tool_use && raw.server_tool_use.web_search_requests) || 0;
  const keys = Object.keys(u.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete u.days[k];
  writeJson(USAGE(), u);
  return usd;
}
function todayUsd() { const { u, today } = usage(); return u.days[today].usd; }
function monthUsd() {
  const { u, today } = usage();
  return Object.entries(u.days).filter(([k]) => k.slice(0, 7) === today.slice(0, 7)).reduce((s, [, v]) => s + v.usd, 0);
}

async function testKey(key, model) {
  try {
    const r = await createMessage(key, { model, max_tokens: 16, messages: [{ role: 'user', content: '안녕이라고만 답해 주세요.' }] });
    addUsage(model, r.usage || {});
    return { ok: true, message: '연결됨' };
  } catch (e) {
    log('Claude 키 시험 실패', e.status, e.message);
    const m = e.status === 401 ? 'API 키가 맞지 않습니다.' : e.status === 403 ? '이 키로는 쓸 수 없습니다(권한).' :
      e.status === 400 && /credit|balance|billing/i.test(e.message) ? '크레딧(충전)이 없습니다. console.anthropic.com 결제에서 충전해 주세요.' :
      e.status === 404 ? '모델 이름을 찾지 못했습니다.' : e.message;
    return { ok: false, message: m };
  }
}

module.exports = { createMessage, ApiError, costOf, addUsage, todayUsd, monthUsd, testKey, VERSION, PRICES };
