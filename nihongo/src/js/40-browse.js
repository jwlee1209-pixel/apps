// ───────────────────────── 단어장·조사·활용·문장 ─────────────────────────
function topBar(title, extra) {
  return h('header', { class: 'top' },
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': '뒤로', html: ic('back'), onclick: () => goBack() }),
    h('h1', { text: title }), extra || null);
}
function screen(id, title, extra) {
  const app = $('#app');
  app.textContent = '';
  const body = h('div', { class: 'body' });
  app.append(h('section', { class: 'screen', id }, topBar(title, extra), body));
  return body;
}
const maxUnit = () => Math.max(0, store.next - 1);
const learnedWords = () => WORDS.filter(w => store.cards[w.id]);

// ── 단어장 ──
const WV = { q: '', filter: 'all' };
function showWords() {
  const body = screen('words', '단어장');
  const n = learnedWords().length;
  body.append(h('p', { class: 'lead2', text: `${UNITS.length}단원 ${WORDS.length}낱말 가운데 ${n}개를 배웠습니다. 낱말을 누르면 풀이·예문·활용이 나옵니다.` }));
  const input = h('input', { class: 'search', type: 'search', placeholder: '일본어·읽기·뜻으로 찾기', 'aria-label': '낱말 찾기', value: WV.q });
  const list = h('div');
  const draw = () => {
    list.textContent = '';
    const q = WV.q.trim(), qh = toHira(q);
    let shown = 0;
    for (const U of UNITS) {
      const ws = U.words.map(id => WORD[id]).filter(w => {
        if (WV.filter === 'learned' && !store.cards[w.id]) return false;
        if (WV.filter === 'weak' && !(store.cards[w.id] && (store.cards[w.id].w || 0) > 0 && store.cards[w.id].b <= 3)) return false;
        if (!q) return true;
        return w.id.includes(q) || w.kana.includes(qh) || w.mean.includes(q) || w.yomi.includes(q) || (w.hanja && w.hanja.includes(q));
      });
      if (!ws.length) continue;
      shown += ws.length;
      const done = U.words.filter(id => store.cards[id]).length;
      list.append(h('div', { class: 'unit-h' }, h('b', null, `${U.no}. ${U.title}`), h('small', { class: 'num', text: `${done}/${U.words.length}` })));
      list.append(h('div', { class: 'list' }, ws.map(w => h('button', { class: 'wrow', type: 'button', onclick: () => wordSheet(w) },
        h('span', null, h('span', { class: 'ja' }, jaEl(w.ja)), store.settings.yomi ? h('span', { class: 'yo', text: w.yomi }) : null),
        h('span', { class: 'm', text: w.mean }),
        h('i', { class: 'lv lv--' + levelOf(w.id), title: store.cards[w.id] ? `복습 상자 ${store.cards[w.id].b}` : '아직 안 배움' })))));
    }
    if (!shown) list.append(h('p', { class: 'hint', text: WV.filter === 'weak' ? '틀린 적 있는 낱말이 없습니다.' : '찾는 낱말이 없습니다.' }));
  };
  input.addEventListener('input', () => { WV.q = input.value; draw(); });
  body.append(input, h('div', { style: 'margin-top:10px' }, seg([['all', '전체'], ['learned', '배운 것'], ['weak', '헷갈린 것']], WV.filter, v => { WV.filter = v; draw(); }, '낱말 고르기')), list);
  draw();
}

