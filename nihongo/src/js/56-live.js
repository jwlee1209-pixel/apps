// ───────────────────────── 실시간 자막: 뉴스·학술 발표를 들으며 일본어·우리말 자막 ─────────────────────────
// 듣기 시작 → 말하는 대로 아래 줄에 뜨고, 한 문장이 되면 위로 쌓이며 우리말이 붙는다 → 멈추면 ‘들은 말’로 남아 다시 보고 한 줄씩 공부한다
//  · 알아듣기는 앱 안 인식기가 처음 값이다(v1.7). 못 쓰거나 켜지 못하면 브라우저의 음성 인식으로 잇는다. 일본어가 먼저고, 우리말은 틈나는 대로 붙는다
//  · 컴퓨터 크롬은 앱 안에서 튼 유튜브나 다른 탭·프로그램의 소리를 마이크 없이 바로 듣고, 영상 위에 자막 창을 띄울 수 있다. 휴대폰은 마이크로 듣는다
//  · 들어오는 소리의 크기를 막대로 보이고, 자막이 안 나오면 까닭(소리가 안 들어옴·말로 알아듣지 못함·인식이 답하지 않음)을 갈라 알린다
//  · 소리는 남기지 않는다. 들은 글은 이 브라우저(nihongo.live)에만 최근 것부터 남긴다
const LIVE_KEY = 'nihongo.live', LIVE_ROWS = 160;   // 듣는 동안 화면에 두는 줄 수
// demo 시험해 보기({ ac 소리 장치, buf 지어낸 뉴스, out 넣는 곳, played 튼 때 })
const LV = { on: false, busy: false, T: null, h: null, cap: null, text: '', open: 0, any: false, lag: '', ending: false, leave: false, base: 0, t0: 0, stick: true, auto: 0, hold: 0, pip: null, note: '', off: null,
  src: '', demo: null, tube: null, gg: null, meter: false, loud: 0, heard: 0, ear: false, snd: false, deaf: '', lev: -1, swap: '' };   // src 듣는 곳, tube 트는 영상, gg 소리 크기 재는 것, loud·heard 마지막으로 소리·글이 온 때, ear·snd 인식기가 마이크를 열었는지·소리를 들었는지, deaf 안 들리는 까닭, swap 멈춘 뒤 바꿀 듣는 곳('ears' 면 알아듣기 시험)
let liveNo = 0;
const LOGS = {
  list: null, gone: new Set(), timer: 0, full: false,
  read() { try { const a = JSON.parse(localStorage.getItem(LIVE_KEY) || '[]'); return (Array.isArray(a) ? a : []).map(unpackTalk).filter(Boolean); } catch (e) { return []; } },
  load() { if (!this.list) this.list = this.read(); return this.list; },
  keep() {
    clearTimeout(this.timer); this.timer = 0;
    const L = this.load();
    for (const T of this.read()) if (!this.gone.has(T.id) && !L.some(x => x.id === T.id)) L.push(T);   // 다른 창에서 들은 것
    L.sort((a, b) => (b.u || b.t) - (a.u || a.t));   // 마지막으로 들은 것이 앞으로(이어 듣는 옛것이 밀려나지 않게)
    let keep = trimTalks(L.filter(T => T.lines.length));
    for (;;) {
      try { localStorage.setItem(LIVE_KEY, JSON.stringify(keep.map(packTalk))); this.full = false; break; } catch (e) {
        if (keep.length < 2) { if (!this.full) toast('이 브라우저의 저장 칸이 꽉 차 들은 말을 남기지 못합니다. 멈춘 뒤 글을 복사해 두세요.', 6000); this.full = true; break; }
        keep = keep.slice(0, -1);   // 꽉 차면 오래된 것부터 버린다
      }
    }
    for (const T of L) if (!keep.includes(T) && T !== LV.T) this.gone.add(T.id);
    this.list = L.filter(T => keep.includes(T) || T === LV.T);
  },
  soon() { if (!this.timer) this.timer = setTimeout(() => this.keep(), 1500); },
  drop(T) { this.gone.add(T.id); this.list = this.load().filter(x => x !== T); this.keep(); },
};
window.addEventListener('pagehide', () => { if (LOGS.timer) LOGS.keep(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && LOGS.timer) LOGS.keep(); });

const SRC_NAME = { tube: '유튜브', tab: '컴퓨터 소리', mic: '마이크' };
const srcOk = v => (v === 'tube' ? canTube() : v === 'tab' ? canTab() : v === 'mic');
// 듣는 곳: 고른 것 → 컴퓨터는 유튜브(파일로 연 화면이면 컴퓨터 소리) → 마이크. 휴대폰은 고르기 전에는 마이크
const liveSrc = () => { const p = store.settings.lvPick; return srcOk(p) ? p : DEV.mobile ? 'mic' : ['tube', 'tab', 'mic'].find(srcOk); };
const tubeNow = () => { const S = store.settings; return S.lvTube === 'url' ? tubeOf(S.lvUrl) : { id: (TUBES.find(x => x[2] === S.lvTube) || TUBES[0])[2], at: 0 }; };
const byOwn = () => (LV.on ? !!(LV.h && LV.h.own) : hearEng() === 'own');      // 지금 앱 안 인식기로 듣는지
const hintFor = () => ({ src: LV.src, mobile: DEV.mobile, android: DEV.android && !byOwn(), stops: muffles(), tab: canTab(), other: DEV.other && !byOwn() });
// 듣기 좋은 곳 [이름, 풀이, 주소]
const LIVE_LINKS = [
  ['뉴스', [
    ['NHK やさしいことばニュース', '쉬운 말로 읽어 주는 뉴스. 처음 듣기에 좋습니다', 'https://news.web.nhk/news/easy/'],
    ['テレ朝NEWS24', '24시간 뉴스 생방송(유튜브)', 'https://www.youtube.com/watch?v=coYw-eVU0Ks'],
    ['日テレNEWS', '뉴스 생방송 목록(유튜브)', 'https://www.youtube.com/@ntv_news/streams'],
    ['TBS NEWS DIG', '뉴스 생방송 목록(유튜브)', 'https://www.youtube.com/channel/UC6AG81pAkf6Lbi_1VC5NmPA/streams'],
  ]],
  ['학술 발표·강의', [
    ['UTokyo Channel', '도쿄대 강의·강연·심포지엄 영상', 'https://ch.u-tokyo.ac.jp/'],
    ['京都大学 動画サイト', '교토대 공개 강의·강연회 영상', 'https://www.channel.pr.kyoto-u.ac.jp/'],
  ]],
];

