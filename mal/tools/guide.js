// Mal 설명서(Word) 만들기: node tools/guide.js [버전]          → dist/Mal_설명서_v버전.docx
//                          node tools/guide.js [버전] --check  → 설명서 속 프로그램을 모두 실제로 돌려 결과를 맞춰 본다
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const args = process.argv.slice(2);
const VER = args.find(a => !a.startsWith('--')) || pkg.appVersion;
const CHECK = args.includes('--check');
const DOCS = JSON.parse(execFileSync('python3', [path.join(ROOT, 'tools', 'docs.py')], { encoding: 'utf8', maxBuffer: 1 << 26 }));
const URL_WEB = 'https://jwlee1209-pixel.github.io/apps/mal/';

// ── 내용 블록
const B = [];
const H1 = t => B.push({ k: 'h1', t });
const H2 = t => B.push({ k: 'h2', t });
const H3 = t => B.push({ k: 'h3', t });
const P = t => B.push({ k: 'p', t });
const UL = items => B.push({ k: 'ul', items });
const OL = items => B.push({ k: 'ol', items });
const NOTE = (t, kind = 'info') => B.push({ k: 'note', t, kind });
const CODE = (src, opt = {}) => B.push({ k: 'code', src: src.replace(/^\n/, '').replace(/\n\s*$/, ''), run: opt.run === undefined ? true : opt.run, prelude: opt.prelude || '', inputs: opt.inputs });
const OUT = text => { const c = B[B.length - 1]; if (c && c.k === 'code') c.expect = text.replace(/^\n/, '').replace(/\n\s*$/, ''); B.push({ k: 'out', t: text.replace(/^\n/, '').replace(/\n\s*$/, '') }); };
const TABLE = (head, rows, widths) => B.push({ k: 'table', head, rows, widths });
const BREAK = () => B.push({ k: 'break' });
const HORSES = 'horses = read "horses.csv"\n';

// ═══ 1. Mal 은
H1('1. Mal 은 무엇인가요');
P('Mal(말)은 영어 낱말 몇 개로 프로그램을 쓰는 쉬운 프로그래밍 언어입니다. 이름의 ‘말’은 우리가 하는 말(언어)이면서 달리는 말(馬)이기도 합니다.');
P('Mal 로 쓴 프로그램은 실행할 때 파이썬 코드로 바뀌어 돌아갑니다. 그래서 문법은 쉽지만 파이썬이 할 수 있는 일 — 표 분석, 그림, 머신러닝, 파일 다루기, 인터넷, AI — 을 거의 그대로 할 수 있습니다.');
CODE(`
score = 87
if score >= 90
  show "great"
else
  show "ok"
end
repeat i = 1 to 5
  show i * 2
end
horses = read "horses.csv"
horses | where 체중 > 500 | sort 체중 | select 마명, 체중 | show
`);
H2('1.1 무엇이 쉬운가요');
UL([
  '블록은 `end` 로 닫습니다. 들여쓰기가 조금 틀려도 뜻이 바뀌지 않습니다.',
  '키워드는 영어(`if`·`repeat`·`show`), 변수와 표의 열 이름은 한글 그대로 씁니다.',
  '오류는 한국어로, 몇 번째 줄인지와 고칠 방법까지 알려 줍니다. 편집기는 틀린 곳에 빨간 펜으로 표시합니다.',
  '엑셀·CSV 표를 흐름 기호 `|` 로 이어 고르고, 정렬하고, 요약합니다.',
  '실수를 너그럽게 받습니다: 조건 안의 `=` 는 비교로, `"나이: " + 3` 은 이어 붙이기로, `round(2.5)` 는 3(사사오입)으로.',
  '파이썬 라이브러리를 `use` 한 줄로 불러 씁니다. 바뀐 파이썬 코드도 언제든 볼 수 있어 파이썬 공부로 이어집니다.',
]);
H2('1.2 세 가지 실행 방법');
TABLE(['방법', '필요한 것', '알맞은 때'], [
  ['브라우저 편집기 (웹 주소)', '크롬·엣지·웨일과 인터넷', '설치 없이 바로. 휴대폰에서도'],
  ['파일 하나 판 (Mal_v' + VER + '.html)', '크롬·엣지에서 두 번 누르기(인터넷)', '주소 없이 파일로 갖고 다닐 때'],
  ['PC 판 (mal.py)', '파이썬 3.10 이상', '회사 PC 의 파일을 많이 다루는 자동화, 큰 자료'],
], [3000, 3100, 3312]);
NOTE('브라우저 판은 파이썬 엔진(Pyodide)을 인터넷에서 받아 그 기기 안에서 돌립니다. 프로그램과 파일은 그 브라우저 안에만 있고 어디로도 보내지 않습니다. AI 를 쓸 때만 묻는 글(과 고른 자료)을 Claude 에 보냅니다.');

// ═══ 2. 시작하기
H1('2. 시작하기');
H2('2.1 브라우저 편집기');
P('주소 ' + URL_WEB + ' 를 크롬이나 엣지로 엽니다. 처음에는 파이썬 엔진을 받느라 1분쯤 걸릴 수 있고, 다음부터는 금방 열립니다. 주소창 오른쪽의 ‘앱 설치’를 누르면 바탕화면 앱처럼 따로 열립니다.');
TABLE(['자리', '하는 일'], [
  ['왼쪽 공책', '프로그램을 쓰는 곳. 줄 번호·색칠·자동 들여쓰기. 블록 줄에서 Enter 를 치면 `end` 가 저절로 들어감'],
  ['실행 (Ctrl+Enter) · 멈춤', '프로그램 실행. 끝나지 않으면 멈춤'],
  ['결과', '글·표·그림·저장한 파일·물음(ask)·오류. 오류의 ‘몇 번째 줄’을 누르면 그 줄로 감'],
  ['파일', '프로그램이 읽고 쓰는 작업 폴더. 올리기·받기·지우기·내 컴퓨터 폴더 연결'],
  ['파이썬', '지금 프로그램이 바뀐 파이썬 코드'],
  ['도움말', '함수 사전과 찾기. 공책에서 낱말에 커서를 두고 F1'],
  ['AI 도우미', '하고 싶은 일을 말로 쓰면 Claude 가 Mal 프로그램을 만들어 줌(API 열쇠 필요)'],
  ['프로그램 이름 단추', '내 프로그램 목록, 새로 만들기, 이름 바꾸기, .mal 파일로 내려받기·열기, .py 로 내려받기, 지우기'],
  ['예제 · ⚙ 설정', '예제 8개 / AI 열쇠·모델, 글자 크기, 밝게·어둡게, 엔진 다시 시작'],
], [2700, 6712]);
NOTE('프로그램은 쓰는 대로 그 브라우저에 저장됩니다. 다른 컴퓨터로 옮길 때는 ‘.mal 파일로 내려받기’(Ctrl+S)와 ‘.mal 파일 열기’를 쓰세요.');
H2('2.2 PC 에서 (mal.py)');
OL([
  '파이썬 3.10 이상을 설치합니다(python.org). 설치 첫 화면에서 ‘Add python.exe to PATH’ 를 꼭 체크합니다.',
  'Mal_v' + VER + '_PC.zip 을 풀고 ‘라이브러리_설치.bat’ 을 두 번 눌러 pandas·openpyxl·matplotlib·scikit-learn 을 설치합니다.',
  '.mal 파일을 ‘mal.bat’ 위로 끌어다 놓으면 실행됩니다. ‘mal.bat’ 을 그냥 두 번 누르면 한 줄씩 쳐 보는 대화형이 열립니다(끝내기: quit).',
]);
TABLE(['명령 창에서', '하는 일'], [
  ['python mal.py 프로그램.mal', '실행. 파일 경로는 프로그램이 있는 폴더를 기준으로 함'],
  ['python mal.py 프로그램.mal 값1 값2', '값을 넘겨 실행(프로그램 안에서 `args` 목록)'],
  ['python mal.py', '대화형(한 줄씩). 블록은 end 까지 이어서 받음, `:py` 는 바뀐 파이썬 보기'],
  ['python mal.py --py 프로그램.mal', '바뀐 파이썬 코드 보기'],
  ['python mal.py --check 프로그램.mal', '문법만 검사'],
  ['python mal.py -e "show 1 + 2"', '한 줄 실행'],
], [4300, 5112]);
NOTE('PC 에서 그림은 창으로 뜨고, 프로그램이 끝난 뒤 그림 창을 모두 닫으면 끝납니다. 화면이 없는 곳에서는 mal_그림_1.png 처럼 파일로 저장됩니다. 프로그램은 메모장이나 VS Code 로 고치고 UTF-8 로 저장합니다(옛 ANSI 파일도 읽습니다).');
H2('2.3 첫 프로그램');
CODE(`
show "안녕하세요!"
name = "번개"
show "{name}는 좋은 말입니다"
`);
OUT(`
안녕하세요!
번개는 좋은 말입니다
`);
P('`#` 뒤는 설명(주석)이라 실행되지 않습니다. 프로그램은 위에서 아래로 한 줄씩 실행됩니다.');

