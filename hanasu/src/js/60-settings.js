// ───────────────────────── 설정: 소리 · 알아듣기 · 보이기 · 오늘의 단원 · 기록 ─────────────────────────
function showSettings() {
  const S = store.settings, el = screen('settings', topBar('설정')), sec = (id, title, ...kids) => { const b = h('section', { class: 'set', id }, h('h2', { class: 'sec', text: title }), ...kids); el.append(b); return b; };
  const fld = (lab, ...kids) => h('div', { class: 'fld' }, h('span', { class: 'lab', text: lab }), ...kids), set = (k, v) => { S[k] = v; save(); };
  // 소리
  const other = GC.key ? null : GC.otherKey();
  sec('setVoice', '들려주는 소리', h('p', { class: 'hint', id: 'voiceNow', text: TTS.nowText() }),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', id: 'btnVoices', onclick: voiceSheet }, icEl('sound', 20), h('span', null, '목소리 고르기')), playBtn('시험', () => TTS.speak(TEST_LINE, { key: '시험' }), { text: '들어 보기' })),
    other ? h('p', { class: 'hint', text: `‘${other.from}’에 넣은 구글 키를 여기서도 쓸 수 있어요. ‘목소리 고르기 → 구글 클라우드’에서 켜세요.` }) : null,
    fld('빠르기', seg('빠르기', [[0.75, '느리게'], [0.9, '보통'], [1.05, '빠르게']], S.rate, v => set('rate', v))),
    switchRow('optAuto', '문장이 나오면 먼저 들려주기', '', S.auto, v => set('auto', v)));
  // 알아듣기
  const kit = h('div'), state = h('p', { class: 'hint', id: 'earNow' }), out = h('p', { class: 'hint', id: 'testOut', role: 'status' }), more = h('div', { class: 'row', style: 'margin-top:10px' });
  const drawEar = () => {
    if (!state.isConnected && state.dataset.on) { kitWatch.delete(drawEar); return; } state.dataset.on = '1';
    const e = earEng(), st = KIT.st;
    state.textContent = e === 'own' ? '지금: 앱 안 인식기(소리가 휴대폰 밖으로 나가지 않아요)' : e === 'web' ? '지금: 브라우저의 음성 인식(소리가 브라우저 회사의 서버로 가요. 조사와 긴소리 실수는 잘 잡지 못해요)' : '지금: 마이크 없이 스스로 확인';
    const has = ['have', 'boot', 'ok'].includes(st), sig = `${has}${st}`; if (more.dataset.sig === sig) return; more.dataset.sig = sig;
    more.replaceChildren(...[has ? h('button', { class: 'btn', type: 'button', id: 'btnTest', onclick: testKit }, h('span', null, '시험해 보기')) : null, has ? h('button', { class: 'btn danger', type: 'button', id: 'btnErase', onclick: eraseKit }, h('span', null, '받아 둔 것 지우기')) : null].filter(Boolean));
  };
  const testKit = async () => { out.textContent = '앱에 든 문장 하나를 알아듣게 해 보는 중이에요…'; const r = await testOwn(); out.textContent = r.text; };
  const eraseKit = async () => { if (!(await ask('받아 둔 인식기를 지울까요?', `나란히 일본어의 실시간 자막도 같은 파일을 써요. 지우면 두 앱 모두 다시 받아야 해요(${mb(KIT.files.reduce((n, f) => n + f.dl, 0))}MB).`, { ok: '지우기', danger: true }))) return; await kitErase(); toast('인식기 파일을 지웠어요.'); };
  sec('setEar', '알아듣기와 채점', state, kit, more, out,
    fld('무엇으로 들을까요', seg('무엇으로 들을까요', [['', '저절로'], ['web', '브라우저'], ['self', '마이크 없이']], S.eng, v => { set('eng', v); drawEar(); })),
    fld('채점 세기', seg('채점 세기', [[0, '너그럽게'], [1, '보통'], [2, '꼼꼼하게']], S.strict, v => set('strict', v))),
    fld('말이 끝났다고 보는 쉼', seg('말이 끝났다고 보는 쉼', [[0.8, '짧게'], [1.2, '보통'], [1.8, '길게'], [2.6, '아주 길게']], S.rest, v => set('rest', v)), h('p', { class: 'hint', text: '문장 가운데에서 쉬다가 끊기면 길게 바꾸세요. 다 맞게 말하면 기다리지 않고 바로 끝나요.' })),
    h('p', { style: 'margin:14px 0 0' }, h('button', { class: 'btn', type: 'button', id: 'btnRec', onclick: () => go('rec') }, icEl('list', 20), h('span', null, '채점 기록 보기'))));
  kitWatch.add(drawEar); drawEar(); kitCard(kit, 'set');
  // 보이기
  sec('setShow', '보이기', switchRow('optBeat', '박 칸과 높낮이', '한 칸이 한 박. 위의 선이 높은 소리예요', S.beat, v => set('beat', v)), switchRow('optFuri', '후리가나', '한자 위의 작은 가나', S.furi, v => set('furi', v)), switchRow('optYomi', '한글 발음', 'がっこう → 각코-', S.yomi, v => set('yomi', v)),
    fld('밝기', seg('밝기', [['auto', '기기 따라'], ['light', '밝게'], ['dark', '어둡게']], S.theme, v => { set('theme', v); applyTheme(); })));
  // 오늘의 단원
  const sel = h('select', { id: 'optUnit', 'aria-label': '오늘의 단원', onchange: () => { const v = sel.value; if (v === '') delete S.unit; else S.unit = +v; store.day = planDay(store, today(), learnedUnits(), v === '' ? undefined : +v); if (store.ses && store.ses.kind === 'day') store.ses = null; save(); toast(v === '' ? '아직 말해 보지 않은 단원부터 차례로 할게요.' : `오늘은 ${UNITS[+v].no}단원, 다음 날부터는 그다음 단원으로 이어 가요.`); } }, h('option', { value: '' }, `앞에서부터 차례로(다음은 ${UNITS[nextUnit(store.units)].no}단원)`), UNITS.map((u, i) => h('option', { value: String(i), selected: S.unit === i || null }, `${u.no}단원 ${u.title}`)));
  const learned = learnedUnits();
  sec('setUnit', '오늘의 15분', h('div', { class: 'fld' }, h('label', { for: 'optUnit', text: '여기부터 하기' }), sel, h('p', { class: 'hint', text: learned ? `나란히 일본어에서는 ${learned}단원까지 배웠어요.` : '이 브라우저에는 나란히 일본어 기록이 없어서 1단원부터 시작해요.' })),
    fld('하루 복습 최대', seg('하루 복습 최대', [[4, '4개'], [8, '8개'], [12, '12개'], [20, '20개']], S.rev, v => set('rev', v))));
  el.append(a2hsSettings());
  // 기록
  sec('setData', '기록', h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', id: 'btnMove', onclick: moveSheet }, icEl('save', 20), h('span', null, '기록 옮기기')), h('button', { class: 'btn danger', type: 'button', id: 'btnWipe', onclick: async () => {
    if (!(await ask('연습 기록을 모두 지울까요?', '연속 일수·복습 상자·점수가 모두 사라져요. 설정과 받아 둔 인식기는 그대로 둬요.', { ok: '모두 지우기', danger: true }))) return;
    const keep = store.settings; store = freshStore({ settings: keep }); save(); go('home', null, { replace: true }); toast('기록을 지웠어요.');
  } }, icEl('trash', 20), h('span', null, '처음부터'))));
  sec('setAbout', '쓰인 것', h('p', { class: 'hint' }, `일본어 입 트기 v${APP_VER}. 문장과 낱말은 나란히 일본어의 것을 함께 써요. 말소리 인식은 ReazonSpeech k2 v2(Apache 2.0), 말소리 가리기는 Silero VAD(MIT), 실행기는 ONNX Runtime Web(MIT). 높낮이는 Open JTalk(pyopenjtalk-plus)이 단 것이고, 높낮이 짝과 시험 문장의 소리는 HTS voice “Mei”(MMDAgent, 나고야공업대학, CC BY 3.0)예요.`));
}
// ── 시험해 보기 ── 앱에 든 문장(EAR_CLIP)을 인식기에 바로 넣어, 알아듣는지와 이 기기에서 말의 몇 배 빠르기인지 본다
async function clip16k(b64) {
  const raw = Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer, off = new OfflineAudioContext(1, 16000, 16000), b = await off.decodeAudioData(raw);      // 표본율은 16kHz 로 맞춰 풀린다
  return b.getChannelData(0);
}
async function testOwn() {
  if (typeof EAR_CLIP === 'undefined') return { ok: false, text: '시험할 소리가 없어요.' };
  stopListen(true); if (!(await kitLoad())) return { ok: false, text: `인식기를 켜지 못했어요: ${KIT.err}` };
  const s = SENT_BY.get(EAR_CLIP.s), T = taskOf(s), gen = ++EAR.gen; let x; try { x = await clip16k(EAR_CLIP.b64); } catch (e) { return { ok: false, text: '이 브라우저가 시험 소리를 풀지 못했어요.' }; }
  const r = await new Promise(res => {
    const ch = new MessageChannel(), t = setTimeout(() => res(null), 90000); KIT.hear = m => { if (m.gen === gen && m.done) { clearTimeout(t); res(m.done); } if (m.fail) { clearTimeout(t); KIT.err = m.fail; kitDrop(); res(null); } };
    KIT.w.postMessage({ open: { gen, rate: 16000, port: ch.port1, task: T.task, wait: 9, rest: 9, max: 30 } }, [ch.port1]);
    for (let i = 0; i < x.length; i += 2048) { const b = x.slice(i, i + 2048); ch.port2.postMessage(b, [b.buffer]); } ch.port2.postMessage(new Float32Array(8000));
    KIT.w.postMessage({ end: gen });
  });
  KIT.hear = null; kitRest(); if (!r) return { ok: false, text: `알아듣지 못했어요. ${KIT.err}` };
  const v = judgeOf(T, r), sp = r.sec / (r.ms / 1000); store.rtf = Math.round(sp * 10) / 10; save();
  return { ok: v.good, r, v, speed: store.rtf, text: `“${r.heard}”로 들었어요. ${r.sec.toFixed(1)}초짜리 말을 ${(r.ms / 1000).toFixed(1)}초에 채점했어요(말의 ${store.rtf}배 빠르기). ${v.good ? (sp >= 1.5 ? '이 기기에서 잘 돼요.' : '되기는 하지만 채점을 조금 기다려야 해요.') : '글이 조금 다르게 나왔어요.'}` };
}
// ── 채점 기록 ── 맞게 말했는데 틀렸다고 나온 문장을 찾아 기준을 고치려고 둔다
function showRec() {
  const list = store.rec.slice().reverse(), time = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const text = () => list.slice(0, 120).map(r => [time(r.t), r.s, r.h, r.sc == null ? '?' : r.sc, r.ok ? '맞게 말함' : '', r.e || '', r.n ? JSON.stringify(r.n) : ''].join('\t')).join('\n'), eased = Object.keys(obj(store.ease)).length;
  screen('rec', topBar('채점 기록'), h('p', { class: 'lead', text: '맞게 말했는데 틀렸다고 나온 문장이 있으면, 그 자리에서 ‘맞게 말했어요’를 누르거나 이 기록을 복사해 알려 주세요. 기준을 고치는 데 써요.' }),
    list.length ? h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', id: 'recCopy', onclick: () => copyText(`일본어 입 트기 v${APP_VER} 채점 기록 (세기 ${store.settings.strict}, 빠르기 ${store.rtf || '-'})\n` + text(), '기록을 복사했어요.') }, icEl('copy', 18), h('span', null, '기록 복사')), eased ? h('button', { class: 'btn quiet', type: 'button', id: 'recEase', onclick: () => { store.ease = {}; save(); toast('봐준 문장의 기준을 되돌렸어요.'); showRec(); } }, h('span', null, `봐준 문장 ${eased}개 되돌리기`)) : null) : h('p', { class: 'hint', text: '아직 기록이 없어요.' }),
    list.length ? h('table', { class: 'logt' }, h('thead', null, h('tr', null, h('th', { text: '때' }), h('th', { text: '문장 / 들린 글' }), h('th', { text: '점수' }))), h('tbody', null, list.slice(0, 80).map(r => h('tr', null, h('td', { class: 'num muted', text: time(r.t) }), h('td', null, h('span', { lang: 'ja', text: r.s }), r.h && r.h !== r.s ? h('div', { class: 'muted' }, h('span', { lang: 'ja', text: r.h })) : null), h('td', { class: 'num', text: (r.sc == null ? '-' : r.sc) + (r.ok ? ' (맞음)' : '') }))))) : null);
}
// ── 기록 옮기기 ── 글로 복사 / 붙여 넣기. 구글 키와 채점 기록은 넣지 않는다
const MOVE_KEYS = ['units', 'cards', 'fol', 'pts', 'pats', 'log', 'ease', 'settings'];
function moveSheet() {
  sheet('기록 옮기기', (box, close) => {
    const data = JSON.stringify(Object.assign({ app: 'hanasu', v: 1 }, Object.fromEntries(MOVE_KEYS.map(k => [k, store[k]])))), out = h('textarea', { readonly: true, id: 'moveOut', 'aria-label': '내 기록' }), inp = h('textarea', { id: 'moveIn', placeholder: '다른 기기에서 복사한 기록을 여기에 붙여 넣으세요', 'aria-label': '가져올 기록' });
    out.value = data;
    box.append(h('p', { text: '내 기록을 복사해 다른 기기의 이 자리에 붙여 넣으세요. 구글 키는 들어 있지 않아요.' }), out, h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', id: 'moveCopy', onclick: () => copyText(data, '기록을 복사했어요.') }, icEl('copy', 18), h('span', null, '복사'))),
      h('h3', { class: 'sec', text: '가져오기' }), inp, h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: close }, h('span', null, '닫기')), h('button', { class: 'btn primary', type: 'button', id: 'moveGo', onclick: async () => {
        let d; try { d = JSON.parse(inp.value); } catch (e) { toast('기록 글이 올바르지 않아요. 처음부터 끝까지 복사했는지 봐 주세요.', 4000); return; }
        if (!d || d.app !== 'hanasu') { toast('일본어 입 트기의 기록이 아니에요.'); return; }
        if (!(await ask('지금 기록을 가져온 기록으로 바꿀까요?', '이 기기의 기록은 사라져요.', { ok: '바꾸기' }))) return;
        const n = {}; for (const k of MOVE_KEYS) n[k] = k === 'settings' ? Object.assign({}, store.settings, obj(d.settings), { eng: store.settings.eng, kit: store.settings.kit }) : d[k];
        store = freshStore(Object.assign(n, { rec: store.rec, kitDied: store.kitDied })); save(); applyTheme(); TTS.pick(); go('home', null, { replace: true }); toast('기록을 가져왔어요.');
      } }, h('span', null, '가져오기'))));
  });
}
