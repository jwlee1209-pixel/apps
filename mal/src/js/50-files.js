// ── 파일: 엔진 안 '작업' 폴더(브라우저에 보관) 또는 연결한 내 컴퓨터 폴더
const MAX_KEEP = 30 * 1024 * 1024, MAX_TOTAL = 150 * 1024 * 1024;
const Files = {
  list: [], root: '', mounted: null, saved: new Map(), fresh: new Set(), syncing: Promise.resolve(),
  async init() {
    $('#upBtn').addEventListener('click', () => $('#upFiles').click());
    $('#upFiles').addEventListener('change', e => { this.upload([...e.target.files]); e.target.value = ''; });
    const drop = $('#drop'), pane = $('#tab-files');
    pane.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('is-over'); });
    pane.addEventListener('dragleave', e => { if (!pane.contains(e.relatedTarget)) drop.classList.remove('is-over'); });
    pane.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-over'); this.upload([...e.dataTransfer.files]); });
    // 편집기에 끌어다 놓아도 파일로
    $('#ed').addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    $('#ed').addEventListener('drop', e => {
      const fs = [...e.dataTransfer.files];
      if (!fs.length) return;
      e.preventDefault();
      const mal = fs.filter(f => /\.mal$/i.test(f.name));
      if (mal.length) Progs.openFile(mal[0]);
      const rest = fs.filter(f => !/\.mal$/i.test(f.name));
      if (rest.length) { this.upload(rest); Tabs.show('files'); }
    });
    if ('showDirectoryPicker' in window) {
      $('#mountBtn').hidden = false;
      $('#mountBtn').addEventListener('click', () => this.mount());
      $('#unmountBtn').addEventListener('click', () => this.unmount());
    }
    for (const f of (await DB.all('files')) || []) this.saved.set(f.path, { size: f.size, mtime: f.mtime });
    this.render();
  },
  async stored() { return ((await DB.all('files')) || []).map(f => ({ path: f.path, data: f.data })); },
  set(listing) {
    if (!listing) return;
    const before = new Set(this.list.map(f => f.path + '|' + f.mtime));
    this.list = listing.files || [];
    this.root = listing.root || '';
    if (before.size) for (const f of this.list) if (!before.has(f.path + '|' + f.mtime)) this.fresh.add(f.path);
    this.render();
    if (!this.mounted) this.syncing = this.syncing.then(() => this.keep()).catch(() => {});
  },
  // 작업 폴더의 파일을 브라우저(IndexedDB)에 보관 → 다시 열어도 그대로
  async keep() {
    if (!Engine.ready || this.mounted) return;
    const now = new Map(this.list.map(f => [f.path, f]));
    let total = 0;
    for (const f of this.list) {
      if (f.size > MAX_KEEP || total + f.size > MAX_TOTAL) continue;
      total += f.size;
      const s = this.saved.get(f.path);
      if (s && s.size === f.size && s.mtime === f.mtime) continue;
      try {
        const data = await Engine.ask('get', { path: f.path });
        await DB.put('files', { path: f.path, data, size: f.size, mtime: f.mtime });
        this.saved.set(f.path, { size: f.size, mtime: f.mtime });
      } catch (e) { /* 다음에 */ }
    }
    for (const p of [...this.saved.keys()]) if (!now.has(p)) { await DB.del('files', p); this.saved.delete(p); }
  },
  render() {
    const ul = $('#flist');
    ul.innerHTML = '';
    $('#fileCount').textContent = this.list.length ? ' ' + this.list.length : '';
    const where = $('#filesWhere');
    if (this.mounted) {
      where.innerHTML = '';
      where.append('연결한 내 컴퓨터 폴더 ', h('b', null, this.mounted), ' 에서 읽고 씁니다. 프로그램이 끝날 때 실제 폴더에 저장됩니다.');
    } else {
      where.textContent = '프로그램은 이 작업 폴더의 파일을 읽고(read "파일.csv"), 여기에 저장합니다(save). 파일은 이 브라우저 안에만 있고 어디로도 보내지 않습니다.';
    }
    $('#unmountBtn').hidden = !this.mounted;
    $('#mountBtn').textContent = this.mounted ? '다른 폴더 연결' : '내 컴퓨터 폴더 연결';
    if (!this.list.length) { ul.append(h('li', { class: 'files__empty' }, '아직 파일이 없습니다. 엑셀·CSV 파일을 올려 보세요.')); return; }
    for (const f of this.list.slice(0, 500)) {
      ul.append(h('li', { class: this.fresh.has(f.path) ? 'is-new' : null },
        h('span', { class: 'fn', title: f.path }, f.path),
        h('span', { class: 'fm' }, `${fmtBytes(f.size)} · ${fmtWhen(f.mtime)}`),
        h('span', { class: 'fa' },
          h('button', { class: 'lnk', onclick: () => this.download(f.path) }, '받기'),
          h('button', { class: 'lnk', onclick: () => Editor.insert(`"${f.path.replace(/\\/g, '/')}"`), title: '편집기 커서 자리에 파일 이름 넣기' }, '이름 넣기'),
          this.mounted ? null : h('button', { class: 'lnk del', onclick: () => this.remove(f.path) }, '지우기'))));
    }
    if (this.list.length > 500) ul.append(h('li', { class: 'files__empty' }, `… ${this.list.length - 500}개 더`));
  },
  has(path) { return this.list.some(f => f.path === path); },
  async put(path, bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    this.set(await Engine.ask('put', { path, data }, [data.buffer]));
  },
  async ensure(path, text) {
    if (!Engine.ready || this.has(path)) return;
    try { await this.put(path, new TextEncoder().encode(text)); } catch (e) { /* 다음에 */ }
  },
  async upload(files) {
    if (!files.length) return;
    if (!Engine.ready) { toast('엔진이 준비되면 다시 올려 주세요'); return; }
    for (const f of files) {
      try { await this.put(f.name, await f.arrayBuffer()); this.fresh.add(f.name); }
      catch (e) { toast(`${f.name} 를 올리지 못했습니다: ${e.message}`); }
    }
    this.render();
    toast(files.length === 1 ? `${files[0].name} 올림 — read "${files[0].name}" 로 읽어 보세요` : `${files.length}개 파일 올림`, 4000);
  },
  async download(path) {
    try { download(path, await Engine.ask('get', { path })); }
    catch (e) { toast('받지 못했습니다: ' + e.message); }
  },
  async remove(path) {
    if (!confirm(`${path} 를 지울까요? 되돌릴 수 없습니다.`)) return;
    try { this.set(await Engine.ask('rm', { path })); } catch (e) { toast('지우지 못했습니다: ' + e.message); }
  },
  async mount(handle) {
    try {
      handle = handle || await window.showDirectoryPicker({ id: 'mal', mode: 'readwrite' });
    } catch (e) { return; }
    try {
      if (handle.requestPermission && (await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') { toast('폴더 쓰기를 허락해야 합니다'); return; }
      Status.engine('busy', '폴더 읽는 중…');
      const listing = await Engine.ask('mount', { handle });
      this.mounted = handle.name;
      this.handle = handle;
      Engine.mounted = true;
      this.fresh.clear();
      this.set(listing);
      try { await DB.put('kv', handle, 'folder'); } catch (e) { /* 보관 못 함 */ }
      Status.engine('ready', Engine.readyText());
      toast(`${handle.name} 폴더를 연결했습니다 — 이제 read·save 가 이 폴더에서 일합니다`, 4200);
    } catch (e) {
      Status.engine('ready', Engine.readyText());
      toast('폴더를 연결하지 못했습니다: ' + e.message, 5000);
    }
  },
  async unmount() {
    try {
      const listing = await Engine.ask('unmount', {});
      this.mounted = null; this.handle = null; Engine.mounted = false;
      this.fresh.clear();
      this.set(listing);
      Status.engine('ready', Engine.readyText());
    } catch (e) { toast(e.message); }
  },
};
