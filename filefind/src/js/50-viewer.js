// ───────────────────────── 파일 보기 ─────────────────────────
// 줄 번호·찾은 곳 강조·이전/다음, 오른쪽 띠에 찾은 곳 눈금. 줄이 아주 많으면 보이는 줄만 그린다(줄 바꿈 없이)
const VIRTUAL_AT = 5000;
const LH = 21;   // 줄 높이(px) — CSS 의 --lh-code 와 같게

function wideLayout() { return matchMedia('(min-width: 1000px)').matches; }

async function openViewer(hit, line) {
  const e = hit.e;
  const prev = S.V;
  const V = S.V = { e, hit, line: line || 0, loading: true, cur: -1, marks: [], pushed: prev ? prev.pushed : false };
  document.body.classList.add('v-open');
  if (!wideLayout() && !V.pushed) { try { history.pushState({ v: 1 }, ''); V.pushed = true; } catch (err) { /* 무시 */ } }
  viewerShell(V);
  markViewing();
  let res = await Pool.text(e);
  if (res.stale && e.root.kind !== 'files') {
    try { setFile(e, await e.get()); res = await Pool.text(e); } catch (err) { res = { err: '파일이 없어졌거나 옮겨졌습니다' }; }
  }
  if (S.V !== V) return;
  V.loading = false;
  if (res.err || !res.v || res.v.binary) {
    $('.vb', V.el).replaceChildren(h('p.v__msg', { text: res.v && res.v.binary ? '글자 파일이 아니라서 보여 줄 수 없습니다.' : '파일을 읽지 못했습니다. ' + (res.stale ? '고른 뒤 바뀌었으면 폴더를 다시 골라 주세요.' : res.err || '') }));
    return;
  }
  V.text = res.v.text; V.enc = res.v.enc; V.key = e.key; e.enc = V.enc;
  layoutViewer(V, true);
}

function viewerShell(V) {
  const e = V.e;
  const el = $('#viewer');
  el.hidden = false;
  const dirTxt = (S.roots.length > 1 ? e.root.name + '/' : '') + e.dir;
  el.replaceChildren(
    h('div.vh', null,
      h('div.vh__top', null,
        h('div.vh__title', null, h('b', { text: e.name }), dirTxt ? h('span', { text: dirTxt }) : null),
        h('button.icbtn.vh__close', { onclick: () => closeViewer(true), 'aria-label': '파일 보기 닫기', title: '닫기 (Esc)' }, icon('x', 20))),
      h('div.vh__meta', null,
        h('span.vh__enc', { text: '' }), h('span', { text: fmtSize(e.size) }), h('span', { text: '고친 때 ' + fmtDateFull(e.mtime) }), h('span.vh__lines', { text: '' })),
      h('div.vh__bar', null,
        h('div.vh__nav', { role: 'group', 'aria-label': '찾은 곳 오가기' },
          h('button.icbtn', { onclick: () => stepMark(-1), 'aria-label': '이전 찾은 곳', title: '이전 (Shift+F3)' }, icon('up', 18)),
          h('span.vh__pos', { 'aria-live': 'polite', text: '' }),
          h('button.icbtn', { onclick: () => stepMark(1), 'aria-label': '다음 찾은 곳', title: '다음 (F3)' }, icon('down', 18))),
        h('span.vh__gap'),
        h('button.btn.btn--sm.btn--ghost.vh__wrap', { 'aria-pressed': String(S.prefs.wrap), onclick: toggleWrap, title: '긴 줄을 화면 폭에서 접기' }, icon('wrap', 16), '줄 바꿈'),
        h('button.btn.btn--sm.btn--ghost', { onclick: () => copyText(fullPath(e), '경로를 복사했습니다: ' + fullPath(e)), title: e.root.realPath ? '전체 경로 복사' : '고른 폴더부터의 경로 복사(폴더 칩을 눌러 실제 위치를 적으면 전체 경로)' }, icon('copy', 16), '경로 복사'))),
    h('div.vb', null, h('p.v__msg', { text: '여는 중…' })));
  V.el = el;
  el.onkeydown = ev => {
    if (ev.key === 'Enter' && !ev.target.closest('button')) { ev.preventDefault(); stepMark(ev.shiftKey ? -1 : 1); }
  };
}

function markViewing() {
  for (const li of $$('.hits .f.is-viewing')) li.classList.remove('is-viewing');
  if (!S.V) return;
  const li = $$('.hits .f').find(x => x.dataset.id === S.V.e.id);
  if (li) li.classList.add('is-viewing');
}

