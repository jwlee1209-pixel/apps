// ───────────────────────── 상황: 어디에서 누구와 이야기하는지 ─────────────────────────
// 상황을 고르면 앱 번역기 다듬기(말 이야기인지), 예시 문구, 답 보기, 용어, 그리고 Claude 에게 알리는 자리가 함께 바뀐다
// en 은 Claude 에게 보내는 자리 설명(%c 는 LANG.where), tip 은 그 자리에서 조심할 것(답 보기를 만들 때만 보낸다). 연습 문장과 용어는 src/data/drills.txt·terms.txt
const SIT_GROUPS = [['life', '여행·생활'], ['horse', '경마·목장']];
const FARM_NOTE = '목장에서는 방역 때문에 신발을 갈아신거나 소독하라고 할 수 있어요. 한국에 돌아올 때는 목장에 다녀온 사실을 세관에 신고해 검역을 받고, 5일 동안은 가축을 만지지 마세요.';
const FARM_TIP = 'At a farm PARTNER may first ask about hygiene: disinfecting, changing shoes, whether ME visited another farm recently. Never guess those facts; give a yes and a no.';
const FACT_TIP = 'Never invent facts about ME; give common true-or-false answers so ME can pick.';
const SITS = [
  { id: 'daily', g: 'life', ko: '일상', sub: '인사와 가벼운 이야기', en: 'everyday small talk with a local person %c' },
  { id: 'air', g: 'life', ko: '공항·비행기', sub: '체크인, 보안 검색, 탑승, 기내, 짐', en: 'at an airport %c or on a plane: check-in, security, boarding, in the cabin, baggage claim or a cancelled flight' },
  { id: 'entry', g: 'life', ko: '입국심사', sub: '입국 심사관, 세관', en: 'at passport control or customs %c', tip: `The officer may ask about the purpose, the length of stay, the address, the return ticket, money and food or animal products. ${FACT_TIP}`, note: '사실대로 짧게 답하세요. 여권, 돌아가는 표, 숙소 예약을 바로 보여 줄 수 있게 준비하면 말이 막혀도 괜찮아요.' },
  { id: 'rail', g: 'life', ko: '기차·지하철', sub: '표, 갈아타기, 승강장, 버스', en: 'at a railway or metro station %c, on a train or a bus: tickets, validation, platforms, changes, delays, ticket inspection' },
  { id: 'taxi', g: 'life', ko: '택시·길', sub: '택시 타기, 길 묻기', en: 'taking a taxi or asking for directions on the street %c' },
  { id: 'car', g: 'life', ko: '렌터카·운전', sub: '차 빌리기, 주유, 고장', en: 'renting a car, driving, refuelling, parking, at a garage or stopped by the traffic police %c', tip: 'PARTNER may ask for the driving licence, the deposit, insurance and the return time. Never agree to extra insurance or costs for ME; offer to ask for details.', note: '기름을 넣을 때 경유와 휘발유를 꼭 확인하세요. 국제운전면허증과 한국 면허증을 함께 가지고 다니세요.' },
  { id: 'hotel', g: 'life', ko: '호텔', sub: '체크인, 아침 식사, 부탁, 체크아웃', en: 'at a hotel or guesthouse %c: check-in, tourist tax, breakfast, room problems, check-out' },
  { id: 'food', g: 'life', ko: '식당·카페', sub: '자리, 주문, 계산', en: 'at a restaurant, a cafe or a bakery %c', tip: 'If ME may have an allergy, never guess it.' },
  { id: 'shop', g: 'life', ko: '쇼핑·시장', sub: '고르기, 계산, 교환, 세금 환급', en: 'at a shop, a supermarket or a market %c: choosing, sizes, paying, returns, tax refund' },
  { id: 'sight', g: 'life', ko: '관광지', sub: '입장권, 예약, 사진', en: 'at a museum, a castle or a tourist sight %c: tickets, booking, guided tours, rules' },
  { id: 'health', g: 'life', ko: '병원·약국', sub: '접수, 증상, 약', en: 'at a doctor’s practice, a hospital or a pharmacy %c', tip: `Never guess symptoms, medicines or medical history. ${FACT_TIP}`, note: '숨쉬기 힘들거나 가슴이 아프거나 피가 멎지 않으면 통역보다 먼저 응급 전화를 거세요.', tel: '응급 112' },
  { id: 'help', g: 'life', ko: '긴급·분실', sub: '경찰, 분실, 사고, 도움 청하기', en: 'an emergency, a lost item, a theft or an accident %c: police, station or hotel staff, passers-by', tip: FACT_TIP, note: '유럽에서는 어디서나 112예요. 여권을 잃어버리면 경찰 신고서를 받아 한국 대사관에 연락하세요.', tel: '경찰·구급·소방 112 · 영사안전콜센터 +82-2-3210-0404' },
  { id: 'work', g: 'life', ko: '회의·식사 자리', sub: '인사, 회의, 약속, 식사', en: 'a business meeting, a company visit or a business dinner with partners %c', tip: 'Do not commit ME to prices, dates or contracts; offer to check and reply later.' },
  { id: 'stud', g: 'horse', ko: '종마장·씨수말', sub: '씨수말 보기, 교배료, 계약', en: 'at a stud farm %c: viewing stallions, stud fees, mating contracts', tip: FARM_TIP, note: FARM_NOTE },
  { id: 'mare', g: 'horse', ko: '씨암말·망아지', sub: '씨암말, 임신, 분만, 망아지', en: 'at a breeding farm %c: broodmares, pregnancy, foaling, foals, weaning', tip: FARM_TIP, note: FARM_NOTE },
  { id: 'sale', g: 'horse', ko: '경매장', sub: '말 보기, 상장 번호, 낙찰', en: 'at a Thoroughbred sale or auction %c: inspecting horses, lot numbers, bidding, buying', tip: 'Never bid or agree to a price for ME; offer to ask for details.' },
  { id: 'train', g: 'horse', ko: '육성·조교', sub: '순치, 조교, 기록', en: 'at a training farm or training track %c: breaking in, daily work, times, condition' },
  { id: 'track', g: 'horse', ko: '경마장·마방', sub: '출전, 기수, 결과', en: 'at a racecourse, a race meeting or a training stable %c' },
  { id: 'rehab', g: 'horse', ko: '재활·휴양', sub: '회복, 운동, 돌보기', en: 'at a rehabilitation or resting farm for racehorses %c: recovery, exercise, daily care', tip: FARM_TIP },
  { id: 'vet', g: 'horse', ko: '수의사·장제', sub: '진찰, 검사, 편자', en: 'with an equine vet or a farrier %c: lameness, X-rays, treatment, shoeing', tip: 'Never guess medical facts about the horse.' },
  { id: 'horse', g: 'horse', ko: '말 이야기', sub: '혈통, 산업, 승마', en: 'talking about horses, pedigrees, breeding or the horse industry %c with horse people' },
].map(s => Object.assign(s, { en: s.en.replace('%c', LANG.where), note: (LANG.notes || {})[s.id] || s.note, tel: (LANG.tel || {})[s.id] || s.tel }));      // 나라마다 다른 것은 00-lang.js 의 notes·tel 이 이긴다
const sitOf = id => SITS.find(s => s.id === id) || SITS[0];
const isHorse = id => sitOf(id).g === 'horse';
// ── 표(src/data/*.txt)에서 이 말의 칸만 뽑아 build 가 넣은 글: 줄마다 ‘우리말|외국어’, [상황] 이 나오면 그 상황의 것
const blocksOf = text => { const out = {}; let k = ''; for (const l of text.trim().split('\n')) { const m = /^\[([\w,]*)\]$/.exec(l.trim()); if (m) { k = m[1]; out[k] = out[k] || []; } else if (l.trim()) (out[k] = out[k] || []).push(l.split('|').map(x => x.trim())); } return out; };
// 용어: 그 상황의 것 + (말 자리면) 말 용어 + 내가 적은 용어. 내가 적은 것이 먼저이고, 같은 말은 한 번만
const TERMS = blocksOf(D_TERMS);
const termRows = k => (TERMS[k] || []).flatMap(([ko, fo]) => fo.split(/\s*[;/]\s*/).filter(Boolean).map(f => `${f}=${ko}`));
const HORSE_CORE = new Set((TERMS.core || []).flatMap(([, fo]) => fo.split(/\s*[;/]\s*/)).map(bareFo));
const pairsOf = t => String(t || '').split(/[\n,，]/).map(squash).filter(Boolean);
const bareTerm = x => bareFo(x.split('=')[0].replace(/\([^)]*\)/g, ''));
function termsOf(id, mine) {
  const s = sitOf(id), seen = new Set(), out = [], own = pairsOf(clip(mine, TERMS_MAX)), rows = [...own, ...termRows(s.id), ...(s.g === 'horse' ? termRows('horse') : [])];
  let n = 0;
  for (const x of rows) { const k = bareTerm(x); if (!k || seen.has(k)) continue; seen.add(k); if ((n += x.length + 2) > TERMS_MAX + 1500) break; out.push(x); }
  return out.join(', ');
}
// 자막에는 지금 글에 나온 용어만(말 자리의 자주 나오는 말은 늘)
function termsIn(terms, text, core) {
  const t = ' ' + bareFo(text) + ' ';
  return pairsOf(terms).filter(x => { const k = bareTerm(x); return t.includes(' ' + k) || core && HORSE_CORE.has(k); }).join(', ');
}
// 혼자 연습할 때 상대가 할 말: 줄마다 ‘우리말|외국어’
const DRILLS = blocksOf(D_DRILLS);
const drillOf = id => (DRILLS[sitOf(id).id] || DRILLS.daily).map(([ko, fo]) => ({ fo: LANG.neat(pickFo(fo)), ko }));
let knownMap = null;
const knownKo = fo => (knownMap || (knownMap = new Map(Object.values(DRILLS).flat().flatMap(([ko, f]) => allFo(f).map(x => [bareFo(digitsFo(x)), ko]))))).get(bareFo(digitsFo(fo))) || '';