// ═══ 3. 기초 문법
H1('3. 기초 문법');
H2('3.1 보여 주기: show');
P('`show 값` 으로 결과를 보여 줍니다. 여러 값은 쉼표로 잇습니다. 맨 바깥 줄에 식만 쓰면 계산기처럼 결과가 저절로 보입니다.');
CODE(`
show "합계:", 10 + 5
1 + 2
[3, 1, 2] | sort
`);
OUT(`
합계: 15
3
[1, 2, 3]
`);
H2('3.2 값과 이름');
P('`이름 = 값` 으로 값에 이름을 붙입니다. 이름에는 한글·영문·숫자·밑줄을 쓰고, 숫자로 시작하지 않습니다. `+=` `-=` `*=` `/=` 도 씁니다.');
CODE(`
나이 = 3
나이 += 1
show 나이, type_of(나이)
`);
OUT(`
4 정수(int)
`);
TABLE(['값의 종류', '예'], [
  ['수', '`10`, `3.5`, `1_000_000`'],
  ['글자', '`"번개"`, `\'구름\'`, 여러 줄은 `"""…"""`'],
  ['참거짓 · 없음', '`true`, `false` · `none`'],
  ['목록', '`[1, 2, 3]`, `["가", "나"]`'],
  ['묶음(이름표 붙은 값)', '`{name: "번개", age: 3}` → `h.name`'],
  ['표', '`read "자료.csv"`, `table(이름: [...], 값: [...])`'],
  ['날짜', '`today()`, `date(2026, 12, 3)`'],
], [3000, 6412]);
H2('3.3 계산');
CODE(`
show 7 / 2, 7 // 2, 7 % 2, 2 ^ 10
show round(2.5), round(3.14159, 2)
show 0.1 + 0.2
`);
OUT(`
3.5 3 1 1024
3 3.14
0.3
`);
UL([
  '`/` 나누기, `//` 몫, `%` 나머지, `^` 거듭제곱(파이썬의 `**` 도 됨).',
  '`round` 는 사사오입입니다(파이썬은 2.5 → 2 지만 Mal 은 3).',
  '`0.1 + 0.2` 처럼 컴퓨터 소수의 작은 오차는 보일 때 정리해서 보여 줍니다.',
]);
H2('3.4 글자');
P('글자 안에 `{이름}` 을 쓰면 값이 들어갑니다. `{값:,.0f}` 처럼 모양도 정할 수 있고, 중괄호 자체는 `{{ }}` 로 씁니다. 글자에 수를 `+` 로 이으면 이어 붙입니다.');
CODE(`
price = 1234567.891
show "가격: {price:,.0f}원"
show "나이: " + 3
s = "  사과,배,감  "
show split(trim(s), ",")
show replace("2026-12-03", "-", "."), upper("mal"), size("가나다")
`);
OUT(`
가격: 1,234,568원
나이: 3
["사과", "배", "감"]
2026.12.03 MAL 3
`);
H2('3.5 조건: if');
CODE(`
score = 87
if score >= 90
  show "아주 좋아요"
else if score >= 80
  show "좋아요"
else
  show "조금 더!"
end
if score > 50 then show "통과" else show "다시"
`);
OUT(`
좋아요
통과
`);
TABLE(['쓰는 것', '뜻'], [
  ['`==` `!=` `<` `>` `<=` `>=`', '같다, 다르다, 작다, 크다 … (`is` 는 `==`, `is not` 은 `!=`)'],
  ['`and` `or` `not`', '그리고, 또는, 아니다'],
  ['`"말산업" contains "산업"`', '들어 있는가'],
  ['`else if` 또는 `elif`', '아니면 만약'],
  ['`if 조건 then 문장 else 문장`', '한 줄 if'],
  ['`if x = 3`', '조건 안의 `=` 는 같다(`==`)로 봅니다'],
], [3600, 5812]);
H2('3.6 반복: repeat');
TABLE(['쓰는 것', '뜻'], [
  ['`repeat 3 times … end`', '3번'],
  ['`repeat i = 1 to 10 … end`', 'i 를 1부터 10까지(10 포함). `step 2` 로 간격, `10 to 1` 은 거꾸로'],
  ['`repeat x in 목록 … end`', '하나씩(`for x in 목록` 도 됨). 묶음은 `repeat 이름, 값 in 묶음`'],
  ['`repeat while 조건` / `repeat until 조건`', '조건 동안 / 조건이 될 때까지'],
  ['`repeat … end`', '끝없이(안에서 `stop` 으로 멈춤)'],
  ['`stop` · `skip`', '반복 멈추기 · 이번 차례 건너뛰기'],
], [3900, 5512]);
CODE(`
repeat i = 1 to 10 step 3
  show i
end
total = 0
repeat x in [3, 5, 7]
  total += x
end
show "합계: {total}"
n = 0
repeat
  n += 1
  if n % 2 == 0 then skip
  if n > 7 then stop
  show n
end
`);
OUT(`
1
4
7
10
합계: 15
1
3
5
7
`);
H2('3.7 목록과 묶음');
CODE(`
nums = [5, 3, 8, 1]
nums = nums + [9]
show nums[0], nums[-1], size(nums)
show sort(nums), sort(nums, desc: true), sum(nums), mean(nums)
squares = [x * x for x in 1 to 5]
show squares
horse = {name: "번개", age: 3}
horse.age += 1
show horse.name, horse["age"]
`);
OUT(`
5 9 5
[1, 3, 5, 8, 9] [9, 8, 5, 3, 1] 26 5.2
[1, 4, 9, 16, 25]
번개 4
`);
NOTE('목록의 번호는 0부터 셉니다(파이썬과 같음). `[-1]` 은 마지막입니다.');
H2('3.8 함수: fun');
CODE(`
fun bmi(kg, cm)
  m = cm / 100
  return round(kg / (m * m), 1)
end
show bmi(70, 175)

fun greet(name, word = "안녕하세요")
  show "{name}님, {word}"
end
greet("번개")
greet("구름", word: "반갑습니다")

fun sq(x) = x * x
double = x -> x * 2
show sq(12), double(21)
`);
OUT(`
22.9
번개님, 안녕하세요
구름님, 반갑습니다
144 42
`);
UL([
  '`fun 이름(값들) … end`. 기본값은 `word = "안녕하세요"`, 부를 때 이름으로 넘기기는 `word: "…"`.',
  '한 줄 함수는 `fun sq(x) = x * x`, 이름 없는 함수는 `x -> x * 2`.',
  '함수의 마지막 줄이 식이면 그 값이 돌려주는 값입니다(R 처럼 `return` 을 생략해도 됨).',
]);
H2('3.9 흐름: |');
P('`값 | 할일 인자` 는 `할일(값, 인자)` 와 같습니다. 단계를 이어 쓰면 왼쪽에서 오른쪽으로 흘러갑니다. 목록의 `where`·`map` 안에서 `it` 은 ‘지금 그 값’입니다. `show` 뒤에 흐름을 쓰면 흐름의 결과를 보여 줍니다.');
CODE(`
nums = [5, 3, 8, 1, 9]
nums | where it > 4 | map it * 10 | sort
show nums | sum
show "큰 것:", nums | where it > 4 | sort desc
`);
OUT(`
[50, 80, 90]
26
큰 것: [9, 8, 5]
`);
H2('3.10 오류 받기: try');
CODE(`
try
  x = 10 / 0
catch err
  show "문제가 생겼어요:", err
finally
  show "끝"
end
`);
OUT(`
문제가 생겼어요: 0으로 나눌 수 없습니다
끝
`);
P('직접 오류를 내려면 `fail("설명")` 을 씁니다.');
H2('3.11 물어보기: ask');
CODE(`
name = ask("이름이 무엇인가요?")
age = ask("나이는?")
show "{name}님은 내년에 {age + 1}살"
`, { inputs: ['번개', '3'] });
UL([
  '숫자처럼 보이는 답은 숫자로 받습니다(010… 처럼 0으로 시작하면 글자). 언제나 글자로 받으려면 `ask_text`.',
  '브라우저 편집기는 결과 판에 입력 칸을 띄웁니다. 실행 도중 묻기가 안 되는 브라우저(사파리 등)에서는 실행 전에 ‘넣을 값’을 한 줄에 하나씩 받습니다.',
]);
H2('3.12 클래스');
CODE(`
class Horse
  fun init(name, weight)
    self.name = name
    self.weight = weight
  end
  fun text() = "{self.name} ({self.weight}kg)"
end
class Racer(Horse)
  fun text() = "경주마 " + self.name
end
show Horse("구름", 470), Racer("번개", 480)
`);
OUT(`
구름 (470kg) 경주마 번개
`);
P('`init` 은 만들 때(파이썬 `__init__`), `text` 는 보여 줄 때(파이썬 `__str__`) 부릅니다. 메서드의 `self` 는 저절로 붙습니다.');
H2('3.13 파이썬 라이브러리 쓰기: use');
CODE(`
use math
show math.floor(2.7)
use sqrt, pi from math
show round(sqrt(2) * pi, 3)
`);
OUT(`
2
4.443
`);
P('`use pandas as pd`, 파이썬식 `import`·`from … import …` 도 됩니다. 브라우저 편집기는 Pyodide 에 들어 있는 라이브러리(pandas·numpy·scipy·matplotlib·scikit-learn·statsmodels 등)를 저절로 불러오고, 그 밖의 순수 파이썬 라이브러리는 PyPI 에서 설치를 시도합니다.');

