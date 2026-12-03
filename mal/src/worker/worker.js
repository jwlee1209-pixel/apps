// Mal 작업자(Web Worker, 보통 스크립트 — Pyodide 는 import() 로): Pyodide(브라우저 속 파이썬)를 띄우고 Mal 프로그램을 돌린다.
// 빌드가 맨 위에 MAL_PY·MALWEB_PY 글자를 붙인다.
const HOME = '/home/pyodide';
const WORK = HOME + '/작업';
const MOUNT = '/내폴더';
let JSPI = typeof WebAssembly !== 'undefined' && typeof WebAssembly.Suspending === 'function';
let py = null, mw = null, busy = false, askResolve = null, fontState = 'none', fontUrl = '', native = null;
const loaded = new Set();
const post = (m, tr) => self.postMessage(m, tr || []);
const status = text => post({ t: 'status', text });

// ── 파이썬에서 부르는 함수들
self.malOut = (kind, data) => post({ t: 'out', kind: String(kind), data: String(data) });
self.malAsk = prompt => new Promise(res => { askResolve = res; post({ t: 'ask', prompt: String(prompt) }); });
self.malSleep = ms => new Promise(res => setTimeout(res, ms));
self.malHttp = (method, url, headersJson, body) => {
  const x = new XMLHttpRequest();
  try {
    x.open(method, url, false);
    const hd = JSON.parse(headersJson || '{}');
    for (const k in hd) x.setRequestHeader(k, hd[k]);
    x.send(body || null);
    return { status: x.status, text: x.responseText };
  } catch (e) {
    return { status: 0, text: JSON.stringify({ type: 'error', error: { type: 'network_error', message: '인터넷에 연결하지 못했거나 막혔습니다(' + (e && e.message || e) + ')' } }) };
  }
};

function mkdirs(path) {
  const parts = path.split('/').filter(Boolean);
  let p = '';
  for (const part of parts) { p += '/' + part; try { py.FS.mkdir(p); } catch (e) { /* 있음 */ } }
}
function cwd() { return native ? MOUNT : WORK; }
function abs(rel) { return rel.startsWith('/') ? rel : cwd() + '/' + rel; }
function writeFile(rel, data) {
  const p = abs(rel);
  mkdirs(p.slice(0, p.lastIndexOf('/')));
  py.FS.writeFile(p, data instanceof Uint8Array ? data : new Uint8Array(data));
}
function listing() { return JSON.parse(mw.listing()); }

async function init(m) {
  fontUrl = m.fontUrl;
  if (m.noJspi) JSPI = false;     // 시험용: 실행 도중 묻기가 안 되는 브라우저처럼
  try {
    status('파이썬 엔진 받는 중… (처음 한 번은 1분쯤 걸릴 수 있어요)');
    // 파일로 연 화면(file://)에서는 모듈 작업자를 못 띄워 보통 작업자를 쓴다. Pyodide 는 importScripts 가 되면
    // 보통 작업자로 알고 거부하므로, 모듈 작업자처럼 보이게 막아 둔다(Pyodide 는 import() 로 불러옴).
    try { self.importScripts = () => { throw new TypeError('module worker'); }; } catch (e) { /* 무시 */ }
    const { loadPyodide } = await import(m.pyodideUrl + 'pyodide.mjs');
    py = await loadPyodide({
      indexURL: m.pyodideUrl,
      stdout: s => post({ t: 'out', kind: 'text', data: s }),
      stderr: s => post({ t: 'out', kind: 'stderr', data: s }),
    });
  } catch (e) {
    post({ t: 'fail', text: '파이썬 엔진을 받지 못했습니다. 인터넷 연결을 확인하세요. (' + (e && e.message || e) + ')' });
    return;
  }
  try {
    mkdirs(WORK);
    py.FS.writeFile(HOME + '/mal.py', MAL_PY);
    py.FS.writeFile(HOME + '/malweb.py', MALWEB_PY);
    py.runPython(`import sys\nif '${HOME}' not in sys.path: sys.path.insert(0, '${HOME}')`);
    mw = py.pyimport('malweb');
    const info = JSON.parse(mw.setup('', JSPI));
    mw.configure(JSON.stringify(m.cfg || {}));
    for (const f of m.files || []) { try { writeFile(f.path, f.data); } catch (e) { /* 건너뜀 */ } }
    post({ t: 'ready', info, jspi: JSPI });
    post({ t: 'files', data: listing() });
  } catch (e) {
    post({ t: 'fail', text: 'Mal 을 준비하지 못했습니다: ' + (e && e.message || e) });
  }
}

function lockHas(name) {
  try { return !!(py.lockfile && py.lockfile.packages && py.lockfile.packages[name]); } catch (e) { return false; }
}

