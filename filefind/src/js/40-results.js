// ───────────────────────── 결과 그리기 ─────────────────────────
const SORTS = [['path', '경로 순'], ['recent', '최근 고친 순'], ['count', '많이 찾은 순'], ['name', '이름 순'], ['size', '큰 파일 순']];
const ROWS_FIRST = 5;   // 파일마다 처음에 보여 줄 찾은 줄

const pathKey = x => x.e.root.name + '/' + x.e.path;
const CMP = {
  path: (a, b) => natCmp(pathKey(a), pathKey(b)),
  recent: (a, b) => b.e.mtime - a.e.mtime || natCmp(pathKey(a), pathKey(b)),
  count: (a, b) => b.count - a.count || natCmp(pathKey(a), pathKey(b)),
  name: (a, b) => natCmp(a.e.name, b.e.name) || natCmp(pathKey(a), pathKey(b)),
  size: (a, b) => b.e.size - a.e.size || natCmp(pathKey(a), pathKey(b)),
};
// 정렬은 기억해 두고, 새로 들어온 것만 제자리에 끼워 넣는다(찾는 동안 여러 번 그리므로)
function sortedHits() {
  const R = S.R;
  if (!R) return [];
  const cmp = CMP[S.prefs.sort] || CMP.path;
  if (R.sortedBy !== S.prefs.sort || !R.sorted) { R.sorted = R.hits.slice().sort(cmp); R.sortedBy = S.prefs.sort; R.sortedN = R.hits.length; return R.sorted; }
  for (let i = R.sortedN; i < R.hits.length; i++) {
    const x = R.hits[i], a = R.sorted;
    let lo = 0, hi = a.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cmp(a[mid], x) <= 0) lo = mid + 1; else hi = mid; }
    a.splice(lo, 0, x);
  }
  R.sortedN = R.hits.length;
  return R.sorted;
}

let renderTimer = 0, lastRender = 0;
function scheduleRender() {
  if (renderTimer) return;
  const wait = Math.max(0, 150 - (performance.now() - lastRender));
  renderTimer = setTimeout(() => { renderTimer = 0; renderResults(); }, wait);
}

// 폴더를 읽는 동안 상태 줄만 고친다
function walkStatus(root, n) {
  const el = $('#status .st__text');
  if (el) el.textContent = `폴더 읽는 중… ‘${root.name}’에서 파일 ${fmtN(n)}개`;
}

let itemEls = new WeakMap(), itemsFor = null;
function renderResults() {
  clearTimeout(renderTimer); renderTimer = 0;
  lastRender = performance.now();
  const box = $('#results');
  document.body.classList.toggle('has-roots', S.roots.length > 0);
  if (!S.roots.length) { box.replaceChildren(emptyState()); $('#q').placeholder = '찾을 문자열 (폴더를 먼저 고르세요)'; return; }
  $('#q').placeholder = '찾을 문자열 (예: read_csv, SELECT, 고객)';
  const R = S.R;
  if (itemsFor !== R) { itemEls = new WeakMap(); itemsFor = R; }
  const before = [], after = [];
  const locked = S.roots.filter(r => r.state === 'locked');
  if (locked.length) before.push(h('div.note.note--lock', null, icon('lock', 18),
    h('span', { text: `지난번에 고른 폴더 ${locked.map(r => `‘${r.name}’`).join(', ')}를 다시 읽으려면 허락이 필요합니다.` }),
    h('button.btn.btn--sm', { onclick: unlockAll }, '다시 열기')));
  const gone = S.roots.filter(r => r.state === 'gone');
  if (gone.length) before.push(h('div.note.note--bad', null, h('span', { text: `${gone.map(r => `‘${r.name}’`).join(', ')} 폴더를 찾을 수 없습니다. 옮겨졌거나 지워졌으면 빼고 다시 고르세요.` })));
  before.push(h('div#status.st', { role: 'status', 'aria-live': 'polite' }));
  const live = R && (R.state === 'search' || R.state === 'done');
  if (live && (R.hits.length || R.list)) before.push(toolsEl());
  // 목록(ol)은 그대로 두고 안만 고친다 → 찾는 동안 다시 그려도 초점·스크롤이 덜 흔들린다
  let list = $('ol.hits', box);
  if (!list) list = h('ol.hits', { 'aria-label': '찾은 파일' });
  list.classList.toggle('is-old', !live);
  if (live) {
    const hits = sortedHits();
    const shown = hits.slice(0, S.showN);
    let cur = list.firstChild;
    shown.forEach((hit, i) => {
      let el = itemEls.get(hit);
      if (!el || el.dataset.v !== hitVersion(hit)) {
        const nel = fileEl(hit);
        if (el && el.parentNode === list) { if (cur === el) cur = nel; el.replaceWith(nel); }
        el = nel; itemEls.set(hit, el);
      }
      el.classList.toggle('is-band', i % 2 === 1);
      if (el === cur) cur = cur.nextSibling;
      else list.insertBefore(el, cur);
    });
    while (cur) { const nx = cur.nextSibling; cur.remove(); cur = nx; }
    if (hits.length > shown.length) after.push(h('button.btn.btn--ghost.more', { onclick: () => { S.showN += 200; renderResults(); } }, `파일 ${fmtN(hits.length - shown.length)}개 더 보기`));
    if (R.state === 'done' && !hits.length) after.push(noneEl(R));
    if (R.state === 'done' && R.skipped.length) after.push(skippedEl(R));
  } else if (!R) list.replaceChildren();
  for (const ch of [...box.children]) if (ch !== list) ch.remove();
  if (list.parentNode !== box) box.append(list);
  for (const p of before) box.insertBefore(p, list);
  for (const p of after) box.append(p);
  renderStatus();
}
const hitVersion = hit => [S.openFiles.has(hit.e.id) ? 1 : 0, S.shutFiles.has(hit.e.id) ? 1 : 0, S.roots.length > 1 ? 1 : 0, S.V && S.V.e === hit.e ? 1 : 0].join('');

