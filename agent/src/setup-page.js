'use strict';
// 설정 화면 HTML(한 파일). 값은 모두 textContent 로 넣는다(메일 제목 등 외부 글이 섞일 수 있음).
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
:root{--ink:#1b2430;--sub:#5b6675;--line:#dfe3e8;--rail:#cfd6dd;--go:#0e7c74;--go2:#0a5f59;--ok:#1f8a4c;--warn:#b7791f;--bad:#c2410c;--bg:#fff;--soft:#f3f6f7}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 "Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif}
main{max-width:780px;margin:0 auto;padding:28px 20px 60px}
header{display:flex;flex-wrap:wrap;align-items:baseline;gap:8px 18px;margin-bottom:6px}
h1{font-size:26px;margin:0;letter-spacing:-.5px}
.ver{color:var(--sub);font-size:13px}
.bar{display:flex;flex-wrap:wrap;gap:6px 14px;color:var(--sub);font-size:14px;margin:4px 0 26px}
.bar b{color:var(--ink);font-weight:600}
.route{position:relative;margin:0;padding:0;list-style:none}
.route:before{content:"";position:absolute;left:15px;top:14px;bottom:14px;width:3px;background:var(--rail);border-radius:2px}
.stop{position:relative;padding:0 0 30px 52px}
.dot{position:absolute;left:3px;top:2px;width:27px;height:27px;border-radius:50%;background:#fff;border:3px solid var(--rail);display:grid;place-items:center;font-size:13px;font-weight:700;color:var(--sub)}
.stop.done .dot{background:var(--ok);border-color:var(--ok);color:#fff}
.stop.todo .dot{border-color:var(--warn);color:var(--warn)}
h2{font-size:18px;margin:0 0 2px}
.state{font-size:13px;color:var(--sub);margin-bottom:10px}
.stop.done .state{color:var(--ok)}
.help{font-size:13.5px;color:var(--sub);margin:0 0 10px;padding-left:0}
.help li{margin:2px 0 2px 18px}
.help a,.foot a{color:var(--go)}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
label.f{display:flex;flex-direction:column;gap:3px;font-size:13px;color:var(--sub);flex:1 1 220px}
input[type=text],input[type=password],input[type=number],select{font:inherit;color:var(--ink);padding:9px 11px;border:1px solid var(--line);border-radius:8px;background:#fff;min-width:0}
input:focus,select:focus,button:focus-visible{outline:3px solid rgba(14,124,116,.35);outline-offset:1px}
button{font:inherit;font-size:14.5px;padding:9px 15px;border-radius:8px;border:1px solid var(--go);background:var(--go);color:#fff;cursor:pointer}
button:hover{background:var(--go2)}
button.plain{background:#fff;color:var(--go)}
button.plain:hover{background:var(--soft)}
button.danger{background:#fff;color:var(--bad);border-color:#e7b9a5}
button:disabled{opacity:.55;cursor:default}
.msg{font-size:13.5px;min-height:1em;white-space:pre-line;flex:1 1 200px}
.msg.long{flex-basis:100%;padding:8px 12px;border-radius:6px;background:#f2f8f6;border-left:3px solid var(--ok)}
.msg.bad.long{background:#fdf1ec;border-left-color:var(--bad)}
details.how{margin:2px 0 12px;border:1px solid var(--line);border-radius:10px;background:var(--soft)}
details.how>summary{cursor:pointer;padding:8px 12px;font-size:14px;font-weight:600;color:var(--go);list-style:none}
details.how>summary::-webkit-details-marker{display:none}
details.how>summary:before{content:"▸";display:inline-block;width:1.1em}
details.how[open]>summary:before{content:"▾"}
details.how>summary:focus-visible{outline:3px solid rgba(14,124,116,.35);outline-offset:1px;border-radius:10px}
.howb{padding:0 16px 12px;font-size:13.5px;line-height:1.65}
.howb p{margin:4px 0 8px}
.howb h4{font-size:14px;margin:14px 0 2px}
.howb h4 span{font-weight:400;color:var(--sub);font-size:12.5px;margin-left:6px}
.howb ol,.howb ul{margin:4px 0 6px;padding-left:22px}
.howb li{margin:3px 0}
.howb a{color:var(--go)}
.alert{margin:0 0 16px;padding:12px 14px;border-radius:10px;border:1px solid var(--line);background:#fff}
.alert .it{margin:0 0 8px;padding-left:10px;border-left:3px solid var(--ok)}
.alert .it.bad{border-left-color:var(--bad)}
.alert .it b{display:block;font-size:14.5px}
.alert .it span{font-size:13.5px;color:var(--sub);white-space:pre-line}
.diag table{border-collapse:collapse;font-size:12.5px;margin:6px 0 10px}
.diag td,.diag th{border-bottom:1px solid var(--line);padding:3px 10px 3px 0;text-align:left;font-weight:400}
.diag th{color:var(--sub)}
.diag pre{font-size:12px;white-space:pre-wrap;word-break:break-all;background:#fff;border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin:4px 0}

.msg.ok{color:var(--ok)}.msg.bad{color:var(--bad)}
.code{font:700 34px/1.1 Consolas,"Malgun Gothic",monospace;letter-spacing:6px;padding:10px 16px;border:2px dashed var(--go);border-radius:10px;display:inline-block;margin:6px 0}
.check{display:flex;gap:8px;align-items:center;font-size:14px}
.mono{font-family:Consolas,monospace;font-size:12.5px;background:var(--soft);padding:2px 6px;border-radius:5px;word-break:break-all}
.log{list-style:none;margin:0;padding:0;font-size:13px;border-top:1px solid var(--line)}
.log li{display:flex;gap:10px;padding:6px 2px;border-bottom:1px solid var(--line)}
.log time{color:var(--sub);flex:none;width:92px}
.log .k{flex:none;width:58px;color:var(--go);font-weight:600}
h3{font-size:16px;margin:34px 0 8px}
.foot{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:30px;color:var(--sub);font-size:13px}
@media (max-width:520px){main{padding:18px 14px 40px}.stop{padding-left:44px}.log time{width:70px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;

function html(token) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>길잡이 비서 — 설정</title><style>${CSS}</style></head><body><main>
<header><h1>길잡이 비서</h1><span class="ver" id="ver"></span></header>
<div class="alert" id="health" hidden></div>
<div class="bar" id="bar"></div>
<ol class="route">
<li class="stop" id="s1"><span class="dot">1</span><h2>Claude API 키</h2><div class="state"></div>
 <ul class="help"><li><a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> → API Keys → Create Key 로 만든 키(sk-ant-…)를 넣으세요.</li><li>Billing 에서 크레딧을 충전해야 쓸 수 있습니다. 하루 한도를 넘으면 비서가 멈춥니다.</li></ul>
 <div class="row"><label class="f">API 키<input type="password" id="anthropicKey" autocomplete="off"></label></div>
 <div class="row"><label class="f">두뇌(모델)<select id="model"><option value="claude-sonnet-5-6">Claude Sonnet 5.6 (권장·저렴)</option><option value="claude-opus-5-6">Claude Opus 5.6 (가장 똑똑·두 배 값)</option><option value="claude-sonnet-5-5">Claude Sonnet 5.5 (이전 판·5.6과 같은 값)</option><option value="claude-opus-5-5">Claude Opus 5.5 (이전 판·5.6과 같은 값)</option></select></label>
 <label class="f">하루 한도(달러)<input type="number" id="dailyBudgetUsd" min="0.5" max="100" step="0.5"></label>
 <label class="f">부를 이름<input type="text" id="ownerName" placeholder="예: 길동"></label></div>
 <div class="row"><button data-save="1">저장</button><button class="plain" data-test="claude">연결 시험</button><span class="msg" id="m1"></span></div></li>

<li class="stop" id="s2"><span class="dot">2</span><h2>텔레그램 연결</h2><div class="state"></div>
 <ul class="help"><li>텔레그램에서 <b>@BotFather</b> 를 찾아 <span class="mono">/newbot</span> → 봇 이름·아이디를 정하면 토큰(123456:ABC…)을 줍니다.</li><li>토큰을 저장한 뒤 ‘연결 코드 만들기’를 누르고, 내 봇에게 그 6자리 숫자를 보내면 끝입니다.</li></ul>
 <div class="row"><label class="f">봇 토큰<input type="password" id="telegramToken" autocomplete="off"></label></div>
 <div class="row"><button data-save="2">저장</button><button class="plain" data-test="telegram">시험</button><button class="plain" id="pair">연결 코드 만들기</button><button class="danger" id="unpair" hidden>연결 끊기</button><span class="msg" id="m2"></span></div>
 <div id="pairbox" hidden><div class="code" id="code"></div><div class="help" id="pairhow"></div></div></li>

<li class="stop" id="s3"><span class="dot">3</span><h2>Gmail</h2><div class="state"></div>
 <ul class="help"><li>구글 계정 → 보안 → 2단계 인증을 켠 뒤 <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">앱 비밀번호</a>를 만들어 16자리를 넣으세요(계정 비밀번호가 아님).</li><li>Gmail 의 IMAP 은 늘 켜져 있어 따로 켤 필요가 없습니다.</li></ul>
 <details class="how" id="how3"><summary>설정 방법 자세히 보기 — 처음이거나 시험이 실패할 때</summary><div class="howb">
 <ol><li><a href="https://myaccount.google.com/signinoptions/two-step-verification" target="_blank" rel="noopener">구글 2단계 인증</a>을 켭니다. 이미 켜져 있으면 건너뛰세요.</li>
 <li><a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noopener">앱 비밀번호</a> 페이지에서 앱 이름(예: 길잡이비서)을 넣고 <b>만들기</b>를 누릅니다.</li>
 <li>나온 16자리(4글자씩 네 묶음)를 복사해 위 칸에 Gmail 주소와 함께 넣고 <b>저장 → 시험</b>을 누릅니다. 띄어쓰기가 섞여도 괜찮습니다.</li></ol>
 <h4>시험이 실패하면</h4>
 <ul><li>앱 비밀번호 페이지에서 ‘설정을 사용할 수 없다’는 안내가 나오면 2단계 인증이 꺼져 있거나, 회사·학교 계정이거나, 고급 보호 프로그램을 쓰는 계정입니다.</li>
 <li><b>“로그인을 거부했습니다”</b>: 구글 계정 비밀번호가 아니라 앱 비밀번호를 넣었는지 보세요. 구글 비밀번호를 바꾸면 앱 비밀번호가 모두 취소되니 새로 만들어 넣으세요.</li>
 <li><b>“연결하지 못했습니다”</b>: 인터넷 연결과 백신·방화벽을 확인하세요.</li></ul></div></details>
 <div class="row"><label class="f">Gmail 주소<input type="text" id="gmailAddress" placeholder="name@gmail.com"></label><label class="f">앱 비밀번호<input type="password" id="gmailAppPassword" autocomplete="off"></label></div>
 <div class="row"><button data-save="3">저장</button><button class="plain" data-test="gmail">시험</button><span class="msg" id="m3"></span></div></li>

<li class="stop" id="s4"><span class="dot">4</span><h2>네이버 메일·캘린더</h2><div class="state"></div>
 <ul class="help"><li>필요한 것 두 가지: 네이버 <b>애플리케이션 비밀번호</b>(로그인 비밀번호가 아님)와, 네이버 메일 환경설정의 <b>IMAP/SMTP 사용함</b>.</li><li>처음이면 아래 ‘설정 방법 자세히 보기’를 순서대로 따라 하세요.</li></ul>
 <details class="how" id="how4"><summary>설정 방법 자세히 보기 — 처음이거나 시험이 실패할 때</summary><div class="howb">
 <p>준비물: 휴대폰에 설치한 <b>네이버 앱</b>(같은 아이디로 로그인). 순서대로 하면 10분쯤 걸립니다.</p>
 <h4>가. 2단계 인증 켜기<span>이미 켜져 있으면 건너뛰세요</span></h4>
 <ol><li>PC에서 네이버에 로그인하고 <a href="https://nid.naver.com/" target="_blank" rel="noopener">내정보</a>를 엽니다.</li>
 <li><b>보안설정</b>에서 <b>2단계 인증</b>을 설정합니다.</li>
 <li>휴대폰 네이버 앱에 온 알림에서 확인을 누르고, PC에서 비밀번호를 한 번 더 넣으면 끝납니다.</li></ol>
 <h4>나. 애플리케이션 비밀번호 만들기</h4>
 <ol><li>내정보 → <b>보안설정</b> → 2단계 인증의 <b>관리</b>를 누르고 비밀번호를 다시 확인합니다.</li>
 <li><b>애플리케이션 비밀번호</b> 칸에서 종류를 하나 고릅니다. 무엇을 골라도 됩니다.</li>
 <li><b>생성</b>을 누르면 영문·숫자로 된 비밀번호가 나옵니다. <b>바로 복사</b>하세요. 창을 닫으면 다시 볼 수 없습니다.</li></ol>
 <h4>다. 네이버 메일에서 IMAP 켜기<span>가장 많이 빠뜨리는 단계</span></h4>
 <ol><li><a href="https://mail.naver.com/" target="_blank" rel="noopener">네이버 메일</a>에서 왼쪽 아래 <b>환경설정</b>(톱니바퀴)을 누릅니다.</li>
 <li>위쪽 <b>POP3/IMAP 설정</b> 탭에서 <b>IMAP/SMTP 설정</b> 탭을 엽니다.</li>
 <li><b>IMAP/SMTP 사용</b>을 <b>사용함</b>으로 바꾸고 맨 아래 <b>저장</b>을 누릅니다.</li></ol>
 <h4>라. 여기에 넣고 시험하기</h4>
 <ol><li>네이버 아이디(@naver.com 앞부분)와 복사한 애플리케이션 비밀번호를 넣습니다. 띄어쓰기가 섞여도 괜찮습니다.</li>
 <li>캘린더도 쓰려면 <b>네이버 캘린더도 쓰기</b>에 체크합니다. 메일과 같은 비밀번호를 씁니다.</li>
 <li><b>저장</b>을 누른 뒤 <b>메일 시험</b>과 <b>캘린더 시험</b>을 누릅니다.</li></ol>
 <h4>시험이 실패하면</h4>
 <ul><li><b>“아이디와 비밀번호는 … 맞습니다. 메일 쪽 설정만 남았습니다”</b>: 다 단계(IMAP/SMTP 사용함 → 저장)를 다시 해 보세요.</li>
 <li><b>“아이디나 비밀번호가 맞지 않습니다”</b>: 로그인 비밀번호를 넣지 않았는지, 아이디 철자가 맞는지 보세요. 헷갈리면 나 단계에서 애플리케이션 비밀번호를 새로 만들어 넣으세요.</li>
 <li><b>“연결하지 못했습니다”</b>: 인터넷 연결과 백신·방화벽을 확인하세요.</li>
 <li><b>“네이버 캘린더 주소를 찾지 못했습니다”</b>: 아래에 나온 서버 응답을 캡처해 보내 주세요. 메일은 캘린더와 따로 동작합니다.</li>
 <li>VPN을 쓰는 PC라면 내정보 → 보안설정의 <b>해외 로그인 차단</b>에 막힐 수 있습니다.</li></ul></div></details>
 <div class="row"><label class="f">네이버 아이디<input type="text" id="naverId" placeholder="아이디(@naver.com 앞)"></label><label class="f">애플리케이션 비밀번호<input type="password" id="naverAppPassword" autocomplete="off"></label></div>
 <label class="check"><input type="checkbox" id="naverCal"> 네이버 캘린더도 쓰기</label>
 <div class="row"><button data-save="4">저장</button><button class="plain" data-test="naver">메일 시험</button><button class="plain" data-test="naverCal">캘린더 시험</button><span class="msg" id="m4"></span></div></li>

<li class="stop" id="s5"><span class="dot">5</span><h2>구글 캘린더</h2><div class="state"></div>
 <ul class="help"><li>구글 클라우드 콘솔에서 Calendar API 를 켜고 <b>OAuth 클라이언트(데스크톱 앱)</b>를 만들어 ID·보안 비밀을 넣으세요(안내서 참고). 보안 비밀은 만들 때 한 번만 보이니 바로 복사해 두세요.</li><li>OAuth 동의 화면은 ‘프로덕션’으로 게시해야 연결이 7일 뒤 끊기지 않습니다.</li></ul>
 <details class="how" id="how5"><summary>설정 방법 자세히 보기 — 10분쯤 걸립니다</summary><div class="howb">
 <p>구글 캘린더는 앱 비밀번호로 열리지 않아, 내 구글 계정에 나만 쓰는 연결 열쇠(OAuth 클라이언트)를 한 번 만들어야 합니다.</p>
 <ol><li><a href="https://console.cloud.google.com/" target="_blank" rel="noopener">구글 클라우드 콘솔</a>에 로그인하고 위쪽 프로젝트 선택 → <b>새 프로젝트</b>(이름 예: gilnavi) → 만들기.</li>
 <li><b>API 및 서비스 → 라이브러리</b>에서 <b>Google Calendar API</b>를 찾아 <b>사용</b>을 누릅니다.</li>
 <li><b>Google 인증 플랫폼</b> → <b>시작하기</b>: 앱 이름(길잡이 비서), 지원 이메일(내 Gmail), 대상 <b>외부</b>, 연락처 이메일 → 만들기.</li>
 <li><b>대상</b>에서 <b>앱 게시</b> → 확인. ‘테스트’로 두면 7일마다 연결이 끊깁니다.</li>
 <li><b>클라이언트 → 클라이언트 만들기</b> → 애플리케이션 유형 <b>데스크톱 앱</b> → 만들기.</li>
 <li>나오는 <b>클라이언트 ID</b>와 <b>클라이언트 보안 비밀번호</b>를 위 칸에 넣고 <b>저장</b>. 보안 비밀번호는 이때만 보이니 JSON도 내려받아 두세요.</li>
 <li><b>구글 계정 연결</b>을 누르고 내 계정을 고릅니다. “Google에서 확인하지 않은 앱” 경고는 내가 만든 개인용 앱이라 정상입니다. <b>고급 → 길잡이 비서(으)로 이동 → 허용</b>.</li>
 <li>“구글 캘린더 연결됨”이 뜨면 창을 닫고 <b>시험</b>을 누릅니다.</li></ol>
 <h4>시험이 실패하면</h4>
 <ul><li><b>redirect_uri_mismatch</b>: 클라이언트 유형이 ‘데스크톱 앱’인지 확인하세요. ‘웹 애플리케이션’으로 만들면 이 오류가 납니다.</li>
 <li><b>access_denied·액세스 차단됨</b>: 4번(앱 게시)을 했는지, 아니면 대상의 테스트 사용자에 내 Gmail이 들어 있는지 보세요.</li>
 <li><b>“구글 연결이 만료되었습니다”</b>: 구글 계정 연결을 다시 누르세요. 앱이 ‘테스트’ 상태면 7일마다 끊깁니다.</li></ul></div></details>
 <div class="row"><label class="f">클라이언트 ID<input type="text" id="googleClientId"></label><label class="f">클라이언트 보안 비밀<input type="password" id="googleClientSecret" autocomplete="off"></label></div>
 <div class="row"><button data-save="5">저장</button><button class="plain" id="gconnect">구글 계정 연결</button><button class="plain" data-test="googleCal">시험</button><span class="msg" id="m5"></span></div></li>

<li class="stop" id="s6"><span class="dot">6</span><h2>비서용 크롬에 로그인</h2><div class="state"></div>
 <ul class="help"><li>비서는 내 크롬과 따로인 전용 크롬을 씁니다. 열어서 네이버·캐치테이블·똑닥 등에 <b>직접 로그인</b>해 두면 예약할 때 그대로 씁니다.</li><li>비서(AI)는 비밀번호·카드번호·인증번호를 입력하지 않습니다. 예외로 ⑬에 저장한 한국마사회 회원 아이디·비밀번호만 프로그램이 한국마사회 로그인 화면에 넣습니다(말혈통정보 자동 로그인).</li></ul>
 <div class="row"><label class="f">브라우저 위치(비우면 자동)<input type="text" id="browserPath" placeholder="C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"></label></div>
 <div class="row"><button data-save="6">저장</button><button class="plain" id="openBrowser">비서용 크롬 열기</button><span class="msg" id="m6"></span></div></li>

<li class="stop" id="s7"><span class="dot">7</span><h2>PC 켜면 자동 실행</h2><div class="state"></div>
 <ul class="help"><li>켜 두면 윈도우에 로그인할 때 비서가 창 없이 저절로 켜집니다. 프로그램 파일을 옮긴 뒤에는 다시 한 번 실행해 주세요.</li><li>PC가 절전 모드로 들어가면 비서도 쉽니다(설정 → 전원 → 절전 ‘안 함’ 권장).</li></ul>
 <label class="check"><input type="checkbox" id="autostart"> 윈도우 시작 시 자동 실행</label><div class="msg" id="m7"></div>
 <div class="help">프로그램 위치: <span class="mono" id="exe"></span></div></li>
<li class="stop" id="s8"><span class="dot">8</span><h2>경마 예상기</h2><div class="state"></div>
 <ul class="help"><li>직접 만든 출마표 예상 HTML 파일(예: 출마표_예상_S4·C)을 넣으면, 텔레그램에서 “이번 주 경마 예상”이라고 할 때 말혈통정보의 출전마분석정보를 모아 이 예상기로 계산해 보내 줍니다.</li><li>텔레그램으로 HTML 파일을 비서에게 보내도 저장됩니다(20MB 까지. 더 큰 파일은 여기서 ‘넣기’). 같은 예상기의 여러 판이 있으면 가장 새 판(v 번호·날짜)을 씁니다.</li><li>다른 예상 프로그램 ‘경주예측’ HTML 도 넣을 수 있습니다. 예상에 A 로 나란히 나오고, 베팅 조합에서는 S4 와 섞어 씁니다.</li><li><b>새 판이 나오면</b> 아래 ‘넣기’로 넣거나, 비서 프로그램(exe) 옆 <b>베팅</b> 폴더에 파일을 두기만 하면 됩니다. 다음 예상·베팅 때 비서가 스스로 가져가 판 번호가 가장 높은 것을 씁니다(다시 켜지 않아도 됨).</li><li><b>최신 조교 반영(선택)</b>: 공공데이터포털(data.go.kr)에서 「한국마사회_소속조훈련정보」를 활용신청하고 받은 <b>일반 인증키</b>를 넣으면, 서울 경주를 예상할 때 전날까지의 일별 조교(습보·구보·조교 시간)를 예상기 조교표에 채워 ‘조교 반영’ 계수로 계산합니다(조교표가 든 예상기, 예: S4 v1.32).</li><li>‘조교 자료 확인’은 예상기에 이미 들어 있는 조교표를 공공데이터로 다시 계산해 맞는지 봅니다. 처음에는 두세 달치를 받느라 몇 분 걸립니다.</li>
 <li><b>베팅 조합(선택)</b>: 같은 포털에서 「한국마사회_경마시행당일_확정배당율종합」도 활용신청하면 같은 인증키로 승식별 배당을 받아, “서울 5경주 베팅”이라고 할 때 기대 회수율이 아래 기준 이상인 조합 묶음과 사유를 셈해 보냅니다(확률을 읽을 수 있는 예상기, 예: S4 필요). ‘배당 자료 확인’은 지난 경주일의 배당을 받아 봅니다. 마권을 사는 기능은 없습니다.</li></ul>
 <div class="row"><input type="file" id="modelFiles" accept=".html,.htm" multiple><button class="plain" id="addModels">넣기</button></div>
 <ul class="log" id="models"></ul>
 <div class="row"><label class="f">공공데이터포털 일반 인증키(조교·배당 자료)<input type="password" id="dataGoKey" autocomplete="off"></label></div>
 <div class="row"><label class="f">기대 회수율 기준(%)<input type="number" id="betTarget" min="60" max="150" step="1"></label><label class="f">한 경주 단위<input type="number" id="betUnits" min="3" max="30" step="1"></label><label class="f">1단위(원)<input type="number" id="betWon" min="100" max="10000" step="100"></label></div>
 <div class="row"><button data-save="8">저장</button><button class="plain" id="trnCheck">조교 자료 확인</button><button class="plain" id="oddsCheck">배당 자료 확인</button><span class="msg" id="m8"></span></div></li>
<li class="stop" id="s9"><span class="dot">9</span><h2>당근 중고거래</h2><div class="state"></div>
 <ul class="help"><li>텔레그램에서 “당근에서 ○○ 찾아 줘”라고 하면 매물을 가격·동네·올린 때로 정리해 보냅니다. “계속 찾아 줘”라고 하면 새 매물이 올라올 때 알려 줍니다.</li><li>내 동네 기준으로 찾으려면, 당근 웹(daangn.com)에서 동네를 고르고 아무 물건이나 검색한 뒤 주소창의 주소를 복사해 넣으세요(선택).</li></ul>
 <div class="row"><label class="f">내 동네 당근 주소<input type="text" id="daangnRegionUrl" placeholder="https://www.daangn.com/kr/…"></label>
 <label class="f" style="flex:0 1 150px">새 매물 확인 간격(시간)<input type="number" id="daangnInterval" min="1" max="24" step="1"></label></div>
 <div class="row"><button data-save="9">저장</button><span class="msg" id="m9"></span></div>
 <ul class="log" id="watches"></ul></li>
<li class="stop" id="s10"><span class="dot">10</span><h2>인터넷 최저가·가격 알림</h2><div class="state"></div>
 <ul class="help"><li>텔레그램에서 “○○ 최저가 찾아 줘”라고 하면 웹에서 후보를 모아 상품 페이지의 실제 가격(배송비 포함)을 확인해 정리합니다. 설정할 것은 없습니다.</li><li>“이 상품 ○○원 아래로 내리면 알려 줘”라고 하면 가격 알림을 겁니다. 네이버 페이지는 약관상 자동 확인을 하지 않습니다.</li></ul>
 <div class="row"><label class="f" style="flex:0 1 180px">가격 확인 간격(시간)<input type="number" id="priceInterval" min="3" max="48" step="1"></label><button data-save="10">저장</button><span class="msg" id="m10"></span></div>
 <ul class="log" id="pwatches"></ul></li>
<li class="stop" id="s11"><span class="dot">11</span><h2>장보기·후기·보유 제품</h2><div class="state"></div>
 <ul class="help"><li>“우유·계란·라면 장보기 제일 싸게”처럼 시키면 여러 쇼핑몰의 단가·쿠폰·배송비를 비교하고, 원하면 장바구니에 담아 결제 화면까지 열어 둡니다(결제는 직접). 장바구니에 담으려면 6번의 비서용 크롬에서 쇼핑몰에 로그인해 두세요.</li><li>가진 제품 사진을 텔레그램으로 보내면 알아보고 아래 보유 제품에 넣어, 겹치는 구매를 막고 궁합을 따집니다.</li></ul>
 <ul class="log" id="owned"></ul></li>
<li class="stop" id="s12"><span class="dot">12</span><h2>전화 대행(AI 음성 전화)</h2><div class="state"></div>
 <ul class="help"><li>“○○식당에 전화해서 토요일 7시 4명 예약해 줘”라고 하면 비서가 AI 목소리로 전화를 걸고 결과와 통화기록(Word)을 보내 줍니다. <b>전화마다 걸기 전에 텔레그램으로 승인</b>을 받고, 첫마디에 ‘○○ 님의 AI 비서’라고 밝히며, 상대가 원하지 않으면 바로 끊고 그 번호에는 다시 걸지 않습니다.</li><li>필요한 것: <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener">ElevenLabs</a> API 키(음성 AI)와 발신 번호 — <a href="https://console.twilio.com/" target="_blank" rel="noopener">Twilio</a> 번호(개인 가입 가능, 상대에게 해외 번호로 보임) 또는 국내 070 등 SIP 번호. 둘 다 유료입니다(1분에 약 0.15달러).</li></ul>
 <details class="how" id="how12"><summary>설정 방법 자세히 보기 — 30분쯤 걸립니다</summary><div class="howb">
 <h4>가. ElevenLabs(음성 AI)</h4>
 <ol><li><a href="https://elevenlabs.io/" target="_blank" rel="noopener">elevenlabs.io</a>에 가입합니다. 무료로 짧게 시험할 수 있고, 계속 쓰려면 Starter(월 6달러) 이상 요금제를 고르세요.</li>
 <li>왼쪽 <b>Developers → API Keys</b>(또는 <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank" rel="noopener">이 주소</a>)에서 <b>Create API key</b> → 이름(길잡이비서) → 권한은 기본값 그대로(또는 ElevenAgents·Voices 쓰기, User 읽기를 켬) → 만들기.</li>
 <li>나온 키를 복사해 아래 <b>ElevenLabs API 키</b>에 넣습니다. 키는 이때만 보입니다.</li></ol>
 <h4>나. Twilio(전화 연결)<span>국내 070 SIP 번호가 있으면 ‘다’로</span></h4>
 <ol><li><a href="https://www.twilio.com/try-twilio" target="_blank" rel="noopener">twilio.com</a>에 가입하고, 콘솔 위쪽 <b>Upgrade</b>에서 결제 정보를 넣어 정식 계정으로 바꿉니다. 체험 계정은 확인된 번호에만 걸 수 있습니다.</li>
 <li><b>Phone Numbers → Buy a number</b>에서 Voice 가 되는 번호(예: 미국 번호, 월 1~2달러)를 삽니다.</li>
 <li><b>Voice → Settings → Geo permissions</b>에서 <b>South Korea</b>를 켜고 저장합니다. 이걸 빠뜨리면 한국 번호로 걸리지 않습니다.</li>
 <li>콘솔 첫 화면 <b>Account Info</b>의 <b>Account SID</b>(AC…)와 <b>Auth Token</b>을 복사해 아래에 넣고, 산 번호를 +1… 꼴로 넣습니다.</li></ol>
 <h4>다. SIP(국내 070 등)<span>선택</span></h4>
 <ol><li>SIP 접속을 허용하는 인터넷전화(070) 서비스에 가입해 <b>SIP 서버 주소·아이디·비밀번호</b>와 번호를 받습니다. 국내 번호라 상대가 받기 쉽습니다.</li>
 <li>전화 방식을 <b>SIP</b>로 바꾸고 번호·서버 주소·아이디·비밀번호를 넣습니다.</li></ol>
 <h4>라. 연결하고 시험하기</h4>
 <ol><li><b>예약자 이름</b>(전화로 밝힐 이름)과 <b>회신 번호</b>(내 휴대폰 — 가게가 확인 전화를 할 번호, 전화마다 알릴지 승인 화면에 나옴)를 넣고 <b>저장</b>.</li>
 <li><b>연결하기</b>: 한국어 목소리를 고르고 ElevenLabs 에 음성 에이전트와 발신 번호를 넣습니다.</li>
 <li><b>시험 통화</b>: 내 휴대폰으로 1분 안쪽의 시험 전화가 옵니다. 받아서 목소리를 들어 보세요.</li></ol>
 <h4>안 될 때</h4>
 <ul><li><b>“Twilio 가 한국으로 거는 것을 막고 있습니다”</b>: Geo permissions 에서 South Korea 를 켜세요.</li>
 <li><b>“체험(trial) 계정은…”</b>: Twilio 콘솔에서 Upgrade 하세요.</li>
 <li><b>“번호를 찾지 못했습니다”</b>: Twilio 에서 산 번호를 +국가번호 꼴로 넣었는지, SID·토큰이 같은 계정 것인지 보세요.</li>
 <li><b>상대가 받지 않음</b>: 해외 번호(+1)는 낯선 번호라 받지 않는 곳이 많습니다. 국내 070 SIP 번호를 쓰면 나아집니다.</li>
 <li>목소리를 바꾸려면 ElevenLabs 목소리 라이브러리에서 한국어 목소리를 내 목소리에 넣고, 그 <b>Voice ID</b>를 아래 칸에 넣은 뒤 저장 → 연결하기.</li></ul></div></details>
 <div class="row"><label class="f">ElevenLabs API 키<input type="password" id="elevenlabsKey" autocomplete="off"></label>
 <label class="f" style="flex:0 1 190px">전화 방식<select id="phoneProvider"><option value="twilio">Twilio(해외 번호)</option><option value="sip">SIP(국내 070 등)</option></select></label></div>
 <div class="row" id="twilioRow"><label class="f">Twilio Account SID<input type="text" id="twilioSid" placeholder="AC…"></label><label class="f">Twilio Auth Token<input type="password" id="twilioToken" autocomplete="off"></label></div>
 <div class="row" id="sipRow" hidden><label class="f">SIP 서버 주소<input type="text" id="sipAddress" placeholder="sip.example.com:5060"></label><label class="f">SIP 아이디<input type="text" id="sipUser"></label><label class="f">SIP 비밀번호<input type="password" id="sipPassword" autocomplete="off"></label>
 <label class="f" style="flex:0 1 120px">전송<select id="sipTransport"><option value="auto">자동</option><option value="udp">UDP</option><option value="tcp">TCP</option><option value="tls">TLS</option></select></label></div>
 <div class="row"><label class="f">발신 번호<input type="text" id="phoneNumber" placeholder="+1 202 555 0123 또는 070-…"></label><label class="f">예약자 이름(전화로 밝힐 이름)<input type="text" id="bookingName" placeholder="예: 홍길동"></label><label class="f">회신 번호(내 휴대폰)<input type="text" id="phoneCallback" placeholder="010-…"></label></div>
 <div class="row"><label class="f">목소리 ID(비우면 한국어 목소리 자동)<input type="text" id="voiceId"></label>
 <label class="f">통화 두뇌<select id="phoneLlm"><option value="claude-haiku-5-5">Claude Haiku 5.5(빠름·권장)</option><option value="claude-sonnet-5-5">Claude Sonnet 5.5(더 똑똑·조금 느림)</option></select></label></div>
 <div class="row"><label class="f" style="flex:0 1 150px">최대 통화 시간(분)<input type="number" id="phoneMaxMinutes" min="1" max="10" step="1"></label><label class="f" style="flex:0 1 150px">하루 최대 통화 수<input type="number" id="phoneDailyMax" min="1" max="50" step="1"></label>
 <label class="f" style="flex:0 1 130px">거는 시간(부터)<input type="number" id="phoneHourFrom" min="0" max="23" step="1"></label><label class="f" style="flex:0 1 130px">거는 시간(까지)<input type="number" id="phoneHourTo" min="1" max="24" step="1"></label></div>
 <div class="row"><button data-save="12">저장</button><button class="plain" id="phoneConnect">연결하기</button><button class="plain" data-test="phone">키 확인</button><button class="plain" id="phoneTest">시험 통화(내 휴대폰)</button><span class="msg" id="m12"></span></div>
 <ul class="log" id="calls"></ul>
 <div class="help" id="noAiHead" hidden>AI 전화를 원하지 않은 곳(비서가 다시 걸지 않음)</div><ul class="log" id="noAi"></ul></li>
<li class="stop" id="s13"><span class="dot">13</span><h2>이퀴미터 조교 분석</h2><div class="state"></div>
 <ul class="help"><li>텔레그램으로 <b>이퀴미터(Equimetre) 리포트</b> PDF·사진을 보내면, 말혈통정보(studbook.kra.co.kr)에서 그 말의 마적·혈통·선대와 후대 성적·경주성적·조교·진료·소재를 모으고 K-NICKS 결과와 공공데이터 조교(8번 인증키)를 붙여 <b>조교 분석 Word 보고서</b>를 보내 줍니다. 보고서에 사람 이름은 조교사만 씁니다.</li>
 <li><b>말 종합평가(마명만 보내기)</b>: 리포트 없이 텔레그램으로 마명만 보내도 말혈통정보(마적·프로필·5대 혈통표·도시지·경주성적·조교·진료)와 교배정보 K-NICKS III(부마×모마로 추정한 스피드유전자형·등급), K-NICKS 결과 표, 공공데이터 조교(8번 인증키)를 모아 <b>종합평가 Word 보고서</b>를 보내 줍니다. 프로필 ‘전체’ 화면(3대 조상·선대와 후대 성적·거리별 기록·자마 성적)은 로그인이 필요해 아래에 저장한 정보로 비서가 스스로 로그인해 읽습니다. 로그인이 안 되면 그 부분만 빼고 까닭을 적습니다.</li>
 <li><b>K-NICKS 결과 표</b>(DB에서 받은 엑셀 .xls·.xlsx 또는 CSV — 첫 줄에 HR_NO·BV_S·MSTN 등)를 텔레그램으로 보내거나 아래에서 넣으면, 마번·마명으로 MSTN·종합육종가·BayesB 지수를 찾아 씁니다.</li>
 <li><b>비교 기준</b>: 예전 리포트들을 텔레그램으로 보내며 “비교 기준으로 넣어 줘”라고 하면 측정 모음에 쌓아 새 측정과 견줍니다(리포트 하나에 Claude 사용료 약 5~10센트). 새로 분석한 리포트도 저절로 쌓입니다.</li>
 <li><b>기준값</b>은 이 PC에만 저장됩니다(프로그램·저장소에는 들어 있지 않음). 비워 둔 기준은 판정하지 않습니다. 텔레그램으로 “이퀴미터 기준: V200 ○○, 55% 회복 ○:○○ …”처럼 보내도 됩니다.</li>
 <li><b>말혈통정보 자동 로그인</b>: 프로필 탭은 로그인이 필요하고(마명 찾기는 대개 로그인 없이 됨), 로그인은 몇 시간 지나면 풀립니다. 아래에 한국마사회(KRA) 회원 아이디·비밀번호를 저장해 두면, 로그인이 풀려 있을 때 비서가 비서용 크롬의 한국마사회 로그인 화면(www.kra.co.kr)에 넣어 로그인합니다. 비밀번호는 이 PC에만 암호화해 두고 Claude(AI)에게는 보내지 않습니다. 로그인이 되지 않으면 같은 비밀번호로는 다시 시도하지 않습니다(계정 잠김 방지) — 고쳐서 다시 저장하면 한 번 더 합니다. 저장하지 않으면 6번의 비서용 크롬에서 직접 로그인해 두면 됩니다.</li></ul>
 <div class="row"><label class="f">한국마사회 회원 아이디<input type="text" id="kraId" autocomplete="off"></label><label class="f">비밀번호<input type="password" id="kraPassword" autocomplete="off"></label></div>
 <div class="row"><button data-save="13k">로그인 정보 저장</button><button class="plain" data-test="kra">로그인 시험</button><span class="msg" id="m13k"></span></div>
 <div class="row"><input type="file" id="knFile" accept=".xls,.xlsx,.csv"><button class="plain" id="addKn">K-NICKS 표 넣기</button></div>
 <div class="row"><label class="f">회귀식 기울기(45→60km/h 보빈도)<input type="text" id="eq_reg_a" inputmode="decimal"></label><label class="f">회귀식 절편<input type="text" id="eq_reg_b" inputmode="decimal"></label><label class="f">1km/h당 보빈도 증가<input type="text" id="eq_slope" inputmode="decimal"></label></div>
 <div class="row"><label class="f">브리즈 최고속도(km/h 이상)<input type="text" id="eq_vmax" inputmode="decimal"></label><label class="f">베스트 600m(초 이내)<input type="text" id="eq_best600" inputmode="decimal"></label><label class="f">V200(km/h 이상)<input type="text" id="eq_v200" inputmode="decimal"></label><label class="f">55% 회복(분:초 이내)<input type="text" id="eq_rec55"></label></div>
 <div class="row"><label class="f">60km/h 보빈도(회/초 미만)<input type="text" id="eq_sf60" inputmode="decimal"></label><label class="f">종합육종가(이상)<input type="text" id="eq_bv_s" inputmode="decimal"></label><label class="f">우선 MSTN(예 AG)<input type="text" id="eq_mstn"></label><label class="f">보고서 작성 기관<input type="text" id="eq_org"></label></div>
 <div class="row"><label class="f">스프린터형(60km/h 보빈도 초과)<input type="text" id="eq_sprint" inputmode="decimal"></label><label class="f">마일러형(미만)<input type="text" id="eq_miler" inputmode="decimal"></label><label class="f">스테이어형(미만)<input type="text" id="eq_stayer" inputmode="decimal"></label></div>
 <div class="row"><button data-save="13">저장</button><span class="msg" id="m13"></span></div></li>
<li class="stop" id="s14"><span class="dot">14</span><h2>1세마 체형·보행 평가</h2><div class="state"></div>
 <ul class="help"><li>텔레그램으로 <b>말 옆모습 사진</b>·<b>걸음걸이 영상</b>·<b>경매 카탈로그 PDF</b>를 보내면, 직접 만든 ‘1세마 체형·보행 평가’ 프로그램(HTML)을 비서용 크롬에서 그대로 돌려 <b>Word 평가서</b>를 보내 줍니다. 한 두에 5~10분, Claude 사용료 약 1달러(어림)입니다.</li>
 <li><b>프로그램과 자료</b>: 받은 묶음의 ‘체형평가’ 폴더를 길잡이비서.exe 옆에 두고 비서를 켜면 저절로 들어갑니다. 여기에서 직접 넣거나 텔레그램으로 보내도 됩니다. 새 판 HTML 을 넣으면 판 번호가 높은 것을 씁니다.</li>
 <li><b>자료(JSON)</b>에는 FotoSelect 대장·구매마 기록·경매 결과·지난 평가가 들어 있습니다. 이 PC에만 두고, 평가할 때 프로그램이 읽습니다.</li>
 <li><b>큰 영상</b>: 텔레그램은 20MB가 넘는 파일을 봇에게 주지 않습니다. 그럴 때는 아래 폴더에 영상을 넣고 “PC 폴더에서 hip 123 평가해 줘”라고 보내세요.</li></ul>
 <div class="row"><input type="file" id="confFiles" accept=".html,.htm,.json" multiple><button class="plain" id="addConf">프로그램·자료 넣기</button></div>
 <div class="row"><label class="f">영상을 찾을 PC 폴더(비우면 다운로드)<input type="text" id="confFolder"></label>
 <label class="f">사진 판독 모델<select id="confModel"><option value="claude-opus-5-6">Claude Opus 5.6 (정밀·권장)</option><option value="claude-sonnet-5-6">Claude Sonnet 5.6 (절반 값·정확도는 낮을 수 있음)</option></select></label></div>
 <div class="row"><button data-save="14">저장</button><button class="plain" data-test="conformation">열어 보기 시험</button><span class="msg" id="m14"></span></div></li>
<li class="stop" id="s15"><span class="dot">15</span><h2>휴대폰 배터리 방전 대비</h2><div class="state"></div>
 <ul class="help"><li>밖에서 배터리가 얼마 없을 때 텔레그램에 <b>“배터리”</b>나 “배터리 10%”라고만 보내면, Claude 를 거치지 않고 바로 <b>충전돼지 앱을 여는 단추</b>·가까운 편의점 단추와 오늘 남은 일정을 보내 줍니다(사용료 없음).</li>
 <li>충전돼지 대여소 위치는 충전돼지 앱에서만 볼 수 있어, 비서가 “몇 m 앞 어디”까지 알려 주지는 못합니다.</li>
 <li><b>충전 알림</b>: 다음 날 밖에 나가는 일정(장소가 적혀 있거나 출장·세미나 같은 일정)이 있으면 전날 밤 아래 시각에 충전하라고 알려 줍니다. ④ 네이버나 ⑤ 구글 캘린더가 연결되어 있어야 합니다.</li></ul>
 <label class="check"><input type="checkbox" id="batteryNight"> 외출 전날 밤 충전 알림</label>
 <div class="row"><label class="f" style="flex:0 1 150px">알림 시각<input type="text" id="batteryAt" placeholder="22:00"></label></div>
 <div class="row"><button data-save="15">저장</button><button class="plain" data-test="battery">내일 일정으로 미리 보기</button><button class="plain" id="battCard">텔레그램으로 안내 보내 보기</button><span class="msg" id="m15"></span></div></li>
</ol>
<h3>최근 활동</h3><ul class="log" id="log"></ul>
<details class="how diag" id="diag"><summary>진단 정보 — 문제가 생기면 이 부분을 펼쳐 캡처해 보내 주세요</summary><div class="howb" id="diagb"></div></details>
<div class="foot"><button class="danger" id="quit">비서 끄기</button></div>
</main><script>
const T=${JSON.stringify(token)};
const $=id=>document.getElementById(id);
async function call(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:{'x-token':T,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
const say=(n,ok,t)=>{const m=$('m'+n);t=String(t);m.className='msg '+(ok?'ok':'bad')+(t.length>60||t.includes('\\n')?' long':'');m.textContent=t};
const keyPh=(id,v,ph)=>{const e=$(id),k=String(v||'');if(e.dataset.v!==k){e.value='';e.dataset.v=k}e.placeholder=v?'저장됨 '+v+' (바꿀 때만 입력)':ph};   // 저장된 값이 바뀔 때만 비운다(4초마다 새로 그려도 입력 중인 키는 그대로)
const step=(n,done,text)=>{const s=$('s'+n);s.classList.toggle('done',!!done);s.classList.toggle('todo',!done);s.querySelector('.state').textContent=text};
let S=null,firstFill=true,firstEq=true;
function el(t,txt,cls){const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}
function health(h){const box=$('health');box.textContent='';const it=[];const c=h.config||{},k=h.secrets||{};
 if(c.status==='recovered')it.push([1,'설정을 백업에서 되살렸습니다',c.reason+(c.kept?'\\n읽지 못한 원본은 '+c.kept+' 로 남겨 두었습니다.':'')]);
 if(c.status==='unreadable')it.push([0,'설정 파일을 읽지 못했습니다',c.reason+(c.kept?'\\n원본은 '+c.kept+' 로 남겨 두었습니다.':'\\n원본을 덮어쓰지 않도록 설정 저장을 멈췄습니다.')+'\\n‘다시 읽기’를 눌러 보세요.']);
 if(k.status==='failed')it.push([0,'저장된 키·비밀번호를 풀지 못했습니다',k.reason+'\\n파일은 지우지 않고 그대로 두었습니다. ‘다시 읽기’를 눌러 보세요.\\n그래도 안 되면 키를 다시 넣어도 됩니다. 예전 파일은 옆에 남겨 두고, 나중에 풀리면 빠진 값을 되살립니다.']);
 if(k.restored&&k.restored.length)it.push([1,'예전 키·비밀번호를 되살렸습니다',k.restored.length+'개를 다시 넣었습니다.']);
 if(k.kept)it.push([1,'풀지 못한 예전 키 파일을 남겨 두었습니다',k.kept+' — 나중에 풀리면 빠진 값을 되살립니다.']);
 box.hidden=!it.length;
 for(const [ok,t,d] of it){const p=el('div',null,'it'+(ok?'':' bad'));p.append(el('b',t),el('span',d));box.append(p)}
 if(it.some(x=>!x[0])){const r=el('div',null,'row');const b=el('button','다시 읽기');const m=el('span','','msg');b.onclick=async()=>{b.disabled=true;m.textContent='읽는 중…';try{const r2=await call('/api/reload',{});firstFill=true;firstEq=true;render(r2.state);}catch(e){m.className='msg bad';m.textContent=e.message}finally{b.disabled=false}};r.append(b,m);box.append(r)}
 const d=$('diagb');d.textContent='';d.append(el('p','데이터 폴더: '+(h.dataDir||'')));
 const tb=el('table');const hr=el('tr');for(const x of ['파일','크기','고친 시각','방식'])hr.append(el('th',x));tb.append(hr);
 for(const f of h.files||[]){const tr=el('tr');tr.append(el('td',f.name),el('td',f.size<0?'?':f.size.toLocaleString()+' B'),el('td',f.mtime||''),el('td',f.kind||''));tb.append(tr)}
 d.append(tb,el('p','설정 '+(c.status||'?')+' · 키·비밀번호 '+(k.status||'?')+(k.kind?' ('+k.kind+')':'')));
 if((h.log||[]).length){d.append(el('p','최근 시작 기록'));d.append(el('pre',(h.log||[]).join('\\n')))}
}
function render(s){S=s;$('ver').textContent='v'+s.version;health(s.health||{});
 const bar=$('bar');bar.textContent='';
 const add=(k,v)=>{const sp=document.createElement('span');sp.append(k+' ');const b=document.createElement('b');b.textContent=v;sp.append(b);bar.append(sp)};
 add('상태',s.agent.busy?'일하는 중':'대기 중');add('오늘 쓴 돈','$'+s.todayUsd.toFixed(2)+' / $'+s.dailyBudgetUsd);add('이번 달','$'+s.monthUsd.toFixed(2));add('텔레그램',s.telegram.owner?s.telegram.owner+'님과 연결':s.telegram.status);
 if(firstFill){$('daangnRegionUrl').value=s.daangn.regionUrl||'';$('daangnInterval').value=s.daangn.intervalHours;$('priceInterval').value=s.price.intervalHours;}
 const ph=s.phone||{};
 if(firstFill){$('phoneProvider').value=ph.provider||'twilio';$('twilioSid').value=ph.twilioSid||'';$('sipAddress').value=ph.sipAddress||'';$('sipUser').value=ph.sipUser||'';$('sipTransport').value=ph.sipTransport||'auto';$('phoneNumber').value=ph.number||'';$('bookingName').value=ph.bookingName||'';$('phoneCallback').value=ph.callback||'';$('voiceId').value=ph.voiceId||'';$('phoneLlm').value=ph.llm||'claude-haiku-5-5';$('phoneMaxMinutes').value=ph.maxMinutes||5;$('phoneDailyMax').value=ph.dailyMax||10;const hh=String(ph.hours||'9-21').split('-');$('phoneHourFrom').value=hh[0];$('phoneHourTo').value=hh[1];provRows()}
 const cf=s.conformation||{},cd=cf.data||{};
 if(firstFill){$('confFolder').value=cf.folderSet?cf.folder:'';$('confModel').value=cf.complexModel||'claude-opus-5-6'}
 $('confFolder').placeholder=cf.folder||'';
 step(14,cf.program,cf.program?('프로그램 '+cf.program.ver+' · 대장 '+(cd.ledger||0)+'두 · 구매마 기록 '+(cd.field||0)+'두 · 경매 결과 '+((cd.sales||[]).length||'없음')+((cd.sales||[]).length?'건':'')+' · 평가 기록 '+(cd.evals||0)+'건'):'선택 — 평가 프로그램 HTML 을 넣어 주세요');
 const bt=s.battery||{};
 if(firstFill){$('batteryNight').checked=!!bt.night;$('batteryAt').value=bt.at||''}
 step(15,true,!bt.night?'“배터리” 안내 사용 중 · 충전 알림 꺼짐':bt.cal?('“배터리” 안내 사용 중 · 외출 전날 밤 '+bt.at+' 충전 알림'):'“배터리” 안내 사용 중 · 캘린더(④·⑤)를 연결하면 충전 알림도 됩니다');
 const bq=s.bets||{};
 if(firstFill){firstFill=false;$('model').value=s.model;$('dailyBudgetUsd').value=s.dailyBudgetUsd;$('ownerName').value=s.ownerName||'';$('gmailAddress').value=s.gmail.address||'';$('naverId').value=s.naver.id||'';$('naverCal').checked=!!s.naverCal.enabled;$('googleClientId').value=s.googleCal.clientId||'';$('browserPath').value=s.browser.path||'';$('kraId').value=(s.kraLogin||{}).id||'';$('betTarget').value=bq.target||90;$('betUnits').value=bq.units||10;$('betWon').value=bq.won||1000}
 $('autostart').checked=!!s.autostart;$('exe').textContent=s.exe;
 keyPh('anthropicKey',s.keys.anthropic,'sk-ant-…');keyPh('telegramToken',s.keys.telegram,'123456789:AA…');keyPh('gmailAppPassword',s.keys.gmail,'xxxx xxxx xxxx xxxx');keyPh('naverAppPassword',s.keys.naver,'애플리케이션 비밀번호');keyPh('googleClientSecret',s.keys.googleSecret,'GOCSPX-…');
 step(1,s.keys.anthropic,s.keys.anthropic?'키 저장됨':'키를 넣어 주세요');
 step(2,s.telegram.owner,s.telegram.owner?(s.telegram.owner+'님과 연결됨 (@'+s.telegram.bot+')'):s.keys.telegram?('봇 @'+(s.telegram.bot||'?')+' — 연결 코드를 보내 주세요'):'봇 토큰을 넣어 주세요');
 $('unpair').hidden=!s.telegram.owner;
 if(s.telegram.pairCode&&!s.telegram.owner){$('pairbox').hidden=false;$('code').textContent=s.telegram.pairCode;$('pairhow').textContent='텔레그램에서 @'+s.telegram.bot+' 를 열고 이 숫자 6자리를 보내세요(30분 안에).'}else $('pairbox').hidden=true;
 step(3,s.gmail.ready,s.gmail.ready?'연결 정보 저장됨':'선택 — 쓰려면 주소와 앱 비밀번호');
 step(4,s.naver.ready,s.naver.ready?('저장됨'+(s.naverCal.enabled?' · 캘린더 사용':'')):'선택 — 쓰려면 아이디와 애플리케이션 비밀번호');
 step(5,s.googleCal.connected,s.googleCal.connected?'구글 캘린더 연결됨':'선택 — 리디렉션 주소: '+s.googleCal.redirect);
 step(6,s.browser.browser,s.browser.browser?('브라우저: '+s.browser.browser):'크롬·엣지를 찾지 못했습니다 — 위치를 넣어 주세요');
 step(7,s.autostart,s.autostart?'켜짐':'꺼짐');
 const tr=s.trn||{},tmd=d=>d?(+d.slice(5,7))+'/'+(+d.slice(8,10)):'';
 keyPh('dataGoKey',s.keys.dataGo,'일반 인증키');
 step(8,s.models.active.length,(s.models.active.length?('쓰는 예상기: '+s.models.active.join(', ')):'선택 — 예상기 파일을 넣어 주세요')+(tr.key?' · 조교 '+(tr.last?tmd(tr.last)+'까지 받음':'받기 전')+(tr.check?(tr.check.pass?' (계산식 맞음)':' (계산식 확인 필요)'):''):' · 조교 인증키 없음')+(bq.engine?' · 베팅 조합 기준 '+bq.target+'%'+(bq.rules?', 과거 근거 '+bq.rules.n+'줄':'')+(bq.log?', 모의 장부 '+bq.log+'경주':''):''));
 step(9,s.daangn.regionUrl||s.daangn.watches.length,(s.daangn.regionUrl?'내 동네 주소 저장됨':'동네 미지정(당근 기본 지역)')+' · 찾는 물건 '+s.daangn.watches.length+'개 · '+s.daangn.intervalHours+'시간마다 확인');
 const wl=$('watches');wl.textContent='';
 for(const w of s.daangn.watches){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(w.last);t.textContent=(d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');const k=document.createElement('span');k.className='k';k.textContent='찾는 중';const x=document.createElement('span');x.textContent=w.query+(w.max_price!=null?' · '+Number(w.max_price).toLocaleString('ko-KR')+'원 이하':'')+' ';const del=document.createElement('button');del.className='danger';del.textContent='그만 찾기';del.style.padding='2px 8px';del.onclick=async()=>{render((await call('/api/daangn/remove',{id:w.id})).state)};x.append(del);li.append(t,k,x);wl.append(li)}
 step(10,s.price.watches.length,'가격 알림 '+s.price.watches.length+'개 · '+s.price.intervalHours+'시간마다 확인');
 const won=n=>n==null?'?':Math.round(n).toLocaleString('ko-KR')+'원';
 const pw=$('pwatches');pw.textContent='';
 for(const w of s.price.watches){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(w.last);t.textContent=(d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');const k=document.createElement('span');k.className='k';k.textContent=won(w.price);const x=document.createElement('span');x.textContent=w.label+' · 최저 '+won(w.low)+(w.target?' · 목표 '+won(w.target):'')+' ';const del=document.createElement('button');del.className='danger';del.textContent='알림 끄기';del.style.padding='2px 8px';del.onclick=async()=>{render((await call('/api/price/remove',{id:w.id})).state)};x.append(del);li.append(t,k,x);pw.append(li)}
 step(11,s.owned.length,'보유 제품 '+s.owned.length+'개');
 const ow=$('owned');ow.textContent='';
 for(const x of s.owned){const li=document.createElement('li');const t=document.createElement('time');t.textContent=x.category;const k=document.createElement('span');k.className='k';k.textContent='보유';const y=document.createElement('span');y.textContent=(x.brand?x.brand+' ':'')+x.name+' ';const del=document.createElement('button');del.className='danger';del.textContent='빼기';del.style.padding='2px 8px';del.onclick=async()=>{render((await call('/api/owned/remove',{id:x.id})).state)};y.append(del);li.append(t,k,y);ow.append(li)}
 keyPh('kraPassword',s.keys.kra,'한국마사회 비밀번호');keyPh('elevenlabsKey',s.keys.elevenlabs,'ElevenLabs API 키');keyPh('twilioToken',s.keys.twilio,'Auth Token');keyPh('sipPassword',s.keys.sip,'SIP 비밀번호');
 const eqs=s.equimetre||{},ek=eqs.knicks;
 if(firstEq){firstEq=false;for(const k of EQK){const v=(eqs.crit||{})[k];$('eq_'+k).value=v==null?'':k==='rec55'?Math.floor(v/60)+':'+String(Math.round(v%60)).padStart(2,'0'):v}}
 step(13,ek||eqs.sessions,'기준 '+(eqs.set||[]).length+'개 · 측정 모음 '+(eqs.sessions||0)+'회 '+(eqs.horses||0)+'두 · '+(ek?'K-NICKS '+ek.n.toLocaleString('ko-KR')+'두'+(ek.asOf?'(기준 '+ek.asOf+')':''):'K-NICKS 표 없음')+' · 자동 로그인 '+(!(s.kraLogin||{}).saved?'꺼짐':s.kraLogin.blocked?'멈춤(다시 저장하면 한 번 더)':'켜짐'));
 step(12,ph.ready,ph.ready?('연결됨 · '+ph.number+(ph.voiceName?' · 목소리 '+ph.voiceName:'')+' · 오늘 '+ph.today+'/'+ph.dailyMax+'통'+(ph.busy?' · 통화 중':'')):(ph.problem?'선택 — '+ph.problem:'저장한 뒤 ‘연결하기’를 눌러 주세요'));
 const cl=$('calls');cl.textContent='';
 for(const x of ph.calls||[]){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(x.at);t.textContent=(d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');const k=document.createElement('span');k.className='k';k.textContent=x.status;const y=document.createElement('span');y.textContent=x.name+' '+x.display+(x.outcome?' · '+x.outcome:'')+(x.confirmed?' · '+x.confirmed:'');li.append(t,k,y);cl.append(li)}
 const na=$('noAi');na.textContent='';$('noAiHead').hidden=!(ph.noAi||[]).length;
 for(const x of ph.noAi||[]){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(x.at);t.textContent=(d.getMonth()+1)+'/'+d.getDate();const k=document.createElement('span');k.className='k';k.textContent='걸지 않음';const y=document.createElement('span');y.textContent=(x.name||'')+' '+x.display+' ';const del=document.createElement('button');del.className='danger';del.textContent='목록에서 빼기';del.style.padding='2px 8px';del.onclick=async()=>{if(!confirm(x.display+' 번호를 목록에서 뺄까요? 비서가 다시 걸 수 있게 됩니다.'))return;render((await call('/api/phone/noai/remove',{to:x.to})).state)};y.append(del);li.append(t,k,y);na.append(li)}
 const ml=$('models');ml.textContent='';
 for(const m of s.models.all){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(m.mtime);t.textContent=(d.getMonth()+1)+'/'+d.getDate();const k=document.createElement('span');k.className='k';k.textContent=s.models.active.includes(m.name)?'사용':'옛 판';const x=document.createElement('span');x.textContent=m.name+' ('+Math.round(m.size/1024)+'KB) ';const del=document.createElement('button');del.className='danger';del.textContent='지우기';del.style.padding='2px 8px';del.onclick=async()=>{if(!confirm(m.name+' 파일을 지울까요?'))return;render((await call('/api/models/remove',{name:m.name})).state)};x.append(del);li.append(t,k,x);ml.append(li)}
 const log=$('log');log.textContent='';
 for(const a of s.activity){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(a.t);t.textContent=(d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');const k=document.createElement('span');k.className='k';k.textContent=a.kind;const x=document.createElement('span');x.textContent=a.text;li.append(t,k,x);log.append(li)}
 if(!s.activity.length){const li=document.createElement('li');li.textContent='아직 없습니다.';log.append(li)}}
async function refresh(){try{render(await call('/api/state'))}catch(e){}}
const FIELDS={1:['anthropicKey','model','dailyBudgetUsd','ownerName'],2:['telegramToken'],3:['gmailAddress','gmailAppPassword'],4:['naverId','naverAppPassword','naverCal'],5:['googleClientId','googleClientSecret'],6:['browserPath'],8:['dataGoKey','betTarget','betUnits','betWon'],9:['daangnRegionUrl','daangnInterval'],10:['priceInterval'],
 12:['elevenlabsKey','phoneProvider','twilioSid','twilioToken','sipAddress','sipUser','sipPassword','sipTransport','phoneNumber','bookingName','phoneCallback','voiceId','phoneLlm','phoneMaxMinutes','phoneDailyMax','phoneHourFrom','phoneHourTo']};
const EQK=['reg_a','reg_b','slope','vmax','best600','v200','rec55','sf60','bv_s','mstn','org','sprint','miler','stayer'];FIELDS[13]=EQK.map(k=>'eq_'+k);FIELDS['13k']=['kraId','kraPassword'];FIELDS[14]=['confFolder','confModel'];FIELDS[15]=['batteryNight','batteryAt'];
function provRows(){const sip=$('phoneProvider').value==='sip';$('sipRow').hidden=!sip;$('twilioRow').hidden=sip}
document.querySelectorAll('[data-save]').forEach(b=>b.onclick=async()=>{const n=b.dataset.save;const body={};for(const f of FIELDS[n]){const e=$(f);body[f]=e.type==='checkbox'?e.checked:e.value}
 b.disabled=true;try{const r=await call('/api/save',body);if(r.ok!==false)for(const f of FIELDS[n])if($(f).type==='password')$(f).value='';render(r.state);say(n,r.ok!==false,r.ok===false?r.message:'저장했습니다.')}catch(e){say(n,false,'저장 실패: '+e.message)}b.disabled=false});
const TN={claude:1,telegram:2,gmail:3,naver:4,naverCal:4,googleCal:5,phone:12,kra:'13k',conformation:14,battery:15};
document.querySelectorAll('[data-test]').forEach(b=>b.onclick=async()=>{const w=b.dataset.test;b.disabled=true;say(TN[w],true,'확인하는 중…');try{const r=await call('/api/test',{what:w});say(TN[w],r.ok,r.message);const h=$('how'+TN[w]);if(h&&!r.ok)h.open=true}catch(e){say(TN[w],false,e.message)}b.disabled=false});
$('pair').onclick=async()=>{try{const r=await call('/api/pair',{});if(!r.ok)return say(2,false,r.message);await refresh();say(2,true,'코드를 봇에게 보내세요.')}catch(e){say(2,false,e.message)}};
$('unpair').onclick=async()=>{if(!confirm('텔레그램 연결을 끊을까요?'))return;await call('/api/unpair',{});refresh()};
$('gconnect').onclick=async()=>{const r=await call('/api/google/start',{});if(!r.ok)return say(5,false,r.message);window.open(r.url,'_blank','noopener');say(5,true,'열린 창에서 구글 계정을 고르고 허용하세요.')};
$('openBrowser').onclick=async()=>{say(6,true,'여는 중…');const r=await call('/api/browser',{});say(6,r.ok,r.ok?'열었습니다. 필요한 사이트에 로그인해 두세요.':r.message)};
$('autostart').onchange=async e=>{const r=await call('/api/autostart',{on:e.target.checked});if(!r.ok){say(7,false,r.message);e.target.checked=!e.target.checked}else{render(r.state);say(7,true,e.target.checked?'켰습니다.':'껐습니다.')}};
$('addModels').onclick=async()=>{const fs=[...$('modelFiles').files];if(!fs.length)return say(8,false,'파일을 고르세요.');say(8,true,'넣는 중…');const files=[];for(const f of fs){const b=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));files.push({name:f.name,data:btoa(s)})}const r=await call('/api/models/add',{files});if(!r.ok)return say(8,false,r.message);render(r.state);say(8,true,'넣었습니다: '+r.saved.join(', '));$('modelFiles').value=''};
$('trnCheck').onclick=async()=>{const b=$('trnCheck');b.disabled=true;say(8,true,'확인하는 중… 처음에는 두세 달치 조교 자료를 받느라 몇 분 걸립니다.');try{const r=await call('/api/race/trncheck',{});render(r.state);say(8,r.ok,r.message)}catch(e){say(8,false,e.message)}b.disabled=false};
$('oddsCheck').onclick=async()=>{const b=$('oddsCheck');b.disabled=true;say(8,true,'확인하는 중…');try{const r=await call('/api/race/oddscheck',{});render(r.state);say(8,r.ok,r.message)}catch(e){say(8,false,e.message)}b.disabled=false};
$('addKn').onclick=async()=>{const f=$('knFile').files[0];if(!f)return say(13,false,'파일을 고르세요.');say(13,true,'넣는 중…');const b=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));try{const r=await call('/api/knicks/add',{name:f.name,data:btoa(s)});if(r.state)render(r.state);say(13,r.ok,r.message);if(r.ok)$('knFile').value=''}catch(e){say(13,false,e.message)}};
$('addConf').onclick=async()=>{const fs=[...$('confFiles').files];if(!fs.length)return say(14,false,'파일을 고르세요.');say(14,true,'넣는 중…');const files=[];for(const f of fs){const b=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));files.push({name:f.name,data:btoa(s)})}try{const r=await call('/api/conformation/add',{files});if(r.state)render(r.state);say(14,r.ok,r.message);if(r.ok)$('confFiles').value=''}catch(e){say(14,false,e.message)}};
$('battCard').onclick=async()=>{const b=$('battCard');b.disabled=true;try{const r=await call('/api/battery/card',{});say(15,r.ok,r.message)}catch(e){say(15,false,e.message)}b.disabled=false};
$('phoneProvider').onchange=provRows;
$('phoneConnect').onclick=async()=>{const b=$('phoneConnect');b.disabled=true;say(12,true,'연결하는 중… (1분쯤 걸릴 수 있음)');try{const r=await call('/api/phone/connect',{});render(r.state);say(12,r.ok,r.message);if(!r.ok)$('how12').open=true}catch(e){say(12,false,e.message)}b.disabled=false};
$('phoneTest').onclick=async()=>{if(!confirm('회신 번호(내 휴대폰)로 시험 전화를 걸까요? 1분 안쪽의 짧은 통화입니다(요금이 조금 듭니다).'))return;const b=$('phoneTest');b.disabled=true;try{const r=await call('/api/phone/testcall',{});render(r.state);say(12,r.ok,r.message)}catch(e){say(12,false,e.message)}b.disabled=false};
$('quit').onclick=async()=>{if(!confirm('비서를 끌까요? 텔레그램으로 일을 받지 못합니다.'))return;await call('/api/quit',{});document.body.innerHTML='<main><h1>길잡이 비서를 껐습니다</h1><p>다시 켜려면 길잡이비서 프로그램을 실행하세요.</p></main>'};
refresh();setInterval(refresh,4000);
</script></body></html>`;
}

function message(title, text) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main><h1>${esc(title)}</h1><p>${esc(text)}</p></main></body></html>`;
}

module.exports = { html, message };
