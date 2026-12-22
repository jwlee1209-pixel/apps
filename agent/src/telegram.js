'use strict';
// 텔레그램 봇 API(긴 폴링). 글은 HTML 로 보내고, 형식 오류가 나면 일반 글로 다시 보낸다.
const config = require('./config');
const { sleep } = require('./core');

const base = () => (config.get().endpoints || {}).telegram || process.env.GILNAVI_TELEGRAM_URL || 'https://api.telegram.org';

class Telegram {
  constructor(token) { this.token = token; }
  url(method) { return `${base()}/bot${this.token}/${method}`; }
  async call(method, params = {}, { timeoutMs = 30000, signal } = {}) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    const onAbort = () => ctl.abort();
    if (signal) signal.addEventListener('abort', onAbort);
    try {
      const isForm = params instanceof FormData;
      const res = await fetch(this.url(method), {
        method: 'POST', signal: ctl.signal,
        headers: isForm ? undefined : { 'content-type': 'application/json' },
        body: isForm ? params : JSON.stringify(params),
      });
      const j = await res.json().catch(() => ({ ok: false, description: 'HTTP ' + res.status }));
      if (!j.ok) { const e = new Error(j.description || 'telegram error'); e.code = j.error_code; e.params = j.parameters; throw e; }
      return j.result;
    } finally {
      clearTimeout(t);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }
  getMe() { return this.call('getMe'); }
  getUpdates(offset, timeout = 50, signal) {
    return this.call('getUpdates', { offset, timeout, allowed_updates: ['message', 'callback_query'] }, { timeoutMs: (timeout + 15) * 1000, signal });
  }
  async sendText(chatId, text, extra = {}) {
    let last;
    for (const part of splitText(text)) {
      try {
        last = await this.call('sendMessage', { chat_id: chatId, text: toHtml(part), parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...extra });
      } catch (e) {
        if (e.code === 400 && /parse|entit|tag/i.test(e.message)) last = await this.call('sendMessage', { chat_id: chatId, text: part, link_preview_options: { is_disabled: true }, ...extra });
        else if (e.code === 429 && e.params && e.params.retry_after) { await sleep(e.params.retry_after * 1000); last = await this.call('sendMessage', { chat_id: chatId, text: part, ...extra }); }
        else throw e;
      }
    }
    return last;
  }
  sendPlain(chatId, text, extra = {}) { return this.call('sendMessage', { chat_id: chatId, text: String(text).slice(0, 4000), ...extra }); }
  sendPhoto(chatId, buf, caption = '', extra = {}) {
    const f = new FormData();
    f.append('chat_id', String(chatId));
    if (caption) f.append('caption', caption.slice(0, 1000));
    for (const [k, v] of Object.entries(extra)) f.append(k, typeof v === 'string' ? v : JSON.stringify(v));
    f.append('photo', new Blob([buf], { type: 'image/jpeg' }), 'screen.jpg');
    return this.call('sendPhoto', f, { timeoutMs: 60000 });
  }
  sendDocument(chatId, buf, filename, caption = '') {
    const f = new FormData();
    f.append('chat_id', String(chatId));
    if (caption) f.append('caption', caption.slice(0, 1000));
    f.append('document', new Blob([buf]), filename);
    return this.call('sendDocument', f, { timeoutMs: 120000 });
  }
  // 사진 여러 장(주소)을 한 묶음으로. 텔레그램 서버가 주소에서 직접 받아 간다.
  sendPhotoUrls(chatId, items) {
    const media = items.slice(0, 10).map(x => ({ type: 'photo', media: x.url, caption: String(x.caption || '').slice(0, 1000) }));
    if (!media.length) return Promise.resolve(null);
    return this.call('sendMediaGroup', { chat_id: chatId, media }, { timeoutMs: 60000 });
  }
  typing(chatId) { return this.call('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {}); }
  answer(id, text) { return this.call('answerCallbackQuery', { callback_query_id: id, text: text || '' }).catch(() => {}); }
  // 보낸 글 고치기(진행 상황 한 줄씩 갱신). 같은 글이거나 못 고쳐도 일은 계속한다
  editText(chatId, messageId, text) {
    return this.call('editMessageText', { chat_id: chatId, message_id: messageId, text: String(text).slice(0, 4000), link_preview_options: { is_disabled: true } }).catch(() => {});
  }
  editMarkup(chatId, messageId, markup) {
    return this.call('editMessageReplyMarkup', { chat_id: chatId, message_id: messageId, reply_markup: markup || { inline_keyboard: [] } }).catch(() => {});
  }
  async download(fileId, maxBytes = 20 * 1024 * 1024) {
    const f = await this.call('getFile', { file_id: fileId });
    if (f.file_size && f.file_size > maxBytes) throw new Error('파일이 너무 큽니다');
    const res = await fetch(`${base()}/file/bot${this.token}/${f.file_path}`);
    if (!res.ok) throw new Error('파일 받기 실패 ' + res.status);
    return { buf: Buffer.from(await res.arrayBuffer()), path: f.file_path };
  }
}

// 4096자 제한에 맞춰 문단 단위로 나누기
function splitText(text, max = 3800) {
  const s = String(text || '').trim() || '(빈 답)';
  if (s.length <= max) return [s];
  const out = [];
  let rest = s;
  while (rest.length > max) {
    let cut = rest.lastIndexOf('\n\n', max);
    if (cut < max * 0.5) cut = rest.lastIndexOf('\n', max);
    if (cut < max * 0.5) cut = max;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

// Claude 의 간단한 마크다운 → 텔레그램 HTML
function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function toHtml(md) {
  const blocks = [];
  let s = String(md).replace(/```[a-z]*\n?([\s\S]*?)```/g, (_, c) => { blocks.push(`<pre>${esc(c.trim())}</pre>`); return `\u0000${blocks.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[\s(])__([^_\n]+)__(?=[\s).,!?]|$)/g, '$1<b>$2</b>');
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, t, u) => `<a href="${u.replace(/"/g, '&quot;')}">${t}</a>`);
  s = s.replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>');
  s = s.replace(/^(\s*)[-*]\s+/gm, '$1• ');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[+i]);
  return s;
}

module.exports = { Telegram, splitText, toHtml };
