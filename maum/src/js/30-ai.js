// ───────────────────────── Claude 에게 묻기 ─────────────────────────
// 내 API 키로 api.anthropic.com 에 바로 묻는다. 키는 이 브라우저에만 둔다. 키가 없거나 닿지 않으면 앱에 든 말(표)로 답한다
const KEY_STORE = 'maum.key', API_URL = 'https://api.anthropic.com/v1/messages', AWAY_MS = 3 * 3600000;
const AI = {
  key: '', err: '', away: 0, nap: 0,                        // 이때까지는 묻지 않는다: away 지금 있는 곳에서 쓸 수 없음, nap 방금 닿지 않았음
  load() { try { const x = JSON.parse(localStorage.getItem(KEY_STORE) || 'null'); if (x && typeof x === 'object') { this.key = String(x.key || ''); this.err = String(x.err || ''); this.away = +x.away || 0; } } catch (e) { /* 무시 */ } },
  keep() { try { if (this.key) localStorage.setItem(KEY_STORE, JSON.stringify({ key: this.key, err: this.err, away: this.away })); else localStorage.removeItem(KEY_STORE); } catch (e) { /* 무시 */ } },
  otherKey() { for (const [k, from] of OTHER_KEYS) try { const x = JSON.parse(localStorage.getItem(k) || 'null'); if (x && /^sk-ant-/.test(String(x.key || ''))) return { key: String(x.key), from }; } catch (e) { /* 다음 */ } return null; },
};
const aiAway = () => !!AI.key && Date.now() < AI.away;
const aiOn = () => !!AI.key && !AI.err && !aiAway() && Date.now() >= AI.nap && !netOff();
const mainTier = () => (store.settings.mode === 'best' ? 'default' : 'quick');
function noteErr(e) {
  if (e && e.fatal) { AI.err = e.text; AI.keep(); } else if (e && e.code === 'region') { AI.away = Date.now() + AWAY_MS; AI.keep(); } else if (e && ['net', 'slow'].includes(e.code)) AI.nap = Date.now() + 60000;      // 닿지 않으면 1분 동안은 기다리게 하지 않고 앱에 든 말로 바로 답한다
}
// q { system, user } 또는 { system, messages } → 답 글. o { tier, max, signal, onText(지금까지 글), key }. 안 되면 { code, text 알릴 말, fatal 설정을 고쳐야 함 }
async function ask(q, o) {
  let got = false;
  const run = () => askApi(q, Object.assign({}, o, { onText: t => { got = true; if (o.onText) o.onText(t); } }));
  try { return await run(); } catch (e) {
    if (!e || !e.again || got) { if (!o.key) noteErr(e); throw e; }
    await new Promise(r => setTimeout(r, 700));             // 잠깐 막힌 것이면 한 번만 더
    if (o.signal && o.signal.aborted) throw { code: 'cancelled', text: '' };
    try { return await run(); } catch (e2) { if (!o.key) noteErr(e2); throw e2; }
  }
}
const tryJson = s => { try { return JSON.parse(s); } catch (e) { return null; } };
function apiErr(status, j, wait) {
  const e = (j && j.error) || {}, type = String(e.type || ''), msg = String(e.message || '');
  if (status === 401 || type === 'authentication_error') return { code: 'key', fatal: true, text: 'Claude 키가 올바르지 않아요. 설정에서 키를 다시 넣어 주세요.' };
  if (status === 402 || type === 'billing_error' || /credit balance/i.test(msg)) return { code: 'credit', fatal: true, text: 'Claude API 크레딧이 없어요. Claude Console의 결제(Billing)에서 채운 뒤 설정에서 ‘확인’을 눌러 주세요.' };
  if (/usage limit|spend(ing)? limit/i.test(msg)) return { code: 'limit', fatal: true, text: 'Claude Console에 정해 둔 사용 한도에 닿았어요. 한도를 바꾸거나 다음 달에 쓸 수 있어요.' };
  if (status === 400 && /workspace/i.test(msg)) return { code: 'denied', fatal: true, text: '키를 만들 때 Scope(쓸 곳)를 워크스페이스 하나로 골라야 해요. 새 키를 만들어 넣어 주세요.' };
  if (status === 403 && (type === 'forbidden' || /request not allowed|unsupported.*(?:country|region)|not available in your/i.test(msg) || !type)) return { code: 'region', text: '지금 있는 곳에서는 Claude를 쓸 수 없어요. 앱에 든 말로 도와 드릴게요.' };
  if (status === 403 || type === 'permission_error') return { code: 'denied', fatal: true, text: '이 키로는 쓸 수 없게 되어 있어요(권한 없음). Claude Console에서 키를 확인해 주세요.' };
  if (status === 404 || type === 'not_found_error') return { code: 'model', text: '이 키로는 고른 방식을 쓸 수 없어요. 설정의 ‘Claude 연결’에서 ‘빠르게’를 골라 보세요.' };
  if (status === 429 || type === 'rate_limit_error') { const s = clamp(Math.ceil(+wait || 0), 0, 300); return { code: 'rate', text: `요청이 몰렸어요. ${s ? s + '초' : '조금'} 뒤 다시 해 주세요.` }; }
  if (status >= 500 || type === 'overloaded_error' || type === 'api_error') return { code: 'busy', again: true, text: 'Claude가 잠시 답하지 않아요. 다시 해 보세요.' };
  return { code: 'http' + status, text: `Claude가 요청을 받지 않았어요(${status}).` };
}
// 답이 오는 대로 읽기(서버가 보내는 사건: ‘data: {…}’ 줄)
async function readSse(res, onEvent) {
  const eat = block => { const d = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join(''), j = d && tryJson(d); if (j) onEvent(j); };
  if (!res.body || !res.body.getReader) { for (const b of (await res.text()).replace(/\r/g, '').split('\n\n')) eat(b); return; }
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await rd.read();
    buf += dec.decode(value || new Uint8Array(), { stream: !done }).replace(/\r/g, '');
    const bs = buf.split('\n\n');
    buf = done ? '' : bs.pop();
    bs.forEach(eat);
    if (done) return;
  }
}
async function askApi(q, o) {
  const tier = o.tier === 'default' ? 'default' : 'quick', signal = o.signal;
  const body = { model: MODELS[tier].id, max_tokens: o.max || 1200, stream: true, system: q.system + (tier === 'default' ? RULE_FAST : ''), messages: q.messages || [{ role: 'user', content: q.user }] };
  if (tier === 'default') body.output_config = { effort: 'low' }; else body.thinking = { type: 'disabled' };
  if (signal && signal.aborted) throw { code: 'cancelled', text: '' };
  const ctl = new AbortController(), off = () => ctl.abort();
  if (signal) signal.addEventListener('abort', off, { once: true });
  let slow = false, timer = 0;
  const wait = ms => { clearTimeout(timer); timer = setTimeout(() => { slow = true; ctl.abort(); }, ms); };
  const broke = () => (signal && signal.aborted ? { code: 'cancelled', text: '' } : slow ? { code: 'slow', text: 'Claude의 답이 늦어서 앱에 든 말로 바꿨어요.' } : { code: 'net', text: '인터넷이 끊겼거나 Claude에 닿지 않아요. 앱에 든 말로 도와 드릴게요.' });
  const use = { i: 0, o: 0 };
  let text = '', stop = '', bad = null, res;
  try {
    wait(o.wait || 12000);
    try {
      res = await fetch(API_URL, { method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl.signal, body: JSON.stringify(body),
        headers: { 'content-type': 'application/json', 'x-api-key': o.key || AI.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } });
    } catch (e) { throw broke(); }
    if (!res.ok) { let j = null; try { j = await res.json(); } catch (e) { j = null; } throw apiErr(res.status, j, res.headers.get('retry-after')); }
    try {
      await readSse(res, ev => {
        wait(20000);
        if (ev.type === 'message_start') { const u = (ev.message && ev.message.usage) || {}; use.i = (u.input_tokens | 0) + (u.cache_read_input_tokens | 0) + (u.cache_creation_input_tokens | 0); use.o = u.output_tokens | 0; } else if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') { text += ev.delta.text; if (o.onText && !(signal && signal.aborted)) o.onText(text); } else if (ev.type === 'message_delta') { if (ev.delta && ev.delta.stop_reason) stop = ev.delta.stop_reason; if (ev.usage) use.o = ev.usage.output_tokens | 0; } else if (ev.type === 'error') bad = apiErr(0, ev);
      });
    } catch (e) { throw broke(); }
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', off);
    if (use.i || use.o) { addUse(store.use, monthKey(), tier, use.i, use.o); save(); }
  }
  if (bad) throw bad;
  if (stop === 'refusal') throw { code: 'refused', text: 'Claude가 이 말은 다루지 않겠다고 했어요.' };
  if (!text.trim()) throw { code: 'empty', again: true, text: 'Claude가 빈 답을 보냈어요. 다시 해 보세요.' };
  return text;
}
// 키 확인: 붙여 넣은 글이 키 모양인지 보고, 아주 짧게 물어 키·크레딧을 한 번에 확인한다
function keyShape(k) {
  if (/^AIza/.test(k)) return '구글 키예요. Claude 키는 sk-ant-로 시작해요.';
  if (/^sk-ant-admin/.test(k)) return '관리자용 키(sk-ant-admin)는 쓸 수 없어요. 보통 API 키를 만들어 넣어 주세요.';
  if (!/^sk-ant-[\w-]{20,}$/.test(k)) return 'Claude 키는 sk-ant-로 시작해요. 처음부터 끝까지 복사했는지 확인해 주세요.';
  return '';
}
// 확인하고 쓰기 시작한다 → '' 또는 'away'(지금 있는 곳에서는 쓸 수 없음: 간직만 한다). 틀린 키면 까닭을 던지고 아무것도 바꾸지 않는다
async function useKey(k) {
  try { await ask({ system: 'Reply with the single word OK.', user: 'Ready?' }, { tier: 'quick', max: 16, key: k }); } catch (e) { if (!e || e.code !== 'region') throw e; AI.key = k; AI.err = ''; AI.away = Date.now() + AWAY_MS; AI.keep(); return 'away'; }
  AI.key = k; AI.err = ''; AI.away = AI.nap = 0; AI.keep();
  return '';
}
const KEY_ON = 'Claude를 연결했어요. 이제 상대 말에 맞춘 답이 나와요.';