// 찾은 곳 계산 → 그리기 → 처음 자리로
function layoutViewer(V, first) {
  const R = S.R, text = V.text;
  V.starts = lineStarts(text);
  V.L = V.starts.length;
  V.marks = [];
  V.byLine = new Map();
  const M = R && R.M && !R.M.empty && !R.M.error ? R.M : null;
  if (M && R.scope !== 'name') {
    const { pos } = scanText(text, M);
    let k = 0;
    for (const [s, e] of pos) {
      while (k + 1 < V.L && V.starts[k + 1] <= s) k++;
      const ls = V.starts[k], le = lineEndAt(text, V.starts, k);
      const mk = { k, s: s - ls, e: Math.max(s - ls, Math.min(e, le) - ls) };
      if (mk.e === mk.s) continue;
      let list = V.byLine.get(k);
      if (!list) V.byLine.set(k, list = []);
      list.push(V.marks.length);
      V.marks.push(mk);
    }
  }
  V.virtual = V.L > VIRTUAL_AT;
  $('.vh__enc', V.el).textContent = V.enc || '';
  $('.vh__lines', V.el).textContent = fmtN(V.L) + '줄';
  const scroller = h('div.vsc', { tabIndex: 0, 'aria-label': `${V.e.name} 내용` });
  const code = h('div.code' + (V.virtual ? '.is-virtual' : '') + (S.prefs.wrap && !V.virtual ? '.is-wrap' : ''));
  scroller.append(code);
  const ticks = h('div.ticks', { 'aria-hidden': 'true' });
  const vb = $('.vb', V.el);
  const keepTop = !first && V.scroller ? V.scroller.scrollTop : 0;
  vb.replaceChildren(scroller, ticks);
  V.scroller = scroller; V.code = code; V.drawn = null;
  if (V.virtual) {
    scroller.addEventListener('scroll', () => drawVirtual(V), { passive: true });
    drawVirtual(V, true);
  } else {
    const frag = document.createDocumentFragment();
    for (let k = 0; k < V.L; k++) frag.append(lineEl(V, k));
    code.append(frag);
  }
  // 눈금(찾은 줄, 600개까지)
  if (V.marks.length) {
    const seen = new Set(), frag = document.createDocumentFragment();
    for (let i = 0; i < V.marks.length && seen.size < 600; i++) {
      const k = V.marks[i].k;
      if (seen.has(k)) continue;
      seen.add(k);
      frag.append(h('i', { style: { top: `calc(${((k + 0.5) / V.L * 100).toFixed(3)}% - 1px)` }, onclick: () => gotoMark(i, true) }));
    }
    ticks.append(frag);
  }
  $('.vh__nav', V.el).hidden = !V.marks.length;
  $('.vh__wrap', V.el).disabled = V.virtual;
  if (first) {
    if (V.line) {
      const i = V.marks.findIndex(m => m.k >= V.line - 1);
      if (i >= 0 && V.marks[i].k === V.line - 1) gotoMark(i);
      else gotoLine(V.line);
    } else if (V.marks.length) gotoMark(0);
    else updatePos();
  } else {
    scroller.scrollTop = keepTop;
    if (V.virtual) drawVirtual(V, true);
    if (V.cur >= V.marks.length) V.cur = V.marks.length - 1;
    if (V.cur >= 0) highlightCur(); else updatePos();
  }
}

function lineEl(V, k) {
  const ls = V.starts[k], le = lineEndAt(V.text, V.starts, k);
  const t = V.text.slice(ls, le);
  const div = document.createElement('div');
  div.className = 'l' + (Math.floor(k / 3) % 2 ? ' b' : '');
  div.dataset.n = k + 1;
  const g = document.createElement('span');
  g.className = 'g'; g.textContent = k + 1;
  const c = document.createElement('span');
  c.className = 'c';
  const idxs = V.byLine.get(k);
  if (idxs) {
    let at = 0;
    for (const i of idxs) {
      const m = V.marks[i];
      if (m.s > at) c.append(t.slice(at, m.s));
      const mk = document.createElement('mark');
      mk.dataset.i = i;
      if (i === V.cur) mk.className = 'is-cur';
      mk.textContent = t.slice(m.s, m.e);
      c.append(mk);
      at = m.e;
    }
    if (at < t.length) c.append(t.slice(at));
  } else c.textContent = t;
  div.append(g, c);
  return div;
}

// 보이는 줄(앞뒤 40줄 더)만 그린다: 위·아래는 빈 칸으로 높이만
function drawVirtual(V, force) {
  const sc = V.scroller, top = sc.scrollTop, hgt = sc.clientHeight || 600;
  const k0 = Math.max(0, Math.floor(top / LH) - 40), k1 = Math.min(V.L, Math.ceil((top + hgt) / LH) + 40);
  if (!force && V.drawn && k0 >= V.drawn[0] && k1 <= V.drawn[1]) return;
  const a = Math.max(0, k0 - 80), b = Math.min(V.L, k1 + 80);
  V.drawn = [a, b];
  const frag = document.createDocumentFragment();
  frag.append(h('div.sp', { style: { height: a * LH + 'px' } }));
  for (let k = a; k < b; k++) frag.append(lineEl(V, k));
  frag.append(h('div.sp', { style: { height: (V.L - b) * LH + 'px' } }));
  V.code.replaceChildren(frag);
}

