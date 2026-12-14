// ───────────────────────── 말한 문장 채점: 기대 문장 ↔ 인식된 글 낱말 맞추기 ─────────────────────────
function lev(a, b) {
  a = String(a); b = String(b);
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}
// 비슷하게 들림(반만 맞음): 철자 한두 글자 차이, 또는 자음 뼈대가 같음(모음만 다름)
function tokNear(a, b) {
  if (!a || !b) return false;
  const L = Math.max(a.length, b.length);
  if (L <= 2) return false;
  const d = lev(a, b);
  return d <= 1 || d / L <= 0.34 || skel(a) === skel(b);
}
// 낱말 줄 맞추기. 돌려줌: st[i] ('ok'·'near'·'sub'·'miss'), got[i], extra(덧붙은 낱말 수)
function align(exp, got) {
  const n = exp.length, m = got.length, INS = 0.7, DEL = 1;
  const D = [], B = [];
  for (let i = 0; i <= n; i++) { D.push(new Float64Array(m + 1)); B.push(new Int8Array(m + 1)); }
  for (let i = 1; i <= n; i++) { D[i][0] = i * DEL; B[i][0] = 4; }
  for (let j = 1; j <= m; j++) { D[0][j] = j * INS; B[0][j] = 5; }
  const kind = (e, g) => (sameSound(e, g) ? 1 : tokNear(e, g) ? 2 : 3);
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const k = kind(exp[i - 1], got[j - 1]);
    let best = D[i - 1][j - 1] + (k === 1 ? 0 : k === 2 ? 0.45 : 1), b = k;
    if (D[i - 1][j] + DEL < best) { best = D[i - 1][j] + DEL; b = 4; }
    if (D[i][j - 1] + INS < best) { best = D[i][j - 1] + INS; b = 5; }
    if (i >= 2 && exp[i - 2] + exp[i - 1] === got[j - 1] && D[i - 2][j - 1] < best) { best = D[i - 2][j - 1]; b = 6; }   // check out ↔ checkout
    if (j >= 2 && got[j - 2] + got[j - 1] === exp[i - 1] && D[i - 1][j - 2] < best) { best = D[i - 1][j - 2]; b = 7; }   // wifi ↔ wi fi
    D[i][j] = best; B[i][j] = b;
  }
  const st = new Array(n).fill('miss'), heard = new Array(n).fill('');
  let extra = 0, i = n, j = m;
  while (i > 0 || j > 0) {
    const b = B[i][j];
    if (b >= 1 && b <= 3) { st[i - 1] = ['', 'ok', 'near', 'sub'][b]; heard[i - 1] = got[j - 1]; i--; j--; }
    else if (b === 4) { st[i - 1] = 'miss'; i--; }
    else if (b === 5) { extra++; j--; }
    else if (b === 6) { st[i - 1] = st[i - 2] = 'ok'; heard[i - 1] = heard[i - 2] = got[j - 1]; i -= 2; j--; }
    else if (b === 7) { st[i - 1] = 'ok'; heard[i - 1] = got[j - 2] + ' ' + got[j - 1]; i--; j -= 2; }
    else break;
  }
  return { st, got: heard, extra };
}
// 점수: 맞음 1, 비슷함 0.5(원인을 아는 소리 실수면 0.25), 다름·빠짐 0. 덧붙은 낱말은 조금 깎는다
function alignScore(a, cats) {
  const n = a.st.length;
  if (!n) return 0;
  let s = 0;
  a.st.forEach((x, i) => { s += x === 'ok' ? 1 : x === 'near' ? (cats && cats[i] ? 0.25 : 0.5) : 0; });
  return Math.max(0, Math.min(1, s / n - Math.min(0.15, 0.04 * a.extra)));
}
// 약하게 말하는 낱말(빠뜨려도 뜻은 통하지만 소리는 내야 함)
const FN_WORDS = new Set('a an the to of for and in on at is are am be been was were you your i it that this do does did have has had can could would will should shall my me we us he him his she her they them our with from by as if or but so not what how'.split(' '));
const verdictOf = sc => (sc >= 90 ? '아주 좋아요' : sc >= 75 ? '좋아요' : sc >= 55 ? '거의 다 왔어요' : '다시 해 봐요');
// 문장 채점. sent: parseMarkup 결과, alts: 인식기가 준 후보 글(최대 5)
function judge(sent, alts) {
  const exp = [];
  sent.words.forEach((w, wi) => { for (const t of wordTokens(w.t)) exp.push({ w: t, o: wi }); });
  let best = null;
  for (const alt of (alts || []).slice(0, 5)) for (const g of normVariants(alt)) {
    const a = align(exp.map(x => x.w), g);
    const cats = a.st.map((st, k) => (st === 'near' || st === 'sub' ? whyWrong(exp[k].w, a.got[k]) : ''));
    const sc = alignScore(a, cats);
    if (!best || sc > best.sc + 1e-9) best = { sc, a, heard: alt };
  }
  const a = best ? best.a : { st: exp.map(() => 'miss'), got: exp.map(() => ''), extra: 0 };
  const toks = exp.map((x, k) => {
    const st = a.st[k], g = a.got[k];
    return { w: x.w, o: x.o, st, got: g, cat: st === 'near' || st === 'sub' ? whyWrong(x.w, g) : '' };
  });
  const words = sent.words.map((_, wi) => {
    const ts = toks.filter(t => t.o === wi).map(t => t.st);
    if (!ts.length || ts.every(s => s === 'ok')) return 'ok';
    if (ts.every(s => s === 'miss')) return 'miss';
    if (ts.every(s => s === 'sub')) return 'sub';
    return 'near';
  });
  const score = Math.round((best ? best.sc : 0) * 100);
  const cats = [...new Set(toks.map(t => t.cat).filter(Boolean))];
  // 소리 실수(원인을 아는 것)가 있으면 점수가 높아도 ‘잘 말함’이 아니다
  const good = score >= 80 && !cats.length;
  const verdict = cats.length && score >= 55 ? (cats.length === 1 ? '소리 하나만 고쳐 봐요' : '소리 몇 개만 고쳐 봐요') : verdictOf(score);
  return { score, words, toks, heard: best ? best.heard : '', tips: tipsOf(toks), verdict, cats, good };
}
// 고칠 점(많아야 셋): 원인을 아는 것 먼저, 그다음 빠뜨린 낱말
function tipsOf(toks) {
  const out = [], seen = new Set();
  for (const t of toks) {
    if (!t.cat || seen.has(t.cat)) continue;
    seen.add(t.cat);
    out.push({ cat: t.cat, text: `‘${t.w}’ 대신 ‘${t.got}’처럼 들렸어요. ${CAT[t.cat].tip}` });
  }
  for (const t of toks) {
    if (out.length >= 3) break;
    if ((t.st === 'sub' || t.st === 'near') && !t.cat && t.got && !seen.has('w:' + t.w)) {
      seen.add('w:' + t.w);
      out.push({ cat: '', text: `‘${t.w}’ 대신 ‘${t.got}’처럼 들렸어요. 천천히 듣고 그 낱말만 다시 따라 해 보세요.` });
    }
  }
  const missFn = toks.filter(t => t.st === 'miss' && FN_WORDS.has(t.w)).map(t => t.w);
  const missCw = toks.filter(t => t.st === 'miss' && !FN_WORDS.has(t.w)).map(t => t.w);
  if (missCw.length && out.length < 3) out.push({ cat: '', text: `${[...new Set(missCw)].slice(0, 3).map(w => `‘${w}’`).join(' ')}이 들리지 않았어요. 강세 음절을 길고 또렷하게 말해 보세요.` });
  if (missFn.length && out.length < 3) out.push({ cat: '', text: `약하게 말하는 ${[...new Set(missFn)].slice(0, 3).map(w => `‘${w}’`).join(' ')}도 사라지지 않게 짧게라도 소리 내요.` });
  return out.slice(0, 3);
}
// 낱말 하나(최소 대립쌍) 판정: true 맞음, false 짝 낱말로 들림, null 다른 말로 들림
function judgeWord(target, partner, alts) {
  const key = s => normWords(s).map(w => (SOUND_KEY.has(w) ? '#' + SOUND_KEY.get(w) : w)).join(' ');
  const has = (k, part) => k === part || (` ${k} `.includes(` ${part} `) && k.split(' ').length <= part.split(' ').length + 2);
  const k0 = key((alts || [])[0] || ''), kt = key(target), kp = partner ? key(partner) : '';
  if (!k0) return { ok: null, heard: '' };
  const mt = has(k0, kt), mp = !!kp && has(k0, kp);
  // 둘 다 들어 있으면(can ↔ can't) 그대로 같은 쪽, 아니면 더 긴 쪽
  const pickT = mt && (!mp || k0 === kt || (k0 !== kp && kt.length >= kp.length));
  if (pickT) return { ok: true, heard: alts[0] };
  if (mp) return { ok: false, heard: alts[0], cat: whyWrong(normWords(target)[0], normWords(partner)[0]) };
  return { ok: null, heard: alts[0], cat: whyWrong(normWords(target)[0], normWords(alts[0])[0] || '') };
}
