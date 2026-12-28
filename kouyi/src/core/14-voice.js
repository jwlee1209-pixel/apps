// ───────────────────────── 목소리 고르기: 기기 목소리 순위·구글 클라우드 목소리 ─────────────────────────
// 표준말(普通话)만 쓴다: 이름과 말 표시로 대만·홍콩(광둥말)·상하이말·사투리 목소리를 가려낸다
const VOICE_NICE = /natural|neural|premium|enhanced|优化|高品质|高质量|增强|고품질|프리미엄|향상/i;
const VOICE_FUN = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
const VOICE_FEMALE = /female|女|여성|tingting|ting-ting|婷婷|li-?mu|lili|莉莉|yue|月|xiaoxiao|xiaoyi|xiaochen|xiaohan|xiaomeng|xiaomo|xiaoqiu|xiaorui|xiaoshuang|xiaoyan|xiaoxuan|xiaoyou|xiaozhen|huihui|yaoyao|晓|慧慧|瑶瑶|google/i;
const VOICE_MALE = /\bmale\b|男|남성|kangkang|康康|yunxi|yunyang|yunjian|yunfeng|yunhao|yunxia|yunye|yunze|云|han\b|bobo/i;
const zhLang = v => String((v && v.lang) || '').replace('_', '-').toLowerCase();
const DIALECT = /liaoning|shaanxi|henan|shandong|sichuan|guangxi|台灣|台湾|taiwan|hong ?kong|香港|粤|cantonese|sin-?ji|善怡|mei-?jia|美佳|hiugaai|hiumaan|wanlung|hsiao|yunjhe|wuu|吴语/i;
const isZhVoice = v => { const l = zhLang(v); return /^(?:zh(?:-hans)?(?:-cn)?|cmn(?:-hans)?(?:-cn)?|zh-cn-.*)$/.test(l) && !DIALECT.test(String((v && v.name) || '')) && !/-(?:hk|tw|mo|liaoning|shaanxi|henan|shandong|sichuan|guangxi)/.test(l); };
function devVoiceScore(v) {
  const n = String((v && v.name) || '');
  let s = 0;
  if (VOICE_NICE.test(n)) s += 60;
  if (/google/i.test(n)) s += 35;
  if (/siri/i.test(n)) s += 30;
  if (/ting-?ting|婷婷|li-?mu|莉莉|lili|yue\b/i.test(n)) s += 20;
  if (/xiaoxiao|yunxi|yunyang|xiaoyi/i.test(n)) s += 10;
  if (/microsoft/i.test(n) && !VOICE_NICE.test(n)) s -= 10;   // 옛 윈도 목소리(Huihui·Yaoyao·Kangkang)
  if (/compact|espeak/i.test(n)) s -= 15;
  if (VOICE_FUN.test(n)) s -= 50;
  if (v && v.localService === false) s += 3;
  if (v && v.default) s += 1;
  return s;
}
const devVoiceGender = v => { const n = String((v && v.name) || ''); return VOICE_MALE.test(n) ? 'm' : VOICE_FEMALE.test(n) ? 'f' : ''; };
// 중국어(보통화) 목소리만, 좋은 것 먼저. 인터넷이 없을 때는 기기 안의 목소리만 쓴다(온라인 목소리는 소리가 나지 않는다)
const rankDevVoices = (vs, offline) => (vs || []).filter(v => isZhVoice(v) && !(offline && v.localService === false)).map((v, i) => ({ v, i, s: devVoiceScore(v) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.v);
const devVoiceLabel = n => String(n || '').replace(/^Microsoft\s+/i, '').replace(/\s+-\s+(Chinese|中文).*$/i, '').replace(/\s*[(（]\s*(中文|Chinese|중국어|普通话)[^)）]*[)）]+\s*$/i, '').trim() || String(n || '');
// 구글 클라우드 목소리 이름: cmn-CN-Chirp3-HD-Kore · cmn-CN-Wavenet-A · cmn-CN-Standard-A
const GC_TIERS = [['Chirp3-HD', 'HD', 100], ['Chirp-HD', 'HD', 95], ['Neural2', 'Neural2', 80], ['Wavenet', 'WaveNet', 60], ['Standard', '표준', 30]];
const GC_PREF = ['Kore', 'Charon', 'Aoede', 'Puck', 'Leda', 'Fenrir', 'Zephyr', 'Orus'];
function gcVoiceInfo(v) {
  const name = String((v && v.name) || ''), t = GC_TIERS.find(x => name.includes('-' + x[0] + '-')) || ['', '기타', 10], short = name.slice(name.lastIndexOf('-') + 1), g = v && v.ssmlGender === 'FEMALE' ? 'f' : v && v.ssmlGender === 'MALE' ? 'm' : '', pi = GC_PREF.indexOf(short);
  return { id: name, label: t[1] === 'HD' ? short : `${t[1]} ${short}`, tier: t[1], g, q: t[2], pref: pi < 0 ? 99 : pi };
}
const rankGcVoices = vs => (vs || []).filter(v => /^cmn-CN-/.test(String((v && v.name) || ''))).map(gcVoiceInfo).sort((a, b) => b.q - a.q || a.pref - b.pref || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
