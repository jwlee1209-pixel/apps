// ───────────────────────── 말이 덜 끝났는지(듣기) ─────────────────────────
// 인식기는 문장 부호를 거의 넣지 않으므로 맨 끝 낱말만 본다. ‘…는데’, ‘바빠서’로 말을 맺는 사람도 있지만, 그때도 조금 늦게 끝낼 뿐이다(영어 통역의 58-korean.js 에서 옮김)
const KO_TAIL = /(?:데|고|서|면|만|거나|든지|든가|다가|느라|며|더니|길래|도록|은|는|이|가|을|를|의|에|한테|께|와|과|랑|로|부터|까지|처럼|마다|도|[가-힣]보다)$/;
const KO_WAIT = /(?:^|\s)(?:음|어|그|저|아|제|내|그게|저기|이제|뭐|좀|약간|그냥|혹시|아마|만약|일단|그럼|우리|저희|또|안|못|너무|아주|한|두|몇|어떤|무슨|이런|그런|저런|다른)$/;
function koOpen(text) {
  const s = squash(text);
  if (!s || /[.?!]["'”’]?$/.test(s)) return false;
  if (/[,…]$/.test(s)) return true;
  if (/니까$/.test(s)) return jongOf(s[s.length - 3]) !== 17;      // 하니까(이어짐) · 합니까(묻는 말의 끝)
  if (/게$/.test(s)) return jongOf(s[s.length - 2]) !== 8;         // 그렇게(이어짐) · 할게(말의 끝)
  return KO_TAIL.test(s) || KO_WAIT.test(s) || /\S\s(?:어제|오늘|내일|모레|지금|아까|방금)$/.test(s);
}
const sameKo = s => squash(s).replace(/[\s.,!…~]/g, '');            // 띄어쓰기와 마침표·쉼표만 다르면 같은 말
// 이어 듣기: 굳은 글(add)과 아직 바뀌는 글(live)을 받아, 말이 gap ms 쉬면 한 차례의 말로 묶어 낸다(onTurn). 덜 끝나 보이면 more ms 더 기다린다
function turnCutter(onTurn, { gap = 900, more = 900, max = 14000 } = {}) {
  let parts = [], tail = '', last = 0, from = 0;
  const text = () => squash([...parts, tail].join(' '));
  const flush = now => { const t = text(), long = now - from; parts = []; tail = ''; last = from = 0; if (bareKo(t)) onTurn(t, long); };
  return {
    add(t, now) { t = squash(t); tail = ''; if (!t) return; if (!from) from = now; parts.push(t); last = now; },
    live(t, now) { t = squash(t); if (sameKo(t) === sameKo(tail)) return; if (!from) from = now; tail = t; last = now; },
    // talking 지금도 말소리가 나는지(앱 인식기만 안다)
    tick(now, talking) { if (!last) return false; if (talking) { last = Math.max(last, now - 1); if (now - from < max || !parts.length) return false; } if (now - last < gap + (koOpen(text()) ? more : 0) && !(talking && now - from >= max)) return false; flush(now); return true; },
    text, end(now) { if (last || parts.length || tail) flush(now); },
  };
}
