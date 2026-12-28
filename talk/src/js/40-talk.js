// ───────────────────────── 통역 화면 ─────────────────────────
// 위는 상대 자리(들린 영어와 우리말 번역), 그 아래는 내 자리(답 보기·예시 문구, 44-side.js), 맨 아래는 마이크
// 한 화면에 단추를 많이 두지 않는다: 가끔 쓰는 것은 머리의 ‘메뉴’와 문장의 ‘…’ 안에, 권하는 카드는 한 번에 하나만(offerNow)
// 차례: 상대 말 듣기 → 번역 + 답 보기 → 하나를 누르면 영어로 말함 → (웹 판) 저절로 다시 듣기
// 듣기는 두 가지: 계속 듣기(기본, 42-flow.js — 단추를 다시 누를 때까지 들리는 대로 번역) · 한마디씩(말이 멈추면 끝내고 한 번에 번역)
const T = {
  st: '',          // '' 쉬는 중 · 'hear' 상대 말 듣는 중 · 'ko' 내 우리말 듣는 중 · 'say' 영어로 말하는 중
  live: '', open: false, mic: null,   // 듣는 중인 글, 마이크가 열렸는지, 지금 듣는 것
  flow: null, stick: true,            // 계속 듣는 중이면 그 상태(42-flow.js), 새 문장을 따라 맨 아래로 갈지(위로 올려 읽는 동안은 아님)
  item: null,      // 지금 답할 상대 말(대화의 한 칸)
  opts: [], busy: false, more: false, basic: false, err: null, wait: false,   // 답 보기, 만드는 중, 기본 보기인지, 알릴 말, 번역을 기다리는지
  make: null,      // 내 말로 답하기·상대 말 고치기 { kind 'ko'·'type'·'in'·'fix'·'auto'(자동 말하기로 옮기는 중), text, opts, busy, err, src, it 고칠 문장, mic 말로 한 것인지 }
  ctl: null, gen: 0, sayId: '', pickAt: 0, onAt: 0, skip: false, autoOff: false,   // pickAt·onAt 마지막으로 말한 때·마이크를 켠 때(잇달아 두 번 눌린 것을 가려낸다)
  tab: '',         // 내 자리에 보이는 것: '' 답 보기 · 'ex' 예시 문구
  drill: '',       // 혼자 연습하는 중인 상대 말의 id
  back: false,     // 계속 듣다가 답한 것인지
  said: null,      // 자동 말하기로 이 기기 안에서 옮겨 막 한 말 { id, back 영어를 되옮긴 뜻, flip 묻는 말(하는 말)로 바꿔 볼 우리말 }
};
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const homeOf = it => (it && !cur().items.includes(it) ? store.past.find(c => c.items.includes(it)) : null) || cur();   // 이 말이 든 대화(그새 새 대화로 넘어갔을 수 있다)
const ctxOf = it => { const c = homeOf(it), xs = c.items, i = it ? xs.indexOf(it) : -1; return { sit: c.sit, me: store.settings.me, note: store.note, terms: store.settings.terms, items: i >= 0 ? xs.slice(0, i) : xs }; };
function addItem(it) { const c = cur(); if (!c.items.length) c.at = it.at; c.items.push(it); save(); paintHead(); return it; }
// ‘새 대화’는 비울 것이 있을 때만 보인다
function paintHead() { const b = $('#btnNew'); if (b) b.hidden = !cur().items.length; }
const topBtn = (id, label, icon, onclick) => h('button', { id, class: 'topbtn', type: 'button', 'aria-haspopup': id === 'btnMenu' ? 'dialog' : null, onclick }, icEl(icon, 19), h('span', null, label));
const iconBtn = (id, label, icon, onclick, cls = '') => h('button', { id, class: 'iconbtn ' + cls, type: 'button', 'aria-label': label, title: label, onclick, html: ic(icon) });

function viewTalk() {
  if (!T.item) { const xs = cur().items; T.item = [...xs].reverse().find(x => x.who === 'you') || null; }   // 다시 열었을 때: 마지막 상대 말부터
  $('#app').replaceChildren(h('div', { id: 'talk', class: 'talk' },
    h('header', { class: 'top' },
      h('h1', { class: 'brand' }, '영어 통역'),
      h('button', { id: 'btnSit', class: 'sit', type: 'button', 'aria-haspopup': 'dialog', onclick: openSit }, h('small', null, '상황'), h('span', { id: 'sitName' }, sitOf(cur().sit).ko), icEl('down', 15)),
      h('span', { class: 'grow' }),
      h('span', { id: 'soundSlot', class: 'soundslot', hidden: true }),
      topBtn('btnNew', '새 대화', 'fresh', newTalk), topBtn('btnMenu', '메뉴', 'menu', openMenu)),
    h('main', { id: 'scroll', class: 'scroll' },
      h('section', { id: 'feed', class: 'feed', 'aria-label': '대화' }),
      h('section', { id: 'side', class: 'side', 'aria-label': '내 답' })),
    h('footer', { class: 'dock' },
      h('div', { id: 'kitBar', class: 'kitbar', hidden: true }),
      h('div', { id: 'chips', class: 'quick', role: 'group', 'aria-label': '바로 말하기', hidden: true }, QUICK.filter(o => o.dock).map(o => h('button', { type: 'button', onclick: () => tap({ en: o.en, ko: o.ko }) }, o.label))),
      h('div', { class: 'mics' },
        h('button', { id: 'btnKo', class: 'sidebtn ko', type: 'button', onclick: hearMine }),
        h('button', { id: 'btnHear', class: 'hearbtn', type: 'button', onclick: () => hearPartner(false) }),
        h('button', { id: 'btnType', class: 'sidebtn', type: 'button', onclick: () => openMake('type') })))));
  for (const q of ['#scroll', '#feed']) watchScroll($(q));
  renderAll();
  paintKit();
  placeSound();
  focusNow(false);
  if (KIT.ear.st) kitWarm(); else kitCheck().then(kitWarm);
}
function renderAll() { renderFeed(); renderSide(); renderDock(); }

