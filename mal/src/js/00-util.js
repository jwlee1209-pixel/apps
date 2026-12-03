// ── 작은 도구들
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}

const debounce = (fn, ms) => { let t = 0; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.now = (...a) => { clearTimeout(t); fn(...a); }; return d; };

let toastTimer = 0;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

function fmtBytes(n) {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
  return (n / 1024 / 1024).toFixed(1) + ' MB';
}
const fmtMs = ms => ms < 1000 ? ms + 'ms' : ms < 60000 ? (ms / 1000).toFixed(1) + '초' : Math.floor(ms / 60000) + '분 ' + Math.round(ms % 60000 / 1000) + '초';
const clock = (d = new Date()) => d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
function fmtWhen(ms) {
  const d = new Date(ms), now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }) + ' ' + d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
}

const MIME = { csv: 'text/csv', txt: 'text/plain', json: 'application/json', png: 'image/png', svg: 'image/svg+xml', pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', mal: 'text/plain', py: 'text/x-python', html: 'text/html', md: 'text/markdown' };
function download(name, data, type) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const blob = data instanceof Blob ? data : new Blob([data], { type: type || MIME[ext] || 'application/octet-stream' });
  const a = h('a', { href: URL.createObjectURL(blob), download: name.split('/').pop() });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

function b64ToBytes(b64) {
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// 차림표(팝업): 단추 아래에 띄우고 바깥을 누르거나 Esc 면 닫는다
const Menus = {
  open: null,
  show(menu, anchor) {
    this.hide();
    menu.hidden = false;
    const r = anchor.getBoundingClientRect();
    const w = menu.offsetWidth;
    menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    menu.style.top = (r.bottom + 6) + 'px';
    const mh = innerHeight - r.bottom - 16;
    menu.style.maxHeight = Math.max(200, mh) + 'px';
    this.open = { menu, anchor };
    anchor.setAttribute('aria-expanded', 'true');
    const first = menu.querySelector('button');
    if (first) first.focus({ preventScroll: true });
  },
  hide() {
    if (!this.open) return;
    this.open.menu.hidden = true;
    this.open.anchor.setAttribute('aria-expanded', 'false');
    this.open = null;
  },
};
document.addEventListener('pointerdown', e => {
  const o = Menus.open;
  if (o && !o.menu.contains(e.target) && !o.anchor.contains(e.target)) Menus.hide();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && Menus.open) { const a = Menus.open.anchor; Menus.hide(); a.focus(); }
  if (Menus.open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const items = $$('button', Menus.open.menu);
    const i = items.indexOf(document.activeElement);
    const n = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[n] && items[n].focus();
    e.preventDefault();
  }
});

// ── IndexedDB (프로그램·파일 보관). 안 되면 메모리로.
const DB = {
  db: null, mem: { programs: new Map(), files: new Map(), kv: new Map() },
  async open() {
    if (this.db || !('indexedDB' in self)) return this.db;
    try {
      this.db = await new Promise((res, rej) => {
        const r = indexedDB.open('mal', 1);
        r.onupgradeneeded = () => {
          const d = r.result;
          if (!d.objectStoreNames.contains('programs')) d.createObjectStore('programs', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('files')) d.createObjectStore('files', { keyPath: 'path' });
          if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.onblocked = () => rej(new Error('blocked'));
      });
    } catch (e) { this.db = null; }
    return this.db;
  },
  _tx(store, mode, fn) {
    if (!this.db) return Promise.resolve(fn(null));
    return new Promise((res, rej) => {
      const tx = this.db.transaction(store, mode), st = tx.objectStore(store);
      const r = fn(st);
      tx.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  },
  async all(store) {
    if (!this.db) return [...this.mem[store].values()];
    return this._tx(store, 'readonly', st => st.getAll());
  },
  async get(store, key) {
    if (!this.db) return this.mem[store].get(key);
    return this._tx(store, 'readonly', st => st.get(key));
  },
  async put(store, val, key) {
    if (!this.db) { this.mem[store].set(key !== undefined ? key : (val.id || val.path), val); return; }
    return this._tx(store, 'readwrite', st => key !== undefined ? st.put(val, key) : st.put(val));
  },
  async del(store, key) {
    if (!this.db) { this.mem[store].delete(key); return; }
    return this._tx(store, 'readwrite', st => st.delete(key));
  },
};