function markEl(i) { return S.V && S.V.code ? S.V.code.querySelector(`mark[data-i="${i}"]`) : null; }
function highlightCur() {
  const V = S.V;
  for (const m of V.code.querySelectorAll('mark.is-cur')) m.classList.remove('is-cur');
  const el = markEl(V.cur);
  if (el) el.classList.add('is-cur');
  updatePos();
  return el;
}
function updatePos() {
  const V = S.V;
  if (!V || !V.el) return;
  $('.vh__pos', V.el).textContent = V.marks.length ? `${V.cur >= 0 ? fmtN(V.cur + 1) : '–'} / ${fmtN(V.marks.length)}곳` : '';
}
function gotoMark(i, smooth) {
  const V = S.V;
  if (!V || !V.marks.length) return;
  V.cur = (i + V.marks.length) % V.marks.length;
  const mk = V.marks[V.cur], sc = V.scroller;
  if (V.virtual) { sc.scrollTop = Math.max(0, mk.k * LH - sc.clientHeight / 2); drawVirtual(V, true); }
  const el = highlightCur();
  if (!el) return;
  // 바깥 페이지는 움직이지 않고 보기 칸만 굴린다
  const scR = sc.getBoundingClientRect(), r = el.getBoundingClientRect();
  const dy = r.top - scR.top - sc.clientHeight / 2 + r.height / 2;
  const gutter = (V.code.querySelector('.g') || { offsetWidth: 48 }).offsetWidth;
  let dx = 0;
  if (r.left < scR.left + gutter + 8) dx = r.left - scR.left - gutter - 40;
  else if (r.right > scR.right - 24) dx = r.right - scR.right + 60;
  sc.scrollBy({ top: dy, left: dx, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  for (const l of V.code.querySelectorAll('.l.is-at')) l.classList.remove('is-at');
  const ln = el.closest('.l');
  if (ln) ln.classList.add('is-at');
}
function gotoLine(n) {
  const V = S.V, sc = V.scroller, k = Math.max(0, Math.min(V.L - 1, n - 1));
  sc.scrollTop = Math.max(0, k * LH - sc.clientHeight / 3);
  if (V.virtual) drawVirtual(V, true);
  const ln = V.code.querySelector(`.l[data-n="${k + 1}"]`);
  if (ln) {
    ln.classList.add('is-at');
    if (!V.virtual) { const scR = sc.getBoundingClientRect(), r = ln.getBoundingClientRect(); sc.scrollBy(0, r.top - scR.top - sc.clientHeight / 3); }
  }
  const j = V.marks.findIndex(m => m.k >= k);
  V.cur = j < 0 ? V.marks.length - 1 : j - 1;
  updatePos();
}
function stepMark(d) {
  const V = S.V;
  if (!V || !V.marks.length) return;
  gotoMark(V.cur < 0 && d > 0 ? 0 : V.cur + d, true);
}

function toggleWrap() {
  S.prefs.wrap = !S.prefs.wrap; savePrefs();
  const V = S.V;
  if (!V) return;
  $('.vh__wrap', V.el).setAttribute('aria-pressed', String(S.prefs.wrap));
  if (V.code && !V.virtual) {
    V.code.classList.toggle('is-wrap', S.prefs.wrap);
    if (V.cur >= 0) gotoMark(V.cur);
  }
}

function closeViewer(fromUser) {
  const V = S.V;
  if (!V) return;
  S.V = null;
  const el = $('#viewer');
  el.hidden = true; el.replaceChildren();
  document.body.classList.remove('v-open');
  markViewing();
  if (fromUser && V.pushed) { V.closing = true; try { history.back(); } catch (e) { /* 무시 */ } }
  // 보던 파일로 초점을 돌려준다
  const li = $$('.hits .f').find(x => x.dataset.id === V.e.id);
  const btn = li && $('.f__name', li);
  if (fromUser && btn) btn.focus({ preventScroll: !wideLayout() });
}

// 새로 찾은 뒤: 보던 파일의 강조를 새 찾을 문자열로(파일이 바뀌었으면 다시 읽음)
function refreshViewer() {
  const V = S.V;
  if (!V || V.loading || !V.text) return;
  const hit = S.R && S.R.hits.find(x => x.e.id === V.e.id);
  if (hit && hit.e.key !== V.key) { openViewer(hit, 0); return; }
  if (hit) { V.hit = hit; V.e = hit.e; }
  layoutViewer(V, false);
  markViewing();
}