function renderStatus() {
  const el = $('#status');
  if (!el) return;
  const R = S.R;
  el.replaceChildren();
  const walking = S.roots.find(r => r.state === 'walking');
  if (walking || (R && R.state === 'walk')) {
    el.append(h('span.st__text', { text: walking ? `폴더 읽는 중… ‘${walking.name}’` : '폴더 읽는 중…' }), stopBtn());
    return;
  }
  if (!R) {
    if (!activeRoots().length) el.append(h('span.st__text', { text: '열린 폴더가 없습니다' }));
    return;
  }
  if (R.state === 'meta') { el.append(h('span.st__text', { text: `파일 정보 읽는 중… ${fmtN(R.metaDone || 0)} / ${fmtN(R.metaN || 0)}` }), stopBtn()); return; }
  const nFiles = R.hits.length, nPlaces = R.hits.reduce((s, x) => s + x.count, 0);
  if (R.state === 'search') {
    const pct = R.total ? Math.round(R.done / R.total * 100) : 0;
    el.append(h('div.st__bar', { role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': '찾은 정도' }, h('i', { style: { width: pct + '%' } })),
      h('span.st__text', { text: `찾는 중… 파일 ${fmtN(R.done)} / ${fmtN(R.total)}` + (nFiles ? `, ${fmtN(nFiles)}개에서 ${fmtN(nPlaces)}곳` : '') }), stopBtn());
    return;
  }
  const secs = R.t1 && !R.list ? ` (${fmtSec(R.t1 - R.t0)})` : '';
  const scopeTxt = S.prefs.allFiles ? '' : '고른 확장자 ';
  let txt;
  if (R.list) txt = `${scopeTxt}파일 ${fmtN(R.total)}개`;
  else if (R.scope === 'name') txt = `${scopeTxt}파일 ${fmtN(R.total)}개 중 이름이 맞는 파일 ${fmtN(nFiles)}개`;
  else txt = `${scopeTxt}파일 ${fmtN(R.total)}개 중 ${fmtN(nFiles)}개에서 ${fmtN(nPlaces)}곳`;
  el.append(h('span.st__text', null, h('b', { text: txt }), secs, R.stopped ? h('span.st__warn', { text: ' 그만둠, 찾은 데까지만' }) : null,
    S.prefs.since ? h('span.st__soft', { text: `, ${SINCE.find(x => x[0] === S.prefs.since)[1]} 고친 파일만` }) : null));
  if (activeRoots().some(r => r.partial)) el.append(h('span.st__warn', { text: ' 폴더를 다 읽지 못했습니다(그만두었거나 파일이 너무 많음)' }));
}
function stopBtn() { return h('button.btn.btn--sm.btn--ghost', { onclick: stopSearch }, '그만'); }

function toolsEl() {
  const sel = h('select#sort', { 'aria-label': '정렬', onchange: e => { S.prefs.sort = e.target.value; savePrefs(); S.R && (S.R.sorted = null); renderResults(); } },
    SORTS.map(([v, t]) => h('option', { value: v, selected: S.prefs.sort === v }, t)));
  const ctx = h('select#ctx', { 'aria-label': '찾은 줄 앞뒤로 함께 볼 줄', onchange: e => { S.prefs.ctx = +e.target.value; savePrefs(); runSearch(false); } },
    [0, 1, 2, 3].map(v => h('option', { value: v, selected: S.prefs.ctx === v }, v ? `앞뒤 ${v}줄` : '찾은 줄만')));
  const R = S.R;
  return h('div.tools', null,
    sel,
    R && !R.list && R.scope !== 'name' ? ctx : null,
    h('span.tools__gap'),
    h('button.btn.btn--sm.btn--ghost', { onclick: () => runSearch('force'), title: '폴더를 다시 읽고 찾기' }, icon('refresh', 16), '다시 찾기'),
    h('button.btn.btn--sm.btn--ghost', { onclick: () => copyText(resultsText(), '결과를 복사했습니다'), disabled: !R || !R.hits.length, title: '찾은 파일 경로와 줄을 글로 복사' }, icon('copy', 16), '복사'),
    h('button.btn.btn--sm.btn--ghost', { onclick: () => download(`파일찾기_결과_${fmtDateFull(Date.now()).replace(/[-: ]/g, '').slice(0, 12)}.csv`, resultsCSV()), disabled: !R || !R.hits.length, title: '찾은 결과를 CSV 파일로 저장(엑셀에서 열림)' }, icon('save', 16), 'CSV 저장'));
}

// 줄 앞 들여쓰기는 빼고 보여 준다(강조 구간도 그만큼 당김)
function trimRow(r) {
  const m = /^[ \t]+/.exec(r.t);
  const k = m && (!r.r || r.r.every(([s]) => s >= m[0].length)) ? m[0].length : 0;
  return { t: k ? r.t.slice(k) : r.t, r: r.r ? r.r.map(([s, e]) => [s - k, e - k]) : null, lead: k > 0 || r.a };
}

function fileEl(hit) {
  const e = hit.e;
  const shut = S.shutFiles.has(e.id), open = S.openFiles.has(e.id);
  const hasRows = hit.rows && hit.rows.length > 0;
  const li = h('li.f' + (S.V && S.V.e === e ? '.is-viewing' : ''), { dataset: { id: e.id, v: hitVersion(hit) } });
  const dirTxt = (S.roots.length > 1 ? e.root.name + '/' : '') + e.dir;
  li.append(h('div.f__head', null,
    hasRows ? h('button.f__tog', { 'aria-expanded': String(!shut), 'aria-label': shut ? '찾은 줄 펼치기' : '찾은 줄 접기', onclick: () => { shut ? S.shutFiles.delete(e.id) : S.shutFiles.add(e.id); renderResults(); } }, icon('chev', 16))
      : h('span.f__tog.is-file', { 'aria-hidden': 'true' }, icon('file', 16)),
    h('button.f__name', { onclick: () => openViewer(hit, 0), title: '파일 보기' },
      h('span.f__file', null, marked(e.name, hit.nr)),
      dirTxt ? h('span.f__dir', { text: dirTxt }) : null),
    h('span.f__meta', null,
      hit.count ? h('span.f__cnt', { text: `${fmtN(hit.count)}곳` }) : hit.nr && !S.R.list ? h('span.f__cnt.is-name', { text: '이름' }) : null,
      e.enc && !/^UTF-8/.test(e.enc) ? h('span.f__enc', { text: e.enc, title: '파일 인코딩' }) : null,
      h('span', { text: fmtSize(e.size) }),
      h('span', { text: fmtDate(e.mtime), title: '고친 때 ' + fmtDateFull(e.mtime) }))));
  if (hasRows && !shut) li.append(rowsEl(hit, open));
  return li;
}

function rowsEl(hit, open) {
  const rows = hit.rows, ctx = S.prefs.ctx;
  const hitIdx = [];
  rows.forEach((r, i) => { if (r.r) hitIdx.push(i); });
  let cut = rows.length;
  if (!open && hitIdx.length > ROWS_FIRST) {
    cut = hitIdx[ROWS_FIRST];
    const lastN = rows[hitIdx[ROWS_FIRST - 1]].n;
    while (cut > 0 && !rows[cut - 1].r && rows[cut - 1].n > lastN + ctx) cut--;
  }
  const box = h('div.f__rows');
  for (let i = 0; i < cut; i++) {
    const r = rows[i], tr = trimRow(r);
    if (r.g) box.append(h('div.gap', { 'aria-hidden': 'true' }));
    box.append(h('button.row' + (r.r ? '' : '.is-ctx'), { onclick: () => openViewer(hit, r.n), 'aria-label': `${r.n}번째 줄: ${r.t.trim().slice(0, 80)}` },
      h('span.row__n', { text: r.n }),
      h('span.row__t', null, tr.lead ? h('span.cut', { text: r.a ? '…' : '' }) : null, marked(tr.t, tr.r), r.b ? h('span.cut', { text: '…' }) : null)));
  }
  const hidden = hitIdx.filter(i => i >= cut).length;
  const acts = [];
  if (hidden) acts.push(h('button.f__more', { onclick: () => { S.openFiles.add(hit.e.id); renderResults(); } }, `${fmtN(hidden)}줄 더 보기`));
  else if (open && hitIdx.length > ROWS_FIRST) acts.push(h('button.f__more', { onclick: () => { S.openFiles.delete(hit.e.id); renderResults(); } }, '처음 다섯 줄만'));
  if (hit.more && !hidden) acts.push(h('button.f__more', { onclick: () => openViewer(hit, 0) }, `나머지 ${fmtN(hit.more)}줄은 파일 보기에서`));
  if (acts.length) box.append(h('div.f__acts', null, acts));
  return box;
}

function noneEl(R) {
  const p = S.prefs, tips = [];
  if (!R.total) {
    if (R.candN && p.since) tips.push('고친 때 조건(위의 ‘고친 때’)에 맞는 파일이 없습니다.');
    else if (!p.allFiles) {
      const top = [...S.extCount.entries()].filter(([x]) => !p.exts.includes(x)).sort((a, b) => b[1] - a[1]).slice(0, 6);
      tips.push(`고른 확장자(${p.exts.map(extLabel).join(', ') || '없음'}) 파일이 이 폴더에 없습니다.`);
      if (top.length) tips.push('이 폴더에 있는 확장자: ' + top.map(([x, n]) => `${extLabel(x)} ${fmtN(n)}개`).join(', ') + (top.some(([x]) => BIN_EXT.has(x)) ? ' (그림·엑셀 같은 파일은 내용을 찾을 수 없습니다)' : ''));
    } else tips.push('이 폴더에 글자로 된 파일이 없습니다.');
    return h('div.none', null, h('b', { text: '찾아볼 파일이 없습니다' }), tips.map(t => h('p', { text: t })));
  }
  if (p.cs) tips.push('대소문자 구분(Aa)을 끄면 더 찾을 수 있습니다.');
  if (p.word) tips.push('단어 단위를 끄면 낱말의 일부도 찾습니다.');
  if (p.scope === 'content') tips.push('찾을 곳을 ‘이름과 내용’으로 하면 파일 이름에서도 찾습니다.');
  if (p.scope === 'name') tips.push('찾을 곳을 ‘이름과 내용’으로 하면 파일 안에서도 찾습니다.');
  if (p.mode === 'all' && R.M.terms.filter(t => !t.neg).length > 1) tips.push('‘낱말 모두’는 낱말이 한 파일에 모두 있어야 합니다. ‘낱말 하나라도’로 바꿔 보세요.');
  if (p.mode === 'phrase' && /\s/.test(R.spec.text.trim())) tips.push('빈칸까지 똑같아야 찾습니다. 낱말이 떨어져 있으면 ‘낱말 모두’로 바꿔 보세요.');
  if (!p.allFiles) tips.push('다른 확장자도 고르거나 ‘모든 파일’을 켜 보세요.');
  return h('div.none', null, h('b', null, '찾은 파일이 없습니다: ', h('code', { text: R.spec.text })), tips.map(t => h('p', { text: t })));
}

function skippedEl(R) {
  const d = h('details.skipped');
  const groups = new Map();
  for (const s of R.skipped) { if (!groups.has(s.why)) groups.set(s.why, []); groups.get(s.why).push(s); }
  d.append(h('summary', { text: `건너뛴 파일 ${fmtN(R.skipped.length)}개 (` + [...groups].map(([w, l]) => `${w} ${fmtN(l.length)}`).join(', ') + ')' }));
  const ul = h('ul');
  for (const s of R.skipped.slice(0, 300)) ul.append(h('li', null, h('span.sk__why', { text: s.why }), h('span', { text: (S.roots.length > 1 ? s.e.root.name + '/' : '') + s.e.path }), s.e.size ? h('span.sk__soft', { text: fmtSize(s.e.size) }) : null, s.msg ? h('span.sk__soft', { text: s.msg }) : null));
  if (R.skipped.length > 300) ul.append(h('li.sk__soft', { text: `그 밖에 ${fmtN(R.skipped.length - 300)}개` }));
  d.append(ul);
  if (R.skipped.some(s => s.why === '설정한 크기보다 큼')) d.append(h('p.sk__soft', { text: `파일 크기 한도(${S.prefs.maxMB}MB)는 설정에서 바꿀 수 있습니다.` }));
  return d;
}

// ───────── 첫 화면(폴더가 없을 때) ─────────
function emptyState() {
  const kids = [
    h('div.empty__art', { 'aria-hidden': 'true' }, sheetArt()),
    h('h2', { text: '찾을 폴더를 고르세요' }),
    h('p.empty__lead', { text: 'R·SQL 스크립트나 메모가 든 폴더를 고르면, 아래 폴더까지 모두 열어 파일 이름과 내용에서 찾습니다.' }),
    h('div.empty__acts', null,
      h('button.btn.btn--pri', { onclick: pickFolder }, icon('folder'), '폴더 고르기'),
      h('button.btn.btn--ghost', { onclick: () => $('#fileInput').click() }, icon('file'), '파일 몇 개만 고르기')),
    h('p.fine', { text: '폴더를 이 창에 끌어다 놓아도 됩니다.' }),
  ];
  const rec = S.recents.filter(r => !S.roots.some(x => x.dbId === r.id));
  if (rec.length) kids.push(h('div.recent', null, h('h3', { text: '최근 폴더' }), h('ul', null, rec.map(r => h('li', null,
    h('button.recent__open', { onclick: () => openRecent(r) }, icon('folder', 18), h('b', { text: r.name }), r.realPath ? h('span.recent__path', { text: r.realPath }) : null, h('span.recent__when', { text: fmtDate(r.used) })),
    h('button.recent__x', { onclick: () => forgetRecent(r), 'aria-label': `최근 폴더에서 ${r.name} 지우기`, title: '목록에서 지우기' }, icon('x', 14)))))));
  if (!canPickDir) kids.push(h('p.note', { text: '이 브라우저는 고른 폴더를 그때그때 다시 읽지 못합니다. 파일을 고친 뒤에는 폴더를 다시 골라 주세요. 크롬이나 엣지에서 열면 최근 폴더도 기억합니다.' }));
  kids.push(h('p.fine.privacy', { text: '파일은 이 컴퓨터 안에서만 읽습니다. 인터넷으로 보내거나 고치지 않습니다.' }));
  return h('div.empty', null, kids);
}
// 첫 화면 그림: 연속 용지 한 장에 형광펜 한 줄
function sheetArt() {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 220 150'); s.setAttribute('width', '220'); s.setAttribute('height', '150');
  s.innerHTML = '<rect x="18" y="8" width="184" height="134" rx="4" class="art-paper"/>' +
    [0, 1, 2, 3].map(i => `<rect x="18" y="${14 + i * 32}" width="184" height="16" class="art-band"/>`).join('') +
    [0, 1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="9" cy="${18 + i * 16}" r="3.2" class="art-hole"/><circle cx="211" cy="${18 + i * 16}" r="3.2" class="art-hole"/>`).join('') +
    [[34, 24, 90], [34, 40, 120], [46, 56, 70], [46, 72, 104], [34, 88, 84], [34, 104, 130], [46, 120, 60]].map(([x, y, w]) => `<rect x="${x}" y="${y - 3}" width="${w}" height="6" rx="3" class="art-ink"/>`).join('') +
    '<rect x="42" y="65" width="84" height="14" rx="4" class="art-hl" transform="rotate(-2 84 72)"/><rect x="46" y="69" width="104" height="6" rx="3" class="art-ink" opacity=".9"/>';
  return s;
}
