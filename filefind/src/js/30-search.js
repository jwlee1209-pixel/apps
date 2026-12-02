// ───────────────────────── 찾기(작업자 여럿에 나눠 맡김) ─────────────────────────
// 파일은 경로로 작업자를 정해(늘 같은 작업자) 그 작업자가 읽은 글을 기억해 두게 한다 → 다시 찾을 때 디스크를 다시 안 읽음
const Pool = {
  ws: [], mode: 'inline', url: '', seq: 0, bids: new Map(), texts: new Map(),
  init() {
    const n = Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 4) / 2)));
    try {
      this.url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
      for (let i = 0; i < n; i++) this.ws.push(this.spawn(i, n));
      this.mode = 'worker';
    } catch (e) { this.ws = []; this.mode = 'inline'; }
  },
  spawn(i, n) {
    const w = new Worker(this.url);
    const slot = { w, i, last: Date.now(), wait: 0 };
    w.onmessage = e => this.onmsg(slot, e.data);
    w.onerror = e => { if (e && e.preventDefault) e.preventDefault(); this.broken(); };
    w.postMessage({ type: 'cfg', cacheMax: Math.floor(160e6 / n) });
    return slot;
  },
  // 작업자를 못 쓰는 환경 → 화면 쪽에서 찾는다
  broken() {
    if (this.mode === 'inline') return;
    for (const s of this.ws) { try { s.w.terminate(); } catch (e) { /* 이미 */ } }
    this.ws = []; this.mode = 'inline';
    for (const [, b] of this.bids) b.resolve();
    this.bids.clear();
    const texts = [...this.texts.values()];
    this.texts.clear();
    for (const t of texts) readText(t.msg.job, t.msg.fallback).then(v => t.res({ v }), err => t.res({ err: String(err && err.message || err) }));
    if (S.R && S.R.state !== 'done') runSearch(false);
  },
  onmsg(slot, m) {
    slot.last = Date.now();
    if (m.type === 'res' || m.type === 'done') {
      const b = this.bids.get(m.bid);
      if (!b) return;
      if (m.type === 'res') { if (b.gen === S.gen) b.onItems(m.items); }
      else { this.bids.delete(m.bid); b.resolve(); }
    } else if (m.type === 'idle') {
      if (m.gen >= slot.wait) slot.wait = 0;
    } else if (m.type === 'text') {
      const t = this.texts.get(m.rid);
      if (t) { this.texts.delete(m.rid); t.res(m); }
    }
  },
  run(gen, spec, opt, jobs, onItems) {
    if (this.mode === 'inline') {
      const M = buildMatcher(spec);
      return runJobs(jobs, M, opt, () => gen === S.gen, items => { if (gen === S.gen) onItems(items); });
    }
    const n = this.ws.length, parts = Array.from({ length: n }, () => []);
    for (const j of jobs) parts[j.w % n].push({ id: j.id, key: j.key, name: j.name, file: j.file });
    const ps = [];
    parts.forEach((part, i) => {
      if (!part.length) return;
      const bid = ++this.seq;
      const msg = { type: 'search', gen, bid, spec, opt, jobs: part };
      ps.push(new Promise(resolve => this.bids.set(bid, { gen, onItems, resolve, slot: i, msg })));
      this.ws[i].w.postMessage(msg);
    });
    return Promise.all(ps);
  },
  // 작업자를 새로 띄우고, 그 작업자에게 맡겼던 지금 찾기·파일 보기 일은 다시 보낸다(이미 받은 결과는 takeItems 가 거른다)
  respawn(i) {
    try { this.ws[i].w.terminate(); } catch (e) { /* 이미 */ }
    this.ws[i] = this.spawn(i, this.ws.length);
    for (const [, b] of this.bids) if (b.slot === i && b.gen === S.gen) this.ws[i].w.postMessage(b.msg);
    for (const [, t] of this.texts) if (t.slot === i) this.ws[i].w.postMessage(t.msg);
  },
  // 새 찾기: 하던 것은 그만(작업자가 1.5초 안에 대답하지 않으면 — 아주 느린 정규식 — 새로 띄운다)
  cancel(gen) {
    for (const [bid, b] of this.bids) if (b.gen < gen) { this.bids.delete(bid); b.resolve(); }
    for (const s of this.ws) { s.w.postMessage({ type: 'cancel', gen }); if (!s.wait) s.wait = gen; }
    clearTimeout(this.watch);
    this.watch = setTimeout(() => {
      this.ws.forEach((s, i) => { if (s.wait && s.wait <= gen) this.respawn(i); });
    }, 1500);
  },
  text(e) {
    const job = { id: 0, key: e.key, name: e.name, file: e.file };
    if (this.mode === 'inline') return readText(job, S.prefs.fallback).then(v => ({ v }), err => ({ err: String(err && err.message || err), stale: !!err && (err.name === 'NotReadableError' || err.name === 'NotFoundError') }));
    const i = hash32(e.id) % this.ws.length;
    const rid = ++this.seq;
    const msg = { type: 'text', rid, job, fallback: S.prefs.fallback };
    return new Promise(res => { this.texts.set(rid, { res, slot: i, msg }); this.ws[i].w.postMessage(msg); });
  },
  clear() { cacheClear(); for (const s of this.ws) s.w.postMessage({ type: 'clear' }); },
};

