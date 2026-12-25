// ───────────────────────── 애니 자막으로 공부 ─────────────────────────
// 가지고 있는 일본어 자막(+우리말 자막, +영상·소리)을 이 기기 안에서 열어 20줄씩 공부한다.
//  · 구간 미리 보기: 줄마다 ▶ 장면 듣기, 나란히 덩이(후리가나·한글 소리·조사 색·배운 낱말 뜻), 우리말 해석, ☆ 모으기, 전체 듣기
//  · 한 줄씩 공부: 장면을 (반복해서) 듣고 → 들린 조사 고르기(또는 들은 줄 고르기) → 풀이·배운 낱말
//  · 우리말 해석: 우리말 자막 → 브라우저 내장 번역(기기 안) → MyMemory(번역을 켰을 때만, 일본어 줄만 보냄)
//  · 읽기 사전(kuromoji·IPADIC, 약 18MB)은 처음 한 번 내려받는다(웹 판은 그 뒤 인터넷 없이도)
// 자막 글은 이 브라우저에만 두고, 영상은 열 때마다 고른다. 파일은 어디에도 올리지 않는다.
const SUBTXT_KEY = 'nihongo.sub';
const SUB = { key: '', name: '', cues: [], mt: {}, sample: false, live: false, media: null, url: '', mediaName: '', isVideo: false, played: false, old: null, err: '', seg: 0, tok: new Map() };   // played 지금 자막으로 영상을 틀어 봤는지, old 자막을 바꾸며 뗀 영상(‘그대로 쓰기’)
let segTok = 0;
const fmtT = t => { t = Math.max(0, Math.floor(t || 0)); const mm = Math.floor(t / 60), ss = t % 60; return `${mm}:${String(ss).padStart(2, '0')}`; };
function storeSub() {
  try { localStorage.setItem(SUBTXT_KEY, JSON.stringify({ key: SUB.key, name: SUB.name, sample: SUB.sample, live: SUB.live, mt: SUB.mt, cues: SUB.cues.map(c => [Math.round(c.s * 1000) / 1000, Math.round(c.e * 1000) / 1000, c.ja, c.ko || '', c.song ? 1 : 0, c.mk || '', c.who || '']) })); return true; }
  catch (e) { return false; }
}
function loadStoredSub() {
  if (SUB.cues.length) return;
  try {
    const x = JSON.parse(localStorage.getItem(SUBTXT_KEY) || 'null');
    if (x && Array.isArray(x.cues) && x.cues.length) {
      Object.assign(SUB, { key: x.key, name: x.name, sample: !!x.sample, live: !!x.live, mt: x.mt && typeof x.mt === 'object' ? x.mt : {} });
      SUB.cues = x.cues.map(a => ({ s: +a[0], e: +a[1], ja: String(a[2]), ko: String(a[3] || ''), song: !!a[4], mk: String(a[5] || ''), who: String(a[6] || '') }));
      seedWho();
    }
  } catch (e) { /* 무시 */ }
}
// 말하는 사람 → 목소리: 자막에 처음 나온 차례대로(어느 줄부터 들어도 같은 사람은 같은 목소리)
function seedWho() { TTS.who.clear(); for (const c of SUB.cues) if (c.who) whoSlot(TTS.who, c.who, 0); }
// live 는 ‘실시간 자막’으로 들은 말
function setSub(name, cues, sample = false, live = false) {
  stopMedia();
  Object.assign(SUB, { key: subKeyOf(name, cues), name, cues, mt: {}, sample, live, err: '' });
  SUB.tok.clear();
  seedWho();
  storeSub();
  subRec();
  save();
}
function subRec() {
  let r = store.subs[SUB.key];
  if (!r) {
    r = store.subs[SUB.key] = { name: SUB.name, at: -1, mk: {}, off: 0, ts: Date.now() };
    const keys = Object.keys(store.subs).sort((a, b) => store.subs[b].ts - store.subs[a].ts);
    for (const k of keys.slice(8)) delete store.subs[k];
  }
  return r;
}
const subItems = () => SUB.cues.map((c, i) => i).filter(i => studyable(SUB.cues[i], store.settings.subSong));
async function readFileText(file, lang) { return decodeSubBytes(new Uint8Array(await file.arrayBuffer()), lang); }

