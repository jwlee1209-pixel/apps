// ───────────────────────── 실시간 자막: 들리는 일본어를 문장마다 끊기 ─────────────────────────
// 인식기는 말하는 동안 글을 늘려 가며 주고(가나를 한자로 바꾸며 앞쪽도 고친다), 말을 쉬면 굳혀서 준다.
// 일본어는 띄어쓰기도 문장 부호도 없이 온다. 그래서
//  ① 부호가 있으면 부호에서  ② です·ます 같은 공손한 끝말 뒤에서(が·ので·と… 가 이어지면 아직 문장 안)
//  ③ 말을 쉰 곳에서 — は·を·て처럼 덜 끝난 말이면 잠깐 붙들었다가 다음 말에 이어 붙인다
//  ④ 쉬지 않고 스무 자를 넘으면 …が、…ので、…て、…は、 같은 마디나 しかし·そして 앞에서 끊는다(우리말과 어순이 같아 마디째 옮겨도 이어진다)
// 글자를 빠뜨리거나 되풀이하지 않는 것이 먼저다(시험이 지킴)
const UNIT_JA = /[A-Za-z0-9]+(?:['’.,:\/+-][A-Za-z0-9]+)*%?|[^\s\u3000]/gu;
const LAT_A = /^[A-Za-z0-9]/, LAT_Z = /[A-Za-z0-9%]$/;
// 글 → 토막들(한 글자씩, 영어·숫자는 한 덩이). 일본어 사이의 빈칸은 버리고, 영어 낱말 사이에는 이을 때 다시 넣는다
const unitsJa = t => String(t || '').match(UNIT_JA) || [];
const joinUnits = xs => xs.reduce((s, x) => s + (s && LAT_A.test(x) && LAT_Z.test(s.slice(-1)) ? ' ' : '') + x, '');

// 공손한 끝말. ます 앞에는 い·え 줄 소리나 한자만 온다(だます·さます 가 아님), 励ます·覚ます… 는 기본형이라 뺀다
const POLITE_JA = /ませんでした|ましょう|ました|ません|ます|でしょう|だろう|でした|です|ください|下さい|こんにちは|こんばんは/g;
const STEM_JA = /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ㐀-䶿一-鿿々]/, NOT_MASU = /[励覚冷済悩澄騙醒増]/;
// 끝말 바로 뒤가 이러면 문장이 아직 이어진다
const GOES_ON = new RegExp('^(?:' + ['[、，,・]', 'が(?!ん)', 'け(?:ど|れど|ども)', 'から(?!くり)', 'の(?!ちほど|ぼせ)',
  'し(?!か[しも]|たが[いっ]|ばら|っか|ずか)', 'と(?!ころ[でが]|ても|にかく|り[わあ]|もかく|はい|うとう|くに|なり)', 'って', 'ら', 'り(?!ん)', 'れば',
  'よう(?!やく|こそ)', 'ゆえ', '故', '際', '時[にはのも点]', '場合', '通り', 'ため(?![しら])', '為(?!替)', 'まで', '上[でに]', 'うえ[でに]', 'ほか(?![のに])',
  'こと(?![しば])', 'もの(?![づすご])', 'わけ', '訳[でに]', 'など', 'なら(?![なぶび])', 'なんて', 'なり(?![まわたき])', 'に(?![んっぎゃほ])', 'を', 'へ(?![いえん])',
  'でしょう', 'ませ', 'まし', 'ぐ', '方[がはにのもで々]', '中(?:で(?!も)|に(?!は))', 'か(?:どうか|否か|もしれ|のよう)', 'だけ', 'のみ', 'ばかり', 'くらい', 'ぐらい', 'ほど(?!な)'].join('|') + ')');
// 이 말들의 앞머리만 보일 때는 더 들어 보고 정한다
const WATCH_JA = ('から けど けれど けども しかし しかも したがって したがい しばらく しっかり しずか ところで ところが とても とにかく とりわけ ともかく とはいえ とうとう って れば ようやく ようこそ ゆえ 時に 時点 為替 場合 通り ために ためし ためら まで 上で うえで ほかの '
  + 'ことし ことば ものづくり ものすごい ものごと わけ など ならな ならぶ なんて なりま なりた でしょう ませ まし がん のちほど 方が 方々 中で かどうか か否か かもしれ かのよう よって より よく よい よる よほど よこ よろ かつて かなり かねて かえって かわ かく だけ のみ ばかり くらい ぐらい ほどな 中でも 中には とくに となり とりあ とりわ にん にっ にほ にぎ へい りん 訳で ませんでした').split(' ');
const LAST_JA = /^(?:よ(?![りうくっるほころつさ]|い(?![っろまつくか]))(?:ね(?:え(?!ー))?)?|ね(?:え(?!ー))?|か(?![つわくえんぼづず]|なり|なう|ねて)(?:ね|な)?|な[あぁー]|わ[ねよ]|っけ)[ぁぇー]*/;
// ‘…はですね’처럼 숨을 고르는 ですね 는 끝이 아니다
const ASIDE_JA = /(?:[はがをにでともてば]|たら|なら|それから|だから|ですから|まず|あの|その|えっと|えーと|まあ|つまり|実は|けど|ので|のに|際|場合)$/, ASIDE_NOT = /(?:こと|ひと|もと|ほど)$/;
const DE_SU = /^(?:ご[くい]|べて|ぐ(?!らい)|でに|っきり|っかり|っごく|ばらし|みやか|る)/;   // …で + すごく·すべて·すぐに
const soonJa = r => !r || r.length < 6 && WATCH_JA.some(x => x.length > r.length && x.startsWith(r));

// 끝말 w(글 s 의 i 자리)로 문장이 끝나면 끝나는 자리, 아니거나 아직 모르면 0
function closeJa(s, i, w, more) {
  const c = s[i - 1] || '';
  if (w[0] === 'ま' && c && (!STEM_JA.test(c) || NOT_MASU.test(c))) return 0;
  let b = i + w.length, r = s.slice(b);
  if (more && soonJa(r) || GOES_ON.test(r) || /さい$/.test(w) && /^ます/.test(r) || w === 'です' && DE_SU.test(r)) return 0;
  const p = (LAST_JA.exec(r) || [''])[0];
  if (p) {
    const pre = s.slice(Math.max(0, i - 6), i);
    if (w === 'です' && p[0] === 'ね' && ASIDE_JA.test(pre) && !ASIDE_NOT.test(pre)) return 0;
    b += p.length; r = s.slice(b);
    if (more && soonJa(r) || GOES_ON.test(r)) return 0;
  }
  const q = /^[。．？！?!]+["'”’」』）)]*/.exec(r);
  return b + (q ? q[0].length : 0);
}
// 토막들을 한 줄로 이어 본 글과, 글자 자리 → 토막 번호(토막 가운데면 -1)
function viewJa(N) {
  const at = [];
  N.forEach((n, i) => { for (let k = 0; k < n.length; k++) at.push(k ? -1 : i); });
  at.push(N.length);
  return { s: N.join(''), at };
}
// 첫 문장이 끝나는 곳(토막 수). 없거나 아직 모르면 0. more 뒤에 말이 더 올 수 있는지
function endJa(N, limit, more) {
  const { s, at } = viewJa(N), hits = [], adv = [];
  for (const m of s.matchAll(/[。．？！?!]+["'”’」』）)]*/g)) hits.push(m.index + m[0].length);
  for (const m of s.matchAll(/(?:ます){2,}/g)) adv.push(m.index + m[0].length - 4);   // ますます(점점 더)
  for (const m of s.matchAll(POLITE_JA)) {
    if (adv.some(a => m.index >= a && m.index < a + 4)) continue;
    const b = closeJa(s, m.index, m[0], more);
    if (b) hits.push(b);
  }
  for (const b of hits.sort((x, y) => x - y)) { const k = at[b]; if (k >= 2 && k <= limit && (k < N.length || !more)) return k; }
  return 0;
}
// 말이 덜 끝나 보이는 정도 0~2
const YES_JA = /^(?:はい|いいえ|いえ|ええ|うん|なるほど|もちろん|そう(?:ですね?)?)$/;
const OPEN_JA = /(?:[、，,・のをにへとがはもやでてばなおごし]|から|まで|より|ので|のに|けど|けれど|けれども|ため|ながら|という|といった|による|における|に対する|に関する|ような|この|その|あの|そして|しかし|また|さらに|つまり|例えば|たとえば|および|及び|または|あるいは|まず|一方|さて|えー|えーと|えっと|あのー|約|第|計|毎)$/;
function openJa(N) {
  const s = N.join(''), n = N.length;
  if (/[。．？！?!]["'”’」』）)]*$/.test(s) || YES_JA.test(s) || n && endJa(N, n, false) === n) return 0;
  if (OPEN_JA.test(s) && !/(?:こと|もの|ひと|あと|ところ)$/.test(s)) return 2;
  return n >= 8 && /[たるいうくすつむぶぐぬだんねよか]$/.test(s) ? 0 : 1;
}

// ── 쉬지 않고 이어지는 말에서 끊을 자리 ── l 앞말의 끝, r 뒷말의 머리
const CONJ_JA = /^(?:しかし|しかも|ところが|ところで(?![すしはもの])|さらに|そして|それから|それでは|それでも|そこで|そのため|その後|その結果|このため|このほか|これに対し|これにより|これを受けて|したがって|従って|つまり|すなわち|要するに|例えば|たとえば|一方(?!で)|なお(?![さるすもし])|さて|次に|続いて|ちなみに|なぜなら|というのも|ただし|もちろん|実は|特に|最後に|最初に|加えて|あわせて|同時に|こうした中)/;
const CONJ2_JA = /^(?:また(?![はがぐたいれ])|では(?![なあ])|まず(?![いしさ])|だから|ですから|だが|だけど|でも(?![なあ])|ただ(?![いくちのきけ]))/;   // 앞말이 풀이말로 끝났을 때만(日本では·子供でも)
const HEAD_JA = /^(?:この|その|あの|これ|それ|あれ|ここ|そこ|こう|そう|どの|どう|どれ|さらに|また|まず|すべ|すで|およそ|おおよ|あらゆ|いわゆ|さまざ|かなり|とても|もっと|ほとん|わが|わた|みな|みん|たくさ|できる|なか|いま(?![すしせ])|きょう|あす|きのう|ことし|お[客話願]|ご[ざ覧紹])/;
const WORD_HEAD = /^[㐀-䶿一-鿿ァ-ヺa-z0-9]/, NOT_HEAD = /^(?:来[るたてま]|行[くきっ]|頂|下さ|参り|欲し|居|頃|方|時|際|中|上|内|間|的|性|者|等|化|以|達|後)/;
const CLAUSE_JA = [
  [/(?:です|ます|ました|でした|ません|でしょう|だろう)(?:が|けれども|けれど|けども|けど|ので|から|し|のに)$/, 60],
  [/(?:けれども|けれど|けども|けど|[たるい]ものの|まして|でして|ながら|ており|つつ|一方で|ため|ために|ので|のに|場合|場合は|場合に|場合には|た結果|ますと|ですと|ましたら|でしたら)$/, 44],
  [/(?:として|については?|に対して?は?|によって|により|によると|に関して|を受けて|をめぐり|をめぐって|において|にあたり|に向けて|とともに|に伴い|に伴って)$/, 34],
  [/[たるいうくすつむぶぐぬだ]が$/, 30],
  [/(?:[いきしちにびみりっえけせてねべめれげ]て|[いん]で|[れせけねめべえ]ば|たら|なら)$/, 28],
  [/[をがはにでとも](?:[^をがはにでとも、]{0,5}[㐀-䶿一-鿿])(?:が[りげ]|ま?え|[めべ]|さ?れ|られ)$|[をがにで][^をがはにでとも、]{0,4}(?:行い|伴い|示し|目指し|果たし|出し|残し|し|なり|あり|おり|続け|受け|設け|向け|開き|続き|除き|基づき|招き|いただき|通じ|合わせ|はじめ)$/, 26],   // …を固め、…が広がり、…を踏まえ、
  [/(?:には|では|とは|からは|までは|は)$/, 18],
  [/(?:から|まで|より|[がをにでとも])$/, 12],
];
function seamOfJa(l, r) {
  const conj = CONJ_JA.test(r), conj2 = CONJ2_JA.test(r), z = l.slice(-1);
  const plain = conj ? /[ただるいうくすつぬむぶぐん]$/.test(l) && !/(?:また|まだ|ただ)$/.test(l) : /(?:[^まな]た|[^まん]だ|る|[なたし]い)$/.test(l);
  if (!(conj || conj2 && plain || HEAD_JA.test(r) || WORD_HEAD.test(r) && !NOT_HEAD.test(r))) return 0;
  let v = 0;
  for (const [re, x] of CLAUSE_JA) if (re.test(l)) { v = x; break; }
  if (plain && (conj || conj2)) v = Math.max(v, 54);
  else if (conj && /[㐀-䶿一-鿿ァ-ヺー0-9a-z%]/.test(z) && !/^(?:そして|さらに|特に|例えば|たとえば|もちろん|加えて)/.test(r)) v = Math.max(v, 44);   // …と発表 / 一方…
  return v;
}
// lo~hi 가운데 need 를 넘는 가장 그럴듯한 곳(앞토막의 토막 수). 없으면 0
function seamJa(N, lo, hi, need) {
  const { s, at } = viewJa(N), off = [], mid = 20;   // mid 자막 한 줄로 알맞은 길이
  at.forEach((u, c) => { if (u >= 0) off[u] = c; });
  let best = 0, top = -1e9;
  for (let k = lo; k <= hi; k++) {
    const v = seamOfJa(s.slice(Math.max(0, off[k] - 12), off[k]), s.slice(off[k], off[k] + 8));
    if (v >= need && v - Math.abs(k - mid) * 0.6 > top) { top = v - Math.abs(k - mid) * 0.6; best = k; }
  }
  if (!best && need <= 1) {   // 끝내 마땅한 데가 없으면 가나에서 한자로 넘어가는 곳
    for (let k = Math.min(hi, 44); k >= lo; k--) if (/[ぁ-ゖ]$/.test(N[k - 1]) && WORD_HEAD.test(N[k])) return k;
    return hi >= lo ? hi : 0;
  }
  return best;
}

// k 에서 끊으면 앞이 다 된 문장인지(…が上がっている / しかし…)
function shutJa(N, k) {
  const r = N.slice(k, k + 8).join(''), l = N.slice(Math.max(0, k - 12), k);
  return (CONJ_JA.test(r) || CONJ2_JA.test(r)) && !CLAUSE_JA.slice(0, 3).some(([re]) => re.test(l.join(''))) && openJa(l) < 2;
}

// 이미 내보낸 토막 a 의 끝이 지금 글 b 의 어디쯤인가. 인식기가 앞을 고쳐 글자 수가 달라졌을 수 있으므로 가장 덜 어긋나는 곳을 찾는다
// → { u b 에서 a 에 드는 토막 수, left b 가 더 짧아 아직 안 보이는 a 의 토막 수, bad 어긋난 수 }
function alignHead(a, b, W = 16) {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;   // 거의 늘 여기서 끝난다
  const n = a.length - p, m = b.length - p, INF = 1e6;
  if (!n) return { u: p, left: 0, bad: 0 };
  if (!m) return { u: p, left: n, bad: 0 };
  let row = Array.from({ length: m + 1 }, (_, j) => (j <= W ? j : INF)), cutI = 0, cutBad = row[m];
  for (let i = 1; i <= n; i++) {
    const up = row;
    row = new Array(m + 1).fill(INF);
    if (i <= W) row[0] = i;
    for (let j = Math.max(1, i - W); j <= Math.min(m, i + W); j++) row[j] = Math.min(up[j - 1] + (a[p + i - 1] === b[p + j - 1] ? 0 : 1), up[j] + 1, row[j - 1] + 1);
    if (row[m] <= cutBad) { cutBad = row[m]; cutI = i; }
  }
  let u = m, bad = INF;
  for (let j = 0; j <= m; j++) { const v = row[j] + Math.abs(j - n) * 0.01; if (v < bad) { bad = v; u = j; } }
  if (u > 0 && b[p + u - 1] !== a[a.length - 1] && row[u - 1] <= row[u]) u--;   // 끝 글자가 다르면 바뀐 것이 아니라 새 말로 본다(빠뜨리는 것보다 낫다)
  return cutI < n && cutBad < Math.floor(bad) ? { u: p + m, left: n - cutI, bad: cutBad } : { u: p + u, left: 0, bad: Math.floor(bad) };
}

// ── 화면에 놓을 글: 머리의 군소리(えー·えっと·あのー)를 떼고 끝에 부호를 붙인다
const HUM_JA = /^(?:(?:え[ーっ]+と|えっと|えー+|あのー+|あのう|うー+ん*|んー+|まー+|[、，,。・])[、，,]?)+/;
const dropHum = t => String(t).replace(HUM_JA, '');
const ASK_JA = /(?:[すんたう]か|のか|かな|かね|かしら)[なねー]*$/;
// open 문장 도중에 끊었는지, run 쉬지 않고 이어지는 말을 마디에서 끊었는지
function dotJa(t, open, run) {
  if (/[。．？！?!、…」』]$/.test(t)) return t;
  if (run) return t + '、';
  if (open) return t + (/(?:[がてでしばとにはもをへり]|から|ので|けど|けれど|けれども|ため|たら|なら)$/.test(t) ? '、' : '…');
  return t + (ASK_JA.test(t) && !/どうか$/.test(t) ? '？' : '。');
}

// 쉬지 않고 이어질 때 얼마나 뚜렷한 마디에서 끊을지(길어질수록 너그럽게). 문장이 끝나기를 기다리면 뉴스를 못 따라간다: 60자 문장은 읽는 데만 10초가 걸린다
const needJa = n => (n >= 62 ? 1 : n >= 40 ? 12 : n >= 30 ? 18 : n >= 20 ? 28 : 44);
// 앱 안 인식기는 말을 쉴 때마다 곧바로 굳은 글을 주므로 조금 더 기다린다(…歩いて / 渡りました 처럼 끝말만 남는 일을 줄인다. 번역도 길게 이어진 쪽이 낫다)
const needOwn = n => (n >= 70 ? 1 : n >= 54 ? 12 : n >= 44 ? 18 : n >= 34 ? 28 : 44);
const FIRM_JA = 500;   // 이만큼 바뀌지 않은 글자는 굳은 것으로 본다(ms)
// onLine({ ja 문장, open 도중에 끊었는지, t0 첫 글자가 들린 때, t1 마지막 글자가 들린 때 })
// tm 글자마다 들린 때(아는 인식기에서만. 없으면 글이 온 때로 친다)
function jaCutter(onLine, need = needJa) {
  let carry = [], cur = [];                 // 굳었지만 아직 내보내지 않은 토막, 지금 바뀌는 중인 말 — { x 글자, n 견줄 꼴, at 마지막으로 바뀐 때, t0 처음 들린 때 }
  let sent = [], guess = false;             // 지금 말에서 이미 내보낸 토막(견줄 꼴), 다음 말 앞머리에 되풀이될지 모르는 것인지
  let last = 0, mid = false, held = false;  // 글이 마지막으로 바뀐 때, 말하는 도중에 인식기가 끊겼는지, 말을 쉰 뒤 붙들고 있는지
  const ns = U => U.map(u => u.n);
  const make = (t, now, tm) => { let p = 0; return unitsJa(t).map((x, i) => { const n = x.toLowerCase(), o = cur[i], u = { x, n, at: o && o.n === n ? o.at : now, t0: o ? o.t0 : now }; if (tm) { p = t.indexOf(x, p); u.t0 = tm[p]; p += x.length; u.t1 = tm[p - 1]; } return u; }); };
  // 이 말(w)의 앞머리에서 이미 내보낸 것. 앞말의 나머지가 되풀이될 줄 알았는데(guess) 다른 말이면 없던 것으로 한다
  const headOf = w => {
    if (!sent.length || !w.length) return { u: 0, left: 0 };
    const r = alignHead(sent, ns(w));
    if (guess && r.bad * 2 > Math.min(sent.length, w.length)) { sent = []; guess = false; return { u: 0, left: 0 }; }
    return r;
  };
  const doneIn = w => headOf(w).u;
  const pend = () => [...carry, ...cur.slice(doneIn(cur))];
  const take = (k, open, run) => {
    const u = doneIn(cur), out = [...carry, ...cur.slice(u)].slice(0, k), c = k - carry.length;
    if (c > 0) { sent = ns(cur.slice(0, u + c)); guess = false; }
    carry = carry.slice(k);
    if (!carry.length) mid = held = false;
    const t = dropHum(joinUnits(out.map(x => x.x)));
    if (/[ぁ-ヺ㐀-䶿一-鿿々A-Za-z0-9]/.test(t)) onLine({ ja: dotJa(t, open, run), open: !!open, t0: out[0].t0, t1: Math.max(...out.map(x => (x.t1 === undefined ? x.at : x.t1))) });
  };
  const seam = (N, k) => { const done = shutJa(N, k); take(k, !done, !done); };
  // 굳은 글에서 내보낼 것을 내보낸다. rested 말을 쉰 곳인지
  const settle = rested => {
    for (let k; (k = endJa(ns(carry), carry.length, !rested));) take(k, false);
    for (let k; carry.length > 30 && (k = seamJa(ns(carry), 11, carry.length - 5, need(carry.length)));) seam(ns(carry), k);
    if (!carry.length || !rested) return;
    if (!openJa(ns(carry))) take(carry.length, false); else held = true;
  };
  const close = rested => { carry.push(...cur.slice(doneIn(cur))); cur = []; sent = []; guess = false; settle(rested); };
  // 쉬지 않고 이어지는 말: 앞쪽이 굳었으면 끊는다
  const grow = now => {
    for (;;) {
      const u = doneIn(cur), all = [...carry, ...cur.slice(u)], n = all.length, N = ns(all);
      let firm = carry.length, k;
      for (let i = u; i < cur.length && now - cur[i].at >= FIRM_JA; i++) firm++;
      if ((k = endJa(N, firm, true)) && (k < firm || n > k + 4)) { take(k, false); continue; }   // 바로 뒤 글자도 굳었거나 말이 더 이어졌을 때
      if (held && carry.length && firm > carry.length + 1 && CONJ_JA.test(N.slice(carry.length, carry.length + 6).join('')) && openJa(N.slice(0, carry.length)) < 2) { take(carry.length, false); continue; }   // …150円台(쉼) 続いて…
      if (n < 60 && endJa(N, n, true)) return;      // 문장 끝이 벌써 보이면 마디에서 끊지 않고 그 끝이 굳기를 기다린다
      if (n < 14 || !(k = seamJa(N, 11, Math.min(firm, n - 3), need(n)))) return;
      seam(N, k);
    }
  };
  return {
    // 아직 바뀌는 글(지금 말 전체)
    live(text, now, tm) {
      let w = make(text, now, tm);
      if (!w.length) return;   // 잠깐 비는 것은 넘긴다(곧 굳은 글이 온다)
      if (cur.length - sent.length > 4 && w.length <= 3 && now - last > 500 && w[0].n !== cur[0].n) { close(true); w = make(text, now, tm); }   // 굳히지 않고 새 말로 넘어간 인식기
      if (w.length !== cur.length || w.some((x, i) => x.n !== cur[i].n)) last = now;
      cur = w;
      grow(now);
    },
    // 굳은 글. rested 말을 쉰 곳에서 굳었는지
    final(text, now, rested = true, tm) {
      const w = make(text, now, tm);
      if (!w.length) return;
      if (w.length !== cur.length || w.some((x, i) => x.n !== cur[i].n)) last = now;
      const r = headOf(w);
      if (r.left) { sent = sent.slice(-r.left); guess = true; } else { sent = []; guess = false; }   // 이미 내보낸 것보다 짧게 굳었으면 나머지는 다음 말로 다시 온다
      carry.push(...w.slice(r.u));
      cur = []; mid = false;
      settle(rested);
    },
    // 지금 바뀌던 말은 잡음이었다
    drop() { cur = []; sent = []; guess = false; },
    // 인식기가 끝났다(다시 켜는 사이). rested 가 없으면 방금까지 글이 바뀌고 있었는지로 본다
    end(now, rested) {
      const r = rested === undefined ? now - last >= 700 : rested;
      close(r);
      mid = !r && carry.length > 0;
    },
    // 때때로 부른다: 말이 멈췄는데 굳은 글이 오지 않거나, 이어질 줄 알았던 말이 오지 않으면 그대로 내보낸다
    tick(now) {
      const all = pend();
      if (!all.length) return false;
      const N = ns(all), live = all.length > carry.length, o = openJa(N);
      const wait = live ? (!o && endJa(N, N.length, false) === N.length ? 900 : 1700 + o * 400) : mid ? 1500 : [0, 1200, 2200][o];
      if (now - last >= wait) { take(all.length, o === 2); return true; }
      if (!live) return false;
      grow(now);
      return pend().length !== all.length;
    },
    flush() { const all = pend(); if (all.length) take(all.length, openJa(ns(all)) === 2); carry = []; cur = []; sent = []; guess = mid = held = false; },
    rest: () => joinUnits(pend().map(u => u.x)),
  };
}
