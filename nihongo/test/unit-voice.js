// 목소리 고르기 시험: node test/unit-voice.js
//  · 기기 목소리 순위(엣지 Natural·애플 고품질/프리미엄·크롬 Google·옛 윈도·장난 목소리), 성별, 보일 이름
//  · 자동으로 고르는 목소리 차례(좋은 것 가운데 남녀 엇갈림), 사람이 고른 차례, 목소리가 하나일 때 높낮이 바꾸기
//  · 구글 클라우드 목소리(HD·Neural2·WaveNet·표준) 순위·이름·성별, 말하는 사람 → 목소리
//  · 자막의 말하는 사람: （太郎）·【先生】·太郎：·.ass Name 칸, 소리 설명은 빼기, 예시 자막 A·B
const assert = require('assert');
const fs = require('fs'), path = require('path');
const L = require('./load.js')({ TextDecoder, Uint8Array });
let fails = 0, count = 0;
const t = (name, fn) => { count++; try { fn(); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message); } };
const J = x => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const eq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), m);
const V = (name, o = {}) => Object.assign({ name, lang: 'ja-JP', voiceURI: name, localService: true, default: false }, o);
const items = vs => L.rankDevVoices(vs).map(v => ({ id: v.voiceURI, g: L.devVoiceGender(v), q: L.devVoiceScore(v) }));

const EDGE = [V('Microsoft Ayumi - Japanese (Japan)'), V('Microsoft Haruka - Japanese (Japan)'), V('Microsoft Ichiro - Japanese (Japan)'),
  V('Microsoft Nanami Online (Natural) - Japanese (Japan)', { localService: false }), V('Microsoft Keita Online (Natural) - Japanese (Japan)', { localService: false }),
  V('Microsoft SunHi Online (Natural) - Korean (Korea)', { lang: 'ko-KR', localService: false })];
const IOS = [V('Kyoko'), V('Otoya'), V('Eddy (일본어(일본))'), V('O-ren (프리미엄)'), V('Kyoko (고품질)'), V('Yuna', { lang: 'ko-KR' })];
const CHROME = [V('Microsoft Haruka - Japanese (Japan)'), V('Google 日本語', { localService: false }), V('Google 한국의', { lang: 'ko-KR', localService: false })];

t('엣지: Natural 목소리가 맨 앞, 우리말 목소리는 빠짐, 이름 줄임', () => {
  const r = L.rankDevVoices(EDGE);
  eq(r.length, 5);
  eq(r.slice(0, 2).map(v => L.devVoiceLabel(v.name)), ['Nanami Online (Natural)', 'Keita Online (Natural)']);
  eq(L.devVoiceLabel('Microsoft Haruka - Japanese (Japan)'), 'Haruka');
  eq(L.devVoiceLabel('Eddy (일본어(일본))'), 'Eddy');
});
t('애플: 프리미엄·고품질 > 기본 > 장난 목소리', () => {
  const r = L.rankDevVoices(IOS).map(v => v.name);
  eq(r.length, 5);
  eq(r.slice(0, 2).sort(), ['Kyoko (고품질)', 'O-ren (프리미엄)']);
  eq(r[r.length - 1], 'Eddy (일본어(일본))');
});
t('크롬: Google 日本語 가 옛 윈도 목소리보다 앞', () => eq(L.rankDevVoices(CHROME).map(v => v.name), ['Google 日本語', 'Microsoft Haruka - Japanese (Japan)']));
t('성별: 이름으로 가늠(모르면 빈칸)', () => {
  eq(['Microsoft Nanami Online (Natural)', 'Microsoft Keita Online (Natural)', 'Google 日本語', 'Otoya', 'O-ren (프리미엄)', 'Japanese Male', 'Japanese Female', 'ja-JP-language'].map(n => L.devVoiceGender(V(n))), ['f', 'm', 'f', 'm', 'f', 'm', 'f', '']);
});
t('자동 차례: 좋은 목소리 가운데 남녀 엇갈려(나쁜 목소리는 섞지 않음)', () => {
  eq(L.castPick(items(EDGE), []).map(x => x.id), ['Microsoft Nanami Online (Natural) - Japanese (Japan)', 'Microsoft Keita Online (Natural) - Japanese (Japan)']);
  eq(L.castPick(items(CHROME), []).map(x => x.id), ['Google 日本語']);
  const ios = L.castPick(items(IOS), []).map(x => x.id);
  assert(!ios.includes('Eddy (일본어(일본))') && ios.length >= 2, JSON.stringify(ios));
  eq(L.castPick([], []), []);
});
t('사람이 고른 차례가 먼저(없는 목소리는 빼고, 다 없으면 자동)', () => {
  eq(L.castPick(items(EDGE), ['Microsoft Ichiro - Japanese (Japan)', 'gone', 'Microsoft Nanami Online (Natural) - Japanese (Japan)']).map(x => x.id), ['Microsoft Ichiro - Japanese (Japan)', 'Microsoft Nanami Online (Natural) - Japanese (Japan)']);
  eq(L.castPick(items(CHROME), ['gone']).map(x => x.id), ['Google 日本語']);
});
t('목소리가 하나면 낮게·높게 바꾼 둘을 더한다(둘 이상이면 그대로)', () => {
  const c = L.pitchCast(L.castPick(items(CHROME), []));
  eq(c.map(x => [x.id, x.pitch || 1, x.alt || '']), [['Google 日本語', 1, ''], ['Google 日本語@lo', 0.8, '낮게'], ['Google 日本語@hi', 1.2, '높게']]);
  eq(L.pitchCast(L.castPick(items(EDGE), [])).length, 2);
});
const GCV = ['Achernar:FEMALE', 'Charon:MALE', 'Kore:FEMALE', 'Puck:MALE', 'Aoede:FEMALE', 'Fenrir:MALE'].map(s => ({ name: 'ja-JP-Chirp3-HD-' + s.split(':')[0], ssmlGender: s.split(':')[1] }))
  .concat([{ name: 'ja-JP-Standard-A', ssmlGender: 'FEMALE' }, { name: 'ja-JP-Neural2-C', ssmlGender: 'MALE' }, { name: 'ja-JP-Wavenet-B', ssmlGender: 'FEMALE' }, { name: 'en-US-Chirp3-HD-Kore', ssmlGender: 'FEMALE' }]);