// ── 위: 상대 자리 ──
const longOf = s => (s.length > 100 ? ' xlong' : s.length > 36 ? ' long' : '');
function histRow(x) {
  return h('div', { class: 'h ' + (x.who === 'me' ? 'me' : 'you') }, h('p', { class: 'ko' }, x.ko || x.en), x.ko ? h('p', { class: 'en', lang: 'en' }, x.en) : null);
}
function koLine(it) {
  if (it.ko) return rich(it.ko);
  if (it.t ? lineBusy(it) : T.busy || T.wait) return h('span', { class: 'dots' }, '번역하는 중');
  return h('span', { class: 'none' }, T.err || lineBad(it) ? '번역하지 못했어요' : aiOn() || canKo() ? '' : `Claude 키를 넣${ownCan() ? '거나 앱 번역기를 받으' : '으'}면 여기에 우리말이 나와요`);
}
// 상대 문장으로 할 수 있는 일(소리로 듣기·고치기·크게 보기)을 여는 단추
const moreBtn = f => h('button', { id: 'bMore', class: 'iconbtn corner', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': '이 문장 더 보기', title: '소리로 듣기, 고치기, 크게 보기', onclick: f, html: ic('dots', 22) });
function boardOf(it) {
  return h('article', { class: 'board' + longOf(it.ko || it.en), id: 'board', 'aria-label': '상대가 한 말' },
    h('p', { class: 'en', id: 'bEn', lang: 'en' }, rich(it.en)),
    h('p', { class: 'ko', id: 'bKo', 'aria-live': 'polite' }, koLine(it)),
    it.raw && wordsDiffer(it.raw, it.en) ? h('p', { class: 'raw' }, it.typed ? '쓴 글 ' : '들린 글 ', h('span', { lang: 'en' }, it.raw)) : null,
    moreBtn(() => openAct(it)));
}
// 내가 한 말. 다시 말하기·크게 보여 주기는 마지막 것에만 둔다(잇달아 여러 마디를 해도 단추가 늘지 않게)
const mineRows = xs => xs.map((x, i) => (i < xs.length - 1 ? h('article', { class: 'mine old', dataset: { id: x.id }, 'aria-label': '내가 한 말' }, h('p', { class: 'en', lang: 'en' }, rich(x.en)), x.ko ? h('p', { class: 'ko' }, x.ko) : null) : mineOf(x)));
function mineOf(it) {
  const on = T.st === 'say' && T.sayId === it.id;
  return h('article', { class: 'mine' + (on ? ' on' : ''), dataset: { id: it.id }, 'aria-label': '내가 한 말' },
    h('p', { class: 'en', lang: 'en' }, rich(it.en)),
    it.ko ? h('p', { class: 'ko' }, it.ko) : null,
    T.said && T.said.id === it.id ? saidNote(T.said) : null,
    h('div', { class: 'acts' },
      h('button', { class: 'act again', type: 'button', onclick: () => (T.st === 'say' && T.sayId === it.id ? quiet() : speakItem(it, false)) }, icEl(on ? 'stop' : 'sound', 18), h('span', null, on ? '멈추기' : '다시 말하기')),
      h('button', { class: 'act show', type: 'button', onclick: () => openBig(it) }, icEl('big', 18), h('span', null, '크게 보여 주기'))));
}
// 이 기기 안에서 옮겨 바로 말한 것: 영어가 어떤 뜻으로 나갔는지 보이고, 묻는 말인지 글로는 알 수 없던 말이면 바꿔 말할 수 있게
const saidNote = x => h('div', { class: 'said', id: 'said' }, x.back ? h('p', null, h('b', null, '영어의 뜻 '), x.back) : null, x.flip ? textBtn('btnFlip', /\?$/.test(x.flip) ? '묻는 말로 다시 말하기' : '하는 말로 다시 말하기', '', () => { const t = x.flip; x.flip = ''; if (T.st === 'say') hush(); sayNow(t, t.replace(/\.$/, '')); }) : null);
// 아직 아무 말도 없을 때: 이 자리가 무엇인지 알려 준다
function emptyBoard() {
  const mic = !!micKind('en') || (IN_CLAUDE && !CL.dictReady);
  return h('article', { class: 'board empty', id: 'board' },
    h('p', { class: 'ko' }, '상대가 영어로 말하면 여기에 우리말로 나와요'),
    mic ? (IN_CLAUDE ? h('p', { class: 'en' }, '처음에는 Claude가 허락을 물어요. 상대를 만나기 전에 한 번 해 보세요.') : null) : h('p', { class: 'en' }, IN_CLAUDE ? ['이 화면에서는 마이크를 쓸 수 없어 상대 말을 글로 써 넣어야 해요. 휴대폰에서는 ', h('a', { href: WEB_URL, target: '_blank', rel: 'noopener' }, '웹 판'), '을 크롬에서 열면 마이크로 쓸 수 있어요.']
        : '이 브라우저는 음성 인식이 안 돼요. 크롬에서 열면 마이크로 쓸 수 있어요. 지금은 상대 말을 글로 써 넣으세요.'),
    h('div', { class: 'acts' }, h('button', { id: 'btnDemo', class: 'act', type: 'button', onclick: demo }, icEl('sound', 18), h('span', null, '혼자 연습하기'))));
}
function renderFeed() {
  const feed = $('#feed');
  if (!feed) return;
  paintHead();
  const xs = cur().items, F = flowOn(), live = T.st === 'hear' && T.live && !F;
  // 지금 차례: 답할 상대 말과 그 뒤에 내가 한 말. 앞의 것은 작게
  let at = T.item ? xs.indexOf(T.item) : -1;
  if (at < 0) { at = xs.length; while (at > 0 && xs[at - 1].who === 'me') at--; }
  if (at >= 0 && T.item && T.item.t) at = xs.findIndex(x => x.t === T.item.t);   // 계속 듣기: 이번에 들은 문장을 모두
  if (live || F && !F.t) at = xs.length;
  const old = xs.slice(Math.max(0, at - 60), at), now = xs.slice(at), kids = [];
  if (old.length) kids.push(h('div', { class: 'hist' }, old.map(histRow)));
  if (live) kids.push(h('article', { class: 'board live' + longOf(T.live), id: 'board' }, h('p', { class: 'en', id: 'bLive', lang: 'en' }, T.live), h('p', { class: 'ko' }, h('span', { class: 'dots' }, '듣는 중'))));
  else if (F || (now.length && now[0].t)) { const said = now.filter(x => x.who === 'you'); kids.push(F || said.length > 1 ? talkBoard(said) : boardOf(said[0]), ...mineRows(now.filter(x => x.who === 'me'))); }
  else {
    if (now.length && now[0].who === 'you') kids.push(boardOf(now.shift()));
    else if (!xs.length) kids.push(emptyBoard());
    kids.push(...mineRows(now));
  }
  feed.replaceChildren(...kids);
}
// 답이 오는 동안에는 바뀐 글자만 고친다
function paintBoard() {
  const it = T.item, ko = $('#bKo'), en = $('#bEn');
  if (!it || !ko || !en) { renderFeed(); return; }
  const raw = !!(it.raw && wordsDiffer(it.raw, it.en));
  if (en.textContent !== it.en || raw !== !!$('#board .raw')) { renderFeed(); return; }
  const b = $('#board');
  b.className = 'board' + longOf(it.ko || it.en);
  ko.replaceChildren(...[koLine(it)].flat());
}
// 지금 볼 곳으로: 상대 말이 있으면 그것을 위에. 내가 먼저 건 말뿐이거나 방금 한 말이 화면을 넘치면 대화의 맨 아래(방금 한 말)로.
// 한 줄 화면에서는 방금 한 말을 가운데까지만 내려, 그 아래의 문장 목록에서 이어 고를 수 있게 한다
// 예시 문구를 고르는 동안에는 상대 말이 있어도 방금 한 말을 보여 주고 목록을 그 자리에 둔다
function focusNow(smooth = true) {
  const sc = $('#scroll'), row = $$('#board .ln').pop(), board = T.tab === 'ex' && $('#feed .mine') ? null : (!T.flow && row) || $('#board'), last = $$('#feed .mine').pop();   // 여러 문장을 들었으면 그 마지막 문장
  if (!sc || !(board || last)) return;
  const wide = getComputedStyle(sc).display === 'grid', box = wide ? $('#feed') : sc, H = box.clientHeight;
  const at = (e, edge) => e.getBoundingClientRect()[edge] - box.getBoundingClientRect().top + box.scrollTop, gap = e => (e.previousElementSibling ? 10 : 0);
  let top = board ? at(board, 'top') - gap(board) : 0;
  if (last && (!board || at(last, 'bottom') - top > H)) top = Math.min(at(last, 'bottom') - (wide ? H : H / 2), at(last, 'top') - gap(last));   // 긴 말은 첫머리부터
  top = Math.max(0, top);
  SCROLL.until = Date.now() + 700;
  try { box.scrollTo({ top, behavior: smooth && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' }); } catch (e) { box.scrollTop = top; }
}

function keepEnd() {
  const b = $('#board'), sc = $('#scroll');
  if (!b || !sc) return;
  const box = getComputedStyle(sc).display === 'grid' ? $('#feed') : sc, over = b.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
  if (over > 0) box.scrollTop += over + 8;
}

// ── 아래: 내 자리 ──
// 연필이 없는 줄(whole)은 누르는 곳이 오른쪽 끝까지, 꼬리표가 없는 줄(plain)은 글이 왼쪽 끝부터
function optRow(o, i, how) {
  const whole = how === 'start';
  return h('div', { class: 'opt' + (o.tag ? '' : ' plain') + (whole ? ' whole' : ''), dataset: { i } },
    h('button', { class: 'say', type: 'button', onclick: () => tap(o) },
      o.tag ? h('span', { class: 'tag' }, o.tag) : null,
      h('span', { class: 'tx' }, h('span', { class: 'ko' }, rich(o.ko)), h('span', { class: 'en', lang: 'en' }, rich(o.en)))),
    whole ? null : h('button', { class: 'iconbtn edit', type: 'button', 'aria-label': '고쳐서 말하기: ' + o.ko, title: '고쳐서 말하기', onclick: () => openMake('type', o.ko, o.en), html: ic('pen', 19) }));
}
const ghosts = n => Array.from({ length: Math.max(0, n) }, () => h('div', { class: 'opt ghost', 'aria-hidden': 'true' }, h('span', { class: 'tag' }), h('span', { class: 'tx' }, h('i'), h('i'))));
const textBtn = (id, label, icon, f) => h('button', { id, class: 'textbtn', type: 'button', onclick: f }, icon ? icEl(icon, 17) : null, h('span', null, label));
// 알릴 말과 그 자리에서 할 수 있는 일
function noticeOf(e, retry) {
  if (!e || !e.text) return null;
  const btn = e.fatal && !IN_CLAUDE ? h('button', { class: 'btn small', type: 'button', onclick: () => go('settings', true, e.set || 'key') }, '설정 열기')
    : e.fatal && CL.perm ? h('button', { class: 'btn small', type: 'button', onclick: managePerm }, '권한 보기')
      : !e.fatal && retry ? h('button', { class: 'btn small', type: 'button', dataset: { act: 'retry' }, onclick: retry }, icEl('retry', 16), '다시 하기') : null;
  return h('div', { class: 'notice', role: 'status' }, h('p', null, e.text), btn ? h('div', { class: 'row' }, btn) : null);
}
// 답이 오는 동안 이미 나온 줄을 다시 만들면 누르던 손가락을 놓친다 → 새 줄만 회색 자리 앞에 끼워 넣는다
function growOpts(box, opts, left) {
  const rows = $$('.opt[data-i]', box);
  if (rows.length > opts.length || rows.some((r, i) => $('.en', r).textContent !== opts[i].en)) { rows.forEach(r => r.remove()); rows.length = 0; }
  const gs = $$('.ghost', box);
  for (let i = rows.length; i < opts.length; i++) { box.insertBefore(optRow(opts[i], i), gs[0] || null); if (gs.length > Math.max(0, left)) gs.shift().remove(); }
  while (gs.length > Math.max(0, left)) gs.shift().remove();
  if (gs.length < left) box.append(...ghosts(left - gs.length));
}
// ── 받으라고 권하는 띠(맨 아래, 한마디 단추 위): 앱 인식기, 인터넷 없이 쓸 것. 받는 동안에는 얼마나 받았는지. 받아 두었거나 ×로 닫았으면 없다
function paintKit() {
  const bar = $('#kitBar'), E = KIT.ear, O = KIT.ko, S = store.settings, all = KITS.map(k => KIT[k]);
  if (bar) {
    const busy = all.find(K => K.all && (K.st === 'load' || K.st === 'boot')), bad = [E, O].find(K => K.st === 'bad') || (JOB.on ? null : [KIT.en, KIT.my].find(K => K.st === 'bad' && K.miss)), ask = busy || bad ? '' : offerNow(), pack = ask === 'pack';
    const key = busy ? 'b' + kitWord(busy) : bad ? 'x' + bad.err : ask === 'kit' || pack ? ask + kitMiss(pack ? KITS : undefined) + cellNow() : '';
    if (bar.key !== key) {
      bar.key = key; bar.hidden = !key;
      const btn = (id, label, f, cls = 'primary') => h('button', { id, class: 'btn small ' + cls, type: 'button', onclick: f }, label);
      const shut = which => h('button', { id: 'kitNo', class: 'iconbtn', type: 'button', 'aria-label': '닫기', onclick: () => { S[which] = 'no'; if (which === 'pack') JOB.want = null; if (bad) bad.st = 'need'; save(); paintKit(); }, html: ic('close', 18) }), late = bad && (bad === KIT.en || bad === KIT.my), cell = cellNow() ? '. 지금은 휴대폰 데이터예요' : '';
      bar.replaceChildren(...(busy ? [h('p', null, h('b', null, kitWord(busy)), busy.st === 'load' && SR_CLASS && E.st !== 'ok' && (busy === E || busy === O) && !JOB.on ? h('small', null, '그동안은 브라우저 인식기로 들어요') : null), h('i', { class: 'fill', style: `width:${busy.st !== 'load' ? 100 : JOB.on ? jobPct() : kitPct(busy)}%` })]
        : bad ? [h('p', null, h('b', null, late ? '받다가 멈췄어요' : `${kitMine(KITS.find(k => KIT[k] === bad))}를 받지 못했어요`), h('small', null, late ? '받은 데서 이어서 받아요' : SR_CLASS ? '브라우저 인식기로 들을게요' : '인터넷 연결을 확인해 주세요')), btn('kitGo', late ? '이어 받기' : '다시 받기', late ? () => kitPack() : kitGet), shut(late ? 'pack' : 'kit')]
          : pack ? [h('p', null, h('b', null, '인터넷이 없어도 우리말을 영어로'), h('small', null, `약 ${kitMiss(KITS)}MB, 처음 한 번만${cell}`)), btn('kitGo', '받기', () => kitPack()), shut('pack')]
            : ask === 'kit' ? [h('p', null, h('b', null, E.st === 'need' ? '빠르거나 먼 말도 더 잘 알아들어요' : '키 없이도 우리말로'), h('small', null, `${E.st === 'need' ? '앱 인식기' : '앱 번역기'} 약 ${kitMiss()}MB, 처음 한 번만${cell}`)), btn('kitGo', '받기', kitGet), shut('kit')] : []));
    }
  }
  if ($('#kitSet')) paintKitSet();
  if ($('#offSet')) paintOff();
  // 쓸 수 있게 되었거나 고장 났으면 단추와 권하는 카드도 새로
  const was = E.st + O.st + kitGot('en') + kitGot('my') + netOff();
  if (VIEW === 'talk' && bar && bar.was !== was) { bar.was = was; if (T.st === '') renderDock(); if (!T.make) calm(() => { const sd = $('#side'); if (sd && sd.dataset.key === 'start') { if (sd.offer !== offerNow() + netOff()) sd.dataset.key = ''; else return; } else if (aiOn()) return; renderSide(); }); }
}
// ── 권하는 카드는 한 번에 하나만 ── 'setup' 번역 준비 · 'kit' 앱 인식기 받기(맨 아래 띠) · 'pack' 인터넷 없이 쓸 것 받기(맨 아래 띠) · 'install' 휴대폰에 설치 · 'own'·'mt' Claude 없이 앱 번역기·간이 번역으로 쓰는 중이라는 알림 · '' 없음
// 아이폰은 홈 화면 앱이 저장을 따로 하므로(키도 앱 인식기도 다시 넣어야 한다) 설치가 먼저다
function offerNow() {
  const first = !cur().items.length, inst = first && a2hsCardOn(), E = KIT.ear, O = KIT.ko, S = store.settings, own = koNow() || koSoon(), free = own || mtOn(), web = SR_CLASS && S.eng === 'web';
  if (inst && A2ENV.ios) return 'install';
  if (!aiOn() && (IN_CLAUDE ? CL.sampleReady : !!(AI.key && AI.err) || !free)) return 'setup';
  if (!IN_CLAUDE && aiHas() && (aiRest() || netOff())) return first ? 'own' : '';      // 인터넷이 없어 이 기기 안에서 하는 중(대화를 시작한 뒤에는 자리를 차지하지 않는다)
  if (S.kit !== 'no' && ownCan() && !netOff() && !web && (E.st === 'need' || E.st === 'have' && O.st === 'need' && !aiOn())) return 'kit';
  if (first && S.pack !== 'no' && ownCan() && !netOff() && !web && kitGot('ear') && KITS.some(k => KIT[k].st === 'need')) return 'pack';
  return inst ? 'install' : !aiOn() && !IN_CLAUDE ? (own ? 'own' : 'mt') : '';
}
// 번역이 준비되지 않았을 때: 웹 판은 키 넣기, 아티팩트 판은 까닭과 웹 판
function setupCard(small) {
  if (IN_CLAUDE) {
    if (!CL.sampleReady) return null;
    return h('div', { class: 'setup' }, h('p', null, CL.sampleOff || '이 화면에서는 Claude에게 물을 수 없어 번역이 나오지 않아요.', ' 휴대폰에서는 ', h('a', { href: WEB_URL, target: '_blank', rel: 'noopener' }, '웹 판'), '을 크롬에서 열어 쓰세요.'),
      CL.perm ? h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: managePerm }, '권한 보기')) : null);
  }
  if (AI.key && AI.err) return noticeOf({ text: AI.err, fatal: true });
  const own = koNow() || koSoon(), free = own || mtOn();
  if (small && free) return null;
  if (aiHas()) return h('div', { class: 'setup', id: 'setup' }, h('p', null, h('b', null, `${netOff() ? '인터넷이 없어' : 'Claude에 닿지 않아'}${own ? ' 이 기기 안에서 통역해요' : '요'}`)),
    h('p', null, own ? `기계 번역이라 틀릴 수 있어요. 답 보기는 기본 문장이 나와요.${enHere() ? '' : ' 우리말을 영어로 바꾸는 것은 받아 두지 않아, 예시 문구와 앱에 든 문장만 돼요.'}` : `지금은 예시 문구와 앱에 든 문장만 영어로 말할 수 있어요.${ownCan() ? ' 인터넷이 될 때 설정의 ‘인터넷 없이 쓰기’에서 받아 두면 인터넷이 없어도 통역해요.' : ''}`));
  return h('div', { class: 'setup' + (small || free ? ' small' : ''), id: 'setup' },
    h('p', null, h('b', null, own ? '지금은 앱 번역기로 옮겨요' : mtOn() ? '지금은 간이 번역이에요' : 'Claude 키를 넣으면 통역을 시작할 수 있어요')),
    small || free ? null : h('p', null, '번역과 상황에 맞는 답 보기를 Claude가 만들어요. 키는 이 휴대폰(브라우저)에만 저장해요.'),
    h('div', { class: 'row' },
      h('button', { id: 'btnKey', class: 'btn primary small', type: 'button', onclick: () => go('settings', true, 'key') }, '키 넣기'),
      free ? null : h('button', { id: 'btnMt', class: 'btn small', type: 'button', onclick: openFree }, '키 없이 쓰기')));
}
// 아티팩트 판은 Claude 음성 입력으로만 들을 수 있다(바깥에서 받기와 마이크 소리 직접 받기가 막혀 있음) → 빠르거나 먼 말은 웹 판으로 안내
const webCard = () => h('div', { class: 'setup', id: 'webCard' }, h('p', null, h('b', null, '빠르거나 먼 말은 웹 판에서 들으세요')),
  h('p', null, '이 창은 Claude 음성 입력으로 들어요. 가까이서 하는 말에 맞춘 것이라 뉴스처럼 빠르거나 멀리서 나는 말은 자주 놓쳐요. 웹 판의 앱 인식기는 그런 말도 더 잘 알아들어요.'),
  h('div', { class: 'row' }, h('a', { class: 'btn primary small', href: WEB_URL, target: '_blank', rel: 'noopener' }, '웹 판 열기')));

// ── 내 말로 답하기(우리말 → 영어 세 가지) · 상대 말 써 넣기·고치기 ──
const MAKE_HEAD = { ko: '우리말로 말하기', auto: '우리말로 말하기', type: '우리말을 영어로', in: '상대 말 써 넣기', fix: '상대 말 고치기' };
function openMake(kind, text = '', en = '', it = null) {
  quitMic(); hush(); stopMake();
  T.make = { kind, text, en, it, opts: [], busy: false, err: null, src: '' };
  armBack('make', closeMake);
  renderAll();
  const ta = $('#mkText');
  if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollIntoView({ block: 'nearest' }); }
}
function dropMake() { stopMake(); disarmBack('make'); T.make = null; }
function closeMake() { quitMic(); dropMake(); renderAll(); focusNow(false); }
function makeSide() {
  const M = T.make, partner = M.kind === 'in' || M.kind === 'fix';
  const out = [h('div', { class: 'shead' }, h('h2', null, MAKE_HEAD[M.kind]), textBtn('btnMkClose', T.item && !partner && !T.tab ? '답 보기로' : '닫기', '', closeMake))];
  if (T.st === 'ko' || M.kind === 'auto') { out.push(h('p', { class: 'mylive', id: 'myLive' }, M.text || h('span', { class: 'dots' }, T.open ? '듣는 중' : '마이크 여는 중')), h('p', { class: 'hint', id: 'koHint', role: 'status' }, koHint(M)), autoRow()); return out; }
  const ta = h('textarea', { id: 'mkText', rows: partner ? 3 : 2, lang: partner ? 'en' : 'ko', maxlength: 1200, 'aria-label': partner ? '상대가 한 영어' : '하고 싶은 말',
    placeholder: partner ? '상대가 한 말을 영어로 쓰거나 붙여 넣으세요' : '하고 싶은 말을 우리말로 쓰세요' });
  ta.value = M.text; ta.readOnly = M.busy;
  const go1 = h('button', { id: 'mkGo', class: 'btn primary', type: 'button', onclick: () => submitMake(ta.value) });
  const label = () => { go1.textContent = partner ? '번역하기' : ta.value.trim() && !hasHangul(ta.value) ? '이대로 말하기' : '영어로 바꾸기'; go1.disabled = !ta.value.trim() || M.busy; };
  ta.addEventListener('input', () => { M.text = ta.value; label(); });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submitMake(ta.value); } });
  label();
  // 답 보기를 고칠 때: 우리말로 고칠지 영어로 바로 고칠지
  const swap = M.en ? textBtn('mkSwap', hasHangul(M.text) ? '영어로 고치기' : '우리말로 고치기', '', () => { const t = hasHangul(ta.value); if (t) { M.ko = ta.value; M.text = M.en; } else { M.en = ta.value; M.text = M.ko || M.text; } renderSide(); const x = $('#mkText'); if (x) x.focus(); }) : null;
  const other = M.kind === 'type' && !M.en && !M.opts.length && !M.busy ? textBtn('mkIn', '상대 말 써 넣기', '', () => openMake('in')) : null;
  out.push(h('div', { class: 'mkbox' }, ta, h('div', { class: 'row' }, go1, swap, other)));
  if (M.why && M.opts.length) out.push(whyNote(M));
  out.push(noticeOf(M.err, M.err && M.err.code === 'unsure' ? null : () => (M.mic && koAuto() ? sayNow(M.text) : makeEnglish(M.text))));
  if (M.opts.length || M.busy) out.push(h('div', { class: 'opts', id: 'mkOpts' }, M.opts.map((o, i) => optRow(o, i)), M.busy ? ghosts(3 - M.opts.length) : null),
    h('p', { class: 'hint', id: 'mkHint' }, makeHint(M)));
  if (M.mic) out.push(autoRow());                            // 말로 한 것일 때만: 글로 쓴 말은 늘 고른다
  return out;
}
// 이 기기 안에서 옮긴 것: 무엇으로 옮겼는지와, 바로 말하지 않고 보여 주는 까닭
const makeHint = M => (M.src === 'own' ? `${netOff() ? '인터넷이 없어 ' : ''}이 기기 안에서 옮긴 기계 번역이에요. 우리말은 영어를 다시 옮긴 뜻이니, 맞는지 보고 누르세요.` : M.src === 'set' ? (M.twin ? '묻는 말인지 하는 말인지 골라 누르세요.' : '적어 둔 문장이에요. 누르면 영어로 말해요.')
  : M.src === 'near' ? '비슷한 말이 있으면 골라 누르세요.' : M.src === 'mt' ? '간이 번역이에요. 우리말 뜻이 맞는지 보고 누르세요.' : '우리말 뜻이 맞는지 보고 누르면 영어로 말해요.');