// ── 읽기 사전(kuromoji) ──
const KURO_BASE = 'https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/';
const KURO_SRI = 'sha384-LCHxvFGxgpk9Bl+0+OaV6Rf24HQamJPrNHIo6VGkXkVgGWRvl68eqUwCW5PWqfwh';   // 파일이 바뀌면 열지 않는다(이 앱에는 사용자의 유료 키가 있을 수 있음)
const KURO = { st: 'none', tk: null, err: '', p: null, watch: new Set() };
function kuroNotify() { for (const f of [...KURO.watch]) f(); }
// kuromoji 는 사전 주소를 path.join 으로 이어 'https://' 를 'https:/' 로 줄여 버린다(https 화면에서는 같은 사이트 주소가 됨) — 되돌린다
function fixKuroUrls() {
  const P = XMLHttpRequest.prototype;
  if (P.__nhKuro) return;
  const open = P.open;
  P.open = function (method, url, ...rest) {
    if (typeof url === 'string' && url.indexOf('https:/cdn.jsdelivr.net/') === 0) url = 'https://' + url.slice(7);
    return open.call(this, method, url, ...rest);
  };
  P.__nhKuro = true;
}
function loadKuro() {
  if (KURO.st === 'ready' || KURO.st === 'loading') return KURO.p;
  KURO.st = 'loading'; KURO.err = '';
  kuroNotify();
  KURO.p = new Promise(res => {
    let done = false, timer = 0;
    const onErr = e => { if (/file signature|compression method|invalid header|incorrect header/i.test(String(e && e.message))) fail('읽기 사전 파일을 풀지 못했습니다. 잠시 뒤 다시 눌러 주세요.'); };
    const end = () => { done = true; clearTimeout(timer); window.removeEventListener('error', onErr); };
    const fail = msg => { if (done) return; end(); KURO.st = 'error'; KURO.err = msg; kuroNotify(); res(null); };
    window.addEventListener('error', onErr);
    timer = setTimeout(() => fail('읽기 사전을 여는 데 너무 오래 걸립니다. 인터넷을 확인하고 다시 눌러 주세요.'), 180000);
    const build = () => {
      try {
        fixKuroUrls();
        window.kuromoji.builder({ dicPath: KURO_BASE + 'dict/' }).build((err, tk) => {
          if (done) return;
          if (err || !tk) return fail('읽기 사전을 내려받지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.');
          end();
          KURO.tk = tk; KURO.st = 'ready'; SUB.tok.clear();
          if (!store.kuro) { store.kuro = true; save(); }
          kuroNotify(); res(tk);
        });
      } catch (e) { fail('읽기 사전을 열지 못했습니다.'); }
    };
    if (window.kuromoji) { build(); return; }
    const s = document.createElement('script');
    s.src = KURO_BASE + 'build/kuromoji.js'; s.crossOrigin = 'anonymous'; s.integrity = KURO_SRI;
    s.onload = build;
    s.onerror = () => { s.remove(); fail('읽기 사전을 내려받지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.'); };
    document.head.append(s);
  });
  return KURO.p;
}
// 한 줄의 덩이(사전이 있을 때). 예시 자막은 사전 없이도 후리가나 표기로
function lineModel(c) {
  if (KURO.tk) {
    let m = SUB.tok.get(c.ja);
    if (!m) { try { m = tokensToSent(KURO.tk.tokenize(c.ja)); } catch (e) { m = null; } SUB.tok.set(c.ja, m); }
    if (m) return m;
  }
  if (c.mk) {
    const S = parseSent(c.mk.split(/\s+/).map(x => x + '/').join(' · '));
    S.chunks.forEach(ch => { ch.ko = ''; ch.tail = ''; });
    return { chunks: S.chunks, known: fallbackKnown(c.ja), pq: [] };
  }
  return null;
}
const knownOf = c => { const m = lineModel(c); return m ? m.known : fallbackKnown(c.ja); };

// ── 우리말 해석 ──
const MT = { pending: new Set(), err: '', tr: undefined, mmOff: false, watch: new Set() };
const MT_SRC = { sub: '우리말 자막', browser: '브라우저 번역', mymemory: '기계 번역(MyMemory)' };
const koOf = c => (c.ko ? [c.ko, 'sub'] : SUB.mt[c.ja] || null);
function mtNotify() { for (const f of [...MT.watch]) f(); }
async function browserTranslator() {
  if (MT.tr !== undefined) return MT.tr;
  MT.tr = null;
  try {
    const T = self.Translator;
    if (!T || typeof T.create !== 'function') return null;
    const av = await T.availability({ sourceLanguage: 'ja', targetLanguage: 'ko' });
    if (av === 'unavailable' || av === 'no') return null;
    // 번역 모델을 내려받아야 하면 오래 걸리거나 허락이 필요할 수 있다 — 8초 안에 안 되면 다음 방법으로
    MT.tr = await Promise.race([T.create({ sourceLanguage: 'ja', targetLanguage: 'ko' }), new Promise(r => setTimeout(() => r(null), 8000))]);
  } catch (e) { MT.tr = null; }
  return MT.tr;
}
async function myMemory(text) {
  if (MT.mmOff) return null;
  try {
    const r = await fetch('https://api.mymemory.translated.net/get?langpair=ja%7Cko&q=' + encodeURIComponent(text.slice(0, 480)));
    const j = r.ok ? await r.json() : null;
    const t = j && j.responseData && j.responseData.translatedText;
    if (!t || +j.responseStatus !== 200 || /MYMEMORY WARNING|QUERY LENGTH LIMIT|INVALID/i.test(t)) {
      MT.mmOff = true;
      MT.err = /WARNING|quota/i.test(String(t) + (j && j.responseDetails)) ? '오늘 쓸 수 있는 무료 번역(MyMemory)을 다 썼습니다. 내일 다시 하거나 우리말 자막을 더해 보세요.' : '번역하지 못했습니다.';
      return null;
    }
    return smiText(t).replace(/\s+/g, ' ').trim();
  } catch (e) { MT.mmOff = true; MT.err = '번역 서버에 닿지 못했습니다. 인터넷을 확인하거나 우리말 자막을 더해 보세요.'; return null; }
}
async function translateRun(cs) {
  if (!store.settings.subMT) return;
  const need = cs.filter(c => !koOf(c) && !MT.pending.has(c.ja));
  if (!need.length) return;
  need.forEach(c => MT.pending.add(c.ja));
  mtNotify();
  const put = (c, t, src) => { t = String(t || '').trim(); if (t) { SUB.mt[c.ja] = [t.slice(0, 300), src]; mtNotify(); } };
  try {
    const tr = await browserTranslator();
    if (tr) for (const c of need) { try { put(c, await tr.translate(c.ja), 'browser'); } catch (e) { break; } }
    for (const c of need.filter(x => !koOf(x))) { const t = await myMemory(c.ja); if (t == null) break; put(c, t, 'mymemory'); await new Promise(r => setTimeout(r, 250)); }
    if (need.some(c => !koOf(c)) && !MT.err) MT.err = '이 브라우저에서는 번역하지 못했습니다.';
  } finally { need.forEach(c => MT.pending.delete(c.ja)); storeSub(); mtNotify(); }
}
// 해석 한 줄(번역이 오는 대로 채움)
function koLineEl(c, cls = 'sko') {
  const el = h('p', { class: cls });
  const fill = () => {
    if (!el.isConnected && el.dataset.on) { MT.watch.delete(fill); return; }
    el.dataset.on = '1';
    const k = koOf(c);
    if (k) { el.replaceChildren(k[0], k[1] !== 'sub' ? h('span', { class: 'mtsrc', text: MT_SRC[k[1]] || '' }) : ''); el.classList.remove('none'); MT.watch.delete(fill); return; }
    el.classList.add('none');
    el.textContent = MT.pending.has(c.ja) ? '해석을 불러오는 중…' : !store.settings.subMT ? '우리말 자막을 더하면 해석이 보입니다.' : (MT.err || '해석 없음');
  };
  fill();
  if (!koOf(c)) MT.watch.add(fill);
  return el;
}

