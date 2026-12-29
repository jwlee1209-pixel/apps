// ───────────────────────── Claude 없이 하는 번역 ─────────────────────────
// 외국어→우리말은 흔한 말 사전(34-phrase.js) → 앱 번역기(22-kit.js, 이 기기 안. 외국어→영어→우리말). 가운데의 영어는 꽤 정확하고 우리말은 어색할 때가 많아, 영어도 함께 받아 작게 보인다. Claude 를 쓸 수 있으면 앱 번역기는 쓰지 않는다
// 우리말→외국어는 적어 둔 문장과 틀(39-say.js) → 앱 번역기(우리말→영어→외국어). 번역기가 만든 말은 뜻을 우리말로 되옮겨 내 말과 견주고(ownSay 의 why), 그 뜻을 함께 보인다
// 다만 Claude 에 닿지 않을 때(인터넷이 끊김 등) 받아 둔 앱 번역기가 있으면 그것으로 마무리한다
const MTQ = new Map();
let mtId = 0;
const koHere = () => ownCan() && !kitDied('ko');
const koNow = () => koHere() && KIT.ko.st === 'ok', koSoon = () => koHere() && ['have', 'load', 'boot'].includes(KIT.ko.st);   // 바로 쓸 수 있는지, 곧 쓸 수 있는지
const canKo = () => koNow() || koSoon() || mtOn();
const outHere = () => ownCan() && !kitDied('out') && ['have', 'boot', 'ok'].includes(KIT.out.st);                             // 우리말→외국어 번역기를 받아 두었는지
const outNow = () => outHere() && KIT.out.st === 'ok';     // 켜져 있어 바로 옮기는지
const outComing = () => ownCan() && !outHere() && KIT.out.st !== 'bad' && (KIT.out.st === 'load' || JOB.on && JOB.list.includes('out'));      // 지금 받는 중인지
const KOWN = { ms: 0, bad: 0, good: 0 };                  // 번역 하나에 걸리는 시간(ms, 고르게), 멎은 횟수, 그 뒤로 잘된 횟수
const MT_NOTE = '기계 번역이라 틀릴 수 있어요';             // 앱 번역기·간이 번역으로 옮긴 말에 늘 붙인다
// 일꾼에게 → { k 나온 글들, e 가운데의 영어들 }
function mtAsk(t, k, sit, only) {
  const w = kitWorker(k), id = ++mtId;
  KIT[k].at = Date.now();
  KIT[k].hear = m => { if (m.fail) { for (const [i, q] of [...MTQ]) if (q.k === k) { MTQ.delete(i); q.no(new Error(m.fail)); } return; } const q = MTQ.get(m.id); if (q) { MTQ.delete(m.id); q.ok({ k: m.k, e: m.e || [] }); if (!MTQ.size) setTimeout(kitTrim, 400); } };
  return new Promise((ok, no) => { const t0 = setTimeout(() => { MTQ.delete(id); no(new Error('늦음')); }, 30000), end = f => x => { clearTimeout(t0); f(x); }; MTQ.set(id, { k, ok: end(ok), no: end(no) }); w.postMessage({ id, t, h: isHorse(sit), only }); });
}
// 앱 번역기로 한 번 → { ko, by 'set' 모두 흔한 말 사전에서 · 'own' 앱 번역기, en 번역기가 옮긴 문장의 영어 }. 문장마다 사전에 있으면 그것을, 없으면 쉬운 말로 풀어(easyFo: halb 7 → 6:30 Uhr) 번역기에 넣는다. draft 말하는 도중의 글
async function mtOwn(fo, sit, draft) {
  const t0 = Date.now(), ss = draft ? [{ fo }] : partsFo(fo).map(s => { const h = phraseOf(s, sit); return h ? { ko: h.ko } : { fo: s }; }), out = ss.map(x => x.ko || ''), todo = ss.map((x, i) => (x.fo ? i : -1)).filter(i => i >= 0);
  let en = [];
  if (todo.length) {
    try {
      const src = todo.map(i => easyFo(clip(ss[i].fo, 600), sit)), r = await mtAsk(src, 'ko', sit);
      KOWN.ms = KOWN.ms ? KOWN.ms * 0.7 + (Date.now() - t0) * 0.3 : Date.now() - t0;
      en = r.e.map(x => squash(x));
      todo.forEach((i, j) => { out[i] = ownKo(String(r.k[j] || '').replace(/\ufffd+/g, ' '), src[j], en[j] || '', sit, draft); });      // \ufffd 깨진 글자
      if (++KOWN.good > 40) KOWN.bad = 0;
    } catch (e) {                                         // 일꾼이 죽거나 멎었으면 다시 켜고, 세 번째면 그만 쓴다
      kitDrop('ko'); for (const [i, q] of [...MTQ]) if (q.k === 'ko') MTQ.delete(i);
      KOWN.good = 0;
      if (++KOWN.bad > 2) { KIT.ko.st = 'bad'; KIT.ko.err = String((e && e.message) || e); kitPaint(); } else kitLoad('ko');
      throw { code: 'mt', text: '앱 번역기가 멈췄어요. 다시 해 보세요.' };
    }
  }
  return { ko: squash(out.join(' ')), by: todo.length ? 'own' : 'set', en: squash(en.join(' ')) };
}
// ── 내 우리말 → 외국어(이 기기 안) ──
// → { by 'set' 모두 아는 문장 · 'own' 앱 번역기가 섞임 · 'near' 번역기가 없어 비슷한 문장만, opts [{ tag, fo, ko 뜻 }], why 바로 소리 내지 않을 까닭(없으면 ''), twin 묻는 말로도 하는 말로도 볼 수 있어 둘 다 냈는지, flip 그 다른 쪽으로 옮길 우리말, en 가운데의 영어 }. 못 하면 null
// 아는 문장이면 기다리지 않는다. 번역기가 만든 것은 틀릴 수 있으므로 셋을 함께 준다: 낱말·수·묻는 말이 어긋나지 않았는지 견준 까닭(why), 되옮긴 뜻(되옮길 수 없으면 내가 한 말 그대로), 비슷한 적어 둔 문장
// quick 이면 다른 쪽(twin)은 옮기지 않고 flip 만 준다(자동 말하기: 먼저 말하고, 아니면 단추로 고쳐 말한다)
const SAY_TAG = { own: '기계 번역', ask: '묻는 말', tell: '하는 말', near: '비슷한 말' };
// 번역기로 옮기기 → { fo, en 가운데의 영어, why 바로 믿지 말 까닭(없으면 '') }. 영어까지는 영어 통역의 방법(KOEN)으로: 이음말에서 나누고, 뜻이 여럿인 말을 풀어 넣고, 수·때·‘아니다’·낱말이 빠졌으면 다시 옮긴다. 외국어로는 한 문장씩
// 영어에 있는 두 자리 이상의 수가 외국어에 없으면 그 수(가운데서 0이 하나 빠지는 일이 있다: €150,000 → 15.000 €)
const lostNum = (en, fo) => { const flat = s => s.replace(/(?<=\d)[.,\s\u00a0\u202f](?=\d{3}(?!\d))/g, ''), have = new Set((flat(digitsFo(fo)).match(/\d+/g) || []).map(Number)); return (flat(en).match(/(?<![\d:.,])\d{2,}(?![:.,]?\d)/g) || []).find(n => !have.has(+n) && !(+n > 12 && +n < 24 && have.has(+n - 12))) || ''; };
const SIT_EN = { rail: 'taxi', car: 'taxi', sight: 'daily', help: 'health' };      // 영어 통역에 없는 상황
async function foOf(text, sit, live) {
  const s0 = SIT_EN[sit] || sit, hs = KOEN.sitSay(text, s0), at = hs !== s0 ? 'horse' : sit, out = [], run = async q => (await mtAsk([q], 'out', at, 'a')).e[0];      // 여행 자리에서도 말(馬) 이야기면 말 쪽으로
  let why = '';
  for (const p of KOEN.noScrap(KOEN.koParts(preKo(text)))) {
    const known = sayOf(p, sit).set;
    if (known && !known.twin) { out.push({ fo: known.fo }); continue; }
    const set = KOEN.sayOne(p, s0), x = set ? { en: set.x.en, why: '' } : await KOEN.sayLine(p, hs, '', run);
    if (!live()) return null;
    why = why || (/끼어들/.test(x.why) && /유찰|공태|탈락|불합격|실격|취소|품절|매진/.test(p) ? '' : x.why);      // 유찰됐어요 → didn't sell 은 맞는 말이다
    for (const en of KOEN.cleanEn(x.en).split(/(?<=[.?!])\s+(?=["'A-Z\d])/)) out.push({ en });
  }
  const todo = out.filter(x => x.en), comma = s => s.replace(/(?<![\d.,])\d{5,}(?![\d.,]*\d)/g, n => (+n).toLocaleString('en-US')), go = async xs => (await mtAsk(xs, 'out', at, 'b')).k.map(k => cleanFo(ownFo(k, text, at)));      // 150000 을 그대로 넣으면 0을 빠뜨리기도 한다 → 150,000
  if (todo.length) (await go(todo.map(x => comma(x.en)))).forEach((k, i) => { todo[i].fo = k; });
  for (const x of todo) { const n = lostNum(x.en, x.fo); if (!n) continue; const [k] = await go([x.en]); if (k && !lostNum(x.en, k)) x.fo = k; else why = why || `숫자 ‘${n}’이 달라졌을 수 있어요`; }
  if (!live()) return null;
  return { fo: out.map(x => x.fo).filter(x => hasFo(x || '')).join(' '), en: todo.map(x => x.en).join(' '), why };
}
const asksFo = fo => /\?["”»)]?$/.test(squash(fo));
const PAST_KO = /(?<!셨)(?:[었았]어요|했어요|갔어요|왔어요|됐어요|졌어요|렸어요|쳤어요|났어요|냈어요|샀어요|꼈어요)[.!]?$/;      // 지난 일은 거의 내 이야기라 하는 말로만 본다
async function ownSay(text, sit, live = () => true, quick = false) {
  const r = sayOf(text, sit), s0 = SIT_EN[sit] || sit, hs = KOEN.sitSay(text, s0), one = r.parts.length === 1 ? r.parts[0].ko : '';
  let near = r.near.map(x => ({ tag: SAY_TAG.near, fo: x.fo, ko: x.ko }));
  const named = (o, other) => ({ tag: other ? (asksFo(o.fo) ? SAY_TAG.ask : SAY_TAG.tell) : o.tag || '', fo: o.fo, ko: o.ko });
  const other1 = fo => squash(one).replace(/[.?!]+$/, '') + (asksFo(fo) ? '.' : '?'), flipOf = fo => (one && !KOEN.koMood(one).sure && !PAST_KO.test(one) ? other1(fo) : '');      // 글만으로는 묻는 말인지 알 수 없으면(시간 있어요) 다른 쪽으로 옮길 글
  if (r.set) {
    const t = r.set.twin || null;
    return { by: 'set', why: '', twin: !!t && !quick, flip: quick ? (t ? other1(r.set.fo) : outHere() ? flipOf(r.set.fo) : '') : '', opts: uniqOpts([named(r.set, !quick && t), ...(t && !quick ? [named(t, r.set)] : []), ...near], 3) };
  }
  const other = misheard(text, sit);
  if (other) { near = near.filter(x => x.fo !== other.fo); near.unshift({ tag: SAY_TAG.near, fo: other.fo, ko: other.ko }); }
  if (!outHere() || !(await kitLoad('out'))) return near.length ? { by: 'near', why: '', opts: near } : null;
  if (!live()) return null;
  const m = await foOf(text, sit, live), fo = m ? m.fo : '';
  if (!live()) return null;
  if (!hasFo(fo)) return near.length ? { by: 'near', why: '', opts: near } : null;
  const back = async t => { if (!live() || !koHere() || KIT.ko.st === 'need' || !(await kitLoad('ko'))) return ''; try { return (await mtOwn(t, sit)).ko; } catch (e) { return ''; } };
  const flip = flipOf(fo), ko = await back(fo);
  if (!live()) return null;
  let why = other ? `‘${other.ko.replace(/[.?!]+$/, '')}’라고 하셨나요? 비슷한 말이 있어요` : m.why, twin = null;
  if (ko && !why) for (const p of r.parts) if (!p.hit) { const w = KOEN.backLost(p.ko, ko, hs); if (w) { why = `‘${w}’의 뜻이 달라졌을 수 있어요`; break; } }
  if (flip && !quick) { const y = await foOf(flip, sit, live); if (live() && y && hasFo(y.fo) && asksFo(y.fo) !== asksFo(fo) && bareFo(y.fo) !== bareFo(fo)) twin = { fo: y.fo, ko: (await back(y.fo)) || flip }; }
  if (!live()) return null;
  return { by: 'own', en: m.en, why, twin: !!twin, flip, opts: uniqOpts([named({ fo, ko: ko || squash(text), tag: SAY_TAG.own }, twin), ...(twin ? [named(twin, { fo })] : []), ...near], 3) };
}
// ── 키 없이 쓰는 간이 번역(켰을 때만): 크롬·엣지 컴퓨터 판에 든 번역기가 준비돼 있으면 그것으로, 아니면 MyMemory 무료 번역 서버로 문장을 보낸다
const MM_API = 'https://api.mymemory.translated.net/get';
const MT = { dev: {} };
const mtOn = () => store.settings.mt;
// 기기 번역기는 처음에 내려받느라 오래 걸릴 수 있어, 뒤에서 준비되면 그때부터 쓴다
function warmMt() {
  if (typeof Translator === 'undefined') return;
  for (const [a, b] of [[LANG.id, 'ko'], ['ko', LANG.id]]) (async () => {
    try {
      const o = { sourceLanguage: a, targetLanguage: b };
      if (await Translator.availability(o) !== 'unavailable') MT.dev[a + b] = await Translator.create(o);
    } catch (e) { /* 없는 브라우저, 누르지 않았을 때 */ }
  })();
}
// MyMemory 는 한 번에 500바이트까지 → 문장에서 끊는다
function mtChunks(text, max = 460) {
  const size = s => new TextEncoder().encode(s).length, out = [], parts = squash(text).split(/(?<=[.?!])\s+/);
  let now = '';
  for (let s of parts.flatMap(x => (size(x) > max ? x.split(/(?<=[,;])\s+|\s+/) : [x]))) {
    while (size(s) > max) { const k = Math.floor(max / 3); out.push((now ? now + ' ' : '') + s.slice(0, k)); now = ''; s = s.slice(k); }
    const next = now ? now + ' ' + s : s;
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
  return out.join(' ');
}
// 상대 말 → { ko, by 'set'·'own'·'mt', en }
async function mtKo(fo, sit, signal) {
  const gone = () => { if (signal && signal.aborted) throw { code: 'cancelled', text: '' }; }, set = phrasesOf(fo, sit);
  if (set) return { ko: set.ko, by: 'set', en: '' };
  if (koHere() && ['have', 'boot', 'ok'].includes(KIT.ko.st) && await kitLoad('ko')) try { const r = await mtOwn(fo, sit); gone(); if (r.ko) return r; } catch (e) { if (e && e.code === 'cancelled' || !mtOn()) throw e; }
  if (!mtOn()) throw { code: 'mt', text: KIT.ko.st === 'load' ? '앱 번역기를 받는 중이에요. 다 받은 뒤 다시 해 보세요.' : '우리말로 옮기지 못했어요. 다시 해 보세요.' };
  const dev = MT.dev[LANG.id + 'ko'], t = easyFo(fo, sit);
  if (dev) try { const k = squash(await dev.translate(t)); gone(); if (k) return { ko: horseKo(k, sit), by: 'mt', en: '' }; } catch (e) { if (e && e.code === 'cancelled') throw e; /* 아래 서버로 */ }
  return { ko: horseKo(await myMemory(t, LANG.id, 'ko', signal), sit), by: 'mt', en: '' };
}
// 내 우리말 → 외국어, 외국어 → 우리말(뜻이 맞는지 되옮겨 보기). 간이 번역을 켰을 때만
async function mtBack(text, from, to, signal) {
  const dev = MT.dev[from + to];
  if (dev) try { const t = squash(await dev.translate(text)); if (t) return t; } catch (e) { /* 아래 서버로 */ }
  return myMemory(text, from, to, signal);
}
