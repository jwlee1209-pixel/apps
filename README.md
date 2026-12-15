# apps

브라우저로 여는 개인용 도구 모음. GitHub Pages: `claude/apps` 브랜치의 `docs/` → **https://jwlee1209-pixel.github.io/apps/**

| 주소 | 앱 | 소스 |
|---|---|---|
| `/apps/chego/` | 체고 측정기 — 말의 체고를 AR·기준 막대 사진으로 재고 말별 기록 | `chego/` |
| `/apps/ppt/` | PPT 편집기 — .pptx·.ppt 열기·고치기·저장, 휴대폰 공유로 받기 | nav 저장소 `claude/ppt` 브랜치(`node build.js 버전 --id /apps/ppt/ --pages <apps>/docs/ppt`) |
| `/apps/ear/` | 영어 귀 트기 — 하루 15분 소리 구별·받아쓰기·따라 말하기·빠르게 듣기로 하는 영어 듣기 훈련, 연음 8가지, 영화·드라마 자막(+영상) 받아쓰기(claude.ai 아티팩트 판과 같은 소스) | `ear/` |
| `/apps/speak/` | 영어 입 트기 — 하루 15분 말하기 훈련: 그날의 발음 포인트(30가지, 듣고 고르기·낱말 말하기) → 자주 쓰는 문장 10개 따라 말하기(음성 인식 채점, 틀린 낱말과 원인 풀이: r/l·th·f/p·v/b·-ed·13/30 …) → 우리말 보고 말하기 → 복습 상자 일정, 30일 300문장(강세·이어 말하기·쉼·억양 표시), 녹음해서 억양 곡선 비교, 문장 따라하기(잘 안 되면 요령 + 낱말 → 덩어리 → 전체 단계 코치), 핵심 패턴 100(앞부분은 덩어리로, 뒷부분만 바꿔 말하기 — 패턴마다 예문 5·우리말 보고 말하기·내 문장 만들기·복습), 내 문장 연습, 구글 클라우드 목소리(선택). 같은 소스의 claude.ai 아티팩트 판은 Claude 목소리·Claude 음성 입력·Claude 저장소(기기 사이 이어짐)·내 문장 Claude 다듬기 | `speak/`(`node build.js 버전 --pages ../docs/speak`, 시험 `node speak/test/unit.js`·`node speak/test/e2e.js`·`node speak/test/e2e-artifact.js`) |
| `/apps/nihongo/` | 나란히 일본어 — 우리말과 같은 어순을 살린 일본어 학습: 하루 15분 단원(새 낱말 8·복습 일정·조사 고르기·문장 만들기·활용), 37단원 296낱말, 조사 15가지(우리말 조사와 짝·주의할 짝), 가나, 여러 사람 목소리(기기 목소리 중 가장 자연스러운 것·대화는 사람마다 다른 목소리·구글 클라우드 HD 목소리 고르기), 애니 자막으로 장면 듣기(읽기 사전·우리말 자막·영상 구간 재생) | `nihongo/`(`node build.js 버전 --pages ../docs/nihongo`) |
| `/apps/baduk/` | 바둑 배움터 — AI와 대국(9·13·19줄, 힌트·형세·계가·AI 복기), 규칙 배우기 12과, 수읽기 문제 18개 | `baduk/`(`node build.js 버전 --pages ../docs/baduk`) |
| `/apps/filefind/` | 파일 찾기 — 고른 폴더 안의 글자 파일(txt·sql·R·Rmd…)을 확장자를 골라 이름과 내용에서 찾기: 대소문자·단어·정규식, 문구/낱말 모두/하나라도(빼기), 한글 인코딩(UTF-8·UTF-16·EUC-KR) 저절로, 찾은 줄·파일 보기·CSV, 크롬·엣지는 폴더를 기억해 다시 열고 고친 파일도 다시 읽음(파일은 그 컴퓨터 안에서만) | `filefind/`(`node build.js 버전 --pages ../docs/filefind`) |
| `/apps/mal/` | Mal(말) 프로그래밍 — 영어 낱말 키워드의 쉬운 문법(`if … end`·`repeat i = 1 to 5`·`show`·`표 \| where … \| sort …`)으로 쓰고 파이썬으로 바뀌어 실행되는 언어: 한국어 오류 설명(빨간 펜), 표(엑셀·CSV)·그림·머신러닝(scikit-learn)·파일 자동화·Claude AI(`ai()`), 브라우저 편집기(Pyodide 엔진, 실행 중 묻기, 내 컴퓨터 폴더 연결, 파이썬 보기, AI 도우미)와 PC 실행기(`mal.py`) | `mal/`(`node build.js 버전 --pages ../docs/mal`, 시험 `python3 -m pytest mal/test`·`node mal/test/e2e.js`) |
| (윈도우 프로그램) | 유튜브 MP4 저장 — 유튜브 영상을 화질을 골라 MP4(또는 MP3)로 받기(yt-dlp 사용), 동영상 줄이기: MP4·MOV 등을 카톡 한도(300MB, 톡클라우드 1GB)·정한 크기·화질에 맞춰 H.264 MP4 로(FFmpeg) | `ytmp4/`(`./build.sh 버전` → `ytmp4/dist/*.exe`, 저장소에는 올리지 않음) |
| (윈도우 프로그램) | 길잡이 비서 — 집 PC에서 늘 켜져 있으면서 텔레그램으로 일을 받는 개인 AI 비서(Claude): 웹 검색·자료 모으기(Word 보고서), 비서 전용 크롬으로 식당·병원 예약(확정·결제 버튼은 텔레그램 승인), KTX·SRT 조회만, Gmail·네이버 메일(보내기는 승인)·네이버·구글 캘린더, 예약 작업·알림, 경마 예상(말혈통정보 출전마분석정보를 모아 내 출마표 예상기 HTML 로 계산), 당근 중고 매물 찾기·정리·새 매물 알림, 인터넷 최저가 확인·가격 알림, 장보기 비교·장바구니(결제는 직접)·광고 뺀 실사용 후기·보유 제품 궁합, 전화 대행(AI 음성 전화 — 걸기 전 승인, AI 비서라고 밝힘, 결과·통화기록 Word) | `agent/`(`./build.sh 버전` → `agent/dist/*.exe`, 저장소에는 올리지 않음; 시험 `npm test`) |

- 각 앱은 따로 설치되는 설치형 앱(PWA)이다. 서로의 범위 안에 두지 않으려고 `/apps/` 첫 화면(`docs/index.html`)은 manifest·서비스 워커 없이 링크만 둔다.
- 앱 화면의 서비스 워커는 자기 폴더 바로 아래 파일만 다룬다.
