// ───────────────────────── 찾기 조건(위쪽) ─────────────────────────
const SCOPES = [['both', '이름과 내용'], ['content', '내용만'], ['name', '이름만']];
const MODES = [['phrase', '문구 그대로'], ['all', '낱말 모두'], ['any', '낱말 하나라도']];
const SINCE = [[0, '언제든'], [1, '오늘'], [7, '7일 안에'], [30, '30일 안에'], [365, '1년 안에']];
const MODE_TIP = {
  phrase: '쓴 그대로(빈칸까지) 찾습니다',
  all: '빈칸으로 나눈 낱말이 한 파일에 모두 있으면 찾습니다. "따옴표"로 묶으면 한 낱말, 앞에 - 를 붙이면 그 낱말이 없는 파일만',
  any: '빈칸으로 나눈 낱말 중 하나라도 있으면 찾습니다. 앞에 - 를 붙이면 그 낱말이 없는 파일만',
};

// ───────── 폴더 칩(머리) ─────────
function renderRoots() {
  const box = $('#roots');
  box.replaceChildren();
  for (const r of S.roots) {
    const st = r.state;
    const hint = st === 'locked' ? '눌러서 다시 열기' : st === 'walking' ? '읽는 중' : st === 'gone' ? '찾을 수 없음' : r.partial ? '일부만' : '';
    box.append(h('div.root' + (st === 'locked' ? '.is-locked' : '') + (st === 'gone' ? '.is-gone' : '') + (st === 'walking' ? '.is-walking' : ''), null,
      h('button.root__main', {
        onclick: () => st === 'locked' ? unlockRoot(r) : rootDialog(r),
        title: st === 'locked' ? '이 폴더를 다시 읽도록 허락하기' : `${r.name}: 파일 ${fmtN(r.entries ? r.entries.length : 0)}개` + (r.realPath ? `\n${r.realPath}` : ''),
      }, icon(st === 'locked' ? 'lock' : 'folder', 16), h('span.root__name', { text: r.name }),
        st === 'ok' && r.entries ? h('span.root__n', { text: fmtN(r.entries.length) }) : null,
        hint ? h('span.root__hint', { text: hint }) : null),
      h('button.root__x', { onclick: () => removeRoot(r), 'aria-label': `${r.name} 폴더 빼기`, title: '이 폴더 빼기' }, icon('x', 14))));
  }
  const addBtn = h('button.addroot', { onclick: e => addFolderMenu(e.currentTarget), 'aria-haspopup': 'menu' }, icon('plus', 16), S.roots.length ? '폴더 더하기' : '폴더 고르기');
  box.append(addBtn);
}
function addFolderMenu(anchor) {
  const rec = S.recents.filter(r => !S.roots.some(x => x.dbId === r.id));
  const items = [{ label: canPickDir ? '새 폴더 고르기…' : '폴더 고르기…', icon: 'folder', act: pickFolder }];
  if (rec.length) { items.push('-'); for (const r of rec.slice(0, 8)) items.push({ label: r.name, sub: r.realPath || fmtDate(r.used), icon: 'refresh', act: () => openRecent(r) }); }
  items.push('-', { label: '파일 몇 개만 고르기…', icon: 'file', act: () => $('#fileInput').click() });
  openMenu(anchor, items);
}

// 작은 메뉴(단추 아래)
function openMenu(anchor, items) {
  closeMenu();
  const menu = h('div.menu', { role: 'menu' });
  for (const it of items) {
    if (it === '-') { menu.append(h('div.menu__sep', { role: 'separator' })); continue; }
    menu.append(h('button.menu__it', { role: 'menuitem', onclick: () => { closeMenu(); it.act(); } }, icon(it.icon, 16), h('span', null, h('b', { text: it.label }), it.sub ? h('small', { text: it.sub }) : null)));
  }
  document.body.append(menu);
  const r = anchor.getBoundingClientRect();
  const w = Math.min(320, innerWidth - 16);
  menu.style.minWidth = Math.min(w, Math.max(220, r.width)) + 'px';
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = (r.bottom + 6 + scrollY) + 'px';
  const first = $('.menu__it', menu);
  if (first) first.focus();
  menu.addEventListener('keydown', e => {
    const its = $$('.menu__it', menu), i = its.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); its[(i + 1) % its.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); its[(i - 1 + its.length) % its.length].focus(); }
    else if (e.key === 'Escape') { e.preventDefault(); closeMenu(); anchor.focus(); }
    else if (e.key === 'Tab') closeMenu();
  });
  setTimeout(() => document.addEventListener('pointerdown', menuOutside, true), 0);
}
function menuOutside(e) { if (!e.target.closest('.menu')) closeMenu(); }
function closeMenu() {
  const m = $('.menu');
  if (m) m.remove();
  document.removeEventListener('pointerdown', menuOutside, true);
}