const specNow = () => ({ text: $('#q').value, mode: S.prefs.mode, regex: S.prefs.regex, cs: S.prefs.cs, word: S.prefs.word });
const liveSearch = debounce(() => runSearch(false), 260);

function selectedExts() { return new Set(S.prefs.exts); }
function wanted() {
  if (S.prefs.allFiles) return e => !BIN_EXT.has(e.ext);
  const sel = selectedExts();
  return e => sel.has(e.ext);
}
function sinceMs() {
  const d = S.prefs.since;
  if (!d) return 0;
  if (d === 1) { const t = new Date(); t.setHours(0, 0, 0, 0); return t.getTime(); }
  return Date.now() - d * 86400000;
}

// 파일 정보(크기·고친 때) 받기 — 손잡이로 고른 폴더는 고른 확장자 파일만 그때그때
async function ensureFiles(list, gen, R) {
  const need = list.filter(e => !e.file && !e.err);
  if (!need.length) return;
  let i = 0, got = 0, last = 0;
  R.state = 'meta'; R.metaN = need.length; R.metaDone = 0;
  const lane = async () => {
    while (i < need.length && gen === S.gen) {
      const e = need[i++];
      try { setFile(e, await e.get()); } catch (err) { e.err = err; }
      got++;
      const t = performance.now();
      if (t - last > 150) { last = t; R.metaDone = got; if (need.length > 200) renderStatus(); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(16, need.length) }, lane));
}

async function runSearch(explicit) {
  liveSearch.cancel();
  const gen = ++S.gen;
  Pool.cancel(gen);
  const p = S.prefs, spec = specNow();
  const M = buildMatcher(spec);
  renderMirror(spec);
  setQueryError(M.error || '');
  if (M.error) { if (S.R) { S.R.state = 'done'; renderStatus(); } return; }
  p.lastQ = spec.text;
  if (explicit && spec.text.trim()) rememberQuery(spec.text);
  savePrefs();
  if (!activeRoots().length) { S.R = null; renderResults(); return; }
  const R = { gen, spec, M, scope: p.scope, state: 'walk', t0: performance.now(), files: [], hits: [], skipped: [], done: 0, total: 0, retry: [], got: new Set(), list: !!M.empty };
  const prev = S.R;
  S.R = R;
  S.showN = 100;
  if (!prev || prev.spec.text !== spec.text) { S.openFiles.clear(); S.shutFiles.clear(); }
  if (S.walking || S.roots.some(r => staleRoot(r, explicit) || r.state === 'walking')) {
    renderResults();
    if (S.walking) await S.walking;
    if (gen !== S.gen) return;
    await rewalk(explicit);
    if (gen !== S.gen) return;
    while (activeRoots().some(r => r.state === 'walking')) { await sleep(60); if (gen !== S.gen) return; }
  }
  const want = wanted();
  const cands = allEntries().filter(want);
  await ensureFiles(cands, gen, R);
  if (gen !== S.gen) return;
  const maxB = p.maxMB > 0 ? p.maxMB * 1048576 : Infinity, since = sinceMs();
  for (const e of cands) {
    if (!e.file) { R.skipped.push({ e, why: '열지 못함', msg: e.err && e.err.message }); continue; }
    if (since && e.mtime < since) continue;
    if (e.size > maxB) { R.skipped.push({ e, why: '설정한 크기보다 큼' }); continue; }
    R.files.push(e);
  }
  R.total = R.files.length;
  R.candN = cands.length;
  if (M.empty) {                       // 찾을 문자열이 없으면 고른 확장자 파일 목록
    R.hits = R.files.map(e => ({ e, count: 0, rows: [] }));
    R.done = R.total;
    return finish(R);
  }
  if (p.scope === 'name') {            // 이름만: 파일을 열지 않는다
    for (const e of R.files) {
      const sn = scanName(e.name, M);
      if (judge(M, sn.hit, null)) R.hits.push({ e, count: 0, rows: [], nr: sn.r });
    }
    R.done = R.total;
    return finish(R);
  }
  R.state = 'search';
  renderResults();
  const opt = { scope: p.scope, ctx: p.ctx, maxRows: 100, fallback: p.fallback };
  const jobs = R.files.map((e, id) => ({ id, key: e.key, name: e.name, file: e.file, w: hash32(e.id) }));
  await Pool.run(gen, spec, opt, jobs, items => takeItems(R, items));
  if (gen !== S.gen) return;
  // 고르고 난 뒤 바뀐 파일: 새로 받아 한 번 더
  if (R.retry.length) {
    const again = [];
    const ids = new Map(R.files.map((e, i) => [e, i]));
    for (const e of R.retry.splice(0)) {
      try { setFile(e, await e.get()); again.push(e); } catch (err) { R.got.add(ids.get(e)); R.done++; R.skipped.push({ e, why: '없어졌거나 옮겨짐' }); }
    }
    if (gen !== S.gen) return;
    const jobs2 = again.map(e => ({ id: ids.get(e), key: e.key, name: e.name, file: e.file, w: hash32(e.id) }));
    if (jobs2.length) await Pool.run(gen, spec, opt, jobs2, items => takeItems(R, items.map(it => it.skip === 'stale' ? { ...it, skip: 'error', msg: '폴더를 다시 골라 주세요(고른 뒤 바뀐 파일)' } : it)));
    if (gen !== S.gen) return;
  }
  finish(R);
}

