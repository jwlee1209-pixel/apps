'use strict';
// 시험용으로 지어낸 ‘체형·보행 평가’ 프로그램. 비서가 쓰는 화면 요소와 window.claude 호출 모양만 흉내 낸다(계산·등급·점수·문장은 모두 지어낸 것).
const zlib = require('zlib');

const html = (no = 7, { drop = '' } = {}) => `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>시험용 1세마 체형·보행 평가</title></head><body>
<button id="bDocx">Word</button><button id="bJson">JSON</button><button id="bSave">저장</button><button id="bAuto">자동 평가</button>
<section id="s1"><input type="file" id="aFile" multiple><input type="checkbox" id="autoOn" checked><span id="aiState"></span><span id="catMsg"></span>
${['hip', 'sale', 'name', 'coat', 'dob', 'sire', 'dam', 'damsire', 'cons', 'price', 'saleDate', 'fieldDate', 'fieldGrade', 'fieldNote', 'vet', 'note'].map(k => `<input id="f_${k}">`).join('')}
<select id="f_sex"><option>수말</option><option>암말</option></select><select id="f_mstn"><option>미확인</option><option>AA</option><option>AG</option><option>GG</option></select><select id="f_source"><option value="공식">공식</option><option value="실견">실견</option></select></section>
<div id="autoCard"><span id="autoMsg"></span><ol id="autoSteps"></ol><button id="bAutoStop" disabled>멈추기</button></div>
${['strong', 'check', 'apt', 'conf', 'gait', 'overall', 'checks', 'dmKo', 'dmPlus', 'dmMinus'].map(k => `<textarea id="t_${k}"></textarea>`).join('')}
<div id="toast"></div><div id="srMsg"></div><div id="idWarnBox" hidden></div>
<dialog id="horseDlg"><p id="horseMsg"></p><button id="horseA"></button><button id="horseB"></button><button id="horseC">취소</button></dialog>
<script>
const APP_VER = '2026.01.02(${no})', $ = id => document.getElementById(id);
const S = { scores: {}, flags: {}, fsEst: null, autoState: null, editingId: '', led: 0, files: {} }, AUTO = { ctl: null, done: {} };
const ITEMS = [{ k: 'a', n: '가짜 균형' }, { k: 'b', n: '가짜 다리' }], FLAGS = [{ k: 'x', n: '가짜 특기', p: -2 }], STEPS = [['lm', '기준점'], ['gait', '걸음'], ['score', '채점'], ['text', '문장']], st = {};
const readInfo = () => { const o = {}; document.querySelectorAll('[id^=f_]').forEach(e => { o[e.id.slice(2)] = e.value; }); return o; };
const compute = () => { const v = S.scores.a ? 60.25 + S.scores.a : null; return { score: v, raw: v, srcPen: S.files.video ? 0 : 2, grade: v == null ? null : { g: 'B' }, g: S.gait ? { n: 2, ot: 0.114, L: 1.62 } : { n: 0 }, qc: { label: '측정 양호' } }; };
const gradeRange = r => (r.score == null ? null : { lo: r.score - 1, hi: r.score + 1, loG: 'B', hiG: 'B+' });
const mark = (k, s, m) => { st[k] = [s, m || '']; $('autoSteps').innerHTML = STEPS.map(([q, n]) => '<li class="as-' + (st[q] || ['wait'])[0] + '"><span></span><b>' + n + '</b> <span class="muted small">' + ((st[q] || [])[1] || '') + '</span></li>').join(''); };
const ask = (msg, a, b) => new Promise(res => { $('horseMsg').textContent = msg; $('horseA').textContent = a; $('horseB').textContent = b; const d = $('horseDlg'); for (const [i, v] of [['horseA', 'a'], ['horseB', 'b'], ['horseC', 'c']]) $(i).onclick = () => { d.close(); res(v); }; d.showModal(); });
const blobOf = async f => { const bm = await createImageBitmap(f), c = new OffscreenCanvas(bm.width, bm.height); c.getContext('2d').drawImage(bm, 0, 0); return c.convertToBlob({ type: 'image/jpeg' }); };
async function run() {
  AUTO.ctl = new AbortController(); const signal = AUTO.ctl.signal, fails = []; $('bAutoStop').disabled = false; S.autoState = { done: false, why: '도중에 멈춤', fails };
  const step = async (k, n, f) => { if (AUTO.done[k]) return mark(k, 'ok'); mark(k, 'run', 'AI가 보는 중… — 덧붙인 말'); try { const m = await f(); AUTO.done[k] = 1; mark(k, m === 'skip' ? 'skip' : 'ok', m === 'skip' ? '파일 없음' : ''); } catch (e) { if (e.code === 'cancelled') throw e; mark(k, 'fail', (e.code || e.message) + (e.reason ? ' ' + e.reason : '')); fails.push({ k, n, m: e.code || e.message }); } };
  try {
    await step('lm', '기준점', async () => { if (!S.files.photo) return 'skip'; const b = await blobOf(S.files.photo); S.lm = await S.sample.json('[task:lm]\\n그림에서 기준점을 찾으세요', { images: [b, b], modelTier: 'complex', signal }); });
    await step('gait', '걸음', async () => { if (!S.files.video) return 'skip'; S.gait = await S.sample.json('[task:gait]\\n' + S.files.video.name + ' ' + S.files.video.size, { modelTier: 'default', signal }); });
    if (S.files.photo) {
      await step('score', '채점', async () => { const r = await S.sample.json('[task:score]\\n' + JSON.stringify(readInfo()), { modelTier: 'complex', signal }); S.scores = r.scores; S.fsEst = S.led ? { label: 'P2', lo: 'P1', hi: 'P3', n: S.led } : null; });
      await step('text', '문장', async () => { const r = await S.sample.json('[task:text]\\n문장', { signal }); for (const k in r) if ($('t_' + k)) $('t_' + k).value = r[k]; });
    }
    S.autoState = { done: !fails.length, why: '', fails }; $('autoMsg').textContent = fails.length ? '미완료' : '완료';
  } catch (e) { S.autoState.why = '평가를 도중에 멈춤'; $('autoMsg').textContent = '멈췄습니다'; }
  finally { $('bAutoStop').disabled = true; }
}
$('bAuto').onclick = run; $('bAutoStop').onclick = () => AUTO.ctl.abort();
const hipOf = n => (n.match(/hip[_ ]?(\\d+)/i) || [])[1];
$('aFile').addEventListener('change', async e => {
  const fs = [...e.target.files]; e.target.value = '';
  const f = { photo: fs.find(x => /\\.(jpg|png)$/i.test(x.name)), video: fs.find(x => /\\.(mp4|mov)$/i.test(x.name)), pdf: fs.find(x => /\\.pdf$/i.test(x.name)) }, hips = [...new Set([f.photo, f.video].filter(Boolean).map(x => hipOf(x.name)).filter(Boolean))];
  if (hips.length > 1 && await ask('올린 파일의 Hip이 서로 다릅니다 — ' + hips.join(' · '), '올리지 않음', '같은 말이 맞음 — 그대로 올리기') !== 'b') return;
  if (f.pdf) { const t = await f.pdf.text(); const s = (t.match(/\\(BY ([A-Z ]+?),/) || [])[1]; if (s) $('f_sire').value = s; $('catMsg').textContent = '카탈로그 ' + f.pdf.size; }
  if (hips[0] && !$('f_hip').value) $('f_hip').value = hips[0];
  S.files = f; if (f.photo || f.video) setTimeout(run, 200);
});
$('bDocx').onclick = async () => { S.docs = (S.docs || 0) + 1; await S.downloads.save({ filename: 'Hip' + $('f_hip').value + '_체형보행평가.docx', data: new Blob(['PK-docx ' + JSON.stringify({ info: readInfo(), led: S.led, text: $('t_overall').value, pad: 'x'.repeat(1500000) })]) }); };
$('bJson').onclick = () => S.downloads.save({ filename: 'Hip' + $('f_hip').value + '_평가.json', data: new Blob([JSON.stringify({ info: readInfo(), v: 1 })]) });
$('bSave').onclick = async () => { S.editingId = S.editingId || 'rec' + Date.now(); await S.db.collection('evals1y').doc(S.editingId).set({ id: S.editingId, info: readInfo(), result: { score: compute().score, grade: 'B' }, updatedAt: new Date().toISOString() }); };
(async () => {
  const u = window.claude ? n => claude.use(n) : async () => null;
  [S.db, S.downloads, S.user, S.sample] = await Promise.all(['db', 'downloads', 'user', 'sample'].map(u));
  if (S.db) { const d = await S.db.collection('data/users/' + await S.user.id()).doc('fsLedger').get(); S.led = d.exists ? d.data().n : 0; S.db.collection('evals1y').onSnapshot(q => { S.recs = q.docs.map(x => x.data()); }); }
  const lim = S.sample && await S.sample.limits();
  $('aiState').textContent = lim && lim.images ? '· AI 쓸 준비됨' : '· 이 화면에서는 AI를 쓸 수 없음';
})();
</script></body></html>`.replace(drop ? new RegExp(` id="${drop}"`) : /$^/, '');

// 아주 작은 PNG(가로 w·세로 h, 한 색)
function png(w = 40, h = 30) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const chunk = (t, d) => { const h0 = Buffer.alloc(4), e = Buffer.alloc(4), b = Buffer.concat([Buffer.from(t), d]); h0.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([h0, b, e]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 0x6b)]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
// 프로그램이 읽는 자료 묶음(지어낸 것)
const data = (n = 12, at = '2026-01-05T00:00:00Z') => Buffer.from(JSON.stringify({ format: 'gilnavi-conformation-data', v: 1, collections: {
  'data/users/u_fake123': { fsLedger: { n, name: '가짜 대장', json: '[]', savedAt: at }, knField: { recs: { a: { hip: '12' } }, savedAt: at }, saleIdx: { v: 1, sales: [{ id: 'x', name: '2099 가짜 경매' }], savedAt: at } },
  evals1y: { old1: { id: 'old1', info: { hip: '31', sire: '가짜부', dam: '가짜모', mstn: 'GG', sale: '2099 가짜 경매' }, result: { score: 55.5, grade: 'C' }, updatedAt: at } },
} }));

module.exports = { html, png, data };