// ═══ 4. 표
H1('4. 표 다루기 (데이터 분석)');
P('예제의 horses.csv 는 연습용으로 지어낸 말 40마리 자료입니다(마명·성별·나이·체중·레이팅·출주·승·부마·MSTN·적정거리). 편집기의 예제 차림표에서 내려받을 수 있습니다.');
H2('4.1 읽기: read');
CODE(`
horses = read "horses.csv"
show rows(horses), ncol(horses)
show columns(horses)
horses | top 3 | select 마명, 성별, 체중
`);
OUT(`
40 10
["마명", "성별", "나이", "체중", "레이팅", "출주", "승", "부마", "MSTN", "적정거리"]
마명      성별  체중
────────  ────  ────
구름미소  수     479
금강바다  거     456
금강별    수     471
(3줄 × 3열)
`);
UL([
  '.csv·.tsv·.xlsx(엑셀)·.json·.txt 를 읽습니다. CSV 의 한글 인코딩(UTF-8·CP949)은 저절로 맞춥니다.',
  '엑셀의 다른 시트: `read("자료.xlsx", sheet: "2월")`, 시트 이름 목록: `sheets("자료.xlsx")`.',
  '여러 파일을 한 표로: `read_all("판매_*.xlsx")` — ‘파일’ 열에 원래 파일 이름이 들어갑니다.',
  '브라우저에서는 파일 탭에서 올리거나 ‘내 컴퓨터 폴더 연결’을 합니다(7장).',
]);
H2('4.2 흐름 단계');
TABLE(['단계', '하는 일', '예'], Object.entries(DOCS.verbs).filter(([k]) => ['where', 'sort', 'select', 'drop', 'add', 'group', 'summarize', 'count', 'unique', 'rename', 'join', 'top'].includes(k))
  .map(([k, [d, ex]]) => ['`| ' + k + '`', d, '`' + ex + '`']), [1600, 2900, 4912]);