// ── 준비 화면 ──
function showLive() {
  if (LV.on) { drawRun(); return; }
  hush();
  if (store.kuro && KURO.st === 'none') loadKuro();
  const eng = hearEng(), body = screen('live', '실시간 자막'), src = liveSrc(), past = LOGS.load(), srcs = (DEV.mobile ? ['mic', 'tube', 'tab'] : ['tube', 'tab', 'mic']).filter(srcOk);
  body.append(h('h2', { class: 'h2', text: '들리는 일본어를 바로 자막으로' }),
    h('p', { class: 'lead2', text: '뉴스나 학술 발표를 틀어 놓으면 한 문장씩 일본어와 우리말로 보여 줍니다. 들은 말은 남아서 나중에 한 줄씩 공부할 수 있습니다.' }),
    LV.note ? h('p', { class: 'note note--shu', id: 'lvNote', role: 'alert', style: 'margin:0 0 12px', text: LV.note }) : '',
    h('div', { class: 'card lvstart' },
      eng === 'sr' && DEV.other && !DEV.ios ? otherNote('자막이 나오지 않으면') : null,
      srcs.length > 1 ? h('div', { style: 'margin:0 0 12px' }, seg(srcs.map(v => [v, SRC_NAME[v]]), src, v => { store.settings.lvPick = v; save(); LV.note = ''; showLive(); }, '무엇으로 듣나')) : null,
      src === 'tube' ? tubeBox() : null,
      src === 'tube' ? h('p', { class: 'hint', id: 'lvHow', style: 'margin:0' }, DEV.mobile ? '영상 소리를 이 휴대폰의 마이크로 다시 듣습니다. 이어폰을 빼고 소리를 키우세요.' : ['뜨는 창에서 ', h('b', { text: '‘탭 오디오도 허용’' }), '을 켜 둔 채 ', h('b', { text: '‘허용’' }), '을 누르세요. 스피커나 마이크를 거치지 않으니 볼륨이 작아도 됩니다.'])
        : src === 'tab' ? h('ol', { class: 'lvhow', id: 'lvHow' },
          h('li', { text: '다른 탭에서 뉴스나 강의 영상을 틀어 둡니다.' }),
          h('li', null, '아래 단추를 누르고, 뜨는 창에서 그 탭을 고른 뒤 ', h('b', { text: '‘탭 오디오도 공유’' }), '를 켭니다.'),
          DEV.win ? h('li', null, '줌이나 동영상 재생기의 소리는 ‘전체 화면’을 고르고 ', h('b', { text: '‘시스템 오디오도 공유’' }), '를 켜면 됩니다.') : null)
        : h('p', { class: 'hint', id: 'lvHow', style: 'margin:0', text: !DEV.mobile ? `TV·스피커나 발표장에서 나는 소리를 마이크로 듣습니다. ${canTab() ? `이 컴퓨터에서 튼 영상은 ${canTube() ? '‘유튜브’나 ‘컴퓨터 소리’' : '‘컴퓨터 소리’'}로 들어야 잘 들립니다.` : '소리 나는 쪽에 가까이 두세요.'}`
          : `TV·컴퓨터·스피커나 발표장에서 나는 소리를 이 기기의 마이크로 듣습니다. 소리 나는 쪽에 가까이 두세요. ${muffles() ? '이 휴대폰에서 튼 영상은 들을 수 없습니다. 듣기를 시작하면 크롬이 그 소리를 멈춥니다(크롬 160판부터는 멈추지 않습니다).' : canTube() ? '이 휴대폰에서 볼 유튜브는 위에서 ‘유튜브’를 고르세요.' : '이 휴대폰에서 튼 영상은 잘 들리지 않을 수 있습니다.'}` }),
      h('div', { id: 'lvKit' }),
      h('button', { class: 'btn btn--primary btn--block lvgo', type: 'button', id: 'btnLive', disabled: eng ? null : true, onclick: () => startLive() }, h('span', { html: ic(src === 'tube' ? 'play' : 'sound', 22) }), src === 'tube' ? '틀고 듣기 시작' : '듣기 시작'),
      eng === 'sr' && (canTab() || DEV.android) ? h('p', { class: 'hint lveng', id: 'lvTest', role: 'status' }, '자막이 나오지 않으면 ', testBtn('알아듣기 시험')) : null,
      eng === 'sr' ? h('div', { id: 'lvLocal' }) : null,
      eng ? h('p', { class: 'hint lveng', id: 'lvEng' }) : h('p', { class: 'hint bad', id: 'lvNoSr', text: hearMsg('service-not-allowed') }),
      canTab() ? null : h('p', { class: 'hint', text: DEV.mobile ? '컴퓨터 크롬에서 이 앱을 열면 유튜브나 컴퓨터에서 나는 소리를 마이크 없이 바로 들을 수 있습니다.' : '크롬 135판부터는 유튜브나 컴퓨터에서 나는 소리를 마이크 없이 바로 들을 수 있습니다.' })));
  paintEng(); paintKit(); kitWatch.add(paintKit);
  if (eng === 'sr') { paintLocal(); PACK.watch.add(paintLocal); packCheck(); }
  if (KIT.ear.st) kitWarm(); else kitCheck().then(() => { if ($('#live') && !LV.on) { if (hearEng() !== eng) showLive(); else kitWarm(); } });
  if (KURO.st !== 'ready' && !store.kuro) body.append(h('div', { style: 'margin-top:12px' }, dictCard()));
  if (past.length) {
    const box = h('div', { class: 'list', id: 'lvPast' }), draw = n => {
      box.replaceChildren(...past.slice(0, n).map(T => h('button', { class: 'lrow', type: 'button', dataset: { id: T.id }, onclick: () => go('livelog', T.id) },
        h('span', null, h('b', { class: 'clip', text: T.name }), h('small', { class: 'num', text: talkMeta(T) })), h('span', { html: ic('next', 18) }))),
      past.length > n ? h('button', { class: 'lrow', type: 'button', onclick: () => draw(LOG_MAX) }, h('span', { text: `앞서 들은 말 ${past.length - n}개 더 보기` })) : '');
    };
    draw(3);
    body.append(h('div', { class: 'unit-h' }, h('b', { text: '들은 말' }), h('small', { text: '이 브라우저에 남긴 것' })), box);
  }
  for (const [name, all] of LIVE_LINKS) {
    const rows = all.filter(x => !(src === 'tube' && TUBES.some(y => x[2].endsWith(y[2]))));   // 위에서 바로 틀 수 있는 것은 뺀다
    body.append(h('div', { class: 'unit-h' }, h('b', { text: name }), h('small', { text: '새 창에서 열립니다' })),
      h('div', { class: 'list' }, rows.map(([t, sub, url]) => h('a', { class: 'lrow', href: url, target: '_blank', rel: 'noopener noreferrer' }, h('span', null, h('b', { lang: 'ja', text: t }), h('small', { text: sub })), h('span', { html: ic('next', 18) })))));
  }
  body.append(h('div', { class: 'unit-h' }, h('b', { text: '우리말 번역' })), koCard(),
    h('p', { class: 'foot', text: eng === 'own' ? '소리는 저장하지도, 밖으로 보내지도 않습니다. 들은 글은 이 브라우저에만 남습니다(무료 번역 서버나 Claude로 옮길 때는 그 글이 거기로 갑니다). 알아듣기는 ReazonSpeech, 번역은 모질라 파이어폭스 번역의 모형을 씁니다.' : '소리는 저장하지 않습니다. 크롬·엣지는 소리를 구글·마이크로소프트의 음성 인식 서버로 보내 글로 바꿉니다(이 컴퓨터 안에서 알아듣기를 켜면 보내지 않습니다). 남이 들으면 안 되는 회의에는 쓰지 마세요. 들은 글은 이 브라우저에만 남습니다.' }));
}
// 시작 단추 위의 칸: 앱 안 인식기를 받았는지, 받는 중이면 얼마나, 못 쓰면 까닭. 시험해 보기·지우기·브라우저 인식기로 바꾸기
function paintKit() {
  const el = $('#lvKit'), E = KIT.ear, T = KIT.ko, eng = hearEng(), died = store.kitDied && store.kitDied.ear, web = store.settings.lvEar === 'web' && !!SR_CLASS;
  if (!el || LV.on) return;
  const ko = wantOwnKo() || !TR.st && ownKoCan() && store.settings.lvKoOwn && DEV.mobile, need = E.miss + (ko ? T.miss : 0), busy = E.p ? E : T.p ? T : null;
  const key = [eng, E.st, E.miss, T.st, T.miss, ko, died, web, busy && kitPct(busy)].join('|');
  if (el.key === key) return;
  el.key = key;
  const link = (id, text, f) => h('button', { class: 'linkbtn', type: 'button', id, text, onclick: f }), again = () => { delete store.kitDied; store.settings.lvEar = ''; save(); if (E.st === 'bad') E.st = E.miss ? 'need' : 'have'; showLive(); };
  const bar = busy && busy.st === 'load' && busy.all ? h('div', { class: 'kitbar', role: 'progressbar', 'aria-valuenow': String(kitPct(busy)), 'aria-label': kitText(busy) }, h('i', { style: `width:${kitPct(busy)}%` })) : '';
  if (!ownCan()) { el.replaceChildren(); return; }
  if (eng !== 'own') {
    el.replaceChildren(h('p', { class: 'hint', id: 'kitWhy' }, web ? '브라우저 인식기로 듣도록 골라 두었습니다. ' : died ? '지난번에 앱 인식기를 켜다 화면이 멎었습니다. 이 기기에는 버거운 것 같아 브라우저 인식기로 듣습니다. ' : `앱 인식기를 쓰지 못해(${E.err}) 브라우저 인식기로 듣습니다. `, link('btnOwn', web ? '앱 인식기로 바꾸기' : '다시 해 보기', again)));
    return;
  }
  el.replaceChildren(h('p', { class: 'hint', id: 'kitNote', role: 'status' }, !E.st ? '이 기기 안에서 알아듣습니다.' : busy ? `${kitText(busy)}입니다${busy === E ? '. 지금 듣기를 시작해도 됩니다. 받는 동안 나는 소리도 담아 두었다가 자막으로 보여 드립니다.' : '. 그동안에도 들을 수 있습니다.'}`
    : need ? `처음 한 번 ${E.miss ? `인식기${ko && T.miss ? '와 번역기' : ''}` : '번역기'}를 받습니다(약 ${mb(need)}MB, 와이파이에서 하세요). 받는 동안 나는 소리도 담아 두었다가 자막으로 보여 드립니다.`
      : '이 기기 안에서 알아듣습니다. 소리가 밖으로 나가지 않고, 휴대폰의 일본어 자료도 필요 없습니다.'),
  bar, !E.st ? '' : h('p', { class: 'hint kitacts' }, link('btnDemo', '지어낸 뉴스로 시험해 보기', () => startLive(null, true)), !busy && (E.st === 'have' || E.st === 'ok' || T.st === 'have' || T.st === 'ok') ? link('btnErase', '받아 둔 것 지우기', async () => { if (await ask('받아 둔 인식기와 번역기를 지울까요? 다음에 들을 때 다시 받습니다.', { ok: '지우기', danger: true })) { await kitErase(); el.key = ''; paintKit(); toast('지웠습니다.'); } }) : null,
    SR_CLASS && !busy ? link('btnWeb', '브라우저 인식기로 바꾸기', () => { store.settings.lvEar = 'web'; save(); showLive(); }) : null));
}
// 크롬이 아닌 브라우저로 열렸다고 알린다(안드로이드는 크롬으로 여는 단추까지)
function otherNote(when) {
  const url = chromeUrl();
  return h('div', { class: 'note note--shu', id: 'lvOther', style: 'margin:0 0 12px' }, DEV.android ? `지금 크롬이 아닌 브라우저${DEV.name ? `(${DEV.name})` : ''}로 열려 있습니다. ${when} 크롬에서 여세요. 공부한 기록은 브라우저마다 따로이니 설정의 ‘옮기기’로 옮기면 됩니다.` : `${DEV.name || '이 브라우저'}에서는 음성 인식이 안 될 수 있습니다. ${when} 크롬으로 여세요.`,
    url ? h('a', { class: 'btn', href: url, style: 'display:flex;margin-top:10px', text: '크롬에서 열기' }) : null);
}
// 앱 안에서 틀 영상 고르기: 24시간 뉴스 두 곳, 또는 유튜브 주소
function tubeBox() {
  const S = store.settings, cur = S.lvTube === 'url' ? 'url' : (TUBES.find(x => x[2] === S.lvTube) || TUBES[0])[2];
  const pick = v => { S.lvTube = v; save(); box.querySelectorAll('input[type=radio]').forEach(r => { r.checked = r.value === v; }); $('#lvUrlBad', box).hidden = true; };
  const row = (v, name, sub, ja) => h('label', { class: 'lvpick' }, h('input', { type: 'radio', name: 'lvtube', value: v, checked: v === cur || null, onchange: () => pick(v) }), h('span', null, h('b', { lang: ja ? 'ja' : null, text: name }), h('small', { text: sub })));
  const url = h('input', { class: 'inp', id: 'lvUrl', type: 'url', inputmode: 'url', autocomplete: 'off', spellcheck: 'false', placeholder: 'https://www.youtube.com/watch?v=…', value: S.lvUrl || '', 'aria-label': '유튜브 영상 주소' });
  url.addEventListener('focus', () => pick('url'));
  url.addEventListener('input', () => { S.lvUrl = url.value.trim(); pick('url'); });
  url.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) startLive(); });
  const box = h('div', { class: 'lvtubes', role: 'radiogroup', 'aria-label': '무엇을 틀까요' }, ...TUBES.map(([name, sub, id]) => row(id, name, sub, true)), row('url', '다른 유튜브 영상', '영상의 ‘공유’에서 복사한 주소를 붙여 넣으세요'), url,
    h('p', { class: 'hint bad', id: 'lvUrlBad', role: 'alert', hidden: true, text: '유튜브 영상의 주소가 아닙니다. 영상 아래 ‘공유 → 복사’로 복사한 주소를 붙여 넣어 주세요.' }));
  return box;
}
const testBtn = text => h('button', { class: 'linkbtn', type: 'button', id: 'btnTest', text, onclick: () => (canTab() ? runTest() : earSheet()) });
async function runTest() {
  const el = $('#lvTest');
  if (!el || LV.on || LV.busy) return;
  LV.busy = true;
  el.textContent = '시험하는 중입니다… 앱에 든 일본어 두 문장을 알아듣는지 봅니다(길면 25초).';
  const r = await testEar(store.settings.lvLocal && PACK.st === 'ok');
  LV.busy = false;
  if (!el.isConnected) return;
  el.replaceChildren(r.ok && r.late ? `알아듣기는 되는데 글이 말이 끝난 뒤에야 옵니다(들은 글: ${r.text}). 회사·학교 인터넷이 소리를 모아 두었다 보내는 것 같습니다. 휴대폰 핫스팟 같은 다른 인터넷으로 해 보세요. `
    : r.ok ? `알아듣기는 잘 됩니다(들은 글: ${r.text}). 그래도 자막이 없으면 소리가 들어오지 않는 것이니 ${canTube() ? '‘유튜브’' : '‘컴퓨터 소리’'}로 들어 보세요. `
    : r.text ? `글은 돌아왔지만 다르게 알아들었습니다(들은 글: ${r.text}). `
      : `${r.err === 'network' ? hearMsg('network') : `음성 인식이 답하지 않습니다. ${DEV.other ? '크롬으로 열어 주세요.' : '인터넷 연결과, 회사·학교 인터넷이 막고 있지 않은지 봐 주세요.'}`} (${r.err}${r.snd ? ' · 소리는 들어감' : ''}) `, testBtn('다시 시험'));
}
// 휴대폰의 알아듣기 시험: 우리말로 한마디, 일본어로 한마디. 우리말만 되면 휴대폰에 일본어 자료가 없는 것이다
function earSheet() {
  if (LV.on || LV.busy) return;
  sheet('알아듣기 시험', (box, close) => {
    const got = {}, out = h('p', { class: 'note', id: 'earOut', role: 'status', style: 'margin:0 0 14px', text: '두 단추를 차례로 눌러 보세요. 누르고 나서 휴대폰에 대고 말하면 됩니다.' });
    const say = { ko: ['ko-KR', '우리말로 시험', '안녕하세요'], ja: ['ja-JP', '일본어로 시험', '아리가토 고자이마스'] };
    const tell = k => {
      const { ko, ja } = got, okKo = !!(ko && ko.text), stop = !got[k].text && ['not-allowed', 'audio-capture', 'network'].includes(got[k].err) ? got[k].err : '';   // 막힌 까닭은 방금 한 시험의 것만
      if (ja && ja.text) return `일본어도 알아듣습니다(들은 글: ${ja.text}). 자막이 안 나오면 휴대폰을 스피커에 더 가까이 두어 보세요.`;
      if (stop) return hearMsg(stop);
      if (ko && !ko.text && !ko.ear) return '휴대폰의 음성 인식이 우리말에도 답하지 않습니다. 플레이 스토어에서 ‘Google 음성 인식 및 합성’을 업데이트하고, 그 앱의 마이크 권한을 허용한 뒤 다시 해 보세요.';
      if (ja && (!ja.ear || ja.err === 'language-not-supported')) return okKo ? '우리말은 되는데 일본어에는 답이 없습니다. 휴대폰에 일본어 자료가 없는 것이니 아래 순서로 넣어 주세요.' : '일본어에는 답이 없습니다. 휴대폰에 일본어 자료가 없는 것 같으니 아래 순서로 넣어 주세요.';
      if (ja) return okKo ? '우리말은 되는데 일본어는 글이 나오지 않았습니다. 한 번 더 또렷하게 말해 보고, 그래도 안 되면 아래 순서로 일본어 자료를 넣어 주세요.' : '일본어를 알아듣지 못했습니다. ‘우리말로 시험’도 해 보세요. 우리말은 되고 일본어만 안 되면 휴대폰에 일본어 자료가 없는 것입니다.';
      return ko.text ? `우리말은 알아듣습니다(들은 글: ${ko.text}). 이제 ‘일본어로 시험’을 눌러 보세요.` : '우리말도 알아듣지 못했습니다. 휴대폰에 대고 크게 한 번 더 말해 보세요.';
    };
    const run = async k => {
      const [lang, , words] = say[k], bs = box.querySelectorAll('.eartry .btn');
      bs.forEach(b => { b.disabled = true; });
      out.textContent = `지금 “${words}”라고 말해 보세요…`;
      got[k] = await tryEar(lang);
      if (!out.isConnected) return;
      bs.forEach(b => { b.disabled = false; });
      out.textContent = tell(k);
    };
    box.append(out,
      h('div', { class: 'eartry' }, ...Object.keys(say).map(k => h('button', { class: 'btn', type: 'button', dataset: { k }, text: say[k][1], onclick: () => run(k) }))),
      h('b', { text: '휴대폰에 일본어 자료 넣기' }),
      h('p', { class: 'hint', style: 'margin:6px 0 8px', text: '휴대폰에서는 휴대폰에 든 구글 음성 인식으로 알아듣습니다. 거기에 일본어 자료가 없으면 아무리 크게 틀어도 글이 나오지 않습니다.' }),
      h('ol', { class: 'lvhow' },
        h('li', null, '갤럭시: 설정 → 일반 → 키보드 목록 및 기본값 → ', h('b', { text: '‘Google 음성 입력’' }), '의 톱니바퀴. 안 보이면 설정의 돋보기에서 ‘음성 입력’을 찾으세요.'),
        h('li', null, h('b', { text: '‘오프라인 음성 인식’' }), '이나 ', h('b', { text: '‘기기 내 인식’' }), '에서 언어 추가 → 일본어를 내려받습니다.'),
        h('li', { text: '이 앱을 완전히 닫았다가 다시 열고 ‘일본어로 시험’을 눌러 보세요.' })),
      h('p', { class: 'hint', text: '다른 안드로이드 휴대폰: 설정 → 시스템 → 언어 및 지역 → 음성 → 기기 내 인식 → 언어 추가. 메뉴 이름은 기종마다 조금 다릅니다.' }),
      DEV.other ? otherNote('자료를 넣어도 안 되면') : '',
      h('p', { class: 'hint', text: '뉴스를 컴퓨터에서 튼다면 컴퓨터 크롬에서 이 앱을 여는 편이 낫습니다. 마이크 없이 바로 듣고, 휴대폰 자료도 필요 없습니다.' }),
      h('button', { class: 'btn btn--primary btn--block', type: 'button', style: 'margin-top:14px', text: '닫기', onclick: close }));
  }, { onClose: () => { if (EAR_WAIT.stop) EAR_WAIT.stop(); } });
}
// 이 컴퓨터 안에서 알아듣기(크롬에 일본어 꾸러미가 있을 때만 보인다)
function paintLocal() {
  const el = $('#lvLocal'), S = store.settings;
  if (!el) return;
  if ((!PACK.st || PACK.st === 'no') && !S.lvLocal) { el.replaceChildren(); return; }
  const at = el.contains(document.activeElement);   // 자판으로 바꾸던 자리를 잃지 않게
  el.replaceChildren(switchRow('이 컴퓨터 안에서 알아듣기', PACK.st === 'no' ? '이 브라우저에서는 쓸 수 없습니다. 끄면 서버로 알아듣습니다.' : PACK.st === 'load' ? '일본어 꾸러미를 받는 중입니다. ' + (S.lvLocal ? '다 받으면 켜집니다.' : '지금은 꺼 두어서 서버로 알아듣습니다.') : PACK.st === 'need' ? '켜면 크롬의 일본어 꾸러미를 한 번 받습니다. 소리를 서버로 보내지 않습니다. 알아듣는 정도는 다를 수 있습니다.' : '소리를 서버로 보내지 않습니다. 알아듣는 정도는 다를 수 있습니다.',
    S.lvLocal, v => { S.lvLocal = v; save(); if (v) packGet(); paintLocal(); }));
  if (at) $('#lvLocal input').focus({ preventScroll: true });
}
// 시작 단추 아래 한 줄: 지금 무엇으로 옮기는지
function paintEng() {
  const el = $('#lvEng'), g = koEngine();
  if (!el) return;
  el.replaceChildren(store.settings.lvView === 'ja' ? '지금은 ‘일본어만’ 보기입니다. 듣는 화면의 ‘가’에서 바꿉니다.' : { claude: '우리말은 Claude로 옮깁니다. 내 크레딧이 듭니다.', browser: '우리말은 브라우저 번역으로 옮깁니다. 무료이고 양에 제한이 없습니다.', own: '우리말은 앱 번역기로 옮깁니다. 무료이고 양에 제한이 없습니다.', mymemory: wantOwnKo() && hearEng() === 'own' ? '우리말은 앱 번역기로 옮깁니다. 켜질 때까지는 무료 번역 서버로 옮깁니다.' : '우리말은 무료 번역으로 옮깁니다. 하루 15분쯤까지 쓸 수 있습니다.' }[g] || (wantOwnKo() && hearEng() === 'own' ? '우리말은 앱 번역기로 옮깁니다. 듣기를 시작하면 켜집니다.' : KQ.dry === dayNo() ? '오늘 쓸 수 있는 무료 번역을 다 썼습니다.' : '우리말 번역이 꺼져 있습니다.'), ' ',
    h('button', { class: 'linkbtn', type: 'button', id: 'btnEng', text: '번역 고르기', onclick: () => { const c = $('#koCard'); if (c) c.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } }));
}
const minText = sec => (sec < 60 ? `${Math.max(1, Math.round(sec))}초` : sec < 3600 ? `${Math.round(sec / 60)}분` : `${Math.floor(sec / 3600)}시간 ${Math.round(sec % 3600 / 60)}분`);
const talkMeta = T => `${T.lines.length}문장 · ${minText(T.sec)} · ${SRC_NAME[T.src] || SRC_NAME.mic}`;