// ── 영상·소리 ──
// 붙은 영상을 뗀다. keep 이면 ‘그대로 쓰기’로 되돌릴 수 있게 들고 있는다(브라우저는 한 번 놓은 파일을 다시 열지 못한다)
function dropMedia(keep = false) {
  stopMedia();
  if (SUB.old) URL.revokeObjectURL(SUB.old.url);
  SUB.old = keep && SUB.media ? { media: SUB.media, url: SUB.url, mediaName: SUB.mediaName, isVideo: SUB.isVideo } : null;
  if (SUB.url && !SUB.old) URL.revokeObjectURL(SUB.url);
  Object.assign(SUB, { media: null, url: '', mediaName: '', isVideo: false, played: false });
}
const takeOldMedia = () => Object.assign(SUB, SUB.old, { old: null, played: false });
function setMedia(file) {
  dropMedia();
  SUB.err = '';
  SUB.isVideo = /^video\//.test(file.type) || /\.(mp4|m4v|mov|mkv|webm|ogv|avi)$/i.test(file.name);
  const el = document.createElement(SUB.isVideo ? 'video' : 'audio');
  el.preload = 'auto'; el.playsInline = true; el.setAttribute('playsinline', '');
  el.addEventListener('error', () => {
    if (SUB.media !== el) return;
    SUB.media = null;
    SUB.err = '이 파일을 재생할 수 없습니다. mp4·webm·mp3 같은 흔한 형식인지 확인해 주세요.';
    toast(SUB.err, 6000);
    if ($('#subs')) showSubs(); else if ($('#subseg')) showSubSeg(SUB.seg);
  });
  SUB.url = URL.createObjectURL(file);
  el.src = SUB.url;
  SUB.media = el; SUB.mediaName = file.name;
}
function stopMedia() { segTok++; const v = SUB.media; if (v && !v.paused) v.pause(); }
let repTok = 0;   // 장면 반복 듣기(다른 것을 틀거나 화면을 옮기면 그친다)
function hush() { repTok++; stopMedia(); TTS.stop(); }
const LEAD = 0.25, TAIL = 0.45;
// start~end 초 재생(멈추거나 다른 것을 틀면 끝). onTime(지금 시각)은 화면을 그릴 때마다
function playRange(start, end, rate = 1, onTime) {
  const v = SUB.media;
  SUB.played = true;
  TTS.stop();
  const tok = ++segTok;
  return new Promise(res => {
    let started = false;
    const fin = () => { if (tok === segTok) v.pause(); res(true); };
    const tick = () => {
      if (tok !== segTok) return res(false);
      if (onTime) onTime(v.currentTime);
      if (v.currentTime >= end || v.ended || (started && v.paused)) return fin();
      requestAnimationFrame(tick);
    };
    try { v.playbackRate = rate; v.currentTime = Math.max(0, start); } catch (e) { /* 아직 읽는 중 */ }
    Promise.resolve(v.play()).then(() => { started = true; requestAnimationFrame(tick); })
      .catch(() => { if (tok === segTok) toast('재생하지 못했습니다. 다시 눌러 주세요.'); res(false); });
  });
}
const speakP = (text, rate, o = {}) => new Promise(res => { if (!TTS.speak(text, Object.assign({ rate, onend: () => res(true) }, o))) res(false); });
// 한 줄 듣기(영상이 있으면 그 장면, 없으면 목소리로 — 여러 목소리면 말하는 사람마다, 모르면 줄마다 다른 목소리)
function playLine(c, rate) {
  if (SUB.media) { const off = subRec().off || 0; return playRange(c.s + off - LEAD, c.e + off + TAIL, rate || 1); }
  stopMedia();
  return speakP(c.mk ? furiSpeak(c.mk) : c.ja, rate === 0.75 ? 0.7 : store.settings.rate, c.who ? { who: c.who } : { n: Math.max(0, SUB.cues.indexOf(c)) });
}
// 사람이 누른 듣기: 반복 듣기를 그치고 한 번
const playLineNow = (c, rate) => { repTok++; return playLine(c, rate); };
// n번 잇달아(사이 gap 밀리초)
async function playLineRep(c, n, gap = 900) {
  const my = ++repTok;
  for (let k = 0; k < n; k++) {
    if (my !== repTok) return;
    const ok = await playLine(c);
    if (!ok || my !== repTok) return;
    if (k + 1 < n) await new Promise(r => setTimeout(r, gap));
  }
}
// 영상 칸. 영상이 없으면 무엇으로 읽는지 알리고, onOpen 이 있으면 그 자리에서 영상을 열게 한다
function mediaBox(onOpen) {
  const v = SUB.media;
  if (!v) return h('div', { class: 'novideo' }, h('p', { class: 'hint', style: 'margin:0 0 10px', text: (SUB.sample ? (store.settings.vMix ? '예시 자막은 두 사람의 목소리로 읽어 드립니다.' : '예시 자막은 목소리로 읽어 드립니다.') : SUB.live ? '들은 말을 목소리로 읽어 드립니다.' : '영상 없이 자막을 목소리로 읽어 드립니다' + (store.settings.vMix ? '(말하는 사람 표시가 있으면 사람마다 다른 목소리). ' : '. ') + '영상·소리 파일을 열면 그 장면을 들려줍니다.') + ` 지금 목소리: ${TTS.nowText()}` }),
    SUB.err ? h('p', { class: 'note note--shu', style: 'margin:0 0 10px', text: SUB.err }) : null,
    onOpen && !SUB.sample && !SUB.live ? h('button', { class: 'btn btn--block', type: 'button', id: 'btnSegMedia', text: '영상·소리 열기', onclick: onOpen }) : null);
  const rec = subRec(), val = h('b', { class: 'num', text: offTxt(rec.off) });
  const adj = d => { rec.off = Math.round(((rec.off || 0) + d) * 100) / 100; rec.ts = Date.now(); val.textContent = offTxt(rec.off); save(); };
  const row = h('div', { class: 'offrow' }, '자막 시간',
    h('button', { type: 'button', 'aria-label': '자막을 0.25초 앞당기기', text: '−', onclick: () => adj(-0.25) }), val,
    h('button', { type: 'button', 'aria-label': '자막을 0.25초 늦추기', text: '+', onclick: () => adj(0.25) }),
    h('span', { text: '말이 잘리면 맞춰 보세요' }));
  if (!SUB.isVideo) return h('div', null, h('p', { class: 'hint', style: 'margin:0 0 6px', text: `소리 파일: ${SUB.mediaName}` }), row);
  const box = h('div', { class: 'media' + (store.settings.subHide ? ' hide' : '') });
  const tog = h('button', { class: 'mtog', type: 'button', text: store.settings.subHide ? '영상 보이기' : '영상 가리기', onclick: () => {
    store.settings.subHide = !store.settings.subHide; save();
    box.classList.toggle('hide', store.settings.subHide); tog.textContent = store.settings.subHide ? '영상 보이기' : '영상 가리기';
  } });
  box.append(v, tog);
  return h('div', null, box, row);
}
const offTxt = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x || 0).toFixed(2) + '초';