const whyNote = M => h('div', { class: 'notice', id: 'mkWhy', role: 'status' }, h('p', null, M.src === 'own' ? `${M.why}. 틀렸으면 글을 고쳐 다시 바꿔 보세요.` : M.why), M.src === 'near' && !IN_CLAUDE && ownCan() ? h('div', { class: 'row' }, h('button', { id: 'whyOff', class: 'btn small', type: 'button', onclick: () => go('settings', true, 'off') }, '설정 열기')) : null);
function paintMake() {
  const M = T.make, box = $('#mkOpts'), ta = $('#mkText'), b = $('#mkGo');
  if (!box || !ta || !b) { renderSide(); return; }
  growOpts(box, M.opts, M.busy ? 3 - M.opts.length : 0);
  ta.readOnly = M.busy; b.disabled = M.busy || !ta.value.trim();
}
function submitMake(value) {
  const M = T.make, t = squash(value);
  if (!M || !t || M.busy) return;
  if (M.kind === 'in') { partnerSaid(t, true); return; }
  if (M.kind === 'fix') {
    const it = M.it || T.item;
    if (!it) { partnerSaid(t, true); return; }
    it.raw = t; it.en = cleanEn(t); it.typed = true;
    if (it.t) { it.ko = ''; dropMake(); sendLine(it); replyTalk(); renderAll(); focusNow(); } else runTurn(it);
    return;
  }
  if (!hasHangul(t)) { say({ en: cleanEn(t), ko: M.en && wordsDiffer(M.en, t) ? '' : M.ko || '' }); return; }
  makeEnglish(t);
}
function stopMake() { if (T.make && T.make.ctl) T.make.ctl.abort(); }
async function makeEnglish(ko) {
  stopMake();
  const M = T.make = { kind: 'type', mic: !!(T.make && T.make.mic), text: ko, en: '', opts: [], busy: true, err: null, src: '', why: '', twin: false, ctl: new AbortController() }, sig = M.ctl.signal;
  const live = () => T.make === M && !sig.aborted;
  if ($('#mkText')) $('#mkText').blur();
  renderSide();
  try {
    const own = async why => { const box = IN_CLAUDE ? null : ownBox(await ownSay(ko, live)); if (!live()) return; if (!box) throw why && !netOff() ? why : noEnglish(); Object.assign(M, box); };   // 이 기기 안에서
    if (aiOn()) {
      const eat = t => { if (!live()) return; const list = parseTurn(t, 3).opts; if (list.length > M.opts.length) { M.opts = list; paintMake(); } };
      try { eat(await ask(askSay(ko, ctxOf(null)), { tier: mainTier(), max: mainTier() === 'default' ? 4000 : 1200, signal: sig, onText: eat, first: enHere() ? FIRST_OWN : 0 })); }
      catch (e) { if (!live() || M.opts.length || !e || !NET_BAD.includes(e.code)) throw e; await own(e); }
      if (live() && !M.opts.length) throw { code: 'empty', text: '영어로 바꾸지 못했어요. 다시 해 보세요.' };
      if (live()) warmVoices(M.opts);
    } else if (enHere() || !mtOn() || netOff()) await own();
    else {
      const en = cleanEn(await mt(ko, 'ko', 'en', sig)), back = live() ? await mt(en, 'en', 'ko', sig).catch(() => '') : '';
      if (live()) { M.src = 'mt'; M.opts = uniqOpts([{ tag: '간이 번역', en, ko: back || ko }]); if (!M.opts.length) throw { code: 'mt', text: '영어로 바꾸지 못했어요. 다시 해 보세요.' }; }
    }
  } catch (e) { if (live() && e && e.code !== 'cancelled') { M.err = e.text ? e : { text: '영어로 바꾸지 못했어요. 다시 해 보세요.' }; noteKeyErr(e); } }
  if (T.make === M) { M.busy = false; if (M.err || M.src) renderSide(); else paintMake(); }
}

