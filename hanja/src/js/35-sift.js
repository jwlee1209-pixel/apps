// ───────────────────────── 아는 글자 빼기: 아직 안 본 글자를 열두 자씩 훑는다 ─────────────────────────
const siftLine = r => `아는 글자 ${comma(r[0])}자를 뺐어요.${r[1] ? ` 모르는 글자 ${comma(r[1])}자는 새 글자로 먼저 나와요.` : ''}`;
function startSift() {
  const L = newChars(store).filter(o => !store.want.includes(o.c)); if (!L.length) { toast('아직 안 본 글자가 없어요.'); return; }
  runQueue(range(0, Math.ceil(L.length / SIFT_N)).map(i => ({ t: 'sift', list: L.slice(i * SIFT_N, i * SIFT_N + SIFT_N) })), { title: '아는 글자 빼기' });
}