// ───────── 찾을 문자열 칸 ─────────
function setQueryError(msg) {
  const el = $('#qerr');
  el.hidden = !msg;
  el.textContent = msg || '';
  $('#qform').classList.toggle('is-bad', !!msg);
  $('#q').setAttribute('aria-invalid', msg ? 'true' : 'false');
}
// 입력한 글 뒤에 형광펜: 낱말 방식이면 낱말마다, 빼는 낱말(-)은 줄을 그어서
function renderMirror() {
  const span = $('.qmirror span');
  if (!span) return;
  const text = $('#q').value;
  span.replaceChildren();
  if (!text) return;
  if (S.prefs.mode === 'phrase') {
    const lead = text.match(/^\s*/)[0], trail = text.slice(lead.length).match(/\s*$/)[0];
    const core = text.slice(lead.length, text.length - trail.length);
    span.append(lead, core ? h('mark', { text: core }) : '', trail);
  } else {
    const re = /(\s+)|(-?"[^"]*"?)|(\S+)/g;
    let m;
    while ((m = re.exec(text))) {
      if (m[1]) span.append(m[1]);
      else { const tok = m[0]; span.append(tok.length > 1 && tok[0] === '-' ? h('span.neg', { text: tok }) : h('mark', { text: tok })); }
    }
  }
  syncMirror();
}
function syncMirror() {
  const q = $('#q'), m = $('.qmirror span');
  if (m) m.style.transform = `translateX(${-q.scrollLeft}px)`;
}
function renderRecentQ() {
  $('#qlist').replaceChildren(...S.prefs.recentQ.map(q => h('option', { value: q })));
}

function setOpt(key, val) {
  S.prefs[key] = val;
  savePrefs();
  renderOpts();
  runSearch(false);
}
function renderOpts() {
  const p = S.prefs;
  $('#optCase').setAttribute('aria-pressed', String(p.cs));
  $('#optWord').setAttribute('aria-pressed', String(p.word));
  $('#optRe').setAttribute('aria-pressed', String(p.regex));
  segment($('#segScope'), SCOPES, p.scope, v => setOpt('scope', v));
  segment($('#segMode'), MODES, p.mode, v => { setOpt('mode', v); renderMirror(); }, MODE_TIP);
  const since = $('#since');
  if (!since.options.length) { for (const [v, t] of SINCE) since.append(h('option', { value: v }, t)); since.onchange = () => setOpt('since', +since.value); }
  since.value = String(p.since);
  $('#q').classList.toggle('is-re', p.regex);
}
// 라디오처럼 하나만 고르는 단추 묶음(← → 로 옮김)
function segment(box, opts, cur, onPick, tips) {
  box.replaceChildren(...opts.map(([v, t]) => h('button.seg__b', {
    type: 'button', role: 'radio', 'aria-checked': String(v === cur), tabIndex: v === cur ? 0 : -1, title: tips ? tips[v] : null,
    onclick: () => { if (v !== cur) onPick(v); },
    onkeydown: e => {
      const i = opts.findIndex(o => o[0] === cur);
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const nv = opts[(i + d + opts.length) % opts.length][0];
      onPick(nv);
      const b = $$('.seg__b', box)[opts.findIndex(o => o[0] === nv)];
      if (b) b.focus();
    },
  }, t)));
}