// ── 맨 아래: 마이크와 글, 말하는 동안에는 한마디 넷 ──
function renderDock() {
  const b = $('#btnHear'), k = $('#btnKo'), t = $('#btnType'), bar = $('#kitBar');
  if (!b) return;
  if (bar && /^pack/.test(bar.key || '') && offerNow() !== 'pack') paintKit();      // 대화를 시작했으면 권하는 띠를 거둔다
  const mic = !!micKind('en') || (IN_CLAUDE && !CL.dictReady), st = T.st;
  const face = (icon, big, small) => b.replaceChildren(icEl(icon, 26), h('span', null, h('b', null, big), small ? h('small', null, small) : null));
  b.className = 'hearbtn' + (st === 'hear' ? ' on' + (T.open ? ' open' : '') + (T.mic && T.mic.own ? ' lvl' : '') : st === 'say' ? ' saying' : '');
  b.setAttribute('aria-pressed', String(st === 'hear'));
  if (st !== 'hear') b.style.removeProperty('--v');
  if (st === 'hear' && T.flow) face('stop', !T.open ? '마이크 여는 중' : T.flow.ending ? '마치는 중' : '듣는 중', T.flow.ending ? '' : T.flow.lag ? lagText(T.flow.lag) : T.flow.late ? `${T.flow.late}초 늦게 적는 중` : T.open ? '누르면 답 보기' : '');
  else if (st === 'hear') face('stop', T.open ? '듣는 중' : '마이크 여는 중', T.open ? '누르면 바로 번역해요' : '');
  else if (st === 'say') face('stop', '말하는 중', '누르면 멈춰요');
  else face(mic ? 'mic' : 'kbd', mic ? '상대 말 듣기' : '상대 말 써 넣기', '');
  const kmic = !!micKind('ko');
  k.hidden = !kmic && !(IN_CLAUDE && !CL.dictReady);
  k.className = 'sidebtn ko' + (st === 'ko' ? ' on' : '');
  k.setAttribute('aria-pressed', String(st === 'ko'));
  const auto = st !== 'ko' && koAuto();
  k.setAttribute('aria-label', st === 'ko' ? '우리말 다 했어요' : auto ? '우리말로 말하면 바로 영어로 말하기, 자동 말하기 켜짐' : '우리말로 말하면 영어로 바꾸기');
  k.replaceChildren(icEl(st === 'ko' ? 'stop' : 'mic', st === 'ko' ? 24 : 20), h('span', null, st === 'ko' ? '다 했어요' : '우리말로 말하기'), auto ? h('i', { class: 'autotag', 'aria-hidden': 'true' }, '자동') : '');
  t.setAttribute('aria-label', '하고 싶은 말을 글로 쓰기');
  t.replaceChildren(icEl('kbd', 24), h('span', null, '글로 쓰기'));
}

