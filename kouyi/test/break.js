// 시험이 정말 잡아내는지: node test/break.js [고를 글자] — 코드를 한 군데씩 일부러 망가뜨리고, 그것을 맡은 시험이 실패하는지 본다
//  이 폴더는 건드리지 않는다. 임시 폴더에 복사해 거기서 고치고 빌드하고 돌린다(나란히 일본어와 docs 는 이어만 둔다)
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kouyi-break-')), at = path.join(tmp, 'kouyi'), only = process.argv[2] || '';
fs.cpSync(ROOT, at, { recursive: true, filter: f => !/[\\/](dist|out|__pycache__)$/.test(f) });
for (const d of ['nihongo', 'docs']) fs.symlinkSync(path.join(ROOT, '..', d), path.join(tmp, d));
const UNIT = 'unit.js', WEB = 'e2e.js', OWN = 'e2e-own.js';
// [무엇을 망가뜨리는지, 파일, 찾을 글, 바꿀 글, 시험 파일, 잡아낼 시험의 이름]
const BREAKS = [
  ['발음: 不 뒤의 넷째 성조를 보지 않기', 'src/core/04-pinyin.js', "x.p = t === '4' ? 'bu2' :", "x.p = false ? 'bu2' :", UNIT, '발음'],
  ['발음: T3·X光 의 글자를 그대로 두기', 'src/core/04-pinyin.js', "&& mode !== 'py' ? LETTER_KO[x.c] : x.c", "&& mode !== 'py' ? x.c : x.c", UNIT, '발음(한글)'],
  ['발음: 我还没 을 한 낱말로 묶기', 'src/core/04-pinyin.js', '!ME_WORD.test(w)', 'false', UNIT, '발음(한글)'],
  ['수: 三十六块五 를 36块5 로 두기', 'src/core/06-num.js', '.replace(PLUS_ZH, (m, a, u, b) => `${a}.${ZN[b]}${u}`)', '', UNIT, '수를 숫자로'],
  ['수: 两三天 을 23天 으로', 'src/core/06-num.js', '`${base + x * k}~${base + y * k}`', '`${x}${y}`', UNIT, '수를 숫자로'],
  ['수: 580一晚 을 5801晚 으로', 'src/core/06-num.js', "|| /\\d/.test(before) && /^[一两]$/.test(m) ", '', UNIT, '수를 숫자로'],
  ['수 칩: 打八折 을 ‘80% 할인’으로 옮겨도 알리지 않기', 'src/core/12-nums.js', 'bad: cut(c) || !c.v.every(', 'bad: !c.v.every(', UNIT, '수 칩: 번역의 수와'],
  ['수 칩: 번역의 수와 달라도 알리지 않기', 'src/core/12-nums.js', 'bad: cut(c) || !c.v.every(', 'bad: false && !c.v.every(', UNIT, '수 칩: 번역의 수와'],
  ['글 견주기: 33.8 과 338 을 같은 말로', 'src/core/05-text.js', ".replace(/(\\d)\\.(?=\\d)/g, '$1点').replace(/您/g", '.replace(/您/g', UNIT, '글 견주기'],
  ['흔한 말 사전: 물음과 말이 어긋나도 옮기기', 'src/core/34-phrase.js', 'const moodOk = (ask, ko, any) => ask === undefined ||', 'const moodOk = (ask, ko, any) => true ||', UNIT, '물음과 말이 어긋나면'],
  ['흔한 말 사전: 모르는 문장은 빼고 옮기기', 'src/core/34-phrase.js', 'if (!h) return null; hits.push', 'if (!h) continue; hits.push', UNIT, '아는 토막은 사전으로'],
  ['흔한 말 사전: 우리말이 없는 낱말을 중국어 그대로 내보내기', 'src/core/34-phrase.js', "if (v === null || !v && !may) bad = true; return v || '';", "return v || m[n] || '';", UNIT, '우리말에 중국어가 섞이지'],
  ['흔한 말 사전: ‘10분 뒤’를 ‘10분에’로', 'src/core/34-phrase.js', "v === '잠깐' || isSpan(v) ? v + ' 뒤에' : v + '에')", "v + '에')", UNIT, '하나씩 읽고 굳힌'],
  ['흔한 말 사전: ‘10시 20분 도착’을 ‘10시 20분 늦어집니다’로', 'src/core/36-hall.js', '$1[이] $2[만큼] 늦어집니다.', '$1[이] $2 늦어집니다.', UNIT, '하나씩 읽고 굳힌'],
  ['흔한 말 사전: 안내 방송을 빼기', 'src/core/34-phrase.js', '...HALL_PHRASES, ', '', UNIT, '하나씩 읽고 굳힌'],
  ['흔한 말 사전: 짧은 맞장구를 빼기', 'src/core/34-phrase.js', '[...SHORT_PHRASES, ...PHRASES', '[...PHRASES', UNIT, '하나씩 읽고 굳힌'],
  ['흔한 말 사전: 没有人，请坐 을 붙여 읽기', 'src/core/34-phrase.js', "how === 'many' || ", '', UNIT, '짧은 토막은 토막일 때만'],
  ['흔한 말 사전: 明天开门 을 ‘내일 문을 열어 주세요’로', 'src/core/34-phrase.js', "how === 'led' &&", 'false &&', UNIT, '짧은 토막은 토막일 때만'],
  ['땅 이름: 首尔仁川机场 을 소리대로', 'src/core/33-place.js', 'if (air) return air;', '', UNIT, '하나씩 읽고 굳힌'],
  ['땅 이름: 번역기가 빠뜨린 이름을 알리지 않기', 'src/core/33-place.js', "(lost.length ? ` (${lost.join(', ')})` : '')", "''", OWN, '키 없이: 앱 번역기가 초벌부터'],
  ['답 보기: 사전에 적힌 갈래를 쓰지 않기', 'src/core/30-bank.js', 'hit = said && said.kind && bankById(said.kind, sit) || bankHit(zh, sit)', 'hit = bankHit(zh, sit)', UNIT, '알맞은 갈래의 답이'],
  ['내 우리말: ‘어제부터’를 빠뜨려도 준비한 문장으로', 'src/core/39-say.js', 'function sameFacts(mine, got, near) {', 'function sameFacts(mine, got, near) {\n  return true;', UNIT, '때를 빠뜨리거나'],
  ['내 우리말: 묻는 말을 아닌 말로', 'src/core/39-say.js', 'const moodFits = (m, ko) => m < 0 ||', 'const moodFits = (m, ko) => true ||', UNIT, '묻는 말과 아닌 말이'],
  ['내 우리말: 어느 쪽인지 모르는 말을 하나만 내기', 'src/core/39-say.js', 'if (t) set.twin = ', 'if (false) set.twin = ', UNIT, '어느 쪽인지 모르면'],
  ['내 우리말: 하지 않은 낱말(방·표)을 끼워 넣기', 'src/core/39-say.js', 'const addsWord = (mine, got) =>', 'const addsWord = (mine, got) => false &&', UNIT, '하지 않은 낱말을'],
  ['내 우리말: ‘필요 없어요’를 끊기', 'src/core/39-say.js', '(?<![필중주담소수개동])요', '요', UNIT, '필요·담요의'],
  ['내 우리말: 비슷하기만 하면 아는 말로 보기', 'src/core/39-say.js', 'SAME_AT = 0.86', 'SAME_AT = 0.5', UNIT, '내 우리말을 중국어로'],
  ['내 우리말: 사흘을 수로 보지 않기', 'src/core/39-say.js', '(이틀|사흘|나흘|닷새|엿새|열흘|보름)', '(없는날)', UNIT, '내 우리말을 중국어로'],
  ['자동 말하기: ‘제가 어제’에서 끝난 말로 보기', 'src/core/58-korean.js', ' || /\\S\\s(?:어제|오늘|내일|모레|지금|아까|방금)$/.test(s)', '', UNIT, '덜 끝난 우리말'],
  ['앱 번역기의 반말: 이름씨(올해)도 높이기', 'src/core/02-ko.js', '[/((?<![이오피올북동남서손방유견침공한분화])해)/', '[/([가-힣]해)/', UNIT, '반말은 높임으로'],
  ['앱 번역기의 반말을 그대로 두기', 'src/core/02-ko.js', '  for (const [re, to] of KO_RAISE) s = s.replace(re, to);\n', '', UNIT, '반말은 높임으로'],
  ['앱 번역기가 지어낸 ‘오후 10시’를 그대로 두기', 'src/core/56-ears.js', "s = s.replace(/(?:오전|오후|", "s = s.replace(/(?:없음|", UNIT, '지어낸 오전·오후'],
  ['자동 말하기: 묻는 말인지 모르는 말도 바로 말하기', 'src/js/41-auto.js', "box.src === 'set' && !box.twin", "box.src === 'set'", OWN, '자동 말하기: 묻는 말인지'],
  ['귀 기울이기: 말 용어를 여행 자리에서도', 'src/core/56-ears.js', "(isHorse(id) ? EAR_HORSE : EAR_TRIP[s.id] || '')", 'EAR_HORSE', UNIT, '귀 기울일 말'],
  ['고치기 표: 여행 자리에서도 말 용어로', 'src/core/56-ears.js', '(isHorse(id) ? HEARD_HORSE : [...HEARD_LIFE, ...(HEARD_TRIP[sitOf(id).id] || [])])', 'HEARD_HORSE', UNIT, '고치기 표'],
  ['앱 번역기: 말 용어를 풀지 않기', 'src/core/56-ears.js', '...(isHorse(id) ? PLAIN_HORSE : [])', '...[]', UNIT, '앱 번역기에 넣는 글'],
  ['앱 번역기: 씨수말·교배료로 고치지 않기', 'src/core/56-ears.js', '(isHorse(id) ? KO_HORSE : KO_LIFE)', 'KO_LIFE', UNIT, '앱 번역기가 낸 우리말'],
  ['묻는 글: 내 예산을 말하지 말라는 것을 빼기', 'src/core/32-sits.js', "Never state ME's budget, limit or real interest, and never agree to buy. ", '', UNIT, '묻는 글: 자리마다'],
  ['묻는 글: 바로 소리 나는 말에 덧붙이지 말라는 것을 빼기', 'src/core/20-prompt.js', 'nothing left out, and nothing added,', 'nothing left out,', UNIT, '묻는 글: 상황'],
  ['저장 열쇠: 일본어 통역의 키 자리에 적기', 'src/js/30-ai.js', "'kouyi.key'", "'tsuyaku.key'", UNIT, '빌드한 파일'],
  ['화면: 수 칩을 그리지 않기', 'src/js/40-talk.js', '  if (!ns.length) return null;', '  return null;', WEB, '수 칩'],
  ['화면: 흔한 말도 Claude 에게 묻기', 'src/js/40-talk.js', 'if (!(set.ai && aiOn())) {', 'if (!aiOn()) {', WEB, '틀이 정해진 말은 Claude 에게 묻'],
  ['화면: 듣는 중 흔한 말도 묻기', 'src/js/42-flow.js', '  if (set) { it.ko = set.ko;', '  if (false) { it.ko = set.ko;', WEB, '흔한 말은 묻지 않고 바로 우리말'],
  ['화면: 상황 묶음을 눌러도 바뀌지 않게', 'src/js/40-talk.js', 'pickGroup = g => { shown = g; draw();', 'pickGroup = g => { draw();', WEB, '상황 고르기'],
  ['키: 다른 앱의 키를 묻지 않고 가져오기', 'src/js/30-ai.js', '  otherKey() {', '  get key() { return (this.otherKey() || {}).key || ""; }, set key(v) {},\n  otherKey() {', WEB, '다른 앱에 넣은 Claude 키'],
  ['인식기: 용어를 알려 주지 않기', 'src/js/24-own.js', 'words: o.words || []', 'words: []', OWN, '말 용어: 말과 관련된 자리에서만'],
  ['번역기: Claude 키가 있어도 켜기', 'src/js/22-kit.js', "KIT.ko.st === 'have' && !aiOn()", "KIT.ko.st === 'have'", OWN, 'Claude 키가 있을 때'],
  ['번역기: 땅 이름을 그대로 넣기', 'src/js/35-mt.js', 'placeOut(plainZh(clip(ss[i].zh, 400), sit))', '({ t: plainZh(clip(ss[i].zh, 400), sit), got: { town: [], air: [] } })', OWN, '키 없이: 앱 번역기가 초벌부터'],
  ['창고: 나란히 일본어가 받아 둔 조각을 읽지 않기', 'src/js/22-kit.js', "some(d => d.name === 'nihongo-asr')", "some(d => d.name === 'none')", OWN, '나란히 일본어가 받아 둔'],
  ['중국: Claude 가 거절해도 계속 묻기', 'src/js/30-ai.js', 'const aiAway = () => !!AI.key && Date.now() < AI.away;', 'const aiAway = () => false;', OWN, 'Claude 가 되지 않는 곳(403)'],
  ['중국: 구글에 닿지 않아도 우리말을 앱 인식기로 듣지 않기', 'src/js/20-mic.js', ' || Date.now() < MIC.koOwn', '', OWN, '우리말로 말하기: 브라우저 인식기가'],
  ['중국: 온라인 목소리로 들려주기', 'src/js/60-settings.js', 'speak(TRY, undefined, true)', 'speak(TRY)', OWN, '중국에 가기 전에'],
  ['마이크: 화면을 벗어나도 놓지 않기', 'src/js/24-own.js', "if (!away) { away = Date.now(); m.stop('away'); } return;", 'return;', OWN, '뒤에 열어 둔 통역 앱'],
  ['마이크: 다른 통역 앱에 알리지 않기', 'src/js/20-mic.js', "MIC_LINE.postMessage({ take: 'kouyi' }); ", '', OWN, '화면을 나눠 두 통역 앱'],
  ['마이크: 여는 중에 끊은 마이크를 기다리지 않기', 'src/js/20-mic.js', 'if (MIC.held.size && A2ENV.mobile', 'if (false && A2ENV.mobile', OWN, '막 누르고 곧바로'],
  ['마이크: 바쁜 인식기를 다시 켜 보지 않기', 'src/js/20-mic.js', '&& busy < 3)', '&& busy < 0)', OWN, '인식기가 아직 바쁘면'],
  ['마이크: 한 소리도 듣지 못해도 브라우저 인식기만 쓰기', 'src/js/20-mic.js', 'if (off || !r.still && !', 'if (off || !', OWN, '한 소리도 듣지 못하면'],
];
const run = (file, name) => { const r = spawnSync('node', [path.join('test', file), name], { cwd: at, encoding: 'utf8', env: { ...process.env, FAST: '1' } }), s = r.stdout + r.stderr; return { ok: r.status === 0, n: (s.match(/^  (?:ok|FAIL)/gm) || []).length, fail: (s.match(/^  FAIL.*/m) || [''])[0] }; };
const build = () => spawnSync('node', ['build.js'], { cwd: at, encoding: 'utf8' }).status === 0;
let miss = 0, count = 0;
const clean = new Set();
try {
  for (const [name, file, from, to, test, which] of BREAKS) {
    if (only && !name.includes(only)) continue;
    count++;
    const f = path.join(at, file), was = fs.readFileSync(f, 'utf8'), next = was.replace(from, () => to);
    if (next === was) { miss++; console.log('  ??   ', name, '- 바꿀 곳을 찾지 못함(코드가 바뀌었으면 이 표도 고칠 것)'); continue; }
    if (!clean.has(test + which)) { build(); const r = run(test, which); if (!r.ok || !r.n) { miss++; console.log('  ??   ', name, '- 망가뜨리기 전에도 통과하지 못함', r.n, r.fail.slice(0, 200)); continue; } clean.add(test + which); }
    fs.writeFileSync(f, next);
    const built = build(), r = built ? run(test, which) : { ok: false, fail: '빌드가 멈춤' };
    fs.writeFileSync(f, was);
    if (r.ok) miss++;
    console.log(r.ok ? '  놓침 ' : '  잡음 ', name, r.ok ? '' : '- ' + r.fail.replace(/^  FAIL /, '').slice(0, 110));
  }
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
console.log(miss ? `\n놓친 것 ${miss}개 / ${count}개` : `\n모두 잡아냄(${count}개)`);
process.exit(miss ? 1 : 0);
