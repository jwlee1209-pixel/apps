// ───────────────────────── 자동 말하기: 우리말이 멈추면 고르지 않고 바로 영어로 말한다 ─────────────────────────
// 켜고 끄기(settings.koAuto, 처음 값은 끔): ‘우리말로 말하기’ 칸의 네모와 설정의 ‘우리말로 말하기’. 켜 두면 마이크 단추에 ‘자동’ 표가 붙는다
// 차례: 우리말로 말하기를 누름 → 글이 잠깐(AHEAD_MS) 그대로면 미리 옮겨 둠 → 말이 멈추면 그 영어로 바로 말함 → (웹 판) 저절로 상대 말 듣기
// 보고 고르는 단계가 없으므로: 덜 끝난 말이면 더 기다리고(20-mic.js 의 auto), 말이 안 되는 소리거나 그새 화면을 벗어났으면 소리 내지 않고 글로 보여 준다
// 말로 한 것만 바로 말한다. 글로 쓴 말은 늘 하던 대로 셋 가운데 고른다
// 인터넷이 없으면 이 기기 안에서 옮긴다(35-mt.js 의 ownSay). 정해 둔 문장과 견주어 어긋난 데가 없는 번역은 바로 말하고, 어긋나 보이면 까닭과 함께 보여 주고 고르게 한다(M.why)
const koAuto = () => store.settings.koAuto;
const AHEAD_MS = 450, AHEAD_LONG = 1200, AHEAD_MAX = 6;   // 미리 옮기기: 글이 이만큼 그대로면(덜 끝난 말이면 더 두고 보고), 한 번 말할 때 여섯 번까지
// 우리말을 영어로 바꿀 길이 없을 때 알릴 말. set 은 열 설정 칸(없으면 키 넣는 자리)
const noEnglish = () => (IN_CLAUDE ? { code: 'off', fatal: true, text: CL.sampleOff || '이 화면에서는 Claude에게 물을 수 없어요.' }
  : ownCan() && (netOff() || aiHas()) ? { code: 'off', fatal: true, set: 'off', text: netOff() ? '인터넷이 없어요. 인터넷이 될 때 설정의 ‘인터넷 없이 쓰기’에서 받아 두면, 인터넷이 없어도 우리말을 영어로 바꿔요.' : 'Claude에 닿지 않아요. 설정의 ‘인터넷 없이 쓰기’에서 받아 두면, 닿지 않을 때도 우리말을 영어로 바꿔요.' }
    : { code: 'off', fatal: true, text: AI.err || (netOff() ? '인터넷이 없어 우리말을 영어로 바꿀 수 없어요. ‘예시 문구’에서 골라 말하세요.' : '우리말을 영어로 바꾸려면 Claude 키를 넣거나, 설정의 ‘인터넷 없이 쓰기’에서 번역기를 받아 주세요.') });
