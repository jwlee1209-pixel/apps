// ── 파이썬 엔진(작업자 안의 Pyodide)
const PAGES_URL = 'https://jwlee1209-pixel.github.io/apps/mal/';
const Engine = {
  w: null, ready: false, busy: false, jspi: false, info: null, seq: 0, waits: new Map(), gen: 0,
  handlers: {},
  on(t, fn) { this.handlers[t] = fn; },
  fontUrl() {
    if (/^https?:$/.test(location.protocol)) return new URL('mal-font.otf', location.href).href;
    return PAGES_URL + 'mal-font.otf';
  },
  async start(files) {
    this.stop(true);
    const gen = ++this.gen;
    this.ready = false; this.busy = false;
    Status.engine('loading', '파이썬 엔진 받는 중… (처음 한 번은 1분쯤 걸릴 수 있어요)');
    let w;
    try {
      const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
      w = new Worker(url, { name: 'mal' });   // 보통 작업자(파일로 연 화면에서는 모듈 작업자가 안 됨) + 안에서 import()
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (e) {
      Status.engine('bad', '이 브라우저에서는 엔진을 띄울 수 없습니다: ' + e.message);
      return;
    }
    this.w = w;
    w.onmessage = e => { if (gen === this.gen) this.msg(e.data); };
    w.onerror = e => {
      if (gen !== this.gen) return;
      e.preventDefault && e.preventDefault();
      Status.engine('bad', '엔진 오류: ' + (e.message || '알 수 없음'));
      if (this.handlers.crash) this.handlers.crash(e.message || '');
    };
    const list = files || [];
    let noJspi = false;
    try { noJspi = localStorage.getItem('mal.noJspi') === '1'; } catch (e) { /* 없음 */ }
    w.postMessage({ t: 'init', pyodideUrl: PYODIDE_URL, fontUrl: this.fontUrl(), cfg: Settings.engineCfg(), noJspi,
      files: list.map(f => ({ path: f.path, data: f.data })) });
  },
  stop(silent) {
    if (this.w) { try { this.w.terminate(); } catch (e) { /* 이미 끝남 */ } }
    this.w = null; this.ready = false; this.busy = false;
    for (const [, r] of this.waits) r.reject(new Error('엔진이 멈췄습니다'));
    this.waits.clear();
    if (!silent) Status.engine('loading', '엔진 다시 준비 중…');
  },
  post(m, transfer) { if (this.w) this.w.postMessage(m, transfer || []); },
  ask(t, extra = {}, transfer) {
    return new Promise((resolve, reject) => {
      if (!this.w) { reject(new Error('엔진이 아직 없습니다')); return; }
      const id = ++this.seq;
      this.waits.set(id, { resolve, reject });
      this.post({ t, id, ...extra }, transfer);
    });
  },
  msg(m) {
    switch (m.t) {
      case 'status': Status.engine(this.busy ? 'busy' : this.ready ? 'ready' : 'loading', m.text || (this.ready ? this.readyText() : '')); break;
      case 'ready':
        this.ready = true; this.jspi = !!m.jspi; this.info = m.info;
        Status.engine('ready', this.readyText());
        if (this.handlers.ready) this.handlers.ready(m);
        break;
      case 'fail':
        Status.engine('bad', m.text);
        if (this.handlers.fail) this.handlers.fail(m.text);
        break;
      case 'out': if (this.handlers.out) this.handlers.out(m.kind, m.data); break;
      case 'ask': if (this.handlers.ask) this.handlers.ask(m.prompt); break;
      case 'rerun': if (this.handlers.rerun) this.handlers.rerun(m.pkg); break;
      case 'done':
        this.busy = false;
        Status.engine('ready', this.readyText());
        if (this.handlers.done) this.handlers.done(m);
        break;
      case 'reply': {
        const r = this.waits.get(m.id);
        if (r) { this.waits.delete(m.id); m.error ? r.reject(new Error(m.error)) : r.resolve(m.data); }
        break;
      }
      case 'files': if (this.handlers.files) this.handlers.files(m.data); break;
    }
  },
  readyText() {
    const i = this.info || {};
    return `준비됨 · Python ${i.python || ''}` + (this.mounted ? ' · 내 폴더 연결됨' : '');
  },
  run(src, inputs) {
    if (!this.ready || !this.w) return false;
    this.busy = true;
    Status.engine('busy', '실행 중…');
    this.post({ t: 'run', src, inputs: inputs || [], cfg: Settings.engineCfg() });
    return true;
  },
  answer(value) { this.post({ t: 'answer', value }); },
  configure() { this.post({ t: 'cfg', cfg: Settings.engineCfg() }); },
};

// 아래 줄: 엔진 상태
const Status = {
  engine(state, text) {
    const el = $('#eng');
    el.className = 'eng is-' + state;
    $('#engText').textContent = text;
    $('#runBtn').disabled = state === 'busy';
  },
};
