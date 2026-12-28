// ───────────────────────── Claude 없이 하는 번역 ─────────────────────────
// 중→한은 흔한 말 사전(34-phrase.js) → 앱 번역기(22-kit.js, 이 기기 안. 중국어→영어→우리말이라 틀릴 수 있다). Claude 를 쓸 수 있으면 앱 번역기는 쓰지 않는다
// 한→중은 적어 둔 문장과 틀(39-say.js) → 앱 번역기(우리말→영어→중국어). 번역기가 만든 말은 뜻을 우리말로 되옮겨 보여 주고 고르게 한다
// 다만 Claude 에 닿지 않을 때(인터넷이 끊김 등) 받아 둔 앱 번역기가 있으면 그것으로 마무리한다
const MTQ = new Map();
let mtId = 0;
const koHere = () => ownCan() && !kitDied('ko');
const koNow = () => koHere() && KIT.ko.st === 'ok', koSoon = () => koHere() && ['have', 'load', 'boot'].includes(KIT.ko.st);   // 바로 쓸 수 있는지, 곧 쓸 수 있는지
const canKo = () => koNow() || koSoon() || mtOn();
const zhHere = () => ownCan() && !kitDied('zh') && ['have', 'boot', 'ok'].includes(KIT.zh.st);                                       // 우리말→중국어 번역기를 받아 두었는지
const KOWN = { ms: 0, bad: 0, good: 0 };                  // 번역 하나에 걸리는 시간(ms, 고르게), 멎은 횟수, 그 뒤로 잘된 횟수
const MT_NOTE = '기계 번역이라 틀릴 수 있어요';             // 앱 번역기·간이 번역으로 옮긴 말과 낱말을 짜 맞춘 말에 늘 붙인다
function mtAsk(t, k = 'ko') {
  const w = kitWorker(k), id = ++mtId;
  KIT[k].at = Date.now();
  KIT[k].hear = m => { if (m.fail) { for (const [i, q] of [...MTQ]) if (q.k === k) { MTQ.delete(i); q.no(new Error(m.fail)); } return; } const q = MTQ.get(m.id); if (q) { MTQ.delete(m.id); q.ok(m.k); if (!MTQ.size) setTimeout(kitTrim, 400); } };
  return new Promise((ok, no) => { const t0 = setTimeout(() => { MTQ.delete(id); no(new Error('늦음')); }, 30000), end = f => x => { clearTimeout(t0); f(x); }; MTQ.set(id, { k, ok: end(ok), no: end(no) }); w.postMessage({ id, t }); });
}
// 앱 번역기로 한 번 → { ko, by 'set' 모두 흔한 말 사전에서 · 'own' 앱 번역기 }. 문장마다 사전에 있으면 그것을, 없으면 쉬운 중국어로 풀어 번역기에 넣는다. draft 말하는 도중의 글
async function mtOwn(zh, sit, draft) {
  // 사전에 있는 문장(과 쉼표로 이어진 마디)은 정해 둔 우리말로, 나머지만 번역기에
  const t0 = Date.now(), ss = draft ? [{ zh }] : partsZh(zh).flatMap(s => { const h = phraseOf(s, sit); return h ? [{ ko: h.ko }] : phraseParts(s, sit) || [{ zh: s }]; }), out = ss.map(x => x.ko || ''), todo = ss.map((x, i) => (x.zh ? i : -1)).filter(i => i >= 0);
  if (todo.length) {
    try {
      const pl = todo.map(i => placeOut(plainZh(clip(ss[i].zh, 400), sit)));      // 땅 이름은 번역기가 아는 이름으로 바꿔 넣고, 나온 말에서 되돌린다(33-place.js)
      const k = await mtAsk(pl.map(x => x.t));
      KOWN.ms = KOWN.ms ? KOWN.ms * 0.7 + (Date.now() - t0) * 0.3 : Date.now() - t0;
      todo.forEach((i, j) => { const t = placeIn(horseKo(tidyOwnKo(String(k[j] || '').replace(/\ufffd+/g, ' '), pl[j].t, draft), sit), pl[j].got); out[i] = draft ? t : koHigh(t); });      // \ufffd 깨진 글자
      if (++KOWN.good > 40) KOWN.bad = 0;
    } catch (e) {                                         // 일꾼이 죽거나 멎었으면 다시 켜고, 세 번째면 그만 쓴다
      kitDrop('ko'); for (const [i, q] of [...MTQ]) if (q.k === 'ko') MTQ.delete(i);
      KOWN.good = 0;
      if (++KOWN.bad > 2) { KIT.ko.st = 'bad'; KIT.ko.err = String((e && e.message) || e); kitPaint(); } else kitLoad('ko');
      throw { code: 'mt', text: '앱 번역기가 멈췄어요. 다시 해 보세요.' };
    }
  }
  return { ko: squash(out.join(' ')), by: todo.length ? 'own' : 'set' };
}
// 내 우리말 → { opts: [{ tag, zh, ko 뜻 }…], twin 글자가 같은 물음·말이 둘 다 있음(39-say.js), by 'set' 모두 아는 문장 · 'own' 앱 번역기가 섞임 }. 못 하면 null
// 아는 문장이면 기다리지 않는다. 번역기가 만든 것은 되옮긴 뜻을 붙이고(되옮길 수 없으면 내가 한 말 그대로), 비슷한 적어 둔 문장을 함께 낸다
const SAY_TAG = { own: '기계 번역', near: '비슷한 말' };
async function ownSay(text, sit, live = () => true) {
  const r = sayOf(text, sit), near = r.near.map(x => ({ tag: SAY_TAG.near, zh: x.zh, ko: x.ko }));
  const t = r.set && r.set.twin, one = o => ({ tag: t ? (isAskKo(o.ko) ? '묻는 말' : '하는 말') : '', zh: o.zh, ko: o.ko });
  if (r.set) return { by: 'set', twin: !!t, opts: uniqOpts([one(r.set), ...(t ? [one(t)] : []), ...near], 3) };
  if (!zhHere() || !(await kitLoad('zh'))) return near.length ? { by: 'near', opts: near } : null;
  if (!live()) return null;
  const todo = r.parts.filter(p => !p.hit), k = await mtAsk(todo.map(p => plainKoSay(p.ko, sit)), 'zh');
  const out = r.parts.map(p => (p.hit ? p.hit.zh : clockZh(tidyZh(k[todo.indexOf(p)]), p.ko))), zh = cleanZh(out.join(''));
  if (!hasZh(zh)) return near.length ? { by: 'near', opts: near } : null;
  let ko = '';
  if (live() && koHere() && KIT.ko.st !== 'need' && await kitLoad('ko')) try { ko = (await mtOwn(zh, sit)).ko; } catch (e) { ko = ''; }
  return { by: 'own', opts: uniqOpts([{ tag: SAY_TAG.own, zh, ko: ko || squash(text) }, ...near], 3) };
}
// ── 키 없이 쓰는 간이 번역(켰을 때만): 크롬·엣지 컴퓨터 판에 든 번역기가 준비돼 있으면 그것으로, 아니면 MyMemory 무료 번역 서버로 문장을 보낸다. 중국 본토에서도 닿는지는 확인하지 못했다
const MM_API = 'https://api.mymemory.translated.net/get';
const MT = { dev: {} };
const mtOn = () => store.settings.mt;
// 기기 번역기는 처음에 내려받느라 오래 걸릴 수 있어, 뒤에서 준비되면 그때부터 쓴다
function warmMt() {
  if (typeof Translator === 'undefined') return;
  for (const [a, b] of [['zh', 'ko'], ['ko', 'zh']]) (async () => {
    try {
      const o = { sourceLanguage: a, targetLanguage: b };
      if (await Translator.availability(o) !== 'unavailable') MT.dev[a + b] = await Translator.create(o);
    } catch (e) { /* 없는 브라우저, 누르지 않았을 때 */ }
  })();
}
// MyMemory 는 한 번에 500바이트까지 → 문장에서 끊는다
function mtChunks(text, max = 460) {
  const size = s => new TextEncoder().encode(s).length, out = [], zh = !hasHangul(text), parts = squash(text).split(zh ? /(?<=[。？！?!])/ : /(?<=[.?!])\s+/);
  let now = '';
  for (let s of parts.flatMap(x => (size(x) > max ? x.split(zh ? /(?<=[、，])/ : /(?<=[,;])\s+|\s+/) : [x]))) {
    while (size(s) > max) { let k = Math.floor(max / 3); out.push((now ? now + (zh ? '' : ' ') : '') + s.slice(0, k)); now = ''; s = s.slice(k); }      // 부호 없이 긴 중국어
    const next = now ? now + (zh ? '' : ' ') + s : s;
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
  return out.join(to === 'zh' ? '' : ' ');
}
// 상대 말 → { ko, by 'set'·'own'·'mt' }
async function mtKo(zh, sit, signal) {
  const gone = () => { if (signal && signal.aborted) throw { code: 'cancelled', text: '' }; }, set = phrasesOf(zh, sit);
  if (set) return { ko: set.ko, by: 'set' };
  if (koHere() && ['have', 'boot', 'ok'].includes(KIT.ko.st) && await kitLoad('ko')) try { const r = await mtOwn(zh, sit); gone(); if (r.ko) return r; } catch (e) { if (e && e.code === 'cancelled' || !mtOn()) throw e; }
  if (!mtOn()) throw { code: 'mt', text: KIT.ko.st === 'load' ? '앱 번역기를 받는 중이에요. 다 받은 뒤 다시 해 보세요.' : '우리말로 옮기지 못했어요. 다시 해 보세요.' };
  const dev = MT.dev.zhko, t = plainZh(zh, sit);
  if (dev) try { const k = squash(await dev.translate(t)); gone(); if (k) return { ko: horseKo(k, sit), by: 'mt' }; } catch (e) { if (e && e.code === 'cancelled') throw e; /* 아래 서버로 */ }
  return { ko: horseKo(await myMemory(t, 'zh', 'ko', signal), sit), by: 'mt' };
}
// 내 우리말 → 중국어, 중국어 → 우리말(뜻이 맞는지 되옮겨 보기). 간이 번역을 켰을 때만
async function mtBack(text, from, to, signal) {
  const dev = MT.dev[from + to];
  if (dev) try { const t = squash(await dev.translate(text)); if (t) return t; } catch (e) { /* 아래 서버로 */ }
  return myMemory(text, from, to, signal);
}