// ───────── 확장자 칩 ─────────
function renderChips() {
  const box = $('#chips'), p = S.prefs, sel = new Set(p.exts), cnt = S.extCount;
  const chip = x => h('button.chip' + (p.allFiles ? '.is-muted' : ''), {
    type: 'button', 'aria-pressed': String(sel.has(x)), onclick: () => toggleExt(x),
    title: (cnt.get(x) ? `이 폴더에 ${fmtN(cnt.get(x))}개` : '이 폴더에는 없음') + (p.allFiles ? ' (지금은 ‘모든 파일’)' : ''),
  }, h('span', { text: extLabel(x) }), cnt.get(x) ? h('span.chip__n', { text: fmtN(cnt.get(x)) }) : null);
  const shown = new Set(PRESET_MAIN);
  const kids = PRESET_MAIN.map(chip);
  for (const x of p.custom) {
    if (shown.has(x)) continue;
    shown.add(x);
    kids.push(h('span.chipgrp', null, chip(x), h('button.chip__x', { type: 'button', onclick: () => removeCustomExt(x), 'aria-label': `${extLabel(x)} 확장자 지우기`, title: '지우기' }, icon('x', 12))));
  }
  // 고른 것은 늘 보인다
  for (const x of p.exts) if (!shown.has(x)) { shown.add(x); kids.push(chip(x)); }
  const found = [...cnt.entries()].filter(([x]) => x && !shown.has(x) && !BIN_EXT.has(x) && !PRESET_MORE.includes(x) && /^[a-z0-9_+~-]{1,16}$/.test(x)).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([x]) => x);
  const more = PRESET_MORE.filter(x => !shown.has(x));
  if (p.moreExt) {
    for (const x of found) kids.push(chip(x));
    for (const x of more) kids.push(chip(x));
  }
  kids.push(h('button.chip.chip--act', { type: 'button', 'aria-expanded': String(p.moreExt), onclick: () => { p.moreExt = !p.moreExt; savePrefs(); renderChips(); } },
    p.moreExt ? '접기' : found.length ? `그 밖에 (이 폴더 ${found.length}가지 더)` : '그 밖에'));
  kids.push(h('button.chip.chip--act', { type: 'button', onclick: e => customExtInput(e.currentTarget) }, icon('plus', 13), '직접'));
  kids.push(h('button.chip.chip--all', { type: 'button', 'aria-pressed': String(p.allFiles), onclick: () => { p.allFiles = !p.allFiles; savePrefs(); renderChips(); runSearch(false); }, title: '확장자 상관없이 글자로 된 파일은 모두(그림·엑셀·압축 같은 파일은 뺌)' }, '모든 파일'));
  box.replaceChildren(...kids);
}
function toggleExt(x) {
  const p = S.prefs;
  if (p.allFiles) { p.allFiles = false; if (!p.exts.includes(x)) p.exts.push(x); }
  else if (p.exts.includes(x)) p.exts = p.exts.filter(y => y !== x);
  else p.exts.push(x);
  savePrefs(); renderChips(); runSearch(false);
}
function customExtInput(btn) {
  const inp = h('input.chipin', { type: 'text', 'aria-label': '더할 확장자(쉼표로 여럿)', placeholder: '예: lst, Rout', spellcheck: false, autocomplete: 'off' });
  btn.replaceWith(inp);
  inp.focus();
  let done = false;
  const commit = keep => {
    if (done) return;
    done = true;
    const p = S.prefs, bad = [], bin = [];
    for (let x of inp.value.split(/[\s,;]+/)) {
      x = x.trim().replace(/^\*?\.?/, '').toLowerCase();
      if (!x) continue;
      if (!/^[a-z0-9_+~-]{1,16}$/.test(x)) { bad.push(x); continue; }
      if (BIN_EXT.has(x)) { bin.push(x); continue; }
      if (!PRESET_MAIN.includes(x) && !p.custom.includes(x)) p.custom.push(x);
      if (!p.exts.includes(x)) p.exts.push(x);
      p.allFiles = false;
    }
    if (bin.length) toast(`${bin.join(', ')}: 그림·문서·압축 같은 파일은 내용을 찾을 수 없습니다`, 3600);
    else if (bad.length) toast(`확장자로 쓸 수 없는 글자가 있습니다: ${bad.join(', ')}`);
    savePrefs(); renderChips();
    if (keep) runSearch(false);
    const again = $$('#chips .chip--act').find(b => b.textContent.includes('직접'));
    if (again && keep) again.focus();
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(true); } else if (e.key === 'Escape') { e.preventDefault(); inp.value = ''; commit(false); } });
  inp.addEventListener('blur', () => commit(!!inp.value.trim()));
}
function removeCustomExt(x) {
  const p = S.prefs;
  p.custom = p.custom.filter(y => y !== x);
  p.exts = p.exts.filter(y => y !== x);
  savePrefs(); renderChips(); runSearch(false);
}

