# 한자 눈 트기

한국어문회 전국한자능력검정시험 8급~1급(3,500자)을 준비하는 한자 학습 앱. 휴대폰에 설치하면 인터넷 없이도 됩니다.
설치 화면: https://jwlee1209-pixel.github.io/apps/hanja/?add=home
한국어문회가 만들거나 보증한 앱이 아닙니다.

## 빠르게 외우는 방법

1. **실력 재기**(약 3분)로 지금 자리와 알맞은 목표 급수를 어림하고, 거의 다 아는 급수는 아는 글자로 넣는다
2. **아는 글자 빼기**: 열두 자씩 훑으며 모르는 글자만 누른다. 안다고 한 글자는 두 주~두 달 사이에 한 번 물어 확인한다
3. **오늘의 공부**: 잊을 만한 것부터 다시 묻기(FSRS-5) → 새 글자 다섯 자씩 보기·떠올리기·낱말로 읽기 → 외워 쓰기 → 새 사자성어 → 시험 유형 문제(배점과 약한 유형에 맞추어)
4. 시험일을 넣으면 하루 새 글자 수를 남은 날에 맞추고, 시험 전에 한 번은 다시 보게 한다
5. **모의시험**: 급수마다 실제 문항 수·시간·합격선. 보기에서 고르기, 또는 독음·훈음은 한글로 적고 한자는 손가락으로 쓰기

## 폴더

- `src/core/` 화면 없는 논리: 00-data 자료 읽기 · 10-exam 시험 기준 · 20-fsrs 간격 복습 · 30-state 기록 · 40-plan 하루 계획 · 50-place 실력 재기 · 60-quiz 문제 만들기(12유형) · 70-mock 모의시험 · 80-answer 한글 답 확인 · 85-hand 손글씨 · 90-score 예상 점수 · 98-install 설치 방법
- `src/js/` 화면, `src/page.html` 틀과 모양, `src/web/` 아이콘·글꼴·서비스 워커·NOTICE
- `src/data/` 만든 자료(손으로 고치지 않음). `tools/` 가 만든다
- `tools/build_data.py` 글자·낱말·성어·짝, `tools/strokes.py` 획, `tools/font.py` 글꼴 추리기, `tools/icons.py` 아이콘·QR. `tools/*.txt` 는 손으로 가려 적은 목록
- `tools/shots.js` 크롬 설치 창에 나오는 화면 사진(`node build.js && node tools/shots.js && node build.js`)
- `test/` lint · unit · e2e. `made.js` 는 지어낸 기록

## 만들고 시험하기

```
node test/lint.js && node test/unit.js
node build.js --pages ../docs/hanja   # dist/한자눈트기_v판.html, dist/web/hanja/ → docs/hanja/
node test/e2e.js                      # Playwright 필요. dist/ 를 연다
```

자료를 다시 만들려면 `tools/build_data.py`·`tools/strokes.py` 머리말에 적힌 공개 저장소를 한 폴더에 받아 두고 그 폴더를 넘긴다.
한글 글을 고쳐 제목 글꼴에 없는 글자가 생기면 `tools/font.py` 를 다시 돌린다(unit 시험이 알려 준다).

## 자료 출처

`src/web/NOTICE.txt`, 조건 전문은 `src/web/LICENSES.txt`. 낱말 뜻과 예문은 국립국어원 사전에서 가려 줄인 것(CC BY-SA 2.0 KR), 획은 AnimCJK·Make Me a Hanzi(Arphic Public License)의 것을 줄이고 바꾼 것이다.
