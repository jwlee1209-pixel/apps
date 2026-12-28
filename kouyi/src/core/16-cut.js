// ───────────────────────── 들리는 중국어를 문장마다 끊기 ─────────────────────────
// 앱 인식기는 문장 부호까지 적어 준다 → 부호에서 끊는다. 브라우저 인식기는 부호 없이 주므로 吗·吧 뒤와 쉰 곳에서 끊는다
// 말을 쉬었는데 덜 끝난 말(把…, 如果…, 您要…)이면 잠깐 붙들었다가 다음 말에 이어 붙이고, 쉬지 않고 길어지면 쉼표나 但是·然后 앞에서 끊는다
// 글자를 빠뜨리거나 되풀이하지 않는 것이 먼저다(시험이 지킴). 이어 붙이고 견주는 틀은 나란히 일본어의 60-live.js(jaCutter)와 같다
const PUN_ZH = /^[，。、？！；：,.?!;:…]$/;
const viewZh = N => { const at = []; N.forEach((n, i) => { for (let k = 0; k < n.length; k++) at.push(k ? -1 : i); }); at.push(N.length); return { s: N.join(''), at }; };
// 첫 문장이 끝나는 곳(토막 수). 없거나 아직 모르면 0. more 뒤에 말이 더 올 수 있는지
function endZh(N, limit, more) {
  const { s, at } = viewZh(N), hits = [];
  for (const m of s.matchAll(/[。？！?!；;…]+["”’』]?/g)) hits.push(m.index + m[0].length);
  if (!/[。？！?!，]/.test(s)) for (const m of s.matchAll(/吗(?!啡)|(?<![酒网水贴氧])吧(?![台嗒])/g)) if (m.index >= 2) hits.push(m.index + 1);      // 부호 없이 온 글
  for (const b of hits.sort((x, y) => x - y)) { const k = at[b]; if (k >= 1 && k <= limit && (k < N.length || !more)) return k; }
  return 0;
}
const YES_ZH = /^(?:好|好的|好好|行|可以|对|对对|对的|是|是的|不是|没有|没事|没关系|不用|不客气|谢谢|再见|你好|您好|嗯|嗯嗯|有|不行|不可以|没问题|明白|知道了|稍等|请|欢迎光临|慢走|当然)$/;
// 이 말로 끝나면 문장이 아직 덜 끝났다
const OPEN_ZH = /(?:[把被给跟和在从到对为向往于与及或的很太最更第每两一这那哪几我你您他她它您是要想会能请让叫带有没不就也都还再又才只如若因但而]|因为|所以|但是|不过|如果|要是|然后|还有|或者|以及|比如|例如|就是|其实|可能|应该|需要|可以|关于|根据|为了|除了|通过|首先|其次|另外|而且|并且|虽然|只要|只有|无论|不管|大概|大约|差不多|比较|非常|特别|那么|那个|这个|一个|一些|这些|那些|我们|你们|他们|咱们|您的|我的|他的)$/;
// 짧아도 흔한 말 사전에 통째로 있으면 다 한 말이다(请稍等一下). 같은 글을 거듭 물으므로 마지막 것을 기억한다
let wholeWas = ['', false];
const wholeZh = s => { if (wholeWas[0] !== s) { const p = phraseHit(phraseKey(s), ''); wholeWas = [s, !!(p && !p.soft)]; } return wholeWas[1]; };
// 말이 덜 끝나 보이는 정도 0~2
function openZh(N) {
  const s = N.join(''), bare = s.replace(/[，、,\s]+$/, '');
  if (/[。？！?!；;]["”’』]?$/.test(s) || YES_ZH.test(bare)) return 0;
  if (/(?:是的|好的|对的|有的|没有|不要|不会|不能|还没有|就是|可以|不可以)$/.test(bare) && !/[，、,]$/.test(s)) return bare.length > 3 ? 0 : 1;
  if (OPEN_ZH.test(bare) && !/(?:的|没)$/.test(bare)) return 2;
  if (N.length > 2 && N.length < 6 && wholeZh(bare)) return 0;
  return /[，、,]$/.test(s) ? 1 : /[了吗呢吧啊啦哦嘛]$/.test(bare) || N.length >= 6 ? 0 : 1;
}
const CONJ_ZH = /^(?:但是|不过|所以|因为|如果|要是|然后|而且|另外|还有|那么|比如|其实|首先|其次|最后|同时|接着|之后|后来|只要|虽然|即使|除非|否则|或者|包括|我们|您可以|你可以|这样|那边|这边|请)/;
const seamAtZh = (l, r) => (/[，,]$/.test(l) ? 50 : CONJ_ZH.test(r) && !/[的把给和跟在]$/.test(l) ? (/^(?:但是|不过|所以|因为|如果|要是|然后|而且|另外|虽然)/.test(r) ? 44 : 30) : /(?:的话|以后|之后|以前|之前|的时候|了)$/.test(l) && !/^[吗呢吧啊，。的]/.test(r) ? 28 : /、$/.test(l) ? 14 : /[的地得把给和跟在]$/.test(l) || PUN_ZH.test(r[0] || '') ? 0 : 2);
// lo~hi 가운데 need 를 넘는 가장 그럴듯한 곳(앞토막의 토막 수). 없으면 0
function seamZh(N, lo, hi, need) {
  const mid = 16;
  let best = 0, top = -1e9;
  for (let k = lo; k <= hi; k++) { const v = seamAtZh(N.slice(Math.max(0, k - 6), k).join(''), N.slice(k, k + 5).join('')); if (v >= need && v - Math.abs(k - mid) * 0.6 > top) { top = v - Math.abs(k - mid) * 0.6; best = k; } }
  return best || (need <= 1 && hi >= lo ? hi : 0);
}
// 이미 내보낸 토막 a 의 끝이 지금 글 b 의 어디쯤인가. 인식기가 앞을 고쳐 글자 수가 달라졌을 수 있으므로 가장 덜 어긋나는 곳을 찾는다
// → { u b 에서 a 에 드는 토막 수, left b 가 더 짧아 아직 안 보이는 a 의 토막 수, bad 어긋난 수 }
function alignHead(a, b, W = 16) {
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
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
  if (u > 0 && b[p + u - 1] !== a[a.length - 1] && row[u - 1] <= row[u]) u--;
  return cutI < n && cutBad < Math.floor(bad) ? { u: p + m, left: n - cutI, bad: cutBad } : { u: p + u, left: 0, bad: Math.floor(bad) };
}
// 쉬지 않고 이어질 때 얼마나 뚜렷한 마디에서 끊을지(길어질수록 너그럽게)
const needZh = n => (n >= 56 ? 1 : n >= 44 ? 14 : n >= 34 ? 28 : n >= 26 ? 44 : 50);
const needOwn = n => (n >= 60 ? 1 : n >= 48 ? 14 : n >= 36 ? 28 : 44);      // 앱 인식기는 말을 쉴 때마다 글을 굳혀 준다 → 쉬지 않은 말은 덜 서둘러 끊는다
const FIRM_ZH = 500;      // 이만큼 바뀌지 않은 글자는 굳은 것으로 본다(ms)
// onLine({ zh 문장, open 도중에 끊었는지, t0 첫 글자가 들린 때, t1 마지막 글자가 들린 때 }). tm 글자마다 들린 때(아는 인식기에서만)
function zhCutter(onLine, need = needZh) {
  let carry = [], cur = [];                 // 굳었지만 아직 내보내지 않은 토막, 지금 바뀌는 중인 말 — { x 글자, n 견줄 꼴, at 마지막으로 바뀐 때, t0 처음 들린 때 }
  let sent = [], guess = false;             // 지금 말에서 이미 내보낸 토막(견줄 꼴), 다음 말 앞머리에 되풀이될지 모르는 것인지
  let last = 0, mid = false, held = false;  // 글이 마지막으로 바뀐 때, 말하는 도중에 인식기가 끊겼는지, 말을 쉰 뒤 붙들고 있는지
  const ns = U => U.map(u => u.n), xs = U => U.map(u => u.x);
  const make = (t, now, tm) => { let p = 0; return unitsZh(t).map((x, i) => { const n = PUN_ZH.test(x) ? '·' : x.toLowerCase(), o = cur[i], u = { x, n, at: o && o.x === x ? o.at : now, t0: o ? o.t0 : now }; if (tm) { p = t.indexOf(x, p); u.t0 = tm[p]; p += x.length; u.t1 = tm[p - 1]; } return u; }); };
  const headOf = w => {
    if (!sent.length || !w.length) return { u: 0, left: 0 };
    const r = alignHead(sent, ns(w));
    if (guess && r.bad * 2 > Math.min(sent.length, w.length)) { sent = []; guess = false; return { u: 0, left: 0 }; }
    while (r.u < w.length && w[r.u].n === '·') r.u++;      // 내보낸 말 바로 뒤에 새로 붙은 부호
    return r;
  };
  const doneIn = w => headOf(w).u;
  const pend = () => [...carry, ...cur.slice(doneIn(cur))];
  const take = (k, open) => {
    const u = doneIn(cur), out = [...carry, ...cur.slice(u)].slice(0, k), c = k - carry.length;
    if (c > 0) { sent = ns(cur.slice(0, u + c)); guess = false; }
    carry = carry.slice(k);
    if (!carry.length) mid = held = false;
    const t = dropHum(joinZh(xs(out)).replace(/^[，。、；：,.\s]+/, ''));
    if (hasZh(t) || /[A-Za-z0-9]/.test(t)) onLine({ zh: dotZh(t, open), open: !!open, t0: out[0].t0, t1: Math.max(...out.map(x => (x.t1 === undefined ? x.at : x.t1))) });
  };
  const settle = rested => {
    for (let k; (k = endZh(xs(carry), carry.length, !rested));) take(k, false);
    for (let k; carry.length > 34 && (k = seamZh(xs(carry), 8, carry.length - 4, need(carry.length)));) take(k, true);
    if (!carry.length || !rested) return;
    if (!openZh(xs(carry))) take(carry.length, false); else held = true;
  };
  const close = rested => { carry.push(...cur.slice(doneIn(cur))); cur = []; sent = []; guess = false; settle(rested); };
  const grow = now => {
    for (;;) {
      const u = doneIn(cur), all = [...carry, ...cur.slice(u)], n = all.length, N = xs(all);
      let firm = carry.length, k;
      for (let i = u; i < cur.length && now - cur[i].at >= FIRM_ZH; i++) firm++;
      if ((k = endZh(N, firm, true)) && (k < firm || n > k + 3)) { take(k, false); continue; }
      if (n < 52 && endZh(N, n, true)) return;
      if (n < 16 || !(k = seamZh(N, 8, Math.min(firm, n - 3), need(n)))) return;
      take(k, true);
    }
  };
  const same = w => w.length === cur.length && w.every((x, i) => x.x === cur[i].x);
  return {
    live(text, now, tm) {
      let w = make(text, now, tm);
      if (!w.length) return;
      if (cur.length - sent.length > 4 && w.length <= 3 && now - last > 500 && w[0].n !== cur[0].n) { close(true); w = make(text, now, tm); }   // 굳히지 않고 새 말로 넘어간 인식기
      if (!same(w)) last = now;
      cur = w;
      grow(now);
    },
    // 굳은 글. rested 말을 쉰 곳에서 굳었는지
    final(text, now, rested = true, tm) {
      const w = make(text, now, tm);
      if (!w.length) return;
      if (!same(w)) last = now;
      const r = headOf(w);
      if (r.left) { sent = sent.slice(-r.left); guess = true; } else { sent = []; guess = false; }
      carry.push(...w.slice(r.u));
      cur = []; mid = false;
      settle(rested);
    },
    drop() { cur = []; sent = []; guess = false; },
    end(now, rested) { const r = rested === undefined ? now - last >= 700 : rested; close(r); mid = !r && carry.length > 0; },
    // 때때로 부른다: 말이 멈췄는데 굳은 글이 오지 않거나, 이어질 줄 알았던 말이 오지 않으면 그대로 내보낸다
    tick(now) {
      const all = pend();
      if (!all.length) return false;
      const N = xs(all), live = all.length > carry.length, o = openZh(N);
      const wait = live ? (!o && endZh(N, N.length, false) === N.length ? 900 : 1600 + o * 400) : mid ? 1500 : [0, 1100, 2000][o];
      if (now - last >= wait) { take(all.length, o === 2); return true; }
      if (!live) return false;
      grow(now);
      return pend().length !== all.length;
    },
    flush() { const all = pend(); if (all.length) take(all.length, openZh(xs(all)) === 2); carry = []; cur = []; sent = []; guess = mid = held = false; },
    rest: () => joinZh(xs(pend())),
  };
}
// 앱 인식기가 준 글조각 [[글조각, 들린 때(초), 앞의 쉼(초)]…] → { s 글, at 글자마다 들린 때 }. 글조각 앞의 ▁ 는 한자에도 늘 붙으므로 영어 낱말 앞에서만 빈칸으로
// raw 가 아니면(쉬지 않고 잘린 도막·초벌) 끝의 마침표·쉼표는 뗀다: 잘린 자리라서 붙은 것일 수 있다
function penZh(w, keepEnd = true) {
  const out = [], at = [];
  for (const [tok, t] of w) for (const c of tok) {
    const z = out[out.length - 1] || '';
    if (c === '▁') { if (/[A-Za-z0-9,.?!]/.test(z)) { out.push(' '); at.push(t); } continue; }
    if (z === ' ' && !/[A-Za-z0-9]/.test(c)) { out.pop(); at.pop(); }
    out.push(c); at.push(t);
  }
  while (out.length && (out[out.length - 1] === ' ' || !keepEnd && /[，。、,.]/.test(out[out.length - 1]))) { out.pop(); at.pop(); }
  return { s: out.join('').replace(/(?<=[\u4e00-\u9fff]),|,(?=[\u4e00-\u9fff])/g, '，').replace(/(?<=[\u4e00-\u9fff])\?/g, '？').replace(/(?<=[\u4e00-\u9fff])!/g, '！'), at };
}
