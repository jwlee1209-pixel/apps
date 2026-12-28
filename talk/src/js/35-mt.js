// ───────────────────────── Claude 없이 하는 번역(웹 판) ─────────────────────────
// 영→한은 앱 번역기(22-kit.js, 이 기기 안)가 먼저. Claude 로 번역할 때도 제 번역이 올 때까지 초벌을 맡고, Claude 에 닿지 않으면 마무리까지 한다
// 한→영(내 말)은 정해 둔 문장(core/36-say.js)과 우리말→영어 번역기(ownSay). 인터넷이 없거나 Claude 를 쓰지 않을 때
const MTQ = new Map();
let mtId = 0;
const koNow = () => ownCan() && KIT.ko.st === 'ok', koSoon = () => ownCan() && ['have', 'load', 'boot'].includes(KIT.ko.st);   // 바로 쓸 수 있는지, 곧 쓸 수 있는지
const canKo = () => koNow() || koSoon() || mtOn();
const KOWN = { ms: 0, bad: 0, good: 0 };                  // 번역 하나에 걸리는 시간(ms, 고르게), 멎은 횟수, 그 뒤로 잘된 횟수
function mtAsk(t, k = 'ko') {
  const w = kitWorker(k), id = ++mtId;
  KIT[k].at = Date.now();
  KIT[k].hear = m => { if (m.fail) { mtDrop(k, new Error(m.fail)); return; } const q = MTQ.get(m.id); if (q) { MTQ.delete(m.id); q.ok(m.k[0]); } };
  return new Promise((ok, no) => { const t0 = setTimeout(() => { MTQ.delete(id); no(new Error('늦음')); }, 15000), end = f => x => { clearTimeout(t0); f(x); }; MTQ.set(id, { k, ok: end(ok), no: end(no) }); w.postMessage({ id, t: [t] }); });
}
// 그 일꾼에게 물어 둔 것을 모두 거둔다. e 가 있으면 안 됐다고 알린다
function mtDrop(k, e) { for (const [id, q] of [...MTQ]) if (q.k === k) { MTQ.delete(id); if (e) q.no(e); } }
// 앱 번역기로 한 번. sit 상황(말 이야기면 용어를 쉬운 말로 풀어 넣는다), draft 말하는 도중의 글(끝에 …를 달아 말끝을 짐작해 맺지 않게), mine 내 영어의 뜻을 볼 때
// 번역기는 반말투로 자주 맺으므로 높임말로 고쳐 준다(core/57-high.js 의 koHigh)
async function mtOwn(en, sit, draft, mine) {
  const t0 = Date.now(), p = plainHorse(clip(squash(en), 900), sit), t = draft && !/[.?!]$/.test(p) ? p.replace(/[,;:]$/, '') + ' …' : p;
  try {
    let k = await mtAsk(t);
    KOWN.ms = KOWN.ms ? KOWN.ms * 0.7 + (Date.now() - t0) * 0.3 : Date.now() - t0;
    const odd = s => koClump(s) || s.includes('\ufffd');    // 띄어쓰기를 통째로 빼먹거나 깨진 글자(U+FFFD)가 섞이면 한 번 더
    if (odd(k)) { const b = (await mtAsk('- ' + t)).replace(/^\s*[-–—]\s*/, ''); if (b && !odd(b)) k = b; else if (draft) return ''; }
    if (++KOWN.good > 40) KOWN.bad = 0;
    return horseKo(koHigh(koTidy(k.replace(/\ufffd+/g, ' ')), squash(en), sit, mine), sit, en).replace(/\s*(\.{2,}|…)$/, ' …');
  } catch (e) {                                           // 일꾼이 죽거나 멎었으면 다시 켜고, 세 번째면 그만 쓴다
    kitDrop('ko'); mtDrop('ko'); KOWN.good = 0;
    if (++KOWN.bad > 2) { KIT.ko.st = 'bad'; KIT.ko.err = String((e && e.message) || e); kitPaint(); } else kitLoad('ko');
    throw { code: 'mt', text: '앱 번역기가 멈췄어요. 다시 해 보세요.' };
  }
}
// ── 내 우리말 → 영어(이 기기 안) ──
// 정해 둔 문장이면 그대로, 아니면 번역기로 옮기고 다듬는다(core/37-koen.js). 기계 번역이라 틀릴 수 있으므로 셋을 함께 준다: 낱말·수·묻는 말이 어긋나지 않았는지 견준 까닭(why), 다시 우리말로 옮긴 뜻, 비슷한 정해 둔 문장
// → { by 'set' 앱에 든 문장 · 'own' 번역기 · 'near' 번역기가 없어 비슷한 문장만, opts [{ tag, en, ko }], why 바로 소리 내지 않을 까닭(없으면 ''), twin 묻는 말로도 하는 말로도 볼 수 있을 때 다른 쪽 { en, ko }, flip 그 다른 쪽으로 옮길 우리말 }. 아무것도 없으면 null
// quick 이면 다른 쪽은 옮기지 않고 flip 만 준다(자동 말하기: 먼저 말하고, 아니면 단추로 고쳐 말한다)
const SAY_TAG = { own: '기계 번역', ask: '묻는 말', tell: '하는 말', near: '비슷한 말' };
const EOWN = { bad: 0 };                                  // 우리말→영어 번역기가 멎은 횟수
async function enAsk(t) {
  try { const r = await mtAsk(t, 'en'); EOWN.bad = 0; return r; } catch (e) {      // 일꾼이 죽거나 멎었으면 내려놓고(다음에 다시 켠다), 세 번째면 그만 쓴다
    kitDrop('en'); mtDrop('en');
    if (++EOWN.bad > 2) { KIT.en.st = 'bad'; KIT.en.err = String((e && e.message) || e); kitPaint(); }
    throw { code: 'mt', text: '우리말→영어 번역기가 멈췄어요. 다시 해 보세요.' };
  }
}
async function ownSay(text, live = () => true, quick = false) {
  const sit = cur().sit, terms = store.settings.terms, r = sayOf(text, sit);
  let near = r.near.map(x => ({ tag: SAY_TAG.near, en: x.en, ko: x.ko }));
  const asks = en => /\?\s*$/.test(en), named = (o, other) => ({ tag: other ? (asks(o.en) ? SAY_TAG.ask : SAY_TAG.tell) : o.tag || '', en: o.en, ko: o.ko });
  const hs = sitSay(text, sit);                            // 여행 자리에서도 말(馬) 이야기면 말 쪽 상황
  // 글만으로는 묻는 말인지 알 수 없으면(시간 있어요) 다른 쪽으로 옮길 글. ‘…했어요’처럼 지난 일은 거의 내 이야기라 하는 말로만 본다
  const other1 = (ko, en) => squash(ko).replace(/[.?!]+$/, '') + (asks(en) ? '.' : '?'), flipOf = en => { const one = r.parts.length === 1 && r.parts[0].ko; return one && !koMood(one).sure && !/[가-힣](?<!셨)(?:[었았]어요|했어요|갔어요|왔어요|됐어요|졌어요|렸어요|쳤어요|났어요|냈어요|샀어요|꼈어요)[.!]?$/.test(one) ? other1(one, en) : ''; };
  const turn = async (flip, en) => { const y = await sayLine(flip, hs, terms, enAsk); return live() && asks(y.en) !== asks(en) && wordsDiffer(y.en, en) ? { en: cleanEn(y.en), ko: '' } : null; };
  const back = async t => { if (!live() || !kitGot('ko') || !(await kitLoad('ko'))) return ''; try { return await mtOwn(t, hs, false, true); } catch (e) { return ''; } };
  if (r.set) {
    let t = r.set.twin ? { en: r.set.twin.en, ko: r.set.twin.ko } : null;
    const flip = t ? other1(r.parts[0].ko, r.set.en) : enHere() ? flipOf(r.set.en) : '';
    if (!t && flip && !quick && await kitLoad('en')) { t = await turn(flip, r.set.en); if (t) t.ko = (await back(t.en)) || flip; }
    if (!live()) return null;
    return { by: 'set', why: '', twin: quick ? null : t, flip, opts: uniqOpts([named(r.set, t), ...(t ? [named(t, r.set)] : []), ...near], 3) };
  }
  const other = misheard(text, sit);
  if (other) { near = near.filter(x => x.en !== other.en && koCore(x.ko) !== other.k); near.unshift({ tag: SAY_TAG.near, en: other.en, ko: other.ko }); }
  if (!enHere() || !(await kitLoad('en'))) return near.length ? { by: 'near', why: '', twin: null, opts: near } : null;
  if (!live()) return null;
  const out = [];
  let why = other ? `‘${other.ko.replace(/[.?!]+$/, '')}’라고 하셨나요? 비슷한 말이 있어요` : '';
  for (const p of r.parts) { if (p.x) { out.push(p.x.en); continue; } const x = await sayLine(p.ko, hs, terms, enAsk); if (!live()) return null; out.push(x.en); why = why || x.why; }
  const en = cleanEn(out.join(' ')), flip = flipOf(en);
  let twin = flip && !quick ? await turn(flip, en) : null;
  const ko = await back(en);
  if (!live()) return null;
  if (ko && !why) for (const p of r.parts) if (!p.x) { const w = backLost(p.ko, ko, hs); if (w) { why = `‘${w}’의 뜻이 달라졌을 수 있어요`; break; } }
  if (twin) twin.ko = (await back(twin.en)) || flip;
  if (!live()) return null;
  return { by: 'own', why, twin, flip, opts: uniqOpts([named({ en, ko: ko || squash(text), tag: SAY_TAG.own }, twin), ...(twin ? [named(twin, { en })] : []), ...near], 3) };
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