// ── 듣기 ──
function quitMic() {
  const m = T.mic, F = T.flow;
  if (F) F.ending = true;
  if (m) m.cancel();   // 계속 듣기면 아직 문장이 되지 않은 글까지 내보내고(onLine) 끝난다
  if (F) { F.cut = F.conv.items.length; F.cutAt = Date.now(); }   // 앱 인식기는 이 뒤에도 남은 소리를 마저 적는다(lateLine)
  T.mic = null;
  dropFlow();
  if (T.st === 'hear' || T.st === 'ko') { T.st = ''; T.live = ''; T.open = false; }
}
function hush() { T.sayId = ''; if (T.st === 'say') T.st = ''; stopSpeak(); }
function quiet() { hush(); renderFeed(); renderDock(); }
// 켜자마자(0.35초 안) 또 눌린 것은 잘못 두 번 눌린 것으로 본다. 끄려던 것이면 다시 누른다
const justOn = () => Date.now() - T.onAt < 350;
function hearPartner(auto) {
  if (T.st === 'say') { quiet(); return; }
  if (T.st === 'hear') { if (justOn()) return; if (T.flow && !T.flow.ending) { T.flow.ending = true; T.stick = true; renderDock(); paintTalk(); } if (T.mic) T.mic.stop(); return; }
  if (!micKind('en')) { if (IN_CLAUDE && !CL.dictReady) toast('마이크를 준비하고 있어요. 잠시 뒤 다시 누르세요.'); else openMake('in'); return; }
  if (!auto) kitAuto();
  kitWarm();
  if (!SR_CLASS && KIT.ear.st === 'need') { openFree(); return; }   // 음성 인식이 없는 브라우저(파이어폭스 등): 앱 인식기를 받아야 들을 수 있다
  if (store.settings.listen === 'flow') { hearLong(auto); return; }
  quitMic(); hush(); dropMake();
  T.st = 'hear'; T.live = ''; T.open = false; T.onAt = Date.now();
  keepAwake();
  const me = {};
  me.h = hear({ lang: 'en',
    onOpen: () => { if (T.mic === me.h) { T.open = true; renderDock(); } },
    onVol: v => { if (T.mic === me.h) paintVol(v); },
    onText: t => {
      if (T.mic !== me.h) return;
      const first = !T.live, was = longOf(T.live);
      T.live = t;
      if (first || was !== longOf(t) || !$('#bLive')) { renderFeed(); if (first) renderSide(); } else $('#bLive').textContent = t;
      if (first) focusNow(); else keepEnd();
    } });
  T.mic = me.h;
  renderAll();
  me.h.done.then(r => {
    if (T.mic !== me.h) return;   // 그새 다른 일을 시작함
    T.mic = null; T.st = ''; T.live = ''; T.open = false;
    if (r.text) { partnerSaid(r.text); return; }
    renderAll();
    if (auto && ['not-allowed', 'service-not-allowed', 'busy'].includes(r.err)) T.autoOff = true;   // 저절로 듣기가 막힌 브라우저
    else if (r.msg && !(auto && r.err === 'no-speech')) toast(r.msg, 4500);
    if (IN_CLAUDE && !micKind('en')) renderAll();
  });
}
function hearMine() {
  if (T.st === 'ko') { if (T.mic && !justOn()) T.mic.stop(); return; }
  if (!micKind('ko')) { openMake('type'); return; }
  const back = !!T.flow;
  quitMic(); hush(); stopMake();
  if (koAuto()) openSynth();
  const M = T.make = { kind: 'ko', mic: true, back, text: '', en: '', opts: [], busy: false, err: null, src: '' };
  T.st = 'ko'; T.open = false; T.onAt = Date.now();
  armBack('make', closeMake);
  keepAwake();
  const me = {};
  me.h = hear({ lang: 'ko', auto: koAuto,
    onOpen: () => { if (T.mic === me.h) { T.open = true; renderSide(); } },
    onText: t => { if (T.mic !== me.h) return; M.text = t; const el = $('#myLive'); if (el) { el.textContent = t; seeMine(el); } else renderSide(); aheadKo(M, t); } });
  T.mic = me.h;
  renderAll();
  for (const q of ['.autobox', '.shead']) { const e = $('#side ' + q); if (e) e.scrollIntoView({ block: 'nearest' }); }   // 상대 말이 길어도 이 칸이 다 보이게
  me.h.done.then(r => {
    if (T.mic !== me.h) return;
    T.mic = null; T.st = ''; T.open = false;
    renderDock();
    if (r.text) { if (koAuto()) sayNow(r.text); else makeEnglish(r.text); return; }
    dropMake(); renderAll();
    if (r.msg) toast(r.msg, 4500);
  });
}
// 내 말이 길어져 줄이 늘면 끝까지 보이게
function seeMine(el) { const n = el.offsetHeight; if (el.tall !== n) { if (el.tall) el.scrollIntoView({ block: 'nearest' }); el.tall = n; } }
// 말하고 나면 저절로 다시 듣기(웹 판, 마이크를 이미 허락한 뒤에만)
function autoHear() {
  const ok = () => !IN_CLAUDE && store.settings.auto && !T.autoOff && MIC.granted && micKind('en') && VIEW === 'talk' && !T.st && !T.make && !dialogOpen() && !$('#big') && document.visibilityState === 'visible';
  if (ok()) setTimeout(() => { if (ok()) hearPartner(true); }, 300);
}

