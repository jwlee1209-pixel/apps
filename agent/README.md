# 길잡이 비서 (윈도우 프로그램)

집 PC에서 창 없이 늘 켜져 있으면서 **텔레그램**으로 일을 받는 개인 AI 비서(피클 같은 것). 두뇌는 Claude API(기본 Sonnet 5.5), 손발은 아래 도구.

| 도구 | 내용 |
|---|---|
| 웹 | Claude 웹 검색(서버 도구) + `read_url`(본문 읽기) |
| 비서용 크롬 | 전용 프로필 크롬·엣지를 CDP 로 조작: 열기·목록([번호])·누르기·입력·고르기·스크롤·뒤로·글 읽기·화면 사진·대화상자 |
| 메일 | Gmail·네이버 IMAP(찾기·읽기·읽음·옮기기)·SMTP(보내기) — 앱 비밀번호 |
| 일정 | 네이버 캘린더(CalDAV, `tsdav`)·구글 캘린더(REST, OAuth 데스크톱 앱 + PKCE, 루프백) |
| 보고서 | Word(.docx, 맑은 고딕) 만들어 텔레그램으로 보내기 |
| 예약 작업 | 한 번·매일·평일·매주·매달(한국 시간), 알림 또는 비서 작업 |
| 메모 | “기억해” → 시스템 안내에 붙음 |

## 안전장치(코드로 강제)
- 승인(텔레그램 버튼, 20분 지나면 취소): 결제·예약 확정·신청·제출·전송 같은 버튼(화면 사진 첨부), 확인 대화상자, 메일 보내기(미리보기), 휴지통·스팸 옮기기, 일정 지우기.
- 막음: 비밀번호·카드·인증번호·주민번호 칸 입력, KTX·SRT(letskorail·korail·srail) 예매·결제·로그인(조회만, 4초 간격·20번까지), 내 컴퓨터·사설망 주소, 보고서 폴더 밖 파일 첨부.
- 주인 한 사람: 설정 화면의 6자리 코드(30분, 틀리면 5번까지)로 짝 맺은 텔레그램 대화만 듣는다.
- 하루 한도(기본 3달러, `/budget`), 대화는 메모리에만(3시간 쉬면 새 대화), 옛 화면 사진은 2장만 남김, 프롬프트 캐시.
- 설정 화면: `127.0.0.1` 만, 실행마다 새 토큰(`X-Token`), Host 검사, 비밀 값은 끝 4자만 보임. 비밀 값은 DPAPI(현재 사용자)로 암호화해 `%LOCALAPPDATA%\GilnaviAgent\secrets.dat`.

## 만들기·시험
```bash
cd agent
npm ci
npm test                 # 가짜 Claude·텔레그램, 헤드리스 크로미움, 가짜 IMAP·SMTP, Radicale(CalDAV), 가짜 구글
./build.sh 1.0           # → dist/길잡이비서_v1.0.exe (저장소에는 올리지 않음)
node scripts/guide.js 1.0  # → dist/길잡이비서_설정안내서_v1.0.docx
```
- `build.sh`: esbuild 로 한 파일 → Node 22 SEA blob → npm `node-win-x64@22.23.5` 의 node.exe(OpenJS Foundation Authenticode 서명 확인 후 sha256 고정)에 postject 로 주입 → resedit 로 서명 떼고 아이콘·버전 → PE 서브시스템을 GUI 로(검은 창 없음) → `scripts/check-exe.py` 로 점검.
- 개발 실행: `node src/entry.js` (데이터 폴더는 `GILNAVI_AGENT_HOME` 으로 바꿀 수 있음).
- Claude API 는 `anthropic-version: 2026-10-21`(temperature 등은 보내지 않음), 웹 검색이 꺼진 조직이면 빼고 다시 부른다. `pause_turn` 은 같은 assistant 차례에 이어 붙인다.
- 전화 대행(음성 AI + 전화 연결)은 다음 단계.
