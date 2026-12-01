// ───────────────────────── 그리기: 후리가나·나란히 줄·낱말 카드 ─────────────────────────
// 후리가나 표기 → 요소(furi 가 참이면 한자 위에 작은 읽기)
function jaEl(markup, furi = store.settings.furi) {
  const span = h('span', { lang: 'ja' });
  for (const t of furiParse(String(markup).replace(/\+/g, ''))) {
    if (t.r && furi) span.append(h('ruby', null, t.b, h('rt', { text: t.r })));
    else span.append(t.b);
  }
  return span;
}
// 우리말 사이에 섞인 일본어를 lang=ja 로 감싸기(글꼴·글자 모양을 일본어로)
const JA_RUN = /[぀-ヿ㐀-䶿一-鿿々〆ヶ〜]+/g;
function mixEl(text, tag = 'span', props = null) {
  const el = h(tag, props);
  let last = 0;
  for (const m of String(text).matchAll(JA_RUN)) {
    if (m.index > last) el.append(text.slice(last, m.index));
    el.append(h('span', { lang: 'ja', text: m[0] }));
    last = m.index + m[0].length;
  }
  if (last < text.length) el.append(text.slice(last));
  return el;
}
// 나란히 줄: 덩이마다 위 일본어(+ 한글 소리), 아래 우리말. 조사는 주홍, 서술어는 쪽빛
//  blank: 조사를 가릴 덩이, reveal: 가린 조사 보이기, slots: 문장 만들기 빈자리(덩이별 요소)
//  gloss: 아래 줄이 덩이 풀이가 아니라 배운 낱말 뜻(애니 자막), tail: 조사 뒤 기호(！…)
function nrEl(sent, { blank = -1, reveal = false, size = '', mark = -1, slots = null, gloss = false, yomi = store.settings.yomi, furi = store.settings.furi } = {}) {
  const box = h('div', { class: 'nr' + (size ? ' nr--' + size : '') });
  sent.chunks.forEach((c, i) => {
    const isBlank = i === blank;
    const col = h('div', { class: 'nr-c' + (c.pred ? ' is-pred' : '') + (i === mark || isBlank ? ' is-mark' : '') });
    if (slots) col.append(slots[i]);
    else {
      col.append(h('div', { class: 'nr-j' }, jaEl(c.ja, furi),
        c.jp ? h('b', { class: 'p' + (isBlank ? ' p--blank' : ''), lang: 'ja', text: isBlank && !reveal ? '？' : c.jp }) : null, c.tail || null));
      if (yomi) col.append(h('div', { class: 'nr-y', text: isBlank && !reveal ? kanaHangul(furiKana(c.ja, true)) + ' ?' : chunkYomi(c) }));
    }
    col.append(h('div', { class: 'nr-k' + (gloss ? ' nr-k--gl' : '') }, c.ko, c.kp ? h('b', { class: 'p' + (c.kp[0] === '(' ? ' p--faint' : ''), text: c.kp }) : null));
    box.append(col);
  });
  return box;
}
// 덩이 하나(문장 만들기 카드·빈자리 채우기): 조사는 주홍
function chunkEl(markup, furi = store.settings.furi) {
  const c = parseSent(markup + '/x').chunks[0];
  return h('span', { lang: 'ja' }, jaEl(c.ja, furi), c.jp ? h('b', { class: 'p', text: c.jp }) : null);
}
// 낱말 읽기 줄: (한자가 있으면) 가나 + (설정에 따라) 한글 소리
function yomiEl(w, { kana = true } = {}) {
  return h('div', { class: 'yomi' }, kana && hasKanji(w.ja) ? h('span', { lang: 'ja', text: w.kana }) : null, store.settings.yomi ? w.yomi : null);
}
// 낱말 카드(새 낱말·낱말 풀이). detail: 활용표·단원까지
function wordCard(w, { detail = false } = {}) {
  const txt = furiText(w.ja);
  const card = h('div', { class: 'card' });
  card.append(h('div', { class: 'word' },
    h('div', null, h('div', { class: 'big-ja' + bigCls(txt), lang: 'ja', text: txt }), yomiEl(w)),
    sayBtn(() => sayWord(w), { big: true, label: '낱말 듣기' })));
  card.append(h('p', { class: 'mean', text: w.mean }));
  const facts = h('div', { class: 'facts' });
  const g = groupName(w);
  if (g) facts.append(h('div', null, h('span', { class: 'k', text: '갈래' }), g));
  if (w.hanja) {
    const warn = w.hanja[0] === '!';
    facts.append(h('div', null, h('span', { class: 'k', text: '한자어' }),
      h('span', { class: 'bridge' + (warn ? ' bridge--warn' : '') }, h('span', { lang: 'ja', text: furiText(w.ja).replace(/[ぁ-ん]+$/, '') }), ' ', w.hanja.replace('!', '')),
      warn ? ' 우리말 한자음과 뜻이 다릅니다' : ' 우리 한자음과 같은 뿌리'));
  }
  const kj = kanjiOf(w.ja).filter(([, v]) => v);
  if (kj.length) facts.append(h('div', null, h('span', { class: 'k', text: '한자 풀이' }), kj.map(([k, v], i) => [i ? ' · ' : '', h('span', { lang: 'ja', text: k }), ' ' + v])));
  if (w.note) facts.append(mixEl(w.note, 'div', { class: 'wnote' }));
  if (facts.children.length) card.append(facts);
  if (w.ex) card.append(h('div', { class: 'ex' }, h('div', { class: 'ex-head' }, h('span', { text: '예문' }), sayBtn(() => saySent(w.ex), { label: '예문 듣기' })), nrEl(w.ex)));
  if (detail && (w.kind === 'v' || w.kind === 'i' || w.kind === 'na')) card.append(h('div', { class: 'ex' }, h('div', { class: 'ex-head' }, h('span', { text: '활용' })), conjTableEl(w)));
  return card;
}
// 활용표: 줄마다 꼴 이름 · 일본어(위) + 우리말(아래) · 듣기
function conjTableEl(w) {
  return h('div', { class: 'ctab' }, jaTable(w).filter(r => r.f !== 'dict').map(r => h('div', { class: 'crow', dataset: { f: r.f } },
    mixEl(r.name, 'span', { class: 'nm' }),
    h('span', { class: 'cj' }, jaEl(r.ja, true), h('small', { text: r.ko })),
    sayBtn(() => sayJa(r.ja), { label: `${furiText(r.ja)} 듣기` }))));
}
function wordSheet(w) {
  sheet('', (box, close) => {
    box.append(wordCard(w, { detail: true }));
    const U = unitOf(w.id), learned = store.units[U.i] != null;
    const c = store.cards[w.id];
    box.append(h('p', { class: 'hint', text: `${U.no}단원 ${U.title}` + (c ? ` · 복습 상자 ${c.b} · ${c.n}번 풀어 ${c.n - (c.w || 0)}번 맞힘` : learned ? '' : ' · 아직 배우지 않은 단원') }));
    const row = h('div', { class: 'row', style: 'margin-top:12px' });
    if (!learned && U.i !== store.next) row.append(h('button', { class: 'btn', type: 'button', text: '이 단원 배우기', onclick: () => { close(); startSession({ unit: U.i }); } }));
    row.append(h('button', { class: 'btn btn--primary', type: 'button', text: '닫기', onclick: close }));
    box.append(row);
  });
}
const bigCls = t => (t.length > 8 ? ' longer' : t.length > 5 ? ' long' : '');
const levelOf = id => { const c = store.cards[id]; return c ? Math.max(1, c.b || 0) : 0; };