// ── 번역과 답 보기 ──
function partnerSaid(raw, typed) {
  runTurn(addItem({ id: uid(), who: 'you', en: cleanEn(raw), ko: '', raw: squash(raw), at: Date.now(), typed: !!typed }));
}
// 묻던 것 멈추기. 상대가 이어 말해 새 차례가 되었을 뿐이면, 앞말의 번역은 마저 받는다(all: 그것도 멈춤)
function stopAsk(all) {
  T.gen++;
  const c = T.ctl;
  T.ctl = null;
  if (c && (all || !c.needKo)) c.abort();
}
// 키·크레딧 문제는 기억해 두고(다음에 또 묻지 않게) 설정으로 안내한다
function noteKeyErr(e) { if (!IN_CLAUDE && e && e.fatal && AI.key && ['key', 'credit', 'limit', 'denied'].includes(e.code)) { AI.err = e.text; AI.keep(); } }
async function runTurn(it) {
  stopAsk();
  const my = T.gen, ctl = T.ctl = new AbortController(), sig = ctl.signal, n = store.settings.nopt;
  const live = () => my === T.gen;
  dropMake();
  Object.assign(T, { item: it, tab: '', opts: [], err: null, busy: true, more: false, basic: false, wait: false, skip: false });
  it.ko = '';
  if (IN_CLAUDE && !CL.sampleReady) { renderAll(); focusNow(); await Promise.race([CL.sampleWait, new Promise(r => setTimeout(r, 12000))]); if (!live()) return; }
  // 번역이 준비되지 않았을 때: 간이 번역(켰으면) + 문장 은행의 답 보기
  const plain = async () => {
    T.busy = false;
    if (!T.opts.length) { T.basic = true; T.opts = bankReplies(it.en, n, cur().sit); }
    if (!it.ko) it.ko = knownKo(it.en);
    if (it.ko || !canKo()) return;
    T.wait = true; renderAll();
    try { it.ko = await mt(it.en, 'en', 'ko', sig); } catch (e) { if (live() && !T.err && e.code !== 'cancelled') T.err = e; }
  };
  const close = () => { T.busy = false; T.wait = false; save(); renderFeed(); renderSide(); };
  if (!aiOn()) {
    const p = plain();
    renderAll(); focusNow();
    await p;
    if (live()) close(); else { save(); renderFeed(); }
    return;
  }
  renderAll(); focusNow();
  const c = ctxOf(it), best = mainTier() === 'default';
  ctl.needKo = true;
  let lead = false;   // 답 보기를 만드는 쪽의 번역이 다 왔는지(그때부터는 그것을 보여 준다)
  // 번역이 다 왔는데 이미 다음 차례면 여기서 그만 받는다
  const gotKo = () => { ctl.needKo = false; if (!live() && !sig.aborted) { ctl.abort(); save(); renderFeed(); } };
  const putKo = k => { if (k && k !== it.ko) { it.ko = k; if (live()) paintBoard(); } };
  const eat = text => {
    if (sig.aborted) return;
    const p = parseTurn(text, n);
    if (!best || p.koDone) putKo(p.ko);
    if (p.koDone) { lead = true; gotKo(); }
    if (!live()) return;
    if (p.en && cleanEn(p.en) !== it.en) { it.en = cleanEn(p.en); paintBoard(); }
    if (!T.skip && p.opts.length > T.opts.length) { T.opts = p.opts; renderSide(); }
  };
  // 꼼꼼하게: 빠른 번역을 먼저 보여 준다
  if (best) {
    const put = t => { if (!sig.aborted && !lead) putKo(plainKo(t)); };
    ask(askKo(it.raw || it.en, c), { tier: 'quick', max: 1000, signal: sig, onText: put }).then(t => { put(t); if (it.ko) gotKo(); }).catch(() => { /* 답 보기 쪽에서 알린다 */ });
  }
  try {
    eat(await ask(askTurn(it.raw || it.en, c, n), { tier: mainTier(), max: best ? 4000 : 1800, signal: sig, onText: eat }));
    if (live() && !T.opts.length) throw { code: 'empty', text: '답 보기를 만들지 못했어요.' };
  } catch (e) {
    noteKeyErr(e);
    if (!live() || (e && e.code === 'cancelled')) { if (T.item === it && T.wait) { T.wait = false; renderFeed(); } return; }
    T.err = ownTook(e) ? null : e && e.text ? e : { code: 'odd', text: '번역하지 못했어요. 다시 해 보세요.' };
    await plain();
  }
  ctl.needKo = false;
  if (!live()) return;
  close();
  warmVoices(T.opts);
}
async function moreOpts() {
  const it = T.item, n = store.settings.nopt;
  if (!it || T.busy || T.more) return;
  if (it.t && !T.opts.length) { replyTalk(); return; }
  if (!aiOn() || T.basic && T.err && T.err.fatal) {   // 기본 답 보기: 갈래와 상관없이 두루 쓰는 답을 더 보여 준다
    T.basic = true;
    T.opts = [...T.opts, ...uniqOpts([...bankReplies(it.en, 5, cur().sit), ...['yesno', 'say', 'wh', 'request'].flatMap(k => BANK_TYPE[k].map(toOpt))], n + 2, T.opts)];
    renderSide();
    return;
  }
  stopAsk();
  const my = T.gen, ctl = T.ctl = new AbortController(), base = T.opts.slice(), best = mainTier() === 'default', tail = it.t ? talkTail(homeOf(it).items, it.t) : null;
  const live = () => my === T.gen && !ctl.signal.aborted;
  T.more = true; T.err = null; T.basic = false;
  renderSide();
  const eat = t => { if (!live()) return; const add = parseTurn(t, n, base).opts; if (base.length + add.length > T.opts.length) { T.opts = [...base, ...add]; renderSide(); } };
  try {
    eat(await ask(askMore(tail ? tail.said : it.raw || it.en, ctxOf(tail ? tail.first : it), n, base), { tier: mainTier(), max: best ? 4000 : 1500, signal: ctl.signal, onText: eat }));
    if (live() && T.opts.length === base.length) throw { code: 'empty', text: '다른 답을 만들지 못했어요.' };
  } catch (e) { if (live() && e && e.code !== 'cancelled') { T.err = e.text ? e : { text: '다른 답을 만들지 못했어요.' }; noteKeyErr(e); } }
  if (!live()) return;
  T.more = false;
  renderSide();
  warmVoices(T.opts.slice(base.length));
}

