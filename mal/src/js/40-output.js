// ── 결과 판: 실행마다 한 묶음(글·표·그림·파일·오류·물음)
const Output = {
  init() {
    this.box = $('#out');
    this.runNo = 0;
    this.cur = null;
    this.stick = true;
    const pane = $('#tab-out');
    pane.addEventListener('scroll', () => { this.stick = pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 40; });
    this.empty();
  },
  empty() {
    this.box.innerHTML = '';
    this.box.append(h('div', { class: 'out__empty' }, '실행하면 결과가 여기에 나옵니다.', h('br'), h('kbd', null, 'Ctrl'), ' + ', h('kbd', null, 'Enter'), ' 로도 실행할 수 있어요.'));
    this.cur = null;
  },
  clear() { this.runNo = 0; this.empty(); },
  begin(name) {
    const old = this.box.querySelector('.out__empty');
    if (old) old.remove();
    $$('.run', this.box).forEach(r => r.classList.add('is-old'));
    // 오래된 실행은 10개까지만
    const runs = $$('.run', this.box);
    if (runs.length >= 10) runs.slice(0, runs.length - 9).forEach(r => r.remove());
    this.runNo++;
    const run = h('section', { class: 'run' }, h('div', { class: 'run__head' }, `${this.runNo}번째 실행 · ${name} · ${clock()}`));
    this.box.append(run);
    this.cur = run;
    this.lastText = null;
    this.stick = true;
    this.scroll();
    return run;
  },
  target() { return this.cur || this.begin('—'); },
  scroll() {
    if (!this.stick) return;
    const pane = $('#tab-out');
    requestAnimationFrame(() => { pane.scrollTop = pane.scrollHeight; });
  },
  add(kind, data) {
    const t = this.target();
    if (kind === 'text' || kind === 'stderr') {
      const cls = kind === 'stderr' ? 'o-text o-text--err' : 'o-text';
      if (this.lastText && this.lastText.className === cls && this.lastText.textContent.length < 200000) {
        this.lastText.textContent += '\n' + data;
      } else {
        this.lastText = h('pre', { class: cls }, data);
        t.append(this.lastText);
      }
    } else {
      this.lastText = null;
      if (kind === 'table') t.append(this.table(data));
      else if (kind === 'image') t.append(this.image(data));
      else if (kind === 'file') t.append(this.file(data, false));
      else if (kind === 'deleted') t.append(this.file(data, true));
      else if (kind === 'note') t.append(h('p', { class: 'o-note' }, data));
    }
    this.scroll();
  },
  table(json) {
    let d;
    try { d = JSON.parse(json); } catch (e) { return h('pre', { class: 'o-text' }, json); }
    const num = d.num || [];
    const wrap = h('div', { class: 'o-tbl' });
    const tbl = h('table');
    const thead = h('thead', null, h('tr', null, d.cols.map((c, i) => h('th', { class: num[i] ? 'n' : null, scope: 'col' }, c))));
    const tbody = h('tbody');
    for (const r of d.rows) {
      if (r === null) { tbody.append(h('tr', { class: 'gap' }, h('td', { colspan: d.cols.length }, '⋯'))); continue; }
      tbody.append(h('tr', null, r.map((v, i) => h('td', { class: ((num[i] ? 'n' : '') + (v === '' ? ' na' : '')).trim() || null }, v === '' ? '—' : v))));
    }
    tbl.append(thead, tbody);
    wrap.append(h('div', { class: 'o-tbl__wrap' }, tbl));
    const shown = d.rows.filter(r => r !== null).length;
    wrap.append(h('div', { class: 'o-tbl__cap' }, `${d.n.toLocaleString()}줄 × ${d.cols.length}열` + (shown < d.n ? ` (${shown}줄만 보임 — 다 보려면 save(표, "결과.xlsx"))` : '')));
    return wrap;
  },
  image(b64) {
    this.imgNo = (this.imgNo || 0) + 1;
    const n = this.imgNo;
    const src = 'data:image/png;base64,' + b64;
    return h('figure', { class: 'o-img', style: 'margin:4px 0 10px' },
      h('img', { src, alt: `그림 ${n}`, loading: 'lazy' }),
      h('div', { class: 'o-img__bar' }, h('button', { class: 'lnk', onclick: () => download(`그림_${n}.png`, b64ToBytes(b64), 'image/png') }, '그림 받기 (PNG)')));
  },
  file(path, deleted) {
    const name = String(path).replace(/^\/home\/pyodide\/작업\//, '').replace(/^\/내폴더\//, '');
    const box = h('div', { class: 'o-file' }, deleted ? '지움' : '저장함', h('b', null, name));
    if (!deleted) box.append(h('button', { class: 'lnk', onclick: () => Files.download(name) }, '받기'));
    return box;
  },
  ask(prompt) {
    const t = this.target();
    this.lastText = null;
    const input = h('input', { type: 'text', autocomplete: 'off', 'aria-label': prompt || '값' });
    const form = h('form', { class: 'o-ask' }, h('label', null, prompt || '값을 넣어 주세요'), input, h('button', { class: 'btn btn--run', type: 'submit' }, '넣기'));
    form.addEventListener('submit', e => { e.preventDefault(); form.remove(); Engine.answer(input.value); });
    input.addEventListener('keydown', e => { if (e.key === 'Escape') { form.remove(); Engine.answer(null); } });
    t.append(form);
    Tabs.show('out');
    this.stick = true;
    this.scroll();
    setTimeout(() => input.focus(), 30);
  },
  rerun(pkg) {
    if (!this.cur) return;
    const head = this.cur.querySelector('.run__head');
    this.cur.innerHTML = '';
    this.cur.append(head, h('p', { class: 'o-note' }, `${pkg} 라이브러리를 불러와 처음부터 다시 실행합니다…`));
    this.lastText = null;
  },
  done(m, src) {
    const t = this.target();
    $$('.o-ask', t).forEach(f => f.remove());
    this.lastText = null;
    if (m.err) t.append(this.error(m.err, src));
    else t.append(h('p', { class: 'o-done is-ok' }, `끝 · ${fmtMs(m.ms || 0)}`));
    this.scroll();
  },
  stopped() {
    const t = this.target();
    $$('.o-ask', t).forEach(f => f.remove());
    t.append(h('p', { class: 'o-done' }, '멈췄습니다. 엔진을 다시 준비합니다…'));
    this.scroll();
  },
  error(err, src) {
    const box = h('div', { class: 'o-err', role: 'alert' });
    const head = h('div', { class: 'o-err__t' }, err.kind === 'syntax' ? '문법 오류' : '오류');
    if (err.line) head.append(h('button', { class: 'lnk', onclick: () => Editor.goTo(err.line, err.col || 1) }, `${err.line}번째 줄`));
    box.append(head, h('div', null, h('b', null, err.msg)));
    if (err.line && src) {
      const line = (src.split('\n')[err.line - 1] || '').replace(/\t/g, '  ');
      const code = h('div', { class: 'o-err__code' });
      if (err.col && err.col <= line.length + 1) {
        const c0 = err.col - 1;
        const mm = line.slice(c0).match(/^([\wÀ-￿]+|"[^"]*"?|\S)/);
        const c1 = c0 + (mm ? mm[0].length : 1);
        code.append(line.slice(0, c0), h('u', null, line.slice(c0, c1) || ' '), line.slice(c1));
      } else code.textContent = line;
      box.append(code);
    }
    if (err.hint) box.append(h('div', { class: 'o-err__hint' }, err.hint));
    if (err.calls && err.calls.length) box.append(h('div', { class: 'o-err__calls' }, '부른 곳: ' + err.calls.map(([n, l]) => `${n} 는 ${l}번째 줄`).join(' ← ')));
    const bar = h('div', { class: 'o-err__bar' });
    bar.append(h('button', { class: 'lnk', onclick: () => AI.explainError(err, src) }, 'AI 에게 설명 듣기'));
    box.append(bar);
    return box;
  },
};