P('표 단계 안에서 이름은 열 이름으로 먼저 찾고, 없으면 변수로 찾습니다. 그래서 `limit = 500` 을 만들어 두고 `| where 체중 > limit` 처럼 쓸 수 있습니다.');
CODE(`
horses = read "horses.csv"
horses | where 체중 > 500 and 성별 == "암" | select 마명, 체중
horses | add 승률 = round(승 / 출주 * 100, 1) | sort 승률 desc | select 마명, 출주, 승, 승률 | top 3
horses | group 성별 | summarize 마리 = count(), 평균체중 = round(mean(체중), 1), 최고 = max(레이팅)
horses | count MSTN
`);
OUT(`
마명        체중
──────────  ────
천둥의노래   512
초원질주     515
(2줄 × 2열)
마명      출주  승  승률
────────  ────  ──  ────
새벽여왕     5   4    80
별빛여왕     6   3    50
달빛바다    14   6  42.9
(3줄 × 4열)
성별  마리  평균체중  최고
────  ────  ────────  ────
거      14     475.4    77
수      12     474.6    84
암      14     474.7    88
(3줄 × 4열)
MSTN  개수
────  ────
GG      18
AG      12
AA      10
(3줄 × 2열)
`);
H2('4.3 한 줄씩, 한 열씩');
CODE(`
horses = read "horses.csv"
repeat h in horses | where 레이팅 >= 80
  show "{h.마명}: 레이팅 {h.레이팅}"
end
show mean(horses.체중), max(horses.레이팅)
show round(corr(horses.레이팅, horses.승), 3)
`);
OUT(`
달빛바다: 레이팅 84
바람별: 레이팅 88
474.925 88
0.618
`);
P('`repeat 줄 in 표` 는 한 줄씩(묶음으로) 돕니다. `표.열이름` 은 열 하나이고, `mean`·`sum`·`max`·`median`·`sd`·`corr` 에 그대로 넣습니다. 숫자 열 요약은 `표 | describe`.');
H2('4.4 저장하기: save');
CODE(`
horses = read "horses.csv"
heavy = horses | where 체중 >= 500 | select 마명, 체중, MSTN
save(heavy, "무거운말.xlsx")
save(heavy, "무거운말.csv")
`);
UL([
  'CSV 는 엑셀에서 한글이 깨지지 않게 저장합니다(UTF-8 BOM). 엑셀 시트 이름: `save(표, "a.xlsx", sheet: "결과")`.',
  '결과 판에 보이는 표는 앞 20줄(브라우저는 200줄)만입니다. 다 보려면 저장해서 엑셀로 여세요.',
]);
H2('4.5 두 표 잇기와 표 만들기');
CODE(`
horses = read "horses.csv"
sires = table(부마: ["골드러시", "블루문"], 원산지: ["미국", "일본"])
horses | join sires on 부마 | where 원산지 == "미국" | select 마명, 부마, 원산지 | top 3
`);
OUT(`
마명      부마      원산지
────────  ────────  ──────
구름미소  골드러시  미국
번개용사  골드러시  미국
천둥미소  골드러시  미국
(3줄 × 3열)
`);
P('`join` 은 왼쪽 표의 모든 줄을 두고 같은 값의 오른쪽 표 열을 붙입니다(짝이 없으면 빈칸). 표는 `table(열: [...], 열: [...])` 이나 묶음 목록 `table([{…}, {…}])` 으로 만들고, 표 여러 개를 `table([표1, 표2])` 로 위아래로 이어 붙입니다.');

// ═══ 5. 그림
H1('5. 그림');
CODE(`
horses = read "horses.csv"
horses | bar 성별
horses | scatter 체중, 레이팅, trend: true, title: "체중과 레이팅"
horses | hist 체중, bins: 8
horses | count MSTN | pie MSTN, 개수
save_chart("MSTN_비율.png")
`);
TABLE(['그림', '쓰는 법', '골라 쓰는 것'], [
  ['막대 `bar`', '`표 | bar 성별`(개수) · `표 | bar 마명, 승`', '`title:` `horizontal: true` `color:`'],
  ['꺾은선 `line`', '`표 | line 날짜, 판매`', '`title:` `xlabel:` `ylabel:`'],
  ['점 `scatter`', '`표 | scatter 체중, 레이팅`', '`trend: true` 추세선'],
  ['도수분포 `hist`', '`표 | hist 체중`', '`bins: 10`'],
  ['원 `pie`', '`표 | count MSTN | pie MSTN, 개수`', '`title:`'],
  ['상자 `box`', '`표 | box 체중`', '`title:`'],
], [2000, 4300, 3112]);
UL([
  '한글 글꼴은 저절로 맞춥니다(PC: 맑은 고딕 등, 브라우저: 함께 받는 한글 글꼴).',
  '브라우저에서는 결과 판에 그림이 나오고 ‘그림 받기(PNG)’ 가 있습니다. `save_chart("이름.png")` 는 마지막 그림을 파일로 저장합니다(.png·.pdf·.svg).',
]);

// ═══ 6. 머신러닝
H1('6. 머신러닝');
P('자료에서 규칙을 배워 새 자료를 예측합니다. 안에서는 파이썬의 scikit-learn 을 씁니다.');
CODE(`
horses = read "horses.csv"
train, test = split(horses, 0.75)
model = train | learn MSTN, using: [적정거리, 체중]
show model
result = test | predict model
result | select 마명, 적정거리, MSTN, 예측 | top 3
show "맞힌 비율:", accuracy(result, "MSTN")
model.importance()
`);
OUT(`
랜덤 포레스트 분류 모형 — 목표: MSTN, 특징 2개(적정거리, 체중), 자료 30줄
5겹 교차검증으로 잰 정확도: 0.767
마명        적정거리  MSTN  예측
──────────  ────────  ────  ────
천둥의노래      1000  GG    GG
파도왕자        1200  GG    GG
백호의노래      1600  AG    AG
(3줄 × 4열)
맞힌 비율: 0.9
특징      중요도
────────  ──────
체중       0.501
적정거리   0.499
(2줄 × 2열)
`);
TABLE(['쓰는 것', '뜻'], [
  ['`split(표, 0.75)`', '배울 표(75%)와 시험 표(25%)로 무작위 나누기(늘 같은 결과)'],
  ['`표 | learn 목표, using: [열…]`', '모형 배우기. `using` 을 빼면 나머지 열 모두. 글자 열도 저절로 숫자로 바꿔 씀'],
  ['`method:`', '`forest`(랜덤 포레스트, 기본) · `linear` · `tree` · `boost` · `knn`'],
  ['분류 / 회귀', '목표가 글자이거나 종류가 10개 이하인 정수면 분류(정확도), 아니면 수치 예측(설명력 R²·평균 오차)'],
  ['`show 모형`', '모형 설명과 성적. 500줄보다 적으면 5겹 교차검증으로 잼'],
  ['`표 | predict 모형`', '‘예측’ 열(분류는 ‘확률’ 열도)을 붙인 표'],
  ['`accuracy(표, "목표")`', '예측이 맞은 비율'],
  ['`모형.importance()`', '열마다 중요도'],
  ['`표 | cluster 3, using: [열…]`', '비슷한 것끼리 3무리로 나눠 ‘무리’ 열을 붙임'],
], [3700, 5712]);
CODE(`
horses = read "horses.csv"
horses = horses | add 승률 = 승 / 출주
model2 = horses | learn 레이팅, using: [나이, 승률], method: linear
show model2
horses | cluster 3, using: [체중, 레이팅] | group 무리 | summarize 마리 = count(), 평균레이팅 = round(mean(레이팅))
`);
OUT(`
선형 회귀(수치 예측) 모형 — 목표: 레이팅, 특징 2개(나이, 승률), 자료 40줄
5겹 교차검증으로 잰 설명력(R²): 0.437 · 평균 오차 6.926
무리  마리  평균레이팅
────  ────  ──────────
   1    17          71
   2    14          63
   3     9          52
(3줄 × 3열)
`);

