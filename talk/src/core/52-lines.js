// ───────────────────────── 계속 듣기: 들리는 말을 문장이나 마디마다 끊기 ─────────────────────────
// 인식기는 말하는 동안 글을 늘려 가며 주고(아직 바뀔 수 있음), 말을 쉬면 굳혀서 준다. 크롬은 문장 부호를 주지 않으므로
//  ① 부호가 있으면 부호에서  ② 인식기가 굳힌 곳(말을 쉰 곳)에서  ③ 쉬지 않고 길어지면 앞말이 더 바뀌지 않을 때 이음말(and he…, but…, so we…) 앞에서 끊는다
//  ④ 뉴스·연설처럼 스무 낱말 넘게 쉬지 않고 달리면(fast) 문장이 끝나기를 기다리지 않고 열 낱말쯤마다 마디(쉼표, that·who·which, as·after, with·in…) 앞에서 끊는다. 번역이 말을 따라가는 것이 먼저다
// “… and”, “… to the”처럼 말이 덜 끝난 토막은 잠깐 붙들었다가 다음 말에 이어 붙인다
// 낱말을 빠뜨리거나 되풀이하지 않는 것이 먼저다(시험이 지킴)
const setOf = s => new Set(s.split(' '));
const nw = w => String(w).toLowerCase().replace(/[’‘`]/g, "'").replace(/^[^a-z0-9$]+|[^a-z0-9%]+$/g, '');
// 이 말로 끝나면 뒤가 더 있다(OPEN2 틀림없이, OPEN1 그럴 수도)
const OPEN2 = setOf("and but or nor because cause the a an my your our their of if whether than i'm we're they're you're i've we've they've you've i'll we'll they'll you'll he'll she'll it'll gonna wanna um uh uhm er very");
const OPEN1 = setOf("so that this these those is are was were am be been do does did have has had can could will would should may might must to in on at for with from by about into over as like just really he she they we i you it his her its he's she's it's that's there's what's then which who where when while what how not let");
const FILLER = setOf('um umm uh uhh uhm er erm hm hmm mm ah');
const WHO = setOf("i we he she they i'm we're he's she's they're i've we've they've i'll we'll he'll she'll they'll i'd we'd he'd she'd they'd");
const WHAT = setOf("you it that this there you're it's that's there's you've you'll it'll the my our your his her their its these those some");
const JOIN = setOf('then so if when now maybe once after');
const BEING = setOf("is are was were am be been isn't aren't wasn't weren't i'm we're he's she's they're you're it's that's there's look looks feel feels");
const AUX = setOf("do does did are is was were can could will would should have has don't doesn't didn't aren't isn't can't couldn't won't wouldn't shouldn't haven't hasn't");
const WH = setOf('what which how whose where when why who');
// 이 말 뒤의 임자말은 새 문장이 아니라 이어지는 말이다(I think he…, the day we…, yes I…)
const TIED = setOf("and but or nor so because cause if when while whether unless though although that what which who whom whose where why how than as the a an to of for with from in on at by about into over before after since until till once then now maybe also just even think thinks thought know knows knew guess hope say said says saying believe feel felt sure mean means meant wish bet see saw suppose imagine figured heard hear show shows showed glad afraid sorry tell tells told ask asks asked wonder remember bet promise whatever whenever wherever every each yes yeah no okay ok well i we he she they you it");
const TIED_N = setOf('thing things way time day reason year week month moment place everything anything all much many');   // the way he moves
// 빨리 달리는 말에서 보는 마디: 말하다류 동사, 이음 분사, 앞토막이 짧게 끝나도 되는 전치사
const SAYS = setOf('say says said saying think thinks believe believes believed hope hopes warn warns warned warning report reports reported show shows showed mean means announce announced confirm confirms confirmed argue argues argued add adds added suggest suggests suggested tell tells told found reveal revealed');
const PARTI = setOf('bringing leaving making causing forcing calling saying adding giving sending killing raising pushing putting including according depending meaning leading marking prompting allowing sparking triggering citing accusing');
const PREP = setOf('in on at for from by across during through between against over under around near into toward towards without within despite along behind beyond');
const VERBAL = new Set([...BEING, ...AUX, ...SAYS, 'may', 'might', 'must', 'had', 'did']);
const OPENER = setOf('meanwhile however finally elsewhere additionally moreover therefore nevertheless otherwise instead');   // 새 이야기를 여는 말
const DET = setOf('the a an this these those some his her their its our my your');
const WHEN = setOf('monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december today tonight tomorrow yesterday noon midnight week weekend month year morning afternoon evening night time late early next last');   // by Friday, this week: 앞말에 붙여 둔다

// 부호로 끝나는 첫 문장의 낱말 수(없으면 0). more 뒤에 말이 더 올 수 있는지(p.m. 뒤에서 섣불리 끊지 않게)
function sentenceEnd(w, limit, more) {
  for (let k = 1; k <= limit; k++) {
    const x = w[k - 1].replace(/["'”’)\]]+$/, ''), next = w[k] || '', cap = next ? /^["'“(]?[A-Z]/.test(next) : !more;
    if (!/[.?!]$/.test(x) || /\.\.$/.test(x)) continue;
    if (/[?!]$/.test(x)) return k;
    if (/^(mr|mrs|ms|dr|prof|st|mt|ft)\.$/i.test(x)) continue;
    if (/^(no|vs|etc|inc|ltd|co|jr|sr|[ap]\.m)\.$/i.test(x)) { if (cap) return k; continue; }
    if (/^([a-z]\.)+$/i.test(x) && (next || more)) continue;   // U.S.
    return k;
  }
  return 0;
}
// 말이 덜 끝나 보이는 정도 0~2
function openEnd(w) {
  const n = w.length, x = w[n - 1] || '', a = nw(x);
  if (/[.?!]["'”’)\]]*$/.test(x)) return 0;
  if (OPEN2.has(a)) return 2;
  if (OPEN1.has(a)) return n > 2 && Q_START.test(normEn(w.join(' ')).replace(LEAD, '')) ? 0 : 1;   // Where are you from
  if (n <= 2) { const b = nw(w[0]); if (b !== 'very' && (OPEN2.has(b) || WHO.has(b) || WHAT.has(b) && n > 1 && !BEING.has(b))) return 1; }
  return /[,;:–—-]$/.test(x) ? 1 : 0;
}
// 쉬지 않고 이어지는 말에서 w[k] 앞이 문장 사이일 법한 정도
function seamOf(w, k) {
  const p = nw(w[k - 1]), a = nw(w[k]), b = nw(w[k + 1] || ''), comma = /[,;:]$/.test(w[k - 1]) ? 12 : 0;
  if (OPEN2.has(p)) return 0;
  const who = WHO.has(b), what = WHAT.has(b), be = BEING.has(p), tied = TIED.has(p), tied2 = tied || TIED_N.has(p);
  let s = 0;
  if (a === 'and') s = who || JOIN.has(b) ? 52 : what ? 30 : 0;
  else if (a === 'but') s = 50;
  else if (a === 'so') s = be ? 0 : who || JOIN.has(b) || /^let('s)?$/.test(b) ? 52 : what ? 46 : 8;
  else if (a === 'because') s = who ? 50 : 46;
  else if (a === 'cause') s = who || what ? 44 : 0;
  else if (a === 'or') s = who || AUX.has(b) ? 40 : 0;
  else if (/^(okay|ok|alright|anyway|anyways)$/.test(a) || a === 'well' && comma) s = !be && (who || what || JOIN.has(b)) ? 45 : 0;
  else if (/^(then|now|also|actually|usually|sometimes|maybe)$/.test(a)) s = !be && !tied && who ? 34 : 0;
  else if (/^(if|when|while|although|though|unless|once)$/.test(a)) s = tied ? 0 : who || what ? 30 : 10;
  else if (AUX.has(a) && (/^(you|we|i|he|she|they)$/.test(b) || /^(do|does|did|would|will|can|could|should)$/.test(a) && /^(that|it|this)$/.test(b))) s = tied || w.slice(Math.max(0, k - 6), k).some(x => WH.has(nw(x))) ? 0 : b === 'you' ? 50 : 42;   // … do you want to see him
  else if (WH.has(a) && (AUX.has(b) || /^(about|much|many|long|old|far)$/.test(b))) s = tied ? 0 : 40;
  else if (WHO.has(a)) s = tied2 ? 0 : a.includes("'") ? 34 : 28;
  else if (/^(it's|that's|there's|you're|let's|you've|you'll)$/.test(a)) s = tied2 ? 0 : 32;
  else if (/^(it|you|that|this|there|these|those)$/.test(a) && AUX.has(b)) s = tied2 ? 0 : 22;
  else if (a === 'which') s = 14;
  return s ? s + comma : comma * 2;
}
// 빨리 달리는 말에서 w[k] 앞이 마디 사이일 법한 정도: 문장 사이(seamOf)에 절과 구의 머리를 더한다
function clauseOf(w, k) {
  const p = nw(w[k - 1]), a = nw(w[k]), b = nw(w[k + 1] || ''), c = nw(w[k + 2] || ''), comma = /[,;:—–]$/.test(w[k - 1]);
  if (OPEN2.has(p)) return 0;
  const shut = i => /[.,;:?!]$/.test(w[i] || '.');   // 이 낱말에서 말이 끊기는지: 그 뒤의 낱말은 보지 않는다
  const ahead = [2, 3, 4].some(d => VERBAL.has(nw(w[k + d] || '')) && ![0, 1, 2, 3].slice(0, d).some(i => shut(k + i))), subj = WHO.has(b) || WHAT.has(b), plain = !PREP.has(a) && !DET.has(a) && !VERBAL.has(a) && !OPEN2.has(a) && !OPEN1.has(a);
  let s = 0;
  if (a === 'and') s = AUX.has(b) ? 26 : ahead ? 42 : 6;
  else if (a === 'or') s = ahead ? 24 : 0;
  else if (a === 'that') s = SAYS.has(p) ? 26 : TIED.has(p) ? 0 : 22;
  else if (a === 'who' || a === 'which' || a === 'where') s = PREP.has(p) || TIED.has(p) ? 0 : 30;
  else if (/^(if|when|while|although|though|unless|because|until|since|after|before)$/.test(a)) s = TIED.has(p) ? 0 : subj ? 36 : 26;
  else if (a === 'as') s = c === 'as' || p === 'as' || b === 'well' || /^(same|such|soon|early|far|long|much|well)$/.test(p) ? 0 : subj || ahead ? 26 : 14;
  else if (PARTI.has(a)) s = BEING.has(p) || PREP.has(p) ? 0 : 28;
  else if (a === 'with') s = 20;
  else if (a === 'to') s = /^(up|down|back|close|next|due|according|going|want|wants|wanted|need|needs|have|has|had|able|used|trying|got)$/.test(p) ? 0 : 9;
  else if (OPENER.has(a)) s = 42;
  else if (a === 'in' && (b === 'other' && c === 'news' || b === 'the' && c === 'meantime' || b === 'fact')) s = 44;
  else if (PREP.has(a)) s = WHEN.has(b) ? 3 : 13;
  else if (DET.has(a) && VERBAL.has(c) && !shut(k + 1)) s = WHEN.has(b) ? 0 : 34;                                // … the company says / her owners say
  else if (plain && SAYS.has(b) && !shut(k) && !DET.has(p) && !PREP.has(p) && !VERBAL.has(p)) s = 36;   // … forecasters say
  if (OPEN1.has(p) && !comma) s -= 14;
  return Math.max(seamOf(w, k), s + (comma ? 25 : 0), 0);
}
// 끊을 자리(앞토막의 낱말 수): lo~hi 가운데 need 를 넘는 가장 그럴듯한 곳. 없으면 0
function seamAt(w, lo, hi, need, fast) {
  let best = 0, top = -99;
  for (let k = lo; k <= hi; k++) {
    const s = fast ? clauseOf(w, k) : seamOf(w, k), v = s - Math.abs(k - 10) * (fast ? 1.2 : 0.7);
    if (s >= need && v > top) { top = v; best = k; }
  }
  if (fast && best > 5 && lo > 3) { const k = 3, s = clauseOf(w, k); if (s >= 42 && s > top + 16) best = k; }   // 새 이야기가 바로 시작되면 앞의 짧은 끝말만 먼저
  if (!best && need <= 1) for (let k = Math.min(hi, fast ? 14 : 18); k >= lo; k--) { const p = nw(w[k - 1]); if (!OPEN2.has(p) && !OPEN1.has(p)) return k; }   // 끝내 이음말이 없으면 덜 어색한 곳에서
  return best;
}

// 이미 내보낸 낱말 a 의 끝이 지금 글 b 의 어디쯤인가. 인식기가 앞을 고쳐 낱말 수가 달라졌을 수 있으므로 가장 덜 어긋나는 곳을 찾는다
// → { u b 에서 a 에 드는 낱말 수, left b 가 더 짧아 아직 안 보이는 a 의 낱말 수, bad 어긋난 수 }
function alignHead(a, b) {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;   // 거의 늘 여기서 끝난다
  const n = a.length - p, m = b.length - p, W = 8, INF = 1e6;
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
  return cutI < n && cutBad < Math.floor(bad) ? { u: p + m, left: n - cutI, bad: cutBad } : { u: p + u, left: 0, bad: Math.floor(bad) };
}

const FIRM_MS = 500, FAST_FIRM = 350;   // 이만큼 바뀌지 않은 낱말은 굳은 것으로 본다(빨리 달릴 때는 조금 일찍)
const FAST_RUN = 20, REST_MS = 900;     // 이만큼 쉬지 않고 이어지면 달리는 말로 본다. 이만큼 조용하면 쉰 것
const calmNeed = n => (n >= 15 ? 28 : n >= 10 ? 50 : 0);
const fastNeed = n => (n >= 19 ? 1 : n >= 16 ? 9 : n >= 14 ? 13 : n >= 12 ? 20 : n >= 10 ? 26 : n >= 8 ? 42 : 0);
// onLine(글, 도중에 끊었는지)
// opt.pieces 굳은 글이 문장 중간에서도 끊겨 오는 인식기(Claude 음성 입력)
function lineCutter(onLine, opt = {}) {
  let carry = [], cur = [], at = [];        // 굳었지만 아직 내보내지 않은 낱말, 지금 바뀌는 중인 말과 낱말마다 마지막으로 바뀐 때
  let sent = [], guess = false;             // 지금 말에서 이미 내보낸 낱말, 다음 말 앞머리에 되풀이될지 모르는 것인지
  let last = 0, mid = false;                // 글이 마지막으로 바뀐 때, 말하는 도중에 인식기가 끊겼는지
  let run = 0;                              // 쉬지 않고 내보낸 낱말 수(뉴스처럼 달리는지)
  let plain = opt.pieces ? 0 : 99;          // 굳은 글에서 문장 부호를 본 뒤로 지난 낱말 수. 부호를 주는 인식기면 이음말에서 서둘러 끊지 않는다
  const words = t => { const out = []; for (const x of squash(t).split(' ')) { if (!x) continue; if (nw(x) || !out.length) out.push(x); else out[out.length - 1] += ' ' + x; } return out; };
  // 이 말(w)의 앞머리에서 이미 내보낸 것. 앞말의 나머지가 되풀이될 줄 알았는데(guess) 다른 말이면 없던 것으로 한다
  const headOf = w => {
    if (!sent.length || !w.length) return { u: 0, left: 0 };
    const r = alignHead(sent, w.map(nw));
    if (guess && r.bad * 2 > Math.min(sent.length, w.length)) { sent = []; guess = false; return { u: 0, left: 0 }; }
    return r;
  };
  const doneIn = w => headOf(w).u;
  const pend = () => [...carry, ...cur.slice(doneIn(cur))];
  const take = (k, open) => {
    const u = doneIn(cur), out = [...carry, ...cur.slice(u)].slice(0, k), c = k - carry.length;
    if (c > 0) { sent = cur.slice(0, u + c).map(nw); guess = false; }
    carry = carry.slice(k);
    if (!carry.length) mid = false;
    run += out.length;
    if (out.some(x => nw(x) && !FILLER.has(nw(x)))) onLine(out.join(' '), !!open);
  };
  // 굳은 글에서 내보낼 것을 내보낸다. rested 말을 쉰 곳인지
  const settle = rested => {
    for (let k; (k = sentenceEnd(carry, carry.length, !rested));) take(k, false);
    if (!carry.length || !rested) return;
    for (let k; carry.length > 14 && (k = seamAt(carry, 5, carry.length - 4, 28));) take(k, true);   // 한숨에 한 긴 말은 문장 사이에서 나눈다
    if (!openEnd(carry)) take(carry.length, false);
  };
  const close = rested => { carry.push(...cur.slice(doneIn(cur))); cur = []; at = []; sent = []; guess = false; settle(rested); };
  // 쉬지 않고 이어지는 말: 앞쪽이 굳었으면 끊는다
  const grow = now => {
    for (;;) {
      const u = doneIn(cur), all = [...carry, ...cur.slice(u)], n = all.length, fast = run + n >= FAST_RUN;
      let firm = carry.length, k;
      for (let i = u; i < cur.length && now - at[i] >= (fast ? FAST_FIRM : FIRM_MS); i++) firm++;
      if ((k = sentenceEnd(all, Math.min(firm, n - 1)))) { take(k, false); continue; }
      if ((k = sentenceEnd(all, n, false)) && k < 19) return;      // 문장 끝이 벌써 보인다: 짧은 끝말만 남게 마디에서 끊지 않고, 곧 굳기를 기다린다
      const need = fast ? fastNeed(n) : plain < 60 ? 0 : calmNeed(n);
      if (!need || !(k = seamAt(all, fast ? 4 : 5, Math.min(firm, n - (fast ? 2 : 3)), need, fast))) return;
      take(k, true);
    }
  };
  const rests = now => { const q = now - last; if (q > REST_MS) run = q > REST_MS * 3 ? 0 : Math.min(run, FAST_RUN / 2); };   // 달리다가 잠깐 쉰 것이면 다음 말도 곧 달리는 것으로 본다
  return {
    // 아직 바뀌는 글(지금 말 전체)
    live(text, now) {
      const w = words(text);
      if (!w.length) return;   // 잠깐 비는 것은 넘긴다(곧 굳은 글이 온다)
      if (cur.length - sent.length > 2 && w.length <= 2 && now - last > 500 && nw(w[0]) !== nw(cur[0])) close(true);   // 굳히지 않고 새 말로 넘어간 인식기
      rests(now);
      let same = w.length === cur.length;
      at = w.map((x, i) => { if (i < cur.length && nw(x) === nw(cur[i])) return at[i]; same = false; return now; });
      cur = w;
      if (!same) last = now;
      grow(now);
    },
    // 굳은 글. rested 말을 쉰 곳에서 굳었는지, glue 앞 낱말에 바로 붙는 글인지
    final(text, now, rested = true, glue = false) {
      const w = words(text);
      if (!w.length) return;
      rests(now);
      if (w.length !== cur.length || w.some((x, i) => nw(x) !== nw(cur[i]))) last = now;
      const r = headOf(w);
      let rest = w.slice(r.u);
      if (r.left) { sent = sent.slice(-r.left); guess = true; } else { sent = []; guess = false; }   // 이미 내보낸 것보다 짧게 굳었으면 나머지는 다음 말로 다시 온다
      if (glue && carry.length && rest.length && rest.length === w.length) carry[carry.length - 1] += rest.shift();
      if (rest.length === 1 && !nw(rest[0])) rest = [];   // 붙을 데가 없는 부호
      for (const x of w) plain = /[a-z0-9][.,?!]["'”’)]*$/i.test(x) && !/^([a-z]\.)+$/i.test(x) ? 0 : plain + 1;
      carry.push(...rest);
      cur = []; at = []; mid = false;
      settle(rested);
      if (!rested) grow(now);
    },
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
      const live = all.length > carry.length, o = openEnd(all);
      if (now - last >= (live ? 1700 + o * 400 : mid ? 1500 : (opt.pieces ? 1000 : 0) + [0, 1300, 2200][o])) { take(all.length, o === 2); return true; }
      if (!live) return false;
      grow(now);
      return pend().length !== all.length;
    },
    flush() { const all = pend(); if (all.length) take(all.length, openEnd(all) === 2); carry = []; cur = []; at = []; sent = []; guess = mid = false; },
    rest: () => pend().join(' '),
  };
}