async function ensurePackages(names, failed) {
  const todo = [...new Set(names)].filter(n => n && !loaded.has(n) && !(failed && failed.has(n)));
  if (!todo.length) return;
  const viaLock = todo.filter(n => lockHas(n));
  const viaPip = todo.filter(n => !lockHas(n));
  if (viaLock.length) {
    status(`${viaLock.join(', ')} 불러오는 중… (처음 한 번만 조금 걸립니다)`);
    const errs = [];
    try { await py.loadPackage(viaLock, { messageCallback: () => {}, errorCallback: s => errs.push(s) }); }
    catch (e) { errs.push(String(e && e.message || e)); }
    const got = py.loadedPackages || {};
    for (const n of viaLock) { if (got[n]) loaded.add(n); else if (failed) failed.add(n); }
    if (errs.length) post({ t: 'out', kind: 'note', data: '라이브러리를 받지 못했습니다(' + viaLock.filter(n => !got[n]).join(', ') + '). 인터넷 연결을 확인하세요.' });
  }
  if (viaPip.length) {
    let micropip = null;
    try { await py.loadPackage('micropip', { messageCallback: () => {} }); micropip = py.pyimport('micropip'); }
    catch (e) { viaPip.forEach(p => failed && failed.add(p)); post({ t: 'out', kind: 'note', data: '패키지 설치 도구(micropip)를 받지 못했습니다.' }); return; }
    for (const p of viaPip) {
      status(`${p} 설치 중… (PyPI)`);
      try { await micropip.install(p); loaded.add(p); }
      catch (e) { if (failed) failed.add(p); post({ t: 'out', kind: 'note', data: `${p} 를 설치하지 못했습니다. 인터넷 연결을 확인하세요.` }); }
    }
  }
  status('');
}

async function ensureFont() {
  if (fontState !== 'none') return;
  fontState = 'loading';
  try {
    status('그림용 한글 글꼴 받는 중…');
    const r = await fetch(fontUrl);
    if (!r.ok) throw new Error(r.status);
    const buf = new Uint8Array(await r.arrayBuffer());
    mkdirs(HOME + '/.fonts');
    py.FS.writeFile(HOME + '/.fonts/mal-font.otf', buf);
    py.runPython(`import mal\nmal._CFG['font_path'] = '${HOME}/.fonts/mal-font.otf'\nmal._FONT_DONE[0] = False`);
    fontState = 'ok';
  } catch (e) {
    fontState = 'bad';
    post({ t: 'out', kind: 'note', data: '그림에 쓸 한글 글꼴을 받지 못해 한글이 네모로 보일 수 있습니다.' });
  }
  status('');
}

async function run(m) {
  busy = true;
  const tried = [], failed = new Set();
  let res = null;
  try {
    if (m.cfg) mw.configure(JSON.stringify(m.cfg));
    for (let attempt = 0; attempt < 4; attempt++) {
      const ci = JSON.parse(mw.compile_info(m.src));
      if (ci.err) { res = { err: ci.err, ms: 0 }; break; }
      await ensurePackages(ci.needs.concat(tried), failed);
      if (ci.needs.includes('matplotlib') || tried.includes('matplotlib')) await ensureFont();
      const args = [m.src, JSON.stringify(m.inputs || []), JSON.stringify(tried.concat([...failed]))];
      const out = JSPI ? await mw.run.callPromising(...args) : mw.run(...args);
      const r = JSON.parse(out);
      if (r.err && r.err.kind === 'need') {
        const pkg = r.err.msg;
        if (tried.includes(pkg) || failed.has(pkg)) { r.err = { msg: `'${pkg}' 라이브러리를 불러오지 못했습니다`, hint: '인터넷 연결을 확인하고 다시 실행해 보세요', kind: 'run' }; res = r; break; }
        tried.push(pkg);
        post({ t: 'rerun', pkg });
        continue;
      }
      res = r;
      break;
    }
    if (native) {
      try { await native.syncfs(); } catch (e) { post({ t: 'out', kind: 'note', data: '내 폴더에 저장하지 못했습니다: ' + e.message }); }
    }
  } catch (e) {
    res = { err: { msg: '실행 중 문제가 생겼습니다: ' + (e && e.message || e), kind: 'run' }, ms: 0 };
  } finally {
    busy = false;
    askResolve = null;
  }
  let files = null;
  try { files = listing(); } catch (e) { /* 무시 */ }
  post({ t: 'done', err: res && res.err, ms: res && res.ms, files });
}

async function reply(m, fn) {
  try { const data = await fn(); post({ t: 'reply', id: m.id, data }, data && data.buffer instanceof ArrayBuffer && data.byteLength ? [data.buffer] : []); }
  catch (e) { post({ t: 'reply', id: m.id, error: String(e && e.message || e) }); }
}

self.onmessage = async e => {
  const m = e.data;
  switch (m.t) {
    case 'init': await init(m); break;
    case 'run': if (!busy && mw) await run(m); break;
    case 'answer': if (askResolve) { const r = askResolve; askResolve = null; r(m.value == null ? null : String(m.value)); } break;
    case 'cfg': if (mw && !busy) mw.configure(JSON.stringify(m.cfg || {})); break;
    case 'check': reply(m, () => busy ? null : JSON.parse(mw.compile_info(m.src))); break;
    case 'py': reply(m, () => busy ? null : JSON.parse(mw.to_python(m.src))); break;
    case 'list': reply(m, () => listing()); break;
    case 'get': reply(m, () => py.FS.readFile(abs(m.path))); break;
    case 'put': reply(m, () => { writeFile(m.path, m.data); return listing(); }); break;
    case 'rm': reply(m, () => { py.FS.unlink(abs(m.path)); return listing(); }); break;
    case 'mount': reply(m, async () => {
      if (busy) throw new Error('실행 중에는 바꿀 수 없습니다');
      if (native) { try { py.FS.unmount(MOUNT); } catch (err) { /* 무시 */ } native = null; }
      try { py.FS.rmdir(MOUNT); } catch (err) { /* 없음 */ }
      native = await py.mountNativeFS(MOUNT, m.handle);
      mw.set_cwd(MOUNT);
      return listing();
    }); break;
    case 'unmount': reply(m, () => {
      if (native) { try { py.FS.unmount(MOUNT); } catch (err) { /* 무시 */ } native = null; }
      mw.set_cwd(WORK);
      return listing();
    }); break;
  }
};
