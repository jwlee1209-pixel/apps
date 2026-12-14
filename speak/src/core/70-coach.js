// ───────────────────────── 따라하기 코치: 잘 못 따라 했을 때 요령 + 단계(낱말 → 덩어리 → 뒤에서부터 늘려 가기 → 전체) ─────────────────────────
// 덩어리 나누기: 쉬는 곳(|)·쉼표에서 먼저 자르고, 긴 덩어리는 전치사·접속사 앞에서 더 나눈다. 이어 말하는 곳(‿)과 관사·전치사 바로 뒤는 자르지 않는다
const PHRASE_START = new Set('to for in on at with and but about of from by if when because so or after before until than'.split(' '));
const NO_CUT_AFTER = new Set('a an the my your his her its our their this that these those to of for in on at with from by some any very so if when because'.split(' '));
const firstTok = t => normWords(t)[0] || '';
const lastTok = t => { const w = normWords(t); return w[w.length - 1] || ''; };
function chunksOf(P) {
  const n = P.words.length, segs = [], out = [];
  if (!n) return out;
  let s = 0;
  for (let i = 0; i < n; i++) {
    const w = P.words[i];
    if (i === n - 1 || (!w.link && (w.pause || /[,;:]$/.test(w.t)))) { segs.push([s, i]); s = i + 1; }
  }
  for (const [a, b] of segs) {
    let st = a;
    for (let i = a; i < b; i++) {
      const w = P.words[i], len = i - st + 1;
      if (w.link || NO_CUT_AFTER.has(lastTok(w.t))) continue;
      // 전치사·접속사 앞에서(뒤에 세 낱말 넘게 남을 때), 아니면 다섯 낱말이 차면(뒤에 셋 넘게 남을 때)
      const nextStarts = PHRASE_START.has(firstTok(P.words[i + 1].t));
      if (b - i >= 3 && ((len >= 2 && nextStarts) || len >= 5)) { out.push([st, i]); st = i + 1; }
    }
    out.push([st, b]);
  }
  // 한 낱말짜리 덩어리는 이웃과 합친다(앞 덩어리, 맨 앞이면 뒤 덩어리)
  for (let k = 0; k < out.length && out.length > 1;) {
    if (out[k][0] === out[k][1]) {
      if (k > 0) { out[k - 1][1] = out[k][1]; out.splice(k, 1); }
      else { out[1][0] = out[0][0]; out.splice(0, 1); }
    } else k++;
  }
  return out;
}
// 문장의 a~b 낱말만 떼어 낸 것(소리 악보·채점에 그대로 씀)
function subSent(P, a, b) {
  const n = P.words.length;
  if (a <= 0 && b >= n - 1) return P;
  const words = P.words.slice(a, b + 1).map((w, i, arr) => {
    const last = i === arr.length - 1, x = Object.assign({}, w, { link: !last && w.link, pause: !last && w.pause });
    if (last && b < n - 1) {
      x.arrow = '';
      const parts = w.parts.map(p => Object.assign({}, p));
      const lp = parts[parts.length - 1];
      lp.s = lp.s.replace(/[,;:]+$/, '');
      x.parts = parts.filter(p => p.s);
      x.t = x.parts.map(p => p.s).join('');
    }
    return x;
  });
  return { words, text: words.map(w => w.t).join(' '), end: b >= n - 1 ? P.end : '↘', q: false };
}
const plainWord = t => String(t).replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '');
// 이어 말하는 낱말 묶음(‿)의 처음·끝
function linkRun(P, i) {
  let a = i, b = i;
  while (a > 0 && P.words[a - 1].link) a--;
  while (b < P.words.length - 1 && P.words[b].link) b++;
  return [a, b];
}
// 코치 계획. r: judge 결과, note: 그 문장의 발음 도움말(있으면)
function coachOf(P, r, note) {
  const n = P.words.length;
  const bad = r.words.map((s, i) => (s === 'ok' ? -1 : i)).filter(i => i >= 0);
  const fnOnly = i => normWords(P.words[i].t).every(w => FN_WORDS.has(w));
  const badContent = bad.filter(i => !fnOnly(i));
  const tips = [];
  const add = (cat, text) => { if (tips.length < 3 && !tips.some(t => t.cat === cat)) tips.push({ cat, text }); };
  const ch = chunksOf(P);
  // 거의 다 다르게 들렸으면 낱말 하나하나보다 듣기부터
  if (r.score < 35) {
    add('listen', '먼저 ‘천천히’로 두세 번 듣고, 입으로 작게 따라 해 본 다음 마이크를 눌러요. 처음엔 느려도 괜찮아요.');
    if (ch.length >= 2) add('chunk', '한 번에 다 하려 하지 말고 아래 단계대로 덩어리로 나눠, 뒤에서부터 늘려 가요.');
  }
  // 1) 원인을 아는 소리(r/l·th …)
  for (const tk of r.toks) if (tk.cat && CAT[tk.cat]) add(tk.cat, `‘${tk.w}’이 ‘${tk.got}’처럼 들렸어요. ${CAT[tk.cat].tip}`);
  // 2) 이어 말하기(‿)에서 틀림
  const li = bad.find(i => P.words[i].link || (i > 0 && P.words[i - 1].link));
  if (li != null) {
    const [a, b] = linkRun(P, li);
    const run = P.words.slice(a, b + 1).map(w => plainWord(w.t)).join('‿');
    add('link', `‘${run}’처럼 ‿로 이은 곳은 낱말 사이를 띄지 말고 한 낱말처럼 이어요.${note && /‿/.test(note) ? ` 도움말: ${note}` : ''}`);
  }
  // 3) 빠진 중심 낱말 / 4) 빠진 약한 낱말
  const missC = badContent.filter(i => r.words[i] === 'miss').map(i => `‘${plainWord(P.words[i].t)}’`);
  if (missC.length) add('stress', `${missC.slice(0, 2).join(' ')}이 들리지 않았어요. 문장의 중심 낱말이라 보라색 강세 음절을 길고 크게 말해요.`);
  const missF = r.toks.filter(t => t.st === 'miss' && FN_WORDS.has(t.w)).map(t => `‘${t.w}’`);
  if (missF.length) add('weak', `약한 낱말 ${[...new Set(missF)].slice(0, 3).join(' ')}도 짧게 ‘어’처럼이라도 소리 내요. 빠뜨리면 문장이 끊겨 들려요.`);
  // 5) 뒷부분이 통째로 빠짐(중간에 오래 쉬어 끝난 것으로 들림)
  let tail = 0;
  for (let i = n - 1; i >= 0 && r.words[i] === 'miss'; i--) tail++;
  if (tail >= 2 && tail < n) add('tail', '뒷부분이 들리지 않았어요. 끝까지 한 호흡으로 말하고, 덩어리 사이에서 1초 넘게 쉬지 마세요(오래 쉬면 말이 끝난 것으로 알아요).');
  // 6) 긴 문장 / 7) 거의 다 됨
  if (ch.length >= 3 && r.score < 75) add('chunk', '긴 문장은 한 번에 하지 말고 아래 단계대로 덩어리로 나눠, 뒤에서부터 늘려 가요.');
  if (!tips.length) add('near', r.score >= 70 ? '거의 다 됐어요. 표시된 낱말만 천천히 듣고 또렷하게 다시 해 봐요.' : '천천히 듣고 보라색 강세를 살려 다시 해 봐요.');
  // 단계: 틀린 중심 낱말(이어 말하는 묶음은 통째로) → 그 덩어리 → 뒤에서부터 늘려 가기 → 전체
  const steps = [];
  const has = (a, b) => steps.some(s => s.a === a && s.b === b);
  for (const i of badContent) {
    if (steps.length >= 2) break;
    const [a, b] = linkRun(P, i);
    if (!has(a, b) && b - a + 1 < n) steps.push({ kind: 'word', a, b });
  }
  const ci = ch.findIndex(([a, b]) => bad.some(i => i >= a && i <= b));
  if (ch.length > 1 && ci >= 0 && !has(ch[ci][0], ch[ci][1])) steps.push({ kind: 'chunk', a: ch[ci][0], b: ch[ci][1] });
  if (ch.length >= 3 ? r.score < 70 || bad.length >= 3 : ch.length === 2 && r.score < 35) {
    let built = 0;
    for (let k = ch.length - 1; k >= 1 && built < 3; k--) {
      const a = ch[k][0];
      if (!has(a, n - 1)) { steps.push({ kind: 'build', a, b: n - 1 }); built++; }
    }
  }
  steps.push({ kind: 'all', a: 0, b: n - 1 });
  return { tips, steps, chunks: ch };
}
const COACH_LABEL = { word: '낱말', chunk: '덩어리', build: '늘려 가기', all: '전체' };