// ═══ 7. 업무 자동화
H1('7. 업무 자동화: 파일과 날짜');
TABLE(['함수', '하는 일'], [
  ['`files("*.xlsx")` · `files("**/*.csv")`', '파일 목록(`**` 는 안쪽 폴더까지). `folders(".")` 는 폴더 목록'],
  ['`read` · `read_lines` · `write` · `append`', '읽기 · 줄 목록으로 읽기 · 쓰기(덮어씀) · 끝에 한 줄 더하기'],
  ['`copy(가, 나)` · `move(가, 나)`', '복사 · 옮기기'],
  ['`rename_file(파일, "새이름")`', '이름 바꾸기(같은 폴더 안)'],
  ['`delete(파일)`', '파일 지우기(되돌릴 수 없음, 폴더는 지우지 않음)'],
  ['`make_folder("결과/12월")`', '폴더 만들기(안쪽까지)'],
  ['`exists` · `is_folder` · `size_of` · `modified`', '있는가 · 폴더인가 · 크기 · 고친 때'],
  ['`name_of` · `stem_of` · `ext_of` · `folder_of` · `path(…)`', '이름 · 확장자 뺀 이름 · 확장자 · 폴더 · 경로 잇기'],
], [4300, 5112]);
CODE(`
make_folder("연습")
repeat shop in ["강북", "강남"]
  save(table(날짜: ["12-01", "12-02"], 판매: [30, 40]), "연습/판매_{shop}.csv")
end
total = read_all("연습/판매_*.csv")
total | group 파일 | summarize 합계 = sum(판매)
repeat f in files("연습/판매_*.csv")
  rename_file(f, replace(name_of(f), "판매_", "2026_판매_"))
end
show [name_of(f) for f in files("연습/*.csv")]
`);
OUT(`
파일       합계
─────────  ────
판매_강남    70
판매_강북    70
(2줄 × 2열)
["2026_판매_강남.csv", "2026_판매_강북.csv"]
`);
H2('7.1 브라우저에서 내 컴퓨터 폴더 쓰기');
OL([
  '파일 탭에서 ‘내 컴퓨터 폴더 연결’을 누르고 폴더를 고른 뒤 ‘수정 허용’을 누릅니다(크롬·엣지).',
  '이제 `read`·`save`·`files` 가 그 폴더에서 일합니다. 프로그램이 끝날 때 바뀐 파일이 실제 폴더에 저장됩니다.',
  '‘연결 끊기’를 누르면 다시 브라우저 안의 작업 폴더로 돌아갑니다.',
]);
NOTE('연결할 때 폴더 안의 파일을 모두 읽어 들이므로, 큰 폴더(사진·동영상이 많은 곳) 대신 작업할 파일만 모아 둔 폴더를 고르세요. 파일을 지우거나 덮어쓰는 프로그램은 먼저 복사본으로 시험해 보세요.', 'warn');
H2('7.2 날짜');
CODE(`
d = date(2026, 12, 3)
show date_text(d), weekday(d)
show date_text(d + days(30), "%Y년 %m월 %d일")
show days_between(date(2026, 1, 1), date(2026, 12, 25))
`);
OUT(`
2026-12-03 목
2027년 01월 02일
358
`);
P('`today()`·`now()` 는 오늘·지금, `year`·`month`·`day` 는 부분, `days`·`hours`·`minutes` 는 더하고 빼는 시간, `date("2026-12-03")` 처럼 글자로도 만듭니다.');

// ═══ 8. AI
H1('8. AI 프로그래밍');
H2('8.1 Claude API 열쇠 준비');
OL([
  'console.anthropic.com 에 가입하고 API Keys 에서 열쇠를 만듭니다. 쓴 만큼 그 계정에 요금이 청구됩니다.',
  '브라우저 편집기: ⚙ 설정의 ‘Claude API 열쇠’에 넣습니다. 열쇠는 그 기기의 브라우저에만 저장되고 Claude(api.anthropic.com)에 물을 때만 보냅니다.',
  'PC: 환경 변수 `ANTHROPIC_API_KEY` 에 넣거나 프로그램에 `set_ai_key("sk-ant-…")` 를 씁니다.',
]);
NOTE('열쇠는 비밀번호와 같습니다. 열쇠를 적은 .mal 파일이나 화면을 다른 사람에게 보내지 마세요.', 'warn');
H2('8.2 ai 함수');
CODE(`
answer = ai("말(horse)을 주제로 4줄 시를 써 줘")
show answer
horses = read "horses.csv"
note = ai("이 표에서 눈에 띄는 점 세 가지를 짧게", horses | top 20)
show note
fun translate(s) = ai(s, system: "너는 번역가야. 한국어를 자연스러운 영어로만 옮겨.")
show translate("내일 아침 9시에 조교 상태를 다시 보겠습니다.")
`, { run: false });
UL([
  '글자는 질문으로 잇고, 표·목록·묶음은 자료로 함께 보냅니다.',
  '`system:` 역할 정하기, `model:` 모델 이름(기본 claude-sonnet-5-5, ⚙ 설정이나 `set_ai_model` 로 바꿈), `max_tokens:` 답 길이 한도.',
  '반복문 안에서 여러 번 부르면 그만큼 시간과 요금이 듭니다. 먼저 몇 줄로 시험해 보세요.',
]);
H2('8.3 AI 도우미 (편집기)');
UL([
  'AI 도우미 탭에 하고 싶은 일을 말로 쓰고 ‘만들기·묻기’ — Claude 가 Mal 프로그램을 만들어 줍니다. ‘새 프로그램으로 열기’ 나 ‘지금 프로그램 바꾸기’ 로 가져옵니다.',
  '만든 코드에 문법 오류가 있으면 한 번은 스스로 고쳐 달라고 다시 묻습니다.',
  '결과 판의 오류에서 ‘AI 에게 설명 듣기’ 를 누르면 왜 틀렸는지와 고친 프로그램을 보여 줍니다.',
  '보내는 것: 쓴 글, (고르면) 지금 프로그램, 작업 폴더의 파일 이름. 파일 내용은 보내지 않습니다.',
]);