// ── 조사 ──
function showParticles() {
  const body = screen('particles', '조사');
  body.append(h('p', { class: 'lead2', text: '일본어 조사는 대부분 우리말 조사와 한 짝입니다. 짝이 다른 곳(に乗る = 을/를 타다 등)만 따로 익히면 됩니다.' }));
  body.append(h('div', { class: 'list' }, PARTICLES.map((P, i) => h('button', { class: 'prow', type: 'button', onclick: () => go('particle', i) },
    h('span', { class: 'pg', lang: 'ja', text: P.p }), h('span', null, h('b', null, P.ko + (P.read ? ` · ‘${P.read}’로 읽음` : '')), h('small', { text: P.sum })), h('span', { html: ic('next') })))));
}
function showParticle(i) {
  const P = PARTICLES[i];
  const body = screen('particle', `${P.p} = ${P.ko}`);
  body.append(h('h2', { class: 'h2' }, h('span', { lang: 'ja', style: 'color:var(--shu)', text: P.p }), ` ${P.ko}`), h('p', { class: 'lead2', text: P.sum + (P.read ? ` (조사로 쓸 때 ‘${P.read}’로 읽습니다)` : '') }));
  P.pts.forEach(([t], j) => {
    const S = P.sents[j];
    body.append(h('div', { class: 'point' }, mixEl(t, 'p'), h('div', { class: 'card' }, h('div', { class: 'ex-head', style: 'margin:0 0 8px' }, h('span', { text: sentKo(S) }), sayBtn(() => saySent(S))), nrEl(S))));
  });
  if (P.warn) body.append(mixEl(P.warn, 'div', { class: 'note note--shu' }));
  const pool = P.p.length <= 2 ? sentsWithParticle(P.p, maxUnit()) : [];
  const all = pool.length >= 4 ? pool : P.p.length <= 2 ? sentsWithParticle(P.p) : [];
  if (all.length >= 3) {
    body.append(h('div', { style: 'margin-top:18px' }, h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'pPractice', onclick: () => {
      const picks = shuffle(all).slice(0, 8);
      startPractice(`조사 ${P.p} 연습`, picks.map(S => (S.i != null && SENTS[S.i] === S ? { t: 'part', s: S.i, want: P.p } : { t: 'part', src: S.src, want: P.p })));
    } }, `${P.p} 연습하기 (${Math.min(8, all.length)}문제)`)));
  }
}

// ── 활용 ──
const CV = { id: '食べる', all: false };
function showConj() {
  const body = screen('conj', '활용');
  body.append(h('h2', { class: 'h2', text: '동사 세 그룹' }));
  const rules = [
    ['1그룹', '끝소리를 바꿉니다. 書く → 書きます·書かない·書いて', '대부분의 동사. る로 끝나도 바로 앞이 あ·う·お단이면 1그룹(乗る·作る). 帰る·入る·走る·知る는 예외로 1그룹.'],
    ['2그룹', 'る를 떼고 붙입니다. 食べる → 食べます·食べない·食べて', 'る 바로 앞이 い단·え단(見る·起きる·食べる·寝る).'],
    ['3그룹', 'する와 来る 둘뿐. します·しない·して / 来(き)ます·来(こ)ない·来(き)て', '勉強する처럼 する가 붙은 말도 3그룹.'],
  ];
  const ruleList = (id, rows) => h('div', { class: 'list', id }, rows.map(([a, b, c]) => h('div', { class: 'prow', style: 'grid-template-columns:64px 1fr;cursor:default' }, mixEl(a, 'span', { class: 'pg', style: 'font-family:var(--sans);font-size:16px;font-weight:900;color:var(--ai)' }), h('span', null, mixEl(b, 'b'), mixEl(c, 'small')))));
  body.append(ruleList('ruleV', rules));
  body.append(h('h2', { class: 'h2', style: 'margin-top:22px', text: '형용사 두 가지' }));
  body.append(ruleList('ruleA', [
    ['い형', '끝의 い를 바꿉니다. 高い → 高くないです·高かったです·高くて', 'です와 명사 앞은 그대로(高いです·高い時計). いい만 よ로 바뀝니다(よくないです·よかったです).'],
    ['な형', '낱말은 그대로 두고 뒤를 바꿉니다. 静か → 静かじゃないです·静かでした·静かで', '명사 앞에는 な(静かな町). きれい·嫌い는 い로 끝나도 な형용사.'],
  ]));
  body.append(h('h2', { class: 'h2', style: 'margin-top:22px', text: '활용표' }));
  const cands = WORDS.filter(w => w.kind !== 'n');
  const sel = h('select', { class: 'search', 'aria-label': '낱말 고르기', onchange: e => { CV.id = e.target.value; drawTable(); } },
    ['v', 'i', 'na'].map(k => h('optgroup', { label: { v: '동사', i: 'い형용사', na: 'な형용사' }[k] }, cands.filter(w => w.kind === k).map(w => h('option', { value: w.id, selected: w.id === CV.id || null, text: `${furiText(w.ja)} (${w.kana}) ${w.head}${store.cards[w.id] ? '' : ' · 안 배움'}` })))));
  const tableBox = h('div', { style: 'margin-top:10px' });
  const drawTable = () => {
    const w = WORD[CV.id];
    tableBox.replaceChildren(h('p', { class: 'hint', style: 'margin:0 0 6px' }, groupName(w) + ' · ' + w.mean), h('div', { class: 'card', style: 'padding:6px 16px' }, conjTableEl(w)));
  };
  body.append(sel, tableBox);
  drawTable();
  body.append(h('h2', { class: 'h2', style: 'margin-top:22px', text: '연습' }));
  const words = conjWords(store.cards);
  body.append(h('p', { class: 'lead2', text: words.length ? `배운 동사·형용사 ${words.length}개로 연습합니다.` : '아직 배운 동사가 없어 앞 단원 동사로 연습합니다.' }));
  body.append(h('div', { class: 'field' }, seg([[false, '배운 꼴만'], [true, '모든 꼴']], CV.all, v => { CV.all = v; }, '활용 고르기')));
  body.append(h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'cPractice', text: '활용 연습하기 (10문제)', onclick: () => {
    const pool = words.length >= 3 ? words : WORDS.filter(w => w.unit <= 12 && w.kind !== 'n');
    const doneNo = CV.all ? 99 : Math.max(13, UNITS[maxUnit()].no);
    const steps = [];
    for (const w of shuffle(pool)) {
      const fs = conjForms(w, doneNo);
      if (!fs.length) continue;
      steps.push({ t: 'conj', id: w.id, f: fs[Math.floor(Math.random() * fs.length)] });
      if (steps.length >= 10) break;
    }
    startPractice('활용 연습', steps);
  } }));
}