// ── 듣기 ──
const GRAB_MSG = {
  cancel: '소리 고르기를 그만두었습니다. 다시 누르면 고르는 창이 뜹니다.',
  nosound: '영상은 골랐는데 소리가 함께 오지 않았습니다. 다시 ‘듣기 시작’을 누르고, 영상이 있는 탭을 고른 뒤 고르는 창 아래쪽의 ‘탭 오디오도 공유’를 켜 주세요.',
  fail: '컴퓨터 소리를 받지 못했습니다. 다시 누르거나 ‘마이크’로 들어 보세요.',
  deny: '‘허용’을 누르지 않아 틀지 않았습니다. 다시 누르고, 뜨는 창에서 ‘허용’을 눌러 주세요. 창이 뜨지 않으면 이 컴퓨터가 화면 공유를 막아 둔 것이니 ‘마이크’로 들어 보세요.',
  muted: '‘탭 오디오도 허용’이 꺼져 있어 소리가 오지 않았습니다. 다시 누르고, 그것을 켜 둔 채 ‘허용’을 눌러 주세요.',
};
// 번역 자료 받기는 ‘누름’을 써 버린다. 그 뒤에 처음 여는 유튜브 틀에는 누른 적이 없는 화면으로 알려져, 영상이 저절로 시작되지 않는다
// → 유튜브를 보이지 않게(틀지는 않고) 먼저 열어 누름을 알린 다음에 받는다. 누름은 5초쯤 간다. 진짜 틀이 열리면 걷는다
const SEED = { el: null, t: 0, then: null };
function seedGo() { clearTimeout(SEED.t); const f = SEED.then; SEED.then = null; if (f) f(); }
function seedEnd() { seedGo(); if (SEED.el) SEED.el.remove(); SEED.el = null; }
function seedTube(v, then) {
  seedEnd();
  SEED.el = h('iframe', { src: tubeSrc(v, true), hidden: true, tabindex: '-1', 'aria-hidden': 'true', referrerpolicy: 'strict-origin-when-cross-origin', onload: seedGo });
  SEED.then = then; SEED.t = setTimeout(seedGo, 3500);
  document.body.append(SEED.el);
}
// demo 지어낸 뉴스를 이 기기에 틀어 알아듣는지, 얼마나 빨리 적는지 본다. 마이크를 쓰지 않고 남기지도 않는다
async function startLive(T0, demo) {
  if (LV.on || LV.busy) return;
  if (hearEng() === 'own' && !KIT.ear.st) { LV.busy = true; await kitCheck(); LV.busy = false; }      // 들은 말 화면에서 바로 이어 들을 때
  const own = hearEng() === 'own', src = demo ? 'demo' : liveSrc(), local = store.settings.lvLocal && !DEV.mobile, tube = src === 'tube' ? tubeNow() : null;
  if (src === 'tube' && !tube) {
    if (!$('#lvUrl')) { go('live'); if (!$('#lvUrl')) return; }
    $('#lvUrl').focus(); $('#lvUrlBad').hidden = false;   // 칸에 들어가면 안내가 걷히므로 그 뒤에 띄운다
    return;
  }
  if (own && KIT.ear.miss && cellNow() && !CELL.ok) { cellSheet(() => startLive(T0, demo)); return; }
  if (!own && local) {   // 켜 두었는데 쓸 수 없으면 서버로 몰래 보내지 않고 멈춘다
    await packCheck();
    if (PACK.st === 'need' || PACK.st === 'load') { packGet(); toast('일본어 꾸러미를 받는 중입니다. 다 받은 뒤 다시 누르거나 ‘이 컴퓨터 안에서 알아듣기’를 끄세요.', 5000); return; }
    if (PACK.st !== 'ok') { LV.note = hearMsg('local'); if ($('#live')) showLive(); else toast(LV.note, 6000); return; }
  }
  hush();
  LV.note = '';
  if (wantKo()) { if (TR.st === 'need' && !DEV.mobile && !CA.ready()) { if (tube) seedTube(tube, trOpen); else trOpen(); } else trCheck(); }   // 컴퓨터에서는 번역 자료를 이 누름에 함께 받는다(그동안은 무료 번역)
  let cap = null;
  if (demo) {
    const ac = new AC();                                 // 누른 자리에서 만들어야 소리가 난다
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    LV.busy = true;
    try { cap = await demoSound(ac); } catch (e) { ac.close().catch(() => {}); toast('시험할 소리를 받지 못했습니다. 인터넷 연결을 확인해 주세요.', 4000); }
    LV.busy = false;
    if (!cap) return;
  } else if (own || canTab()) {   // 휴대폰의 브라우저 인식기만 마이크를 스스로 연다
    LV.busy = true;
    cap = src === 'mic' ? await grabMic() : src === 'tube' && DEV.mobile ? await grabMic() : await grabSound(src === 'tube');
    LV.busy = false;
    if (!cap || cap.err || !$('#live') && !$('#livelog')) seedEnd();
    if (cap && cap.err === 'fail' && (src === 'mic' || DEV.mobile)) cap = null;   // 뜻밖의 오류면 브라우저 인식기가 여는 보통 마이크로
    if (cap && cap.err) { LV.note = src === 'mic' || DEV.mobile ? hearMsg(cap.err) : GRAB_MSG[src === 'tube' ? { nosound: 'muted', cancel: 'deny' }[cap.err] || cap.err : cap.err]; if ($('#live')) showLive(); else toast(LV.note, 6000); return; }
    if (!$('#live') && !$('#livelog')) { if (cap) cap.stream.getTracks().forEach(t => t.stop()); return; }   // 고르는 사이에 화면을 떠났다
  }
  if (own && !cap && !SR_CLASS) { LV.note = '마이크를 열지 못했습니다. 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요.'; showLive(); return; }
  const now = Date.now(), T = T0 || { id: 't' + now.toString(36), t: now, sec: 0, src, name: talkName(now), lines: [] };
  if (!demo && !LOGS.load().includes(T)) LOGS.list.unshift(T);
  Object.assign(LV, { on: true, T, cap, text: '', open: 0, any: false, lag: '', ending: false, leave: false, base: T.sec || 0, t0: now, stick: true, auto: 0, hold: 0,
    src, demo: demo ? cap.demo : null, tube, gg: cap ? gauge(cap.track) : null, meter: false, loud: 0, heard: 0, ear: false, snd: false, deaf: '', lev: -1, swap: '' });
  keepAwake(true); nextDraft();
  if (!T0) LV.from = 0; else { LV.from = Math.max(0, T.lines.length - 20); try { history.replaceState({ s: 'live' }, ''); } catch (e) { /* 무시 */ } }
  LV.h = own && cap ? hearOwn(hearOpt()) : hearJa(hearOpt());
  kitWatch.add(paintNow);
  drawRun();
  LV.off = ticker(() => { if (LV.on) { paintClock(); feel(); draftKo(); if (LV.demo) demoStep(); } }, 200);
  waitLive();
}
const hearOpt = () => ({ track: LV.cap && LV.cap.track, gone: ['mic', 'demo'].includes(LV.src) || DEV.mobile ? 'unplug' : 'ended', loud: LV.gg ? () => LV.loud : null, local: store.settings.lvLocal && !DEV.mobile, onLine: addLive,
  onOpen: () => { LV.open = Date.now(); paintNow(); },
  onEar: () => { LV.ear = true; },
  onSound: () => { LV.snd = true; },
  onText: t => { if (t) LV.any = true; if (t !== LV.text) { LV.text = t; if (t) LV.heard = Date.now(); paintNow(); } },
  onWait: why => { if (LV.lag !== why) { LV.lag = why; paintNow(); } } });
