// ───────────────────────── 화면 조각: 소리 악보(문장)·결과·억양 그림·단추 ─────────────────────────
// 소리 악보: 강세 음절은 굵고 보라색으로 살짝 위에, 약한 음절은 흐리게, 이어 말하기는 ‿ 호, 쉬는 곳은 세로 막대, 끝 억양은 화살표
function arrowEl(dir) { return h('span', { class: 'ar ar-' + (dir === '↗' ? 'up' : 'down'), title: dir === '↗' ? '끝을 올려요' : '끝을 내려요', html: ic(dir === '↗' ? 'up' : 'down', 18) }); }
function scoreEl(P, o = {}) {
  const marks = o.marks || null;
  const box = h('p', { class: 'score' + (o.size ? ' score-' + o.size : ''), lang: 'en' });
  let grp = null, pg = null;   // 이어 말하는 낱말은 한 줄에(줄이 바뀌지 않게), 핵심 패턴 낱말은 보라색 띠(pg) 안에
  P.words.forEach((w, i) => {
    const el = h('span', { class: 'w' + (marks ? ' m-' + marks[i] : '') });
    for (const p of w.parts) el.append(h('span', { class: p.st ? 's' : p.n ? 'n' : 'u' }, p.s));
    if (w.arrow && (o.arrows !== false)) el.append(arrowEl(w.arrow));
    let host = box;
    if (w.pat) { if (!pg) { pg = h('span', { class: 'ptg' }); box.append(pg); } host = pg; } else pg = null;
    if (w.link && !grp) { grp = h('span', { class: 'grp' }); host.append(grp); }
    (grp || host).append(el);
    if (i === P.words.length - 1) return;
    if (w.link) { grp.append(h('span', { class: 'lk', 'aria-hidden': 'true' })); return; }
    grp = null;
    const gap = w.pat && P.words[i + 1].pat ? pg : box;
    gap.append(' ');
    if (w.pause) gap.append(h('span', { class: 'ps', 'aria-hidden': 'true' }), ' ');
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
function resultEl(r, P, o = {}) {
  const lv = r.cats && r.cats.length && r.score >= 55 ? 'near' : r.score >= 75 ? 'ok' : r.score >= 55 ? 'near' : 'bad';
  const box = h('div', { class: 'result lv-' + lv, role: 'status' });
  box.append(h('div', { class: 'rhead' }, h('b', { class: 'rnum' }, String(r.score)), h('span', { class: 'rverd' }, r.verdict)));
  if (r.heard) box.append(h('p', { class: 'heard' }, h('span', { class: 'lbl' }, '들린 말 '), h('span', { lang: 'en' }, `“${r.heard}”`)));
  if (o.noTips) { /* 코치가 요령을 보여 줌 */ }
  else if (r.tips.length) box.append(h('ul', { class: 'tips' }, r.tips.map(t => h('li', null, t.text))));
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

// 음성 인식(채점)을 쓸 수 없을 때의 안내 — 웹 판과 Claude 아티팩트가 다르다
const WEB_URL = 'https://jwlee1209-pixel.github.io/apps/speak/';
function noListenMsg() {
  if (IN_CLAUDE) {
    if (CL.dictOff) return '음성 입력이 꺼져 있어 점수는 볼 수 없어요. 설정 → ‘Claude 기능 권한’에서 켤 수 있어요. 그동안은 소리 내어 말한 뒤 스스로 확인해요.';
    return '이 화면에서는 Claude 음성 입력을 쓸 수 없어 점수는 볼 수 없어요. 컴퓨터의 크롬·엣지나 Claude 데스크톱 앱에서 열거나, 휴대폰은 크롬 브라우저로 claude.ai에 들어가 열어 주세요(Claude 휴대폰 앱·사파리는 안 돼요).';
  }
  return '이 브라우저는 음성 인식을 지원하지 않아 점수는 볼 수 없어요. 안드로이드·PC는 크롬, 아이폰은 사파리에서 열어 주세요.';
}
// 아티팩트 안에서는 마이크를 직접 쓸 수 없어 녹음(억양 곡선)은 웹 판에서
function noRecordEl() {
  if (!IN_CLAUDE) return h('p', { class: 'muted' }, '이 브라우저는 녹음을 지원하지 않아요.');
  return h('p', { class: 'muted' }, 'Claude 안에서는 페이지가 마이크를 직접 쓸 수 없어 녹음해서 억양 곡선을 비교하는 것은 ', h('a', { href: WEB_URL, target: '_blank', rel: 'noopener' }, '웹 판'), '에서 할 수 있어요(기록은 따로예요). 여기서는 따라 말하기 점수로 연습해요.');
}