// ── 문장 ──
function showSents() {
  const body = screen('sents', '문장');
  body.append(h('p', { class: 'lead2', text: '일본어와 우리말은 덩이 차례가 같습니다. 위아래를 맞대어 읽고, 조사(주홍)와 서술어(쪽빛)만 눈여겨보세요.' }));
  const upto = maxUnit();
  body.append(h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'stPractice', text: '문장 만들기 연습 (5문제)', onclick: () => {
    const pool = SENTS.filter(s => s.unit <= Math.max(upto, 1) && s.chunks.length >= 3 && s.chunks.length <= 6);
    startPractice('문장 만들기 연습', shuffle(pool).slice(0, 5).map(s => ({ t: 'build', s: s.i })));
  } }));
  // 애니·실시간 자막에서 모은 문장
  if (store.saved.length) {
    const box = h('details', { open: true, id: 'savedBox' }, h('summary', { class: 'unit-h', style: 'cursor:pointer' }, h('b', { text: '모은 문장' }), h('small', { class: 'num', text: `${store.saved.length}개` })));
    const card = h('div', { class: 'card' });
    const draw = () => {
      card.replaceChildren();
      if (!store.saved.length) { card.append(h('p', { class: 'hint', style: 'margin:0', text: '모은 문장이 없습니다.' })); return; }
      store.saved.forEach((x, i) => card.append(h('div', { class: 'sent-item' },
        x.ch ? nrEl(savedSent(x), { size: 'sm', gloss: true }) : h('p', { class: 'sja', lang: 'ja', text: x.ja }),
        x.ko ? h('p', { class: 'sko', text: x.ko }) : null,
        h('div', { class: 'bar' }, h('span', { class: 'hint', style: 'margin:0 auto 0 0', text: x.from }),
          h('button', { class: 'iconbtn', type: 'button', 'aria-label': '지우기', html: ic('trash'), onclick: () => { store.saved.splice(i, 1); save(); draw(); } }),
          sayBtn(() => TTS.speak(x.ja))))));
    };
    draw();
    box.append(card);
    body.append(box);
  }
  for (const U of UNITS) {
    const open = U.i <= Math.max(upto, 0) + (store.units[U.i] == null ? 0 : 1) && U.i >= Math.max(0, upto - 1);
    const d = h('details', { open: open || null }, h('summary', { class: 'unit-h', style: 'cursor:pointer' }, h('b', null, `${U.no}. ${U.title}`), h('small', { text: store.units[U.i] != null ? '배움' : '' })));
    const card = h('div', { class: 'card' });
    for (const S of U.sents) card.append(h('div', { class: 'sent-item' }, nrEl(S, { size: 'sm' }), h('div', { class: 'bar' }, sayBtn(() => saySent(S)))));
    d.append(card);
    body.append(d);
  }
}
