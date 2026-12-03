// ── 시작
let pendingRun = false, runSrc = '';

async function runProgram() {
  Menus.hide();
  const src = Editor.value;
  if (!src.trim()) { toast('먼저 프로그램을 써 주세요'); Editor.ta.focus(); return; }
  if (Engine.busy) return;
  if (!Engine.ready) { pendingRun = true; toast('파이썬 엔진이 준비되면 바로 실행합니다'); return; }
  Editor.clearError();
  let inputs = [];
  if (!Engine.jspi && /\bask(_text)?\b/.test(src)) {
    inputs = await InputDlg.open();
    if (inputs === null) return;
  }
  if (Progs.dirty) Progs.save();
  if (/horses\.csv/.test(src) && !Files.mounted) await Files.ensure('horses.csv', HORSES_CSV);
  runSrc = src;
  Output.begin(Progs.cur ? Progs.cur.name : '프로그램');
  if (Tabs.cur !== 'out') Tabs.show('out');
  $('#stopBtn').disabled = false;
  Files.fresh.clear();
  if (!Engine.run(src, inputs)) { $('#stopBtn').disabled = true; toast('엔진이 아직 준비되지 않았습니다'); }
}

async function restartEngine(note) {
  Engine.stop();
  if (note) toast(note);
  Engine.start(Files.mounted ? [] : await Files.stored());
}

async function stopRun() {
  if (!Engine.busy) return;
  Output.stopped();
  $('#stopBtn').disabled = true;
  await restartEngine();
}

// 고치다 멈추면 문법만 살짝 검사(커서가 있는 줄의 오류는 아직 쓰는 중일 수 있어 보이지 않음)
const liveCheck = debounce(async () => {
  if (!Engine.ready || Engine.busy || !Editor.value.trim()) return;
  const src = Editor.value;
  let r;
  try { r = await Engine.ask('check', { src }); } catch (e) { return; }
  if (!r || src !== Editor.value) return;
  if (r.err && r.err.line) {
    const focused = document.activeElement === Editor.ta;
    if (!focused || Editor.lineCol().line !== r.err.line) Editor.setError(r.err);
  } else if (Editor.err && Editor.err.kind === 'syntax') Editor.clearError();
}, 1300);

(async function main() {
  Settings.load();
  $('#ver').textContent = 'v' + APP_VER;
  await DB.open();
  Editor.init();
  Output.init();
  Tabs.init();
  PyView.init();
  await Files.init();
  await Progs.init();
  Examples.init();
  SettingsDlg.init();

  const change = Editor.onChange;
  Editor.onChange = () => { change(); if (Tabs.cur === 'py') PyView.refresh(); liveCheck(); };

  $('#runBtn').addEventListener('click', runProgram);
  $('#stopBtn').addEventListener('click', stopRun);
  $('#clearBtn').addEventListener('click', () => Output.clear());
  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'Enter') { e.preventDefault(); runProgram(); }
    else if (mod && (e.key === 's' || e.key === 'S')) { e.preventDefault(); Progs.download(); }
    else if (e.key === 'F1') { e.preventDefault(); Help.render(); Help.find(Editor.wordAt().word); }
    else if (e.key === 'Escape' && Engine.busy && !$('.o-ask') && document.activeElement === Editor.ta) { /* Esc 로 멈추지는 않음(실수 방지) */ }
  });

  Engine.on('out', (kind, data) => Output.add(kind, data));
  Engine.on('ask', prompt => Output.ask(prompt));
  Engine.on('rerun', pkg => Output.rerun(pkg));
  Engine.on('files', listing => Files.set(listing));
  Engine.on('done', m => {
    $('#stopBtn').disabled = true;
    Output.done(m, runSrc);
    if (m.err && m.err.line && runSrc === Editor.value) { Editor.setError(m.err); Editor.goTo(m.err.line, m.err.col || 1); }
    if (m.files) Files.set(m.files);
  });
  Engine.on('ready', async () => {
    if (Files.mounted && Files.handle) {
      const h0 = Files.handle;
      Files.mounted = null;
      await Files.mount(h0);
    }
    if (Tabs.cur === 'py') PyView.refresh();
    if (pendingRun) { pendingRun = false; runProgram(); }
  });
  Engine.on('fail', text => { if (pendingRun) { pendingRun = false; Output.begin('—'); Output.add('note', text); } });
  Engine.on('crash', () => { $('#stopBtn').disabled = true; });

  Engine.start(await Files.stored());
  window.MalApp = { Editor, Engine, Files, Progs, Output, Programs, Settings };   // 살펴보기·시험용

  if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