function waitLive() { const h = LV.h; h.done.then(r => { if (LV.h !== h) return; if (r.err === 'own') toWeb(); else endLive(r); }); }
// 앱 안 인식기를 켜지 못했거나 도중에 죽었다 → 브라우저 인식기로 잇는다. ‘이 컴퓨터 안에서 알아듣기’를 켜 두었으면 서버로 보내지 않는다
function toWeb() {
  const why = KIT.ear.err, bad = `앱 인식기를 켜지 못했습니다(${why}).`, track = !DEV.mobile && DEV.chrome >= 135, local = store.settings.lvLocal && !DEV.mobile;
  if (LV.leave || LV.ending || LV.demo || !SR_CLASS || !track && LV.src !== 'mic' || local && PACK.st !== 'ok') { endLive({ err: 'own', msg: LV.leave || LV.ending ? '' : bad + (local && SR_CLASS && !LV.demo ? ' ‘이 컴퓨터 안에서 알아듣기’를 켜 두셔서 서버로 보내지 않고 멈췄습니다.' : '') }); return; }
  if (!track) { if (LV.gg) LV.gg.stop(); LV.cap.stream.getTracks().forEach(t => t.stop()); Object.assign(LV, { cap: null, gg: null, meter: false }); }      // 브라우저 인식기가 마이크를 열 수 있게 놓아준다
  LV.open = 0; LV.h = hearJa(hearOpt());
  toast(bad + ' 브라우저 인식기로 이어 듣습니다.', 5000);
  paintNow(); waitLive();
}
// 휴대폰 데이터로 이어져 있을 때
function cellSheet(go) {
  sheet('휴대폰 데이터로 받을까요?', (box, close) => {
    box.append(h('p', { style: 'margin:0 0 14px', text: `지금 휴대폰 데이터로 이어져 있습니다. 인식기는 처음 한 번 약 ${mb(KIT.ear.miss)}MB입니다. 와이파이에서 받는 편이 좋습니다.` }),
      h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'cellGo', text: '받고 시작하기', onclick: () => { CELL.ok = true; close(); go(); } }),
      SR_CLASS ? h('button', { class: 'btn btn--block', type: 'button', id: 'cellWeb', style: 'margin-top:8px', text: '이번에는 브라우저 인식기로 듣기', onclick: () => { close(); KIT.ear.st = 'bad'; KIT.ear.err = '휴대폰 데이터라 받지 않음'; go(); } }) : '',
      h('button', { class: 'btn btn--block', type: 'button', style: 'margin-top:8px', text: '취소', onclick: close }));
  });
}
// ── 시험해 보기 ──
async function demoSound(ac) {
  let b = null;
  for (const url of ownFile('news', 'news.mp3').at) try { const r = await fetch(url); if (r.ok) { b = await r.arrayBuffer(); break; } } catch (e) { /* 다음 주소로 */ }
  if (!b) throw new Error('news');
  const buf = await ac.decodeAudioData(b), out = ac.createMediaStreamDestination(), hum = ac.createConstantSource();
  hum.offset.value = 0; hum.connect(out); hum.start();
  return { track: out.stream.getAudioTracks()[0], stream: out.stream, kind: 'demo', demo: { ac, buf, out, played: 0 } };
}
// 인식기가 켜지면 틀고, 다 들었으면 끝낸다
function demoStep() {
  const D = LV.demo, now = Date.now();
  if (!D.played) { if (KIT.ear.st === 'ok' && LV.open) { D.played = now; const s = D.ac.createBufferSource(); s.buffer = D.buf; s.connect(D.out); s.connect(D.ac.destination); s.start(D.ac.currentTime + 0.3); } } else if (!LV.ending && now - D.played > D.buf.duration * 1000 + 1500) stopLive();
}
function demoEnd(T, r, rtf) {
  const x = rtf ? 1 / rtf : 0, list = h('ol', { class: 'demolines' }), draw = () => list.replaceChildren(...T.lines.map(l => h('li', null, h('span', { lang: 'ja', text: l.ja }), l.ko ? h('small', { text: l.ko }) : ''))), iv = setInterval(draw, 500);      // 마지막 줄의 번역은 조금 뒤에 온다
  draw(); showLive();
  sheet('시험해 보기', (box, close) => {
    box.append(h('p', { id: 'demoOut', role: 'status', style: 'margin:0 0 12px;font-weight:700', text: r.msg || (!T.lines.length ? '글이 나오지 않았습니다. 다시 해 보세요.' : `잘 됩니다. 이 기기는 말하는 빠르기의 ${x < 10 ? x.toFixed(1) : Math.round(x)}배로 알아듣습니다.${x < 1.6 ? ' 느린 편이라 자막이 밀릴 수 있습니다.' : ''}`) }),
      T.lines.length ? h('p', { class: 'hint', style: 'margin:0 0 8px', text: '지어낸 뉴스를 이렇게 적었습니다. 이것이 되는데 뉴스 자막이 안 나오면 소리가 작게 들어오는 것이니 기기를 스피커에 더 가까이 두세요.' }) : '',
      list, h('button', { class: 'btn btn--primary btn--block', type: 'button', style: 'margin-top:14px', text: '닫기', onclick: close }));
  }, { onClose: () => clearInterval(iv) });
}
function addLive(o) {
  const T = LV.T, at = t => Math.max(0, LV.base + (t - LV.t0) / 1000), x = { id: `x${++liveNo}`, s: at(o.t0), e: Math.max(at(o.t1), at(o.t0) + 0.5), ja: o.ja, ko: '', by: '', st: '' };
  T.lines.push(x); T.sec = at(Date.now()); T.u = Date.now();
  LV.any = true; LV.heard = Date.now();
  if (wantKo()) { sendKo(T, [x]); nextDraft(T, x); } else paintLine(T, x);
  if (!LV.demo) LOGS.soon();
}
function stopLive() { if (!LV.on || LV.ending) return; LV.ending = true; paintNow(); LV.h.stop(); }
function endLive(r) {
  const T = LV.T, leave = LV.leave, swap = LV.swap, demo = LV.demo, rtf = LV.h && LV.h.own ? LV.h.rtf() : 0, why = LV.deaf ? hintText(LV.deaf, hintFor()) : '말소리가 나온 뒤 몇 초 기다려 보세요.';
  if (LV.off) LV.off();
  kitWatch.delete(paintNow);
  closePip(); keepAwake(false); nextDraft();
  if (LV.gg) LV.gg.stop();
  if (LV.cap) LV.cap.stream.getTracks().forEach(t => t.stop());
  if (T.lines.length) T.sec = Math.max(T.sec, LV.base + (Date.now() - LV.t0) / 1000);
  Object.assign(LV, { on: false, h: null, cap: null, gg: null, tube: null, off: null, T: null, text: '', swap: '', demo: null });
  if (demo) { demo.ac.close().catch(() => {}); if (leave) go('home'); else demoEnd(T, r, rtf); return; }
  if (T.lines.length) LOGS.keep(); else { LOGS.drop(T); LV.note = r.msg || (LV.any ? '' : /^아직/.test(why) ? why.replace(/^[^.]*\./, '들린 일본어가 없습니다.') : `들린 일본어가 없습니다. ${why}`); }
  if (leave) { LV.note = ''; go('home'); return; }
  if (swap === 'ears') { LV.note = ''; try { history.replaceState({ s: 'live' }, ''); } catch (e) { /* 무시 */ } render('live'); earSheet(); return; }
  if (swap) {   // 마이크로 듣다가 ‘컴퓨터에서 나는 소리로 바꾸기’를 눌렀다
    store.settings.lvPick = swap; save();
    LV.note = swap === 'tube' ? '‘유튜브’로 바꿨습니다. 틀 영상을 고르고 ‘틀고 듣기 시작’을 누르세요.' : '‘컴퓨터 소리’로 바꿨습니다. ‘듣기 시작’을 누르고, 뜨는 창에서 영상이 있는 탭을 고르세요.';
    try { history.replaceState({ s: 'live' }, ''); } catch (e) { /* 무시 */ }
    render('live');
    return;
  }
  if (r.msg && T.lines.length) toast(r.msg, 6000);
  if (!T.lines.length) { showLive(); return; }
  try { history.replaceState({ s: 'livelog', a: T.id }, ''); } catch (e) { /* 무시 */ }
  render('livelog', T.id);
}
// 듣는 중에 뒤로 가려고 할 때
function leaveLive() { ask('듣기를 마칠까요? 들은 말은 남겨 둡니다.', { ok: '마치기', cancel: '계속 듣기' }).then(y => { if (y && LV.on) { LV.leave = true; stopLive(); } }); }

