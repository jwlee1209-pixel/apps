// ───────────────────────── 목소리 고르기 칸 ─────────────────────────
// 소리 내는 곳(기기 목소리 / 구글 클라우드), 여러 목소리로 듣기, 목소리마다 들어 보기·고르기(고른 차례 = 읽는 차례).
// 고른 것이 없으면 좋은 목소리를 저절로 고른다(남녀 엇갈려).
const togglePick = (cur, id, on) => (on ? (cur.includes(id) ? cur.slice() : cur.concat(id)) : cur.filter(x => x !== id));
const appChars = () => WORDS.reduce((a, w) => a + furiSpeak(w.ja).length, 0) + SENTS.reduce((a, s) => a + sentSpeak(s).length, 0);
const fmtN = n => Number(n || 0).toLocaleString('ko-KR');

function voiceSheet() {
  let draw = () => {};
  sheet('목소리', (box, close) => {
    const S = store.settings;
    const body = h('div', { id: 'voiceBody' });
    draw = () => {
      if (!body.isConnected && body.dataset.on) { TTS.watch.delete(draw); return; }   // 뒤로 가기로 닫힌 칸
      body.dataset.on = '1';
      body.replaceChildren(
        h('div', { class: 'field' }, h('span', { class: 'lab', text: '소리 내는 곳' }),
          seg([['dev', '기기 목소리'], ['gc', '구글 클라우드']], S.vSrc, v => { S.vSrc = v; save(); TTS.pick(); draw(); }, '소리 내는 곳')),
        switchRow('여러 목소리로 듣기', '낱말·문장마다 목소리를 바꾸고, 대화는 사람마다 다른 목소리로 읽습니다', S.vMix, v => { S.vMix = v; save(); TTS.pick(); draw(); }),
        S.vSrc === 'gc' ? gcPane(draw) : devPane(draw));
    };
    TTS.watch.add(draw);
    draw();
    box.append(body, h('button', { class: 'btn btn--primary btn--block', type: 'button', text: '닫기', style: 'margin-top:16px', onclick: close }));
  }, { onClose: () => { TTS.watch.delete(draw); TTS.stop(); if ($('#home')) showHome(); } });
}
// 목소리 한 줄: ▶ 들어 보기 · 이름(성별·특징) · 차례 번호 · 고르기
function voiceRow(it, { num, tags, test, toggle }) {
  const id = 'v' + Math.random().toString(36).slice(2, 8);
  return h('div', { class: 'vrow' + (num ? ' on' : ''), role: 'listitem', dataset: { id: it.id } },
    h('button', { class: 'say', type: 'button', 'aria-label': `${it.label} 들어 보기`, html: ic('sound'), onclick: e => { e.stopPropagation(); test(); } }),
    h('label', { class: 'vname', for: id }, h('b', { text: it.label }), h('small', { text: tags.filter(Boolean).join(' · ') })),
    h('span', { class: 'vnum num', 'aria-hidden': 'true', text: num ? String(num) : '' }),
    h('input', { type: 'checkbox', id, checked: num ? true : null, 'aria-label': `${it.label} 쓰기`, onchange: e => toggle(e.target.checked) }));
}
const genderKo = g => (g === 'f' ? '여' : g === 'm' ? '남' : '');
function castHint(chosen, mix) {
  return (chosen.length ? '고른 차례대로 돌아가며 읽습니다. 1번이 기본 목소리입니다.' : '좋은 목소리를 저절로 골랐습니다. 직접 고르면 고른 차례대로 읽습니다.') + (mix ? '' : ' ‘여러 목소리로 듣기’를 끄면 1번만 씁니다.');
}