const NET_BAD = ['net', 'slow', 'busy'];                  // 이런 까닭으로 Claude 가 안 되면 이 기기 안에서 옮겨 본다
// 이 기기 안에서 옮긴 것을 M(고르는 칸)에 넣을 꼴로. 아무것도 없으면 null
const ownBox = r => (r && r.opts.length ? { src: r.by, opts: r.opts, why: r.by === 'near' ? noEnglish().text : r.why, twin: !!r.twin } : null);
// 우리말 한마디 → 소리 낼 영어 { en, own 이 기기 안의 번역기로 옮긴 것인지, back 되옮긴 뜻, flip 묻는 말(하는 말)로 바꿔 볼 우리말 }. 늘 빠른 모델로 묻는다. 골라야 하는 말이면 { code: 'pick', box } 를 던진다
async function koToEn(ko, sig) {
  if (IN_CLAUDE && !CL.sampleReady) await Promise.race([CL.sampleWait, new Promise(r => setTimeout(r, 12000))]);
  const mine = async why => {
    if (!enHere() && mtOn() && !netOff()) return null;     // 간이 번역을 켰고 받아 둔 것이 없으면 아래로
    const r = IN_CLAUDE ? null : await ownSay(ko, () => !sig.aborted, true);
    if (sig.aborted) throw { code: 'cancelled', text: '' };
    if (!r) throw why && !netOff() ? why : noEnglish();
    if (r.by === 'near' || r.why) throw { code: 'pick', box: ownBox(r) };
    return { en: r.opts[0].en, own: r.by === 'own', back: r.opts[0].ko, flip: r.flip || '' };
  };
  if (!aiOn()) { const o = await mine(); if (o) return o; if (!mtOn()) throw noEnglish(); }
  let en = '';
  try { en = cleanEn(plainEn(aiOn() ? await ask(askNow(ko, ctxOf(null)), { tier: 'quick', max: 1200, signal: sig, first: enHere() ? FIRST_OWN : 0 }) : await mt(ko, 'ko', 'en', sig))); } catch (e) {
    if (IN_CLAUDE || !e || !NET_BAD.includes(e.code) || sig.aborted) throw e;
    const o = await mine(e);
    if (o) return o;
    throw e;
  }
  if (!en) throw { code: 'unsure', text: '무슨 말인지 분명하지 않아 소리 내지 않았어요. 글을 고치거나 다시 말해 주세요.' };
  return { en };
}
// 옮기는 일 하나 { key 견줄 글, p 영어, ctl 그만두기 }. 다 옮기면 구글 목소리도 미리 받아 둔다
function enJob(ko) {
  const ctl = new AbortController(), p = koToEn(ko, ctl.signal);
  p.then(o => { if (!ctl.signal.aborted) warmVoices([o]); }, () => { /* 쓰는 곳에서 알린다 */ });
  return { key: sameKo(ko), p, ctl };
}
// 말하는 동안(M 은 그 칸): 글이 바뀌면 옮기던 것을 버리고, 잠깐 그대로면 미리 옮긴다. 하루 양이 정해진 간이 번역으로는 미리 하지 않는다. 이 기기 안의 번역기는 켜져 있을 때만
// M.ahead 옮기려고 기다리거나 옮기고 있는 글, M.job 옮기는 일, M.asked 미리 물은 횟수
function aheadKo(M, t) {
  const k = sameKo(t);
  if (k && k === M.ahead && koAuto()) return;
  dropJob(M);
  if (!koAuto() || !(aiOn() || enHere() && KIT.en.st === 'ok') || !k || (M.asked || 0) >= AHEAD_MAX) return;
  M.ahead = k;
  M.timer = setTimeout(() => {
    if (T.make !== M || T.st !== 'ko') return;
    const job = M.job = enJob(t);
    M.ctl = job.ctl; M.asked = (M.asked || 0) + 1;
    job.p.catch(e => { if (M.job === job && !(e && e.code === 'unsure')) dropJob(M); });   // 미리 한 것이 안 됐으면 말이 끝난 뒤 다시 묻는다
  }, koOpen(t) ? AHEAD_LONG : AHEAD_MS);
}
function dropJob(M) { clearTimeout(M.timer); M.ahead = ''; if (M.job) { M.job.ctl.abort(); M.job = null; } }
// 말이 끝남: 영어로 옮겨 바로 말한다. 안 되면 하던 대로 글과 까닭을 보여 준다. shown 대화에 적을 우리말
async function sayNow(ko, shown = ko) {
  const was = T.make, ready = was && was.job && was.job.key === sameKo(ko) ? was.job : null;
  if (was) { clearTimeout(was.timer); if (!ready) stopMake(); }
  const job = ready || enJob(ko), M = T.make = { kind: 'auto', mic: true, back: !!(was && was.back), text: ko, en: '', opts: [], busy: true, err: null, src: '', ctl: job.ctl };
  renderSide();
  let o = null, err = null;
  try { o = await job.p; } catch (e) { err = e || {}; }
  if (T.make !== M || job.ctl.signal.aborted || err && err.code === 'cancelled') return;
  if (o && document.visibilityState === 'visible' && VIEW === 'talk') {
    T.pickAt = Date.now();                                 // 칸이 답 보기로 바뀌는 순간에 누른 손가락이 다른 답을 말하게 하지 않는다
    say(Object.assign({}, o, { ko: shown }));
    T.back = M.back;                                       // 상대 말을 듣다가 말했으면 듣던 대로 이어 듣는다
    return;
  }
  Object.assign(M, { kind: 'type', busy: false });
  if (err && err.code === 'pick') Object.assign(M, err.box); else if (err) { M.err = err.text ? err : { text: '영어로 바꾸지 못했어요. 다시 해 보세요.' }; noteKeyErr(err); } else M.opts = [{ tag: '', en: o.en, ko }];   // 그새 화면을 벗어났으면 돌아와서 눌러 말한다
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
