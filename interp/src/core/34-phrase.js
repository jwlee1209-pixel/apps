// ───────────────────────── 흔한 말 사전: 상대가 자주 하는 말 → 바른 우리말 ─────────────────────────
// 앱 번역기의 우리말은 어색하고 가끔 틀린다 → 자주 듣는 말은 사람이 적어 둔 우리말로 바로 보인다(src/data/heard.txt). Claude 도 번역기도 없을 때는 이것뿐이다
// 견주는 법: 들린 글을 한 꼴(keyOf: 작은 글자, 부르는 말·군말·‘부탁합니다’ 뺌, 반말 → 존댓말)로 고치고, 수·시각·곳 이름은 빈칸으로 바꾸어 사전의 꼴과 통째로 견준다
//  · 사전의 꼴: ‘ / ’로 여럿, [이것|저것] 골라 하나, (있어도 없어도). 빈칸 {T} 시각·날짜 {M} 돈 {D} 동안 {G} 번호 붙은 것(7번 승강장·2층) {C} 세는 것 {L} 거리·무게 {N} 그냥 수 {P} 곳 이름
//  · 들린 말이 사전에 없으면 번역기의 영어를 같은 사전의 영어 칸에 견준다(phraseEn). 말은 달라도 뜻이 같으면 영어가 같을 때가 많다
const SLOT_OF = [['M', /유로|루피아|페소|달러|센트|센타보|프랑|솔$|^\$/], ['G', /호$|승강장|호차|번 (?:문|버스|노선|창구|홀|출구|칸)|호선|층|탑승구|터미널|좌석|경매|등급|번째|^\d+번$/], ['D', /^[\d,.약 ]*\d(?:분|시간|일\(|개월|주|박|년|초)|시간 반$|^반|^\d+년 반/], ['T', /\d시|월 \d+일|^\d+일$|^\d{4}년$/], ['C', /명$|마리$|개$/], ['L', /(?:km|cm|m|kg|g|도|리터)$/], ['P', /%$/]];
const slotOf = ko => (SLOT_OF.find(([, re]) => re.test(ko)) || ['N'])[0];
const PLACES = D_PLACES.trim().split('\n').map(l => l.split('|').map(squash)).filter(x => x[1]);
let placeRe = null, placeMap = null;                   // 큰 글자로 시작하는 것만 곳 이름으로 본다(essen 먹다 · nice). 인식기가 큰 글자를 주지 않는 말(plain)만 가리지 않는다
const placeInit = () => { if (placeRe) return; placeMap = new Map(PLACES.flatMap(([ko, fo]) => fo.split(/\s*;\s*/).map(f => [deaccent(f.toLowerCase()), ko]))); placeRe = new RegExp(`(?<![\\p{L}'-])(?:${[...PLACES.flatMap(x => x[1].split(/\s*;\s*/))].sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}-])`, LANG.plain ? 'giu' : 'gu'); };
const SLOT_RE = /\{([TMDGCLNP%])(\d?)\}/g, tok = k => `xq${k === '%' ? 'r' : k.toLowerCase()}`;
// 시각 칩이 삼킨 앞말 가운데 뜻이 달라지는 것(hasta las 10 → ‘10시까지’)은 열쇠에 남긴다
const LIMIT = /(?<!\p{L})(?:hasta|desde|de|a partir|à partir|dès|jusqu|avant|après|antes|después|ab|bis|vor|nach|fino|entro|prima|dopo|mulai|sampai|hingga|sebelum|setelah)(?!\p{L})/iu;
// 한 문장 → { key 한 꼴, val { T: [우리말…], … }, bare 빈칸 없이 고친 꼴 }
function sayKey(s, en) {
  const keyer = en ? keyEn : keyOf, val = {}, put = (k, v) => ((val[k] = val[k] || []).push(v), ` ${tok(k)} `);
  let t = LANG.range ? LANG.range(String(s || '')) : String(s || ''), out = '', i = 0;
  if (!en) {
    for (const c of numChips(t, true)) { if (c.at < i) continue; const k = slotOf(c.ko), r = /^([^~]*시[^~]*)~([^~]+)$/.exec(c.ko); const lead = k === 'T' && (/^\D+/.exec(c.fo) || [''])[0]; out += t.slice(i, c.at) + (lead && LIMIT.test(lead) ? lead : '') + (r ? put('T', r[1]) + put('T', r[2]) : put(k === 'P' ? '%' : k, c.ko)); i = c.at + c.fo.length; }      // ‘de 7 a 10’처럼 한 덩어리인 때는 둘로
    t = out + t.slice(i);
    placeInit(); t = t.replace(placeRe, x => put('P', placeMap.get(deaccent(x.toLowerCase()))));
  }
  t = t.replace(/(?<![\p{L}\d])\d+(?:[.,]\d+)*(?![\p{L}\d])/gu, x => put('N', x));
  return { key: squash(keyer(t).replace(NEAR_SLOT, '').replace(NEAR_SLOT, '')), val, bare: Object.keys(val).length ? keyer(s) : '' };
}
// 사전의 꼴 하나 → 견줄 열쇠(만들 때 data.js 가 부른다). 빈칸 앞의 전치사와 ‘쯤’은 있어도 없어도 같게 본다
const NEAR_SLOT = /(?<![\p{L}\d])(?:um|am|im|den|dem|der|die|das|a las|a la|a|el|la|las|los|le|les|l'|the|at|on|in the|etwa|ungefahr|ungefähr|circa|ca|rund|unos|unas|environ|a peu pres|alle|dalle|all'|dall'|il|lo|gli|i|sulle|sui|verso le|jam|pukul|tanggal|sekitar|kira-kira|sebesar|seharga|about|around|approximately|roughly|su|votre|ihr|your) ?(?=xq[tmdgclnr])/gu;
const patKey = (x, en) => squash((en ? keyEn : keyOf)(String(x).replace(SLOT_RE, (m, a) => ` ${tok(a)} `)).replace(NEAR_SLOT, '').replace(NEAR_SLOT, ''));
// 사전의 줄: ‘우리말 #갈래 @상황,… ai soft<TAB>묻는 말인지<TAB>외국어 열쇠들<TAB>영어 열쇠들’. ai Claude 를 쓸 수 있으면 답 보기를 Claude 에게도 묻는다. soft 짧거나 뜻이 갈릴 수 있어 Claude 를 쓸 수 있으면 번역도 묻는다
let heard = null, heardEn = null, heardAt = 0, heardList = null;
function heardAdd(l) {
  const [head, q, fo, en] = l.split('\t'), at = (/@([\w,]+)/.exec(head) || [])[1], e = { ko: squash(head.replace(/\s[#@][\w,]+|\s(?:ai|soft)(?=\s|$)/g, '')), kind: (/#(\w+)/.exec(head) || ['', ''])[1], ai: /\sai(?:\s|$)/.test(head), soft: /\ssoft(?:\s|$)/.test(head), at: at ? at.split(',') : null }, x = { e, q: q === '1' };
  for (const [map, ks] of [[heard, fo], [heardEn, en]]) for (const k of ks.split(';')) if (k) { const a = map.get(k); if (a) a.push(x); else map.set(k, [x]); }
}
function heardAll(n = 1e9) { if (!heard) { heard = new Map(); heardEn = new Map(); heardList = D_HEARD.split('\n').filter(Boolean); } for (let k = 0; k < n && heardAt < heardList.length; k++) heardAdd(heardList[heardAt++]); }
// 미리 만들기: 한꺼번에 만들면 화면이 잠깐 멎으므로 나눠서(90-main.js 가 한가할 때 하나씩 부른다)
const phraseWarm = () => [...Array.from({ length: 6 }, () => () => heardAll(50)), () => sayPool()];
const fillKo = (ko, val) => { const n = {}; let bad = false; const s = ko.replace(/\{([TMDGCLNP%])(\d?)\}(?:\[([^\]]+)\])?/g, (m, k, d, j) => { const v = (val[k] || [])[d ? d - 1 : (n[k] = (n[k] || 0) + 1) - 1]; if (v === undefined) { bad = true; return ''; } const x = String(v); return j ? josa(x, j) : x; }); return bad ? '' : squash(s).replace(/(~\S+?)에 (열어요|닫아요|출발해요|도착해요)/g, '$1 $2'); };
// 사전에서 찾기. ask 물음인지(모르면 undefined)
function lookUp(map, k, val, sit, ask, sure) {
  const a = (map.get(k) || []).filter(x => !x.e.at || x.e.at.includes(sit) || x.e.at.includes(isHorse(sit) ? 'horses' : 'life'));
  if (!a.length) return null;
  const near = a.filter(x => x.e.at), pool = near.length ? near : a, hit = pool.find(x => ask === undefined || x.q === ask) || (sure && ask ? null : pool.find(x => !x.q || !sure));
  if (!hit) return null;
  const ko = fillKo(hit.e.ko, val);
  return ko ? { ko, kind: hit.e.kind, ai: hit.e.ai, soft: hit.e.soft, q: hit.q } : null;
}
const heardOf = k => { heardAll(); return heard.get(k) || []; };                                // 시험이 쓴다
// 부호 없이 온 글이 사전에 묻는 말로만 있으면 묻는 말이다: einfach oder hin und zurück → …? (05-text.js 의 cleanFo 가 부른다)
const askBook = s => { heardAll(); const { key, bare } = sayKey(s), a = key && heard.get(key) || bare && heard.get(bare); return !!a && a.every(x => x.q); };
function phraseOf(sentence, sit) {
  const s = String(sentence || '');
  if (/,\s*$/.test(s) || !hasFo(s) && !/\d/.test(s)) return null;                                   // 말하는 도중에 끊긴 토막
  heardAll();
  const { key, val, bare } = sayKey(s), end = Q_END.test(s) ? true : STOP_END.test(s) && !isAsk(s.replace(/[.!…]+["'”’»)]*\s*$/, '')) ? false : undefined;
  const known = knownKo(s), hit = (key && lookUp(heard, key, val, sit, end, end === false)) || (bare && lookUp(heard, bare, {}, sit, end, end === false)) || phraseLed(s, sit, end) || phraseCut(s, sit);
  if (known) return hit && hit.kind ? Object.assign(hit, { ko: known }) : { ko: known, kind: '', ai: true, soft: false };      // 혼자 연습하기의 말: 갈래를 알면 정해 둔 답 보기까지
  return hit;
}
// 앞에 붙은 인사·부르는 말·때를 떼면 사전에 있는 문장(LANG_LEAD: Guten Tag, … / Dann …)
function phraseLed(s, sit, end) {
  for (const [re, ko] of LANG_LEAD) { const m = re.exec(s); if (!m || m[0].length >= s.length) continue; const { key, val } = sayKey(s.slice(m[0].length)), hit = key && lookUp(heard, key, val, sit, end, end === false); if (hit) return Object.assign(hit, { ko: squash((typeof ko === 'function' ? ko(m) : ko) + ' ' + hit.ko) }); }
  return null;
}
// 쉼표로 이은 말(Lleva un retraso de 15 minutos, disculpen las molestias)은 토막이 모두 사전에 있을 때만 이어 붙인다. 토막은 두 낱말부터(Sí, … 는 앞에서 뗀다)
function phraseCut(s, sit) {
  const cuts = [...s.matchAll(/,\s+(?=\S+\s)/g)];
  if (cuts.length > 3) return null;
  for (const m of cuts) {
    const a = s.slice(0, m.index).trim(), b = s.slice(m.index + m[0].length); if (!/\p{L}\s+\S*\p{L}/u.test(a)) continue;
    const x = phraseOf(a, sit), y = x && phraseOf(b, sit); if (!y) continue;
    const last = y.kind && !(QUIET_KIND.includes(y.kind) && x.kind) ? y : x;
    return { ko: x.ko === y.ko ? x.ko : x.ko + ' ' + y.ko, kind: last.kind, ai: last.ai, soft: x.soft || y.soft, q: x.q || y.q };
  }
  return null;
}
// 번역기의 영어 → 사전의 우리말. 수는 외국어 쪽 칩에서 가져온다(영어의 수는 번역기가 바꾸었을 수 있다)
function phraseEn(en, fo, sit) {
  heardAll();
  const ss = String(en || '').split(/(?<=[.?!])\s+/).filter(x => /[a-z]/i.test(x)), chips = sayKey(fo).val, used = {}, out = [];
  if (!ss.length || ss.length > 4) return null;
  for (const s of ss) {
    const { key, val } = sayKey(s, true), end = /\?\s*$/.test(s) ? true : /[.!]\s*$/.test(s) ? false : undefined;
    let hit = lookUp(heardEn, key, val, sit, end, true);
    if (!hit && Object.keys(chips).length) hit = enSlots(s, chips, used, sit, end);
    if (!hit) return null;
    out.push(hit);
  }
  const last = [...out].reverse().find(h => h.kind) || out[out.length - 1];
  return { ko: out.map(h => h.ko).join(' '), kind: last.kind };
}
// 영어의 수·시각·돈 표현을 앞에서부터 외국어 쪽 칩으로 바꾸어 본다: The train leaves at 8:30 → {T}
const EN_SLOT = { M: /(?:€|\$|EUR )\s?\d[\d,.]*|\d[\d,.]*(?: (?:thousand|million))?\s?(?:euros?|dollars?|pesos?|cents?|francs?|€)/i, T: /\d{1,2}(?::\d\d)?\s?(?:o'clock|[ap]\.?\s?m\.?)|\d{1,2}:\d\d(?: hours)?|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?(?:,? \d{4})?|\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:january|february|march|april|may|june|july|august|september|october|november|december)(?:,? \d{4})?/i, D: /(?:\d+|an?|half an|one|two|three) (?:and a half )?(?:minutes?|hours?|days?|nights?|weeks?|months?|years?|seconds?)/i, G: /(?:room|platform|track|gate|car|carriage|coach|seat|line|bus|counter|terminal|lot|number|exit|door) (?:number )?\d+|\d+(?:st|nd|rd|th) (?:floor|class|race)|(?:first|second|third|fourth|fifth) (?:floor|class)/i, C: /\d+ (?:people|persons|adults|children|horses|mares|foals|tickets|bags|suitcases)/i, L: /\d[\d,.]*\s?(?:km|kilometers?|kilometres?|m|meters?|metres?|kg|kilos?|kilograms?|degrees|cm)/i, '%': /\d[\d,.]*\s?(?:%|percent)/i };
function enSlots(s, chips, used, sit, end) {
  let t = s; const val = {};
  for (const k in EN_SLOT) for (const v of (chips[k] || []).slice(used[k] || 0)) { const m = EN_SLOT[k].exec(t); if (!m) break; t = t.slice(0, m.index) + ` ${tok(k)} ` + t.slice(m.index + m[0].length); (val[k] = val[k] || []).push(v); }
  if (!Object.keys(val).length) return null;
  t = t.replace(/(?<![\p{L}\d])\d+(?:[.,]\d+)*(?![\p{L}\d])/gu, x => ((val.N = val.N || []).push(x), ` ${tok('N')} `));
  const hit = lookUp(heardEn, keyEn(t), val, sit, end, true);
  if (hit) for (const k in val) used[k] = (used[k] || 0) + val[k].length;
  return hit;
}
// 말 전체 → 문장이 모두 사전에 있을 때만 { ko 이은 우리말, kind 답할 문장(마지막 물음)의 갈래, ai, soft }
const QUIET_KIND = ['grateful', 'ok', 'hello', 'sorry', 'thanks', 'bye'];
function phrasesOf(fo, sit) {
  const ss = partsFo(fo), hits = [];
  if (!ss.length || ss.length > 8) return null;
  const whole = ss.length > 1 ? knownKo(fo) : '';                                                      // 혼자 연습하기의 말은 여러 문장이라도 통째로
  if (whole) { const h = phraseOf(ss[ss.length - 1], sit); return { ko: whole, kind: h ? h.kind : '', ai: !(h && h.kind), soft: false }; }
  for (const s of ss) { const h = phraseOf(s, sit); if (!h) return null; hits.push(Object.assign({ ask: h.q || isAsk(s) }, h)); }
  const back = [...hits].reverse(), last = back.find(h => h.ask && h.kind) || back.find(h => h.kind && !QUIET_KIND.includes(h.kind)) || back.find(h => h.kind) || hits[hits.length - 1];
  return { ko: hits.map(h => h.ko).filter((x, i, a) => x !== a[i - 1]).join(' '), kind: last.kind, ai: last.ai, soft: hits.some(h => h.soft) };
}
// 번역기의 영어를 견주는 꼴
const keyEn = s => squash(String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\b(?:sir|madam|ma'am|mister|miss|ladies and gentlemen|please|just|then|well|so|okay|ok|yes|now|here|there you go|excuse me|sorry|kindly|very|really|also|already)\b,?/g, ' ').replace(/\bdo you (?=(?:want|need|have|wish|like)\b)/g, 'you ').replace(/\b(?:would you like|you wish|do you want|you'd like|you would like)\b/g, 'you want').replace(/\b(?:can|could|may|might) (you|i|we)\b/g, 'can $1').replace(/\b(?:i'm|i am)\b/g, 'i be').replace(/\b(?:you're|you are|are you)\b/g, 'you be').replace(/\b(?:it's|it is|is it)\b/g, 'it be').replace(/\b(?:that's|that is|is that|this is|is this|that will be|that makes)\b/g, 'that be').replace(/\b(?:there's|there is|is there|there are|are there)\b/g, 'there be').replace(/\b(?:is|are|am|was|were)\b/g, 'be').replace(/\b(?:we've|we have|we have got|we've got)\b/g, 'we have').replace(/\b(?:you've|you have got|have you got|have you)\b/g, 'you have').replace(/\b(?:don't|do not|doesn't|does not|didn't)\b/g, 'not').replace(/\b(?:can't|cannot|can not)\b/g, 'can not').replace(/\bisn't|aren't\b/g, 'be not').replace(/\b(?:the|a|an|some|any|of|to|do|does|did|will|would|shall|got|get)\b/g, ' ').replace(/[^a-z0-9%€' ]+/g, ' ').replace(/(^|\s)'+|'+(?=\s|$)/g, ' '));
