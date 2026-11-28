// 화면: 첫 화면(재는 방법·말 목록·내보내기), 말 한 마리(기록·그래프), 저장, 설정, 도움말. 휴대폰 ‘뒤로’는 history 로.
const UI = (() => {
  let cur = { s: 'home' };
  let arOk = false, arWhy = '', arEnv = {}, triedHere = false;
  let ctxName = '';                 // 말 화면에서 재기 시작하면 저장할 때 마명을 미리 넣는다
  let urls = [];                    // 기록 사진 미리보기 주소(다시 그릴 때 놓아 준다)
  let saving = null;                // 저장 대화상자에 넣은 측정

  // ── 이동 ──
  function show(st) {
    cur = st;
    for (const sec of $$('.screen')) sec.hidden = sec.dataset.screen !== st.s;
    window.scrollTo(0, 0);
    if (st.s === 'home') renderHome();
    else if (st.s === 'horse') renderHorse(st.id);
    else if (st.s === 'settings') renderSettings();
    else if (st.s === 'photo') Photo.enter(!!st.mark);
    if (st.s !== 'horse') ctxName = '';
  }
  // back: 이 화면으로 오기 전 화면(사진 저장 뒤 같은 말 화면으로 돌아갈 때 씀). 바꿔 넣기(replace)는 이어받는다.
  function go(s, extra = {}, replace = false) {
    const back = replace ? (history.state && history.state.back) : { s: cur.s, id: cur.id };
    const st = { s, ...extra, back };
    if (replace) history.replaceState(st, ''); else history.pushState(st, '');
    show(st);
  }
  function onPop(e) {
    const st = e.state || { s: 'home' };
    for (const d of $$('dialog[open]')) if (d.id !== st.dlg) d.close();
    const same = st.s === cur.s && st.id === cur.id && !!st.mark === !!cur.mark;
    if (!same) show(st);
  }
  // 대화상자를 닫고, 대화상자가 넣은 기록이 빠질 때까지 기다린다(그다음에 화면을 옮겨야 순서가 꼬이지 않음)
  function closeDialog(d) {
    return new Promise(res => {
      if (!d.open) return res();
      const needBack = history.state && history.state.dlg === d.id;
      if (needBack) addEventListener('popstate', () => setTimeout(res, 0), { once: true });
      d.close();
      if (!needBack) res();
    });
  }

  // ── 첫 화면 ──
  async function renderHome() {
    const horses = (await DB.horses()).sort(byName);
    const recs = await DB.records();
    const last = new Map(), cnt = new Map();
    for (const r of recs) {
      cnt.set(r.horseId, (cnt.get(r.horseId) || 0) + 1);
      const p = last.get(r.horseId);
      if (!p || DB.byDate(p, r) < 0) last.set(r.horseId, r);
    }
    const ol = $('#herd');
    ol.textContent = '';
    for (const hz of horses) {
      const r = last.get(hz.id), n = cnt.get(hz.id) || 0;
      ol.append(h('li', null, h('button', { class: 'horse-row', type: 'button', onclick: () => go('horse', { id: hz.id }) },
        h('span', null, h('span', { class: 'hn', text: hz.name }), h('span', { class: 'hm', text: r ? `${fmtDate(r.date)} 측정, 기록 ${n}건` : '기록 없음' })),
        h('span', { class: 'hv' }, r ? fmtCm(r.cm) : '–', h('small', { text: 'cm' })))));
    }
    $('#herdCount').textContent = horses.length ? `${horses.length}마리` : '';
    $('#herdEmpty').hidden = horses.length > 0;
  }
  function setArSupport(ok, why, short, env) {
    arOk = ok; arWhy = why || ''; arEnv = env || {};
    const good = ok && !short;                 // 삼성 인터넷: 되긴 하지만 크롬을 권함 → 강조하지 않음
    $('#wAr').classList.toggle('primary', good);
    $('#wAr').classList.toggle('off', !ok);
    $('#wAr').classList.toggle('warn', ok && !!short);
    $('#wPhoto').classList.toggle('primary', !ok);
    $('.ways').classList.toggle('no-ar', !ok);
    $('#wArD').textContent = short || '카메라로 바닥과 기갑을 찍으면 바로 잽니다';
  }
  async function startAr() {
    const toChrome = arEnv.android && !arEnv.chrome;    // 삼성 인터넷·앱 안 브라우저 → 크롬으로 열 수 있음
    if (!arOk) {
      if (toChrome && (arEnv.inApp || arEnv.samsung)) {
        if (await choose(arWhy, [['chrome', '크롬으로 열기', 'primary']], '닫기') === 'chrome') openInChrome();
      } else toast(arWhy || 'AR을 쓸 수 없습니다', 4200);
      return;
    }
    if (arEnv.samsung && !triedHere) {
      const v = await choose(arWhy, [['here', '여기서 해 보기', ''], ['chrome', '크롬으로 열기', 'primary']], '');
      if (v === 'chrome') { openInChrome(); return; }
      if (v !== 'here') return;
      triedHere = true;
    }
    // 사용자 동작(누르기) 안에서 바로 세션을 연다: 이 앞에서 시간이 걸리는 일을 하지 않는다
    AR.start().catch(e => {
      console.warn(e);
      const n = e && e.name, m = String(e && e.message || e);
      let msg;
      if (n === 'NotSupportedError') msg = 'AR을 시작할 수 없습니다. ‘Google Play 서비스 AR’을 설치·업데이트해 주세요.';
      else if (n === 'NotAllowedError' || n === 'SecurityError') msg = '카메라·주변 인식을 허용해야 AR을 쓸 수 있습니다. 주소창 옆 자물쇠 → 권한에서 허용하세요.';
      else if (n === 'InvalidStateError' && /active/i.test(m)) msg = 'AR이 이미 열리는 중이거나 멈췄습니다. 앱을 완전히 닫았다가 다시 여세요.';
      else msg = 'AR을 시작하지 못했습니다: ' + m;
      if (toChrome) choose(msg + ' 크롬에서 여는 것을 권합니다.', [['chrome', '크롬으로 열기', 'primary']], '닫기').then(v => { if (v === 'chrome') openInChrome(); });
      else toast(msg, 5000);
    });
  }

  // ── 말 한 마리 ──
  async function renderHorse(id) {
    const hz = await DB.horse(id);
    if (!hz) { go('home', {}, true); return; }
    ctxName = hz.name;
    $('#hName').textContent = hz.name;
    document.title = hz.name + ' – 체고 측정기';
    const recs = (await DB.recordsOf(id)).sort(DB.byDate);
    const lastR = recs[recs.length - 1];
    $('#hLatest').textContent = lastR ? fmtCm(lastR.cm) : '–';
    let meta = lastR ? `${fmtDate(lastR.date)} ${METHOD[lastR.method] || ''} 측정` : '아직 기록이 없습니다';
    if (recs.length > 1) {
      const d = Geom.round1(lastR.cm - recs[recs.length - 2].cm);
      meta += d === 0 ? ', 지난번과 같음' : `, 지난번보다 ${d > 0 ? '+' : '−'}${fmtCm(Math.abs(d))} cm`;
    }
    $('#hLatestMeta').textContent = meta;
    drawChart(recs);
    $('#hCount').textContent = recs.length ? `${recs.length}건` : '';
    for (const u of urls) URL.revokeObjectURL(u);
    urls = [];
    const ol = $('#hRecs');
    ol.textContent = '';
    for (const r of recs.slice().reverse()) {
      const parts = [];
      if (r.samples && r.samples.length > 1) parts.push(`${r.samples.length}번 잼: ${r.samples.map(fmtCm).join(', ')}`);
      if (r.meta && r.meta.stickCm) parts.push(`막대 ${fmtCm(r.meta.stickCm)} cm${r.meta.corrected ? ', 기울기 보정' : ''}`);
      if (r.memo) parts.push(r.memo);
      let thumb = null;
      if (r.photo instanceof Blob) {
        const u = URL.createObjectURL(r.photo);
        urls.push(u);
        thumb = h('button', { class: 'rthumb', type: 'button', 'aria-label': '사진 크게 보기', onclick: () => viewPhoto(u) }, h('img', { src: u, alt: '' }));
      }
      ol.append(h('li', null,
        h('div', null, h('div', { class: 'rv' }, fmtCm(r.cm), h('small', { text: 'cm' })),
          h('div', { class: 'rd' }, h('span', { text: fmtDate(r.date) }), h('span', { class: 'tag', text: METHOD[r.method] || r.method }))),
        thumb || h('span'),
        h('button', { class: 'ibtn rdel', type: 'button', 'aria-label': '이 기록 지우기', onclick: () => delRecord(r) }, svgIcon('i-trash')),
        parts.length ? h('p', { class: 'rs', text: parts.join(' / ') }) : null));
    }
  }
  const svgIcon = id => { const e = s('svg', { class: 'i' }, s('use', { href: '#' + id })); return e; };
  function viewPhoto(u) { $('#viewImg').src = u; openDialog($('#dlgPhoto')); }
  async function delRecord(r) {
    if (!await ask(`이 기록을 지울까요?\n${fmtDate(r.date)}  ${fmtCm(r.cm)} cm`, '지우기', true)) return;
    await DB.deleteRecord(r.id);
    toast('기록을 지웠습니다');
    renderHorse(r.horseId);
  }
  // 체고 변화 그래프(측정일 순)
  function drawChart(recs) {
    const fig = $('#hChart');
    fig.textContent = '';
    const days = new Set(recs.map(r => r.date));
    if (recs.length < 2 || days.size < 2) { fig.hidden = true; return; }
    fig.hidden = false;
    const W = 340, H = 150, L = 36, R = 12, T = 12, B = 26;
    const t = r => Date.parse(r.date + 'T00:00:00');
    const t0 = t(recs[0]), t1 = t(recs[recs.length - 1]);
    let lo = Math.min(...recs.map(r => r.cm)), hi = Math.max(...recs.map(r => r.cm));
    const span = Math.max(4, hi - lo);
    const step = span > 30 ? 10 : span > 12 ? 5 : span > 6 ? 2 : 1;
    lo = Math.floor((lo - span * 0.15) / step) * step;
    hi = Math.ceil((hi + span * 0.15) / step) * step;
    const X = r => L + (W - L - R) * (t(r) - t0) / Math.max(1, t1 - t0);
    const Y = v => T + (H - T - B) * (hi - v) / (hi - lo);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `체고 변화: ${fmtDate(recs[0].date)} ${fmtCm(recs[0].cm)} cm에서 ${fmtDate(recs[recs.length - 1].date)} ${fmtCm(recs[recs.length - 1].cm)} cm` });
    for (let v = lo; v <= hi + 1e-9; v += step) {
      svg.append(s('line', { class: 'ax', x1: L, x2: W - R, y1: Y(v), y2: Y(v) }));
      svg.append(s('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, String(v)));
    }
    const pts = recs.map(r => `${X(r).toFixed(1)},${Y(r.cm).toFixed(1)}`).join(' ');
    svg.append(s('polyline', { class: 'ln', points: pts }));
    recs.forEach((r, i) => svg.append(s('circle', { class: 'pt' + (i === recs.length - 1 ? ' last' : ''), cx: X(r), cy: Y(r.cm), r: 3.6 })));
    const short = d => d.slice(2).replace(/-/g, '.');
    svg.append(s('text', { class: 'k', x: L, y: H - 6 }, short(recs[0].date)));
    svg.append(s('text', { class: 'k', x: W - R, y: H - 6, 'text-anchor': 'end' }, short(recs[recs.length - 1].date)));
    fig.append(svg);
  }
  async function renameHorse() {
    const hz = await DB.horse(cur.id);
    const name = await askText('새 마명', hz.name);
    if (!name || name === hz.name) return;
    const other = await DB.horseByName(name);
    if (other) {
      if (!await ask(`‘${name}’이(가) 이미 있습니다. 두 말의 기록을 ‘${name}’ 하나로 합칠까요?`, '합치기')) return;
      for (const r of await DB.recordsOf(hz.id)) { r.horseId = other.id; await DB.saveRecord(r); }
      await DB.deleteHorse(hz.id);
      toast('기록을 합쳤습니다');
      go('horse', { id: other.id }, true);
      return;
    }
    hz.name = name;
    await DB.saveHorse(hz);
    renderHorse(hz.id);
  }
  async function deleteHorse() {
    const hz = await DB.horse(cur.id);
    const n = (await DB.recordsOf(hz.id)).length;
    if (!await ask(`‘${hz.name}’과(와) 기록 ${n}건을 모두 지울까요? 되돌릴 수 없습니다.`, '모두 지우기', true)) return;
    await DB.deleteHorse(hz.id);
    toast(`${hz.name}을(를) 지웠습니다`);
    history.back();
  }

  // ── 저장 ──
  // m: { cm, method: 'ar'|'photo'|'manual', samples, photo(Blob), meta }
  async function openSave(m) {
    saving = m;
    const d = $('#dlgSave');
    $('#svErr').hidden = true;
    const names = (await DB.horses()).sort(byName);
    const dl = $('#nameList');
    dl.textContent = '';
    for (const hz of names) dl.append(h('option', { value: hz.name }));
    $('#svName').value = m.name || ctxName || '';
    $('#svDate').value = today();
    $('#svCm').value = Number.isFinite(m.cm) ? fmtCm(m.cm) : '';
    $('#svMemo').value = '';
    $('#svMethod').textContent = METHOD[m.method];
    let note = '';
    if (m.method === 'ar') note = m.samples.length > 1 ? `${m.samples.length}번 잰 평균: ${m.samples.map(fmtCm).join(', ')} (차이 ${fmtCm(Geom.spread(m.samples))} cm)` : '1번 잼';
    else if (m.method === 'photo') note = `막대 ${fmtCm(m.meta.stickCm)} cm 기준` + (m.meta.corrected ? `, 휴대폰 기울기 보정함(보정 전 ${fmtCm(m.meta.linearCm)} cm)` : '');
    else note = '측정봉(체고계)으로 잰 값을 넣으세요';
    $('#svSamples').textContent = note;
    syncSaveVal();
    openDialog(d);
    setTimeout(() => ($('#svName').value ? $('#svCm') : $('#svName')).focus(), 60);
  }
  function syncSaveVal() {
    const v = parseFloat(String($('#svCm').value).replace(',', '.')), b = $('#svVal');
    b.textContent = Number.isFinite(v) ? fmtCm(v) : '000.0';
    b.classList.toggle('empty', !Number.isFinite(v));
  }
  async function submitSave(e) {
    e.preventDefault();
    const err = msg => { const p = $('#svErr'); p.textContent = msg; p.hidden = false; };
    const name = $('#svName').value.trim().replace(/\s+/g, ' ');
    const cm = parseFloat(String($('#svCm').value).replace(',', '.'));
    const date = $('#svDate').value || today();
    if (!name) { err('마명을 넣으세요.'); $('#svName').focus(); return; }
    if (!(cm >= 50 && cm <= 250)) { err('체고는 50~250 cm 사이로 넣으세요.'); $('#svCm').focus(); return; }
    const m = saving || { method: 'manual' };
    const hz = await DB.horseByName(name) || await DB.addHorse(name);
    await DB.addRecord({ horseId: hz.id, date, cm: Geom.round1(cm), method: m.method, samples: m.samples || [Geom.round1(cm)], memo: $('#svMemo').value.trim(), photo: m.photo || null, meta: m.meta || null });
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (x) { /* 없음 */ }
    saving = null;
    await closeDialog($('#dlgSave'));
    toast(`${name} ${fmtCm(cm)} cm 저장했습니다`);
    if (cur.s === 'photo') {
      // 사진 화면은 기록에서 빼고 말 화면으로: 그 말 화면에서 왔으면 거기로 돌아가고, 아니면 사진 자리에 말 화면
      Photo.reset();
      const back = history.state && history.state.back;
      if (back && back.s === 'horse' && back.id === hz.id) history.back();
      else go('horse', { id: hz.id }, true);
    }
    else if (cur.s === 'horse' && cur.id === hz.id) renderHorse(hz.id);
    else go('horse', { id: hz.id });
  }

  // ── 내보내기·백업 ──
  // 휴대폰이면 ‘휴대폰에 저장’과 ‘공유’ 중 고르고, 컴퓨터면 바로 내려받는다
  async function deliver(blob, name, title) {
    const f = new File([blob], name, { type: blob.type });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [f] })) && matchMedia('(pointer: coarse)').matches;
    let how = 'save';
    if (canShare) how = await choose(`${name}`, [['share', '공유(카카오톡·메일)', ''], ['save', '휴대폰에 저장', 'primary']]);
    if (!how) return false;
    if (how === 'share' && await shareFile(blob, name, title)) return true;
    download(blob, name);
    toast('다운로드 폴더에 저장했습니다');
    return true;
  }
  const safeName = t => t.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40);
  async function exportCsv(horseId) {
    const horses = await DB.horses(), recs = await DB.records();
    const hs = horseId ? horses.filter(x => x.id === horseId) : horses;
    const n = recs.filter(r => hs.some(x => x.id === r.horseId)).length;
    if (!n) { toast('내보낼 기록이 없습니다'); return; }
    const blob = new Blob([buildCsv(hs, recs)], { type: 'text/csv;charset=utf-8' });
    await deliver(blob, horseId ? `체고기록_${safeName(hs[0].name)}_${stamp()}.csv` : `체고기록_${stamp()}.csv`, '체고 기록');
  }
  async function backup() {
    if (!(await DB.records()).length) { toast('백업할 기록이 없습니다'); return; }
    const blob = new Blob([await buildBackup()], { type: 'application/json' });
    if (await deliver(blob, `체고기록_백업_${stamp()}.json`, '체고 기록 백업')) DB.setKV('lastBackup', new Date().toISOString());
  }
  async function restore(file) {
    try {
      const r = await restoreBackup(await file.text());
      toast(`말 ${r.horses}마리, 기록 ${r.records}건을 불러왔습니다`, 3500);
    } catch (e) { toast(e.message || String(e), 4000); }
    if (cur.s === 'home') renderHome();
  }

  // ── 설정 ──
  async function renderSettings() {
    $('#sRepeats').value = String(SET.repeats);
    $('#sOffset').value = SET.arOffsetCm;
    $('#sStick').value = SET.stickCm;
    $('#sMid').value = SET.midCm;
    const horses = await DB.horses(), recs = await DB.records();
    const photos = recs.filter(r => r.photo).length;
    let txt = `말 ${horses.length}마리, 기록 ${recs.length}건, 사진 ${photos}장`;
    try {
      const est = navigator.storage && navigator.storage.estimate && await navigator.storage.estimate();
      if (est && est.usage != null) txt += ` (약 ${(est.usage / 1048576).toFixed(1)} MB 사용)`;
    } catch (e) { /* 없음 */ }
    const lb = await DB.getKV('lastBackup', null);
    txt += lb ? `. 마지막 백업 ${fmtDate(lb.slice(0, 10))}.` : '. 아직 백업하지 않았습니다.';
    $('#sStore').textContent = txt;
  }
  function numSetting(id, key, lo, hi) {
    $(id).addEventListener('change', e => {
      const v = parseFloat(String(e.target.value).replace(',', '.'));
      if (Number.isFinite(v) && v >= lo && v <= hi) { SET[key] = v; saveSettings(); }
      else e.target.value = SET[key];
      if (key === 'stickCm' || key === 'midCm') Photo.syncFields();
    });
  }

  function init() {
    addEventListener('popstate', onPop);
    for (const b of $$('[data-back]')) b.addEventListener('click', () => history.back());
    $('#bHelp').onclick = () => go('help');
    $('#bSettings').onclick = () => go('settings');
    $('#wAr').onclick = startAr;
    $('#wPhoto').onclick = () => go('photo');
    $('#wManual').onclick = () => openSave({ method: 'manual', cm: NaN });
    $('#hAr').onclick = startAr;
    $('#hPhoto').onclick = () => go('photo');
    $('#hManual').onclick = () => openSave({ method: 'manual', cm: NaN });
    $('#hCsv').onclick = () => exportCsv(cur.id);
    $('#hRename').onclick = renameHorse;
    $('#hDelete').onclick = deleteHorse;
    $('#bCsv').onclick = () => exportCsv(null);
    $('#bBackup').onclick = backup;
    $('#bRestore').onclick = () => $('#fileBackup').click();
    $('#fileBackup').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); };
    $('#saveForm').addEventListener('submit', submitSave);
    $('#svCancel').onclick = () => { saving = null; closeDialog($('#dlgSave')); };
    $('#svCm').addEventListener('input', syncSaveVal);
    $('#sRepeats').onchange = e => { SET.repeats = +e.target.value; saveSettings(); };
    numSetting('#sOffset', 'arOffsetCm', 0, 40);
    numSetting('#sStick', 'stickCm', 20, 400);
    numSetting('#sMid', 'midCm', 0, 400);
    const st = history.state && history.state.s ? { s: history.state.s, id: history.state.id } : { s: 'home' };
    history.replaceState(st, '');
    show(st);
  }
  return { init, go, show, openSave, setArSupport, renderHome, closeDialog, get cur() { return cur; }, exportCsv };
})();
