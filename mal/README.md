# Mal(말) — 쉬운 문법, 파이썬의 힘

Mal 은 영어 낱말 키워드로 쓰는 쉬운 프로그래밍 언어입니다. Mal 프로그램은 파이썬 코드로 바뀌어 실행되므로
파이썬 라이브러리(pandas·matplotlib·scikit-learn 등)를 그대로 씁니다.

```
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
horses | where 체중 > 500 | sort 체중 desc | show
```

- 브라우저 편집기: https://jwlee1209-pixel.github.io/apps/mal/ (설치 없이, 파이썬 엔진은 Pyodide)
- 파일 하나 판: `dist/Mal_v버전.html` (크롬·엣지에서 더블클릭)
- PC 판: `dist/Mal_v버전_PC.zip` (`mal.py` 하나 + 예제 + 설명서, 파이썬 3.10 이상)

## 폴더

| 경로 | 내용 |
|---|---|
| `lang/mal.py` | 언어 전체(파일 하나): 낱말 나누기(lexer) → 문법 나무(parser) → 파이썬 코드 만들기(codegen, 줄 번호 표) → 실행 도구(runtime) → 한국어 오류 설명 → 명령줄·대화형(REPL) |
| `src/py/malweb.py` | 브라우저 작업자 안에서 mal.py 를 돌리는 연결부(출력·물음·HTTP·잠깐 멈춤·파일 목록) |
| `src/worker/worker.js` | Web Worker: Pyodide 띄우기, 필요한 라이브러리 불러오기(없으면 불러온 뒤 처음부터 다시), 실행·멈춤, 파일·내 폴더(mountNativeFS) |
| `src/js/*.js`, `src/page.html` | 편집기 화면: 줄 공책(색칠·자동 end·내어쓰기·주석), 빨간 펜 오류, 결과(글·표·그림·파일·물음), 파일, 파이썬 보기, 도움말, AI 도우미 |
| `src/web/` | 아이콘, 서비스 워커 틀, 그림용 한글 글꼴(`mal-font.otf`, Noto Sans CJK KR 의 한글·영문만 남긴 것, OFL) |
| `examples/` | 예제 8개와 연습 자료 `horses.csv`(지어낸 말 40마리) |
| `tools/` | `docs.py`(도움말 자료), `guide.js`(설명서 Word, `--check` 로 설명서 속 프로그램 26개를 실제로 돌려 맞춰 봄), `font.py`(글꼴 줄이기), `icons.js`(아이콘), `pczip.py`(PC 판 묶음) |
| `test/test_mal.py` | 언어 시험(pytest, 61개): 문법·오류·표·파일·그림·머신러닝·AI 요청 모양·명령줄·예제 (pandas 2.x·3.x) |
| `test/e2e.js` | 화면 시험(Playwright): 파일 판·웹 판, 실행 중 묻기, 멈춤, 빨간 펜, 내 폴더 연결, AI 도우미 등 |

## 만들기·시험

```
node tools/guide.js 1.0 --check && node tools/guide.js 1.0   # 설명서 검사·만들기(dist/Mal_설명서_v1.0.docx)
node build.js 1.0 --pages ../docs/mal      # dist/ 와 GitHub Pages 폴더(PC 판 zip 에 설명서 포함)
python3 -m pytest test -q                   # 언어 시험
PYODIDE_DIR=…/pyodide/package node test/e2e.js   # 화면 시험(Pyodide npm 꾸러미 폴더)
```

## 설계 메모

- **영어 키워드, 한글 이름**: `if·repeat·fun·show` 같은 키워드는 영어, 변수·열 이름은 한글 그대로.
- **블록은 `end`**: 들여쓰기 실수로 뜻이 바뀌지 않게. `else if`·`elif`, 한 줄 `if … then …`, 한 줄 함수 `fun sq(x) = x * x`.
- **흐름 `|`**: `값 | 단계 인자` → `단계(값, 인자)`. 표 단계(where·sort·select·add·group·summarize·count·rename·join·…) 안의 이름은 열 이름으로 먼저 찾는다. `show 표 | where …` 는 흐름 전체를 보여 준다.
- **초보 배려**: 조건 안의 `=` 는 비교, 글자 + 숫자는 이어 붙이기, `^` 거듭제곱, 사사오입 `round`, `0.1 + 0.2` → `0.3`, `10 to 1` 거꾸로 세기, 함수의 마지막 식은 돌려주는 값, 맨 위 식은 저절로 보임.
- **오류**: 파이썬 오류를 한국어 설명·고칠 방법·Mal 줄 번호(함수를 부른 줄까지)로 바꾼다. 편집기는 빨간 펜(물결 밑줄·여백 쪽지)으로 표시.
- **브라우저**: 실행 도중 `ask` 는 JSPI(`run_sync`)로 화면에 물어본다(안 되는 브라우저는 미리 넣을 값). `ai()` 는 작업자에서 동기 XHR 로 Claude API(`anthropic-version: 2026-10-21`)를 부른다. 열쇠는 그 기기 브라우저에만.
- **글꼴**: 브라우저 그림의 한글은 `mal-font.otf`(1.2MB)를 처음 그릴 때만 받는다.
