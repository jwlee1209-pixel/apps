// ───────────────────────── 키 없이 쓰는 간이 번역(웹 판에서 켰을 때만) ─────────────────────────
// 크롬·엣지 컴퓨터 판에 든 번역기(기기 안에서 번역)가 준비돼 있으면 그것으로, 아니면 MyMemory 무료 번역 서버로 문장을 보낸다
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
  const dev = MT.dev[from + to];
  if (dev) try { const t = squash(await dev.translate(text)); if (t) return t; } catch (e) { /* 아래 서버로 */ }
  return myMemory(text, from, to, signal);
}
