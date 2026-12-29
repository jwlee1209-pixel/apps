// ───────────────────────── Claude 에게 묻기(번역·답 보기·외국어로 바꾸기) ─────────────────────────
// 내 API 키로 api.anthropic.com 에 바로 묻는다. 키는 이 브라우저에만 둔다
// Claude 를 쓸 수 없는 나라에서 물으면 거절되거나 답이 없다 → 잠시 쉬게 하고(AI.away) 앱 번역기가 맡는다. 돌아가는 길은 만들지 않는다
const KEY_STORE = LANG.dir + '.key', API_URL = 'https://api.anthropic.com/v1/messages';
const AI = {
  key: '', err: '', away: 0, nap: 0,                        // 이때까지는 묻지 않는다: away 지금 있는 곳에서 쓸 수 없음, nap 방금 닿지 않았음
  load() { try { const x = JSON.parse(localStorage.getItem(KEY_STORE) || 'null'); if (x && typeof x === 'object') { this.key = String(x.key || ''); this.err = String(x.err || ''); this.away = +x.away || 0; } } catch (e) { /* 무시 */ } },
  keep() { try { if (this.key) localStorage.setItem(KEY_STORE, JSON.stringify({ key: this.key, err: this.err, away: this.away })); else localStorage.removeItem(KEY_STORE); } catch (e) { /* 무시 */ } },
  // 같은 주소의 다른 통역 앱에 넣어 둔 Claude 키. 단추를 보일 때(첫 화면·설정·옮기지 못한 까닭 옆)와 눌렀을 때만 읽는다
  otherKey() { for (const [k, from] of OTHER_APPS.key) try { const x = JSON.parse(localStorage.getItem(k) || 'null'); if (x && /^sk-ant-/.test(String(x.key || ''))) return { key: String(x.key), from }; } catch (e) { /* 다음 */ } return null; },
};
const AWAY_MS = 3 * 3600000;                                // 한 번 거절되면 세 시간 쉬고 다시 물어본다(귀국했을 수도 있다). 설정에서 바로 다시 해 볼 수도 있다
const aiAway = () => !!AI.key && Date.now() < AI.away;
const aiOn = () => !!AI.key && !AI.err && !aiAway() && Date.now() >= AI.nap && store.settings.way !== 'own' && !(netOff() && koHere() && KIT.ko.st !== 'need');      // 인터넷이 없으면 받아 둔 앱 번역기가 바로 맡는다
function noteAway(e) {
  const own = koHere() && !['need', 'no', ''].includes(KIT.ko.st);
  if (e && e.code === 'region') { AI.away = Date.now() + AWAY_MS; AI.keep(); toast(`지금 있는 곳에서는 Claude를 쓸 수 없어요. ${own ? '앱 번역기로 옮길게요.' : '설정의 ‘듣기’에서 앱 번역기를 받으면 키 없이도 옮겨요.'}`, 6000); } else if (e && ['net', 'slow'].includes(e.code) && own) { AI.nap = Date.now() + 120000; toast('Claude에 닿지 않아 2분 동안 앱 번역기로 옮길게요.', 4000); } else return;
  kitWarm();
}
// 번역 방식: fast 한 번에(가장 빠름, 처음 값), best 번역 먼저 + 답 보기는 더 나은 모델로
const aiMode = () => store.settings.mode || 'fast';
const mainTier = () => (aiMode() === 'best' ? 'default' : 'quick');

