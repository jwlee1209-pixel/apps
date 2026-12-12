'use strict';
// 가짜 텔레그램·Claude 서버(시험용)
const { serve } = require('./helpers');

async function fakeTelegram() {
  const updates = [], sent = [], waiting = [];
  let uid = 1, mid = 100;
  const push = u => { updates.push({ update_id: uid++, ...u }); while (waiting.length) waiting.shift()(); };
  const parseBody = async req => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const buf = Buffer.concat(chunks);
    const ct = req.headers['content-type'] || '';
    if (ct.includes('application/json')) return JSON.parse(buf.toString() || '{}');
    if (ct.includes('multipart/form-data')) {
      const r = new Request('http://x/', { method: 'POST', headers: { 'content-type': ct }, body: buf });
      const fd = await r.formData();
      const o = {};
      for (const [k, v] of fd) o[k] = typeof v === 'string' ? v : { name: v.name, size: v.size };
      return o;
    }
    return {};
  };
  const files = {};
  const s = await serve(async (req, res) => {
    const fm = req.url.match(/^\/file\/botTESTTOKEN\/(.+)$/);
    if (fm) { const b = files[decodeURIComponent(fm[1])]; res.writeHead(b ? 200 : 404); return res.end(b || ''); }
    const m = req.url.match(/^\/bot([^/]+)\/(\w+)/);
    const send = (j) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
    if (!m) { res.writeHead(404); return res.end(); }
    if (m[1] !== 'TESTTOKEN') return send({ ok: false, error_code: 401, description: 'Unauthorized' });
    const body = await parseBody(req);
    const method = m[2];
    if (method === 'getFile') { const k = 'docs/' + body.file_id; return send(files[k] ? { ok: true, result: { file_id: body.file_id, file_path: k, file_size: files[k].length } } : { ok: false, error_code: 400, description: 'file not found' }); }
    if (method === 'getMe') return send({ ok: true, result: { id: 1, is_bot: true, username: 'gilnavi_test_bot', first_name: '길잡이' } });
    if (method === 'getUpdates') {
      const take = () => { const off = body.offset || 0; return updates.filter(u => u.update_id >= off); };
      if (!take().length) await new Promise(r => { waiting.push(r); setTimeout(r, 800); });
      return send({ ok: true, result: take() });
    }
    const rec = { method, ...body, message_id: ++mid };
    sent.push(rec);
    if (method === 'sendMessage' && /<b>[^<]*$|<[^>]*$/.test(body.text || '')) return send({ ok: false, error_code: 400, description: "Bad Request: can't parse entities" });
    return send({ ok: true, result: method.startsWith('send') ? { message_id: mid, chat: { id: +body.chat_id } } : true });
  });
  const msg = (chatId, text, extra = {}) => push({ message: { message_id: uid + 1000, chat: { id: chatId, type: 'private' }, from: { id: chatId, first_name: '길동' }, text, ...extra } });
  const press = (chatId, data, messageId) => push({ callback_query: { id: 'cb' + uid, data, from: { id: chatId }, message: { message_id: messageId, chat: { id: chatId } } } });
  return { ...s, sent, msg, press, push, files };
}

