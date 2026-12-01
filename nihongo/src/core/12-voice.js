// ───────────────────────── 목소리 고르기: 기기 목소리 순위·구글 클라우드 목소리·말하는 사람 ─────────────────────────
// 기기 목소리는 이름으로 품질을 가늠한다: 신경망 목소리(Natural·Neural·Premium·Enhanced·고품질·프리미엄) > 구글 > 애플 기본
// > 옛 윈도 목소리 > 장난 목소리(Eddy·Grandma …). 여러 사람 목소리로 들려줄 때는 좋은 목소리 가운데 남녀를 엇갈려 고른다.
const VOICE_NICE = /natural|neural|premium|enhanced|プレミアム|拡張|高品質|고품질|프리미엄|향상/i;
const VOICE_FUN = /\b(eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;
const VOICE_FEMALE = /female|女性|여성|kyoko|o-?ren|nanami|haruka|ayumi|sayaka|mizuki|shiori|\baoi\b|mayu|google/i;
const VOICE_MALE = /\bmale\b|男性|남성|otoya|hattori|keita|ichiro|daichi|naoki|takumi/i;
const isJaVoice = v => /^ja([-_]|$)/i.test(String((v && v.lang) || ''));
function devVoiceScore(v) {
  const n = String((v && v.name) || '');
  let s = 0;
  if (VOICE_NICE.test(n)) s += 60;
  if (/google/i.test(n)) s += 35;
  if (/siri/i.test(n)) s += 30;
  if (/kyoko|o-?ren|otoya|hattori/i.test(n)) s += 20;
  if (/nanami|keita/i.test(n)) s += 10;
  if (/microsoft/i.test(n) && !VOICE_NICE.test(n)) s -= 10;   // 옛 윈도 목소리(Haruka·Ayumi·Ichiro·Sayaka)
  if (/compact|espeak/i.test(n)) s -= 15;
  if (VOICE_FUN.test(n)) s -= 50;
  if (v && v.localService === false) s += 3;                  // 인터넷으로 만드는 목소리가 대개 더 좋다
  if (v && v.default) s += 1;
  return s;
}
const devVoiceGender = v => { const n = String((v && v.name) || ''); return VOICE_MALE.test(n) ? 'm' : VOICE_FEMALE.test(n) ? 'f' : ''; };
// 일본어 목소리만, 좋은 것 먼저(같은 점수면 기기가 준 차례)
function rankDevVoices(vs) {
  return (vs || []).filter(isJaVoice).map((v, i) => ({ v, i, s: devVoiceScore(v) })).sort((a, b) => b.s - a.s || a.i - b.i).map(x => x.v);
}
// 화면에 보일 이름: 'Microsoft Nanami Online (Natural) - Japanese (Japan)' → 'Nanami Online (Natural)'
const devVoiceLabel = n => String(n || '').replace(/^Microsoft\s+/i, '').replace(/\s+-\s+(Japanese|日本語).*$/i, '').replace(/\s*[(（]\s*(日本語|Japanese|일본어)[^)）]*[)）]+\s*$/i, '').trim() || String(n || '');

// 구글 클라우드 목소리 이름: ja-JP-Chirp3-HD-Kore · ja-JP-Neural2-B · ja-JP-Wavenet-A · ja-JP-Standard-A
const GC_TIERS = [['Chirp3-HD', 'HD', 100], ['Chirp-HD', 'HD', 95], ['Neural2', 'Neural2', 80], ['Wavenet', 'WaveNet', 60], ['Standard', '표준', 30]];
const GC_PREF = ['Kore', 'Charon', 'Aoede', 'Puck', 'Leda', 'Fenrir', 'Zephyr', 'Orus'];
function gcVoiceInfo(v) {
  const name = String((v && v.name) || '');
  const t = GC_TIERS.find(x => name.includes('-' + x[0] + '-')) || ['', '기타', 10];
  const short = name.slice(name.lastIndexOf('-') + 1);
  const g = v && v.ssmlGender === 'FEMALE' ? 'f' : v && v.ssmlGender === 'MALE' ? 'm' : '';
  const pi = GC_PREF.indexOf(short);
  return { id: name, label: t[1] === 'HD' ? short : `${t[1]} ${short}`, tier: t[1], g, q: t[2], pref: pi < 0 ? 99 : pi };
}
// 좋은 갈래 먼저, 같은 갈래에서는 자주 쓰는 목소리 → 이름 차례
const rankGcVoices = vs => (vs || []).filter(v => /^ja-JP-/.test(String((v && v.name) || ''))).map(gcVoiceInfo)
  .sort((a, b) => b.q - a.q || a.pref - b.pref || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

// 쓸 목소리 차례. items 는 순위대로 [{ id, g(f·m), q(품질) }], chosen 은 사람이 고른 id 차례(비었으면 자동).
// 자동: 가장 좋은 것과 크게 차이 나지 않는 목소리 가운데 남녀를 엇갈려 max 개
function castPick(items, chosen, max = 4) {
  if (chosen && chosen.length) {
    const by = new Map(items.map(x => [x.id, x]));
    const out = chosen.map(id => by.get(id)).filter(Boolean);
    if (out.length) return out;
  }
  if (!items.length) return [];
  const top = items[0].q, good = items.filter(x => x.q >= top - 45 && x.q > -20);
  const out = [good[0] || items[0]];
  while (out.length < max) {
    const rest = good.filter(x => !out.includes(x));
    if (!rest.length) break;
    const g = out[out.length - 1].g, want = g === 'f' ? 'm' : g === 'm' ? 'f' : '';
    out.push((want && rest.find(x => x.g === want)) || rest[0]);
  }
  return out;
}
// 기기 목소리가 하나뿐일 때 여러 사람처럼: 같은 목소리를 낮게·높게
const pitchCast = c => (c.length === 1 ? [c[0], Object.assign({}, c[0], { id: c[0].id + '@lo', pitch: 0.8, alt: '낮게', g: '' }), Object.assign({}, c[0], { id: c[0].id + '@hi', pitch: 1.2, alt: '높게', g: '' })] : c);
// 말하는 사람마다 목소리 하나(처음 나온 차례대로)
function whoSlot(map, who, n) { if (!map.has(who)) map.set(who, map.size); return n ? map.get(who) % n : 0; }
