// ───────────────────────── 그리기: 덩이(글자·박 칸·한글 소리·우리말), 결과 ─────────────────────────
function jaEl(markup, furi = store.settings.furi) {
  const span = h('span', { lang: 'ja' });
  for (const t of furiParse(String(markup).replace(/\+/g, ''))) { if (t.r && furi) span.append(h('ruby', null, t.b, h('rt', { text: t.r }))); else span.append(t.b); }
  return span;
}
// 우리말 사이에 섞인 일본어를 lang=ja 로 감싸기(글꼴을 일본어로)
const JA_RUN = /[぀-ヿ㐀-䶿一-鿿々〆ヶ〜]+/g;
function mixEl(text, tag = 'span', props = null) {
  const el = h(tag, props); let last = 0;
  for (const m of String(text).matchAll(JA_RUN)) { if (m.index > last) el.append(text.slice(last, m.index)); el.append(h('span', { lang: 'ja', text: m[0] })); last = m.index + m[0].length; }
  if (last < text.length) el.append(text.slice(last));
  return el;
}
// 박 칸: 한 칸이 한 박. pitch 높낮이(0·1 배열), jpFrom 이 칸부터 조사, slips 틀린 박의 자리들, kata 가타카나로 적을 박들
//  높은 칸 위에 선을 긋고, 올라가는 곳과 떨어지는 곳에서 꺾는다. 앞 덩이의 끝(prev)과 이어서 본다
function beatsEl(ms, { pitch = null, jpFrom = 99, slips = null, kata = null, prev = null, blank = false } = {}) {
  const box = h('span', { class: 'beats', lang: 'ja', 'aria-hidden': 'true' });
  ms.forEach((m, i) => {
    const hi = pitch && pitch[i], cls = ['bt'];
    if (m.kind) cls.push('soft');
    if (!blank && m.m.length > 1) cls.push('two');
    if (i >= jpFrom) cls.push('p');
    if (hi) { cls.push('h'); if ((i ? !pitch[i - 1] : prev === 0)) cls.push('rise'); if (i < ms.length - 1 && !pitch[i + 1]) cls.push('fall'); }
    if (slips && slips.has(i)) cls.push('slip');
    box.append(h('span', { class: cls.join(' '), text: blank ? '' : kata && kata[i] ? toKata(m.m) : m.m }));
  });
  return box;
}
// 덩이의 박마다 가타카나로 적힌 것인지
const kataOf = c => { const out = []; for (const [m, k] of moraSplit(furiKana(c.ja))) if (!/^[\s、。？！]$/.test(m)) out.push(k); return out; };
// 덩이 하나. mark { st 'ok'·'near'·'sub'·'miss', jp 조사가 틀림, slips [{ i }], heard }
function chunkEl(s, i, { mark = null, beat = store.settings.beat, yomi = store.settings.yomi, ko = true, pitch = null } = {}) {
  const c = s.chunks[i], ms = chunkMoras(c), wm = wordMoras(c), T = store.settings, col = h('div', { class: 'ck' + (c.pred ? ' pred' : '') + (mark ? ' ' + mark.st : ''), dataset: { c: i } });
  const kanaOnly = !hasKanji(c.ja), sl = mark && mark.slips && mark.slips.length ? new Set(mark.slips.map(x => x.i)) : null;
  col.append(h('div', { class: 'ck-j' }, jaEl(c.ja, T.furi && !(beat && !kanaOnly)), c.jp ? h('b', { class: 'p' + (mark && mark.jp ? ' jpbad' : ''), lang: 'ja', text: c.jp }) : null));
  if (beat) col.append(beatsEl(ms, { pitch: pitch && pitch[i], jpFrom: wm, slips: sl, kata: kataOf(c) }));
  if (yomi) col.append(h('div', { class: 'ck-y', text: chunkYomi(c) }));
  if (ko && c.ko) col.append(h('div', { class: 'ck-k' }, c.ko, c.kp && c.kp[0] !== '(' ? h('b', { class: 'p', text: c.kp }) : null));
  if (mark && mark.heard) col.append(h('div', { class: 'ck-h' }, h('span', { lang: 'ja', text: mark.heard })));
  return col;
}
// 문장 전체. r 채점 결과가 있으면 덩이마다 표시
function sentEl(s, { r = null, size = '', beat, yomi, ko } = {}) {
  const p = accentOf(s.of || s), pitch = p && s.of ? p.slice(s.a, s.a + s.chunks.length) : p, o = { pitch };
  if (beat != null) o.beat = beat; if (yomi != null) o.yomi = yomi; if (ko != null) o.ko = ko;
  return h('div', { class: 'sent' + (size ? ' ' + size : '') }, s.chunks.map((c, i) => chunkEl(s, i, Object.assign({ mark: r && r.chunks[i] ? r.chunks[i] : null }, o))));
}
// 짝 낱말 한 칸(단추로도 쓴다). pitch 가 낱말보다 한 박 길면 뒤에 붙인 が 까지 그린다(높낮이 짝: 어디서 떨어지는지는 뒤에 말이 붙어야 들린다)
function pairEl(w, { ko = true, pitch = null } = {}) {
  const ms = morasOf(w.kana), n = ms.length, more = pitch && pitch.length > n;
  return [h('span', { class: 'ck-j', lang: 'ja' }, w.text, more ? h('b', { class: 'p', text: 'が' }) : null), beatsEl(more ? [...ms, { m: 'が', kind: '' }] : ms, { pitch, jpFrom: more ? n : 99, kata: [...moraSplit(w.kana)].map(x => x[1]) }), ko ? h('small', { text: w.ko }) : ''];
}
const VERDICT_CLS = r => (r.good ? 'good' : r.score >= 55 ? 'near' : 'bad');
// 결과: 점수 + 들린 말 + 고칠 점
function resultEl(r, { tips = true, onDispute = null } = {}) {
  const box = h('div', { class: 'result', role: 'status' });
  box.append(h('div', { class: 'r-h ' + VERDICT_CLS(r) }, r.unsure ? null : h('span', { class: 'num', text: String(r.score) }), h('b', { text: r.verdict })));
  if (r.heard && !r.good && !r.same) box.append(h('p', { class: 'heard' }, '들린 말 ', h('span', { lang: 'ja', text: r.heard })));
  if (tips && r.tips.length) box.append(h('ul', { class: 'tips' }, r.tips.map(t => mixEl(t.text, 'li'))));
  if (onDispute && !r.good && !r.unsure) box.append(h('button', { class: 'btn quiet dispute', type: 'button', onclick: onDispute }, icEl('check', 18), h('span', null, '맞게 말했어요')));
  return box;
}
function topBar(title, { back = () => goBack(), icon = 'back', label = '뒤로', right = null, brand = false } = {}) {
  return h('header', { class: 'top' + (brand ? ' brand' : '') }, brand ? null : h('button', { class: 'iconbtn', type: 'button', id: 'btnBack', 'aria-label': label, onclick: back, html: ic(icon) }), h('h1', { text: title }), right);
}
function screen(id, ...kids) {
  const app = $('#app');
  TTS.stop(); stopListen(true);
  const el = h('main', { id, class: 'screen' }, ...kids);
  app.replaceChildren(el);
  window.scrollTo(0, 0);
  return el;
}
