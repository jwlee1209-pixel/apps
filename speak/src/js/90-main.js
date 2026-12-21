// ───────────────────────── 화면 이동·시작 ─────────────────────────
let VIEW = '', VIEW_ARG;
const VIEWS = { home: viewHome, lesson: renderLesson, day: viewDay, lab: viewLab, mine: viewMine, settings: viewSettings, follow: viewFollow, pat: viewPatterns, patd: viewPattern, quick: viewQuickHub,
  flu: viewFluHub, flur: viewFluRun, role: viewRoleHub, talk: viewTalk, mail: viewMail, goal: viewGoal, assess: viewAssessHub, assr: viewAssessRun };
function go(name, push = true, arg) {
  if (!VIEWS[name]) name = 'home';
  if (VIEW === 'lesson' && name !== 'lesson' && SS.ses) { addTime(); persistSes(); }
  VIEW = name; VIEW_ARG = arg;
  if (push) try { history.pushState({ s: name, a: arg }, ''); } catch (e) { /* 파일 판 등 */ }
  VIEWS[name](arg);
}
window.addEventListener('popstate', e => {
  const s = (e.state && e.state.s) || 'home';
  go(s === 'lesson' && !SS.ses ? 'home' : s, false, e.state && e.state.a);
});
// 다른 탭·앱으로 갔다 오면 시간 재기를 끊는다
document.addEventListener('visibilitychange', () => { if (document.hidden && VIEW === 'lesson') { addTime(); persistSes(); stopListen(); stopRecord(); } else SS.tick = Date.now(); });
// 지금 화면 다시 그리기(Claude 기능이 늦게 켜졌을 때 등). 듣거나 녹음하는 중이면 끝난 뒤에
let refreshT = 0;
function refreshView() {
  clearTimeout(refreshT);
  refreshT = setTimeout(() => {
    if (MIC.on || RECORD.on) { refreshView(); return; }
    if (VIEW === 'lesson') { if (SS.ses) renderLesson(); return; }
    if (VIEWS[VIEW]) VIEWS[VIEW](VIEW_ARG);
  }, 150);
}
applyTheme();
initTTS();
try { history.replaceState({ s: 'home' }, ''); } catch (e) { /* 무시 */ }
go('home', false);
initA2hs();
// claude.ai 아티팩트 안: 화면을 먼저 그리고, Claude 기능은 준비되는 대로 켠다
if (IN_CLAUDE) {
  const use = n => Promise.resolve().then(() => window.claude.use(n)).catch(() => null);
  use('tts').then(t => { CL.tts = t || null; CL.ttsReady = true; refreshView(); });
  use('dictation').then(d => { CL.dict = d || null; CL.dictReady = true; refreshView(); });
  use('permissions').then(p => { CL.perm = p || null; if (VIEW === 'settings') refreshView(); });
  use('downloads').then(x => { CL.dl = x || null; if (VIEW === 'settings') refreshView(); });
  // 내 문장 다듬기(핵심 패턴): 지금 ‘내 문장 만들기’ 단계면 단추를 보이게 다시 그린다
  use('sample').then(x => { CL.sample = typeof x === 'function' ? x : null; const st = VIEW === 'lesson' && SS.ses && SS.ses.steps[SS.ses.i], rs = st && SS.ses.res[SS.ses.i]; if (st && (st.t === 'pm' || (st.t === 'qa' && rs && rs.tries && rs.tries.length && !MIC.on && !PLAY.on))) refreshView(); });
  Promise.all([use('db'), use('user')]).then(([db, user]) => dbInit(db, user)).catch(() => { DB.state = 'off'; }).then(() => { if (VIEW !== 'lesson') refreshView(); });
}
// 시험·디버깅용
window.__speak = { get store() { return store; }, save, go, SS, scoreEl, CL, DB, engine, refreshView, mergeStore, coachOf, hardIds, startFollow, DAYS, FOCUS, CAT, parseMarkup, judge, judgeWord, sentOf, startDay, startFocus, startReview, startMine, nextStep, today, dueIds, speak, PLAY, MIC, GC, VOX,
  PATTERNS, patOf, patSent, judgePattern, startPatterns, startPatternToday, startPatternReview, patToday, duePatterns,
  QUESTIONS, QORDER, qOf, FILLERS, fillerOf, planQuick, startQuick, quickDays, quickSummary,
  SHADOW, shOf, startShadow, ROLES, roleOf, startRole, FLU_TOPICS, startFix, startBlock, kpiValues, KPIS, WEEKDAY, weekdayOf, addFix, coachPrompt,
  QUESTIONS, ruleErrors, asTask, assessRun, A2ENV, TOOL_IC };
if ('serviceWorker' in navigator && location.protocol === 'https:' && document.querySelector('link[rel="manifest"]')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
