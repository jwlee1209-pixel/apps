// ───────────────────────── Claude 없이 하는 번역 ─────────────────────────
// 일→한은 흔한 말 사전(34-phrase.js) → 앱 번역기(22-kit.js, 이 기기 안. 일본어→영어→우리말이라 틀릴 수 있다). Claude 키가 있으면 앱 번역기는 쓰지 않는다
// 다만 Claude 에 닿지 않을 때(인터넷이 끊김 등) 받아 둔 앱 번역기가 있으면 그것으로 마무리한다
const MTQ = new Map();
let mtId = 0;
const koHere = () => ownCan() && !kitDied('ko');
const koNow = () => koHere() && KIT.ko.st === 'ok', koSoon = () => koHere() && ['have', 'load', 'boot'].includes(KIT.ko.st);   // 바로 쓸 수 있는지, 곧 쓸 수 있는지
const canKo = () => koNow() || koSoon() || mtOn();
const KOWN = { ms: 0, bad: 0, good: 0 };                  // 번역 하나에 걸리는 시간(ms, 고르게), 멎은 횟수, 그 뒤로 잘된 횟수
const MT_NOTE = '기계 번역이라 틀릴 수 있어요';             // 앱 번역기·간이 번역으로 옮긴 말과 낱말을 짜 맞춘 말에 늘 붙인다
function mtAsk(t) {
  const w = kitWorker('ko'), id = ++mtId;
  KIT.ko.hear = m => { if (m.fail) { for (const q of MTQ.values()) q.no(new Error(m.fail)); MTQ.clear(); return; } const q = MTQ.get(m.id); if (q) { MTQ.delete(m.id); q.ok(m.k); } };
  return new Promise((ok, no) => { const t0 = setTimeout(() => { MTQ.delete(id); no(new Error('늦음')); }, 30000), end = f => x => { clearTimeout(t0); f(x); }; MTQ.set(id, { ok: end(ok), no: end(no) }); w.postMessage({ id, t }); });
}
// 앱 번역기로 한 번 → { ko, by 'set' 모두 흔한 말 사전에서 · 'made' 낱말을 짜 맞춘 것(37·38) · 'own' 앱 번역기 }. 문장마다 사전에 있으면 그것을, 없으면 쉬운 일본어로 풀어 번역기에 넣는다. draft 말하는 도중의 글
async function mtOwn(ja, sit, draft) {
  const t0 = Date.now(), ss = draft ? [ja] : partsJa(ja), hits = ss.map(s => (draft ? null : phraseOf(s, sit))), out = hits.map(h => (h ? h.ko : '')), todo = ss.map((s, i) => (out[i] ? -1 : i)).filter(i => i >= 0);
  if (todo.length) {
    try {
      const pl = todo.map(i => placeOut(plainJa(clip(ss[i], 400), sit)));      // 땅 이름은 번역기가 아는 이름으로 바꿔 넣고, 나온 말에서 되돌린다(33-place.js)
      const k = await mtAsk(pl.map(x => forMt(x.t)));
      KOWN.ms = KOWN.ms ? KOWN.ms * 0.7 + (Date.now() - t0) * 0.3 : Date.now() - t0;
      todo.forEach((i, j) => { const t = placeIn(horseKo(tidyOwnKo(String(k[j] || '').replace(/\ufffd+/g, ' '), pl[j].t, draft), sit), pl[j].got); out[i] = draft ? t : koHigh(t); });      // \ufffd 깨진 글자
      if (++KOWN.good > 40) KOWN.bad = 0;
    } catch (e) {                                         // 일꾼이 죽거나 멎었으면 다시 켜고, 세 번째면 그만 쓴다
      kitDrop('ko'); MTQ.clear(); KOWN.good = 0;
      if (++KOWN.bad > 2) { KIT.ko.st = 'bad'; KIT.ko.err = String((e && e.message) || e); kitPaint(); } else kitLoad('ko');
      throw { code: 'mt', text: '앱 번역기가 멈췄어요. 다시 해 보세요.' };
    }
  }
  return { ko: squash(out.join(' ')), by: todo.length ? 'own' : hits.some(h => h && h.made) ? 'made' : 'set' };
}
// ── 키 없이 쓰는 간이 번역(켰을 때만): 크롬·엣지 컴퓨터 판에 든 번역기가 준비돼 있으면 그것으로, 아니면 MyMemory 무료 번역 서버로 문장을 보낸다. 한→일은 늘 이쪽
const MM_API = 'https://api.mymemory.translated.net/get';
const MT = { dev: {} };
const mtOn = () => store.settings.mt;
// 기기 번역기는 처음에 내려받느라 오래 걸릴 수 있어, 뒤에서 준비되면 그때부터 쓴다
function warmMt() {
  if (typeof Translator === 'undefined') return;
  for (const [a, b] of [['ja', 'ko'], ['ko', 'ja']]) (async () => {
    try {
      const o = { sourceLanguage: a, targetLanguage: b };
      if (await Translator.availability(o) !== 'unavailable') MT.dev[a + b] = await Translator.create(o);
    } catch (e) { /* 없는 브라우저, 누르지 않았을 때 */ }
  })();
}
// MyMemory 는 한 번에 500바이트까지 → 문장에서 끊는다
function mtChunks(text, max = 460) {
  const size = s => new TextEncoder().encode(s).length, out = [], ja = !hasHangul(text), parts = squash(text).split(ja ? /(?<=[。？！?!])/ : /(?<=[.?!])\s+/);
  let now = '';
  for (let s of parts.flatMap(x => (size(x) > max ? x.split(ja ? /(?<=[、，])/ : /(?<=[,;])\s+|\s+/) : [x]))) {
    while (size(s) > max) { let k = Math.floor(max / 3); out.push((now ? now + (ja ? '' : ' ') : '') + s.slice(0, k)); now = ''; s = s.slice(k); }      // 부호 없이 긴 일본어
    const next = now ? now + (ja ? '' : ' ') + s : s;
    if (now && size(next) > max) { out.push(now); now = s; } else now = next;
  }
  if (now) out.push(now);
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
  return out.join(to === 'ja' ? '' : ' ');
}
// 상대 말 → { ko, by 'set'·'made'·'own'·'mt' }
async function mtKo(ja, sit, signal) {
  const gone = () => { if (signal && signal.aborted) throw { code: 'cancelled', text: '' }; }, set = phrasesOf(ja, sit);
  if (set) return { ko: set.ko, by: set.made ? 'made' : 'set' };
  if (koHere() && ['have', 'boot', 'ok'].includes(KIT.ko.st) && await kitLoad('ko')) try { const r = await mtOwn(ja, sit); gone(); if (r.ko) return r; } catch (e) { if (e && e.code === 'cancelled' || !mtOn()) throw e; }
  if (!mtOn()) throw { code: 'mt', text: KIT.ko.st === 'load' ? '앱 번역기를 받는 중이에요. 다 받은 뒤 다시 해 보세요.' : '우리말로 옮기지 못했어요. 다시 해 보세요.' };
  const dev = MT.dev.jako, t = plainJa(ja, sit);
  if (dev) try { const k = squash(await dev.translate(t)); gone(); if (k) return { ko: horseKo(k, sit), by: 'mt' }; } catch (e) { if (e && e.code === 'cancelled') throw e; /* 아래 서버로 */ }
  return { ko: horseKo(await myMemory(t, 'ja', 'ko', signal), sit), by: 'mt' };
}
// 내 우리말 → 일본어, 일본어 → 우리말(뜻이 맞는지 되옮겨 보기). 간이 번역을 켰을 때만
async function mtBack(text, from, to, signal) {
  const dev = MT.dev[from + to];
  if (dev) try { const t = squash(await dev.translate(text)); if (t) return t; } catch (e) { /* 아래 서버로 */ }
  return myMemory(text, from, to, signal);
}
