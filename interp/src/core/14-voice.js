// ───────────────────────── 목소리 고르기: 기기 목소리 순위·구글 클라우드 목소리 ─────────────────────────
// 어느 나라 말의 목소리를 쓸지는 LANG.voice(): 앞에 적힌 말 표시부터(de-DE → de-AT …). 스페인어는 설정의 ‘어디 말로 할까요’를 따른다
const VOICE_NICE = /natural|neural|premium|enhanced|고품질|프리미엄|향상|verbessert|mejorad|améliorée?|migliorat|ditingkatkan/i;
const VOICE_FUN = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i;
const VOICE_MALE = /\bmale\b|남|männlich|masculin|\b(markus|martin|yannick|viktor|stefan|conrad|florian|killian|bernd|christoph|kasper|klaus|ralf|jorge|juan|diego|carlos|enrique|pablo|alvaro|álvaro|raul|raúl|arnau|dario|darío|elias|elías|nil|saul|saúl|teo|thomas|nicolas|daniel|paul|henri|claude|alain|jerome|jérôme|maurice|yves|remy|rémy|aurelien|aurélien|cosimo|giuseppe|luca|benigno|calimero|cataldo|gianni|lisandro|rinaldo|andika|ardi)\b/i;
const VOICE_FEMALE = /female|여성|weiblich|femenin|féminin|\b(anna|petra|helena|hedda|katja|amala|elke|gisela|klarissa|louisa|maja|tanja|seraphina|monica|mónica|marisol|paulina|angelica|angélica|soledad|francisca|laura|elvira|abril|estrella|irene|laia|lia|lía|triana|vera|ximena|dalia|sabina|audrey|aurelie|aurélie|marie|virginie|amelie|amélie|hortense|julie|denise|eloise|éloise|vivienne|brigitte|celeste|céleste|coralie|jacqueline|josephine|joséphine|yvette|alice|federica|elsa|isabella|fabiola|fiamma|imelda|irma|palmira|pierina|emma|damayanti|gadis|google)\b/i;
const langOf = v => String((v && v.lang) || '').replace('_', '-').toLowerCase();
function devVoiceScore(v) {
  const n = String((v && v.name) || ''), at = LANG.voice().map(x => x.toLowerCase()).indexOf(langOf(v));
  let s = at < 0 ? -40 : 40 - at * 12;                      // 고른 나라의 말이 먼저
  if (VOICE_NICE.test(n)) s += 60;
  if (/google/i.test(n)) s += 35;
  if (/siri/i.test(n)) s += 30;
  if (/microsoft/i.test(n) && !VOICE_NICE.test(n)) s -= 10;   // 옛 윈도 목소리
  if (/compact|espeak/i.test(n)) s -= 15;
  if (VOICE_FUN.test(n)) s -= 60;
  if (v && v.localService === false) s += 3;
  if (v && v.default) s += 1;
  return s;
}
const devVoiceGender = v => { const n = String((v && v.name) || ''); return VOICE_MALE.test(n) ? 'm' : VOICE_FEMALE.test(n) ? 'f' : ''; };
// 이 말의 목소리만, 좋은 것 먼저. 인터넷이 없을 때는 기기 안의 목소리만 쓴다(온라인 목소리는 소리가 나지 않는다)
const rankDevVoices = (vs, offline) => (vs || []).filter(v => langOf(v).split('-')[0] === LANG.id && !(offline && v.localService === false)).map((v, i) => ({ v, i, s: devVoiceScore(v) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.v);
const devVoiceLabel = n => String(n || '').replace(/^Microsoft\s+/i, '').replace(/\s+-\s+[^()]*(?:\((?:[^()]*)\))?$/i, '').replace(/\s*\([^)]*\)\s*$/, '').trim() || String(n || '');
// 구글 클라우드 목소리 이름: de-DE-Chirp3-HD-Kore · de-DE-Wavenet-A
const GC_TIERS = [['Chirp3-HD', 'HD', 100], ['Chirp-HD', 'HD', 95], ['Studio', 'Studio', 85], ['Neural2', 'Neural2', 80], ['Wavenet', 'WaveNet', 60], ['Standard', '표준', 30]];
const GC_PREF = ['Kore', 'Charon', 'Aoede', 'Puck', 'Leda', 'Fenrir', 'Zephyr', 'Orus'];
function gcVoiceInfo(v) {
  const name = String((v && v.name) || ''), t = GC_TIERS.find(x => name.includes('-' + x[0] + '-')) || ['', '기타', 10], short = name.slice(name.lastIndexOf('-') + 1), g = v && v.ssmlGender === 'FEMALE' ? 'f' : v && v.ssmlGender === 'MALE' ? 'm' : '', pi = GC_PREF.indexOf(short);
  return { id: name, label: t[1] === 'HD' ? short : `${t[1]} ${short}`, tier: t[1], g, q: t[2], pref: pi < 0 ? 99 : pi };
}
const rankGcVoices = vs => (vs || []).filter(v => String((v && v.name) || '').startsWith(LANG.gc() + '-')).map(gcVoiceInfo).sort((a, b) => b.q - a.q || a.pref - b.pref || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
