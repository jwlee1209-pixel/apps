// ───────────────────────── 문장 표기 읽기 · 비교용 낱말 만들기 ─────────────────────────
// 표기: *강세*(낱말 일부도: a*gain*), 낱말_낱말 = 이어 말하기(‿), | = 쉬는 곳, ↗ ↘ = 억양(맨 끝이 끝 억양)
function parseMarkup(src) {
  const words = [];
  for (const raw of String(src || '').trim().split(/\s+/)) {
    if (!raw) continue;
    if (raw === '|') { if (words.length) words[words.length - 1].pause = true; continue; }
    if (raw === '↗' || raw === '↘') { if (words.length) words[words.length - 1].arrow = raw; continue; }
    const pieces = raw.split('_');
    pieces.forEach((p, k) => {
      const parts = [];
      p.split('*').forEach((s, i) => { if (s) parts.push({ s, st: i % 2 === 1 }); });
      if (!parts.length) return;
      words.push({ t: parts.map(x => x.s).join(''), parts, link: k < pieces.length - 1, pause: false, arrow: '' });
    });
  }
  // 이어 말하기 표시는 바로 다음 낱말이 있을 때만
  words.forEach((w, i) => { if (!words[i + 1]) w.link = false; });
  const text = words.map(w => w.t).join(' ');
  const last = words[words.length - 1];
  const end = last && last.arrow ? last.arrow : /\?\s*$/.test(text) ? '↗' : '↘';
  return { words, text, end, q: /\?\s*$/.test(text) };
}
// 표기 없이 그냥 쓴 문장(내 문장)
// 보통 글자로 쓴 문장(내 문장·교정 문장·말한 글) → 소리 악보 꼴(강세 표시 없이), 채점에도 쓴다
function plainSent(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).map(t => ({ t, parts: [{ s: t, st: false }], link: false, pause: false, arrow: '' }));
  return { words, text: words.map(w => w.t).join(' '), end: /\?\s*$/.test(text) ? '↗' : '↘', q: /\?\s*$/.test(text) };
}
function plainMarkup(text) { return String(text || '').replace(/[*_|↗↘]/g, ' ').replace(/\s+/g, ' ').trim(); }

// ── 숫자를 영어 낱말로 ──
const NUM1 = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const NUM10 = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function numWords(n) {
  n = Math.floor(Math.abs(+n || 0));
  if (n < 20) return NUM1[n];
  if (n < 100) return NUM10[Math.floor(n / 10)] + (n % 10 ? ' ' + NUM1[n % 10] : '');
  if (n < 1000) return NUM1[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + numWords(n % 100) : '');
  if (n < 1e6) return numWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + numWords(n % 1000) : '');
  if (n < 1e9) return numWords(Math.floor(n / 1e6)) + ' million' + (n % 1e6 ? ' ' + numWords(n % 1e6) : '');
  return String(n);
}
const ORD_IRR = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
function ordWords(n) {
  const w = numWords(n).split(' '), last = w.pop();
  w.push(ORD_IRR[last] || (/y$/.test(last) ? last.slice(0, -1) + 'ieth' : last + 'th'));
  return w.join(' ');
}
// 세 자리 수는 두 가지로 읽힌다(240 → two hundred forty / two forty)
function numReadings(n) {
  const out = [numWords(n)];
  if (n >= 100 && n < 1000 && n % 100 >= 10) out.push(NUM1[Math.floor(n / 100)] + ' ' + numWords(n % 100));
  if (n >= 1100 && n < 10000 && n % 100 !== 0 && Math.floor(n / 100) % 10 !== 0) out.push(numWords(Math.floor(n / 100)) + ' ' + (n % 100 < 10 ? 'oh ' + NUM1[n % 100] : numWords(n % 100)));
  return out;
}