// ── 영어로 말하기 ──
// 줄·단추를 눌렀을 때: 누르면 화면이 움직이므로 잇달아 두 번 눌린 것은 한 번으로
function tap(o) { const now = Date.now(); if (now - T.pickAt < 450) return; T.pickAt = now; say(o); }
function say(o) {
  T.back = !!T.flow;   // 듣다가 답했으면 말한 뒤 이어서 듣는다
  quitMic();
  const sc = $('#scroll'), side = $('#side'), y = side && (!T.item || T.tab === 'ex') ? side.getBoundingClientRect().top : null;
  const it = addItem({ id: uid(), who: 'me', en: o.en, ko: o.ko || '', raw: '', at: Date.now() });
  T.said = o.own || o.flip ? { id: it.id, back: o.own && o.back || '', flip: o.flip || '' } : null;
  dropMake();
  speakItem(it, true);
  renderSide();
  if (y !== null) sc.scrollTop += side.getBoundingClientRect().top - y;   // 예시 문구: 위에 말이 늘어도 고르던 목록이 화면에서 밀리지 않게
  focusNow();
}
async function speakItem(it, auto) {
  quitMic();
  T.st = 'say'; T.sayId = it.id;
  keepAwake();
  const p = speak(it.en);   // 누른 그 자리에서 시작해야 소리가 나는 브라우저가 있다
  renderFeed(); renderDock();
  const r = await p;
  if (T.sayId !== it.id || T.st !== 'say') return;
  T.st = ''; T.sayId = '';
  renderFeed(); renderDock();
  if (auto && r === 'ok' && !(T.item && T.drill === T.item.id)) autoHear();   // 혼자 해 볼 때는 마이크를 켜지 않는다
}
// 상대 말을 영어로 다시 들어 보기(나에게)
async function replay(it) {
  quitMic();
  if (T.st === 'say') { quiet(); return; }
  T.st = 'say'; T.sayId = 'replay';
  const p = speak(it.en);
  renderDock();
  await p;
  if (T.sayId === 'replay') { T.st = ''; T.sayId = ''; renderDock(); }
}
// 혼자 연습하기: 상대 대신 앱이 그 상황의 한마디를 하고, 번역·답 보기가 그대로 나온다. 답한 뒤 ‘다음 연습 문장’으로 이어 간다
const DRILL = { sit: '', at: 0 };
function demo() {
  const id = cur().sit, list = drillOf(id);
  quitMic(); hush();
  if (DRILL.sit !== id) Object.assign(DRILL, { sit: id, at: 0 });
  const d = list[DRILL.at++ % list.length];
  speak(d.en);
  partnerSaid(d.en);
  T.drill = T.item.id;
  renderSide();
}

