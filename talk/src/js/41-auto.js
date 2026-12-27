// ───────────────────────── 자동 말하기: 우리말이 멈추면 고르지 않고 바로 영어로 말한다 ─────────────────────────
// 켜고 끄기(settings.koAuto, 처음 값은 끔): ‘우리말로 말하기’ 칸의 네모와 설정의 ‘우리말로 말하기’. 켜 두면 마이크 단추에 ‘자동’ 표가 붙는다
// 차례: 우리말로 말하기를 누름 → 글이 잠깐(AHEAD_MS) 그대로면 미리 옮겨 둠 → 말이 멈추면 그 영어로 바로 말함 → (웹 판) 저절로 상대 말 듣기
// 보고 고르는 단계가 없으므로: 덜 끝난 말이면 더 기다리고(20-mic.js 의 auto), 말이 안 되는 소리거나 그새 화면을 벗어났으면 소리 내지 않고 글로 보여 준다
// 말로 한 것만 바로 말한다. 글로 쓴 말은 늘 하던 대로 셋 가운데 고른다
const koAuto = () => store.settings.koAuto;
const AHEAD_MS = 450, AHEAD_LONG = 1200, AHEAD_MAX = 6;   // 미리 옮기기: 글이 이만큼 그대로면(덜 끝난 말이면 더 두고 보고), 한 번 말할 때 여섯 번까지
const noEnglish = () => ({ code: 'off', fatal: true, text: IN_CLAUDE ? CL.sampleOff || '이 화면에서는 Claude에게 물을 수 없어요.' : AI.err || '우리말을 영어로 바꾸려면 Claude 키를 넣거나, 설정의 ‘번역과 답 보기’에서 간이 번역을 켜 주세요.' });
// 우리말 한마디 → 소리 낼 영어 하나. 늘 빠른 모델로 묻는다
async function koToEn(ko, sig) {
  if (IN_CLAUDE && !CL.sampleReady) await Promise.race([CL.sampleWait, new Promise(r => setTimeout(r, 12000))]);
  const ai = aiOn();
  if (!ai && !mtOn()) throw noEnglish();
  const en = cleanEn(plainEn(ai ? await ask(askNow(ko, ctxOf(null)), { tier: 'quick', max: 1200, signal: sig }) : await mt(ko, 'ko', 'en', sig)));
  if (!en) throw { code: 'unsure', text: '무슨 말인지 분명하지 않아 소리 내지 않았어요. 글을 고치거나 다시 말해 주세요.' };
  return en;
}
// 옮기는 일 하나 { key 견줄 글, p 영어, ctl 그만두기 }. 다 옮기면 구글 목소리도 미리 받아 둔다
function enJob(ko) {
  const ctl = new AbortController(), p = koToEn(ko, ctl.signal);
  p.then(en => { if (!ctl.signal.aborted) warmVoices([{ en }]); }, () => { /* 쓰는 곳에서 알린다 */ });
  return { key: sameKo(ko), p, ctl };
}
// 말하는 동안(M 은 그 칸): 글이 바뀌면 옮기던 것을 버리고, 잠깐 그대로면 미리 옮긴다. 하루 양이 정해진 간이 번역으로는 미리 하지 않는다
// M.ahead 옮기려고 기다리거나 옮기고 있는 글, M.job 옮기는 일, M.asked 미리 물은 횟수
function aheadKo(M, t) {
  const k = sameKo(t);
  if (k && k === M.ahead && koAuto()) return;
  dropJob(M);
  if (!koAuto() || !aiOn() || !k || (M.asked || 0) >= AHEAD_MAX) return;
  M.ahead = k;
  M.timer = setTimeout(() => {
    if (T.make !== M || T.st !== 'ko') return;
    const job = M.job = enJob(t);
    M.ctl = job.ctl; M.asked = (M.asked || 0) + 1;
    job.p.catch(e => { if (M.job === job && !(e && e.code === 'unsure')) dropJob(M); });   // 미리 한 것이 안 됐으면 말이 끝난 뒤 다시 묻는다
  }, koOpen(t) ? AHEAD_LONG : AHEAD_MS);
}
function dropJob(M) { clearTimeout(M.timer); M.ahead = ''; if (M.job) { M.job.ctl.abort(); M.job = null; } }
// 말이 끝남: 영어로 옮겨 바로 말한다. 안 되면 하던 대로 글과 까닭을 보여 준다
async function sayNow(ko) {
  const was = T.make, ready = was && was.job && was.job.key === sameKo(ko) ? was.job : null;
  if (was) { clearTimeout(was.timer); if (!ready) stopMake(); }
  const job = ready || enJob(ko), M = T.make = { kind: 'auto', mic: true, back: !!(was && was.back), text: ko, en: '', opts: [], busy: true, err: null, src: '', ctl: job.ctl };
  renderSide();
  let en = '', err = null;
  try { en = await job.p; } catch (e) { err = e || {}; }
  if (T.make !== M || job.ctl.signal.aborted || err && err.code === 'cancelled') return;
  if (en && document.visibilityState === 'visible' && VIEW === 'talk') {
    T.pickAt = Date.now();                                 // 칸이 답 보기로 바뀌는 순간에 누른 손가락이 다른 답을 말하게 하지 않는다
    say({ en, ko });
    T.back = M.back;                                       // 상대 말을 듣다가 말했으면 듣던 대로 이어 듣는다
    return;
  }
  Object.assign(M, { kind: 'type', busy: false });
  if (err) { M.err = err.text ? err : { text: '영어로 바꾸지 못했어요. 다시 해 보세요.' }; noteKeyErr(err); } else M.opts = [{ tag: '', en, ko }];   // 그새 화면을 벗어났으면 돌아와서 눌러 말한다
  if (VIEW === 'talk') renderSide();
}

// ── 화면 ──
const koHint = M => (M.kind === 'auto' ? h('span', { class: 'dots' }, '영어로 바꾸는 중') : `하고 싶은 말을 우리말로 하세요. 말이 멈추면 ${koAuto() ? '바로 영어로 말해요.' : '영어로 바꿔요.'}`);
const autoRow = () => h('div', { class: 'autobox' }, toggleRow('koAutoNow', '자동 말하기', '고르지 않고 바로 영어로 말해요', 'koAuto', autoTurned));
// ‘우리말로 말하기’ 칸에서 켜고 끈 것은 지금 하는 말부터 따른다
function autoTurned(on) {
  const M = T.make, p = $('#koHint');
  renderDock();
  if (on) openSynth();
  if (!M) return;
  if (M.kind === 'auto') { if (!on) makeEnglish(M.text); return; }   // 옮기는 중에 끄면 말하지 않고 고르게 한다
  if (T.st !== 'ko') return;
  if (p) p.replaceChildren(koHint(M));
  aheadKo(M, M.text);
}