function takeItems(R, items) {
  for (const it of items) {
    const e = R.files[it.id];
    if (!e || R.got.has(it.id)) continue;          // 새로 띄운 작업자가 다시 보낸 것
    if (it.skip === 'stale') { if (!R.retry.includes(e)) R.retry.push(e); continue; }
    R.got.add(it.id);
    R.done++;
    if (it.enc) e.enc = it.enc;
    if (it.skip) { R.skipped.push({ e, why: it.skip === 'binary' ? '글자 파일이 아님' : '읽지 못함', msg: it.msg }); continue; }
    if (it.ok) R.hits.push({ e, count: it.count, rows: it.rows, more: it.more, nr: it.nr });
  }
  scheduleRender();
}

function finish(R) {
  if (R.gen !== S.gen) return;
  R.state = 'done';
  R.t1 = performance.now();
  renderResults();
  if (S.V && !S.V.loading) refreshViewer();
}

function stopSearch() {
  const R = S.R;
  S.gen++;
  Pool.cancel(S.gen);
  for (const r of S.roots) if (r.state === 'walking') r.stopWalk = true;
  if (R && R.state !== 'done') { R.state = 'done'; R.stopped = true; R.t1 = performance.now(); renderResults(); }
}

function rememberQuery(q) {
  const list = S.prefs.recentQ.filter(x => x !== q);
  list.unshift(q);
  S.prefs.recentQ = list.slice(0, 20);
  renderRecentQ();
}

// 결과 → CSV(엑셀에서 한글이 깨지지 않게 BOM)
function resultsCSV() {
  const R = S.R;
  const q = v => { const s = String(v == null ? '' : v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const out = [['폴더', '경로', '파일', '줄', '내용', '찾은 수', '고친 때', '크기(바이트)', '인코딩'].join(',')];
  for (const hit of sortedHits()) {
    const e = hit.e, base = [q(e.root.name), q(e.dir), q(e.name)];
    const tail = [hit.count, q(fmtDateFull(e.mtime)), e.size, q(e.enc || '')];
    const rows = (hit.rows || []).filter(r => r.r);
    if (!rows.length) out.push([...base, '', '', ...tail].join(','));
    for (const r of rows) out.push([...base, r.n, q((r.a ? '…' : '') + r.t + (r.b ? '…' : '')), ...tail].join(','));
  }
  return '﻿' + out.join('\r\n') + '\r\n';
}
function resultsText() {
  const out = [];
  for (const hit of sortedHits()) {
    out.push(fullPath(hit.e) + (hit.count ? `  (${hit.count}곳)` : ''));
    for (const r of (hit.rows || []).filter(x => x.r)) out.push(`  ${r.n}: ${r.t.trim()}`);
  }
  return out.join('\n');
}