function devPane(draw) {
  const S = store.settings, out = h('div', { id: 'devPane' });
  if (!TTS.dev) { out.append(h('p', { class: 'hint', text: '이 브라우저는 기기 목소리(음성 합성)를 지원하지 않습니다. 위에서 구글 클라우드를 고르거나 다른 브라우저로 열어 보세요.' })); return out; }
  const items = TTS.devItems();
  if (!items.length) {
    const st = TTS.hasJa();
    out.append(h('p', { class: 'hint', text: st === null ? '기기 목소리를 찾는 중입니다…' : '이 기기에서 일본어 목소리를 찾지 못했습니다. 아래 방법으로 일본어 목소리를 내려받거나, 위에서 구글 클라우드를 고르세요.' }));
  } else {
    const cast = TTS.devCast(true), ids = cast.filter(x => !x.alt).map(x => x.id);
    const list = h('div', { class: 'vlist', role: 'list', 'aria-label': '기기 목소리' });
    items.forEach((it, i) => list.append(voiceRow(it, {
      num: ids.indexOf(it.id) + 1,
      tags: [genderKo(it.g), it.nice ? '자연스러움' : '', it.v.localService === false ? '인터넷' : '', i === 0 ? '추천' : ''],
      test: () => TTS.speak(TEST_LINE, { voice: Object.assign({}, it, { src: 'dev', k: 0 }) }),
      toggle: on => { S.vDev = togglePick(S.vDev.length ? S.vDev : ids, it.id, on); save(); TTS.pick(); draw(); },
    })));
    out.append(h('p', { class: 'hint vlead', text: `이 기기의 일본어 목소리 ${items.length}개(자연스러운 것부터). ` + castHint(S.vDev, S.vMix) }), list);
    if (S.vMix && cast.some(x => x.alt)) out.append(h('p', { class: 'hint', text: '쓰는 목소리가 하나라서, 대화(애니 자막·예시)는 높낮이를 바꿔 다른 사람처럼 읽습니다.' }));
  }
  out.append(devTips());
  return out;
}
function devTips() {
  const ua = navigator.userAgent || '';
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const and = /Android/.test(ua), mac = !ios && /Mac OS X/.test(ua), win = /Windows/.test(ua), edge = /Edg\//.test(ua);
  const tips = [];
  if (ios) tips.push('아이폰·아이패드: 설정 → 손쉬운 사용 → 읽기 및 말하기 → 음성 → 일본어에서 Kyoko·O-ren·Otoya 의 ‘고품질’이나 ‘프리미엄’ 음성을 내려받은 뒤 이 앱을 다시 여세요.');
  if (and) tips.push('안드로이드: 설정 앱 검색창에 ‘텍스트 음성 변환’(갤럭시는 ‘글자 읽어주기’도)을 찾아 기본 엔진을 ‘Google 음성 인식 및 합성’으로 바꾸고, 엔진 옆 톱니바퀴 → 음성 데이터 설치에서 일본어를 내려받아 마음에 드는 목소리를 고르세요. 크롬은 기기의 기본 목소리를 씁니다.');
  if (mac) tips.push('맥: 시스템 설정 → 손쉬운 사용 → 읽기 및 말하기 → 시스템 음성 → 음성 관리에서 일본어 Kyoko·O-ren(고품질·프리미엄)을 내려받으세요.');
  if (win) tips.push(edge ? '윈도: 엣지에서는 ‘Nanami·Keita Online (Natural)’이 가장 자연스럽습니다(인터넷 필요).' : '윈도: 엣지(Edge) 브라우저로 열면 ‘Nanami·Keita Online (Natural)’ 같은 자연스러운 일본어 목소리를 쓸 수 있습니다. 크롬에서는 ‘Google 日本語’가 가장 낫습니다.');
  if (!tips.length) tips.push('기기 설정의 ‘텍스트 음성 변환’에서 일본어 음성을 내려받으면 더 자연스럽습니다.');
  tips.push('사람 같은 목소리가 필요하면 위에서 ‘구글 클라우드’를 고르세요. 애니 자막은 영상 파일을 함께 열면 성우 목소리 그대로 들을 수 있습니다.');
  return h('details', { class: 'help', open: !TTS.voices.length || null }, h('summary', { text: '더 좋은 기기 목소리 받는 법' }), ...tips.map(t => h('p', { text: t })));
}

