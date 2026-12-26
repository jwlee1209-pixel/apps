// ───────────────────────── Claude 없이 하는 번역(웹 판) ─────────────────────────
// 영→한은 앱 번역기(22-kit.js, 이 기기 안)가 먼저. Claude 로 번역할 때도 제 번역이 올 때까지 초벌을 맡고, Claude 에 닿지 않으면 마무리까지 한다
const MTQ = new Map();
let mtId = 0;
const koNow = () => ownCan() && KIT.ko.st === 'ok', koSoon = () => ownCan() && ['have', 'load', 'boot'].includes(KIT.ko.st);   // 바로 쓸 수 있는지, 곧 쓸 수 있는지
const canKo = () => koNow() || koSoon() || mtOn();
const KOWN = { ms: 0, bad: 0, good: 0 };                  // 번역 하나에 걸리는 시간(ms, 고르게), 멎은 횟수, 그 뒤로 잘된 횟수
function mtAsk(t) {
  const w = kitWorker('ko'), id = ++mtId;
  KIT.ko.hear = m => { if (m.fail) { for (const q of MTQ.values()) q.no(new Error(m.fail)); MTQ.clear(); return; } const q = MTQ.get(m.id); if (q) { MTQ.delete(m.id); q.ok(m.k[0]); } };
  return new Promise((ok, no) => { const t0 = setTimeout(() => { MTQ.delete(id); no(new Error('늦음')); }, 15000), end = f => x => { clearTimeout(t0); f(x); }; MTQ.set(id, { ok: end(ok), no: end(no) }); w.postMessage({ id, t: [t] }); });
}
// 앱 번역기로 한 번. sit 상황(말 이야기면 용어를 쉬운 말로 풀어 넣는다), draft 말하는 도중의 글(끝에 …를 달아 말끝을 짐작해 맺지 않게)
async function mtOwn(en, sit, draft) {
  const t0 = Date.now(), p = plainHorse(clip(squash(en), 900), sit), t = draft && !/[.?!]$/.test(p) ? p.replace(/[,;:]$/, '') + ' …' : p;
  try {
    let k = await mtAsk(t);
    KOWN.ms = KOWN.ms ? KOWN.ms * 0.7 + (Date.now() - t0) * 0.3 : Date.now() - t0;
    const odd = s => koClump(s) || s.includes('\ufffd');    // 띄어쓰기를 통째로 빼먹거나 깨진 글자(U+FFFD)가 섞이면 한 번 더
    if (odd(k)) { const b = (await mtAsk('- ' + t)).replace(/^\s*[-–—]\s*/, ''); if (b && !odd(b)) k = b; else if (draft) return ''; }
    if (++KOWN.good > 40) KOWN.bad = 0;
    return horseKo(koTidy(k.replace(/\ufffd+/g, ' ')), sit, en).replace(/\s*(\.{2,}|…)$/, ' …');
  } catch (e) {                                           // 일꾼이 죽거나 멎었으면 다시 켜고, 세 번째면 그만 쓴다
    kitDrop('ko'); MTQ.clear(); KOWN.good = 0;
    if (++KOWN.bad > 2) { KIT.ko.st = 'bad'; KIT.ko.err = String((e && e.message) || e); kitPaint(); } else kitLoad('ko');
    throw { code: 'mt', text: '앱 번역기가 멈췄어요. 다시 해 보세요.' };
  }
}
// ── 키 없이 쓰는 간이 번역(켰을 때만): 크롬·엣지 컴퓨터 판에 든 번역기가 준비돼 있으면 그것으로, 아니면 MyMemory 무료 번역 서버로 문장을 보낸다. 한→영은 늘 이쪽
const MM_API = 'https://api.mymemory.translated.net/get';
const MT = { dev: {} };
const mtOn = () => !IN_CLAUDE && store.settings.mt;
// 기기 번역기는 처음에 내려받느라 오래 걸릴 수 있어, 뒤에서 준비되면 그때부터 쓴다
function warmMt() {
  if (IN_CLAUDE || typeof Translator === 'undefined') return;
  for (const [a, b] of [['en', 'ko'], ['ko', 'en']]) (async () => {
    try {
      const o = { sourceLanguage: a, targetLanguage: b };
      if (await Translator.availability(o) !== 'unavailable') MT.dev[a + b] = await Translator.create(o);
    } catch (e) { /* 없는 브라우저, 누르지 않았을 때 */ }
  })();
}
// MyMemory 는 한 번에 500바이트까지 → 문장에서 끊는다
function mtChunks(text, max = 460) {
  const size = s => new TextEncoder().encode(s).length, out = [];
  let cur = '';
  for (const s of squash(text).split(/(?<=[.?!。])\s+/).flatMap(x => (size(x) > max ? x.split(/(?<=[,;])\s+|\s+/) : [x]))) {
    if (cur && size(cur + ' ' + s) > max) { out.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s;
  }
  if (cur) out.push(cur);
  return out;
}
async function myMemory(text, from, to, signal) {
  const out = [];
  for (const c of mtChunks(text)) {
    let j = null;
    try { const r = await fetch(`${MM_API}?langpair=${from}%7C${to}&q=${encodeURIComponent(c)}`, { signal, referrerPolicy: 'no-referrer' }); j = await r.json(); }
    catch (e) { throw signal && signal.aborted ? { code: 'cancelled', text: '' } : { code: 'net', text: '간이 번역 서버에 닿지 않아요. 인터넷을 확인해 주세요.' }; }
    const t = squash(j && j.responseData && j.responseData.translatedText);
    if (+(j && j.responseStatus) === 429 || /MYMEMORY WARNING|QUOTA|USED ALL AVAILABLE/i.test(t)) throw { code: 'limit', text: '간이 번역의 하루 무료 양을 다 썼어요. Claude 키를 넣으면 계속 쓸 수 있어요.' };
    if (+(j && j.responseStatus) !== 200 || !t) throw { code: 'mt', text: '간이 번역이 답하지 않아요. 다시 해 보세요.' };
    out.push(t);
  }
  return out.join(' ');
}
async function mt(text, from, to, signal) {
  if (from === 'en' && ownCan() && ['have', 'boot', 'ok'].includes(KIT.ko.st) && await kitLoad('ko')) try { const t = await mtOwn(text, cur().sit); if (signal && signal.aborted) throw { code: 'cancelled', text: '' }; if (t) return t; } catch (e) { if (e && e.code === 'cancelled' || !mtOn()) throw e; }
  if (!mtOn()) throw { code: 'mt', text: '앱 번역기를 받는 중이에요. 다 받은 뒤 다시 해 보세요.' };
  const dev = MT.dev[from + to];
  if (dev) try { const t = squash(await dev.translate(text)); if (t) return t; } catch (e) { /* 아래 서버로 */ }
  return myMemory(text, from, to, signal);
}
