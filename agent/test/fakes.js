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

const until = async (fn, ms = 15000, what = '조건') => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = await fn(); if (v) return v; await new Promise(r => setTimeout(r, 50)); }
  throw new Error(what + ' 기다리다 시간 초과');
};

module.exports = { fakeTelegram, fakeClaude, until };
