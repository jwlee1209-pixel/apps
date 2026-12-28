// ───────────────────────── 글 다듬기: 들린 일본어, 견주기, 도드라지게 ─────────────────────────
// 이 앞에 나란히 일본어의 00-kana·02-hangul·04-furi·12-voice·60-live·70-own 이 붙는다(build.js). 문장 끊기 jaCutter, 부호 붙이기 dotJa, 수 numJa 는 거기 것
const hasHangul = s => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(String(s || ''));
const hasJa = s => /[ぁ-ヺ㐀-䶿一-鿿々]/.test(String(s || ''));
const squash = s => String(s || '').replace(/\s+/g, ' ').trim();
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) : s; };
// 일본어 사이의 빈칸은 없앤다(영어 낱말 사이는 둔다)
const tightJa = s => squash(s).replace(/(?<=[ぁ-ヺー㐀-䶿一-鿿々、。？！])\s+|\s+(?=[ぁ-ヺー㐀-䶿一-鿿々、。？！])/g, '');
// 견주기용: 부호와 빈칸을 뺀다. 소수점은 둔다
const bareJa = s => String(s || '').normalize('NFKC').toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/(\d)\.(?=\d)/g, '$1点').replace(/[\s、。,.?!…·・:;"'“”‘’「」『』()〜~]/g, '');
// 두 글이 다른지(부호만 다르면 같은 것)
const jaDiffer = (a, b) => bareJa(a) !== bareJa(b);
// 말의 길이: 글자 수(부호는 빼고, 영어·숫자는 한 덩이를 하나로)
const sizeJa = s => unitsJa(s).filter(x => !/^[、。，．,.？！?!…・「」『』（）()〜]$/.test(x)).length;
// 상대가 묻는 말인지. ‘そうですか’는 맞장구다. 인식기는 부호를 주지 않으므로 말끝(…か)과, ‘お名前は’처럼 は·まで 로 끝난 짧은 말도 본다
const coreJa = s => String(s || '').replace(/[\s。．.!！…、]+$/, '');
const isAsk = ja => {
  const s = coreJa(ja), t = s.replace(/[？?]+$/, '');
  if (/^(?:[あへえ][ーっあえぇ、]*)?(?:そう|なるほど)(?:だった|なん|な)?(?:ん|の)?ですか[ねー]*$/.test(t)) return false;
  return /[？?]$/.test(s) || (ASK_JA.test(t) || /[いな]か$/.test(t)) && !/どうか$/.test(t) || /(?:でしたっけ|ですって)$/.test(t) || t.length <= 16 && /(?:は|まで|には)$/.test(t) && !/(?:こんにち|こんばん|今日|本日|(?:^|それ)で|^実)は$/.test(t);
};
// 들린 글(부호가 없을 수 있음)을 문장마다 나눈다
function sentencesJa(text) {
  const out = [], c = jaCutter(x => out.push(x.ja));
  c.final(tightJa(text), 0, true); c.flush();
  return out;
}
// 화면에 보일 글: 문장마다 부호를 넣는다. open 말하는 도중에 끊은 글이면 그대로
function cleanJa(text, open) {
  const s = tightJa(String(text || '').replace(/(^|[。？！\s])(はい|いいえ|ええ|すみません|あの|じゃあ|では)[ \u3000]+(?=[ぁ-ヺ\u4e00-\u9fff])/g, '$1$2、'));
  if (!s) return '';
  if (open || !hasJa(s)) return s;
  const t = sentencesJa(s).join('') || dotJa(s);
  if (!/、$/.test(t)) return t;
  return isAsk(t.replace(/^.*[。？！]/, '').replace(/、$/, '')) ? t.slice(0, -1) + '？' : /[てで]、$/.test(t) ? t.slice(0, -1) + '。' : t;      // お名前は → お名前は？ / 息を止めて → 息を止めて。
}
// 숫자·금액·시각은 통역에서 가장 틀리면 안 되는 것 → 화면에서 도드라지게. [{ t 글, n 숫자인지 }]
const NUM_KO = '(?:(?:시간|시|년)\\s?반(?!드|대|응|갑|복|환|납|나)|퍼센트|달러|유로|엔|원|만|천|억|시간|시|분|초|일|월|년|개월|주|박|명|분|개|마리|두|살|세마|세|번|호실|호차|호|층|마일|킬로미터|킬로그램|킬로|미터|센티미터|센티|펄롱|파운드|배|장|잔|알|승|패|착|위|대|건|곳|회|틀)';
const NUM_JP = '(?:パーセント|ドル|ユーロ|ウォン|円|万|億|千|時間|時|分|秒|日間|日|月|年|週間|週|[かカヶケヵ箇]月|泊|名様|名|人|頭|匹|歳馬|歳|才|回|番線|番目|番|号室|号車|号|階|枠|着|位|倍|割引|割|キロ|メートル|センチ|ミリ|ハロン|枚|個|本|杯|膳|錠|軒|件|台|勝|敗|半)';
const NUM_RE = new RegExp(`\\d[\\d,.:]*\\d(?:\\s?(?:%|${NUM_KO})|${NUM_JP})*|\\d(?:\\s?(?:%|${NUM_KO})|${NUM_JP})*`, 'g');
function numSegs(text) {
  const s = String(text || ''), out = [];
  let i = 0;
  for (const m of s.matchAll(NUM_RE)) {
    const gap = s.slice(i, m.index), last = out[out.length - 1];
    i = m.index + m[0].length;
    if ((gap === ' ' || !gap) && last && last.n && last.t.length + m[0].length < 16) { last.t += gap + m[0]; continue; }   // ‘3시 30분’은 한 덩어리로
    if (gap) out.push({ t: gap, n: false });
    out.push({ t: m[0], n: true });
  }
  if (i < s.length) out.push({ t: s.slice(i), n: false });
  return out;
}
// 읽는 소리(가나, 말마디마다 빈칸) → 한글 발음. 조사는 소리대로 적힌 것으로 본다(わ·え·お). 말마디 끝의 お 는 조사 を 이므로 앞의 오 소리와 늘여 붙이지 않는다(ばしょお 바쇼오)
const O_ROW = 'おこそとのほもよろごぞどぼぽょオコソトノホモヨロゴゾドボポョ';
const readWord = w => { const m = /^(.*?)([、。，．.？！?!]*)$/.exec(w); return kanaHangul(m[1].replace(/とおも/g, 'と+おも').replace(new RegExp(`(?<=.[${O_ROW}])お$`), '+お')) + (/[？?]/.test(m[2]) ? '?' : /[。．.！!]/.test(m[2]) ? '.' : m[2] ? ',' : ''); };
const readKo = yomi => squash(String(yomi || '').trim().split(/\s+/).filter(Boolean).map(readWord).join(' ')).replace(/\.$/, '');
// 긴 말은 문장에서 나눠 차례로 말하게 한다: 크롬의 온라인 목소리는 15초쯤 지나면 도중에 멎는다
function sayParts(text, max = 70) {
  const out = [], cut = x => x.match(new RegExp(`[^、]{1,${max}}、?`, 'g')) || [x];
  for (const s of (String(text).match(/[^。？！]+[。？！]*/g) || [String(text)]).flatMap(x => (x.length > max ? cut(x) : [x]))) { const last = out.length - 1; if (last >= 0 && out[last].length + s.length <= max) out[last] += s; else out.push(s); }
  return out.filter(x => x.trim());
}
