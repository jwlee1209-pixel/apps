// ───────────────────────── 가나 표·가나 문제 ─────────────────────────
const KV = { kata: false };
function showKana() {
  const body = screen('kana', '가나');
  const got = k => store.kana[k] && store.kana[k].b >= 2;
  const total = KANA_LIST.length * 2, have = Object.keys(store.kana).filter(got).length;
  body.append(h('p', { class: 'lead2', text: `히라가나·가타카나 ${total}자 가운데 ${have}자를 익혔습니다. 글자를 누르면 소리가 납니다.` }));
  const holder = h('div');
  const draw = () => {
    holder.textContent = '';
    const conv = k => (KV.kata ? toKata(k) : k);
    const sec = (title, rows, cols) => {
      holder.append(h('div', { class: 'unit-h' }, h('b', { text: title })));
      const grid = h('div', { class: 'kgrid' + (cols === 3 ? ' kgrid--3' : '') });
      for (const [ks, ko] of rows) {
        const kk = cols === 3 ? ks : [...ks];
        kk.forEach((k, i) => {
          if (k === '　') { grid.append(h('div', { class: 'kcell empty', 'aria-hidden': 'true' })); return; }
          const kc = conv(k);
          grid.append(h('button', { class: 'kcell' + (got(kc) ? ' got' : ''), type: 'button', 'aria-label': `${kc} ${cols === 3 ? ko[i] : [...ko][i]}`, onclick: () => TTS.speak(kc) },
            h('b', { lang: 'ja', text: kc }), h('span', { text: cols === 3 ? ko[i] : [...ko][i] })));
        });
      }
      holder.append(grid);
    };
    sec('기본', KANA_ROWS, 5);
    sec('탁음·반탁음', KANA_DAKU, 5);
    sec('요음', KANA_YOON.map(r => [r.map(x => x[0]), r.map(x => x[1])]), 3);
  };
  body.append(seg([[false, 'ひらがな 히라가나'], [true, 'カタカナ 가타카나']], KV.kata, v => { KV.kata = v; draw(); }, '글자 고르기'));
  body.append(h('div', { style: 'margin:12px 0 0' }, h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'kPractice', text: '가나 문제 풀기 (15문제)', onclick: () => {
    const learned = Object.keys(store.kana).filter(k => (isKata(k[0]) === KV.kata));
    const base = KANA_LIST.filter(x => x.set === 'basic').map(x => (KV.kata ? toKata(x.k) : x.k));
    const pool = learned.length >= 8 ? learned : base;
    startPractice(`${KV.kata ? '가타카나' : '히라가나'} 문제`, shuffle(pool).slice(0, 15).map(k => ({ t: 'kq', k })));
  } })));
  body.append(holder);
  draw();
}