t('구글 목소리: HD > Neural2 > WaveNet > 표준, 이름·성별, 일본어만', () => {
  const r = L.rankGcVoices(GCV);
  eq(r.length, 9);
  eq(r.map(x => x.label), ['Kore', 'Charon', 'Aoede', 'Puck', 'Fenrir', 'Achernar', 'Neural2 C', 'WaveNet B', '표준 A']);
  eq(r.map(x => x.g).slice(0, 4), ['f', 'm', 'f', 'm']);
  eq(L.gcVoiceInfo({ name: 'ja-JP-Chirp3-HD-Kore', ssmlGender: 'FEMALE' }).tier, 'HD');
});
t('구글 목소리 자동 차례: Kore·Charon·Aoede·Puck', () => eq(L.castPick(L.rankGcVoices(GCV), []).map(x => x.label), ['Kore', 'Charon', 'Aoede', 'Puck']));
t('말하는 사람 → 목소리(처음 나온 차례대로, 목소리 수로 돌림)', () => {
  const m = new Map();
  eq(['A', 'B', 'A', 'C', 'B', 'C'].map(w => L.whoSlot(m, w, 2)), [0, 1, 0, 0, 1, 0]);
  eq(L.whoSlot(m, 'C', 3), 2);
});
t('화자 표시: （太郎）·(花子)·【先生】·太郎：, 소리 설명·화자 없는 줄은 빈칸', () => {
  const cases = { '（太郎）おはよう': '太郎', '(花子)うん': '花子', '【先生】静かに': '先生', '太郎：おはよう': '太郎', '<i>（太郎）</i>おはよう': '太郎', '（太郎）\nおはよう': '太郎',
    '（笑い声）': '', '（拍手）': '', '（足音）走る': '', '[音楽]': '', 'おはよう': '', 'えっ？ 何？': '' };
  for (const [k, v] of Object.entries(cases)) eq(L.speakerOf(k), v, k);
});
t('.srt: 화자 표시는 who 로, 대사에서는 빠진다', () => {
  const { cues } = L.parseSubText(L.decodeSubBytes(new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'ja.srt')))), 'ja.srt');
  eq([cues[0].who, cues[0].ja], ['太郎', 'おはよう！ 今日は早いね。']);
  eq(cues[1].who, '');
});
t('.ass: Name 칸이 말하는 사람', () => {
  const ass = '[Script Info]\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:03.00,Default,ハル,0,0,0,,おはよう、今日は早いね。\nDialogue: 0,0:00:04.00,0:00:06.00,Default,ソラ,0,0,0,,うん、試験があるんだ。\nDialogue: 0,0:00:07.00,0:00:09.00,Default,,0,0,0,,えっ、試験？ 何の試験？';
  eq(L.parseSubText(ass, 'a.ass').cues.map(c => c.who), ['ハル', 'ソラ', '']);
});
t('예시 자막: 두 사람(A·B)이 주고받는 대화', () => {
  const w = L.SAMPLE_SUB.cues.map(c => c[2]);
  eq(w.length, 12);
  assert(w.every(x => x === 'A' || x === 'B'));
  eq(w.slice(0, 4), ['A', 'B', 'A', 'B']);
});
console.log(fails ? `unit-voice: ${count}개 가운데 ${fails}개 실패` : `unit-voice: ${count}개 모두 통과`);
process.exit(fails ? 1 : 0);