function gcPane(draw) {
  const S = store.settings, out = h('div', { id: 'gcPane' });
  const keyIn = h('input', { class: 'inp', id: 'gcKey', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'AIza 로 시작하는 키', 'aria-label': '구글 클라우드 API 키' });
  keyIn.value = GC.key;
  // ‘영어 입 트기’에 넣은 키: 이 앱에 키가 없거나 지금 키가 막혔을 때만 권한다
  const other = GC.otherKey(), useOther = other && other !== GC.key && (!GC.key || !!GC.err);
  const msg = h('p', { class: 'hint' + (GC.err ? ' bad' : ''), id: 'gcMsg', role: 'status', text: GC.err || (GC.ready() ? `일본어 목소리 ${GC.voices.length}개를 쓸 수 있습니다.` : useOther ? '‘영어 입 트기’에 넣은 키를 그대로 쓸 수 있습니다. 다른 키를 쓰려면 붙여 넣고 ‘확인’을 누르세요.' : '키를 넣고 ‘확인’을 누르면 일본어 목소리를 불러옵니다.') });
  const btn = h('button', { class: 'btn', type: 'button', id: 'gcCheck', text: GC.key ? '다시 확인' : '확인', onclick: async () => {
    const k = keyIn.value.trim();
    if (!k) { msg.textContent = '키를 붙여 넣어 주세요.'; keyIn.focus(); return; }
    btn.disabled = true; msg.classList.remove('bad'); msg.textContent = '구글에 확인하는 중…';
    try {
      const vs = await GC.check(k);
      Object.assign(GC, { key: k, voices: vs, err: '', hold: 0, said: '' });
      GC.keep();
      S.vSrc = 'gc'; save();
      toast(`일본어 목소리 ${vs.length}개를 찾았습니다.`);
      draw();
    } catch (e) { btn.disabled = false; msg.classList.add('bad'); msg.textContent = (e && e.text) || '확인하지 못했습니다.'; }
  } });
  keyIn.addEventListener('keydown', e => { if (e.key === 'Enter') btn.click(); });
  out.append(h('div', { class: 'field', style: 'margin-top:14px' }, h('span', { class: 'lab', text: 'API 키(Cloud Text-to-Speech)' }),
    useOther ? h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'gcOther', style: 'margin-bottom:10px', text: '‘영어 입 트기’에 넣은 키 쓰기', onclick: () => { keyIn.value = other; btn.click(); } }) : null,
    h('div', { class: 'keyrow' }, keyIn, btn), msg));
  if (GC.ready() && !GC.err) {
    const items = TTS.gcItems(), ids = TTS.gcCast(true).map(x => x.id);
    const row = it => voiceRow(it, {
      num: ids.indexOf(it.id) + 1,
      tags: [genderKo(it.g), it.tier === 'HD' ? '' : it.tier],
      test: () => TTS.speak(TEST_LINE, { voice: Object.assign({}, it, { src: 'gc', k: 0 }) }),
      toggle: on => { S.vGc = togglePick(S.vGc.length ? S.vGc : ids, it.id, on); save(); draw(); },
    });
    const hd = items.filter(x => x.tier === 'HD'), rest = items.filter(x => x.tier !== 'HD');
    out.append(h('p', { class: 'hint vlead', text: castHint(S.vGc, S.vMix) }));
    if (hd.length) out.append(h('h3', { class: 'vgroup', text: `HD 목소리 ${hd.length}개 — 가장 사람 같은 목소리(Chirp 3)` }), h('div', { class: 'vlist', role: 'list', 'aria-label': 'HD 목소리' }, hd.map(row)));
    if (rest.length) {
      const anyOn = rest.some(x => ids.includes(x.id));
      out.append(h('details', { class: 'vmore', open: !hd.length || anyOn || null }, h('summary', { text: `다른 목소리(Neural2·WaveNet·표준) ${rest.length}` }), h('div', { class: 'vlist', role: 'list', 'aria-label': '다른 목소리' }, rest.map(row))));
    }
    const stat = h('span', { text: '저장한 소리를 세는 중…' });
    CLIPS.stat().then(s => { stat.textContent = `이 기기에 저장한 소리 ${fmtN(s.n)}개 · ${(s.bytes / 1048576).toFixed(1)}MB`; });
    out.append(h('div', { class: 'card gcuse' },
      h('p', { id: 'gcUse', text: `이번 달 이 기기에서 보낸 글자 ${fmtN(GC.used())}자 — HD 목소리는 한 달 100만 자까지 무료입니다. 이 앱의 낱말·문장을 모두 한 번씩 들어도 약 ${fmtN(Math.round(appChars() / 1000) * 1000)}자입니다.` }),
      h('p', null, stat),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'button', id: 'gcClear', text: '저장한 소리 지우기', onclick: async () => { await CLIPS.clear(); toast('저장한 소리를 지웠습니다.'); draw(); } }),
        h('button', { class: 'btn', type: 'button', id: 'gcForget', style: 'color:var(--bad)', text: '키 지우기', onclick: async () => {
          if (!(await ask('이 브라우저에서 구글 키를 지울까요? 기기 목소리로 돌아갑니다.', { ok: '키 지우기', danger: true }))) return;
          Object.assign(GC, { key: '', voices: [], err: '', hold: 0, said: '' });
          GC.keep(); S.vSrc = 'dev'; save(); TTS.pick(); draw();
        } }))));
  }
  out.append(h('p', { class: 'hint', text: '구글 목소리를 쓰면 읽을 일본어 글(낱말·문장·자막 대사)만 구글(texttospeech.googleapis.com)로 갑니다. 키는 이 브라우저에만 두며 ‘기록 옮기기’에도 넣지 않습니다. 인터넷이 안 되거나 막히면 기기 목소리로 읽습니다.' }), gcHelp());
  return out;
}
function gcHelp() {
  const steps = [
    'console.cloud.google.com 에 구글 계정으로 들어가 위쪽 프로젝트 고르기에서 ‘새 프로젝트’를 만듭니다(처음 가입하면 생기는 ‘My First Project’를 써도 됩니다).',
    '왼쪽 메뉴 ‘결제’에서 결제 계정(카드)을 연결합니다. 무료 사용량 안에서는 돈이 나가지 않지만 연결은 꼭 해야 합니다. ‘예산 및 알림’에 작은 예산 알림을 걸어 두면 안심입니다.',
    '‘API 및 서비스 → 라이브러리’에서 ‘Cloud Text-to-Speech API’를 찾아 ‘사용’을 누릅니다(이름이 비슷한 Speech-to-Text 가 아닙니다).',
    '‘API 및 서비스 → 사용자 인증 정보’ 위쪽의 ‘+ 사용자 인증 정보 만들기’에서 ‘API 키’를 고릅니다.',
    '열린 칸의 ‘API 제한사항’에서 Cloud Text-to-Speech API 에 체크하고 ‘확인’을 누릅니다. 하나 이상 골라야 키가 만들어집니다. 서비스 계정으로 인증하는 칸은 비워 두세요.',
    '웹 판(설치형 앱)으로만 쓰면 ‘애플리케이션 제한사항’에서 ‘웹사이트’를 고르고 ‘추가’를 눌러 https://jwlee1209-pixel.github.io/* 를 넣으세요.',
    '맨 아래 ‘만들기’를 누르고, 나온 키를 복사해 위 칸에 붙여 넣은 뒤 ‘확인’을 누릅니다. 바로 안 되면 몇 분 뒤 다시 눌러 보세요.',
  ];
  return h('details', { class: 'help', open: (!GC.key && !GC.otherKey()) || null }, h('summary', { text: '구글 키 만드는 법(처음 한 번, 10분쯤)' }),
    h('ol', null, steps.map(s => h('li', { text: s }))),
    h('p', { text: '무료 사용량(한 달): HD(Chirp 3)·Neural2 100만 자, WaveNet·표준 400만 자. 넘으면 100만 자마다 HD 30달러·Neural2 16달러·WaveNet·표준 4달러(2026년 12월 구글 요금표). 만든 소리는 이 기기에 저장해 두어, 같은 목소리로 같은 말을 다시 보내지 않습니다. ‘영어 입 트기’와 같은 키를 쓰면 무료 사용량도 함께 씁니다.' }),
    h('p', { text: '처음 가입하면 90일 무료 체험으로 시작합니다. 체험이 끝난 뒤에도 구글 목소리를 쓰려면 끝나기 전에 콘솔의 ‘업그레이드’로 유료 계정으로 바꿔야 합니다. 바꿔도 한 달 무료 사용량은 그대로입니다.' }),
    h('p', { text: '파일 판(.html)보다 웹 판(설치형 앱)에서 쓰기를 권합니다.' }));
}
