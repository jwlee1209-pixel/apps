'use strict';
// 1세마 체형·보행 평가: 주인이 만든 평가 프로그램(HTML)을 비서용 크롬의 따로 연 탭에서 그대로 돌려 Word 평가서를 받는다.
// 계측·채점·문장·평가서 모양은 모두 그 프로그램이 정한다. 비서는 파일을 넣고, AI 물음을 대신 전하고(conformation-host.js), 결과를 받아 보낸다.
// 프로그램 파일·대장·기록은 이 PC 의 자료 폴더(conformation)에만 둔다(저장소·코드에는 없음).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const browser = require('./browser');
const host = require('./conformation-host');
const inbox = require('./inbox');
const claude = require('../claude');
const config = require('../config');
const secrets = require('../secrets');
const safety = require('../safety');
const { dataPath, sleep, log, note, clip, p2, kstDate, fmtKst, kst } = require('../core');

const dirOf = (...a) => { const d = dataPath('conformation', ...a); fs.mkdirSync(d, { recursive: true }); return d; };
const cfg = () => config.get().conformation || {};
const store = host.store;
const OWNER = 'data/users/owner';
// 한 두에 드는 돈(대략, Opus 5.6 + Sonnet 5.6 기준) — 시작하기 전에 오늘 남은 금액과 견준다
const COST = { video: 1.2, photo: 0.7 };
const LIMIT_MS = () => +((config.get().endpoints || {}).conformationLimitMs || 40 * 60e3);