// q { system, user } → 답 글. o { tier, max, signal, onText(지금까지 글) }. 안 되면 { code, text 알릴 말, fatal 설정을 고쳐야 함 }
async function ask(q, o) {
  let got = false;
  const run = () => askApi(q, Object.assign({}, o, { onText: t => { got = true; if (o.onText) o.onText(t); } }));
  try { return await run(); } catch (e) {
    noteAway(e);
    if (!e || !e.again || got) throw e;
    await new Promise(r => setTimeout(r, 700));   // 잠깐 막힌 것이면 한 번만 더
    if (o.signal && o.signal.aborted) throw { code: 'cancelled', text: '' };
    return run();
  }
}
function apiErr(status, j, wait) {
  const e = (j && j.error) || {}, type = String(e.type || ''), msg = String(e.message || '');
  if (status === 401 || type === 'authentication_error') return { code: 'key', fatal: true, text: 'Claude 키가 올바르지 않아요. 설정에서 키를 다시 넣어 주세요.' };
  if (status === 402 || type === 'billing_error' || /credit balance/i.test(msg)) return { code: 'credit', fatal: true, text: 'Claude API 크레딧이 없어요. Claude Console의 결제(Billing)에서 채운 뒤 설정에서 ‘확인’을 눌러 주세요.' };
  if (/usage limit|spend(ing)? limit/i.test(msg)) return { code: 'limit', fatal: true, text: 'Claude Console에 정해 둔 사용 한도에 닿았어요. 한도를 바꾸거나 다음 달에 쓸 수 있어요.' };
  if (status === 400 && /workspace/i.test(msg)) return { code: 'denied', fatal: true, text: '키를 만들 때 Scope(쓸 곳)를 워크스페이스 하나로 골라야 해요. 새 키를 만들어 넣어 주세요.' };
  if (status === 403 && (type === 'forbidden' || /request not allowed|unsupported.*(?:country|region)|not available in your/i.test(msg) || !type)) return { code: 'region', text: '지금 있는 곳에서는 Claude를 쓸 수 없어요.' };
  if (status === 403 || type === 'permission_error') return { code: 'denied', fatal: true, text: '이 키로는 쓸 수 없게 되어 있어요(권한 없음). Claude Console에서 키를 확인해 주세요.' };
  if (status === 404 || type === 'not_found_error') return { code: 'model', text: '이 키로는 고른 번역 방식을 쓸 수 없어요. 설정의 ‘번역과 답 보기’에서 ‘빠르게’를 골라 보세요.' };
  if (status === 429 || type === 'rate_limit_error') { const s = clamp(Math.ceil(+wait || 0), 0, 300); return { code: 'rate', wait: s || 8, text: `요청이 몰렸어요. ${s ? s + '초' : '조금'} 뒤 다시 해 주세요.` }; }
  if (status >= 500 || type === 'overloaded_error' || type === 'api_error') return { code: 'busy', again: true, text: 'Claude가 잠시 답하지 않아요. 다시 해 보세요.' };
  return { code: 'http' + status, text: `Claude가 요청을 받지 않았어요(${status}).` };
}
// 답이 오는 대로 읽기(서버가 보내는 사건: ‘data: {…}’ 줄)
async function readSse(res, onEvent) {
  const eat = block => { const d = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join(''); const j = d && tryJson(d); if (j) onEvent(j); };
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
  const body = { model: MODELS[tier].id, max_tokens: o.max || 1500, stream: true, system: q.system + (tier === 'default' ? RULE_FAST : ''), messages: [{ role: 'user', content: q.user }] };
  if (tier === 'default') body.output_config = { effort: 'low' }; else body.thinking = { type: 'disabled' };
  if (signal && signal.aborted) throw { code: 'cancelled', text: '' };
  const ctl = new AbortController(), off = () => ctl.abort();
  if (signal) signal.addEventListener('abort', off, { once: true });
  let slow = false, timer = 0;
  const wait = ms => { clearTimeout(timer); timer = setTimeout(() => { slow = true; ctl.abort(); }, ms); };
  const broke = () => (signal && signal.aborted ? { code: 'cancelled', text: '' } : slow ? { code: 'slow', text: '답이 너무 늦어 멈췄어요. 다시 해 보세요.' } : { code: 'net', again: true, text: '인터넷이 끊겼거나 Claude에 닿지 않아요. 연결을 확인해 주세요.' });
  const use = { i: 0, o: 0 };
  let text = '', stop = '', bad = null, res;
  try {
    wait(koHere() && !['need', 'no', ''].includes(KIT.ko.st) ? 9000 : 20000);      // 받아 둔 앱 번역기가 있으면 오래 매달리지 않는다
    try {
      res = await fetch(API_URL, { method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl.signal, body: JSON.stringify(body),
        headers: { 'content-type': 'application/json', 'x-api-key': o.key || AI.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } });
    } catch (e) { throw broke(); }
    if (!res.ok) { let j = null; try { j = await res.json(); } catch (e) { j = null; } throw apiErr(res.status, j, res.headers.get('retry-after')); }
    try {
      await readSse(res, ev => {
        wait(20000);
        if (ev.type === 'message_start') { const u = (ev.message && ev.message.usage) || {}; use.i = (u.input_tokens | 0) + (u.cache_read_input_tokens | 0) + (u.cache_creation_input_tokens | 0); use.o = u.output_tokens | 0; }
        else if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') { text += ev.delta.text; if (o.onText && !(signal && signal.aborted)) o.onText(text); }
        else if (ev.type === 'message_delta') { if (ev.delta && ev.delta.stop_reason) stop = ev.delta.stop_reason; if (ev.usage) use.o = ev.usage.output_tokens | 0; }
        else if (ev.type === 'error') bad = apiErr(0, ev);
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
// 설정에서 키 확인: 붙여 넣은 글이 키 모양인지 보고, 아주 짧게 물어 키·크레딧을 한 번에 확인한다
function keyShape(k) {
  if (/^AIza/.test(k)) return '구글 키예요. 구글 키는 설정의 ‘외국어 목소리’에 넣어 주세요. Claude 키는 sk-ant-로 시작해요.';
  if (/^sk-ant-admin/.test(k)) return '관리자용 키(sk-ant-admin)는 쓸 수 없어요. 보통 API 키를 만들어 넣어 주세요.';
  if (!/^sk-ant-[\w-]{20,}$/.test(k)) return 'Claude 키는 sk-ant-로 시작해요. 처음부터 끝까지 복사했는지 확인해 주세요.';
  return '';
}
const checkAiKey = key => ask({ system: 'Reply with the single word OK.', user: 'Ready?' }, { tier: 'quick', max: 16, key });
// 확인하고 쓰기 시작한다 → '' 또는 'away'(키는 맞을지 모르나 지금 있는 곳에서는 쓸 수 없음: 간직만 한다). 틀린 키면 까닭을 던지고 아무것도 바꾸지 않는다
async function useKey(k) {
  try { await checkAiKey(k); } catch (e) { if (!e || e.code !== 'region') throw e; AI.key = k; AI.err = ''; AI.keep(); return 'away'; }
  AI.key = k; AI.err = ''; AI.away = AI.nap = 0; AI.keep(); T.err = null; kitDrop('ko');
  return '';
}