// ═══ 9. 오류
H1('9. 오류 읽기');
P('편집기는 틀린 곳에 물결 밑줄을 긋고, 줄 번호에 동그라미를 치고, 옆에 쪽지를 붙입니다(빨간 펜). 결과 판에는 설명, 고칠 방법(→), 몇 번째 줄(누르면 그 줄로)이 나옵니다. 함수 안에서 난 오류는 ‘부른 곳: f 는 12번째 줄’ 처럼 어디서 불렀는지도 알려 줍니다.');
CODE(`
fun f(x)
  return x / 0
end
show f(3)
`, { run: 'error' });
OUT(`
오류 (2번째 줄): 0으로 나눌 수 없습니다
     2 |   return x / 0
  → 나누는 수가 0이 아닌지 if 로 먼저 확인하세요
  (부른 곳: f 는 4번째 줄)
`);
TABLE(['보이는 말', '까닭과 고치기'], [
  ["'if'를 닫는 'end'가 없습니다", '블록 끝에 `end` 를 씁니다'],
  ["'end'가 너무 많습니다", '위쪽 `if`·`repeat`·`fun` 과 `end` 의 짝을 세어 봅니다'],
  ["'scroe'라는 이름이 없습니다 → 혹시 'score'?", '오타이거나 값을 넣기 전에 썼습니다'],
  ["'몸무게' 열(또는 변수)이 없습니다 → 있는 열: …", '열 이름을 있는 열 목록에서 골라 고칩니다'],
  ['글자와 숫자를 + 로 이을 수 없습니다', '`"{x}"` 처럼 글자 안에 넣거나 `text(x)`·`number(x)`'],
  ['목록의 범위를 벗어난 번호입니다', '번호는 0부터, 마지막은 `[-1]`, 개수는 `size(목록)`'],
  ['파일이 없습니다: …', '파일 이름과 폴더(브라우저: 파일 탭)를 확인합니다'],
  ["괄호 없이 부르기('read f')는 줄 맨 앞에서만 됩니다", '`[read(f)]` 처럼 괄호를 씁니다'],
  ["'+' 다음에 값이 와야 하는데 줄이 끝났습니다", '줄 끝의 연산자는 다음 줄로 이어집니다. 값을 쓰거나 지웁니다'],
  ['AI 를 쓰려면 Claude API 열쇠가 필요합니다', '8.1 처럼 열쇠를 넣습니다'],
  ["'pandas' 라이브러리를 불러오지 못했습니다", '브라우저: 인터넷 연결 확인 · PC: 라이브러리_설치.bat'],
], [4500, 4912]);

// ═══ 10. 파이썬과
H1('10. 파이썬과 함께');
P('파이썬 탭(PC: `python mal.py --py 프로그램.mal`)에서 바뀐 파이썬 코드를 볼 수 있습니다. 프로그램 차림표의 ‘파이썬 파일(.py)로 내려받기’로 받은 파일은 mal.py 와 같은 폴더에서 `python 이름.py` 로 돌아갑니다.');
TABLE(['Mal', '파이썬'], [
  ['`show x`', '`print(x)`'],
  ['`"{x}님"`', '`f"{x}님"`'],
  ['`x ^ 2`', '`x ** 2`'],
  ['`if … else if … else … end`', '`if …:` `elif …:` `else:` (들여쓰기)'],
  ['`repeat i = 1 to 10`', '`for i in range(1, 11):`'],
  ['`repeat 3 times`', '`for _ in range(3):`'],
  ['`repeat x in xs` · `repeat while c`', '`for x in xs:` · `while c:`'],
  ['`stop` · `skip`', '`break` · `continue`'],
  ['`fun f(x) … end` · `x -> x * 2`', '`def f(x):` · `lambda x: x * 2`'],
  ['`try … catch e … end`', '`try:` `except Exception as e:`'],
  ['`use math` · `use pandas as pd`', '`import math` · `import pandas as pd`'],
  ['`true` `false` `none`', '`True` `False` `None`'],
  ['`표 | where 체중 > 500`', '`df[df["체중"] > 500]`'],
  ['`표 | group 성별 | summarize n = count()`', '`df.groupby("성별").size()`'],
  ['`round(2.5)` → 3', '`round(2.5)` → 2 (은행가 반올림)'],
], [4700, 4712]);

// ═══ 11. 편집기·질문
H1('11. 편집기 쓰는 법과 자주 묻는 질문');
H2('11.1 단축키와 손맛');
TABLE(['키', '하는 일'], [
  ['Ctrl + Enter', '실행'],
  ['Tab / Shift + Tab', '들여쓰기 / 내어쓰기(여러 줄을 골라도 됨)'],
  ['Ctrl + /', '고른 줄을 설명(주석)으로 바꾸기·되돌리기'],
  ['Ctrl + Z', '되돌리기'],
  ['Ctrl + S', '.mal 파일로 내려받기'],
  ['F1', '커서 아래 낱말의 도움말'],
], [3000, 6412]);
UL([
  '`if`·`repeat`·`fun`·`class`·`try` 줄에서 Enter 를 치면 안쪽 줄과 `end` 가 저절로 생깁니다.',
  '`else`·`end` 를 치면 짝이 되는 줄에 맞춰 내어 씁니다.',
  '커서가 놓인 낱말의 설명이 아래 줄에 나옵니다. 쓰다가 멈추면 문법을 살짝 검사해 빨간 펜으로 알려 줍니다.',
]);
H2('11.2 자주 묻는 질문');
TABLE(['물음', '답'], [
  ['인터넷이 없어도 되나요?', '브라우저 판은 처음에 파이썬 엔진(약 10MB)과, 표·그림·머신러닝을 처음 쓸 때 라이브러리를 인터넷에서 받습니다. 한 번 받은 것은 브라우저에 남아 다음엔 빠릅니다. 인터넷이 아예 없는 곳에서는 PC 판을 쓰세요.'],
  ['내 파일은 어디에 있나요?', '브라우저 안의 작업 폴더(파일 탭)나 연결한 내 폴더에만 있습니다. 서버로 보내지 않습니다. 다시 열어도 작업 폴더의 파일은 남습니다(파일 하나 30MB, 모두 150MB 까지).'],
  ['큰 자료도 되나요?', '브라우저는 수십만 줄 정도까지 괜찮지만 메모리 한도가 있습니다. 더 큰 자료는 PC 판을 쓰세요.'],
  ['프로그램이 끝나지 않아요', '멈춤을 누르면 엔진을 다시 띄웁니다. 멈춘 실행에서 새로 만든 파일은 남지 않을 수 있습니다.'],
  ['어떤 브라우저가 좋나요?', '크롬·엣지가 가장 잘 됩니다(웨일도). 사파리·파이어폭스는 실행 도중 묻기 대신 ‘넣을 값’을 미리 받고, 내 폴더 연결이 되지 않습니다.'],
  ['다른 컴퓨터로 옮기려면?', '‘.mal 파일로 내려받기’로 받아 다른 곳에서 ‘.mal 파일 열기’ 하거나 PC 판으로 실행합니다.'],
], [2800, 6612]);

// ═══ 12. 사전
H1('12. 낱말·함수 사전');
H2('12.1 Mal 낱말(키워드)');
const KWD = [['if · else if · elif · else · end', '조건 블록'], ['then', '한 줄 if'], ['repeat · times · to · step · in · while · until', '반복'],
  ['for · while', '반복(파이썬식)'], ['stop · skip (break · continue)', '반복 멈추기 · 건너뛰기'], ['fun · function · return', '함수'],
  ['class · self', '클래스'], ['try · catch · finally', '오류 받기'], ['use · import · from · as', '라이브러리 쓰기'],
  ['and · or · not · is · in · contains', '조건'], ['true · false · none', '참 · 거짓 · 없음'], ['it', '흐름 단계 안의 지금 값'],
  ['desc · asc', '정렬 방향'], ['using · on', 'learn 의 열 · join 기준 열'], ['global · pass', '전역 이름 · 아무것도 안 함']];
