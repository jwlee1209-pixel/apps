// ───────────────────────── 자동 말하기: 우리말이 멈추면 고르지 않고 바로 외국어로 말한다 ─────────────────────────
// 영어 통역 v1.7.1 의 41-auto.js 를 옮긴 것. 켜고 끄기(settings.koAuto, 처음 값은 끔): ‘우리말로 말하기’ 칸의 네모와 설정의 ‘우리말로 말하기’. 켜 두면 마이크 단추에 ‘자동’ 표가 붙는다
// 차례: 우리말로 말하기를 누름 → 글이 잠깐(AHEAD_MS) 그대로면 미리 옮겨 둠 → 말이 멈추면 그 외국어로 바로 말함 → 저절로 상대 말 듣기
// 보고 고르는 단계가 없으므로: 덜 끝난 말이면 더 기다리고(20-mic.js 의 auto), 말이 안 되는 소리거나 그새 화면을 벗어났으면 소리 내지 않고 글로 보여 준다
//  Claude 가 옮긴 말과 적어 둔 문장(39-say.js 의 set)만 바로 말한다. 앱 번역기·간이 번역이 만든 말은 틀리는 일이 잦아 켜 두었어도 뜻을 보고 고르게 한다. ‘있어요’처럼 묻는 말인지 답인지 글로는 알 수 없는 말도 고르게 한다
// 말로 한 것만 바로 말한다. 글로 쓴 말은 늘 하던 대로 고른다
const koAuto = () => store.settings.koAuto;
const AHEAD_MS = 450, AHEAD_LONG = 1200, AHEAD_MAX = 6;   // 미리 옮기기: 글이 이만큼 그대로면(덜 끝난 말이면 더 두고 보고), 한 번 말할 때 여섯 번까지
// 우리말 한마디 → 소리 낼 외국어 { fo, ko }. 늘 빠른 모델로 묻는다. 골라야 하는 말이면 { code: 'pick', M 에 넣을 것 } 을 던진다
async function koToFo(ko, sig) {
  const mine = async () => {
    const box = { opts: [], src: '', err: null };
    await makeOwn(box, ko, sig, () => !sig.aborted);
    if (box.src === 'set' && !box.twin) return { fo: box.opts[0].fo, ko: box.opts[0].ko };
    throw { code: 'pick', box };
  };
  if (!aiOn()) return mine();
  let t = '';
  try { t = await ask(askNow(ko, ctxOf(null)), { tier: 'quick', max: 1200, signal: sig }); } catch (e) { if (e && ['region', 'net', 'slow', 'busy'].includes(e.code)) { try { return await mine(); } catch (e2) { throw e2.code === 'off' ? e : e2; } } throw e; }
  const fo = cleanFo(plainFo1(t));
  if (!hasFo(fo)) throw { code: 'unsure', text: '무슨 말인지 분명하지 않아 소리 내지 않았어요. 글을 고치거나 다시 말해 주세요.' };
  return { fo, ko };
}
// 옮기는 일 하나 { key 견줄 글, p 외국어, ctl 그만두기 }. 다 옮기면 구글 목소리도 미리 받아 둔다
function foJob(ko) {
  const ctl = new AbortController(), p = koToFo(ko, ctl.signal);
  p.then(o => { if (!ctl.signal.aborted) warmVoices([o]); }, () => { /* 쓰는 곳에서 알린다 */ });
  return { key: sameKo(ko), p, ctl };
}
// 말하는 동안(M 은 그 칸): 글이 바뀌면 옮기던 것을 버리고, 잠깐 그대로면 미리 옮긴다. 이 기기 안에서 옮길 때는 미리 하지 않는다(금방 되고, 인식기와 자리를 다툰다)
// M.ahead 옮기려고 기다리거나 옮기고 있는 글, M.job 옮기는 일, M.asked 미리 물은 횟수
function aheadKo(M, t) {
  const k = sameKo(t);
  if (k && k === M.ahead && koAuto()) return;
  dropJob(M);
  if (!koAuto() || !aiOn() || !k || (M.asked || 0) >= AHEAD_MAX) return;
  M.ahead = k;
  M.timer = setTimeout(() => {
    if (T.make !== M || T.st !== 'ko') return;
    const job = M.job = foJob(t);
    M.ctl = job.ctl; M.asked = (M.asked || 0) + 1;
    job.p.catch(e => { if (M.job === job && !(e && e.code === 'unsure')) dropJob(M); });   // 미리 한 것이 안 됐으면 말이 끝난 뒤 다시 묻는다
  }, koOpen(t) ? AHEAD_LONG : AHEAD_MS);
}
function dropJob(M) { clearTimeout(M.timer); M.ahead = ''; if (M.job) { M.job.ctl.abort(); M.job = null; } }
// 말이 끝남: 외국어로 옮겨 바로 말한다. 안 되면 하던 대로 글과 까닭을 보여 준다
async function sayNow(ko) {
  const was = T.make, ready = was && was.job && was.job.key === sameKo(ko) ? was.job : null;
  if (was) { clearTimeout(was.timer); if (!ready) stopMake(); }
  const job = ready || foJob(ko), M = T.make = { kind: 'auto', mic: true, back: !!(was && was.back), text: ko, fo: '', opts: [], busy: true, err: null, src: '', ctl: job.ctl };
  renderSide();
  let o = null, err = null;
  try { o = await job.p; } catch (e) { err = e || {}; }
  if (T.make !== M || job.ctl.signal.aborted || err && err.code === 'cancelled') return;
  if (o && document.visibilityState === 'visible' && VIEW === 'talk') {
    T.pickAt = Date.now();                                 // 칸이 답 보기로 바뀌는 순간에 누른 손가락이 다른 답을 말하게 하지 않는다
    say(o);
    T.back = M.back;                                       // 상대 말을 듣다가 말했으면 듣던 대로 이어 듣는다
    return;
  }
  Object.assign(M, { kind: 'type', busy: false });
  if (err && err.code === 'pick') Object.assign(M, { opts: err.box.opts, src: err.box.src, twin: err.box.twin, en: err.box.en || '', why: err.box.why || '', err: err.box.err });
  else if (err) { M.err = err.text ? err : { text: '외국어로 바꾸지 못했어요. 다시 해 보세요.' }; noteKeyErr(err); } else M.opts = [{ tag: '', fo: o.fo, ko: o.ko }];   // 그새 화면을 벗어났으면 돌아와서 눌러 말한다
  if (VIEW === 'talk') renderSide();
}

// ── 화면 ──
const koHint = M => (M.kind === 'auto' ? h('span', { class: 'dots' }, '외국어로 바꾸는 중') : `하고 싶은 말을 우리말로 하세요. 말이 멈추면 ${koAuto() ? '바로 외국어로 말해요.' : '외국어로 바꿔요.'}`);
const autoRow = () => h('div', { class: 'autobox' }, toggleRow('koAutoNow', '자동 말하기', '고르지 않고 바로 외국어로 말해요', 'koAuto', autoTurned));
// ‘우리말로 말하기’ 칸에서 켜고 끈 것은 지금 하는 말부터 따른다
function autoTurned(on) {
  const M = T.make, p = $('#koHint');
  renderDock();
  if (on) openSynth();
  if (!M) return;
  if (M.kind === 'auto') { if (!on) makeFo(M.text); return; }   // 옮기는 중에 끄면 말하지 않고 고르게 한다
  if (T.st !== 'ko') return;
  if (p) p.replaceChildren(koHint(M));
  aheadKo(M, M.text);
}