// ── 상황·새 대화·크게 보기 ──
function openSit() {
  const note = h('textarea', { id: 'sitNote', rows: 3, maxlength: ME_MAX, placeholder: '예: 오늘 만나는 사람, 만나는 까닭, 알려 줄 조건' });
  note.value = store.note;
  note.addEventListener('input', () => { store.note = note.value; save(); });
  const chips = h('div', { class: 'sitbox', role: 'radiogroup', 'aria-label': '상황' }), sub = h('p', { id: 'sitSub', class: 'sitsub', 'aria-live': 'polite' });
  const pick = s => { cur().sit = store.sit = s.id; save(); draw(); $(`[data-sit=${s.id}]`, chips).focus({ preventScroll: true }); const nm = $('#sitName'); if (nm) nm.textContent = s.ko; const sd = $('#side'); if (sd && !T.make && (!T.item || T.tab)) { sd.dataset.key = ''; renderSide(); } };
  const chip = s => { const on = cur().sit === s.id; return h('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), role: 'radio', 'aria-checked': String(on), dataset: { sit: s.id }, onclick: () => pick(s) }, s.ko); };
  const draw = () => {
    chips.replaceChildren(...SIT_GROUPS.flatMap(([g, name]) => [h('h3', { class: 'sithead' }, name), h('div', { class: 'sits' }, SITS.filter(s => s.g === g).map(chip))]));
    const s = sitOf(cur().sit);
    sub.replaceChildren(h('b', null, s.ko), ' ' + s.sub);
  };
  draw();
  openDialog(h('div', { class: 'dlgbox pick', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'sitT' },
    h('h2', { id: 'sitT' }, '어떤 자리인가요?'), h('p', { class: 'muted' }, '상황에 맞는 예시 문구와 답 보기가 나와요.'), chips, sub,
    h('label', { class: 'lbl', for: 'sitNote' }, '오늘 메모(쓰지 않아도 돼요)'), note, h('p', { class: 'fine' }, '적어 두면 답 보기를 만들 때 참고해요.'),
    h('div', { class: 'dlgbtns' }, h('button', { id: 'sitOk', class: 'btn primary', type: 'button', onclick: closeDialog }, '이대로 하기'))));
}
function resetTurn() { quitMic(); hush(); stopAsk(true); showDown(false); dropMake(); Object.assign(T, { st: '', live: '', open: false, item: null, opts: [], busy: false, more: false, basic: false, err: null, wait: false, skip: false, sayId: '', drill: '', tab: '' }); }
function newTalk() {
  const c = cur();
  if (!c.items.length && !T.make) { toast('이미 새 대화예요.'); return; }
  resetTurn();
  if (store.settings.keep) store.past = pushPast(store.past, c);
  store.cur = newConv(store.sit, Date.now());
  save();
  if (VIEW === 'talk') viewTalk(); else go('talk');
  toast(store.settings.keep && c.items.length ? '새 대화를 시작했어요. 앞 대화는 ‘지난 대화’에 있어요.' : '새 대화를 시작했어요.');
}
// 글자를 화면 가득: 내 말은 상대에게 영어를(뒤집어 맞은편에서 읽게), 상대 말은 나에게 우리말을
function openBig(it) {
  closeBig();
  const mine = it.who === 'me', main = mine || !it.ko ? it.en : it.ko, sub = mine ? it.ko : it.ko ? it.en : '';
  const big = h('div', { class: 'bigtx', lang: hasHangul(main) ? 'ko' : 'en' }, rich(main));
  const box = h('div', { id: 'big', class: 'big', role: 'dialog', 'aria-modal': 'true', 'aria-label': '크게 보기', tabindex: '-1' },
    h('div', { class: 'bigin' }, big, sub ? h('p', { class: 'bigsub', lang: hasHangul(sub) ? 'ko' : 'en' }, sub) : null),
    h('div', { class: 'bigbtns' },
      h('button', { id: 'bigFlip', class: 'btn', type: 'button', 'aria-pressed': 'false', onclick: e => { const on = box.classList.toggle('flip'); e.currentTarget.setAttribute('aria-pressed', String(on)); } }, icEl('flip', 20), '뒤집기'),
      mine ? h('button', { id: 'bigSay', class: 'btn', type: 'button', onclick: () => speakItem(it, false) }, icEl('sound', 20), '말하기') : null,
      h('button', { id: 'bigClose', class: 'btn primary', type: 'button', onclick: closeBig }, '닫기')));
  document.body.append(box);
  armBack('big', closeBig);
  const kr = hasHangul(main), word = Math.max(...main.split(/\s+/).map(w => w.length));
  const fit = () => { const b = box.firstChild.getBoundingClientRect(), w = b.width - 48, v = Math.sqrt(w * b.height * 0.6 / ((kr ? 1.25 : 0.72) * main.length)); big.style.fontSize = `${Math.round(clamp(Math.min(v, w / ((kr ? 1 : 0.62) * word)), 24, 92))}px`; };
  fit();
  box.fitFn = fit;
  addEventListener('resize', fit);
  box.focus({ preventScroll: true });
}
function closeBig() { const b = $('#big'); if (!b) return false; disarmBack('big'); removeEventListener('resize', b.fitFn); b.remove(); return true; }

// 화면이 저절로 꺼지지 않게(쓸 수 있는 브라우저에서)
let lock = null, lockWant = false;
async function keepAwake() {
  lockWant = true;
  if (lock || !navigator.wakeLock || document.visibilityState !== 'visible') return;
  try { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } catch (e) { lock = null; }
}
function letSleep() { lockWant = false; if (lock) lock.release().catch(() => {}); }
