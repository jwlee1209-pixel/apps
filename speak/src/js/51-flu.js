// ───────────────────────── 4-3-2 말하기 화면 ─────────────────────────
// 주제 고르기 → 라운드마다 [준비 → 말하기(시간을 재며 길게 듣기) → 라운드 기록] → 세 라운드 비교 → (Claude 판) 교정
const fluTimes = () => FLU_TIMES[store.settings.fluLen] || FLU_TIMES.short;
const fmtClock = s => `${Math.floor(s / 60)}:${String(Math.max(0, s % 60)).padStart(2, '0')}`;
// 주제 열쇠: 'b3'(앱 주제 번호) 또는 'u…'(내 주제 id). 뒤에 ':60'처럼 초를 붙이면 그 시간으로만 말한다(1분 말하기 평가 = ':60')
function fluKey(key) {
  const [k, s] = String(key || '').split(':');
  const times = s ? s.split(',').map(Number).filter(x => x > 0 && x <= 600).slice(0, 3) : [];
  return { k, times: times.length ? times : null };
}
function fluTopic(key) {
  key = fluKey(key).k;
  if (key && key[0] === 'u') { const x = store.ftopics.find(t => t.id === key); return x ? { t: x.t, ko: x.ko || '', guide: [], user: true } : null; }
  const i = +String(key || '').slice(1);
  return FLU_TOPICS[i] || null;
}
function viewFluHub() {
  const t = today(), wd = WEEKDAY[weekdayOf(t)];
  const el = screen('flu', topBar('4-3-2 말하기', { back: () => history.back() }));
  const times = fluTimes();
  el.append(h('section', { class: 'qhead' },
    h('p', { class: 'muted' }, '같은 내용을 세 번, 말하는 시간을 줄여 가며 말해요. 1차는 생각나는 대로 충분히, 2차는 머뭇거림을 줄이고, 3차는 핵심만 자연스럽게. 잘 아는 주제로 해야 영어 표현에 집중할 수 있어요.'),
    h('div', { class: 'srow col' }, h('span', { class: 'lbl2' }, '라운드 시간'), seg('fluLen', [['short', '2분 · 1분 30초 · 1분'], ['long', '4분 · 3분 · 2분']], store.settings.fluLen === 'long' ? 'long' : 'short', v => { store.settings.fluLen = v; save(); viewFluHub(); })),
    h('p', { class: 'muted small' }, `지금: ${times.map(fmtClock).join(' → ')} · 3초 넘게 멈춘 횟수·분당 낱말 수를 재요.` + (canListen() ? '' : ' 음성 인식이 없으면 시간만 재요.'))));
  // 최근 기록
  const recent = store.flu.slice(-3).reverse();
  if (recent.length) el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '최근 기록'), h('ul', { class: 'flist' }, recent.map(x => h('li', { class: 'flurow' }, h('div', null, h('b', { lang: 'en' }, x.topic), h('small', { class: 'muted' }, `${dateOfNo(x.d).slice(5).replace('-', '/')} · ` + x.rounds.map(r => `${fmtClock(r.sec)} 멈춤 ${r.pauses}번`).join(' → '))))))));
  // 주제
  // 내 주제(★)를 먼저. 열쇠는 앱 주제 번호 그대로(요일별 주제가 번호로 가리킨다)
  const rows = FLU_TOPICS.map((tp, i) => ({ key: 'b' + i, tp })).sort((a, b) => (b.tp.mine ? 1 : 0) - (a.tp.mine ? 1 : 0));
  const today_ = wd.flu != null ? 'b' + wd.flu : '';
  const list = h('ol', { class: 'course flulist' }, rows.map(({ key, tp }) => h('li', null, h('button', { type: 'button', class: 'dayrow', dataset: { flu: key }, onclick: () => go('flur', true, key) },
    h('span', { class: 'dnum' }, tp.mine ? '★' : key === today_ ? '오늘' : String(+key.slice(1) + 1)),
    h('span', { class: 'dtxt' }, h('b', { lang: 'en' }, tp.t), h('small', null, tp.ko + (tp.mine ? ' · 내 주제' : ''))),
    h('span', { class: 'dsc' }, '시작')))));
  store.ftopics.forEach(x => list.append(h('li', null, h('div', { class: 'rolerow' }, h('span', { class: 'dnum' }, '★'), h('span', { class: 'dtxt' }, h('b', { lang: 'en' }, x.t), h('small', null, (x.ko || '') + ' · 내가 넣은 주제')),
    h('span', { class: 'rolebtns' }, h('button', { class: 'btn ghost small', type: 'button', dataset: { flu: x.id }, onclick: () => go('flur', true, x.id) }, h('span', null, '시작')), h('button', { class: 'iconbtn', type: 'button', 'aria-label': '지우기', html: ic('trash', 18), onclick: () => { store.ftopics = store.ftopics.filter(y => y.id !== x.id); save(); viewFluHub(); } }))))));
  const inT = h('input', { id: 'fluNew', type: 'text', lang: 'en', placeholder: '영어 주제(예: How I chose my last horse)' });
  const inK = h('input', { id: 'fluNewKo', type: 'text', placeholder: '우리말 뜻(선택)' });
  const add = () => { const v = inT.value.replace(/\s+/g, ' ').trim(); if (!/[a-z]/i.test(v)) { toast('주제를 영어로 써 주세요.'); return; } store.ftopics.push({ id: 'u' + Date.now().toString(36), t: v.slice(0, 120), ko: inK.value.trim().slice(0, 80) }); save(); viewFluHub(); };
  el.append(h('section', { class: 'coursebox' }, h('h2', { class: 'sec' }, '주제'), list,
    h('div', { class: 'addtopic' }, inT, inK, h('button', { id: 'fluAdd', class: 'btn ghost small', type: 'button', onclick: add }, h('span', null, '내 주제 넣기')))));
}
// 라운드 진행
function viewFluRun(key) {
  const fk = fluKey(key), tp = fluTopic(key);
  if (!tp) { go('flu', false); return; }
  const times = (fk.times || fluTimes()).slice(), res = [], evalRun = !!fk.times && fk.times.length === 1;
  let k = 0, ctl = null, startAt = 0, timer = 0, lastEv = 0, livePause = 0, inGap = false, texts = [];
  const el = screen('flur', topBar(evalRun ? '1분 말하기' : '4-3-2 말하기', { back: () => history.back() }));
  const head = h('section', { class: 'fluhead' }, h('h2', { class: 'flut', lang: 'en' }, tp.t), h('p', { class: 'ko' }, tp.ko),
    tp.guide && tp.guide.length ? h('p', { class: 'tails' }, '말할 거리: ', tp.guide.join(' · ')) : null);
  const stage = h('section', { class: 'flustage' });
  el.append(head, stage);
  const alive = () => el.isConnected;
  const label = i => (evalRun ? `유창성 평가 · ${fmtClock(times[i])}` : `${i + 1}차 · ${fmtClock(times[i])}`);
  function prep() {
    stage.innerHTML = '';
    const tips = ['생각나는 대로 충분히 설명해요.', '같은 내용을 더 짧게 — 불필요한 표현과 머뭇거림을 줄여요.', '핵심만 자연스럽게 전달해요.'];
    stage.append(h('p', { class: 'flulbl' }, label(k)), h('p', { class: 'muted' }, (evalRun ? '주제에 대해 1분 동안 멈추지 않고 말해 봐요. 3초 넘게 멈춘 횟수를 재요.' : tips[Math.min(k, 2)]) + ' 막히면 시간 버는 표현으로 이어 가요.'),
      h('button', { id: 'fluGo', class: 'btn primary wide big', type: 'button', onclick: run }, icEl('mic', 20), h('span', null, evalRun ? '1분 말하기 시작' : `${k + 1}차 말하기 시작`)));
  }
  function run() {
    stage.innerHTML = '';
    const clock = h('p', { class: 'fluclock' }, fmtClock(times[k]));
    const bar = h('div', { class: 'prog' }, h('i', { style: 'width:0%' }));
    const pc = h('p', { class: 'flupause', role: 'status' }, '3초 넘게 멈춤 0번');
    const live = h('p', { class: 'flulive', lang: 'en' });
    const stopB = h('button', { id: 'fluStop', class: 'btn ghost small', type: 'button', onclick: () => end() }, h('span', null, '일찍 끝내기'));
    const resumeB = h('button', { id: 'fluResume', class: 'btn small', type: 'button', hidden: true, onclick: () => { resumeB.hidden = true; if (ctl) ctl.resume(); } }, icEl('mic', 16), h('span', null, '마이크 다시 켜기'));
    stage.append(h('p', { class: 'flulbl' }, label(k)), clock, bar, pc, live, h('div', { class: 'row center' }, resumeB, stopB));
    startAt = performance.now(); lastEv = startAt; livePause = 0; inGap = false;
    if (canListen()) ctl = listenLong({ onText: txt => { const now = performance.now(); live.textContent = txt.slice(-220); lastEv = now; inGap = false; }, onPaused: () => { resumeB.hidden = false; } });
    else ctl = null;
    const total = times[k] * 1000;
    clearInterval(timer);
    timer = setInterval(() => {
      if (!alive()) { clearInterval(timer); if (ctl) ctl.stop(); return; }
      const now = performance.now(), left = Math.ceil((total - (now - startAt)) / 1000);
      clock.textContent = fmtClock(Math.max(0, left));
      bar.firstChild.style.width = `${Math.min(100, ((now - startAt) / total) * 100)}%`;
      if (ctl && !inGap && now - lastEv >= FLU_PAUSE) { inGap = true; livePause++; pc.textContent = `3초 넘게 멈춤 ${livePause}번`; }
      if (now - startAt >= total) end();
    }, 200);
  }
  async function end() {
    clearInterval(timer);
    const endAt = Math.min(performance.now(), startAt + times[k] * 1000);
    let text = '', events = [];
    if (ctl) { const r = await ctl.stop(); text = r.text; events = r.events; ctl = null; }
    if (!alive()) return;
    const st = canListen() ? fluStats(text, events, startAt, endAt) : { sec: Math.round((endAt - startAt) / 1000), words: 0, wpm: 0, pauses: 0, perMin: 0, longest: 0, fills: 0, none: true };
    res.push(st); texts.push(text);
    k++;
    if (k < times.length) { roundCard(st, false); return; }
    done();
  }
  function roundCard(st, last) {
    stage.innerHTML = '';
    stage.append(h('p', { class: 'flulbl' }, `${res.length}차 끝`), statsEl([st]));
    if (texts[texts.length - 1]) stage.append(h('details', { class: 'qtable' }, h('summary', null, '내가 한 말 보기'), h('p', { class: 'flutext', lang: 'en' }, texts[texts.length - 1])));
    if (!last) stage.append(h('p', { class: 'muted' }, `다음은 ${label(k)} — 같은 내용을 더 짧게.`), h('button', { id: 'fluNext', class: 'btn primary wide big', type: 'button', onclick: run }, icEl('mic', 20), h('span', null, `${k + 1}차 말하기 시작`)));
  }
  function statsEl(list) {
    const names = list.length > 1 ? list.map((_, i) => `${i + 1}차`) : [''];
    const row = (t, f) => h('tr', null, h('th', null, t), ...list.map(s => h('td', null, f(s))));
    return h('table', { class: 'flustats' }, list.length > 1 ? h('thead', null, h('tr', null, h('th', null, ''), ...names.map(n => h('th', null, n)))) : null,
      h('tbody', null, row('말한 시간', s => fmtClock(s.sec)), ...(list.some(s => !s.none) ? [row('낱말', s => String(s.words)), row('1분에 낱말', s => String(s.wpm)), row('3초 넘게 멈춤', s => `${s.pauses}번`), row('가장 긴 멈춤', s => `${s.longest}초`), row('시간 버는 표현', s => `${s.fills}번`)] : [])));
  }
  function done() {
    const t = today();
    const rec = { id: 'l' + Date.now().toString(36), d: t, topic: tp.t, len: store.settings.fluLen, rounds: res.map(s => ({ sec: s.sec, words: s.words, wpm: s.wpm, pauses: s.pauses, fills: s.fills, longest: s.longest })) };
    if (!res.every(s => s.none)) store.flu.push(rec);
    logToday().done = true; bumpStreak(store.streak, t); markBlock('talk'); save();
    stage.innerHTML = '';
    const a = res[0], b = res[res.length - 1];
    const verdict = evalRun ? (b.none ? '1분 말하기를 마쳤어요.' : b.perMin <= 2 ? '1분 동안 거의 멈추지 않고 말했어요!' : '멈춘 횟수를 다음 주에 다시 재 봐요.') : res.every(s => s.none) ? '세 번 말하기를 마쳤어요.' : b.pauses <= a.pauses && b.wpm >= a.wpm ? '마지막이 더 매끄럽고 빨라졌어요!' : '같은 내용을 반복할수록 머뭇거림이 줄어들어요. 내일 한 번 더!';
    stage.append(h('p', { class: 'cheer' }, verdict), statsEl(res));
    if (!b.none) stage.append(h('p', { class: 'muted small' }, `1분당 3초 넘게 멈춤: ${res.map(s => s.perMin).join(' → ')}번 (6개월 목표: 2번 이하)`));
    const last = texts[texts.length - 1] || texts.filter(Boolean).pop() || '';
    if (last) stage.append(h('details', { class: 'qtable' }, h('summary', null, '라운드마다 내가 한 말'), ...texts.map((x, i) => h('p', { class: 'flutext', lang: 'en' }, `${i + 1}차: ${x || '(들린 말 없음)'}`))));
    const fbBox = h('div', { class: 'flufb' });
    if (last && canTalk()) {
      const fb = h('button', { id: 'fluFix', class: 'btn fixbtn', type: 'button' }, icEl('pen', 18), h('span', null, 'Claude에게 교정 받기'));
      fb.addEventListener('click', async () => {
        fb.disabled = true; fb.lastChild.textContent = 'Claude가 살펴보는 중… (조금 걸려요)';
        const prompt = [
          'A Korean adult English learner did the 4-3-2 speaking exercise: speaking about the same topic three times with less time each round. The text below is their last round, from speech recognition (ignore capitalization and punctuation, and do not count likely mis-hearings of sound-alike words as errors).',
          `Topic: "${tp.t}"`, `Last round: "${last.slice(0, 3000)}"`, '',
          'Choose the 3 to 5 most important mistakes or unnatural phrases (fewer if there are fewer). Then write a natural, simple spoken version of what they were trying to say, about one minute long (around 120 words).',
          'Reply with only this JSON object:',
          '{"good": "잘한 점 한두 문장(한국어)", "fixes": [{"said": "the learner\'s exact words", "hint": "스스로 고칠 수 있게 주는 한국어 힌트(고친 문장은 말하지 말 것)", "better": "the natural corrected sentence", "why": "한국어 한 문장 설명"}], "model": "the natural one-minute version"}',
        ].join('\n');
        let v = null;
        try { v = await CL.sample.json(prompt, { cache: false }); } catch (e) { fb.disabled = false; fb.lastChild.textContent = 'Claude에게 교정 받기'; const c = e && e.code; if (['not_granted', 'sampling_disabled', 'not_declared'].includes(c)) { CL.sampleOff = true; fb.remove(); } toast(c === 'rate_limited' ? 'Claude가 잠시 쉬어야 해요. 조금 뒤 다시 눌러 주세요.' : 'Claude가 교정을 주지 못했어요. 다시 눌러 보세요.', 6000); return; }
        if (!fb.isConnected) return;
        const fixes = cleanFixes(v && v.fixes);
        fixes.forEach(f => addFix(f, 'flu'));
        save();
        fb.remove();
        fbBox.append(v && v.good ? h('p', { class: 'note' }, icEl('check', 16), h('span', null, String(v.good).slice(0, 300))) : '',
          fixes.length ? h('h3', { class: 'sub' }, '먼저 스스로 고쳐 보세요') : '', fixes.length ? fixListEl(fixes) : '');
        const model = v && typeof v.model === 'string' ? v.model.trim().slice(0, 1500) : '';
        if (model) fbBox.append(h('h3', { class: 'sub' }, '자연스러운 1분 말하기 예'), h('p', { class: 'flutext', lang: 'en' }, model), h('div', { class: 'row' }, playBtn(() => model, { text: '듣기', cls: 'ghost small' })));
      });
      fbBox.append(fb);
    }
    stage.append(fbBox, h('div', { class: 'row center' }, h('button', { class: 'btn', type: 'button', onclick: () => viewFluRun(key) }, icEl('retry', 18), h('span', null, evalRun ? '다시 재기' : '같은 주제 다시')), h('button', { id: 'fluList', class: 'btn primary', type: 'button', onclick: () => go('flu') }, h('span', null, '주제 목록'))));
  }
  prep();
}