// ───────── 대화 상자 ─────────
function openDialog(title, body, foot, onClose) {
  const d = $('#dlg');
  d.replaceChildren(
    h('div.dlg__head', null, h('h2#dlgTitle', { text: title }), h('button.icbtn', { type: 'button', onclick: () => d.close(), 'aria-label': '닫기' }, icon('x', 20))),
    h('div.dlg__body', null, body),
    foot ? h('div.dlg__foot', null, foot) : null);
  d.onclose = () => { if (onClose) onClose(); };
  d.onclick = e => { if (e.target === d) d.close(); };
  if (!d.open) d.showModal();
  return d;
}

function rootDialog(r) {
  const n = r.entries ? r.entries.length : 0;
  const path = h('input#realPath', { type: 'text', value: r.realPath || '', placeholder: 'D:\\자료\\분석 처럼', spellcheck: false, autocomplete: 'off' });
  const info = [`파일 ${fmtN(n)}개`];
  if (r.walkedAt) info.push(`읽은 때 ${fmtDateFull(r.walkedAt).slice(11)}`);
  const kindTxt = r.kind === 'handle' ? '이 폴더는 찾을 때마다 다시 읽습니다.' : '이 폴더는 고를 때의 파일 목록입니다. 파일을 고쳤거나 새로 만들었으면 폴더를 다시 골라 주세요.';
  const body = [
    h('p', { text: info.join(', ') + (r.partial ? ' (다 읽지 못함)' : '') }),
    h('p.soft', { text: kindTxt }),
    r.errs && r.errs.length ? h('details.soft', null, h('summary', { text: `열지 못한 하위 폴더 ${r.errs.length}개` }), h('ul', null, r.errs.slice(0, 50).map(x => h('li', { text: `${x.path}: ${x.msg}` })))) : null,
    h('label.field', null, h('span', { text: '실제 위치 (경로 복사에 씀)' }), path),
    h('p.soft', { text: '브라우저는 폴더가 컴퓨터의 어디에 있는지 알려 주지 않습니다. 탐색기 주소 칸의 경로를 붙여 넣어 두면 ‘경로 복사’가 전체 경로를 줍니다.' }),
  ];
  const save = () => {
    const v = path.value.trim();
    if (v === (r.realPath || '')) return;
    r.realPath = v;
    if (r.dbId != null) DB.patch(r.dbId, { realPath: v }).then(loadRecents);
    renderRoots();
  };
  path.addEventListener('change', save);
  openDialog(`폴더 ‘${r.name}’`, body, [
    r.kind !== 'files' ? h('button.btn.btn--ghost', { type: 'button', onclick: () => { save(); $('#dlg').close(); S.staleAt = Date.now(); runSearch(false); } }, icon('refresh', 16), '다시 읽기') : null,
    h('button.btn.btn--ghost.btn--bad', { type: 'button', onclick: () => { $('#dlg').close(); removeRoot(r); } }, '이 폴더 빼기'),
    h('button.btn.btn--pri', { type: 'button', onclick: () => $('#dlg').close() }, '닫기'),
  ], save);
}

