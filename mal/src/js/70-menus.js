// ── 내 프로그램·예제·설정·미리 넣을 값
const Progs = {
  cur: null,
  async init() {
    await Programs.load();
    let p = Programs.byId(Settings.v.cur) || Programs.list[0];
    if (!p) p = await Programs.create(EXAMPLES[0].title, EXAMPLES[0].code, { example: EXAMPLES[0].file });
    this.open(p);
    this.autosave = debounce(() => this.save(), 500);
    Editor.onChange = () => { this.dirty = true; $('#savedNote').textContent = '고치는 중…'; this.autosave(); };
    $('#progBtn').addEventListener('click', e => { Menus.open && Menus.open.menu.id === 'progMenu' ? Menus.hide() : this.menu(e.currentTarget); });
    $('#openMal').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) this.openFile(f); });
    addEventListener('beforeunload', () => { if (this.dirty) this.autosave.now(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.dirty) this.autosave.now(); });
  },
  open(p) {
    if (this.cur && this.dirty) this.save();
    this.cur = p;
    Settings.set('cur', p.id);
    $('#progName').textContent = p.name;
    document.title = `${p.name} — Mal`;
    Editor.set(p.code);
    this.dirty = false;
    $('#savedNote').textContent = '';
    PyView.refresh();
  },
  async save() {
    const p = this.cur;
    if (!p) return;
    p.code = Editor.value;
    p.updated = Date.now();
    await Programs.persist(p);
    this.dirty = false;
    $('#savedNote').textContent = '저장됨 ' + fmtWhen(p.updated);
  },
  async newFrom(name, code, extra) {
    if (this.dirty) await this.save();
    const p = await Programs.create(name, code, extra);
    this.open(p);
    Editor.ta.focus();
    return p;
  },
  menu(anchor) {
    const m = $('#progMenu');
    m.innerHTML = '';
    m.append(h('div', { class: 'menu__h' }, '내 프로그램'));
    for (const p of Programs.list.slice(0, 40)) {
      m.append(h('button', { class: 'menu__i', role: 'menuitem', 'aria-current': p === this.cur ? 'true' : null, onclick: () => { Menus.hide(); this.open(p); } },
        h('span', null, p.name), h('small', null, fmtWhen(p.updated))));
    }
    m.append(h('hr'),
      h('button', { class: 'menu__i', role: 'menuitem', onclick: () => { Menus.hide(); this.newFrom('새 프로그램', '# 새 프로그램\nshow "안녕하세요"\n'); } }, h('span', null, '새 프로그램')),
      h('button', { class: 'menu__i', role: 'menuitem', onclick: () => { Menus.hide(); this.rename(); } }, h('span', null, '이름 바꾸기')),
      h('button', { class: 'menu__i', role: 'menuitem', onclick: () => { Menus.hide(); this.download(); } }, h('span', null, '.mal 파일로 내려받기'), h('small', null, 'Ctrl+S')),
      h('button', { class: 'menu__i', role: 'menuitem', onclick: () => { Menus.hide(); $('#openMal').click(); } }, h('span', null, '.mal 파일 열기')),
      h('button', { class: 'menu__i', role: 'menuitem', onclick: () => { Menus.hide(); this.downloadPy(); } }, h('span', null, '파이썬 파일(.py)로 내려받기')),
      h('hr'),
      h('button', { class: 'menu__i is-danger', role: 'menuitem', onclick: () => { Menus.hide(); this.remove(); } }, h('span', null, '이 프로그램 지우기')));
    Menus.show(m, anchor);
  },
  async rename() {
    const name = prompt('프로그램 이름', this.cur.name);
    if (!name || !name.trim() || name.trim() === this.cur.name) return;
    this.cur.name = name.trim();
    $('#progName').textContent = this.cur.name;
    document.title = `${this.cur.name} — Mal`;
    await this.save();
  },
  fileName(ext) { return this.cur.name.replace(/[\\/:*?"<>|]+/g, '_').trim() + ext; },
  download() { this.save(); download(this.fileName('.mal'), Editor.value.replace(/\n/g, '\r\n'), 'text/plain;charset=utf-8'); },
  async downloadPy() {
    if (!Engine.ready) { toast('엔진이 준비되면 다시 해 주세요'); return; }
    const r = await Engine.ask('py', { src: Editor.value }).catch(() => null);
    if (!r || r.err) { toast(r && r.err ? `문법 오류(${r.err.line}번째 줄)를 먼저 고쳐 주세요` : '지금은 만들 수 없습니다'); return; }
    const head = `# Mal 프로그램 '${this.cur.name}' 을 바꾼 파이썬 코드입니다.\n# 실행: mal.py 와 같은 폴더에 두고  python ${this.fileName('.py')}\nimport mal\nglobals().update({k: v for k, v in mal.runtime_env().items() if not k.startswith('__')})\n\n`;
    download(this.fileName('.py'), head + r.py.split('\n').slice(1).join('\n') + '\n', 'text/x-python');
  },
  async openFile(f) {
    const buf = new Uint8Array(await f.arrayBuffer());
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { text = new TextDecoder('euc-kr').decode(buf); }
    text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    await this.newFrom(f.name.replace(/\.(mal|txt)$/i, ''), text);
    toast(`${f.name} 를 열었습니다`);
  },
  async remove() {
    if (!confirm(`'${this.cur.name}' 프로그램을 지울까요? 되돌릴 수 없습니다.`)) return;
    const id = this.cur.id;
    this.dirty = false;
    await Programs.remove(id);
    let p = Programs.list[0];
    if (!p) p = await Programs.create('새 프로그램', '# 새 프로그램\nshow "안녕하세요"\n');
    this.cur = null;
    this.open(p);
  },
};

const Examples = {
  init() { $('#exBtn').addEventListener('click', e => { Menus.open && Menus.open.menu.id === 'exMenu' ? Menus.hide() : this.menu(e.currentTarget); }); },
  menu(anchor) {
    const m = $('#exMenu');
    m.innerHTML = '';
    m.append(h('div', { class: 'menu__h' }, '예제 — 열면 새 프로그램으로 만들어집니다'));
    for (const ex of EXAMPLES) {
      m.append(h('button', { class: 'menu__i menu__ex', role: 'menuitem', onclick: () => { Menus.hide(); this.open(ex); } },
        h('span', null, ex.title), h('small', null, ex.desc)));
    }
    m.append(h('hr'), h('button', { class: 'menu__i', role: 'menuitem', onclick: () => { Menus.hide(); download('horses.csv', '﻿' + HORSES_CSV, 'text/csv;charset=utf-8'); } },
      h('span', null, '연습 자료 horses.csv 내려받기'), h('small', null, '지어낸 말 40마리')));
    Menus.show(m, anchor);
  },
  async open(ex) {
    const same = Programs.list.find(p => p.example === ex.file && p.code === ex.code);
    if (same) Progs.open(same);
    else await Progs.newFrom(ex.title, ex.code, { example: ex.file });
    if (ex.code.includes('horses.csv')) await Files.ensure('horses.csv', HORSES_CSV);
    toast(`예제 '${ex.title}' — 실행(Ctrl+Enter)해 보세요`);
  },
};

const SettingsDlg = {
  init() {
    const d = $('#setDlg');
    $('#setBtn').addEventListener('click', () => this.open());
    $('#aiKeyShow').addEventListener('click', () => {
      const k = $('#aiKey');
      k.type = k.type === 'password' ? 'text' : 'password';
      $('#aiKeyShow').textContent = k.type === 'password' ? '보기' : '숨기기';
    });
    const seg = (id, key, cast = v => v) => {
      $$(`#${id} button`).forEach(b => b.addEventListener('click', () => {
        Settings.set(key, cast(b.dataset.v));
        $$(`#${id} button`).forEach(x => x.setAttribute('aria-pressed', x === b));
        if (key === 'fs') { Editor.render(); if (Editor.err) Editor.drawError(); Editor.caret(); }
      }));
    };
    seg('fsSeg', 'fs', Number);
    seg('themeSeg', 'theme');
    d.addEventListener('close', () => {
      Settings.v.aiKey = $('#aiKey').value.trim();
      Settings.v.aiModel = $('#aiModel').value.trim() || DEFAULTS.aiModel;
      Settings.save();
      Engine.configure();
      AI.keyNote();
    });
    $('#restartBtn').addEventListener('click', async () => { d.close(); await restartEngine('엔진을 다시 시작합니다…'); });
  },
  open() {
    $('#aiKey').value = Settings.v.aiKey || '';
    $('#aiModel').value = Settings.v.aiModel || DEFAULTS.aiModel;
    $$('#fsSeg button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.v === +Settings.v.fs));
    $$('#themeSeg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === Settings.v.theme));
    const i = Engine.info;
    $('#engInfo').textContent = i ? `Mal ${i.mal} · Python ${i.python} (Pyodide ${PYODIDE_VER}) · 실행 중 묻기(ask): ${Engine.jspi ? '됨' : '미리 넣은 값으로'}` : '엔진 준비 중…';
    $('#setDlg').showModal();
  },
};

// 실행 도중 묻기(JSPI)가 안 되는 브라우저: 넣을 값을 미리 받는다
const InputDlg = {
  open() {
    return new Promise(resolve => {
      const d = $('#inDlg');
      const ta = $('#inVals');
      ta.value = this.last || '';
      const done = v => { d.removeEventListener('close', onClose); resolve(v); };
      const onClose = () => done(d.returnValue === 'cancel' ? null : (this.last = ta.value, ta.value.split('\n').filter((l, i, a) => l !== '' || i < a.length - 1)));
      d.addEventListener('close', onClose);
      $('#inCancel').onclick = () => d.close('cancel');
      d.returnValue = '';
      d.showModal();
      ta.focus();
    });
  },
};
