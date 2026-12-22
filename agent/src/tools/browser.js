'use strict';
// 비서용 크롬(또는 엣지)을 CDP 로 움직인다. 사용자 기본 크롬과 따로인 전용 프로필을 쓴다.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { IS_WIN, dataPath, sleep, log, clip, note } = require('../core');
const config = require('../config');
const safety = require('../safety');

const PROFILE = () => dataPath('chrome-profile');
let conn = null;
let page = null; // { targetId, sessionId }
let popup = null;
let dialog = null;
let approver = async () => false;
let lastTrain = 0;
let trainCount = 0;

function setApprover(fn) { approver = fn; }
function newTask() { trainCount = 0; }

function findBrowser() {
  const c = config.get().browser.path || process.env.GILNAVI_BROWSER;
  if (c && fs.existsSync(c)) return c;
  const list = [];
  if (IS_WIN) {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const la = process.env.LOCALAPPDATA || '';
    list.push(`${pf}\\Google\\Chrome\\Application\\chrome.exe`, `${pf86}\\Google\\Chrome\\Application\\chrome.exe`,
      `${la}\\Google\\Chrome\\Application\\chrome.exe`, `${pf86}\\Microsoft\\Edge\\Application\\msedge.exe`, `${pf}\\Microsoft\\Edge\\Application\\msedge.exe`);
  } else list.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser');
  return list.find(p => p && fs.existsSync(p)) || null;
}

class Conn {
  static open(url) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const t = setTimeout(() => reject(new Error('브라우저 연결 시간 초과')), 10000);
      ws.addEventListener('open', () => { clearTimeout(t); resolve(new Conn(ws)); });
      ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('브라우저에 연결하지 못했습니다')); });
    });
  }
  constructor(ws) {
    this.ws = ws; this.n = 0; this.pending = new Map(); this.handlers = new Set(); this.closed = false;
    ws.addEventListener('message', ev => {
      let m;
      try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')); } catch { return; }
      if (m.id) {
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id); clearTimeout(p.t);
        if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result);
      } else for (const h of this.handlers) { try { h(m); } catch (e) { log('CDP 이벤트 처리 오류', e); } }
    });
    ws.addEventListener('close', () => {
      this.closed = true;
      for (const p of this.pending.values()) { clearTimeout(p.t); p.reject(new Error('브라우저 연결이 끊어졌습니다')); }
      this.pending.clear();
    });
  }
  send(method, params = {}, sessionId, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error('브라우저 연결이 끊어졌습니다'));
    const id = ++this.n;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => { this.pending.delete(id); reject(new Error(`브라우저 응답 시간 초과(${method})`)); }, timeout);
      this.pending.set(id, { resolve, reject, t });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }
  close() { try { this.ws.close(); } catch {} }
}