async function fakeClaude() {
  const script = [], calls = [];
  const s = await serve(async (req, res) => {
    let b = '';
    for await (const c of req) b += c;
    const body = JSON.parse(b);
    calls.push({ body, headers: req.headers });
    const step = script.shift();
    const out = step ? step(body) : { status: 500, json: { type: 'error', error: { type: 'api_error', message: 'no script' } } };
    res.writeHead(out.status || 200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(out.json || out));
  });
  const reply = (text, extra = {}) => () => ({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', content: [{ type: 'text', text, ...extra }], usage: { input_tokens: 1000, output_tokens: 100 } });
  const tool = (name, input, text = '') => () => ({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'tool_use',
    content: [...(text ? [{ type: 'text', text }] : []), { type: 'tool_use', id: 'tu_' + Math.random().toString(36).slice(2, 8), name, input }], usage: { input_tokens: 2000, output_tokens: 50, cache_read_input_tokens: 500 } });
  return { ...s, script, calls, reply, tool };
}

// 가짜 ElevenLabs(음성 에이전트·전화번호·발신·통화 결과) + Twilio 통화 끊기
async function fakeEleven() {
  const st = { reqs: [], agents: {}, numbers: [], calls: [], convs: {}, hangups: [], script: [], outboundFail: '', nextAgent: 1, nextNum: 1, nextConv: 1 };
  const s = await serve(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    let raw = '';
    for await (const c of req) raw += c;
    const ct = req.headers['content-type'] || '';
    const body = !raw ? {} : ct.includes('json') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw));
    st.reqs.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), body, key: req.headers['xi-api-key'] });
    const send = (code, j) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
    const m = re => u.pathname.match(re);
    let x;
    if (u.pathname.startsWith('/2010-04-01/')) { st.hangups.push({ path: u.pathname, body, auth: req.headers.authorization }); return send(200, { status: 'completed' }); }
    if (req.headers['xi-api-key'] !== 'el-key') return send(401, { detail: { status: 'invalid_api_key', message: 'Invalid API key' } });
    if (req.method === 'GET' && u.pathname === '/v1/user/subscription') return send(200, { tier: 'starter', character_count: 1000, character_limit: 30000 });
    if (req.method === 'GET' && u.pathname === '/v1/shared-voices') return send(200, { has_more: false, voices: [
      { public_owner_id: 'own_old', voice_id: 'v_old', name: '할아버지', language: 'ko', age: 'old', descriptive: 'deep', free_users_allowed: true, live_moderation_enabled: false },
      { public_owner_id: 'own_1', voice_id: 'v_1', name: '지은', language: 'ko', age: 'young', descriptive: 'calm', free_users_allowed: true, live_moderation_enabled: false },
    ] });
    if (req.method === 'POST' && m(/^\/v1\/voices\/add\/own_1\/v_1$/)) return send(200, { voice_id: 'vc_added' });
    const fullRejected = () => st.rejectFullAgent && body.platform_settings && body.platform_settings.data_collection;
    if (req.method === 'POST' && u.pathname === '/v1/convai/agents/create') {
      if (fullRejected()) return send(422, { detail: [{ loc: ['body', 'platform_settings', 'data_collection'], msg: 'not available on this plan' }] });
      const id = 'agent_' + st.nextAgent++; st.agents[id] = body; return send(200, { agent_id: id });
    }
    if ((x = m(/^\/v1\/convai\/agents\/([^/]+)$/))) {
      if (!st.agents[x[1]]) return send(404, { detail: { message: 'agent not found' } });
      if (req.method === 'PATCH' && fullRejected()) return send(422, { detail: [{ loc: ['body', 'platform_settings', 'data_collection'], msg: 'not available on this plan' }] });
      if (req.method === 'PATCH') st.agents[x[1]] = body;
      return send(200, { agent_id: x[1], ...st.agents[x[1]] });
    }
    if (u.pathname === '/v1/convai/phone-numbers') {
      if (req.method === 'GET') return send(200, st.numbers.map(n => ({ phone_number_id: n.phone_number_id, phone_number: n.phone_number, provider: n.provider, label: n.label })));
      const id = 'pn_' + st.nextNum++;
      st.numbers.push({ phone_number_id: id, phone_number: body.phone_number, provider: body.provider, label: body.label, body });
      return send(200, { phone_number_id: id });
    }
    if ((x = m(/^\/v1\/convai\/phone-numbers\/([^/]+)$/))) {
      const n = st.numbers.find(y => y.phone_number_id === x[1]);
      if (!n) return send(404, { detail: 'not found' });
      if (req.method === 'DELETE') st.numbers = st.numbers.filter(y => y !== n);
      if (req.method === 'PATCH') Object.assign(n.body, body);
      return send(200, { phone_number_id: n.phone_number_id, phone_number: n.phone_number, provider: n.provider });
    }
    if (req.method === 'POST' && (u.pathname === '/v1/convai/twilio/outbound-call' || u.pathname === '/v1/convai/sip-trunk/outbound-call')) {
      st.calls.push({ path: u.pathname, ...body });
      const ov = body.conversation_initiation_client_data && body.conversation_initiation_client_data.conversation_config_override;
      if (st.overrideFail && ov && ov.conversation) { st.overrideFail = false; return send(400, { detail: { status: 'override_not_allowed', message: 'Override for field conversation.max_duration_seconds is not allowed by config.' } }); }
      if (st.outboundFail) { const msg = st.outboundFail; st.outboundFail = ''; return send(200, { success: false, message: msg }); }
      const id = 'conv_' + st.nextConv++;
      st.convs[id] = st.script.length ? st.script.shift() : [{ status: 'in-progress' }];
      return send(200, { success: true, message: 'ok', conversation_id: id, callSid: 'CA_' + id });
    }
    if (req.method === 'GET' && (x = m(/^\/v1\/convai\/conversations\/([^/]+)$/))) {
      const seq = st.convs[x[1]];
      if (!seq) return send(404, { detail: 'not found' });
      const cur = seq.length > 1 ? seq.shift() : seq[0];
      return send(200, { conversation_id: x[1], agent_id: 'agent_1', transcript: [], metadata: { start_time_unix_secs: 0, call_duration_secs: 0 }, ...cur });
    }
    send(404, { detail: `not found: ${req.method} ${u.pathname}` });
  });
  // 끝난 통화(분석까지 끝남) 모양
  const done = ({ outcome = '완료', confirmed = '', offered = '', followup = '', refused = false, summary = '', lines = [], duration = 95 } = {}) => ({
    status: 'done', metadata: { start_time_unix_secs: 1, call_duration_secs: duration, termination_reason: 'end_call tool was called' },
    transcript: lines.map(([role, message, t]) => ({ role, message, time_in_call_secs: t })),
    analysis: { call_successful: outcome === '완료' ? 'success' : 'failure', transcript_summary: summary, data_collection_results: {
      outcome: { data_collection_id: 'outcome', value: outcome, rationale: '' }, confirmed: { data_collection_id: 'confirmed', value: confirmed, rationale: '' },
      offered: { data_collection_id: 'offered', value: offered, rationale: '' }, followup: { data_collection_id: 'followup', value: followup, rationale: '' },
      refused_ai: { data_collection_id: 'refused_ai', value: refused, rationale: '' } } },
  });
  return { ...s, st, done };
}

const until = async (fn, ms = 15000, what = '조건') => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 50)); }
  throw new Error(what + ' 기다리다 시간 초과');
};

module.exports = { fakeTelegram, fakeClaude, fakeEleven, until };