TABLE(['낱말', '뜻'], KWD.map(([a, b]) => ['`' + a + '`', b]), [4700, 4712]);
H2('12.2 함수');
for (const [g, names] of DOCS.groups) {
  if (!names.length) continue;
  H3(g);
  TABLE(['함수', '설명'], names.map(n => { const [sig, d] = DOCS.fn[n] || ['', '']; return ['`' + n + sig.replace(/, \*, /g, ', ') + '`', d]; }), [4300, 5112]);
}
H2('12.3 예제 프로그램');
TABLE(['예제', '배우는 것'], [
  ['01 첫걸음', '보여 주기·값·조건·반복'], ['02 함수와 목록', '함수·목록·묶음·글자·오류 받기·클래스'],
  ['03 표 분석', '엑셀·CSV 표 고르기·정렬·묶어 요약하기'], ['04 그림', '막대·점·꺾은선·히스토그램·원그림'],
  ['05 머신러닝', '배우기(learn)·예측(predict)·무리 짓기'], ['06 파일 자동화', '파일 만들기·합치기·이름 한꺼번에 바꾸기'],
  ['07 AI 활용', 'Claude 에게 묻기(API 열쇠 필요)'], ['08 숫자 맞히기', 'ask 로 묻고 답하는 놀이'],
], [3000, 6412]);

// ═══ 검사: 설명서 속 프로그램을 실제로 돌려 본다
if (CHECK) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'malguide-'));
  let n = 0, bad = 0;
  for (const b of B) {
    if (b.k !== 'code' || b.run === false) continue;
    n++;
    const sub = path.join(dir, 'c' + n);
    fs.mkdirSync(sub);
    fs.copyFileSync(path.join(ROOT, 'examples', 'horses.csv'), path.join(sub, 'horses.csv'));
    const file = path.join(sub, 'p.mal');
    fs.writeFileSync(file, b.prelude + b.src + '\n');
    let out = '', code = 0;
    try {
      out = execFileSync('python3', [path.join(ROOT, 'lang', 'mal.py'), file], { input: (b.inputs || []).join('\n') + '\n', encoding: 'utf8', env: { ...process.env, MPLBACKEND: 'Agg', PYTHONIOENCODING: 'utf-8' }, stdio: ['pipe', 'pipe', 'pipe'], timeout: 120000 });
    } catch (e) { code = e.status; out = (e.stdout || '') + (e.stderr || ''); }
    out = out.split('\n').filter(l => !/^그림을 저장했습니다/.test(l)).join('\n').replace(/\n+$/, '');
    const wantErr = b.run === 'error';
    let ok = wantErr ? code !== 0 : code === 0;
    if (ok && b.expect != null) {
      const norm = s => s.replace(/\s+$/gm, '').trim();
      const o2 = b.inputs ? out.replace(/^.*?\? /gm, '') : out;
      ok = norm(o2) === norm(b.expect);
      if (!ok) { console.log(`\n✗ ${n}번째 코드: 결과가 다릅니다\n--- 코드\n${b.src}\n--- 바람\n${b.expect}\n--- 실제\n${out}`); bad++; continue; }
    }
    if (!ok) { console.log(`\n✗ ${n}번째 코드 (exit ${code})\n${b.src}\n---\n${out}`); bad++; }
  }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`설명서 프로그램 ${n}개 중 ${n - bad}개 통과`);
  process.exit(bad ? 1 : 0);
}

// ═══ Word 로
const D = require('docx');
const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, AlignmentType,
  HeadingLevel, LevelFormat, Footer, PageNumber, ImageRun, PageBreak, TabStopType } = D;
const PEN = '2347A8', RED = 'C93426', INK = '1C2533', GREY = '6B7686';
const FONT = { ascii: 'Malgun Gothic', hAnsi: 'Malgun Gothic', eastAsia: '맑은 고딕', cs: 'Malgun Gothic' };
// 고정폭: 한글이 영문 두 칸과 꼭 맞는 돋움체(한국어 윈도우 기본 글꼴)로 — 결과 표의 줄이 맞음
const MONO = { ascii: 'DotumChe', hAnsi: 'DotumChe', eastAsia: '돋움체', cs: 'DotumChe' };
const W = 9412;   // A4 본문 폭(DXA): 11906 - 2 × 1247