// ── 한 줄 그리기 ──
function lineEl(c, { blank = -1, reveal = true, size = 'sm', model } = {}) {
  const m = model || lineModel(c);
  if (m) return nrEl({ chunks: m.chunks }, { blank, reveal, size, gloss: true });
  return h('p', { class: 'sja', lang: 'ja', text: c.ja });
}
function knownChips(ids) {
  if (!ids.length) return null;
  return h('div', { class: 'chips' }, h('span', { class: 'chips-k', text: '배운 낱말' }), ids.map(id => h('button', { class: 'chip', type: 'button', onclick: () => wordSheet(WORD[id]) },
    h('b', { lang: 'ja', text: furiText(WORD[id].ja) }), ' ', WORD[id].head)));
}
// ☆ 모으기(문장 화면 ‘모은 문장’). from 어디서 모았는지
const savedIdx = c => store.saved.findIndex(x => x.ja === c.ja);
function saveBtn(c, from) {
  const b = h('button', { class: 'btn btn--ghost star', type: 'button' });
  const draw = () => { const on = savedIdx(c) >= 0; b.textContent = on ? '★ 모았습니다' : '☆ 문장 모으기'; b.setAttribute('aria-pressed', String(on)); };
  b.addEventListener('click', () => {
    const i = savedIdx(c);
    if (i >= 0) store.saved.splice(i, 1);
    else {
      const m = lineModel(c), k = koOf(c);
      store.saved.unshift({ ja: c.ja, ch: m ? m.chunks.map(x => [x.ja, x.jp, x.tail || '', x.ko, x.pred ? 1 : 0]) : null, ko: k ? k[0] : '', from: from || (SUB.sample ? '예시 자막' : SUB.name), t: Date.now() });
      if (store.saved.length > 300) store.saved.length = 300;
    }
    save(); draw();
  });
  draw();
  return b;
}
const savedSent = x => ({ chunks: (x.ch || []).map(a => ({ ja: a[0], jp: a[1], tail: a[2], ko: a[3], kp: '', pred: !!a[4] })) });

