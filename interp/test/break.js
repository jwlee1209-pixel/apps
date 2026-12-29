// 시험이 정말 잡아내는지: node test/break.js [고를 글자] — 코드를 한 군데씩 일부러 망가뜨리고, 그것을 맡은 시험이 실패하는지 본다
//  이 폴더는 건드리지 않는다. 임시 폴더에 복사해 거기서 고치고 빌드하고 돌린다(함께 쓰는 나란히 일본어·중국어 통역·영어 통역과 docs 는 이어만 둔다)
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'interp-break-')), at = path.join(tmp, 'interp'), only = process.argv[2] || '';
fs.cpSync(ROOT, at, { recursive: true, filter: f => !/[\\/](dist|out|__pycache__)$/.test(f) });
for (const d of ['nihongo', 'kouyi', 'talk', 'docs']) fs.symlinkSync(path.join(ROOT, '..', d), path.join(tmp, d));
const UNIT = 'unit.js', WEB = 'e2e.js', OWN = 'e2e-own.js';
// [무엇을 망가뜨리는지, 파일, 찾을 글, 바꿀 글, 시험 파일, 잡아낼 시험의 이름, 화면 시험이면 돌릴 말(없으면 de)]
const BREAKS = [
  ['수(독일어): 반(halb) 7시를 7시 30분으로', 'src/lang/de/06-num.js', 'clockKo(upH(h, 1), 30, DAY_DE(p))', 'clockKo(+h, 30, DAY_DE(p))', UNIT, '수를 숫자로'],
  ['수 칩: 번역의 수와 달라도 알리지 않기', 'src/core/03-nums.js', 'bad: !c.v.every(', 'bad: false && !c.v.every(', UNIT, '수 칩: 번역의 수와'],
  ['수 칩: ‘1천8백’을 읽지 못하게', 'src/core/03-nums.js', "(+m[1] || 0) * 1e4 + (+m[2] || 0) * 1000 + m[3] * 100", '0', UNIT, '수 칩: 번역의 수와'],
  ['흔한 말 사전: 모르는 문장은 빼고 옮기기', 'src/core/34-phrase.js', 'if (!h) return null; hits.push', 'if (!h) continue; hits.push', WEB, '흔한 말 사전에 없는 말은 통째로'],
  ['흔한 말 사전: hasta las 10 의 ‘까지’를 잃기', 'src/core/34-phrase.js', '(lead && LIMIT.test(lead) ? lead : \'\')', "''", UNIT, '흔한 말 사전'],
  ['흔한 말 사전: 쉼표로 이은 말을 나누지 않기', 'src/core/34-phrase.js', '  if (cuts.length > 3) return null;', '  return null;', UNIT, '일하는 사람의 말·안내 방송도'],
  ['흔한 말 사전: 쉼표 뒤의 모르는 말을 버리기', 'src/core/34-phrase.js', 'y = x && phraseOf(b, sit); if (!y) continue;', 'y = x && (phraseOf(b, sit) || x); if (!y) continue;', UNIT, '쉼표로 이은 말 가운데'],
  ['흔한 말 사전: 부르는 말(승객 여러분)을 떼지 않기', 'src/core/34-phrase.js', '  for (const [re, ko] of LANG_LEAD) {', '  for (const [re, ko] of []) {', UNIT, '흔한 말 사전'],
  ['흔한 말 사전: 물음과 말을 가리지 않기', 'src/core/34-phrase.js', 'pool.find(x => ask === undefined || x.q === ask) || (sure && ask ? null : pool.find(x => !x.q || !sure))', 'pool[0]', UNIT, '흔한 말 사전'],
  ['흔한 말 사전(독일어): Ja. 한 마디를 잃기', 'src/lang/de/33-key.js', "squash(t) || squash(bareFo(s).replace(/ß/g, 'ss'))", 'squash(t)', UNIT, '일하는 사람의 말·안내 방송도'],
  ['답 보기: 사전에 적힌 갈래를 쓰지 않기', 'src/core/30-bank.js', 'hit = said && said.kind && bankById(said.kind, sit) || bankHit(fo, sit, en)', 'hit = bankHit(fo, sit, en)', UNIT, '답 보기: 흔한 말 사전에 적힌 갈래'],
  ['내 우리말: 때를 빠뜨려도 준비한 문장으로', 'src/core/39-say.js', 'function sameFacts(mine, got, near) {', 'function sameFacts(mine, got, near) {\n  return true;', UNIT, '하지 않은 낱말을 끼우거나'],
  ['내 우리말: 묻는 말을 아닌 말로', 'src/core/39-say.js', 'const moodFits = (m, ko) => m < 0 ||', 'const moodFits = (m, ko) => true ||', UNIT, '하지 않은 낱말을 끼우거나'],
  ['내 우리말: 비슷하기만 하면 아는 말로 보기', 'src/core/39-say.js', 'SAME_AT = 0.86', 'SAME_AT = 0.5', UNIT, '내 우리말을 외국어로'],
  ['내 우리말: 하지 않은 낱말을 끼워 넣기', 'src/core/39-say.js', 'const addsWord = (mine, got) => ', 'const addsWord = (mine, got) => false && ', UNIT, '하지 않은 낱말을 끼우거나'],
  ['내 우리말(번역기): 돈을 숫자로 바꿔 넣지 않기', 'src/core/56-ears.js', 'PRE_KO.reduce((t, [re, to]) => t.replace(re, to), CASH_KO(squash(ko)))', 'PRE_KO.reduce((t, [re, to]) => t.replace(re, to), squash(ko))', UNIT, '내 우리말을 번역기에 넣기 전에'],
  ['내 우리말(번역기): 이음말에서 나누지 않기', 'koen.js', 'return { sayLine, ', 'clauseKo = () => null;\nreturn { sayLine, ', OWN, '우리말 → 외국어(키 없음)'],
  ['내 우리말(번역기): 어긋난 까닭을 보이지 않기', 'src/js/40-talk.js', "why: r.why || '', flip", "why: '', flip", OWN, '우리말 → 외국어(키 없음)'],
  ['내 우리말(번역기): 경마 말을 그대로 넣기(sire · dam)', 'src/core/56-ears.js', "[/\\bfather racehorse\\b|\\bsire\\b/gi, 'father'],", '', UNIT, '가운데 영어를 고치는 표'],
  ['자동 말하기: ‘제가 어제’에서 끝난 말로 보기', 'src/core/58-korean.js', ' || /\\S\\s(?:어제|오늘|내일|모레|지금|아까|방금)$/.test(s)', '', UNIT, '덜 끝난 우리말'],
  ['앱 번역기의 반말을 그대로 두기', 'src/core/02-ko.js', '  for (const [re, to] of KO_RAISE) s = s.replace(re, to);\n', '', UNIT, '앱 번역기가 낸 우리말'],
  ['한글 발음(독일어): 낱말 표를 빼기', 'src/core/09-hangul.js', 'r = hasHangul(READ_X[k]) ? READ_X[k] : READ_X[k] ||', 'r = false ? READ_X[k] :', UNIT, '한글 발음: 자주'],
  ['불어: 물음표 앞의 붙은 칸을 빼기', 'src/lang/fr/00-lang.js', ": '\\u00a0' + p))", ": ' ' + p))", UNIT, '글 다듬기'],
  ['인도네시아어: 한 묶음 안의 쉼에서 끊지 않기', 'src/core/54-pieces.js', 'if (at - last >= CALM[o] + 0.2) take(', 'if (false) take(', UNIT, '글조각'],
  ['인도네시아어: 끝 부호를 붙이지 않기', 'src/core/05-text.js', "y += isAsk(y) || askBook(y) ? '?' : '.'", "y += ''", UNIT, '글 다듬기'],
  ['귀 기울이기: 말 용어를 여행 자리에서도', 'src/core/56-ears.js', '...(isHorse(id) ? EAR_HORSE.split(', '...(true ? EAR_HORSE.split(', UNIT, '귀 기울일 말'],
  ['고치기 표: 여행 자리에서도 말 용어로', 'src/core/56-ears.js', '...(isHorse(id) ? RULES.heardHorse : [])', '...RULES.heardHorse', UNIT, '귀 기울일 말'],
  ['묻는 글: 바로 소리 나는 말에 덧붙이지 말라는 것을 빼기', 'src/core/20-prompt.js', 'nothing left out, and nothing added,', 'nothing left out,', UNIT, '묻는 글: 상황'],
  ['묻는 글: 경매에서 값을 대신 정하지 말라는 것을 빼기', 'src/core/32-sits.js', "tip: 'Never bid or agree to a price for ME; offer to ask for details.'", "tip: ''", WEB, '경매장에서 묻는 글'],
  ['저장 열쇠: 영어 통역의 키 자리에 적기', 'src/js/30-ai.js', "LANG.dir + '.key'", "'talk.key'", WEB, '키 넣기'],
  ['키: 다른 앱의 키를 묻지 않고 가져오기', 'src/js/30-ai.js', '  otherKey() {', '  get key() { return (this.otherKey() || {}).key || ""; }, set key(v) {},\n  otherKey() {', WEB, '다른 앱에 넣은 Claude 키'],
  ['화면: 수 칩을 그리지 않기', 'src/js/40-talk.js', '  if (!ns.length) return null;', '  return null;', WEB, '수 칩: 들린'],
  ['화면: 흔한 말도 Claude 에게 묻기', 'src/js/40-talk.js', '    if (!(set.ai && aiOn())) {', '    if (!aiOn()) {', WEB, '틀이 정해진 말은 Claude 에게 묻'],
  ['화면: 한글 발음을 끄지 못하게', 'src/js/40-talk.js', '(store.settings.read && x.fo ?', '(x.fo ?', WEB, '한글 발음'],
  ['화면: 상황 묶음을 눌러도 바뀌지 않게', 'src/js/40-talk.js', 'pickGroup = g => { shown = g; draw();', 'pickGroup = g => { draw();', WEB, '상황 고르기'],
  ['인식기: 용어를 알려 주지 않기', 'src/js/24-own.js', 'words: o.words || []', 'words: []', OWN, '말 용어: 말과 관련된 자리에서만'],
  ['번역기: Claude 키가 있어도 켜기', 'src/js/22-kit.js', "KIT.ko.st === 'have' && !aiOn()", "KIT.ko.st === 'have'", OWN, 'Claude 키가 있을 때'],
  ['번역기: 켤 자리를 비우지 않기', 'src/js/22-kit.js', 'function kitRoom(k) {', 'function kitRoom(k) {\n  return;', OWN, '기억 자리: 휴대폰에서는'],
  ['창고: 다른 앱이 받아 둔 조각을 읽지 않기', 'src/js/22-kit.js', "const OLD_KDB = ['kouyi-asr', 'nihongo-asr'];", 'const OLD_KDB = [];', OWN, '중국어 통역이나 나란히 일본어가 받아 둔'],
  ['Claude 가 거절해도 계속 묻기', 'src/js/30-ai.js', 'const aiAway = () => !!AI.key && Date.now() < AI.away;', 'const aiAway = () => false;', OWN, 'Claude 가 되지 않는 곳(403)'],
  ['구글에 닿지 않아도 우리말을 앱 인식기로 듣지 않기', 'src/js/20-mic.js', ' || Date.now() < MIC.koOwn', '', OWN, '우리말로 말하기: 브라우저 인식기가'],
  ['자동 말하기: 되옮겨 어긋난 말도 바로 말하기', 'src/js/41-auto.js', "box.src === 'own') && !box.why)", "box.src === 'own'))", OWN, '자동 말하기(키 없음)'],
  ['마이크: 화면을 벗어나도 놓지 않기', 'src/js/24-own.js', "if (!away) { away = Date.now(); m.stop('away'); } return;", 'return;', OWN, '뒤에 열어 둔 통역 앱'],
  ['마이크: 다른 통역 앱에 알리지 않기', 'src/js/20-mic.js', "MIC_LINE.postMessage({ take: LANG.dir }); ", '', OWN, '화면을 나눠 두 통역 앱'],
  ['마이크: 여는 중에 끊은 마이크를 기다리지 않기', 'src/js/20-mic.js', 'if (MIC.held.size && A2ENV.mobile', 'if (false && A2ENV.mobile', OWN, '막 누르고 곧바로'],
  ['마이크: 바쁜 인식기를 다시 켜 보지 않기', 'src/js/20-mic.js', '&& busy < 3)', '&& busy < 0)', OWN, '인식기가 아직 바쁘면'],
  ['마이크: 한 소리도 듣지 못해도 브라우저 인식기만 쓰기', 'src/js/20-mic.js', 'KO_TURN.includes(r.err) || r.still) && myReady()', 'KO_TURN.includes(r.err)) && myReady()', OWN, '한 소리도 듣지 못하면'],
  ['듣기: 말이 안 되는 소리를 답할 말로 보기', 'src/core/40-conv.js', 'xs = ok.length ? ok : all', 'xs = all', UNIT, '알아듣지 못한 소리'],
  ['듣기: 말이 안 되는 소리의 물음표를 버리기', 'src/core/10-parse.js', 'x.none = true; ', '', UNIT, '말이 되지 않는 토막'],
  ['키: 확인하지 않고 쓰기', 'src/js/30-ai.js', 'try { await checkAiKey(k); } catch', 'try { /* 확인 안 함 */ } catch', WEB, '첫 화면에서 한 번 누르면'],
];
const run = (file, name, lang) => { const r = spawnSync('node', [path.join('test', file), ...(file === UNIT ? [name] : [lang || 'de', name])], { cwd: at, encoding: 'utf8', env: { ...process.env, FAST: '1', DIST: '' } }), s = r.stdout + r.stderr; return { ok: r.status === 0, n: (s.match(/^  (?:ok|FAIL)/gm) || []).length, fail: (s.match(/^  FAIL.*/m) || [''])[0] }; };
const build = lang => spawnSync('node', ['build.js', '--only', lang || 'de'], { cwd: at, encoding: 'utf8' }).status === 0;
let miss = 0, count = 0;
const clean = new Set();
try {
  for (const [name, file, from, to, test, which, lang] of BREAKS) {
    if (only && !name.includes(only)) continue;
    count++;
    const f = path.join(at, file), was = fs.readFileSync(f, 'utf8'), next = was.replace(from, () => to);
    if (next === was) { miss++; console.log('  ??   ', name, '- 바꿀 곳을 찾지 못함(코드가 바뀌었으면 이 표도 고칠 것)'); continue; }
    if (!clean.has(test + which)) { if (test !== UNIT) build(lang); const r = run(test, which, lang); if (!r.ok || !r.n) { miss++; console.log('  ??   ', name, '- 망가뜨리기 전에도 통과하지 못함', r.n, r.fail.slice(0, 200)); continue; } clean.add(test + which); }
    fs.writeFileSync(f, next);
    const built = test === UNIT || build(lang), r = built ? run(test, which, lang) : { ok: false, fail: '빌드가 멈춤' };
    fs.writeFileSync(f, was);
    if (r.ok) miss++;
    console.log(r.ok ? '  놓침 ' : '  잡음 ', name, r.ok ? '' : '- ' + r.fail.replace(/^  FAIL /, '').slice(0, 110));
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(miss ? `\n${count}군데 가운데 ${miss}군데를 잡지 못함` : `\n${count}군데 모두 잡음`);
process.exit(miss ? 1 : 0);