// ── 듣는 화면 ──
const viewBtn = () => h('button', { class: 'iconbtn lvaa', type: 'button', id: 'btnView', 'aria-label': '보기 바꾸기', text: '가', onclick: viewSheet });
function drawRun() {
  const app = $('#app'), S = store.settings;
  app.textContent = '';
  const list = h('ol', { class: 'lvlist', id: 'lvList', role: 'log', 'aria-label': '들은 문장' });
  const board = h('div', { class: 'lvboard', id: 'lvBoard' }, list, h('div', { class: 'lvnow' }, h('p', { id: 'lvNow' }), h('p', { id: 'lvNowKo' }), h('div', { id: 'lvFix' })), h('div', { id: 'lvFoot' }));
  Object.assign(list, { T: LV.T, from: LV.from });
  app.append(h('section', { class: 'screen lvrun', id: 'live', dataset: { view: S.lvView }, style: `--lv:${S.lvSize}` },
    h('header', { class: 'top' }, h('button', { class: 'iconbtn', type: 'button', 'aria-label': '뒤로', html: ic('back'), onclick: leaveLive }),
      h('h1', null, h('span', { class: 'lvdot', 'aria-hidden': 'true' }), '듣는 중 ', h('span', { class: 'num', id: 'lvClock', text: clockOf(LV.base) }), h('span', { class: 'lvlev', id: 'lvLev', title: '들어오는 소리', 'aria-hidden': 'true', hidden: true }, ...[1, 2, 3, 4, 5].map(() => h('i')))), viewBtn()),
    h('p', { class: 'lvstat num', id: 'lvStat', role: 'status' }),
    LV.tube ? h('div', { class: 'lvtube', id: 'lvTube' }, h('iframe', { src: tubeSrc(LV.tube), onload: seedEnd, title: '유튜브 영상', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: 'true', referrerpolicy: 'strict-origin-when-cross-origin' })) : null,
    board,
    h('div', { class: 'lvdock' },
      h('button', { class: 'btn lvdown', type: 'button', id: 'lvDown', hidden: true, text: '새 문장 보기', onclick: () => { LV.stick = true; LV.hold = 0; followLive(); } }),
      canPip() ? h('button', { class: 'btn', type: 'button', id: 'btnPip', text: '영상 위에 띄우기', onclick: openPip }) : null,
      h('button', { class: 'btn btn--primary', type: 'button', id: 'btnStop', text: '멈추기', onclick: stopLive }))));
  board.addEventListener('scroll', () => { if (Date.now() < LV.auto) return; LV.stick = board.scrollHeight - board.scrollTop - board.clientHeight < 60; if (LV.stick) $('#lvDown').hidden = true; }, { passive: true });
  for (const ev of ['wheel', 'touchmove', 'keydown']) board.addEventListener(ev, () => { LV.auto = 0; }, { passive: true });
  board.addEventListener('pointerdown', () => { LV.auto = 0; LV.hold = Date.now() + 700; }, { passive: true });   // 누르는 사이에 줄이 움직이지 않게
  LV.lev = -1;
  syncRows(list); paintNow(); paintFix(); paintFoot(); followLive();
  watchDict(list);
}
// 읽기 사전이 뒤늦게 열리면 후리가나를 붙인다
function watchDict(list) { const f = () => { if (!list.isConnected) { KURO.watch.delete(f); return; } if (KURO.st === 'ready') syncRows(list); }; KURO.watch.add(f); }
function paintClock() {
  const c = $('#lvClock'), t = clockOf(LV.base + (Date.now() - LV.t0) / 1000);
  if (c && c.textContent !== t) c.textContent = t;
  const st = $('#lvStat'), s = statText();
  if (st && st.textContent !== s) st.textContent = s;
}
// 들어오는 소리의 크기를 재어 막대로 보이고, 자막이 안 나오면 까닭을 가른다
function feel() {
  const now = Date.now(), own = byOwn(), d = LV.gg ? LV.gg.db() : null;
  if (d != null) {
    LV.meter = true;
    if (d > (LV.src === 'mic' ? own ? -62 : -52 : -60)) LV.loud = now;
    const n = Math.max(0, Math.min(5, Math.ceil((d + 58) / 9))), el = $('#lvLev');   // -58dB 아래는 빈칸, -22dB 위는 가득
    if (el && LV.lev !== n) { LV.lev = n; el.hidden = false; [...el.children].forEach((x, i) => x.classList.toggle('on', i < n)); }
  }
  let c = LV.text || LV.lag || LV.ending || LV.demo || own && KIT.ear.st !== 'ok' ? '' : earHint({ now, open: LV.open, meter: LV.meter, loud: LV.loud, heard: LV.heard, android: DEV.android && !own, ear: LV.ear, sound: LV.snd });
  if (own && c === 'stuck') c = 'words';      // 앱 안 인식기는 답을 안 하는 일이 없다
  if (c !== LV.deaf) { LV.deaf = c; paintNow(); paintFix(); }
}
// 안 들릴 때의 단추: 컴퓨터의 마이크면 마이크 없이 듣는 쪽으로 바꾸기, 안드로이드면 알아듣기 시험(일본어 자료가 있는지)
function paintFix() {
  const el = $('#lvFix'), to = !LV.deaf ? [] : DEV.android && !byOwn() ? ['ears'] : LV.src === 'mic' && !DEV.mobile ? ['tube', 'tab'].filter(srcOk) : [], key = to.join();
  if (!el || el.key === key) return;
  el.key = key;
  el.replaceChildren(...to.map(v => h('button', { class: 'btn', type: 'button', dataset: { to: v }, text: { ears: '일본어 자료가 있는지 보기', tube: '유튜브를 앱 안에서 틀기', tab: '컴퓨터 소리로 바꾸기' }[v], onclick: () => { LV.swap = v; stopLive(); } })));
  followLive();
}
function nowText() {
  if (LV.text) return { t: LV.text, say: true };
  const kit = !LV.ending && byOwn() ? kitText(KIT.ear) : '';
  if (kit) return { t: `${kit}입니다${KIT.ear.all ? '(처음 한 번)' : ''}. ${LV.demo ? '다 되면 지어낸 뉴스를 틀어 드립니다.' : '지금 나는 소리도 담아 두었다가 자막으로 보여 드립니다.'}` };
  if (LV.ending) return { t: '마치는 중입니다…' };
  if (LV.lag) return { t: LV.lag === 'network' ? '인터넷을 기다리는 중입니다…' : '다시 듣는 중입니다…' };
  if (!LV.open) return { t: LV.src === 'mic' ? '마이크를 여는 중입니다…' : '소리를 받는 중입니다…' };
  if (LV.deaf) return { t: hintText(LV.deaf, hintFor()) };
  return { t: '듣는 중입니다…' };
}
// 머리글 아래 한 줄: 무엇으로 알아듣고 옮기는지, 밀렸으면 얼마나
function statText() {
  if (!LV.h) return '';
  const lag = LV.h.own ? LV.h.lag() : 0, g = koEngine();
  return [LV.h.own ? '앱 인식기' + (lag > 3 ? `(${Math.round(lag)}초 늦음)` : '') : '브라우저 인식기', !wantKo() ? '' : koSoon() ? kitText(KIT.ko) : { claude: 'Claude 번역', browser: '브라우저 번역', own: '앱 번역기', mymemory: '무료 번역 서버' }[g] || '번역 없음'].filter(Boolean).join(' · ');
}
function paintNow() {
  const el = $('#lvNow'), st = $('#lvStat');
  if (st) { const s = statText(); if (st.textContent !== s) st.textContent = s; }
  if (el) {
    const { t, say } = nowText(), ko = say ? DF.ko : '', k = $('#lvNowKo');
    if (el.t !== t) { el.t = t; el.classList.toggle('idle', !say); el.lang = say ? 'ja' : 'ko'; el.textContent = t; followLive(); }
    if (k.t !== ko) { k.t = ko; k.textContent = ko; followLive(); }
  }
  paintPip();
}
// 한 줄: 일본어(후리가나·조사 색) 아래 우리말. 누르면 나란히 덩이·배운 낱말이 펴진다
const lineJa = x => { const m = lineModel(x); return m ? m.chunks.map(c => h('span', null, jaEl(c.ja), c.jp ? h('b', { class: 'p', lang: 'ja', text: c.jp }) : null, c.tail || null)) : [x.ja]; };
function rowOf(x) {
  const el = h('li', { class: 'll' }, h('button', { class: 'll-b', type: 'button', 'aria-expanded': 'false', onclick: () => openRow(el, x) }, h('span', { class: 'll-ja', lang: 'ja' }), h('span', { class: 'll-ko' })));
  el.x = x;
  dressRow(el, x);
  return el;
}
function dressRow(el, x) {
  const [ja, ko] = el.firstElementChild.children, kj = `${x.ja}|${KURO.tk ? 1 : 0}|${store.settings.furi ? 1 : 0}`, kk = x.ko || (x.st === 'wait' ? x.hint || '…' : '');
  if (el.kj !== kj) { el.kj = kj; ja.replaceChildren(...lineJa(x)); }
  el.classList.toggle('hint', !x.ko && !!x.hint && x.st === 'wait');
  if (el.kk !== kk) { el.kk = kk; ko.textContent = kk; el.classList.toggle('noko', kk.length < 2); }
}
function openRow(el, x) {
  const more = $('.ll-more', el), b = el.firstElementChild;
  b.setAttribute('aria-expanded', String(!more));
  if (more) { more.remove(); return; }
  if (LV.on) { LV.stick = false; $('#lvDown').hidden = false; }
  const m = lineModel(x), T = el.parentNode.T;
  el.append(h('div', { class: 'll-more' }, m ? lineEl(x, { model: m }) : null, knownChips(knownOf(x)),
    h('div', { class: 'bar' }, LV.on ? null : sayBtn(() => TTS.speak(x.ja, { n: 0 }), { label: '이 문장 듣기' }), saveBtn(x, T.name))));
}
// 줄 목록을 지금 자료에 맞춘다(바뀐 글자만 고치고, 새 줄만 붙인다)
function syncRows(box) {
  const T = box.T;
  if (box.id === 'lvList' && T.lines.length - box.from > LIVE_ROWS + 40 && LV.stick && Date.now() > LV.hold) {   // 오래 들으면 앞줄은 화면에서만 거둔다
    box.from = LV.from = T.lines.length - LIVE_ROWS;
    while (box.firstElementChild && box.firstElementChild.x !== T.lines[box.from]) box.firstElementChild.remove();
  }
  let el = box.firstElementChild;
  for (const x of T.lines.slice(box.from, box.to)) {
    if (el && el.x === x) { dressRow(el, x); el = el.nextElementSibling; } else box.insertBefore(rowOf(x), el);
  }
  while (el) { const n = el.nextElementSibling; el.remove(); el = n; }
}
function paintLine(T, x) {
  const box = LV.on ? $('#lvList') : $('#logList');
  if (box && box.T === T) { syncRows(box); paintFoot(); if (LV.on) followLive(); }
  if (LV.on) paintPip();
}
// 옮기지 못한 줄이 있으면 까닭과 ‘다시’ 단추
function paintFoot() {
  const foot = $('#lvFoot') || $('#logFoot'), box = LV.on ? $('#lvList') : $('#logList');
  if (!foot || !box) return;
  const T = box.T, n = wantKo() ? noKo(T).length : 0, g = koEngine() || (wantOwnKo() && KIT.ko.st === 'have' ? 'own' : ''), why = n ? (g ? KQ.why : KQ.dry === dayNo() ? '오늘 쓸 수 있는 무료 번역을 다 썼습니다. 일본어 자막은 계속 나옵니다.' : '') : KQ.timer && T.lines.some(x => x.st === 'wait') ? KQ.why : '';
  const key = `${n}|${why}|${g}`;
  if (foot.key === key) return;
  foot.key = key;
  foot.replaceChildren(n || why ? h('div', { class: 'lvbad' }, h('p', { class: 'hint', style: 'margin:0', text: why || `번역이 없는 문장이 ${n}개 있습니다.` }),
    n && g ? h('button', { class: 'btn', type: 'button', id: 'btnKoAgain', text: `번역 없는 문장 ${n}개 옮기기`, onclick: () => { if (wantOwnKo() && KIT.ko.st === 'have') kitLoad('ko'); sendKo(T, noKo(T)); } }) : null,
    n && !g && !LV.on ? h('button', { class: 'btn', type: 'button', id: 'btnKoSet', text: '우리말 번역 고르기', onclick: koSheet }) : null) : '');
}
function koSheet() { sheet('우리말 번역', (box, close) => { box.append(koCard(), h('button', { class: 'btn btn--primary btn--block', type: 'button', style: 'margin-top:14px', text: '닫기', onclick: close })); }, { onClose: () => { const f = $('#logFoot'); if (f) f.key = ''; paintFoot(); } }); }
// 새 줄이 늘 보이게 따라간다. 위로 올려 읽거나 줄을 펴 보는 동안에는 그대로 두고 ‘새 문장 보기’를 낸다
function followLive() {
  const b = $('#lvBoard');
  if (!b) return;
  if (!LV.stick) { $('#lvDown').hidden = false; return; }
  if (Date.now() < LV.hold) { setTimeout(followLive, 300); return; }
  $('#lvDown').hidden = true;
  const over = b.scrollHeight - b.clientHeight - b.scrollTop;
  if (over < 1) return;
  LV.auto = Date.now() + 700;
  try { b.scrollTo({ top: b.scrollHeight, behavior: over > 24 && document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto' }); } catch (e) { b.scrollTop = b.scrollHeight; }
}
// 보기: 보이는 글·글자 크기·후리가나
function viewSheet() {
  sheet('보기', (box, close) => {
    const S = store.settings, put = () => { save(); const el = $('#live.lvrun') || $('#livelog'); if (el) { el.dataset.view = S.lvView; el.style.setProperty('--lv', S.lvSize); } const l = $('#lvList') || $('#logList'); if (l) syncRows(l); paintFoot(); if (LV.on) { followLive(); paintPip(); } };
    box.append(h('div', { class: 'field' }, h('span', { class: 'lab', text: '보이는 글' }), seg([['both', '둘 다'], ['ja', '일본어만'], ['ko', '우리말만']], S.lvView, v => { S.lvView = v; put(); }, '보이는 글'), h('p', { class: 'hint', text: '‘일본어만’이면 우리말로 옮기지 않습니다.' })),
      h('div', { class: 'field' }, h('span', { class: 'lab', text: '글자 크기' }), seg([[0.85, '작게'], [1, '보통'], [1.25, '크게'], [1.55, '더 크게']], S.lvSize, v => { S.lvSize = v; put(); }, '글자 크기')),
      switchRow('후리가나 보이기', KURO.st === 'ready' ? '한자 위에 작은 가나 읽기' : '읽기 사전을 내려받으면 보입니다', S.furi, v => { S.furi = v; put(); }),
      h('button', { class: 'btn btn--primary btn--block', type: 'button', style: 'margin-top:16px', text: '닫기', onclick: close }));
  });
}

// ── 영상 위에 띄우는 자막 창(컴퓨터 크롬·엣지) ── 다른 탭·전체 화면 영상을 보면서도 늘 위에 있다
const canPip = () => !DEV.mobile && !!window.documentPictureInPicture;
const PIP_CSS = `:root{color-scheme:dark}*{box-sizing:border-box}html,body{height:100%;margin:0}body{display:flex;flex-direction:column;justify-content:flex-end;gap:.55em;overflow:hidden;padding:.6em 1em .7em;background:#10141C;color:#E7EAF1;font:600 calc(clamp(14px,2.9vw,34px)*var(--lv,1))/1.45 system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
.j{font-family:"Hiragino Sans","Yu Gothic",YuGothic,"Noto Sans JP",Meiryo,sans-serif;word-break:normal;line-height:1.75}.j .p{color:#FF9A6E}.k{color:#FFE3A6}.k.hint{opacity:.62}rt{font-size:.45em;font-weight:500;color:#A9B1C2}.old{opacity:.5}.now{min-height:1.5em;color:#9DB4EF;font-weight:500}.now.idle{color:#808A9E;font-size:.8em}`;
async function openPip() {
  if (LV.pip) { closePip(); return; }
  let w;
  try { w = await documentPictureInPicture.requestWindow({ width: 860, height: 230 }); } catch (e) { toast('자막 창을 열지 못했습니다. 다시 눌러 주세요.'); return; }
  if (!LV.on) { w.close(); return; }
  const d = w.document, st = d.createElement('style');
  st.textContent = PIP_CSS; d.head.append(st);
  d.documentElement.lang = 'ko'; d.title = '실시간 자막';
  LV.pip = w; LV.pipKey = '';
  w.addEventListener('pagehide', () => { if (LV.pip === w) LV.pip = null; pipBtn(); });
  pipBtn(); paintPip();
}
function closePip() { const w = LV.pip; LV.pip = null; if (w) try { w.close(); } catch (e) { /* 이미 닫힘 */ } pipBtn(); }
function pipBtn() { const b = $('#btnPip'); if (b) b.textContent = LV.pip ? '자막 창 닫기' : '영상 위에 띄우기'; }
function paintPip() {
  const w = LV.pip;
  if (!w || !LV.T) return;
  const S = store.settings, L = LV.T.lines.slice(-3), now = nowText(), key = JSON.stringify([L.map(x => [x.ja, x.ko, x.hint, x.st]), now, DF.ko, S.lvView, S.lvSize, S.furi, !!KURO.tk]);
  if (key === LV.pipKey) return;
  LV.pipKey = key;
  const b = w.document.body;
  b.style.setProperty('--lv', S.lvSize);
  b.replaceChildren(...L.map((x, i) => h('div', { class: i < L.length - 1 ? 'old' : null }, S.lvView !== 'ko' || !(x.ko || x.hint) ? h('div', { class: 'j', lang: 'ja' }, lineJa(x)) : null, S.lvView !== 'ja' && (x.ko || x.st === 'wait') ? h('div', { class: 'k' + (x.ko ? '' : ' hint'), text: x.ko || x.hint || '…' }) : null)),
    S.lvView === 'ko' && now.say ? '' : h('div', { class: 'now' + (now.say ? ' j' : ' idle'), lang: now.say ? 'ja' : null, text: now.t }),
    now.say && DF.ko && S.lvView !== 'ja' ? h('div', { class: 'k hint', text: DF.ko }) : '');
}

// ── 들은 말 다시 보기 ──
function showLiveLog(id) {
  hush();
  const T = LOGS.load().find(x => x.id === id), S = store.settings;
  if (!T) { go('live', false); return; }
  if (store.kuro && KURO.st === 'none') loadKuro();
  const body = screen('livelog', '들은 말', viewBtn()), sec = $('#livelog');
  sec.dataset.view = S.lvView; sec.style.setProperty('--lv', S.lvSize);
  const list = h('ol', { class: 'lvlist', id: 'logList' }), more = h('button', { class: 'btn btn--block', type: 'button', id: 'btnMoreLines', style: 'margin-top:12px' });
  Object.assign(list, { T, from: 0, to: 60 });
  const draw = () => { syncRows(list); more.hidden = T.lines.length <= list.to; more.textContent = `아래 문장 더 보기 (${T.lines.length - list.to})`; };
  more.addEventListener('click', () => { list.to += 100; draw(); });
  const name = h('b', { class: 'subname', id: 'logName', text: T.name });
  body.append(h('div', { class: 'card subhead' }, name, h('p', { class: 'hint num', style: 'margin:2px 0 12px', text: talkMeta(T) }),
    h('div', { class: 'row' },
      h('button', { class: 'btn btn--primary', type: 'button', id: 'btnStudy', text: '한 줄씩 공부', onclick: () => studyTalk(T) }),
      h('button', { class: 'btn', type: 'button', id: 'btnMoreLive', text: '이어서 듣기', onclick: () => startLive(T) })),
    h('div', { class: 'row lvacts' },
      h('button', { class: 'btn btn--ghost', type: 'button', id: 'btnCopy', text: '글 복사', onclick: async () => { try { await navigator.clipboard.writeText(talkText(T)); toast('일본어와 우리말을 복사했습니다.'); } catch (e) { toast('복사하지 못했습니다. ‘자막 파일’로 저장해 보세요.'); } } }),
      h('button', { class: 'btn btn--ghost', type: 'button', id: 'btnSrt', text: '자막 파일(.srt)', onclick: () => saveText(`${T.name.replace(/[^\p{L}\p{N}._ -]+/gu, '-')}.srt`, talkSrt(T)) }),
      h('button', { class: 'btn btn--ghost', type: 'button', id: 'btnName', text: '이름 바꾸기', onclick: () => nameSheet(T, () => { name.textContent = T.name; }) }),
      h('button', { class: 'btn btn--ghost', type: 'button', id: 'btnDrop', style: 'color:var(--bad)', text: '지우기', onclick: async () => { if (await ask('들은 말을 지울까요? 되돌릴 수 없습니다.', { ok: '지우기', danger: true })) { LOGS.drop(T); goBack(); } } }))),
    KURO.st === 'ready' ? '' : h('div', { style: 'margin-top:12px' }, dictCard()),
    h('p', { class: 'hint', style: 'margin:14px 2px 4px', text: '문장을 누르면 덩이마다 풀어 보이고, 목소리로 듣거나 모아 둘 수 있습니다.' }), list, h('div', { id: 'logFoot' }), more);
  draw(); paintFoot(); watchDict(list);
  if (noKo(T).length) Promise.all([trCheck(), KIT.ko.st ? null : kitCheck()]).then(() => { if (list.isConnected) paintFoot(); });
}
function nameSheet(T, done) {
  sheet('이름 바꾸기', (box, close) => {
    const inp = h('input', { class: 'inp', id: 'logNameIn', type: 'text', maxlength: '60', style: 'width:100%', 'aria-label': '이름' });
    inp.value = T.name;
    const ok = () => { T.name = inp.value.trim() || talkName(T.t); LOGS.keep(); done(); close(); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    box.append(inp, h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'btn', type: 'button', text: '취소', onclick: close }), h('button', { class: 'btn btn--primary', type: 'button', id: 'logNameOk', text: '바꾸기', onclick: ok })));
  });
}
function saveText(name, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
// 들은 말을 ‘한 줄씩 공부’(자막 화면)로 연다
async function studyTalk(T) {
  loadStoredSub();
  if (SUB.cues.length && !SUB.sample && !SUB.live && !(await ask(`지금 열려 있는 자막 ‘${SUB.name}’ 대신 이 말을 열까요? 그 자막은 파일로 다시 열 수 있고 공부한 기록도 남습니다.`, { ok: '열기' }))) return;
  dropMedia();
  setSub(T.name, talkCues(T), false, true);
  go('subs');
}
