// ───────────────────────── 내용 묶기: 단원·낱말·문장 ─────────────────────────
// 예문이 없는 명사는 갈래별 틀로 예문을 만든다({N} 일본어, {K} 우리말 뜻)
const FRAMES = {
  사람: '{N}|に/{K}|를 · 会[あ]います/만납니다',
  장소: '{N}|に/{K}|에 · 行[い]きます/갑니다',
  위치: '銀行[ぎんこう]|は/은행|은 · 駅[えき]|の/역 · {N}|に/{K}|에 · あります/있습니다',
  음식: '{N}|を/{K}|를 · 食[た]べます/먹습니다',
  음료: '{N}|を/{K}|를 · 飲[の]みます/마십니다',
  물건: '{N}|を/{K}|를 · 買[か]います/삽니다',
  교통: '{N}|に/{K}|를 · 乗[の]ります/탑니다',
  자연: '{N}|が/{K}|를 · 好[す]きです/좋아합니다',
  몸: '{N}|が/{K}|가 · 痛[いた]いです/아픕니다',
};
const wordAlts = mean => mean.split(',').map(s => s.replace(/\([^)]*\)/g, '').trim()).filter(Boolean);
const UNITS = [], WORDS = [], WORD = {}, SENTS = [];
(() => {
  let u = null;
  const addSent = (s, unit, from, word) => { s.unit = unit; s.from = from; if (word) s.word = word; s.i = SENTS.length; SENTS.push(s); return s; };
  for (const raw of WORDS_SRC.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('//')) continue;
    if (line[0] === '#') {
      const m = line.match(/^#(\d+)\s+(.+)$/);
      const [title, gram, tip] = m[2].split(' | ').map(s => s.trim());
      u = { no: +m[1], i: UNITS.length, title, gram, tip, words: [], sents: [] };
      UNITS.push(u);
      continue;
    }
    if (line[0] === '=') { u.sents.push(addSent(parseSent(line.slice(1).trim()), u.i, 'unit')); continue; }
    // 칸은 ' |' 로 나눈다(빈칸 '| |' 도 한 칸). 예문 속 조사 '|' 는 앞에 빈칸이 없어 나뉘지 않는다
    const [ja, mean, hanja = '', kindRaw = '', ko = '', ex = '', note = ''] = line.split(' |').map(x => x.trim());
    let kind = 'n', cat = kindRaw, g = 0, nonvol = false;
    const vm = kindRaw.match(/^v([123])(n?)$/);
    if (vm) { kind = 'v'; g = +vm[1]; nonvol = !!vm[2]; cat = '동사'; }
    else if (kindRaw === 'i' || kindRaw === 'na') { kind = kindRaw; cat = '형용사'; }
    const alts = wordAlts(mean);
    const w = { id: furiText(ja), ja, kana: furiKana(ja), mean, head: alts[0], alts, hanja, kind, cat, g, nonvol, ko, note, unit: u.i };
    w.yomi = kanaHangul(w.kana, { verb: kind === 'v' });
    const exSrc = ex || (FRAMES[cat] ? FRAMES[cat].replace('{N}', ja).replace(/\{K\}/g, w.head) : '');
    w.ex = exSrc ? addSent(parseSent(exSrc), u.i, 'word', w.id) : null;
    u.words.push(w.id);
    WORDS.push(w);
    WORD[w.id] = w;
  }
})();
const unitOf = id => UNITS[WORD[id].unit];
// 조사 공부 예문도 문장으로(조사 연습에 쓴다)
for (const P of PARTICLES) P.sents = P.pts.map(([, src]) => parseSent(src));