// ── 평가 프로그램 파일: 제목으로 알아보고, 판 번호가 가장 높은 것을 쓴다
const NEED_IDS = ['aFile', 'autoOn', 'autoMsg', 'autoSteps', 'bAuto', 'bAutoStop', 'bDocx'];
function inspect(buf) {
  if (!buf || buf.length < 200) return null;
  const s = buf.toString('utf8');
  const title = ((s.slice(0, 30000).match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || '').trim();
  if (!/체형/.test(title) || !/평가/.test(title)) return null;
  const v = s.match(/APP_VER\s*=\s*['"](\d{4})\.(\d{1,2})\.(\d{1,2})\s*\(([\d.]+)\)/);
  return { title, no: v ? parseFloat(v[4]) : 0, date: v ? `${v[1]}-${p2(+v[2])}-${p2(+v[3])}` : '', miss: NEED_IDS.filter(id => !s.includes(`id="${id}"`)) };
}
const seen = new Map();
function programs() {
  const dir = dirOf('program');
  return fs.readdirSync(dir).filter(f => /\.html?$/i.test(f)).map(f => {
    const full = path.join(dir, f), st = fs.statSync(full), k = `${f}|${st.size}|${st.mtimeMs}`;
    if (!seen.has(k)) seen.set(k, inspect(fs.readFileSync(full)));
    const i = seen.get(k);
    return i && !i.miss.length ? { file: f, path: full, size: st.size, mtime: st.mtimeMs, ...i } : null;
  }).filter(Boolean).sort((a, b) => b.no - a.no || b.date.localeCompare(a.date) || b.mtime - a.mtime);
}
const current = () => programs()[0] || null;
const verT = p => (p ? (p.no ? `${p.no}판` : p.date || '판 번호 없음') : '');
const NEED = '‘1세마 체형·보행 평가’ 프로그램 파일(HTML)이 아직 비서에 없습니다. 받은 묶음의 ‘체형평가’ 폴더를 길잡이비서.exe 옆에 두고 비서를 다시 켜거나, 그 폴더의 HTML 파일을 이 대화(또는 설정 화면 ⑭)에 보내 주세요.';
function saveProgram(buf) {
  const i = inspect(buf);
  if (!i) throw new Error('‘체형·보행 평가’ 프로그램 HTML 이 아닙니다');
  if (i.miss.length) throw new Error(`이 판은 비서가 돌릴 수 있는 모양이 아닙니다(화면에 없는 것: ${i.miss.join(', ')}). ‘자동 평가’가 있는 판의 HTML 을 보내 주세요.`);
  const name = `체형보행평가_${i.no ? i.no + '판' : 'x'}${i.date ? '_' + i.date.replace(/-/g, '') : ''}.html`;
  fs.writeFileSync(path.join(dirOf('program'), name), buf);
  for (const p of programs().slice(3)) { try { fs.unlinkSync(p.path); } catch {} }   // 최근 세 판만 남긴다
  const now = current();
  note('체형 평가', `프로그램 저장: ${verT(i)}`);
  return { ...i, name, active: now && now.file === name, now };
}
const programText = r => `‘1세마 체형·보행 평가’ ${verT(r)}을 저장했습니다.${r.active ? '' : ` 더 새 판(${verT(r.now)})이 있어 그 판을 씁니다.`}\n말 옆모습 사진·걸음걸이 영상·경매 카탈로그 PDF를 보내면 이 프로그램으로 평가서를 만듭니다.`;

// ── 자료 묶음(FotoSelect 대장·구매마 기록·경매 결과·지난 평가): 프로그램이 읽는 자리에 넣는다. 이 PC 의 것이 더 새것이면 둔다
const FORMAT = 'gilnavi-conformation-data';
const isData = buf => buf && buf.length > 60 && buf.subarray(0, 2000).toString('utf8').includes(`"${FORMAT}"`);
function importData(buf) {
  let o; try { o = JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, '')); } catch { throw new Error('자료 파일을 읽지 못했습니다(JSON 이 깨짐)'); }
  if (o.format !== FORMAT || !o.collections || typeof o.collections !== 'object') throw new Error('체형 평가 자료 파일이 아닙니다');
  const at = x => String((x && (x.updatedAt || x.savedAt || x.at)) || '');
  let n = 0, kept = 0;
  for (const [p0, docs] of Object.entries(o.collections)) {
    const p = p0.replace(/^data\/users\/[^/]+$/, OWNER);
    if (!/^[\w-]+(\/[\w-]+)*$/.test(p)) continue;
    for (const [id, v] of Object.entries(docs || {})) {
      if (!v || typeof v !== 'object') continue;
      if (at(store.get(p, id)) > at(v)) { kept++; continue; }
      store.set(p, id, v); n++;
    }
  }
  note('체형 평가', `자료 ${n}건 넣음${kept ? ` (이 PC 가 더 새것 ${kept}건은 그대로)` : ''}`);
  return { n, kept };
}
function dataStatus() {
  const led = store.get(OWNER, 'fsLedger') || {}, kn = store.get(OWNER, 'knField') || {}, si = store.get(OWNER, 'saleIdx') || {};
  return { evals: store.ids('evals1y').length, ledger: led.n || 0, field: Object.keys(kn.recs || {}).length, sales: (si.sales || []).map(x => String(x.name || '')) };
}
const dataText = () => { const d = dataStatus(); return `FotoSelect 대장 ${d.ledger}두 · 구매마 기록 ${d.field}두 · 경매 결과 ${d.sales.length ? d.sales.join(', ') : '없음'} · 평가 기록 ${d.evals}건`; };
const head = f => { const fd = fs.openSync(f, 'r'), b = Buffer.alloc(40000); try { return b.subarray(0, fs.readSync(fd, b, 0, b.length, 0)); } finally { fs.closeSync(fd); } };
// 비서 프로그램(exe) 옆이나 그 옆 ‘체형평가’ 폴더에 둔 프로그램·자료를 켤 때 한 번 가져온다
function importNear(dir) {
  const done = [];
  for (const d of [dir, path.join(dir, '체형평가')]) {
    let names = []; try { names = fs.readdirSync(d); } catch { continue; }
    for (const f of names) {
      if (!/\.(html?|json)$/i.test(f)) continue;
      try {
        const full = path.join(d, f), st = fs.statSync(full);
        if (!st.isFile() || st.size > 60e6 || st.size < 200) continue;
        const json = /\.json$/i.test(f), top = head(full);   // 앞부분만 보고 아닌 파일은 넘어간다(다운로드 폴더에 두었을 수 있음)
        if (json ? !isData(top) : !inspect(top)) continue;
        const mark = path.join(dirOf(), 'imported.json'), had = JSON.parse(fs.existsSync(mark) ? fs.readFileSync(mark, 'utf8') : '{}'), key = `${f}|${st.size}|${Math.round(st.mtimeMs)}`;
        if (had[key]) continue;
        const buf = fs.readFileSync(full);
        if (json) importData(buf); else saveProgram(buf);
        had[key] = fmtKst(new Date()); fs.writeFileSync(mark, JSON.stringify(had)); done.push(f);
      } catch (e) { log('체형 평가 파일 가져오기 실패', f, e.message); }
    }
  }
  return done;
}

// ── 파일: 받은 파일함(텔레그램) → PC 폴더(기본: 다운로드) → 인터넷 주소
const KO = { photo: '사진', video: '영상', catalog: '카탈로그 PDF' };
const EXT = { photo: /\.(jpe?g|png|webp)$/i, video: /\.(mp4|mov|m4v|webm)$/i, catalog: /\.pdf$/i };
const kindOf = n => Object.keys(EXT).find(k => EXT[k].test(n)) || '';
const mb = n => (n >= 1e6 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB');
const folder = () => String(cfg().folder || '').trim() || path.join(os.homedir(), 'Downloads');
function pcAll() {
  const root = folder(), out = [];
  const walk = (dir, depth) => {
    let es = []; try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { if (!depth) throw new Error(`PC 폴더를 열지 못했습니다(${root}). 설정 화면 ⑭에서 폴더를 확인해 주세요.`); return; }
    for (const e of es) {
      if (out.length >= 3000 || e.name.startsWith('.')) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 1) walk(full, depth + 1); continue; }
      const kind = kindOf(e.name); if (!kind || !e.isFile()) continue;
      try { const st = fs.statSync(full); out.push({ name: path.relative(root, full).replace(/\\/g, '/'), full, kind, size: st.size, mtime: st.mtimeMs }); } catch {}
    }
  };
  walk(root, 0);
  return out.sort((a, b) => b.mtime - a.mtime);
}
const flat = s => String(s).normalize('NFC').toLowerCase().replace(/[\s_.\-]+/g, ' ');
function pcFiles({ query } = {}) {
  const toks = flat(query || '').split(' ').filter(t => t && !/^(hip|힙|마번)$/.test(t));
  const hit = f => toks.every(t => (/^\d+$/.test(t) ? new RegExp(`(^|\\D)0*${+t}(?!\\d)`).test(f.name) : flat(f.name).includes(t)));
  const list = pcAll().filter(hit).slice(0, 40);
  if (!list.length) return `PC 폴더(${folder()})에 ${query ? `‘${query}’ 에 맞는 ` : ''}사진·영상·PDF 가 없습니다.`;
  return `PC 폴더(${folder()})의 사진·영상·PDF${query ? ` — ‘${query}’` : ''}(최근 것부터 ${list.length}개):\n` + list.map((f, i) => `${i + 1}) ${f.name} (${KO[f.kind]}, ${mb(f.size)}, ${fmtKst(new Date(f.mtime)).slice(5)})`).join('\n') + '\nconformation_evaluate 의 photo·video·catalog 에 이 이름을 그대로 넣으세요.';
}
const clean = s => path.basename(String(s)).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').slice(-140);
const MIME = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'video/x-m4v': '.m4v', 'application/pdf': '.pdf' };
async function download(u, want, dir) {
  const opt = { redirect: 'manual', signal: AbortSignal.timeout(10 * 60e3), headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36', accept: '*/*' } };
  let url = await safety.checkPublicUrl(u), res;
  for (let i = 0; ; i++) {
    res = await fetch(url.href, opt);
    const to = res.status >= 300 && res.status < 400 && res.headers.get('location');
    if (!to || i >= 6) break;
    url = await safety.checkPublicUrl(new URL(to, url).href);   // 넘겨진 주소도 집 안 주소가 아닌지 다시 본다
  }
  if (!res.ok) throw new Error(`${KO[want]} 주소를 받지 못했습니다(HTTP ${res.status})`);
  const type = String(res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), cd = res.headers.get('content-disposition') || '';
  let name = '';
  const m = cd.match(/filename\*=(?:UTF-8'')?([^;]+)/i) || cd.match(/filename="?([^";]+)/i);
  try { name = decodeURIComponent(m ? m[1].trim() : url.pathname.split('/').pop() || ''); } catch { name = url.pathname.split('/').pop() || ''; }
  name = clean(name || 'file');
  if (!kindOf(name) && MIME[type]) name += MIME[type];
  if (kindOf(name) !== want || /^text\/html/.test(type)) throw new Error(`그 주소는 ${KO[want]} 파일이 아닙니다(${type || '종류 모름'}). 웹 페이지가 아니라 파일을 바로 받는 주소를 주시거나, 파일을 PC 폴더(${folder()})에 받아 두고 말씀해 주세요.`);
  const max = want === 'video' ? 400e6 : 40e6, to = path.join(dir, name), out = fs.createWriteStream(to);
  let n = 0;
  try {
    for await (const c of res.body) { n += c.length; if (n > max) throw new Error(`${KO[want]} 파일이 너무 큽니다(${mb(max)} 이하)`); if (!out.write(c)) await new Promise(r => out.once('drain', r)); }
  } finally { await new Promise(r => out.end(r)); }
  return { path: to, name, size: n };
}
// 파일 이름 속 마번: hip_123 · keesep26_123_ · 0123.jpg 꼴(그 밖의 숫자는 날짜·순번일 수 있어 보지 않음)
function nameHip(n) {
  const b = path.basename(String(n)).replace(/\.\w+$/, '').toLowerCase();
  const m = b.match(/(?:^|[^a-z])hip[\s_#.-]*0*(\d{1,4})(?!\d)/) || b.match(/(?:kee|keen|keeneland|obs|ft)[a-z]*\d{2,4}_+0*(\d{1,4})(?=_|$)/) || b.match(/^0*(\d{1,4})(?:[\s_-]*(?:modified|edit(?:ed)?))?(?:\s*\(\d+\))?$/);
  return m ? m[1] : '';
}
// 작업 폴더에 둘 이름: 텔레그램이 이름을 지운 파일(photo1.jpg 등)은 받은 때를 붙여 말마다 다르게 한다(프로그램이 이름·크기가 같으면 같은 사진으로 보므로).
// 주인이 마번을 말했는데 이름에 없으면 앞에 붙인다 — 카탈로그의 마번이 다르면 프로그램이 알아챈다
function workName(name, stamp, hip) {
  let n = clean(name);
  if (/^(photo|video|image|img|file|movie|사진|영상)[\s_-]*\d{0,2}\.\w+$/i.test(n)) n = n.replace(/\.(\w+)$/, `_${stamp}.$1`);
  return hip && !nameHip(n) ? `hip_${hip}_${n}` : n;
}
async function pick(ref, want, dir, hip) {
  const s = String(ref || '').trim();
  if (!s) return null;
  if (/^https?:\/\//i.test(s)) return download(s, want, dir);
  let full = inbox.find(s), name = full && inbox.original(path.basename(full));
  const stamp = full ? (path.basename(full).match(/^\d{8}-\d{6}-\w{2}/) || [''])[0] : '';
  if (!full) {
    const b = flat(path.basename(s)), all = pcAll(), hit = all.find(f => f.name === s) || all.find(f => flat(path.basename(f.name)) === b);
    if (!hit) throw new Error(`‘${s}’ 파일을 찾지 못했습니다(받은 파일함과 PC 폴더 ${folder()}).`);
    full = hit.full; name = path.basename(hit.name);
  }
  if (kindOf(name) !== want) throw new Error(`‘${name}’은(는) ${KO[want]} 파일이 아닙니다.`);
  const to = path.join(dir, want === 'catalog' ? clean(name) : workName(name, stamp || Math.round(fs.statSync(full).mtimeMs / 1000).toString(36), hip));
  fs.copyFileSync(full, to);
  return { path: to, name: path.basename(to), size: fs.statSync(to).size };
}
// 카탈로그를 사진으로 받았거나 PDF 에 글자가 없을 때: 읽어 낸 영문 글을 글자 있는 PDF 로 만들어 프로그램에 넣는다
function textPdf(text) {
  const asc = s => s.normalize('NFKC').replace(/[‘’‚′]/g, "'").replace(/[“”„″]/g, '"').replace(/[–—−]/g, '-').replace(/[^\x20-\x7e]/g, ' ');
  const lines = [];
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    let l = asc(raw).trim();
    while (l.length > 140) { const c = l.lastIndexOf(' ', 140) > 60 ? l.lastIndexOf(' ', 140) : 140; lines.push(l.slice(0, c)); l = l.slice(c).trim(); }
    if (l) lines.push(l);
  }
  const pages = []; for (let i = 0; i < lines.length && pages.length < 3; i += 80) pages.push(lines.slice(i, i + 80));
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  pages.forEach((ls, i) => {
    const body = `BT /F1 7.5 Tf 9.5 TL 36 810 Td ${ls.map(l => `(${l.replace(/[\\()]/g, '\\$&')}) Tj T*`).join('\n')} ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`, `<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
  });
  let s = '%PDF-1.4\n'; const at = [];
  objs.forEach((o, i) => { at.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = s.length;
  s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(s, 'latin1');
}

// ── 화면 읽기·누르기(프로그램의 화면 요소만 쓴다)
const LOOK = `(() => {
  const one = s => String(s || '').replace(/\\s+/g, ' ').trim(), t = id => { const e = document.getElementById(id); return e ? one(e.textContent) : ''; };
  const stop = document.getElementById('bAutoStop'), d = document.querySelector('dialog[open]');
  return { ready: !!t('aiState'), ai: t('aiState'), runs: window.__gnRuns || 0, running: !!stop && !stop.disabled, msg: t('autoMsg'), toast: t('toast'), cat: t('catMsg'),
    steps: [...document.querySelectorAll('#autoSteps li')].map(li => ({ s: (li.className.match(/as-(\\w+)/) || [])[1] || '', n: one((li.querySelector('b') || {}).textContent), m: one((li.querySelector('.small') || {}).textContent) })),
    dlg: d && { id: d.id, text: one([...d.querySelectorAll('p')].map(p => p.textContent).join(' ')), btn: [...d.querySelectorAll('button')].filter(b => !b.hidden).map(b => ({ id: b.id, t: one(b.textContent) })) } };
})()`;
// 자동 평가가 몇 번 시작됐는지 센다(금방 끝나도 놓치지 않게: ‘멈추기’ 단추가 켜지는 때마다)
const WATCH = `(() => { window.__gnRuns = 0; new MutationObserver(rs => { for (const r of rs) if (r.oldValue !== null) window.__gnRuns++; }).observe(document.getElementById('bAutoStop'), { attributes: true, attributeFilter: ['disabled'], attributeOldValue: true }); })()`;
const CLICK = id => `(() => { const b = document.getElementById(${JSON.stringify(id)}); if (!b || b.disabled) return false; b.click(); return true; })()`;
const FILL = o => `((o) => { const done = []; for (const [k, v] of Object.entries(o)) { const e = document.getElementById('f_' + k); if (!e) continue;
  if (e.tagName === 'SELECT') { const p = [...e.options].find(x => x.value === v || x.textContent.trim() === v); if (!p) continue; e.value = p.value; } else e.value = v;
  e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); if (e.value) done.push(k); } return done; })(${JSON.stringify(o)})`;
// 결과: 값은 프로그램이 계산한 그대로. 판이 바뀌어 없는 이름이 있어도 나머지는 읽는다
const RESULT = `(() => {
  const g = (f, d) => { try { const v = f(); return v === undefined ? d : v; } catch (e) { return d; } }, val = id => g(() => String(document.getElementById(id).value || '').trim(), '');
  const res = g(() => compute(), null) || {}, fe = g(() => S.fsEst, null);
  return { ver: g(() => APP_VER, ''), info: g(() => readInfo(), {}), score: res.score == null ? null : +(+res.score).toFixed(1), grade: g(() => res.grade.g, '') || '', raw: res.raw == null ? null : +(+res.raw).toFixed(1), srcPen: res.srcPen || 0,
    range: g(() => { const r = gradeRange(res); return r ? (r.loG === r.hiG ? r.loG + ' 한 구간' : r.loG + '~' + r.hiG) + '(' + r.lo.toFixed(1) + '~' + r.hi.toFixed(1) + '점)' : ''; }, ''),
    fs: fe ? { label: String(fe.label), lo: String(fe.lo), hi: String(fe.hi), n: fe.n } : null,
    gait: g(() => (res.g && res.g.n ? { n: res.g.n, ot: +res.g.ot.toFixed(2), L: res.g.L ? +res.g.L.toFixed(2) : null, qc: res.qc && res.qc.label } : null), null),
    flags: g(() => FLAGS.filter(f => S.flags[f.k]).map(f => f.n + (f.p ? '(' + f.p + '점)' : '')), []),
    items: g(() => ITEMS.map(it => [it.n, S.scores[it.k] || null]), []),
    text: Object.fromEntries(['strong', 'check', 'apt', 'conf', 'gait', 'overall', 'checks', 'dmKo', 'dmPlus', 'dmMinus'].map(k => [k, val('t_' + k)])),
    state: g(() => S.autoState, null), warn: g(() => { const e = document.getElementById('idWarnBox'); return e && !e.hidden ? e.textContent.trim() : ''; }, ''),
    market: g(() => document.getElementById('srMsg').textContent.trim(), ''), rec: g(() => S.editingId, '') || '' };
})()`;
const MARK = { ok: '✓', fail: '✗', run: '▶', skip: '–', wait: '·' };
const mmss = ms => `${Math.floor(ms / 60e3)}분 ${p2(Math.floor(ms / 1000) % 60)}초`;
const progressText = (head, steps, ms) => `${head} — ${mmss(ms)}\n` + steps.map(s => `${MARK[s.s] || '·'} ${s.n}${(s.s === 'run' || s.s === 'fail') && s.m ? ' — ' + clip(s.m.replace(/\s*—.*$/, ''), 60) : ''}`).join('\n');

// 도구 입력 이름 → 프로그램 칸 이름
const FIELDS = { hip: 'hip', sale: 'sale', name: 'name', sex: 'sex', coat: 'coat', dob: 'dob', sire: 'sire', dam: 'dam', damsire: 'damsire', consignor: 'cons', price: 'price', mstn: 'mstn', source: 'source', sale_date: 'saleDate', field_date: 'fieldDate', field_grade: 'fieldGrade', field_note: 'fieldNote', vet: 'vet', note: 'note' };
function typed(input) {
  const o = {};
  for (const [k, f] of Object.entries(FIELDS)) { const v = String(input[k] == null ? '' : input[k]).trim().slice(0, 300); if (v) o[f] = k === 'hip' ? v.replace(/\D/g, '').replace(/^0+/, '') : k === 'mstn' ? v.toUpperCase() : v; }
  return o;
}
class Stopped extends Error { constructor() { super('주인이 평가를 멈췄습니다.'); } }

async function evaluate(input = {}, { progress = async () => {}, approve = async () => false, signal } = {}) {
  const P = current();
  if (!P) throw new Error(NEED);
  const key = secrets.get('anthropicKey');
  if (!key) throw new Error('Claude API 키가 없습니다(설정 ①).');
  const k = kst(), work = path.join(dirOf('work'), `${k.y}${p2(k.m)}${p2(k.d)}-${p2(k.h)}${p2(k.mi)}${p2(k.s)}`);
  fs.mkdirSync(work, { recursive: true });
  sweep();
  const info = typed(input);
  const F = { photo: await pick(input.photo, 'photo', work, info.hip), video: await pick(input.video, 'video', work, info.hip), catalog: await pick(input.catalog, 'catalog', work) };
  if (!F.photo && !F.video) throw new Error('말 옆모습(측면 정립) 사진이나 걸음걸이 영상이 있어야 평가할 수 있습니다. 카탈로그만으로는 평가하지 않습니다.');
  if (input.catalog_text && String(input.catalog_text).trim().length > 40) {
    const to = path.join(work, 'catalog_text.pdf');
    fs.writeFileSync(to, textPdf(input.catalog_text));
    F.catalog = { path: to, name: path.basename(to), size: fs.statSync(to).size, made: true };
  }
  const c = config.get(), left = c.dailyBudgetUsd - claude.todayUsd(), need = COST[F.video ? 'video' : 'photo'];
  if (left < need) throw new Error(`오늘 남은 금액이 약 $${Math.max(0, left).toFixed(2)}라 평가를 끝까지 못 할 수 있어 시작하지 않았습니다(한 두에 보통 $${need.toFixed(1)} 안쪽). 텔레그램에서 /budget ${Math.ceil(c.dailyBudgetUsd + need)} 처럼 하루 한도를 올린 뒤 다시 시켜 주세요.`);

  const odd = info.hip ? [F.photo, F.video].filter(f => f && nameHip(f.name) && nameHip(f.name) !== info.hip) : [];
  if (odd.length && !await approve({ title: '체형 평가: 같은 말이 맞나요?', detail: `말씀하신 마번은 Hip ${info.hip}인데 파일 이름은 ${odd.map(f => `${f.name}(Hip ${nameHip(f.name)})`).join(', ')}입니다.\n승인 → Hip ${info.hip}으로 평가\n거절 → 시작하지 않음` })) throw new Error('마번과 파일 이름이 달라 평가를 시작하지 않았습니다. 맞는 파일이나 마번을 다시 알려 주세요.');

  const t0 = Date.now();
  const who = info.hip ? `Hip ${info.hip}` : info.name || (F.photo || F.video).name.replace(/\.\w+$/, '').slice(0, 40);
  const head = `${who} 체형·보행 평가 중(프로그램 ${verT(P)})`;
  note('체형 평가', `${who} 시작 — ${Object.entries(F).filter(([, v]) => v).map(([n, v]) => `${KO[n]} ${mb(v.size)}`).join(', ')}`);
  const files = []; let savedRec = '';
  let shown = '', shownAt = 0;
  const show = async (steps, force) => {
    const t = progressText(head, steps, Date.now() - t0), core = t.replace(/^.*\n/, '');
    if (!force && (core === shown ? Date.now() - shownAt < 60e3 : Date.now() - shownAt < 8000)) return;
    shown = core; shownAt = Date.now(); await progress(t);
  };

  return browser.withTab(async tab => {
    const stat = await host.attach(tab, { key, signal, onFile: f => { files.push(f); }, onSet: (p, id) => { if (p === 'evals1y') savedRec = id; } });
    tab.on(ev => { if (ev.method === 'Runtime.exceptionThrown') log('체형 평가 페이지 오류', clip(JSON.stringify((ev.params.exceptionDetails || {}).exception || ev.params), 400)); });
    const stopIf = async () => { if (!signal || !signal.aborted) return; await tab.eval(CLICK('bAutoStop')).catch(() => {}); throw new Stopped(); };
    const over = () => { if (Date.now() - t0 > LIMIT_MS()) throw new Error(`평가가 ${Math.round(LIMIT_MS() / 60e3)}분을 넘겨 멈췄습니다.`); };
    const asked = [], times = {}; let refused = false;
    // 프로그램이 묻는 창에 답한다: 다른 말의 파일일 수 있다는 물음만 주인에게 묻고, 나머지는 정해 둔 대로
    const answer = async d => {
      let id = '';
      if ((times[d.id + d.text] = (times[d.id + d.text] || 0) + 1) > 3) throw new Error(`평가 프로그램의 물음에 답하지 못했습니다: ${clip(d.text, 200)}`);
      if (d.id === 'sideDlg') id = 'sideKeep';
      else if (d.id === 'staleDlg') id = 'staleRegen';
      else if (d.id === 'horseDlg' && /문장/.test(d.text) && /다시/.test(d.text)) id = 'horseA';
      else {
        const yes = d.btn.find(b => /같은 말|그대로/.test(b.t)) || d.btn[0], no = d.btn.find(b => b !== yes) || yes;
        // 시작 전에 이미 ‘같은 말’이라고 하셨으면 다시 묻지 않는다
        const ok = odd.length > 0 && /Hip/.test(d.text) || await approve({ title: '체형 평가: 올린 파일을 확인해 주세요', detail: `${d.text}\n\n승인 → ‘${yes.t}’\n거절 → ‘${no.t}’` });
        id = (ok ? yes : no).id; asked.push(`${clip(d.text, 160)} → ${ok ? yes.t : no.t}`); if (!ok) refused = true;
      }
      log('체형 평가 물음', d.id, clip(d.text, 160), '→', id);
      await tab.eval(CLICK(id));
      await sleep(400);
    };
    await tab.goto(pathToFileURL(P.path).href);
    let v = null;
    for (let i = 0; i < 120; i++) { await stopIf(); v = await tab.eval(LOOK).catch(() => null); if (v && v.ready) break; await sleep(300); }
    if (!v || !v.ready) throw new Error('평가 프로그램이 열리지 않았습니다(비서용 크롬에서 파일을 열지 못함).');
    if (/쓸 수 없/.test(v.ai)) throw new Error('평가 프로그램에 AI 를 연결하지 못했습니다. 비서를 다시 켠 뒤 다시 시켜 주세요.');
    if (Object.keys(info).length) await tab.eval(FILL(info));
    await tab.eval(WATCH);
    const list = [F.photo, F.video, F.catalog].filter(Boolean).map(f => f.path);
    const { result } = await tab.send('Runtime.evaluate', { expression: 'document.getElementById("aFile")' });
    await tab.eval('document.getElementById("aFile").addEventListener("change", e => { window.__gnGot = e.target.files.length; }, { capture: true, once: true })');
    await tab.send('DOM.setFileInputFiles', { files: list, objectId: result.objectId });
    const got = await tab.eval('window.__gnGot || 0');
    if (got !== list.length) throw new Error(`비서용 크롬이 파일을 다 읽지 못했습니다(${list.length}개 가운데 ${got}개). 파일 이름을 영문으로 바꿔 다시 보내 보세요.`);

    // 한 번 돌리기: 시작을 기다리고(카탈로그 읽기·영상 열기 포함) 끝날 때까지 지켜본다
    const run = async (startMs, runs0 = 0) => {
      const s0 = Date.now(); let began = false, idle = 0, prev = '';
      for (;;) {
        await stopIf(); over();
        if (stat.fatal) { await tab.eval(CLICK('bAutoStop')).catch(() => {}); throw new Error(stat.fatal); }
        v = await tab.eval(LOOK, 60000);
        if (v.dlg) { await answer(v.dlg); if (!began && refused && !(await tab.eval(LOOK)).running) { await sleep(3000); if (!(await tab.eval(LOOK)).running) return false; } continue; }
        if (v.runs > runs0) began = true;
        if (v.running) { idle = 0; await show(v.steps, v.steps.map(x => x.n + x.s).join() !== prev && Date.now() - shownAt > 5000); prev = v.steps.map(x => x.n + x.s).join(); }
        else if (began) { if (++idle >= 2) return true; }
        else if (/열지 못했습니다|만 받습니다/.test(v.toast)) { if (!F.photo || !F.video) throw new Error(`평가 프로그램이 파일을 열지 못했습니다: ${v.toast}`); }
        if (!began && Date.now() - s0 > startMs) return false;
        await sleep(1000);
      }
    };
    if (!(await run(200e3))) throw new Error(refused ? '같은 말의 파일이 아니라고 하셔서 평가를 시작하지 않았습니다.' : `평가가 시작되지 않았습니다${v && v.toast ? `(${clip(v.toast, 200)})` : ''}.`);
    let R = await tab.eval(RESULT, 60000);
    // 일부 단계가 실패했으면(한도·키 문제가 아니면) 프로그램이 하는 방법대로 한 번 이어서 돌린다
    if (R.state && !R.state.done && (R.state.fails || []).length && !stat.budget && await tab.eval(CLICK('bAuto'))) { await run(15e3, v.runs); R = await tab.eval(RESULT, 60000); }
    await show(v.steps, true);

    // Word 평가서 받기
    const take = async (btn, re, ms) => {
      const n0 = files.length;
      if (!await tab.eval(CLICK(btn))) return null;
      for (const end = Date.now() + ms; Date.now() < end;) {
        await stopIf();
        const f = files.slice(n0).find(x => re.test(x.name)); if (f) return f;
        const q = await tab.eval(LOOK, 60000); if (q.dlg) await answer(q.dlg);
        if (/만들지 못했습니다/.test(q.toast) && !files.slice(n0).length) { await sleep(1500); if (!files.slice(n0).length) { log('체형 평가 Word 실패', q.toast); return null; } }
        await sleep(500);
      }
      return null;
    };
    const word = R.score != null ? await take('bDocx', /\.docx$/i, 180e3) : null;
    if (word) R = await tab.eval(RESULT, 60000);
    // 기록 저장(이 PC) + 원래 프로그램에서 이어 고칠 수 있는 기록 파일(JSON)
    await tab.eval(CLICK('bSave')).catch(() => {});
    for (let i = 0; i < 60 && !savedRec; i++) await sleep(500);
    const json = await take('bJson', /\.json$/i, 60e3).catch(() => null);
    const out = keep({ R, word, json, rec: savedRec });
    note('체형 평가', `${label(R.info)} ${R.grade ? `${R.grade} ${R.score}점` : '채점 안 됨'} · AI ${stat.calls}번 $${stat.usd.toFixed(2)} · ${mmss(Date.now() - t0)}`);
    return { ...out, label: label(R.info), word, R, steps: v.steps, msg: v.msg, usd: stat.usd, calls: stat.calls, ms: Date.now() - t0, text: resultText({ R, v, stat, F, asked, out, word, P, ms: Date.now() - t0 }) };
  }, { awake: true });
}

const label = i => (i ? [i.hip && `Hip ${i.hip}`, i.name || [i.sire, i.dam].filter(Boolean).join(' × ')].filter(Boolean).join(' · ') || '평가 대상' : '평가 대상');
// 받은 파일을 보고서 폴더(메일에 붙일 수 있음)와 기록 폴더에 둔다
function keep({ R, word, json, rec }) {
  const uniq = (dir, name) => { const e = path.extname(name), b = path.basename(name, e); let n = name; for (let i = 2; fs.existsSync(path.join(dir, n)); i++) n = `${b}_${i}${e}`; return n; };
  let wordName = '', jsonName = '';
  if (word) { fs.mkdirSync(dataPath('reports'), { recursive: true }); wordName = uniq(dataPath('reports'), clean(word.name).replace(/\.docx$/i, `_${kstDate().replace(/-/g, '')}.docx`)); fs.writeFileSync(dataPath('reports', wordName), word.buf); }
  if (json) { jsonName = uniq(dirOf('json'), clean(json.name).replace(/\.json$/i, `_${kstDate().replace(/-/g, '')}.json`)); fs.writeFileSync(path.join(dirOf('json'), jsonName), json.buf); }
  const list = index(); list.push({ at: new Date().toISOString(), rec, info: { hip: R.info.hip, sale: R.info.sale, name: R.info.name, sire: R.info.sire, dam: R.info.dam, mstn: R.info.mstn }, grade: R.grade, score: R.score, word: wordName, json: jsonName });
  fs.writeFileSync(path.join(dirOf(), 'index.json'), JSON.stringify(list.slice(-500), null, 1));
  return { wordName, jsonName };
}
function index() { try { return JSON.parse(fs.readFileSync(path.join(dirOf(), 'index.json'), 'utf8')); } catch { return []; } }
// 작업 폴더는 사흘, 기록 파일(JSON)은 반년 두고 지운다
function sweep() {
  const old = (dir, days) => { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); try { if (Date.now() - fs.statSync(p).mtimeMs > days * 86400e3) fs.rmSync(p, { recursive: true, force: true }); } catch {} } };
  try { old(dirOf('work'), 3); old(dirOf('json'), 180); } catch {}
}

function resultText({ R, v, stat, F, asked, out, word, P, ms }) {
  const i = R.info || {}, L = [], st = R.state;
  L.push(`[평가 결과 — 프로그램 ${verT(P)} 이 계산한 그대로]`);
  L.push(`${label(i)}${i.name && i.sire ? ` (${i.sire} × ${i.dam || '?'})` : ''} · ${[i.sale, i.sex, i.coat, i.dob && i.dob + '생'].filter(Boolean).join(' · ')} · MSTN ${i.mstn || '미확인'}`);
  L.push(R.grade ? `De Meric ${R.grade} · ${R.score}점${R.srcPen ? `(자료 보정 −${R.srcPen} 반영)` : ''}${R.range ? ` · 등급 범위 ${R.range}` : ''}${R.fs ? ` · FotoSelect 추정 ${R.fs.label}(범위 ${R.fs.lo}~${R.fs.hi}, 대장 ${R.fs.n}두)` : ' · FotoSelect 추정 없음(대장 없음)'}` : '채점하지 못함');
  if (R.gait) L.push(`측면 보행: 오버트랙 ${R.gait.ot} H(${R.gait.n}회)${R.gait.L ? ` · 보폭 ${R.gait.L} H` : ''}${R.gait.qc ? ` · ${R.gait.qc}` : ''}`);
  if (R.flags.length) L.push(`특기: ${R.flags.join(', ')}`);
  if (R.items.some(x => x[1])) L.push(`항목 점수(1~5): ${R.items.map(([n, s]) => `${n} ${s == null ? '—' : s}`).join(' · ')}`);
  for (const [k, n] of [['strong', '강점'], ['check', '확인 필요'], ['apt', '거리 적성'], ['overall', '종합 의견'], ['checks', '실견·추가 확인 사항'], ['dmKo', '필드 노트']]) if (R.text[k]) L.push(`[${n}] ${clip(R.text[k], 1500)}`);
  if (R.market) L.push(`[경매 결과 파일] ${clip(R.market, 300)}`);
  if (R.warn) L.push(`[주의] ${R.warn}`);
  L.push(`[진행] ${v.steps.map(s => `${s.n}: ${{ ok: '됨', fail: '실패', skip: '건너뜀' }[s.s] || s.s}${s.s !== 'ok' && s.m ? `(${clip(s.m, 120)})` : ''}`).join(' · ')}`);
  if (st && !st.done) L.push(`[미완료] ${[st.why, (st.fails || []).map(f => `${f.n}: ${clip(f.m, 120)}`).join(' / ')].filter(Boolean).join(' — ')} — 지금 점수는 임시값입니다.`);
  if (stat.budget) L.push('[미완료] 하루 한도에 닿아 일부 AI 단계를 하지 못했습니다(/budget 으로 올린 뒤 다시).');
  if (stat.fallback) L.push(`(${stat.fallback} 모델을 이 API 키로 쓸 수 없어 기본 모델로 계산했습니다)`);
  if (!F.photo) L.push('(측면 정립 사진이 없어 채점과 평가서는 만들지 않음 — 옆모습 사진을 보내면 만들 수 있음)');
  if (!F.video) L.push('(걸음걸이 영상이 없어 ‘사진만’으로 평가함 — 보행 항목은 중립, 자료 보정 감점)');
  if (!F.catalog) L.push('(카탈로그 PDF 없음 — 혈통 문장은 비어 있거나 파일 이름·사진 띠에서 읽은 것만)');
  if (asked.length) L.push(`[주인에게 물은 것] ${asked.join(' / ')}`);
  L.push(`걸린 시간 ${mmss(ms)} · AI ${stat.calls}번 약 $${stat.usd.toFixed(2)}`);
  L.push(word ? `Word 평가서 ${out.wordName} 를 주인에게 이미 보냈습니다.` : 'Word 평가서는 만들지 못했습니다.');
  L.push('[답 쓰는 법] 첫 줄에 등급·점수 결론, 이어 강점 두세 개·확인할 점 두세 개·거리 적성을 한 줄씩. 미완료·없는 자료가 있으면 한 줄로 밝힘. 말 이름(또는 Hip) 뒤에 MSTN 을 괄호로 붙임. 사라고 권하지 않음. 점수와 문장은 프로그램 것 그대로 쓰고 새로 지어내지 않음.');
  return L.join('\n');
}

// ── 지난 평가: 목록 보기, Word·기록 파일(JSON) 다시 꺼내기
function records({ query, send } = {}) {
  const toks = flat(query || '').split(' ').filter(t => t && !/^(hip|힙|마번)$/.test(t));
  const mine = index().reverse(), have = new Set(mine.map(x => x.rec).filter(Boolean));
  const old = store.list('evals1y').filter(x => !have.has(x.id)).map(x => ({ at: x.v.updatedAt || '', rec: x.id, info: x.v.info || {}, grade: (x.v.result || {}).grade || '', score: (x.v.result || {}).score, old: true }));
  const all = [...mine, ...old].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const hit = all.filter(x => toks.every(t => (/^\d+$/.test(t) ? String(x.info.hip || '').replace(/^0+/, '') === String(+t) : flat(Object.values(x.info).join(' ')).includes(t))));
  if (!hit.length) return { text: query ? `‘${query}’ 평가 기록이 없습니다.` : '평가 기록이 없습니다.' };
  if (send === 'word' || send === 'json') {
    const x = hit.find(y => y[send]), dir = send === 'word' ? dataPath('reports') : dirOf('json');
    if (!x || !fs.existsSync(path.join(dir, x[send]))) return { text: `그 말의 ${send === 'word' ? 'Word 평가서' : '기록 파일'}가 이 PC 에 없습니다${hit[0].old ? '(예전에 원래 프로그램에서 한 평가라 기록만 있음)' : ''}.` };
    return { file: { name: x[send], buf: fs.readFileSync(path.join(dir, x[send])) }, text: `${x[send]} 를 주인에게 보냈습니다.${send === 'json' ? ' 원래 프로그램(claude.ai 의 ‘1세마 체형·보행 평가’)의 ‘JSON 불러오기’로 열어 점수·점·문장을 고칠 수 있습니다.' : ''}` };
  }
  const T = x => `${label(x.info)}${x.info.name && x.info.sire ? ` (${x.info.sire} × ${x.info.dam || '?'})` : ''} · MSTN ${x.info.mstn || '미확인'} · ${x.grade || '—'} ${x.score == null ? '' : (+x.score).toFixed(1) + '점'} · ${x.info.sale || ''} · ${x.at ? kstDate(new Date(x.at)) : ''}${x.word ? ' · Word 있음' : ''}`;
  return { text: `평가 기록 ${hit.length}건(최근 것부터):\n` + hit.slice(0, 30).map((x, i) => `${i + 1}) ${T(x)}`).join('\n') };
}

// ── 설정 화면: 상태와 시험(프로그램을 열어 필요한 것이 다 되는지 본다 — AI 는 부르지 않음)
function status() {
  const p = current();
  return { program: p ? { ver: verT(p), date: p.date, title: p.title } : null, data: dataStatus(), folder: folder(), folderSet: !!String(cfg().folder || '').trim(), complexModel: cfg().complexModel, done: index().length };
}
async function test() {
  const P = current();
  if (!P) return { ok: false, message: NEED };
  const got = await browser.withTab(async tab => {
    await host.attach(tab, { key: '', signal: null });
    await tab.goto(pathToFileURL(P.path).href);
    let v = null; for (let i = 0; i < 80; i++) { v = await tab.eval(LOOK).catch(() => null); if (v && v.ready) break; await sleep(300); }
    if (!v || !v.ready) return { open: false };
    return { open: true, ai: !/쓸 수 없/.test(v.ai), ...(await tab.eval(`(async () => {
      const ld = u => new Promise(r => { const s = document.createElement('script'); s.src = u; s.onload = () => r(true); s.onerror = () => r(false); document.head.appendChild(s); setTimeout(() => r(false), 20000); });
      const libs = [...new Set((document.documentElement.innerHTML.match(/https:\\/\\/cdn\\.jsdelivr\\.net\\/npm\\/[^'"\\s]+\\.js/g) || []))].filter(u => !/worker/.test(u));
      const bad = []; for (const u of libs) if (!(await ld(u))) bad.push(u.split('/npm/')[1]);
      let h264 = false; try { h264 = (await VideoDecoder.isConfigSupported({ codec: 'avc1.640028', codedWidth: 1920, codedHeight: 1080 })).supported; } catch (e) {}
      return { libs: libs.length, bad, h264 };
    })()`, 90000)) };
  }, { awake: true });
  if (!got.open) return { ok: false, message: '평가 프로그램을 비서용 크롬에서 열지 못했습니다.' };
  const bad = [!got.ai && 'AI 연결부가 붙지 않음', got.bad.length && `부품을 받지 못함(${got.bad.join(', ')}) — 인터넷 연결 확인`, !got.h264 && '이 브라우저가 MP4(H.264) 영상을 바로 풀지 못함 — 크롬을 최신으로'].filter(Boolean);
  return { ok: !bad.length, message: bad.length ? `프로그램 ${verT(P)}은 열리지만: ${bad.join(' · ')}` : `프로그램 ${verT(P)} 열기·AI 연결·Word 부품·영상 풀기 모두 됩니다(AI 는 부르지 않음).\n자료: ${dataText()}` };
}

module.exports = { evaluate, records, pcFiles, inspect, saveProgram, programText, isData, importData, dataText, dataStatus, importNear, current, programs, status, test, textPdf, kindOf, folder, verT, nameHip, workName, NEED };