// ── 화면: 자막 ──
function fileInput(accept, fn) {
  const inp = h('input', { type: 'file', accept, hidden: true });
  inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.value = ''; if (f) await fn(f); });
  return inp;
}
async function openSubFile(f) {
  const txt = await readFileText(f, 'ja');
  const { cues, koOnly } = parseSubText(txt, f.name);
  if (!cues.length) { toast(koOnly ? '우리말 자막입니다. 일본어 자막을 먼저 열고 ‘우리말 자막 더하기’로 붙여 주세요.' : '일본어 대사를 찾지 못했습니다. .srt·.ass·.smi·.vtt 자막인지 확인해 주세요.', 6000); return; }
  const name = f.name.replace(/\.[^.]+$/, '');
  // 앞 자막의 영상이 그대로 붙어 엉뚱한 장면이 나오지 않게(처음 여는 자막이면 먼저 고른 영상이 이어진다)
  const cut = SUB.media && SUB.cues.length && subKeyOf(name, cues) !== SUB.key && !keepsVideo(SUB.mediaName, name, SUB.played);
  setSub(name, cues);
  if (cut) dropMedia(true);
  else if (!SUB.media && SUB.old && sameEp(SUB.old.mediaName, name) > 0) takeOldMedia();   // 떼었던 영상의 자막으로 돌아왔다
  SUB.played = false;
  toast(`일본어 ${cues.length}줄을 열었습니다.` + (cues.some(c => c.ko) ? ' 우리말 자막도 함께 있습니다.' : '') + (cut ? ' 앞 자막과 쓰던 영상은 떼었습니다.' : ''));
  showSubs();
}
async function openKoFile(f) {
  const ko = parseKoText(await readFileText(f, 'ko'), f.name);
  if (!ko.length) { toast('우리말 대사를 찾지 못했습니다.', 4000); return; }
  const n = attachKo(SUB.cues, ko, true);
  storeSub();
  toast(`우리말 해석 ${n}줄을 붙였습니다.`);
  showSubs();
}
// 영상·소리 고르기(고르면 after 로 화면을 다시 그린다)
const mediaInput = after => fileInput('video/*,audio/*,.mkv,.mp4,.webm,.m4a,.mp3', f => { setMedia(f); after(); });
// 빈 화면의 차례 한 칸: 번호(마쳤으면 ✓)·제목·풀이·단추
const stepRow = (no, done, title, sub, btn) => h('li', { class: 'step' + (done ? ' done' : '') },
  h('span', { class: 'no', 'aria-hidden': 'true', html: done ? ic('check', 16) : null }, done ? null : String(no)), h('div', null, h('b', { text: title }), h('small', { text: sub })), btn);