function settingsDialog() {
  const p = S.prefs;
  const before = JSON.stringify([p.skip, p.skipDot, p.maxMB, p.fallback]);
  const skip = h('textarea#setSkip', { rows: 3, spellcheck: false, value: p.skip });
  const dot = h('input#setDot', { type: 'checkbox', checked: p.skipDot });
  const max = h('select#setMax', null, [[1, '1MB'], [5, '5MB'], [20, '20MB'], [50, '50MB'], [200, '200MB'], [0, '한도 없음']].map(([v, t]) => h('option', { value: v, selected: p.maxMB === v }, t)));
  const fb = h('select#setEnc', null, [['euc-kr', '한국어 EUC-KR (CP949)'], ['shift_jis', '일본어 Shift_JIS'], ['gb18030', '중국어 간체 GB18030'], ['big5', '중국어 번체 Big5'], ['windows-1252', '서유럽 Windows-1252']].map(([v, t]) => h('option', { value: v, selected: p.fallback === v }, t)));
  const theme = h('div.seg', { role: 'radiogroup', 'aria-label': '화면' });
  const drawTheme = () => segment(theme, [['auto', '기기 따라'], ['light', '밝게'], ['dark', '어둡게']], p.theme, v => { p.theme = v; savePrefs(); applyTheme(); drawTheme(); });
  drawTheme();
  const body = [
    h('label.field', null, h('span', { text: '건너뛸 폴더 (쉼표로 나눔)' }), skip),
    h('label.check', null, dot, h('span', { text: '점(.)으로 시작하는 폴더도 건너뛰기 (.git, .Rproj.user 같은 숨은 폴더)' })),
    h('label.field', null, h('span', { text: '파일 크기 한도 (이보다 큰 파일은 건너뜀)' }), max),
    h('label.field', null, h('span', { text: 'UTF-8 이 아닌 파일을 읽을 인코딩' }), fb),
    h('p.soft', { text: 'UTF-8 과 UTF-16 은 저절로 알아봅니다. 윈도우에서 예전에 저장한 한글 파일은 대개 EUC-KR(CP949)입니다.' }),
    h('div.field', null, h('span', { text: '화면' }), theme),
    h('div.field', null, h('span', { text: '최근 폴더 기록' }),
      h('button.btn.btn--sm', { type: 'button', onclick: async () => { await DB.clear(); await loadRecents(); for (const r of S.roots) r.dbId = null; toast('최근 폴더 기록을 지웠습니다'); } }, '모두 지우기')),
    h('p.soft.ver', { text: `파일 찾기 v${APP_VER}` + (Pool.mode === 'worker' ? '' : ' (작업자 없이 찾는 중)') }),
  ];
  openDialog('설정', body, [h('button.btn.btn--pri', { type: 'button', onclick: () => $('#dlg').close() }, '닫기')], () => {
    p.skip = skip.value.trim();
    p.skipDot = dot.checked;
    p.maxMB = +max.value;
    p.fallback = fb.value;
    savePrefs();
    if (JSON.stringify([p.skip, p.skipDot, p.maxMB, p.fallback]) !== before) {
      if (p.skip !== JSON.parse(before)[0] || p.skipDot !== JSON.parse(before)[1]) {
        S.staleAt = Date.now();
        for (const r of S.roots) if (r.kind === 'files' && r.state === 'ok') walkRoot(r).then(() => { countExts(); renderChips(); });
      }
      runSearch(false);
    }
  });
}

function helpDialog() {
  const sec = (t, ...kids) => h('section.help__s', null, h('h3', { text: t }), kids);
  const ex = (q, t) => h('li', null, h('code', { text: q }), h('span', null, t));
  openDialog('도움말', [
    sec('이렇게 씁니다',
      h('ol', null,
        h('li', { text: '‘폴더 고르기’로 찾을 폴더를 고릅니다. 아래 폴더까지 모두 찾습니다. 폴더는 여러 개 더할 수 있습니다.' }),
        h('li', { text: '확장자 칩에서 찾을 파일 종류를 고릅니다. 칩의 숫자는 고른 폴더에 그 확장자 파일이 몇 개인지입니다.' }),
        h('li', { text: '찾을 문자열을 쓰면 바로 찾습니다. 찾은 줄을 누르면 오른쪽(휴대폰은 전체 화면)에 파일이 열립니다.' }))),
    sec('찾는 방법',
      h('ul.help__ex', null,
        ex('Aa', '대소문자를 가려서 찾습니다.'),
        ex('단어', '낱말 전체가 같을 때만 찾습니다. read 는 read_csv 와 맞지 않습니다.'),
        ex('.*', '정규식으로 찾습니다.'),
        ex('문구 그대로', '쓴 그대로(빈칸까지) 찾습니다.'),
        ex('낱말 모두', ['빈칸으로 나눈 낱말이 한 파일에 모두 있으면 찾습니다. ', h('code', { text: '"left join"' }), ' 처럼 따옴표로 묶으면 한 낱말, ', h('code', { text: '-test' }), ' 처럼 앞에 빼기표를 붙이면 그 낱말이 든 파일은 뺍니다.']),
        ex('낱말 하나라도', '낱말 중 하나라도 있으면 찾습니다.'))),
    sec('정규식 예',
      h('ul.help__ex', null,
        ex('^library\\(', '줄 첫머리의 library('),
        ex('read[._]csv', 'read.csv 와 read_csv 둘 다'),
        ex('SELECT\\s+\\*', 'SELECT 다음 빈칸 뒤 *'),
        ex('db(GetQuery|Execute)\\(', 'dbGetQuery( 또는 dbExecute('))),
    sec('글쇠',
      h('ul.help__ex', null,
        ex('/', '찾을 문자열 칸으로'),
        ex('Enter', '찾기(30초 넘게 지났으면 폴더를 다시 읽고)'),
        ex('Alt+C, Alt+W, Alt+R', '대소문자, 단어, 정규식 켜고 끄기'),
        ex('F3, Shift+F3', '파일 보기에서 다음, 이전 찾은 곳'),
        ex('Esc', '파일 보기 닫기'))),
    sec('알아 둘 것',
      h('ul', null,
        h('li', { text: '파일은 이 컴퓨터 안에서만 읽습니다. 인터넷으로 보내지 않고, 파일을 고치지도 않습니다.' }),
        h('li', { text: '한글 인코딩은 UTF-8, UTF-16, EUC-KR(CP949)을 저절로 알아봅니다. 그림·엑셀·압축 같은 파일은 건너뜁니다.' }),
        h('li', { text: '크롬·엣지에서는 고른 폴더를 기억해 두었다가 다음에 다시 엽니다(읽기 허락을 다시 물을 수 있습니다). 찾기를 누르거나 다른 창에 다녀오면 폴더를 다시 읽어 새로 만든 파일도 찾습니다.' }),
        h('li', { text: '파이어폭스·사파리·휴대폰에서는 고를 때의 파일 목록으로 찾습니다. 파일을 고쳤으면 폴더를 다시 골라 주세요.' }),
        h('li', { text: '브라우저는 폴더의 실제 위치(D:\\… 같은)를 알려 주지 않습니다. 폴더 칩을 눌러 실제 위치를 적어 두면 ‘경로 복사’가 전체 경로를 줍니다.' }))),
  ], [h('button.btn.btn--pri', { type: 'button', onclick: () => $('#dlg').close() }, '닫기')]);
}

