// 시험이 정말 잡아내는지: node test/break.js [고를 글자] — 코드를 한 군데씩 일부러 망가뜨리고, 그것을 맡은 시험이 실패하는지 본다
//  이 폴더는 건드리지 않는다. 임시 폴더에 복사해 거기서 고치고 빌드하고 돌린다(나란히 일본어와 docs 는 이어만 둔다)
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tsuyaku-break-')), at = path.join(tmp, 'tsuyaku'), only = process.argv[2] || '';
fs.cpSync(ROOT, at, { recursive: true, filter: f => !/[\\/](dist|out|__pycache__)$/.test(f) });
for (const d of ['nihongo', 'docs']) fs.symlinkSync(path.join(ROOT, '..', d), path.join(tmp, d));
const UNIT = 'unit.js', WEB = 'e2e.js', OWN = 'e2e-own.js';
// [무엇을 망가뜨리는지, 파일, 찾을 글, 바꿀 글, 시험 파일, 잡아낼 시험의 이름]
const BREAKS = [
  ['한글 발음: 조사 お 를 앞말에 붙여 읽기', 'src/core/05-text.js', "'+お')", "'お')", UNIT, '한글 발음'],
  ['수: 三十三秒八 을 33초로', 'src/core/12-nums.js', '`${a}.${KNUM[b]}${u}`', 'm', UNIT, '수를 숫자로'],
  ['수: 二、三分 을 23분으로', 'src/core/12-nums.js', 'return `${f(x)}〜${f(y)}`;', 'return `${x}${y}`;', UNIT, '수를 숫자로'],
  ['수: 二十分から 를 한자 그대로', 'src/core/12-nums.js', 'numJa([...TRIP_NUM, ...MIN_JA].reduce(', 'numJa([].reduce(', UNIT, '수를 숫자로'],
  ['흔한 말 사전: いたしました 를 모르기', 'src/core/34-phrase.js', "[/いたしま(?=す|し|せん)/g, 'しま'], ", '', UNIT, '존댓말의 꼴'],
  ['흔한 말 사전: 2〜3分 을 23분으로', 'src/core/34-phrase.js', ".replace(/(?<=[\\d万])[〜～~](?=\\d)/g, '至')", '', UNIT, '자주 듣는 말'],
  ['수 칩: 억·만을 세지 않기', 'src/core/12-nums.js', "[['兆', 1e12], ['億', 1e8], ['万', 1e4]]", '[]', UNIT, '수 칩: 번역의 수와'],
  ['수 칩: 번역의 수와 달라도 알리지 않기', 'src/core/12-nums.js', 'bad: !c.v.every(', 'bad: false && !c.v.every(', UNIT, '수 칩: 번역의 수와'],
  ['흔한 말 사전: 모르는 문장은 빼고 옮기기', 'src/core/34-phrase.js', 'if (!h) return null; hits.push', 'if (!h) continue; hits.push', UNIT, '한 문장이라도 모르면'],
  ['흔한 말 사전: 뜻이 갈리는 말의 표시를 잃기', 'src/core/34-phrase.js', 'soft: hits.some(h => h.soft)', 'soft: false', UNIT, '結構です·大丈夫です 는 뜻이 갈리니'],
  ['흔한 말 사전: 모르는 낱말을 일본어 그대로 내보내기', 'src/core/34-phrase.js', 'if (v === null || !v && !may) bad = true; return v || \'\';', 'return v || m[n] || \'\';', UNIT, '우리말에 넣는 낱말'],
  ['흔한 말 사전: 가나로 적힌 말을 한자로 고치지 않기', 'src/core/34-phrase.js', "KANA_KEY.reduce((t, [re, to]) => t.replace(re, to), String(ja || ''))", "String(ja || '')", UNIT, '가나로 적힌 말'],
  ['흔한 말 사전: 짜 맞춘 말을 Claude 가 있어도 쓰기', 'src/core/34-phrase.js', "if (word) return { ko: word, kind: '', ai: false, soft: true, made: true };", "if (word) return { ko: word, kind: '', ai: false, soft: false, made: true };", UNIT, '여행 자리에서 듣는 말'],
  ['낱말 차례대로: 무엇을 하는지 보지 않기(모자를 집어 주세요)', 'src/core/38-word.js', 'const xs = senseIndex.get(d) || [];', 'const xs = [];', UNIT, '낱말 차례대로 옮기기'],
  ['낱말 차례대로: 모르는 낱말이 있어도 옮기기', 'src/core/38-word.js', '      if (!ko) continue;', "      if (!ko && np.length > 3) continue;", UNIT, '낱말 차례대로 옮기기'],
  ['땅 이름: 번역기가 빠뜨린 이름을 알리지 않기', 'src/core/33-place.js', "(lost.length ? ` (${lost.join(', ')})` : '')", "''", UNIT, '땅 이름'],
  ['여행의 답 보기: 여행의 은행을 보지 않기', 'src/core/30-bank.js', 'sit && !isHorse(sit) ? TRIP_BANK : []', '[]', UNIT, '여행의 답 보기'],
  ['귀 기울이기: 말 용어를 여행 자리에서도', 'src/core/56-ears.js', "...(isHorse(id) ? EAR_HORSE.split(',') : [])", "...EAR_HORSE.split(',')", UNIT, '귀 기울일 말'],
  ['고치기 표: 여행 자리에서도 말 용어로', 'src/core/56-ears.js', '(isHorse(id) ? HEARD_HORSE : [...HEARD_LIFE, ...(HEARD_TRIP[id] || [])])', 'HEARD_HORSE', UNIT, '고치기 표'],
  ['앱 번역기: 말 용어를 풀지 않기', 'src/core/56-ears.js', '(isHorse(id) ? PLAIN_HORSE : [', '(isHorse(id) ? [] : [', UNIT, '앱 번역기에 넣는 글'],
  ['앱 번역기: 아버지·어머니를 부마·모마로 고치지 않기', 'src/core/56-ears.js', '(isHorse(id) ? [...KO_HORSE, ...KO_JOIN]', '(isHorse(id) ? []', UNIT, '앱 번역기가 낸 우리말'],
  ['묻는 글: 내 예산을 말하지 말라는 것을 빼기', 'src/core/32-sits.js', "Never state ME's budget or bidding limit, even if NOTES or ABOUT ME give one, and never let a reply commit ME to a price. ", '', UNIT, '묻는 글'],
  ['저장 열쇠: 영어 통역의 키 자리에 적기', 'src/js/30-ai.js', "'tsuyaku.key'", "'talk.key'", UNIT, '빌드한 파일'],
  ['창고: 토막 크기를 다르게', 'src/js/22-kit.js', 'PIECE = 8388608', 'PIECE = 4194304', UNIT, '함께 쓰는 창고'],
  ['화면: 수 칩을 그리지 않기', 'src/js/40-talk.js', '  if (!ns.length) return null;', '  return null;', WEB, '수 칩'],
  ['화면: 흔한 말도 Claude 에게 묻기', 'src/js/40-talk.js', 'if (!(set.ai && aiOn())) {', 'if (!aiOn()) {', WEB, '틀이 정해진 말은 Claude 에게 묻지 않고'],
  ['화면: 뜻이 갈리는 말을 사전으로 옮기기', 'src/js/40-talk.js', 'return h && !(h.soft && aiOn()) ? h : null;', 'return h;', WEB, '답이 사람마다 다른 물음'],
  ['화면: 듣는 중 흔한 말도 묻기', 'src/js/42-flow.js', '  if (set) { it.ko = set.ko;', '  if (false) { it.ko = set.ko;', WEB, '흔한 말은 묻지 않고 바로 우리말이 붙고'],
  ['화면: 짜 맞춘 말에 틀릴 수 있다고 알리지 않기', 'src/core/34-phrase.js', "if (word) return { ko: word, kind: '', ai: false, soft: true, made: true };", "if (word) return { ko: word, kind: '', ai: false, soft: true };", WEB, '여행 자리(키 없이)'],
  ['화면: 급할 때 거는 번호를 누를 수 없게', 'src/js/44-side.js', '...withTels(sit.note, sit.tel)', 'sit.note', WEB, '여행의 알림'],
  ['화면: 상황 묶음을 눌러도 바뀌지 않게', 'src/js/40-talk.js', 'pickGroup = g => { shown = g; draw();', 'pickGroup = g => { draw();', WEB, '상황 고르기'],
  ['목소리: 말 용어를 한자 그대로 보내기', 'src/js/10-voice.js', 'text = sayText(ja)', 'text = ja', WEB, '한글 발음: 답 보기'],
  ['키: 다른 앱의 키를 묻지 않고 가져오기', 'src/js/30-ai.js', '  otherKey() {', '  get key() { return (this.otherKey() || {}).key || ""; }, set key(v) {},\n  otherKey() {', WEB, '다른 앱에 넣은 Claude 키'],
  ['인식기: 용어를 알려 주지 않기', 'src/js/24-own.js', 'words: o.words || []', 'words: []', OWN, '말 용어: 말과 관련된 자리에서만'],
  ['번역기: Claude 키가 있어도 켜기', 'src/js/22-kit.js', "KIT.ko.st === 'have' && !aiOn()", "KIT.ko.st === 'have'", OWN, 'Claude 키가 있을 때'],
  ['번역기: 땅 이름을 그대로 넣기', 'src/js/35-mt.js', 'placeOut(plainJa(clip(ss[i], 400), sit))', '({ t: plainJa(clip(ss[i], 400), sit), got: { town: [], air: [], line: [], train: [] } })', OWN, '키 없이: 앱 번역기가 초벌부터'],
  ['끝말: 듣기를 끊으면 버리기', 'src/js/24-own.js', "if (opened && K.w && (", "if (code !== 'aborted' && opened && K.w && (", OWN, '듣다가 한마디 단추를 누르면'],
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