function openSample() {
  setSub(SAMPLE_SUB.name, SAMPLE_SUB.cues.map(([mk, ko, who], i) => ({ s: i * 4, e: i * 4 + 3, ja: furiText(mk), mk, ko, song: false, who })), true);
  dropMedia();
  showSubs();
}
function dictCard() {
  const box = h('div', { class: 'card dict', id: 'dictCard' });
  const draw = () => {
    if (!box.isConnected && box.dataset.on) { KURO.watch.delete(draw); return; }
    box.dataset.on = '1';
    if (KURO.st === 'ready') { box.replaceChildren(h('p', { class: 'hint', style: 'margin:0' }, '읽기 사전 준비됨 — 한자 읽기·한글 발음·조사 색·배운 낱말 뜻을 붙입니다.')); return; }
    if (KURO.st === 'loading') { box.replaceChildren(h('p', { class: 'dict-row' }, h('span', { class: 'spin', 'aria-hidden': 'true' }), h('span', null, h('b', { text: '읽기 사전을 여는 중…' }), h('small', { text: store.kuro ? '잠시만 기다려 주세요.' : '처음 한 번 약 18MB를 내려받습니다. 기기에 따라 여는 데 몇 초 걸립니다.' })))); return; }
    box.replaceChildren(
      h('b', { text: '읽기 사전' }),
      h('p', { class: 'hint', style: 'margin:4px 0 10px', text: KURO.st === 'error' ? KURO.err : '자막 대사에 한자 읽기(후리가나)·한글 발음·조사 색·배운 낱말 뜻을 붙이려면 일본어 사전(kuromoji, 약 18MB)을 한 번 내려받습니다. 웹 주소 판은 그 뒤 인터넷 없이도 씁니다.' }),
      h('button', { class: 'btn btn--primary', type: 'button', id: 'btnDict', text: KURO.st === 'error' ? '다시 내려받기' : '사전 내려받기', onclick: () => loadKuro() }));
  };
  KURO.watch.add(draw);
  draw();
  return box;
}
function showSubs() {
  hush();
  loadStoredSub();
  if (store.kuro && KURO.st === 'none') loadKuro();
  const body = screen('subs', SUB.live ? '들은 말 공부' : '애니 자막');
  const inSub = fileInput('.srt,.vtt,.smi,.sami,.ass,.ssa,.txt', openSubFile);
  const inKo = fileInput('.srt,.vtt,.smi,.sami,.ass,.ssa,.txt', openKoFile);
  const inMed = mediaInput(showSubs);
  body.append(inSub, inKo, inMed);
  if (!SUB.cues.length) {
    body.append(h('h2', { class: 'h2', text: '좋아하는 애니로 듣기 공부' }),
      h('p', { class: 'lead2', text: '자막을 20줄씩 나눠, 한 줄씩 장면을 듣고 들린 조사를 고르며 배운 낱말을 찾아 줍니다. 기기에 있는 파일을 차례로 여세요.' }),
      SUB.err ? h('p', { class: 'note note--shu', style: 'margin:0 0 12px', text: SUB.err }) : '',
      h('ol', { class: 'list steps', id: 'subSteps' },
        stepRow(1, false, '일본어 자막', '.srt·.ass·.smi·.vtt 파일',
          h('button', { class: 'btn btn--primary', type: 'button', id: 'btnSubOpen', text: '일본어 자막 열기', onclick: () => inSub.click() })),
        stepRow(2, !!SUB.media, '영상·소리(있으면)', SUB.media ? `${SUB.mediaName} — 골랐습니다. 이제 일본어 자막을 여세요.` : '자막과 같은 회차의 mp4·webm·mp3 파일. 열면 그 장면을 성우 목소리로 들려주고, 없으면 앱이 대사를 읽어 줍니다.',
          h('button', { class: 'btn', type: 'button', id: 'btnMedia', text: SUB.media ? '영상 바꾸기' : '영상·소리 열기', onclick: () => inMed.click() }))),
      h('button', { class: 'btn btn--ghost btn--block', type: 'button', id: 'btnSample', style: 'margin-top:12px', text: '파일 없이 예시로 해 보기', onclick: openSample }),
      h('div', { style: 'margin-top:16px' }, dictCard()),
      h('p', { class: 'foot', text: '자막·영상 파일은 이 기기 안에서만 엽니다. 자막 글은 이 브라우저에만 남고, 번역을 켜면 해석이 없는 일본어 줄만 번역 서비스로 보냅니다.' }));
    savedLink(body);
    return;
  }
  const items = subItems(), rec = subRec(), nSeg = Math.ceil(items.length / SUB_CHUNK);
  const koN = SUB.cues.filter(c => c.ko).length;
  body.append(h('div', { class: 'card subhead' },
    h('b', { class: 'subname', text: SUB.name }),
    h('p', { class: 'hint', style: 'margin:2px 0 10px', text: `일본어 ${SUB.cues.length}줄 · 공부할 줄 ${items.length} · 우리말 ${koN}줄` + (SUB.media ? ` · ${SUB.isVideo ? '영상' : '소리'}: ${SUB.mediaName}` : '') }),
    SUB.err ? h('p', { class: 'note note--shu', text: SUB.err }) : null,
    h('div', { class: 'row' },
      SUB.sample || SUB.live ? null : h('button', { class: 'btn', type: 'button', id: 'btnMedia', text: SUB.media ? '영상 바꾸기' : '영상·소리 열기', onclick: () => inMed.click() }),
      SUB.sample || SUB.live ? null : h('button', { class: 'btn', type: 'button', id: 'btnKo', text: '우리말 자막 더하기', onclick: () => inKo.click() }),
      h('button', { class: 'btn btn--ghost', type: 'button', id: 'btnSubOther', text: '다른 자막', onclick: () => inSub.click() })),
    SUB.sample || SUB.live || SUB.media ? null : SUB.old ? h('div', { class: 'note', id: 'mediaOld' }, `앞 자막과 쓰던 파일(${SUB.old.mediaName})은 떼었습니다. 이 자막에 맞는 영상·소리를 여세요. 같은 파일이면 `,
      h('button', { class: 'linkbtn', type: 'button', id: 'btnOldMedia', text: '그대로 쓰기', onclick: () => { takeOldMedia(); showSubs(); } })) : h('p', { class: 'hint', id: 'mediaHint', style: 'margin:10px 0 0', text: '영상·소리 파일을 열면 그 장면을 성우 목소리로 들려줍니다. 앱을 다시 열면 영상은 다시 골라야 합니다.' })));
  if (KURO.st !== 'ready') body.append(h('div', { style: 'margin-top:12px' }, dictCard()));
  // 이어서 하기
  const at = items.findIndex(i => i > rec.at);
  if (at > 0 && at < items.length) body.append(h('button', { class: 'cta', type: 'button', id: 'btnSubCont', style: 'margin-top:14px', onclick: () => go('subseg', Math.floor(at / SUB_CHUNK)) },
    h('span', null, h('b', { text: '이어서 공부하기' }), h('span', { text: `${at + 1}번째 줄부터 · ${fmtT(SUB.cues[items[at]].s)}` })), h('span', { class: 'go', html: ic('arrow', 28) })));
  body.append(h('div', { class: 'unit-h' }, h('b', { text: `구간 ${nSeg}개` }), h('small', { text: '20줄씩' })));
  const list = h('div', { class: 'list' });
  for (let k = 0; k < nSeg; k++) {
    const its = items.slice(k * SUB_CHUNK, (k + 1) * SUB_CHUNK);
    const heard = its.filter(i => rec.mk[i]).length, miss = its.filter(i => rec.mk[i] === 2).length;
    list.append(h('button', { class: 'prow seg-row', type: 'button', dataset: { k }, onclick: () => go('subseg', k) },
      h('span', { class: 'pg num', style: 'font-family:var(--sans);font-size:15px;font-weight:800;color:var(--ai)', text: `${k * SUB_CHUNK + 1}–${k * SUB_CHUNK + its.length}` }),
      h('span', null, h('b', { lang: 'ja', class: 'clip', text: SUB.cues[its[0]].ja }), h('small', { text: `${fmtT(SUB.cues[its[0]].s)} · 공부 ${heard}/${its.length}` + (miss ? ` · 다시 볼 줄 ${miss}` : '') })),
      h('span', { html: ic('next') })));
  }
  body.append(list);
  body.append(h('div', { class: 'card', style: 'margin-top:16px' },
    switchRow('우리말 해석이 없으면 번역', '브라우저 번역, 안 되면 MyMemory(일본어 줄만 보냄)', store.settings.subMT, v => { store.settings.subMT = v; save(); }),
    switchRow('노래(♪) 줄도 공부', '오프닝·엔딩 노래 가사', store.settings.subSong, v => { store.settings.subSong = v; save(); showSubs(); }),
    h('div', { class: 'field', style: 'margin:12px 0 0' }, h('span', { class: 'lab', text: '한 줄씩 공부할 때 장면 듣기' }),
      seg([[1, '한 번'], [2, '두 번'], [3, '세 번']], store.settings.subRep, v => { store.settings.subRep = v; save(); }, '장면 듣기 횟수'))));
  savedLink(body);
}
function savedLink(body) {
  if (store.saved.length) body.append(h('button', { class: 'btn btn--block', type: 'button', id: 'btnSaved', style: 'margin-top:14px', text: `모은 문장 보기 (${store.saved.length})`, onclick: () => go('sents') }));
}
// ── 화면: 구간 미리 보기 ──
function showSubSeg(k) {
  hush();
  loadStoredSub();
  if (!SUB.cues.length) { go('subs', false); return; }
  if (store.kuro && KURO.st === 'none') loadKuro();
  const items = subItems(), nSeg = Math.ceil(items.length / SUB_CHUNK);
  k = Math.max(0, Math.min(nSeg - 1, k | 0));
  SUB.seg = k;
  const its = items.slice(k * SUB_CHUNK, (k + 1) * SUB_CHUNK), cs = its.map(i => SUB.cues[i]);
  const body = screen('subseg', `${k * SUB_CHUNK + 1}–${k * SUB_CHUNK + its.length}줄`);
  const rec = subRec();
  translateRun(cs);
  const inMed = mediaInput(() => showSubSeg(k));
  body.append(inMed, mediaBox(() => inMed.click()));
  let cur = -1, act = 0, allOn = false;
  const rows = [];
  const listBox = h('ol', { class: 'plist' + (store.settings.subHideJa ? ' hide-ja' : '') });
  const draw = () => {
    listBox.replaceChildren();
    rows.length = 0;
    cs.forEach((c, j) => {
      const btn = h('button', { class: 'say', type: 'button', 'aria-label': `${k * SUB_CHUNK + j + 1}번째 줄 듣기`, html: ic('sound'), onclick: () => playOne(j) });
      const ja = h('div', { class: 'pja', onclick: () => { if (listBox.classList.contains('hide-ja')) row.classList.toggle('peek'); } }, lineEl(c));
      const row = h('li', { class: 'srow' + (rec.mk[its[j]] ? ' done' : '') + (rec.mk[its[j]] === 2 ? ' miss' : '') },
        btn, h('div', { style: 'min-width:0' }, h('div', { class: 'pmeta' }, h('b', { class: 'num', text: String(k * SUB_CHUNK + j + 1) }), h('span', { class: 'num', text: fmtT(c.s) }), rec.mk[its[j]] === 2 ? h('span', { class: 'tag tag--shu', text: '다시' }) : null),
          ja, koLineEl(c), knownChips(knownOf(c)), h('div', { class: 'bar' }, saveBtn(c))));
      rows.push({ row, btn });
      listBox.append(row);
    });
  };
  draw();
  const kuroRedraw = () => { if (!listBox.isConnected) { KURO.watch.delete(kuroRedraw); return; } if (KURO.st === 'ready') draw(); };
  KURO.watch.add(kuroRedraw);
  const mark = (i, follow) => {
    if (cur >= 0 && rows[cur]) rows[cur].row.classList.remove('now');
    cur = i;
    if (i >= 0 && rows[i]) { rows[i].row.classList.add('now'); if (follow && rows[i].row.scrollIntoView) rows[i].row.scrollIntoView({ block: 'nearest' }); }
  };
  async function playOne(j) {
    const my = ++act;
    allUpd(false); mark(j);
    await playLineNow(cs[j]);
    if (my === act) mark(-1);
  }
  const allBtn = h('button', { class: 'btn', type: 'button', id: 'btnAll' });
  const allUpd = on => { allOn = on; allBtn.textContent = on ? '■ 멈추기' : '▶ 전체 듣기'; };
  allUpd(false);
  allBtn.addEventListener('click', async () => {
    if (allOn) { act++; hush(); allUpd(false); mark(-1); return; }
    const my = ++act;
    allUpd(true);
    if (SUB.media) {
      const off = rec.off || 0;
      await playRange(cs[0].s + off - LEAD, cs[cs.length - 1].e + off + TAIL, 1, t => { if (my !== act) return; let x = -1; for (let i = 0; i < cs.length; i++) if (cs[i].s + off - 0.15 <= t) x = i; if (x !== cur) mark(x, true); });
    } else {
      for (let i = 0; i < cs.length && my === act; i++) { mark(i, true); const ok = await playLine(cs[i]); if (!ok) break; }
    }
    if (my === act) { allUpd(false); mark(-1); }
  });
  const hideBtn = h('button', { class: 'btn', type: 'button', id: 'btnHideJa', text: store.settings.subHideJa ? '일본어 보이기' : '일본어 가리기', onclick: () => {
    store.settings.subHideJa = !store.settings.subHideJa; save();
    listBox.classList.toggle('hide-ja', store.settings.subHideJa); hideBtn.textContent = store.settings.subHideJa ? '일본어 보이기' : '일본어 가리기';
  } });
  body.append(h('div', { class: 'row', style: 'margin:4px 0 12px' }, allBtn, hideBtn), listBox);
  body.append(h('div', { class: 'nextbar' }, h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'btnSubStudy', onclick: () => {
    hush();
    startPractice(`${SUB.live ? '들은 말' : '애니 자막'} ${k * SUB_CHUNK + 1}–${k * SUB_CHUNK + its.length}줄`, its.map(i => ({ t: 'sub', i, k })));
  } }, '한 줄씩 공부하기', h('span', { html: ic('next', 20) })),
  h('div', { class: 'row', style: 'margin-top:8px' },
    k > 0 ? h('button', { class: 'btn', type: 'button', text: '앞 구간', onclick: () => go('subseg', k - 1, false) }) : null,
    k + 1 < nSeg ? h('button', { class: 'btn', type: 'button', id: 'btnNextSeg', text: '다음 구간', onclick: () => go('subseg', k + 1, false) }) : null)));
}

