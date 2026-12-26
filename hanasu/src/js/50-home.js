// ───────────────────────── 처음 화면: 오늘의 15분 · 인식기 받기 · 이어서 한 날 · 골라서 연습 ─────────────────────────
function showHome() {
  const P = todayPlan(), U = UNITS[P.u], s = SENT_BY.get(P.sents[today() % P.sents.length]) || SENT_BY.get(P.sents[0]), S = store.ses, left = planLeft(P), going = S && S.kind === 'day' && S.d === today() && S.i > 0 && S.i < S.steps.length;
  const el = screen('home', topBar('일본어 입 트기', { brand: true, right: h('button', { class: 'iconbtn', type: 'button', id: 'btnSettings', 'aria-label': '설정', onclick: () => go('settings'), html: ic('gear', 24) }) }), installCard());
  // 오늘의 15분
  const cur = going ? S.steps[S.i].b : (left[0] || {}).id, sub = { sound: POINT[P.pt].name, follow: `${U.no}단원 문장 ${P.sents.length}개`, recall: '같은 문장을 글 없이', swap: PAT[P.pat].name, review: P.due.length ? `${P.due.length}개` : '오늘은 복습할 것이 없어요' };
  const day = h('section', { class: 'day', id: 'day' }, h('div', { class: 'day-h' }, h('h2', { text: '오늘의 15분' }), h('span', { text: `${U.no}단원 ${U.title}` })),
    h('div', { class: 'sheetbox todaysent' }, sentEl(s, { yomi: store.settings.yomi }), h('div', { class: 'cap' }, h('span', { text: '오늘의 문장' }), playBtn(sayKey(s), () => saySent(s), { label: '오늘의 문장 듣기' }))));
  if (left.length) day.append(h('button', { class: 'btn primary wide big', type: 'button', id: 'btnStart', onclick: () => startDay() }, h('span', null, going ? '이어서 하기' : left.length === BLOCKS.filter(b => !blockEmpty(P, b.id)).length ? '시작하기' : '남은 것 하기')));
  else day.append(h('p', { class: 'lead', text: '오늘 것을 다 했어요. 내일은 새 문장으로 만나요.' }), h('button', { class: 'btn wide', type: 'button', id: 'btnMore', onclick: () => { store.day = planDay(store, today(), learnedUnits()); save(); startDay(); } }, h('span', null, `한 단원 더: ${UNITS[nextUnit(store.units, store.settings.unit | 0)].title}`)));
  const kit = h('div', { id: 'kitBox' }); day.append(kit, h('ol', { class: 'blocks' }, BLOCKS.map((b, i) => {
      const done = !!P.blk[b.id], none = blockEmpty(P, b.id);
      return h('li', null, h('button', { class: 'blk' + (done ? ' done' : '') + (b.id === cur ? ' cur' : ''), type: 'button', dataset: { b: b.id }, disabled: none && !done || null, 'aria-label': `${b.name}${done ? ', 마침' : ''}`, onclick: () => (going && b.id === cur ? go('run') : startDay(b.id)) },
        h('span', { class: 'no', html: done ? ic('check', 17) : null }, done ? '' : String(i + 1)), h('span', null, h('b', { text: b.name }), h('small', null, /[ぁ-んァ-ヶ一-龯]/.test(sub[b.id]) ? mixEl(sub[b.id]) : sub[b.id])), h('span', { class: 'min', text: none && !done ? '' : `${b.min}분` })));
    })));
  el.append(day);
  if (S && S.kind === 'free' && S.i > 0 && S.i < S.steps.length) el.append(h('div', { class: 'note resume' }, h('p', null, h('b', { text: S.title }), ` 연습을 ${S.i}/${S.steps.length}까지 했어요.`), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => go('run') }, h('span', null, '이어서 하기')), h('button', { class: 'btn quiet', type: 'button', onclick: () => { store.ses = null; save(); showHome(); } }, h('span', null, '그만두기')))));
  kitCard(kit); voiceNote(day);
  el.append(weekEl());
  const hard = hardSents().length, due = dueCards(store.cards, today()).length;
  const item = (id, icon, title, small, fn) => h('li', null, h('button', { class: 'mi', type: 'button', id, onclick: fn }, h('span', { class: 'tic' }, icon), h('span', null, h('b', { text: title }), h('small', { text: small })), icEl('next', 18)));
  el.append(h('h2', { class: 'sec', text: '골라서 연습' }), h('ul', { class: 'menu' },
    item('mUnits', icEl('list', 21), '단원 문장', `${UNITS.length}단원에서 골라 말하기`, () => go('units')),
    item('mPats', icEl('swap', 21), '문형 20', '하나로 다섯 마디씩', () => go('pats')),
    item('mPoints', icEl('lips', 22), '발음 연습실', '긴소리·っ·첫소리·높낮이 15가지', () => go('points')),
    item('mHard', icEl('target', 21), '어려웠던 문장', hard ? `${hard}개를 모아 다시` : '아직 없어요', () => go('hard')),
    item('mReview', icEl('box', 21), '복습 상자', due ? `오늘 볼 것 ${due}개 · 모두 ${Object.keys(store.cards).length}개` : `모두 ${Object.keys(store.cards).length}개`, () => go('review'))));
  el.append(h('div', { class: 'foot' }, h('p', { text: `일본어 입 트기 v${APP_VER} · 기록은 이 브라우저에만 있어요.` }), h('p', { text: '박 칸 위의 높낮이 선은 도구가 단 것이라 틀린 곳이 있을 수 있어요.' })));
}
// 기기에 일본어 목소리가 없으면 알린다(목록은 늦게 오기도 한다)
function voiceNote(day) {
  const look = () => {
    if (!day.isConnected || $('#noVoice')) return; const has = GC.on() || TTS.hasJa(); if (has === null) { setTimeout(look, 1500); return; } if (has) return;
    $('#kitBox').before(h('div', { class: 'note warn', id: 'noVoice' }, h('p', null, h('b', { text: '이 기기에서 일본어 목소리를 찾지 못했어요. ' }), '들려주기가 되지 않아요.'), h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: voiceSheet }, h('span', null, '목소리 받는 법')))));
  };
  setTimeout(look, 300);
}
// 이번 이레: 칸 하나가 하루
function weekEl() {
  const d = today(), n = streakOf(store.log, d);
  return h('div', { class: 'week', id: 'week' }, Array.from({ length: 7 }, (_, k) => { const x = d - 6 + k, L = store.log[x], all = L && L.blk && BLOCKS.filter(b => L.blk[b.id]).length >= 4; return h('i', { class: (all ? 'full' : L && L.done ? 'some' : '') + (x === d ? ' now' : ''), 'aria-label': `${dateOf(x)} ${all ? '다 함' : L && L.done ? '조금 함' : '안 함'}`, text: WEEK_KO[weekdayOf(x)] }); }),
    h('p', { text: n ? `${n}일째 이어서` : '오늘부터 하루 한 칸' }));
}
// ── 앱 안 인식기 카드 ── where 'home'·'set'
function kitCard(box, where = 'home') {
  let was = '';
  const draw = () => {
    if (!box.isConnected && box.dataset.on) { kitWatch.delete(draw); return; } box.dataset.on = '1';
    const S = store.settings, st = KIT.st, key = st + (st === 'load' ? '' : '|' + KIT.err + S.kit + S.eng + !!store.kitDied);
    if (key !== was) { was = key; box.replaceChildren(...kitView(where)); }
    if (st === 'load') { const p = kitPct(), b = $('.bar i', box), t = $('.kitnum', box); if (b) b.style.width = p + '%'; if (t) t.textContent = KIT.all ? `${mb(KIT.got)} / ${mb(KIT.all)}MB (${p}%)` : '확인하는 중'; }
  };
  kitWatch.add(draw); draw();
}
async function kitGet() {
  if (cellNow() && !(await ask('휴대폰 데이터로 받을까요?', `지금 휴대폰 데이터로 이어져 있어요. ${mb(KIT.miss)}MB를 받습니다. 와이파이에서 받는 편이 좋아요.`, { ok: '지금 받기', cancel: '나중에' }))) return;
  kitLoad();
}
function kitView(where) {
  const st = KIT.st, out = [], set = where === 'set', now = earEng(), btn = (id, t, fn, cls = '') => h('button', { class: 'btn ' + cls, type: 'button', id, onclick: fn }, h('span', null, t));
  const other = now === 'web' ? '그때까지는 브라우저의 음성 인식으로 채점해요(덜 정확해요).' : '그때까지는 말해 보고 스스로 확인해요.';
  if (st === '') return out;
  if (store.kitDied && st !== 'ok') return [h('div', { class: 'note warn' }, h('p', null, h('b', { text: '인식기를 켜다가 화면이 꺼진 적이 있어요. ' }), '기억 자리가 모자란 휴대폰에서 그럴 수 있어요. 다른 앱을 닫고 다시 해 보세요.'), h('div', { class: 'row' }, btn('kitRetry', '다시 켜 보기', () => kitRetry())))];
  // 크롬이 아닌 안드로이드 브라우저: 나란히 일본어를 크롬에서 쓰고 있으면 배운 단원도, 받아 둔 인식기도 여기서는 보이지 않는다
  const chrome = chromeUrl(); if (chrome && DEV.other && st !== 'ok' && st !== 'have') out.push(h('div', { class: 'note' }, h('p', null, h('b', { text: `지금은 ${DEV.name || '크롬이 아닌 브라우저'}${koJong((DEV.name || '저').slice(-1)) > 0 ? '이에요' : '예요'}. ` }), '나란히 일본어를 크롬에서 쓰고 있다면 이 앱도 크롬에서 여세요. 배운 단원과 받아 둔 인식기를 함께 써요.'), h('div', { class: 'row' }, h('a', { class: 'btn', id: 'toChrome', href: chrome }, '크롬으로 열기'))));
  if (st === 'need') {
    if (!set && store.settings.kit === 'no') return out;
    out.push(h('div', { class: 'note', id: 'kitNote' }, h('p', null, h('b', { text: `말소리를 알아듣는 파일 ${mb(KIT.miss)}MB를 받아 주세요. ` }), `한 번 받으면 인터넷 없이도 채점하고, 소리가 휴대폰 밖으로 나가지 않아요. ${other}`),
      h('div', { class: 'row' }, btn('kitGet', `받기 (${mb(KIT.miss)}MB)`, kitGet, 'primary'), set ? null : btn('kitNo', '나중에', () => { store.settings.kit = 'no'; save(); kitPaint(); toast('설정의 ‘알아듣기’에서 언제든 받을 수 있어요.'); }, 'quiet'))));
  } else if (st === 'load') out.push(h('div', { class: 'note', id: 'kitNote' }, h('p', null, h('b', { text: '알아듣는 파일을 받는 중 ' }), h('span', { class: 'kitnum num' })), h('div', { class: 'bar' }, h('i')), h('p', { text: '연습하면서 기다려도 돼요. 앱을 닫아도 받은 데서 이어 받아요.' })));
  else if (st === 'bad') out.push(h('div', { class: 'note warn', id: 'kitNote' }, h('p', null, h('b', { text: '알아듣는 파일을 켜지 못했어요. ' }), KIT.err), h('div', { class: 'row' }, btn('kitRetry', '다시 해 보기', () => kitRetry(), 'primary'))));
  else if (st === 'no') { if (set || !SR_CLASS) out.push(h('div', { class: 'note warn', id: 'kitNote' }, h('p', null, h('b', { text: '이 브라우저에서는 앱 안 인식기를 쓸 수 없어요. ' }), DEV.ios ? '아이폰은 iOS 16.4부터 Safari에서 돼요.' : '크롬에서 열어 주세요.')));  }
  return out;
}
