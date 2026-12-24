// ───────────────────────── 들린 글 잇기 ─────────────────────────
// 인식기가 주는 조각들을 한 글로. 안드로이드 크롬은 앞 글을 되풀이해 늘려 가며 주기도 하고(“how”, “how are”, “how are you”)
// 같은 글을 두 번 주기도 해서, 앞 조각을 품은 조각이 오면 바꿔 넣는다
function joinHeard(parts) {
  const out = [];
  for (const p of parts || []) {
    const t = squash(p);
    if (!t) continue;
    const a = t.toLowerCase(), last = out[out.length - 1], b = last ? last.toLowerCase() : null;
    if (b != null) {
      if (a === b) continue;
      if (a.startsWith(b) && (a.length === b.length || /[\s.,?!]/.test(a[b.length]) || hasHangul(a))) { out[out.length - 1] = t; continue; }
      if (b.startsWith(a + ' ')) continue;
    }
    out.push(t);
  }
  return out.join(' ');
}