async function wsFromProfile() {
  let port;
  try { port = +fs.readFileSync(path.join(PROFILE(), 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { return null; }
  if (!port) return null;
  try {
    const r = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(2500) });
    return (await r.json()).webSocketDebuggerUrl || null;
  } catch { return null; }
}

async function launch() {
  const exe = findBrowser();
  if (!exe) throw new Error('크롬이나 엣지를 찾지 못했습니다. 설정 화면에서 브라우저 위치를 넣어 주세요.');
  fs.mkdirSync(PROFILE(), { recursive: true });
  try { fs.unlinkSync(path.join(PROFILE(), 'DevToolsActivePort')); } catch {}
  const extra = (process.env.GILNAVI_BROWSER_ARGS || '').split('|').filter(Boolean);
  const args = [`--user-data-dir=${PROFILE()}`, '--remote-debugging-port=0', '--no-first-run', '--no-default-browser-check',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--lang=ko-KR', ...extra, 'about:blank'];
  const child = spawn(exe, args, { detached: true, stdio: 'ignore' });
  child.on('error', e => log('브라우저 실행 오류', e));
  child.unref();
  for (let i = 0; i < 80; i++) {
    await sleep(250);
    const ws = await wsFromProfile();
    if (ws) return ws;
  }
  throw new Error('브라우저를 띄우지 못했습니다');
}

function onEvent(m) {
  const p = m.params || {};
  if (m.method === 'Target.targetCreated' && p.targetInfo && p.targetInfo.type === 'page' && page && p.targetInfo.openerId === page.targetId) popup = p.targetInfo.targetId;
  else if (m.method === 'Target.targetDestroyed' && page && p.targetId === page.targetId) page = null;
  else if (m.method === 'Page.javascriptDialogOpening' && page && m.sessionId === page.sessionId) dialog = p;
  else if (m.method === 'Page.javascriptDialogClosed' && page && m.sessionId === page.sessionId) dialog = null;
}

async function attach(targetId) {
  const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
  page = { targetId, sessionId };
  dialog = null;
  await conn.send('Page.enable', {}, sessionId);
  await conn.send('Page.bringToFront', {}, sessionId).catch(() => {});
}

async function ensure() {
  if (conn && !conn.closed && page) {
    if (dialog) return;
    try { await conn.send('Runtime.evaluate', { expression: '1', returnByValue: true }, page.sessionId, 5000); return; } catch { page = null; }
  }
  if (!conn || conn.closed) {
    let ws = await wsFromProfile();
    if (!ws) ws = await launch();
    conn = await Conn.open(ws);
    conn.handlers.add(onEvent);
    await conn.send('Target.setDiscoverTargets', { discover: true });
  }
  if (!page) {
    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    await attach(targetId);
  }
}

const S = (method, params, timeout) => conn.send(method, params, page.sessionId, timeout);
async function evaluate(expression, timeout = 10000) {
  const r = await S('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeout);
  if (r.exceptionDetails) throw new Error('페이지 스크립트 오류: ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text || '').slice(0, 200));
  return r.result ? r.result.value : undefined;
}

// 대화상자(confirm 등)가 뜨면 입력 명령이 대화상자가 닫힐 때까지 돌아오지 않는다 → 대화상자가 뜨면 기다리지 않는다
async function orDialog(promise, max = 30000) {
  promise.catch(() => {});
  const end = Date.now() + max;
  let done = false, err = null;
  promise.then(() => { done = true; }, e => { done = true; err = e; });
  while (!done && !dialog && Date.now() < end) await sleep(50);
  if (err && !dialog) throw err;
}

async function settle(max = 15000) {
  await sleep(600);
  const end = Date.now() + max;
  while (Date.now() < end && !dialog) {
    try { if ((await evaluate('document.readyState', 3000)) === 'complete') break; } catch {}
    await sleep(300);
  }
  if (!dialog) await sleep(400);
  if (popup) {
    const id = popup; popup = null;
    try { await attach(id); await settle(max); } catch (e) { log('새 탭 따라가기 실패', e.message); }
  }
}

async function currentUrl() {
  const { entries, currentIndex } = await S('Page.getNavigationHistory');
  return (entries[currentIndex] || {}).url || '';
}
function hostOf(u) { try { return new URL(u).hostname; } catch { return ''; } }

async function trainPace(host) {
  if (!safety.isTrainHost(host)) return;
  if (++trainCount > 20) throw new Error('기차표 사이트는 한 번에 20번까지만 조작합니다(매크로로 보이지 않게). 주인에게 지금까지 결과를 알려 주세요.');
  const wait = lastTrain + 4000 - Date.now();
  if (wait > 0) await sleep(wait);
  lastTrain = Date.now();
}

// 화면의 누를 수 있는 것들에 번호를 붙이고 목록과 글을 돌려준다
const SNAP = `(() => {
  const MAX = 150, vh = innerHeight, vw = innerWidth;
  document.querySelectorAll('[data-gn]').forEach(e => e.removeAttribute('data-gn'));
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=tab],[role=option],[role=checkbox],[role=radio],[role=menuitem],[role=combobox],[role=switch],[onclick],[contenteditable=""],[contenteditable=true],summary,label[for]';
  const seen = new Set(), cand = [];
  const walk = (doc, ox, oy) => {
    for (const el of doc.querySelectorAll(sel)) {
      if (seen.has(el)) continue; seen.add(el);
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const cs = doc.defaultView.getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity === 0) continue;
      const top = r.top + oy;
      const dist = top < 0 ? -top : top > vh ? top - vh : 0;
      if (dist > vh * 1.5) continue;
      cand.push({ el, dist, top, left: r.left + ox });
    }
    for (const f of doc.querySelectorAll('iframe')) {
      try { const d = f.contentDocument; if (d) { const fr = f.getBoundingClientRect(); walk(d, ox + fr.left, oy + fr.top); } } catch {}
    }
  };
  walk(document, 0, 0);
  cand.sort((a, b) => a.dist - b.dist || a.top - b.top || a.left - b.left);
  const pick = cand.slice(0, MAX).sort((a, b) => a.top - b.top || a.left - b.left);
  const clean = s => String(s || '').replace(/\\s+/g, ' ').trim();
  const out = [];
  pick.forEach((c, i) => {
    const el = c.el, id = i + 1, tag = el.tagName.toLowerCase(), type = (el.getAttribute('type') || '').toLowerCase();
    el.setAttribute('data-gn', id);
    const lab = el.labels && el.labels[0] ? clean(el.labels[0].innerText) : '';
    const name = clean(el.getAttribute('aria-label') || lab || (tag === 'input' || tag === 'textarea' ? el.placeholder : el.innerText) || el.title || el.alt || el.value).slice(0, 70);
    let line;
    if (tag === 'a') { let h = el.getAttribute('href') || ''; if (h.startsWith('javascript')) h = ''; line = '링크 "' + name + '"' + (h ? ' → ' + h.slice(0, 80) : ''); }
    else if (tag === 'select') { const o = el.options[el.selectedIndex]; line = '선택칸 "' + name + '" 현재=' + (o ? clean(o.text) : '') + ' 보기: ' + [...el.options].slice(0, 12).map(o => clean(o.text)).join('/'); }
    else if (tag === 'textarea' || el.isContentEditable) line = '글상자 "' + name + '"' + (el.value ? ' 값="' + clean(el.value).slice(0, 40) + '"' : '');
    else if (tag === 'input' && (type === 'checkbox' || type === 'radio')) line = (type === 'checkbox' ? '체크칸' : '고르기') + (el.checked ? '(✔)' : '( )') + ' "' + name + '"';
    else if (tag === 'input' && !['button', 'submit', 'reset', 'image'].includes(type)) line = '입력칸(' + (type || 'text') + ') "' + name + '"' + (el.value && type !== 'password' ? ' 값="' + clean(el.value).slice(0, 40) + '"' : '') + (el.disabled ? ' (막힘)' : '');
    else line = '버튼 "' + name + '"' + (el.disabled || el.getAttribute('aria-disabled') === 'true' ? ' (막힘)' : '');
    if (c.dist > 0) line += c.top < 0 ? ' ↑' : ' ↓';
    out.push('[' + id + '] ' + line);
  });
  const text = document.body ? document.body.innerText.replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n+/g, '\\n') : '';
  const xo = [...document.querySelectorAll('iframe')].filter(f => { try { return !f.contentDocument; } catch { return true; } }).length;
  return { url: location.href, title: document.title, items: out, text, len: text.length, xo,
    y: Math.round(scrollY), h: document.documentElement.scrollHeight, vh };
})()`;

async function snapshot(textChars = 3500) {
  await ensure();
  if (dialog) return dialogText();
  const s = await evaluate(SNAP, 15000);
  const pos = s.h > s.vh ? ` · 화면 위치 ${Math.round((s.y / Math.max(1, s.h - s.vh)) * 100)}%` : '';
  return [`페이지: ${s.title || '(제목 없음)'}\n주소: ${s.url}${pos}`,
    `누를 수 있는 것(↑↓는 화면 밖):\n${s.items.join('\n') || '(없음)'}`,
    `페이지 글(앞 ${Math.min(textChars, s.len)}자 / 전체 ${s.len}자${s.len > textChars ? ' — 더 보려면 browser_read' : ''}):\n${s.text.slice(0, textChars)}`,
    s.xo ? `(다른 사이트 틀 ${s.xo}개는 읽지 못함)` : ''].filter(Boolean).join('\n\n');
}
function dialogText() {
  return `페이지가 대화상자를 띄웠습니다(${dialog.type}): "${clip(dialog.message, 300)}"\nbrowser_dialog 로 확인/취소를 고르세요.`;
}

async function screenshot(quality = 70) {
  await ensure();
  if (dialog) throw new Error('대화상자가 떠 있어 화면을 찍을 수 없습니다. ' + dialogText());
  const r = await S('Page.captureScreenshot', { format: 'jpeg', quality }, 20000);
  return Buffer.from(r.data, 'base64');
}
async function highlight(id, on) {
  await evaluate(`(() => { const el = document.querySelector('[data-gn="${+id}"]'); if (el) el.style.outline = ${on ? "'4px solid #e11d48'" : "''"}; })()`).catch(() => {});
}

async function open(url) {
  const u = await safety.checkPublicUrl(url);
  await ensure();
  if (dialog) await S('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
  await trainPace(u.hostname);
  const r = await S('Page.navigate', { url: u.href }, 30000);
  if (r.errorText) throw new Error('페이지를 열지 못했습니다: ' + r.errorText);
  await settle();
  return snapshot();
}

async function elementInfo(id) {
  return evaluate(`(() => {
    const el = document.querySelector('[data-gn="${+id}"]');
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    let r = el.getBoundingClientRect(), ox = 0, oy = 0, w = el.ownerDocument.defaultView;
    while (w && w !== window && w.frameElement) { const fr = w.frameElement.getBoundingClientRect(); ox += fr.left; oy += fr.top; w = w.parent; }
    const lab = el.labels && el.labels[0] ? el.labels[0].innerText : '';
    const text = String(el.innerText || el.value || el.getAttribute('aria-label') || el.title || el.alt || lab || '').replace(/\\s+/g, ' ').trim().slice(0, 80);
    const f = el.form;
    const sub = f ? [...f.querySelectorAll('button,input[type=submit]')].map(b => String(b.innerText || b.value || '').trim()).filter(Boolean).slice(0, 5) : [];
    return { x: r.left + ox + r.width / 2, y: r.top + oy + r.height / 2, text, tag: el.tagName, type: el.type || '', href: el.href || '',
      name: el.name || '', id: el.id || '', placeholder: el.placeholder || '', autocomplete: el.autocomplete || '',
      aria: el.getAttribute('aria-label') || '', title: el.title || '', label: String(lab).slice(0, 60), sub };
  })()`);
}

async function askClick(text, host, id) {
  let photo = null;
  try { await highlight(id, true); photo = await screenshot(); } catch {}
  await highlight(id, false);
  return approver({ title: `‘${text}’ 버튼을 누를까요?`, detail: `사이트: ${host}\n되돌리기 어려운 단계(결제·예약 확정·신청·전송 등)일 수 있어 여쭤봅니다.`, photo });
}

async function click(id) {
  await ensure();
  if (dialog) return dialogText();
  const info = await elementInfo(id);
  if (!info) throw new Error(`[${id}] 번 요소가 없습니다. browser_snapshot 으로 다시 보세요.`);
  const host = hostOf(await currentUrl());
  if (safety.isTrainHost(host) && safety.trainClickBlocked(info.text)) {
    note('막음', `기차표 사이트 ‘${info.text}’ 누르기`);
    throw new Error(`기차표 사이트(${host})에서 ‘${info.text}’는 누르지 않습니다. 조회 결과만 알려 드리고 예매는 주인이 코레일톡·SRT 앱에서 직접 하도록 안내하세요.`);
  }
  if (safety.isFinalAction(info.text) || (info.type === 'submit' && safety.isFinalAction(info.sub.join(' ')))) {
    const ok = await askClick(info.text, host, id);
    if (!ok) { note('거절', `‘${info.text}’ 누르기(${host})`); return `주인이 ‘${info.text}’ 누르기를 승인하지 않았습니다. 누르지 않았습니다.`; }
    note('승인', `‘${info.text}’ 누름(${host})`);
  }
  await trainPace(host);
  const hit = await evaluate(`(() => { const el = document.querySelector('[data-gn="${+id}"]'); const h = document.elementFromPoint(${info.x}, ${info.y}); return !!(el && h && (el === h || el.contains(h) || h.contains(el))); })()`).catch(() => false);
  if (hit) {
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await orDialog(S('Input.dispatchMouseEvent', { type, x: info.x, y: info.y, button: 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }));
      if (dialog) break;
    }
  } else {
    await orDialog(evaluate(`document.querySelector('[data-gn="${+id}"]').click()`));
  }
  await settle();
  return `‘${info.text || info.tag}’를 눌렀습니다.\n\n` + (await snapshot(2500));
}

async function type(id, text, submit = false) {
  await ensure();
  if (dialog) return dialogText();
  const info = await elementInfo(id);
  if (!info) throw new Error(`[${id}] 번 요소가 없습니다. browser_snapshot 으로 다시 보세요.`);
  if (safety.isSecretField(info)) {
    note('막음', `비밀 칸 입력(${info.label || info.placeholder || info.name || info.type})`);
    throw new Error('비밀번호·카드번호·인증번호 같은 칸에는 입력하지 않습니다. 주인에게 집 PC의 비서용 크롬에서 직접 넣어 달라고 하세요.');
  }
  const host = hostOf(await currentUrl());
  if (safety.isTrainHost(host) && safety.trainTypeBlocked(info)) throw new Error('기차표 사이트에는 로그인하지 않습니다(조회만 합니다).');
  await trainPace(host);
  await evaluate(`(() => { const el = document.querySelector('[data-gn="${+id}"]'); el.focus(); try { if (el.select) el.select(); else document.execCommand('selectAll'); } catch {} })()`);
  await S('Input.insertText', { text: String(text) });
  if (submit) {
    if (info.sub.some(t => safety.isFinalAction(t))) {
      const ok = await askClick(info.sub.find(t => safety.isFinalAction(t)), host, id);
      if (!ok) return `입력은 했지만 주인이 제출을 승인하지 않아 Enter 는 누르지 않았습니다.`;
    }
    const k = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 };
    await orDialog(S('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...k }));
    if (!dialog) await orDialog(S('Input.dispatchKeyEvent', { type: 'keyUp', ...k }));
    await settle();
    return `입력하고 Enter 를 눌렀습니다.\n\n` + (await snapshot(2500));
  }
  return `[${id}] 칸에 입력했습니다.`;
}

async function select(id, value) {
  await ensure();
  const r = await evaluate(`(() => {
    const el = document.querySelector('[data-gn="${+id}"]');
    if (!el) return { err: '요소가 없습니다' };
    if (el.tagName !== 'SELECT') return { err: '선택칸이 아닙니다. browser_click 으로 눌러 고르세요.' };
    const want = ${JSON.stringify(String(value))}.trim();
    const opts = [...el.options];
    const o = opts.find(o => o.value === want || o.text.trim() === want) || opts.find(o => o.text.includes(want));
    if (!o) return { err: '그런 보기가 없습니다. 보기: ' + opts.map(o => o.text.trim()).slice(0, 30).join(' / ') };
    el.value = o.value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: o.text.trim() };
  })()`);
  if (r.err) throw new Error(r.err);
  await settle(5000);
  return `‘${r.ok}’를 골랐습니다.`;
}

async function scroll(dir = 'down') {
  await ensure();
  if (dir === 'top' || dir === 'bottom') await evaluate(`window.scrollTo(0, ${dir === 'top' ? 0 : 'document.documentElement.scrollHeight'})`);
  else {
    const vp = await evaluate('({w: innerWidth, h: innerHeight})');
    await S('Input.dispatchMouseEvent', { type: 'mouseWheel', x: vp.w / 2, y: vp.h / 2, deltaX: 0, deltaY: dir === 'up' ? -vp.h * 0.8 : vp.h * 0.8 });
  }
  await sleep(700);
  return snapshot(2000);
}

async function back() {
  await ensure();
  const { entries, currentIndex } = await S('Page.getNavigationHistory');
  if (currentIndex <= 0) return '더 뒤로 갈 페이지가 없습니다.';
  await S('Page.navigateToHistoryEntry', { entryId: entries[currentIndex - 1].id });
  await settle();
  return snapshot();
}

async function read(offset = 0, len = 8000) {
  await ensure();
  if (dialog) return dialogText();
  const t = await evaluate('document.body ? document.body.innerText.replace(/[ \\t]+/g, " ").replace(/\\n\\s*\\n+/g, "\\n") : ""');
  const part = t.slice(offset, offset + len);
  return `페이지 글 ${offset}~${offset + part.length}자 / 전체 ${t.length}자${offset + len < t.length ? ` (다음: offset ${offset + len})` : ''}\n\n${part}`;
}

async function handleDialog(accept, promptText) {
  await ensure();
  if (!dialog) return '떠 있는 대화상자가 없습니다.';
  const msg = dialog.message || '';
  if (accept && /(결제|구매|주문|예약|신청|삭제|전송|보내|제출|취소|탈퇴|송금|이체|확정)/.test(msg)) {
    const ok = await approver({ title: '대화상자에서 ‘확인’을 누를까요?', detail: `사이트 질문: "${clip(msg, 300)}"` });
    if (!ok) { await S('Page.handleJavaScriptDialog', { accept: false }); dialog = null; return '주인이 승인하지 않아 ‘취소’를 눌렀습니다.'; }
  }
  await S('Page.handleJavaScriptDialog', promptText != null ? { accept: !!accept, promptText: String(promptText) } : { accept: !!accept });
  dialog = null;
  await settle();
  return `대화상자에서 ‘${accept ? '확인' : '취소'}’를 눌렀습니다.\n\n` + (await snapshot(2000));
}

// 설정 화면의 ‘비서용 크롬 열기’: 로그인해 둘 사이트 안내 페이지
const GUIDE = `<!doctype html><meta charset="utf-8"><title>길잡이 비서 — 전용 크롬</title>
<body style="font-family:'Malgun Gothic',sans-serif;max-width:640px;margin:40px auto;line-height:1.7;color:#1f2937">
<h2>이 크롬 창은 길잡이 비서 전용입니다</h2>
<p>여기에 로그인해 두면 비서가 예약·조회할 때 그대로 씁니다. 비서는 비밀번호를 입력하지 않으니 <b>로그인은 직접</b> 해 주세요(로그인 상태 유지 체크). 한국마사회 말혈통정보만은 설정 ⑬에 아이디·비밀번호를 저장하면 비서가 자동으로 로그인합니다.</p>
<ul><li><a href="https://nid.naver.com/nidlogin.login">네이버</a> — 네이버 예약·지도</li>
<li><a href="https://app.catchtable.co.kr/">캐치테이블</a> — 식당 예약</li>
<li><a href="https://www.ddocdoc.com/">똑닥</a> — 병원 접수·예약</li>
<li><a href="https://accounts.google.com/">구글</a></li>
<li><a href="https://www.kra.co.kr/memb/login.do">한국마사회</a> — 말혈통정보(마명 검색·프로필 탭)</li>
<li>장보기·쇼핑(장바구니에 담을 때): <a href="https://login.coupang.com/login/login.pang">쿠팡</a> · <a href="https://login.11st.co.kr/auth/front/login.tmall">11번가</a> · <a href="https://signinssl.gmarket.co.kr/login/login">G마켓</a> · <a href="https://member.ssg.com/member/login.ssg">SSG</a> · <a href="https://www.kurly.com/member/login">컬리</a></li></ul>
<p>코레일·SRT는 로그인하지 않아도 됩니다(비서는 조회만 합니다).</p></body>`;
async function openForLogin() {
  await ensure();
  const { targetId } = await conn.send('Target.createTarget', { url: 'data:text/html;charset=utf-8,' + encodeURIComponent(GUIDE) });
  await conn.send('Target.activateTarget', { targetId }).catch(() => {});
  return true;
}

// ── 프로그램 안에서만 쓰는 열기(경마 자료 모으기·주인의 예상기 파일): 주소 검사를 하지 않으므로 Claude 도구로 내보내지 않는다
async function dismissDialog() {
  if (!dialog) return null;
  const d = dialog;
  await S('Page.handleJavaScriptDialog', { accept: d.type !== 'beforeunload' ? false : true }).catch(() => {});
  dialog = null;
  return d.message || '';
}
async function gotoTrusted(url, { wait = true } = {}) {
  await ensure();
  await dismissDialog();
  const r = await S('Page.navigate', { url }, 30000);
  if (r.errorText) throw new Error('페이지를 열지 못했습니다: ' + r.errorText);
  if (wait) await settle();
  await dismissDialog();
  return currentUrl();
}
// 여러 주소를 거쳐 저절로 넘겨지는 화면(예: 한국마사회 통합 로그인)에서 until(주소)가 참이 될 때까지 기다린 뒤, 그 화면이 다 열리면 주소를 돌려준다(시간이 지나면 마지막 주소)
async function landTrusted(until, max = 15000) {
  await ensure();
  const end = Date.now() + max;
  let u = await currentUrl().catch(() => '');
  while (!until(u) && Date.now() < end) {
    await sleep(250);
    await dismissDialog();
    try { u = await currentUrl(); } catch {}
  }
  await settle(10000);
  await dismissDialog();
  return currentUrl();
}
async function evalTrusted(expression, timeout = 15000) {
  await ensure();
  const p = evaluate(expression, timeout);
  await orDialog(p, timeout);
  if (dialog) { const msg = await dismissDialog(); throw new Error('페이지 알림: ' + clip(msg, 200)); }
  return p;
}
// 저장해 둔 로그인 정보 넣기용(말혈통정보 자동 로그인, kra-login.js): 선택자로 고른 칸의 값을 바꾼다.
// · 값은 페이지 스크립트 글에 넣지 않고 함수 인자로만 넘긴다(스크립트 오류 메시지·기록에 남지 않게).
// · 키보드 입력(insertText)은 쓰지 않는다: 크롬에 저장된 비밀번호가 칸에 숨어 있으면 첫 키 입력 때 그 값이 드러나
//   넣은 글자와 겹친다(v1.8.3 에서 주인 PC 의 실제 로그인이 이렇게 실패). 칸 값을 비우고 통째로 넣는다.
// · 돌려주는 것: 넣은 뒤 글자 수가 맞는지(true/false). 값은 읽어 오지 않는다.
const FILL_FN = `function (v) {
  this.value = '';
  this.value = v;
  this.dispatchEvent(new Event('input', { bubbles: true }));
  this.dispatchEvent(new Event('change', { bubbles: true }));
  return String(this.value).length === v.length;
}`;
async function fillTrusted(selector, text) {
  await ensure();
  await dismissDialog();
  const r = await S('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(selector)})`, returnByValue: false });
  const objectId = r && r.result && r.result.objectId;
  if (!objectId) return false;
  try {
    const set = await S('Runtime.callFunctionOn', { objectId, functionDeclaration: FILL_FN, arguments: [{ value: String(text) }], returnByValue: true });
    return !set.exceptionDetails && !!(set.result && set.result.value);
  } finally { S('Runtime.releaseObject', { objectId }).catch(() => {}); }
}
// 스크립트(예: 로그인 단추 누르기)를 실행하고 주소가 until(주소)을 만족할 때까지(최대 max) 기다린다.
// 그사이 뜬 알림창은 닫고 글을 모아 돌려준다. 알림창이 뜬 뒤 주소가 2.5초 넘게 그대로면 더 기다리지 않는다.
async function actTrusted(expression, until, max = 20000) {
  await ensure();
  await dismissDialog();
  const alerts = [];
  let ret = null;
  try {
    const p = evaluate(expression, 10000);
    await orDialog(p, 10000);
    if (!dialog) ret = await p;
  } catch (e) { if (!/context|navigat|destroy|detach|closed|target/i.test(e.message)) throw e; }   // 누르자마자 페이지가 바뀐 경우
  const end = Date.now() + max;
  let url = '', same = 0;
  while (Date.now() < end) {
    if (dialog) { alerts.push(await dismissDialog()); same = 0; }
    let u = '';
    try { u = await currentUrl(); } catch {}
    if (u && until(u)) { url = u; break; }
    same = u === url ? same + 1 : 0;
    url = u;
    if (alerts.length && same >= 10) break;
    await sleep(250);
  }
  await settle(10000);
  if (dialog) alerts.push(await dismissDialog());
  try { url = await currentUrl(); } catch {}
  return { ret, url, alert: alerts.filter(Boolean).map(m => clip(String(m).replace(/\s+/g, ' ').trim(), 150)).join(' / '), done: !!(url && until(url)) };
}

// ── 따로 쓰는 탭: 비서가 쓰는 탭을 건드리지 않고(예: 당근 새 매물 확인) 뒤에서 열어 보고 닫는다
//    awake: 뒤에 있거나 창이 작아져 있어도 페이지가 앞에 있는 것처럼 돌게 한다(몇 분 걸리는 계산을 페이지가 할 때)
async function withTab(fn, { awake = false } = {}) {
  await ensure();
  const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank', background: true });
  const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
  const T = (m, p = {}, t) => conn.send(m, p, sessionId, t);
  const onDlg = ev => { if (ev.sessionId === sessionId && ev.method === 'Page.javascriptDialogOpening') T('Page.handleJavaScriptDialog', { accept: false }).catch(() => {}); };
  const hs = [onDlg];
  conn.handlers.add(onDlg);
  const tab = {
    send: T,
    on(h) { const f = ev => { if (ev.sessionId === sessionId) h(ev); }; hs.push(f); conn.handlers.add(f); },
    async eval(expression, timeout = 15000) {
      const r = await T('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeout);
      if (r.exceptionDetails) throw new Error('페이지 스크립트 오류: ' + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text || '').slice(0, 200));
      return r.result ? r.result.value : undefined;
    },
    async goto(url) {
      const r = await T('Page.navigate', { url }, 30000);
      if (r.errorText) throw new Error('페이지를 열지 못했습니다: ' + r.errorText);
      await sleep(500);
      for (let i = 0; i < 50; i++) {
        try { if ((await tab.eval('document.readyState', 3000)) === 'complete') break; } catch {}
        await sleep(300);
      }
      await sleep(500);
    },
  };
  try {
    await T('Page.enable');
    if (awake) await T('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
    return await fn(tab);
  } finally {
    for (const h of hs) conn.handlers.delete(h);
    await conn.send('Target.closeTarget', { targetId }).catch(() => {});
  }
}

function status() { return { running: !!(conn && !conn.closed), browser: findBrowser() }; }
async function shutdown(closeBrowser = false) {
  if (conn && closeBrowser) await conn.send('Browser.close', {}, undefined, 5000).catch(() => {});
  if (conn) conn.close();
  conn = null; page = null;
}

module.exports = { setApprover, newTask, findBrowser, snapshot, screenshot, open, click, type, select, scroll, back, read, handleDialog, openForLogin, status, shutdown, gotoTrusted, landTrusted, evalTrusted, fillTrusted, actTrusted, withTab, currentUrl: async () => { await ensure(); return currentUrl(); }, _evaluate: evaluate };