const KWS = new Set(DOCS.keywords.concat(['times', 'to', 'step', 'until', 'desc', 'asc', 'it', 'using', 'on', 'then', 'self']));
const FNS = new Set(Object.keys(DOCS.fn).concat(Object.keys(DOCS.verbs)));
function codeRuns(line) {
  // 간단한 색칠: 설명·글자·수·키워드·함수·|
  const runs = [];
  const re = /(#.*$)|("(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)|(\b\d[\d_]*(?:\.\d+)?\b)|([A-Za-z_가-힣][\w가-힣]*)|(\|)|([^#"'\w|]+|.)/g;
  let m, prevPipe = false;
  while ((m = re.exec(line))) {
    const [all, com, str, num, word, pipe] = m;
    let color = INK, bold = false, italics = false;
    if (com) { color = '8A94A5'; italics = true; }
    else if (str) color = '17785A';
    else if (num) color = '9B4E00';
    else if (word && KWS.has(word)) { color = PEN; bold = true; }
    else if (word && prevPipe) { color = '0B6A86'; bold = true; }
    else if (word && FNS.has(word)) color = '6A3BB0';
    else if (pipe) { color = PEN; bold = true; }
    if (all.trim()) prevPipe = !!pipe;
    runs.push(new TextRun({ text: all, font: MONO, size: 19, color, bold, italics }));
  }
  return runs.length ? runs : [new TextRun({ text: '', font: MONO, size: 19 })];
}
function inline(text, base = {}) {
  const runs = [];
  for (const part of String(text).split(/(`[^`]+`|\*\*[^*]+\*\*)/)) {
    if (!part) continue;
    if (part.startsWith('`') && part.endsWith('`')) runs.push(new TextRun({ text: part.slice(1, -1), font: MONO, size: base.size ? base.size - 1 : 20, color: '6A3BB0', ...(base.bold ? { bold: true } : {}) }));
    else if (part.startsWith('**')) runs.push(new TextRun({ text: part.slice(2, -2), bold: true, font: FONT, ...base }));
    else runs.push(new TextRun({ text: part, font: FONT, ...base }));
  }
  return runs;
}
const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: 'D3DBE4' };
function table(head, rows, widths) {
  const sum = widths.reduce((a, b) => a + b, 0);
  if (sum !== W) widths = widths.map(w => Math.round(w * W / sum));
  const mk = (cells, isHead) => new TableRow({
    tableHeader: isHead, cantSplit: true,
    children: cells.map((c, i) => new TableCell({
      width: { size: widths[i], type: WidthType.DXA },
      shading: isHead ? { type: ShadingType.CLEAR, color: 'auto', fill: 'E8EEFA' } : undefined,
      margins: { top: 50, bottom: 50, left: 100, right: 100 },
      borders: { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder },
      children: [new Paragraph({ spacing: { before: 0, after: 0, line: 276 }, children: inline(c, { size: isHead ? 19 : 19, bold: isHead }) })],
    })),
  });
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: widths, rows: [mk(head, true), ...rows.map(r => mk(r, false))] });
}
const children = [];
const gap = (after = 120) => new Paragraph({ spacing: { before: 0, after }, children: [] });
// 표지
const icon = fs.readFileSync(path.join(ROOT, 'src', 'web', 'icon-512.png'));
children.push(
  new Paragraph({ spacing: { before: 1800, after: 300 }, children: [new ImageRun({ type: 'png', data: icon, transformation: { width: 110, height: 110 } })] }),
  new Paragraph({ spacing: { after: 120 }, children: [new TextRun({ text: 'Mal(말)', font: FONT, size: 72, bold: true, color: INK })] }),
  new Paragraph({ spacing: { after: 600 }, children: [new TextRun({ text: '쉬운 문법, 파이썬의 힘', font: FONT, size: 34, color: PEN })] }),
  new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: `프로그래밍 언어 설명서 v${VER}`, font: FONT, size: 26, color: INK })] }),
  new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: '2026년 12월', font: FONT, size: 22, color: GREY })] }),
  new Paragraph({ spacing: { before: 1400, after: 60 }, children: [new TextRun({ text: '브라우저 편집기  ' + URL_WEB, font: FONT, size: 20, color: GREY })] }),
  new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: `PC 판  Mal_v${VER}_PC.zip (mal.py · 예제 · 이 설명서)`, font: FONT, size: 20, color: GREY })] }),
  new Paragraph({ children: [new PageBreak()] }),
);
// 차례(장 제목만)
children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: '차례', font: FONT })] }));
for (const b of B) if (b.k === 'h1') children.push(new Paragraph({ spacing: { before: 40, after: 40 }, indent: { left: 200 }, children: inline(b.t, { size: 22 }) }));
children.push(new Paragraph({ children: [new PageBreak()] }));

const numberingRefs = [];
let firstH1 = true;
for (const b of B) {
  if (b.k === 'h1') {
    if (!firstH1) children.push(new Paragraph({ children: [new PageBreak()] }));
    firstH1 = false;
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: b.t, font: FONT })] }));
  } else if (b.k === 'h2') children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: b.t, font: FONT })] }));
  else if (b.k === 'h3') children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun({ text: b.t, font: FONT })] }));
  else if (b.k === 'p') children.push(new Paragraph({ spacing: { after: 120, line: 320 }, children: inline(b.t) }));
  else if (b.k === 'ul') for (const it of b.items) children.push(new Paragraph({ numbering: { reference: 'dots', level: 0 }, spacing: { after: 60, line: 300 }, children: inline(it) }));
  else if (b.k === 'ol') {
    const ref = 'num' + B.indexOf(b);
    numberingRefs.push(ref);
    for (const it of b.items) children.push(new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 60, line: 300 }, children: inline(it) }));
  } else if (b.k === 'note') {
    const red = b.kind === 'warn';
    children.push(new Paragraph({
      spacing: { before: 60, after: 160, line: 300 }, indent: { left: 120, right: 120 },
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: red ? 'FCEEEC' : 'EEF2FB' },
      border: { left: { style: BorderStyle.SINGLE, size: 18, color: red ? RED : PEN, space: 8 } },
      children: [new TextRun({ text: red ? '주의  ' : '참고  ', bold: true, font: FONT, color: red ? RED : PEN }), ...inline(b.t)],
    }));
  } else if (b.k === 'code') {
    const lines = b.src.split('\n');
    const nextIsOut = (B[B.indexOf(b) + 1] || {}).k === 'out' && lines.length + b.expect.split('\n').length < 40;
    lines.forEach((l, i) => children.push(new Paragraph({
      spacing: { before: i === 0 ? 80 : 0, after: i === lines.length - 1 ? 100 : 0, line: 264 },
      indent: { left: 160, right: 160 }, keepLines: true, keepNext: i < lines.length - 1 || nextIsOut,
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F7FB' },
      border: { left: { style: BorderStyle.SINGLE, size: 12, color: '9CB2E6', space: 8 } },
      children: codeRuns(l),
    })));
  } else if (b.k === 'out') {
    const lines = b.t.split('\n');
    children.push(new Paragraph({ spacing: { before: 0, after: 20 }, indent: { left: 160 }, keepNext: true, children: [new TextRun({ text: '결과', font: FONT, size: 16, bold: true, color: GREY })] }));
    lines.forEach((l, i) => children.push(new Paragraph({
      spacing: { before: 0, after: i === lines.length - 1 ? 160 : 0, line: 264 }, indent: { left: 160, right: 160 }, keepNext: i < lines.length - 1,
      shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F7F7F5' },
      border: { left: { style: BorderStyle.SINGLE, size: 12, color: 'C9CED6', space: 8 } },
      // 표 글의 '─'(모호한 폭)은 돋움체에서 두 칸이 되므로 설명서에서는 '-' 로
      children: [new TextRun({ text: (l || ' ').replace(/─/g, '-'), font: MONO, size: 18, color: /^오류|^\s+→|^\s+\(부른/.test(l) ? RED : '3A4350' })],
    })));
  } else if (b.k === 'table') { children.push(table(b.head, b.rows, b.widths)); children.push(gap(160)); }
  else if (b.k === 'break') children.push(new Paragraph({ children: [new PageBreak()] }));
}
const numbering = { config: [
  { reference: 'dots', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 520, hanging: 260 } } } }] },
  ...numberingRefs.map(ref => ({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 520, hanging: 300 } } } }] })),
] };
const doc = new Document({
  creator: 'Mal', title: `Mal 설명서 v${VER}`, description: 'Mal(말) 프로그래밍 언어 설명서',
  styles: {
    default: { document: { run: { font: FONT, size: 21, color: INK }, paragraph: { spacing: { line: 300 } } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 34, bold: true, color: PEN }, paragraph: { spacing: { before: 120, after: 240 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true, color: INK }, paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 22, bold: true, color: '4B5667' }, paragraph: { spacing: { before: 220, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering,
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1247, bottom: 1247, left: 1247, right: 1247, footer: 600 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
      new TextRun({ text: `Mal 설명서 v${VER}   ·   `, font: FONT, size: 16, color: GREY }),
      new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: GREY }),
      new TextRun({ text: ' / ', font: FONT, size: 16, color: GREY }),
      new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: GREY }),
    ] })] }) },
    children,
  }],
});
const outFile = path.join(ROOT, 'dist', `Mal_설명서_v${VER}.docx`);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
Packer.toBuffer(doc).then(buf => { fs.writeFileSync(outFile, buf); console.log('설명서:', outFile, (buf.length / 1024).toFixed(0) + 'KB'); });
