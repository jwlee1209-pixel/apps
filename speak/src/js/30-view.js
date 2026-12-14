// ───────────────────────── 화면 조각: 소리 악보(문장)·결과·억양 그림·단추 ─────────────────────────
// 소리 악보: 강세 음절은 굵고 보라색으로 살짝 위에, 약한 음절은 흐리게, 이어 말하기는 ‿ 호, 쉬는 곳은 세로 막대, 끝 억양은 화살표
function arrowEl(dir) { return h('span', { class: 'ar ar-' + (dir === '↗' ? 'up' : 'down'), title: dir === '↗' ? '끝을 올려요' : '끝을 내려요', html: ic(dir === '↗' ? 'up' : 'down', 18) }); }
function scoreEl(P, o = {}) {
  const marks = o.marks || null;
  const box = h('p', { class: 'score' + (o.size ? ' score-' + o.size : ''), lang: 'en' });
  let grp = null;   // 이어 말하는 낱말은 한 줄에(줄이 바뀌지 않게)
  P.words.forEach((w, i) => {
    const el = h('span', { class: 'w' + (marks ? ' m-' + marks[i] : '') });
    for (const p of w.parts) el.append(h('span', { class: p.st ? 's' : 'u' }, p.s));
    if (w.arrow && (o.arrows !== false)) el.append(arrowEl(w.arrow));
    if (w.link && !grp) { grp = h('span', { class: 'grp' }); box.append(grp); }
    (grp || box).append(el);
    if (i === P.words.length - 1) return;
    if (w.link) { grp.append(h('span', { class: 'lk', 'aria-hidden': 'true' })); return; }
    grp = null;
    box.append(' ');
    if (w.pause) box.append(h('span', { class: 'ps', 'aria-hidden': 'true' }), ' ');
  });
  return box;
}
// 보통 글자로 쓴 문장(내 문장) → 소리 악보 꼴(강세 표시 없이)
function plainSent(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).map(t => ({ t, parts: [{ s: t, st: false }], link: false, pause: false, arrow: '' }));
  return { words, text: words.map(w => w.t).join(' '), end: /\?\s*$/.test(text) ? '↗' : '↘', q: /\?\s*$/.test(text) };
}
// 소리 단추(듣는 중이면 멈춤으로)
function playBtn(getText, o = {}) {
  const b = h('button', { class: 'btn ' + (o.cls || 'ghost'), type: 'button', 'aria-label': o.label || '듣기' });
  const draw = (on, txt) => {
    const mine = on && txt === getText() && b.dataset.rate === String(PLAY.rate || '');
    b.innerHTML = '';
    b.append(icEl(mine ? 'stop' : (o.slow ? 'slow' : 'sound'), 20));
    if (o.text !== '') b.append(h('span', null, mine ? '멈춤' : o.text || '듣기'));
    b.classList.toggle('on', !!mine);
  };
  b.dataset.rate = String(o.slow ? 'slow' : 'norm');
  b.addEventListener('click', () => {
    if (PLAY.on && PLAY.text === getText() && PLAY.rate === b.dataset.rate) { stopSpeak(); return; }
    speak(getText(), o.slow ? store.settings.slow : store.settings.rate, b.dataset.rate);
    if (o.after) o.after();
  });
  const watch = (on, txt) => { if (!b.isConnected) { PLAY.watch.delete(watch); return; } draw(on, txt); };
  PLAY.watch.add(watch);
  draw(PLAY.on, PLAY.text);
  return b;
}
// 결과: 점수 + 들린 글 + 고칠 점
function resultEl(r, P) {
  const lv = r.score >= 75 ? 'ok' : r.score >= 55 ? 'near' : 'bad';
  const box = h('div', { class: 'result lv-' + lv, role: 'status' });
  box.append(h('div', { class: 'rhead' }, h('b', { class: 'rnum' }, String(r.score)), h('span', { class: 'rverd' }, r.verdict)));
  if (r.heard) box.append(h('p', { class: 'heard' }, h('span', { class: 'lbl' }, '들린 말 '), h('span', { lang: 'en' }, `“${r.heard}”`)));
  if (r.tips.length) box.append(h('ul', { class: 'tips' }, r.tips.map(t => h('li', null, t.text))));
  else if (r.score >= 90) box.append(h('p', { class: 'tipok' }, '낱말이 모두 또렷하게 들렸어요.'));
  return box;
}
// 억양 그림: 내 목소리(보라) + 원어민(회색 점선, 있으면). 칸마다 반음 값
function pitchSvg(mine, model, want) {
  const W = 320, H = 110, pad = 10;
  const all = [...mine, ...(model || [])].filter(v => v != null);
  const lo = Math.min(-6, ...all), hi = Math.max(6, ...all);
  const y = v => H - pad - ((v - lo) / (hi - lo)) * (H - 2 * pad);
  const path = arr => {
    let d = '', pen = false;
    arr.forEach((v, i) => {
      if (v == null) { pen = false; return; }
      const x = pad + (i / Math.max(1, arr.length - 1)) * (W - 2 * pad);
      d += (pen ? 'L' : 'M') + x.toFixed(1) + ' ' + y(v).toFixed(1) + ' ';
      pen = true;
    });
    return d;
  };
  const svg = `<svg viewBox="0 0 ${W} ${H}" class="pitch" role="img" aria-label="억양 곡선">
    <line x1="${pad}" x2="${W - pad}" y1="${y(0)}" y2="${y(0)}" class="pz"/>
    ${model && model.length ? `<path d="${path(model)}" class="pm"/>` : ''}
    <path d="${path(mine)}" class="pu"/>
  </svg>`;
  return h('div', { class: 'pitchbox' }, h('div', { html: svg }),
    h('div', { class: 'plegend' }, h('span', { class: 'k ku' }, '내 목소리'), model && model.length ? h('span', { class: 'k km' }, '원어민') : h('span', { class: 'k' }, `기대하는 끝 억양 ${want === '↗' ? '↗ 올림' : '↘ 내림'}`)));
}
// 위쪽 줄(뒤로·제목·오른쪽 단추)
function topBar(title, o = {}) {
  return h('header', { class: 'top' },
    o.back ? h('button', { class: 'iconbtn', type: 'button', 'aria-label': o.backLabel || '뒤로', onclick: o.back, html: ic(o.backIcon || 'back') }) : h('span', { class: 'iconpad' }),
    h('h1', { class: 'ttl' }, title),
    o.right || h('span', { class: 'iconpad' }));
}
function screen(id, ...kids) {
  const app = $('#app');
  stopSpeak();
  stopListen();
  stopRecord();
  app.innerHTML = '';
  const el = h('main', { id, class: 'screen' }, ...kids);
  app.append(el);
  window.scrollTo(0, 0);
  return el;
}
