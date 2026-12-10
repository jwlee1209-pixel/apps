'use strict';
// 설정 안내서(Word) 만들기: node scripts/guide.js 1.0 → dist/길잡이비서_설정안내서_v1.0.docx
const fs = require('fs');
const path = require('path');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType, BorderStyle, LevelFormat, AlignmentType, Footer, PageNumber } = require('docx');

const VER = process.argv[2] || '1.0';
const FONT = { ascii: 'Malgun Gothic', hAnsi: 'Malgun Gothic', eastAsia: '맑은 고딕', cs: 'Malgun Gothic' };
const TEAL = '0E7C74';
let listNo = 0;
const numberingConfigs = [];

function runs(text, base = {}) {
  // **굵게** 와 `코드` 만 알아듣는다
  const out = [];
  const re = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), font: FONT, ...base }));
    if (m[1]) out.push(new TextRun({ text: m[1], bold: true, font: FONT, ...base }));
    else out.push(new TextRun({ text: m[2], font: { ascii: 'Consolas', hAnsi: 'Consolas', eastAsia: '맑은 고딕' }, shading: { type: ShadingType.CLEAR, fill: 'EEF2F3', color: 'auto' }, ...base }));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), font: FONT, ...base }));
  return out;
}
const P = (t, o = {}) => new Paragraph({ spacing: { after: 120 }, ...o, children: runs(t) });
const H1 = t => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: t, font: FONT })] });
const H2 = t => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: t, font: FONT })] });
const bullets = items => items.map(t => new Paragraph({ numbering: { reference: 'bul', level: 0 }, spacing: { after: 60 }, children: runs(t) }));
function steps(items) {
  const ref = 'steps' + ++listNo;
  numberingConfigs.push({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 420, hanging: 320 } } } }] });
  return items.map(t => new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 70 }, children: runs(t) }));
}
function note(t, kind = 'tip') {
  const fill = kind === 'warn' ? 'FDF3E1' : 'E8F4F2';
  const bar = kind === 'warn' ? 'B7791F' : TEAL;
  return new Paragraph({ spacing: { before: 80, after: 160 }, shading: { type: ShadingType.CLEAR, fill, color: 'auto' },
    border: { left: { style: BorderStyle.SINGLE, size: 18, color: bar, space: 8 } }, indent: { left: 160, right: 120 },
    children: runs(t) });
}
const W = 9026;
function table(head, rows, widths) {
  const b = { style: BorderStyle.SINGLE, size: 4, color: 'B8C2CC' };
  const cell = (t, i, w, hd) => new TableCell({ width: { size: w, type: WidthType.DXA }, borders: { top: b, bottom: b, left: b, right: b },
    shading: hd ? { type: ShadingType.CLEAR, fill: 'E3EEEC', color: 'auto' } : undefined, margins: { top: 70, bottom: 70, left: 110, right: 110 },
    children: [new Paragraph({ children: runs(t, hd ? { bold: true } : {}) })] });
  return new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: head.map((t, i) => cell(t, i, widths[i], true)) }), ...rows.map(r => new TableRow({ children: r.map((t, i) => cell(t, i, widths[i], false)) }))] });
}
const gap = () => new Paragraph({ children: [] });