// ── 줄임말·줄여 말하기·표기 차이 → 한 가지로 ──
const CONTR = {
  "i'm": 'i am', "you're": 'you are', "we're": 'we are', "they're": 'they are', "he's": 'he is', "she's": 'she is', "it's": 'it is',
  "that's": 'that is', "what's": 'what is', "where's": 'where is', "who's": 'who is', "how's": 'how is', "there's": 'there is', "here's": 'here is',
  "when's": 'when is', "let's": 'let us', "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have',
  "i'll": 'i will', "you'll": 'you will', "we'll": 'we will', "he'll": 'he will', "she'll": 'she will', "it'll": 'it will', "they'll": 'they will', "that'll": 'that will',
  "i'd": 'i would', "you'd": 'you would', "he'd": 'he would', "she'd": 'she would', "we'd": 'we would', "they'd": 'they would',
  "don't": 'do not', "doesn't": 'does not', "didn't": 'did not', "can't": 'can not', cannot: 'can not', "won't": 'will not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "haven't": 'have not', "hasn't": 'has not', "hadn't": 'had not',
  "wouldn't": 'would not', "couldn't": 'could not', "shouldn't": 'should not', "mustn't": 'must not', "y'all": 'you all', "ma'am": 'madam',
  gonna: 'going to', wanna: 'want to', gotta: 'got to', hafta: 'have to', kinda: 'kind of', sorta: 'sort of', lemme: 'let me', gimme: 'give me',
  dunno: 'do not know', whatcha: 'what are you', ya: 'you', "'cause": 'because', cuz: 'because', ok: 'okay', 'o.k.': 'okay', alright: 'all right',
  'mr.': 'mister', mr: 'mister', 'mrs.': 'missus', mrs: 'missus', 'ms.': 'miz', 'dr.': 'doctor', 'e-mail': 'email', 'e-mails': 'emails',
  'wi-fi': 'wifi', 'x-ray': 'xray', 'x-rays': 'xrays', 'a.m.': 'am', 'p.m.': 'pm', '&': 'and', 'vs.': 'versus',
};
// 소리가 같은 낱말(인식기가 어느 쪽으로 적어도 맞음)
const SAME_SOUND = [['to', 'too', 'two'], ['for', 'four', 'fore'], ['right', 'write', 'rite'], ['meet', 'meat'], ['see', 'sea'], ['hear', 'here'],
  ['by', 'buy', 'bye'], ['no', 'know'], ['week', 'weak'], ['new', 'knew'], ['won', 'one'], ['ate', 'eight'], ['i', 'eye'], ['would', 'wood'],
  ['hour', 'our'], ['weather', 'whether'], ['wait', 'weight'], ['sale', 'sail'], ['fare', 'fair'], ['break', 'brake'], ['peace', 'piece'],
  ['sun', 'son'], ['mail', 'male'], ['plane', 'plain'], ['there', 'their'], ['seen', 'scene'], ['through', 'threw'], ['hole', 'whole'],
  ['tail', 'tale'], ['wear', 'where'], ['which', 'witch'], ['dear', 'deer'], ['horse', 'hoarse'], ['bred', 'bread'], ['due', 'do', 'dew'],
  ['night', 'knight'], ['way', 'weigh'], ['rain', 'reign'], ['flu', 'flew'], ['cell', 'sell'], ['steal', 'steel'], ['heal', 'heel'],
  ['hi', 'high'], ['so', 'sew'], ['fourth', 'forth'], ['sight', 'site', 'cite'], ['role', 'roll'], ['made', 'maid'], ['pair', 'pear', 'pare'],
  ['blue', 'blew'], ['filly', 'philly'], ['wifi', 'wify']];
const SOUND_KEY = new Map();
SAME_SOUND.forEach((g, i) => g.forEach(w => SOUND_KEY.set(w, i)));
const sameSound = (a, b) => a === b || (SOUND_KEY.has(a) && SOUND_KEY.get(a) === SOUND_KEY.get(b));

// 숫자가 든 말 → 낱말(여러 읽기). 돌려주는 것: 읽기 목록(낱말 배열들)
function numberToken(tok) {
  let m;
  if ((m = /^\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(tok))) {
    const n = +m[1].replace(/,/g, ''), dollars = tok[0] === '$';
    const base = numReadings(n).map(r => r.split(' '));
    if (m[2]) base.forEach(r => r.push('point', ...m[2].split('').map(d => NUM1[+d])));
    if (dollars) base.forEach(r => r.push('dollars'));
    return base;
  }
  if ((m = /^(\d{1,2}):(\d{2})$/.exec(tok))) {
    const h = +m[1], mm = +m[2];
    if (mm === 0) return [[...numWords(h).split(' ')], [...numWords(h).split(' '), "o'clock"]];
    const tail = mm < 10 ? ['oh', NUM1[mm]] : numWords(mm).split(' ');
    return [[...numWords(h).split(' '), ...tail]];
  }
  if ((m = /^(\d+)(st|nd|rd|th)$/.exec(tok))) return [ordWords(+m[1]).split(' ')];
  if ((m = /^(\d+)%$/.exec(tok))) return numReadings(+m[1]).map(r => [...r.split(' '), 'percent']);
  return null;
}
// 글 → 비교용 낱말 목록의 여러 버전(숫자 읽기가 둘 이상이면). 최대 6가지
function normVariants(text) {
  let vs = [[]];
  const toks = String(text || '').toLowerCase().replace(/[‘’ʼ`´]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, ' ').split(/\s+/);
  for (let raw of toks) {
    raw = raw.replace(/^["(\[{]+/, '');
    const abbr = raw.replace(/[,!?;:"')\]}]+$/, '');
    raw = /^(mr|mrs|ms|dr|vs)\.$/.test(abbr) || /^(a\.m|p\.m|o\.k)\.?$/.test(abbr) ? abbr : raw.replace(/["')\]},;:!?.]+$/, '');
    if (!raw) continue;
    if (CONTR[raw]) raw = CONTR[raw];
    const out = [];
    for (const piece of raw.split(/\s+/)) {
      const num = numberToken(piece.replace(/,$/, ''));
      if (num) { out.push(num); continue; }
      for (let p of piece.replace(/(\d)-(\d)/g, '$1 $2').split(/[-/]+/)) {
        p = CONTR[p] || p;
        for (let q of p.split(/\s+/)) {
          q = q.replace(/^'+|'+$/g, '').replace(/'s$/, 's').replace(/'/g, '').replace(/[^a-z0-9]/g, '');
          if (!q) continue;
          const n2 = /^\d/.test(q) ? numberToken(q) : null;
          out.push(n2 || [[q]]);
        }
      }
    }
    for (const alts of out) {
      const next = [];
      for (const v of vs) for (const a of alts) { if (next.length < 6) next.push(v.concat(a)); }
      vs = next;
    }
  }
  return vs;
}
const normWords = text => normVariants(text)[0];
// 화면 낱말 하나 → 비교용 낱말들(I'm → i am, ten-minute → ten minute)
function wordTokens(t) { return normWords(t); }

// 음절 수(대강: 모음 묶음, 끝 묵음 e 빼기)
function syllables(word) {
  const w = String(word || '').toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const s = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  return Math.max(1, (s.match(/[aeiouy]+/g) || []).length);
}
const textSyllables = text => normWords(text).reduce((a, w) => a + syllables(w), 0);