function applyTheme() {
  const t = S.prefs.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else delete document.documentElement.dataset.theme;
}

// ───────── 처음 한 번: 칸·단추에 일 붙이기 ─────────
function setupControls() {
  $('.brand').prepend(brandMark());
  $('#btnHelp').append(icon('help', 20));
  $('#btnSet').append(icon('gear', 20));
  $('#btnHelp').onclick = helpDialog;
  $('#btnSet').onclick = settingsDialog;
  $('.qbox__ic').append(icon('search', 20));
  const q = $('#q');
  q.value = S.prefs.lastQ || '';
  q.addEventListener('input', () => { renderMirror(); liveSearch(); });
  q.addEventListener('scroll', syncMirror);
  for (const ev of ['keyup', 'click', 'select', 'focus']) q.addEventListener(ev, () => requestAnimationFrame(syncMirror));
  $('#qform').addEventListener('submit', e => { e.preventDefault(); runSearch(true); });
  $('#optCase').onclick = () => setOpt('cs', !S.prefs.cs);
  $('#optWord').onclick = () => setOpt('word', !S.prefs.word);
  $('#optRe').onclick = () => setOpt('regex', !S.prefs.regex);
  $('#dirInput').addEventListener('change', e => { const fl = e.target.files; if (fl && fl.length) addFilesRoot(fl); e.target.value = ''; });
  $('#fileInput').addEventListener('change', e => { const fl = e.target.files; if (fl && fl.length) addFilesRoot(fl, `고른 파일 ${fl.length}개`); e.target.value = ''; });
  renderOpts();
  renderChips();
  renderRecentQ();
  renderMirror();
}
// 머리의 작은 그림(앱 아이콘과 같은 모양)
function brandMark() {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 32 32'); s.setAttribute('width', '28'); s.setAttribute('height', '28'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<rect x="3" y="2" width="22" height="27" rx="2.5" class="bm-paper"/><rect x="3" y="8" width="22" height="5" class="bm-band"/><rect x="3" y="19" width="22" height="5" class="bm-band"/>' +
    '<rect x="6.5" y="14.2" width="13" height="4.6" rx="1.4" class="bm-hl"/><rect x="7" y="5" width="12" height="1.8" rx=".9" class="bm-ink"/><rect x="7" y="10" width="9" height="1.8" rx=".9" class="bm-ink"/><rect x="7.5" y="15.6" width="10" height="1.8" rx=".9" class="bm-ink"/><rect x="7" y="21" width="11" height="1.8" rx=".9" class="bm-ink"/>' +
    '<circle cx="22.5" cy="21.5" r="5.2" class="bm-lens"/><path d="M26.3 25.3l3.4 3.4" class="bm-handle"/>';
  return s;
}