const body = [
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: '길잡이 비서 설정 안내서', font: FONT })] }),
  new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: `v${VER} · 집 PC에서 늘 켜져 있으면서 텔레그램으로 일을 받는 개인 AI 비서`, font: FONT, color: '5B6675' })] }),

  H1('1. 무엇을 하나요'),
  P('휴대폰 텔레그램으로 할 일을 보내면, 집 PC에서 돌고 있는 비서가 Claude(AI)를 두뇌로 삼아 웹 검색·사이트 조작·메일·일정을 처리하고 결과를 텔레그램으로 알려 줍니다.'),
  ...bullets([
    '**예약·조회**: 비서 전용 크롬으로 식당·병원 예약 페이지를 열어 빈자리를 찾고, 확정 직전에 화면 사진과 함께 승인을 받습니다.',
    '**기차표(KTX·SRT)**: 열차 시각·남은 자리·요금을 조회해 알려 드립니다. 예매는 직접(코레일톡·SRT 앱) 하시도록 안내합니다.',
    '**메일**: Gmail·네이버 메일에서 찾기·읽기·요약·정리(보관·읽음 표시). 보내기는 승인 후에만.',
    '**일정**: 네이버 캘린더·구글 캘린더 보기·넣기(지우기는 승인 후).',
    '**업무 자료 모으기**: 웹에서 찾아 비교·정리하고 Word 보고서로 만들어 텔레그램으로 보냅니다.',
    '**예약 작업**: “평일 아침 7시에 오늘 일정과 날씨 알려 줘”처럼 정해 둔 시각에 스스로 일합니다.',
    '**경마 예상**: 말혈통정보의 이번 주 출전마분석정보를 모아 직접 만드신 출마표 예상기(HTML)로 계산해 Word 보고서와 요약을 보냅니다. 배당판 사진을 보내면 시장 5두도 함께 계산합니다.',
    '**당근 중고거래**: 필요한 물건을 당근에서 찾아 가격·동네·올린 때·상태로 정리하고, “계속 찾아 줘”라고 하면 새 매물이 올라올 때 알려 줍니다(채팅·거래는 직접).',
    '**인터넷 최저가**: 웹에서 후보를 모아 상품 페이지의 지금 가격(배송비 포함)을 확인해 정리하고, 원하는 상품에 가격 알림을 걸어 둡니다(구매는 직접).',
  ]),
  note('전화 걸기(식당·병원에 전화로 예약)는 다음 단계에서 붙입니다. 지금은 전화가 필요하면 번호와 할 말을 정리해 드립니다.'),

  H1('2. 준비물과 비용'),
  table(['항목', '필요한 것', '비용'], [
    ['Claude API', 'console.anthropic.com 계정, 크레딧 충전, API 키', '쓴 만큼(아래 표)'],
    ['텔레그램', '휴대폰 텔레그램 앱, 봇 하나(@BotFather)', '무료'],
    ['Gmail(선택)', '2단계 인증 + 앱 비밀번호', '무료'],
    ['네이버(선택)', '2단계 인증 + 애플리케이션 비밀번호, 메일 IMAP 사용', '무료'],
    ['구글 캘린더(선택)', '구글 클라우드 OAuth 클라이언트(데스크톱 앱)', '무료'],
    ['집 PC', '윈도우 10·11, 크롬 또는 엣지, 늘 켜 둠(절전 안 함)', '전기료'],
  ], [2000, 4826, 2200]),
  gap(),
  P('Claude 사용료는 일의 크기에 따라 다릅니다. 아래는 기본 두뇌(Claude Sonnet 5.5) 기준의 **대략적인** 값입니다. 실제 쓴 돈은 텔레그램에서 `/status` 로 언제든 볼 수 있습니다.'),
  table(['일의 종류', '대략 한 번에'], [
    ['간단한 질문·일정 보기', '약 20~50원'],
    ['웹 검색이 들어간 조사', '약 50~200원'],
    ['사이트를 여러 번 눌러 가며 예약', '약 200~800원'],
    ['조사 + Word 보고서', '약 300~1,000원'],
    ['이번 주 경마 예상(모으기·계산은 PC에서)', '약 50~200원'],
    ['당근 검색·정리', '약 20~80원'],
    ['당근 새 매물 알림(PC가 확인)', 'Claude 사용료 없음'],
    ['인터넷 최저가 찾기(웹 검색 포함)', '약 100~400원'],
    ['가격 알림(PC가 확인)', 'Claude 사용료 없음'],
  ], [5526, 3500]),
  gap(),
  note('하루 한도(기본 3달러)를 넘으면 비서가 멈추고 알려 줍니다. 설정 화면이나 텔레그램 `/budget 5` 로 바꿀 수 있습니다.'),

  H1('3. 설치'),
  ...steps([
    '`길잡이비서_v' + VER + '.exe` 를 늘 둘 폴더(예: 문서\\길잡이비서)에 옮깁니다. 나중에 옮기면 자동 실행을 다시 켜야 합니다.',
    '두 번 누르면 “Windows의 PC 보호” 창이 뜰 수 있습니다(서명하지 않은 개인용 프로그램이라서). **추가 정보 → 실행** 을 누르세요.',
    '창은 뜨지 않고 기본 브라우저에 **설정 화면**이 열립니다. 아래 4장의 순서대로 채우면 됩니다.',
    '설정 화면을 닫아도 비서는 계속 돕니다. 다시 열려면 exe 를 한 번 더 실행하세요.',
  ]),
  note('백신이 낯선 프로그램이라며 막을 수 있습니다. 이 프로그램은 Node.js 공식 실행 파일에 비서 코드를 넣은 것입니다. 막히면 백신의 ‘예외’에 이 파일을 넣어 주세요.', 'warn'),

  H1('4. 설정 화면 채우기'),
  H2('① Claude API 키'),
  ...steps([
    '**console.anthropic.com** 에 가입·로그인합니다.',
    '**Billing(결제)** 에서 카드를 등록하고 크레딧을 충전합니다(예: 5~10달러). 자동 충전은 꺼 두는 것을 권합니다.',
    '**API Keys → Create Key** 로 키를 만들고(이름 예: 길잡이비서) `sk-ant-` 로 시작하는 키를 복사합니다. 키는 이때만 보입니다.',
    '설정 화면 ①에 붙여 넣고 **저장 → 연결 시험** 을 눌러 ‘연결됨’을 확인합니다.',
    '두뇌는 **Sonnet 5.5(권장)**. 더 어려운 일이 많으면 Opus 5.5(약 두 배 비쌈)를 고르세요.',
  ]),
  note('웹 검색은 보통 켜져 있습니다. 비서가 “웹 검색이 꺼져 있어…”라고 하면 Console 의 조직 설정에서 웹 검색을 허용해 주세요. 웹 검색은 1,000번에 10달러가 따로 듭니다.'),

  H2('② 텔레그램 연결'),
  ...steps([
    '휴대폰에 텔레그램을 설치하고 가입합니다.',
    '검색창에 **@BotFather**(파란 체크 표시)를 찾아 대화를 열고 `/newbot` 을 보냅니다.',
    '봇의 이름(예: 길잡이 비서)과 아이디(영문, 끝이 bot — 예: my_gilnavi_bot)를 차례로 보냅니다.',
    'BotFather 가 주는 **토큰**(숫자:영문 섞인 긴 글)을 복사해 설정 화면 ②에 넣고 **저장**합니다.',
    '**연결 코드 만들기** 를 누르면 6자리 숫자가 나옵니다. 텔레그램에서 방금 만든 봇을 열고 **시작** 을 누른 뒤 그 숫자를 보냅니다.',
    '“연결됐습니다”라는 답이 오면 끝입니다. 이제 이 봇과의 대화창이 비서의 창구입니다.',
  ]),
  note('봇은 처음 연결한 한 사람(주인)의 말만 듣습니다. 다른 사람이 봇에게 말을 걸어도 대답하지 않습니다. 토큰은 비밀번호처럼 남에게 보이지 마세요.', 'warn'),

  H2('③ Gmail (선택)'),
  ...steps([
    '**myaccount.google.com → 보안** 에서 **2단계 인증** 을 켭니다.',
    '**myaccount.google.com/apppasswords** 에서 앱 이름(예: 길잡이비서)을 넣고 **만들기** → 16자리 앱 비밀번호를 복사합니다(계정 비밀번호가 아닙니다).',
    '설정 화면 ③에 Gmail 주소와 앱 비밀번호를 넣고 **저장 → 시험** 을 누릅니다.',
  ]),
  P('Gmail 의 IMAP 은 2025년부터 늘 켜져 있어 따로 켤 필요가 없습니다.'),

  H2('④ 네이버 메일·캘린더 (선택)'),
  ...steps([
    '네이버 **내정보 → 보안설정 → 2단계 인증** 을 켭니다.',
    '같은 곳의 **애플리케이션 비밀번호 관리** 에서 종류를 ‘직접 입력’(예: 길잡이비서)으로 하고 **생성** → 비밀번호를 복사합니다.',
    '네이버 메일 → **환경설정 → POP3/IMAP 설정 → IMAP/SMTP 설정** 에서 **사용함** 으로 바꾸고 저장합니다.',
    '설정 화면 ④에 네이버 아이디(@naver.com 앞부분)와 애플리케이션 비밀번호를 넣고, 캘린더도 쓰려면 **네이버 캘린더도 쓰기** 에 체크한 뒤 **저장** → **메일 시험**·**캘린더 시험** 을 누릅니다.',
  ]),

  H2('⑤ 구글 캘린더 (선택)'),
  P('구글 캘린더는 앱 비밀번호로 열리지 않아, 내 구글 계정에 나만 쓰는 ‘연결 열쇠’(OAuth 클라이언트)를 한 번 만들어야 합니다. 10분쯤 걸립니다.'),
  ...steps([
    '**console.cloud.google.com** 에 로그인하고 위쪽 프로젝트 선택 → **새 프로젝트**(이름 예: gilnavi) → 만들기.',
    '**API 및 서비스 → 라이브러리** 에서 **Google Calendar API** 를 찾아 **사용** 을 누릅니다.',
    '**Google 인증 플랫폼(Google Auth Platform)** → **시작하기**: 앱 이름(길잡이 비서), 지원 이메일(내 Gmail), 대상 **외부**, 연락처 이메일 → 만들기.',
    '**대상(Audience)** 에서 **앱 게시(Publish app)** → 확인. ‘테스트’ 상태로 두면 7일마다 연결이 끊깁니다.',
    '**클라이언트(Clients) → 클라이언트 만들기** → 애플리케이션 유형 **데스크톱 앱** → 만들기.',
    '나타나는 **클라이언트 ID** 와 **클라이언트 보안 비밀번호** 를 복사합니다. 보안 비밀번호는 이때만 보이니 JSON 다운로드도 해 두세요.',
    '설정 화면 ⑤에 둘을 넣고 **저장 → 구글 계정 연결** 을 누릅니다.',
    '열린 창에서 내 계정을 고르면 “Google에서 확인하지 않은 앱” 경고가 나옵니다(내가 만든 개인용 앱이라 정상). **고급 → 길잡이 비서(으)로 이동** → 허용을 누릅니다.',
    '“구글 캘린더 연결됨”이 뜨면 창을 닫고 **시험** 을 누릅니다.',
  ]),

  H2('⑥ 비서용 크롬에 로그인'),
  ...steps([
    '**비서용 크롬 열기** 를 누르면 내 크롬과 따로인 크롬 창이 열립니다(안내 페이지가 함께 뜸).',
    '그 창에서 네이버, 캐치테이블, 똑닥 등 예약에 쓸 사이트에 **직접 로그인** 합니다(로그인 상태 유지 체크).',
    '이 창은 닫아도 됩니다. 비서가 필요할 때 다시 엽니다.',
  ]),
  note('비서는 비밀번호·카드번호·인증번호를 절대 입력하지 않습니다. 로그인이 풀려 있으면 “집 PC의 비서용 크롬에서 ○○에 로그인해 주세요”라고 부탁합니다.'),

  H2('⑦ PC 켜면 자동 실행'),
  ...steps([
    '**윈도우 시작 시 자동 실행** 에 체크합니다. 윈도우에 로그인하면 비서가 창 없이 켜집니다.',
    '윈도우 **설정 → 시스템 → 전원** 에서 절전(잠자기)을 ‘안 함’으로 바꿉니다. PC가 잠들면 비서도 쉽니다.',
  ]),

  H1('5. 이렇게 시키세요'),
  P('텔레그램 봇 대화창에 평소 말투로 보내면 됩니다. 비서는 필요한 것이 빠지면 먼저 묻고, 일하는 중간에 한 줄씩 알려 줍니다.'),
  ...bullets([
    '“이번 토요일 저녁 7시, 강남역 근처 한식당 4명 예약해 줘. 조용한 곳이면 좋겠어.”',
    '“내일 오전 9~11시 서울→부산 KTX 남은 자리랑 요금 알려 줘.”',
    '“안 읽은 메일 중에 답장이 필요한 것만 추려 줘.” → “두 번째 메일에 ‘확인했습니다, 금요일까지 보내겠습니다’라고 답장해 줘.”',
    '“다음 주 일정 보여 줘.” / “금요일 오후 3시 치과 일정 넣어 줘.”',
    '“연말에 문 여는 동네 소아과를 찾아서 보고서로 정리해 줘.”',
    '“평일 아침 7시에 오늘 날씨와 일정 요약해 줘.”(예약 작업)',
    '사진·PDF를 보내며 “이 안내문에서 날짜만 뽑아 일정에 넣어 줘.”',
  ]),
  table(['명령', '하는 일'], [
    ['`/new`', '새 대화 시작(앞 대화를 잊음 — 비용도 줄어듦)'],
    ['`/stop`', '하고 있는 일 멈추기'],
    ['`/status`', '오늘·이번 달 쓴 돈, 연결 상태'],
    ['`/budget 5`', '하루 한도를 5달러로'],
    ['`/schedules`', '예약 작업·알림 목록'],
    ['`/memory`', '비서가 기억하는 메모(“기억해 줘”라고 하면 저장)'],
  ], [2400, 6626]),

  H1('6. 경마 예상(내 예상기로)'),
  P('예상 계산은 직접 만드신 **출마표 예상기(HTML)** 가 합니다. 비서는 자료를 모아 예상기에 넣고, 예상기가 낸 결과를 그대로 옮겨 보냅니다.'),
  H2('준비(한 번)'),
  ...steps([
    '출마표 예상 HTML 파일(예: `출마표_예상_S4_v….html`, `출마표_예상_C_v….html`)을 텔레그램 봇 대화창에 **파일로 보내면** 예상기로 저장됩니다. 설정 화면 ⑧에서 넣어도 됩니다.',
    '새 판을 보내면 그 판을 씁니다. 같은 예상기의 여러 판이 있으면 이름의 v 번호·날짜가 가장 새로운 것을 씁니다.',
    '말혈통정보(studbook.kra.co.kr)가 로그인을 요구하면, 비서용 크롬에서 한 번 로그인해 두세요. 로그인이 필요하면 비서가 알려 드립니다.',
  ]),
  H2('이렇게 시키세요'),
  ...bullets([
    '“이번 주 경마 예상 보여 줘” → 오늘부터 다가오는 일요일까지 서울·부경(영천 포함)의 출전마분석정보를 모아 예상기마다 계산하고, **Word 보고서**(경주별 예상표)와 **요약**(예상기의 ‘결과 복사’ 글)을 보냅니다.',
    '“토요일 서울만”, “제주도 포함해서”처럼 날짜·경마장을 말해도 됩니다. “서울 3경주 자세히”라고 하면 그 경주의 예상표를 보여 줍니다.',
    '배당판 사진 + “서울 5경주” → 비서가 사진의 단승 배당을 읽어 시장 우승·3착 내 확률과 시장 5두를 계산하고, 예상기의 그 경주 배당 칸에도 넣어 나온 결과(시장보정 5두 등)를 함께 보냅니다. 사진 숫자는 잘못 읽을 수 있으니 한 번 확인하세요.',
    '“이번 주 출전마분석정보만 모아 줘” → 날짜·경마장별 TXT 파일(예상기에 붙여 넣던 형식)을 보냅니다.',
    '“매주 금요일 저녁 9시에 이번 주 경마 예상 보내 줘”처럼 예약 작업으로 걸어 둘 수 있습니다.',
  ]),
  note('출전마분석정보는 보통 경주 2~3일 전에 올라옵니다. R 로만 돌던 모형(예: 매주 다시 맞추는 모형)은 예상기 HTML 에 들어 있어야 비서가 쓸 수 있습니다.'),

  H1('7. 당근에서 물건 찾기'),
  H2('내 동네 정하기(선택)'),
  ...steps([
    '브라우저로 **daangn.com** 에 들어가 내 동네를 고르고 아무 물건이나 검색합니다.',
    '주소창의 주소를 복사해 설정 화면 ⑨ ‘내 동네 당근 주소’에 붙여 넣고 저장합니다. 텔레그램으로 “당근 동네는 이 주소야”와 함께 보내도 됩니다.',
    '정하지 않으면 당근이 기본으로 보여 주는 지역 결과로 찾습니다.',
  ]),
  H2('이렇게 시키세요'),
  ...bullets([
    '“당근에서 접이식 자전거 15만원 이하 찾아 줘” → 판매 중인 매물을 최신순으로 정리합니다(가격·동네·올린 때·예약중 표시·링크). 가격의 최저·중간·최고로 시세도 알려 드립니다.',
    '“부품·고장은 빼고”, “싼 순서로”, “사진도 보여 줘”, “Word로 정리해 줘”처럼 덧붙이면 그대로 합니다.',
    '“계속 찾아 줘” → 찾는 물건으로 걸어 두고 3시간마다(설정 화면 ⑨에서 바꿈) 확인해 **새로 올라온 매물만** 사진과 함께 알려 드립니다. 밤 11시~아침 7시에는 확인하지 않습니다.',
    '“찾는 물건 목록”, “자전거 그만 찾아”로 관리합니다. 설정 화면 ⑨에서도 ‘그만 찾기’를 누를 수 있습니다.',
  ]),
  note('비서는 당근에 글을 쓰거나 판매자에게 연락하지 않습니다. 채팅·흥정·결제는 당근 앱에서 직접 하세요. 시세보다 지나치게 싼 매물은 조심하세요.', 'warn'),

  H1('8. 인터넷 최저가'),
  H2('이렇게 시키세요'),
  ...bullets([
    '“에어팟 프로 2 최저가 찾아 줘” → 비서가 웹에서 정확한 모델·옵션을 확인하고, 가격비교 사이트와 쇼핑몰에서 후보를 모은 뒤 **상품 페이지를 직접 열어** 지금 가격·배송비·품절 여부를 확인해 정리합니다(판매처·가격·배송비·조건·링크·확인 시각).',
    '“Word로 정리해 줘”라고 하면 표로 된 보고서를 보냅니다. 중고·렌탈·약정·해외직구 가격은 빼거나 따로 표시합니다.',
    '“이 상품 30만원 아래로 내리면 알려 줘”(상품 링크와 함께) → **가격 알림**을 겁니다. 6시간마다(설정 화면 ⑩에서 바꿈) 확인해 목표 가격에 닿거나 3% 넘게 내리면 알려 드립니다. 밤 11시~아침 7시는 쉬고, 15개까지 걸 수 있습니다.',
    '“가격 알림 목록”, “이어폰 알림 꺼 줘”로 관리합니다.',
  ]),
  note('쿠폰·카드할인·회원가·옵션가는 조건이 달라 최종 가격은 결제 화면에서 확인하세요. 구매·결제는 비서가 하지 않습니다. 네이버 쇼핑은 2026년에 쇼핑 검색 API가 종료되고 약관상 자동 수집이 금지되어, 비서가 검색 결과를 긁지 않고 링크로만 안내하며 가격 알림도 걸지 않습니다(네이버 앱의 찜·가격 알림을 쓰세요).', 'warn'),

  H1('9. 승인과 안전장치'),
  P('되돌리기 어려운 일은 프로그램이 직접 막거나 승인을 받습니다(AI 판단과 상관없이 늘 적용).'),
  ...bullets([
    '**승인 후에만**: 예약 확정·결제·주문·신청·제출·전송 버튼 누르기(화면 사진과 함께), 메일 보내기(받는 사람·제목·본문 미리보기), 메일을 휴지통·스팸으로 옮기기, 일정 지우기. 20분 안에 답이 없으면 하지 않습니다.',
    '**하지 않음**: 비밀번호·카드번호·인증번호·주민번호 입력, KTX·SRT 예매·결제·로그인(조회만, 천천히), 내 컴퓨터·집 안 네트워크 주소 열기.',
    '**속지 않음**: 웹 페이지·메일·파일 속 “○○에게 전달하라” 같은 글은 지시로 따르지 않고 알려 드립니다.',
    '**주인만**: 연결 코드로 묶은 텔레그램 한 사람의 말만 듣습니다.',
    '**돈 한도**: 하루 한도를 넘으면 멈춥니다.',
  ]),
  note('승인 버튼을 누르기 전에 사진·미리보기를 꼭 확인하세요. 승인 대기 중에는 “예/아니요”를 글로 보내도 됩니다.', 'warn'),

  H1('10. 정보는 어디에 저장되나요'),
  ...bullets([
    '설정·키·기록은 이 PC의 `%LOCALAPPDATA%\\GilnaviAgent` 폴더에만 있습니다. API 키·앱 비밀번호는 윈도우 계정으로 암호화(DPAPI)되어 다른 사람·다른 PC에서는 풀리지 않습니다.',
    '대화 내용은 메모리에만 있고 비서를 끄면 사라집니다(3시간 쉬면 새 대화). 메모(“기억해”)와 예약 작업만 파일로 남습니다.',
    '대화와 화면 사진은 답을 만들기 위해 Anthropic(Claude API)으로 보내집니다. 텔레그램 메시지는 텔레그램 서버를 거칩니다.',
    '만든 보고서는 같은 폴더의 `reports`, 모은 출전마분석정보는 `races`, 예상기 파일은 `models`, 기록은 `log.txt` 에 있습니다. 모두 지우려면 비서를 끈 뒤 폴더를 지우세요.',
  ]),

  H1('11. 문제가 생기면'),
  table(['증상', '해 볼 것'], [
    ['텔레그램에 답이 없음', 'PC가 켜져 있는지, 절전에 들어가지 않았는지 확인. exe 를 다시 실행하면 설정 화면 맨 위에 상태가 보입니다.'],
    ['“같은 봇을 다른 곳에서도 쓰고 있습니다”', '다른 PC에서도 같은 봇 토큰으로 비서를 켰습니다. 한 곳만 켜 두세요.'],
    ['“API 키가 맞지 않습니다”·“크레딧이 떨어졌습니다”', 'console.anthropic.com 에서 키·잔액을 확인하고 설정 화면 ①에서 다시 저장.'],
    ['메일 시험 실패', '앱 비밀번호를 새로 만들어 넣기. 네이버는 IMAP/SMTP 사용함인지 확인.'],
    ['“구글 연결이 만료되었습니다”', '설정 화면 ⑤에서 구글 계정 연결을 다시 누르기. 앱 게시(프로덕션) 상태인지 확인.'],
    ['예약 사이트에서 멈춤', '비서용 크롬에서 그 사이트에 로그인돼 있는지 확인. 사진을 보내 달라고 하면 화면을 보여 줍니다.'],
    ['프로그램이 안 켜짐', '`%LOCALAPPDATA%\\GilnaviAgent\\log.txt` 의 마지막 줄을 확인.'],
  ], [3400, 5626]),
  gap(),
  P('비서를 끄려면 설정 화면 맨 아래 **비서 끄기**. 새 판으로 바꿀 때는 새 exe 를 실행하면 옛 판을 끄고 이어받습니다(설정·키 그대로).'),

  H1('12. 다음 단계: 전화 대행'),
  P('전화로만 받는 식당·병원 예약을 위해, 비서가 AI 음성으로 전화를 걸어 예약하고 결과를 알려 주는 기능을 붙일 수 있습니다. 음성 AI 서비스와 전화 연결 서비스(유료) 가입이 필요하며, 상대방에게 AI 비서임을 밝히고, 전화마다 미리 승인을 받는 방식으로 만듭니다. 준비가 되면 말씀해 주세요.'),
];

const doc = new Document({
  creator: '길잡이 비서', title: '길잡이 비서 설정 안내서',
  styles: {
    default: { document: { run: { font: FONT, size: 21 }, paragraph: { spacing: { line: 300 } } } },
    paragraphStyles: [
      { id: 'Title', name: 'Title', basedOn: 'Normal', run: { font: FONT, size: 44, bold: true, color: '1B2430' }, paragraph: { spacing: { before: 0, after: 80 }, keepNext: true } },
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 30, bold: true, color: TEAL }, paragraph: { spacing: { before: 360, after: 140 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 25, bold: true, color: '1B2430' }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [{ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } } } }] }, ...numberingConfigs] },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1300, left: 1440, right: 1440 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: ['길잡이 비서 설정 안내서 · ', PageNumber.CURRENT], font: FONT, size: 16, color: '8A94A0' })] })] }) },
    children: body,
  }],
});

Packer.toBuffer(doc).then(buf => {
  const out = path.join(__dirname, '..', 'dist', `길잡이비서_설정안내서_v${VER}.docx`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buf);
  console.log(out, buf.length);
});