// ── 학습 단계: 한 줄씩 ──
function stepSub(step, body) {
  const c = SUB.cues[step.i];
  if (!c) { nextStep(); return; }
  const rec = subRec(), m = lineModel(c), n = store.settings.subRep || 2;
  body.append(kicker(h('span', { class: 'tag', text: SUB.live ? '들은 말' : '애니' }), `${fmtT(c.s)} · ${SUB.sample ? '예시 자막' : SUB.name}`));
  if (SUB.media) body.append(mediaBox());
  const ctl = h('div', { class: 'row', style: 'margin:0 0 12px' });
  const again = h('button', { class: 'btn', type: 'button', id: 'subAgain', onclick: () => playLineNow(c) }, h('span', { html: ic('sound', 20) }), '다시 듣기');
  const slow = h('button', { class: 'btn', type: 'button', text: '천천히', onclick: () => playLineNow(c, 0.75) });
  ctl.append(again, slow);
  body.append(ctl);
  const card = h('div', { class: 'card' });
  const ko = koLineEl(c, 'sko big');
  translateRun([c]);
  const after = h('div');
  // 들린 조사 고르기(사전이 있고 명사 + 조사 덩이가 있으면), 아니면 들은 줄 고르기
  const pq = m && m.pq.length ? m.pq[Math.floor(Math.random() * m.pq.length)] : -1;
  const finish = (ok, revealEl) => {
    record(ok);
    rec.mk[step.i] = ok ? 1 : 2; rec.at = Math.max(rec.at, step.i); rec.ts = Date.now(); save();
    card.replaceChildren(revealEl, ko);
    after.append(knownChips(knownOf(c)) || '', h('div', { class: 'row', style: 'margin-top:10px' }, saveBtn(c)));
    nextBar(after);
  };
  if (pq >= 0) {
    const ans = m.chunks[pq].jp, bad = new Set([ans, ...(P_EQUIV[ans] || [])]), opts = [ans];
    for (const p of shuffle(['は', 'が', 'を', 'に', 'で', 'の', 'も', 'と', 'から', 'まで'])) { if (opts.length >= 4) break; if (!bad.has(p)) { opts.push(p); bad.add(p); } }
    const choices = shuffle(opts);
    card.append(lineEl(c, { blank: pq, reveal: false, model: m, size: '' }), ko);
    body.append(card, h('p', { class: 'ask', text: '들린 조사를 고르세요' }));
    body.append(choiceList(choices, p => h('span', { lang: 'ja', text: p }), i => {
      const right = choices.indexOf(ans), ok = i === right;
      feedback(after, ok, ok ? '맞았습니다.' : `정답은 ${ans}`);
      const P = PARTICLES.find(x => x.p === ans);
      if (P) after.append(mixEl(`${ans}: ${P.sum}`, 'div', { class: 'note' }));
      finish(ok, lineEl(c, { blank: pq, reveal: true, model: m, size: '' }));
      playLineNow(c);
      return right;
    }, { cls: 'choice--p', grid2: true }), after);
  } else {
    const pool = SUB.cues.filter(x => x !== c && x.ja !== c.ja && studyable(x, true));
    const near = pool.filter(x => Math.abs(SUB.cues.indexOf(x) - step.i) <= 12);
    const others = shuffle(near.length >= 2 ? near : pool).slice(0, 2);
    const choices = shuffle([c, ...others]), texts = choices.map(x => x.ja);
    card.append(ko);
    body.append(card, h('p', { class: 'ask', text: '들은 대사를 고르세요' }));
    body.append(choiceList(texts, (_, j) => (choices[j].mk ? h('span', { class: 'ja' }, jaEl(choices[j].mk)) : h('span', { class: 'ja', lang: 'ja', text: choices[j].ja })), i => {
      const right = choices.indexOf(c), ok = i === right;
      feedback(after, ok, ok ? '맞았습니다.' : '정답을 확인해 보세요.');
      finish(ok, lineEl(c, { size: '' }));
      playLineNow(c);
      return right;
    }), after);
  }
  setTimeout(() => { if (SS.ses && SS.ses.steps[SS.ses.i] === step) playLineRep(c, n); }, 200);
}
