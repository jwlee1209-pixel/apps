'use strict';
// 설정 화면 HTML(한 파일). 값은 모두 textContent 로 넣는다(메일 제목 등 외부 글이 섞일 수 있음).
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
:root{--ink:#1b2430;--sub:#5b6675;--line:#dfe3e8;--rail:#cfd6dd;--go:#0e7c74;--go2:#0a5f59;--ok:#1f8a4c;--warn:#b7791f;--bad:#c2410c;--bg:#fff;--soft:#f3f6f7}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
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
.msg{font-size:13.5px;min-height:1em}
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
<div class="bar" id="bar"></div>
<ol class="route">
<li class="stop" id="s1"><span class="dot">1</span><h2>Claude API 키</h2><div class="state"></div>
 <ul class="help"><li><a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> → API Keys → Create Key 로 만든 키(sk-ant-…)를 넣으세요.</li><li>Billing 에서 크레딧을 충전해야 쓸 수 있습니다. 하루 한도를 넘으면 비서가 멈춥니다.</li></ul>
 <div class="row"><label class="f">API 키<input type="password" id="anthropicKey" autocomplete="off"></label></div>
 <div class="row"><label class="f">두뇌(모델)<select id="model"><option value="claude-sonnet-5-5">Claude Sonnet 5.5 (권장·저렴)</option><option value="claude-opus-5-5">Claude Opus 5.5 (가장 똑똑·비쌈)</option></select></label>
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
 <div class="row"><label class="f">Gmail 주소<input type="text" id="gmailAddress" placeholder="name@gmail.com"></label><label class="f">앱 비밀번호<input type="password" id="gmailAppPassword" autocomplete="off"></label></div>
 <div class="row"><button data-save="3">저장</button><button class="plain" data-test="gmail">시험</button><span class="msg" id="m3"></span></div></li>

<li class="stop" id="s4"><span class="dot">4</span><h2>네이버 메일·캘린더</h2><div class="state"></div>
 <ul class="help"><li>네이버 내정보 → 보안설정 → 2단계 인증 → <b>애플리케이션 비밀번호</b>를 만들어 넣으세요.</li><li>네이버 메일 → 환경설정 → POP3/IMAP 설정 → IMAP/SMTP 사용함.</li></ul>
 <div class="row"><label class="f">네이버 아이디<input type="text" id="naverId" placeholder="아이디(@naver.com 앞)"></label><label class="f">애플리케이션 비밀번호<input type="password" id="naverAppPassword" autocomplete="off"></label></div>
 <label class="check"><input type="checkbox" id="naverCal"> 네이버 캘린더도 쓰기</label>
 <div class="row"><button data-save="4">저장</button><button class="plain" data-test="naver">메일 시험</button><button class="plain" data-test="naverCal">캘린더 시험</button><span class="msg" id="m4"></span></div></li>

<li class="stop" id="s5"><span class="dot">5</span><h2>구글 캘린더</h2><div class="state"></div>
 <ul class="help"><li>구글 클라우드 콘솔에서 Calendar API 를 켜고 <b>OAuth 클라이언트(데스크톱 앱)</b>를 만들어 ID·보안 비밀을 넣으세요(안내서 참고). 보안 비밀은 만들 때 한 번만 보이니 바로 복사해 두세요.</li><li>OAuth 동의 화면은 ‘프로덕션’으로 게시해야 연결이 7일 뒤 끊기지 않습니다.</li></ul>
 <div class="row"><label class="f">클라이언트 ID<input type="text" id="googleClientId"></label><label class="f">클라이언트 보안 비밀<input type="password" id="googleClientSecret" autocomplete="off"></label></div>
 <div class="row"><button data-save="5">저장</button><button class="plain" id="gconnect">구글 계정 연결</button><button class="plain" data-test="googleCal">시험</button><span class="msg" id="m5"></span></div></li>

<li class="stop" id="s6"><span class="dot">6</span><h2>비서용 크롬에 로그인</h2><div class="state"></div>
 <ul class="help"><li>비서는 내 크롬과 따로인 전용 크롬을 씁니다. 열어서 네이버·캐치테이블·똑닥 등에 <b>직접 로그인</b>해 두면 예약할 때 그대로 씁니다.</li><li>비서는 비밀번호·카드번호·인증번호를 입력하지 않습니다.</li></ul>
 <div class="row"><label class="f">브라우저 위치(비우면 자동)<input type="text" id="browserPath" placeholder="C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"></label></div>
 <div class="row"><button data-save="6">저장</button><button class="plain" id="openBrowser">비서용 크롬 열기</button><span class="msg" id="m6"></span></div></li>

<li class="stop" id="s7"><span class="dot">7</span><h2>PC 켜면 자동 실행</h2><div class="state"></div>
 <ul class="help"><li>켜 두면 윈도우에 로그인할 때 비서가 창 없이 저절로 켜집니다. 프로그램 파일을 옮긴 뒤에는 다시 한 번 실행해 주세요.</li><li>PC가 절전 모드로 들어가면 비서도 쉽니다(설정 → 전원 → 절전 ‘안 함’ 권장).</li></ul>
 <label class="check"><input type="checkbox" id="autostart"> 윈도우 시작 시 자동 실행</label><div class="msg" id="m7"></div>
 <div class="help">프로그램 위치: <span class="mono" id="exe"></span></div></li>
<li class="stop" id="s8"><span class="dot">8</span><h2>경마 예상기</h2><div class="state"></div>
 <ul class="help"><li>직접 만든 출마표 예상 HTML 파일(예: 출마표_예상_S4·C)을 넣으면, 텔레그램에서 “이번 주 경마 예상”이라고 할 때 말혈통정보의 출전마분석정보를 모아 이 예상기로 계산해 보내 줍니다.</li><li>텔레그램으로 HTML 파일을 비서에게 보내도 저장됩니다. 같은 예상기의 여러 판이 있으면 가장 새 판(v 번호·날짜)을 씁니다.</li></ul>
 <div class="row"><input type="file" id="modelFiles" accept=".html,.htm" multiple><button class="plain" id="addModels">넣기</button><span class="msg" id="m8"></span></div>
 <ul class="log" id="models"></ul></li>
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
</ol>
<h3>최근 활동</h3><ul class="log" id="log"></ul>
<div class="foot"><button class="danger" id="quit">비서 끄기</button><span>전화 대행(식당·병원에 전화 걸기)은 다음 단계에서 붙입니다.</span></div>
</main><script>
const T=${JSON.stringify(token)};
const $=id=>document.getElementById(id);
async function call(path,body){const r=await fetch(path,{method:body?'POST':'GET',headers:{'x-token':T,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}
const say=(n,ok,t)=>{const m=$('m'+n);m.className='msg '+(ok?'ok':'bad');m.textContent=t};
const keyPh=(id,v,ph)=>{const e=$(id);e.value='';e.placeholder=v?'저장됨 '+v+' (바꿀 때만 입력)':ph};
const step=(n,done,text)=>{const s=$('s'+n);s.classList.toggle('done',!!done);s.classList.toggle('todo',!done);s.querySelector('.state').textContent=text};
let S=null,firstFill=true;
function render(s){S=s;$('ver').textContent='v'+s.version;
 const bar=$('bar');bar.textContent='';
 const add=(k,v)=>{const sp=document.createElement('span');sp.append(k+' ');const b=document.createElement('b');b.textContent=v;sp.append(b);bar.append(sp)};
 add('상태',s.agent.busy?'일하는 중':'대기 중');add('오늘 쓴 돈','$'+s.todayUsd.toFixed(2)+' / $'+s.dailyBudgetUsd);add('이번 달','$'+s.monthUsd.toFixed(2));add('텔레그램',s.telegram.owner?s.telegram.owner+'님과 연결':s.telegram.status);
 if(firstFill){$('daangnRegionUrl').value=s.daangn.regionUrl||'';$('daangnInterval').value=s.daangn.intervalHours;$('priceInterval').value=s.price.intervalHours;}
 if(firstFill){firstFill=false;$('model').value=s.model;$('dailyBudgetUsd').value=s.dailyBudgetUsd;$('ownerName').value=s.ownerName||'';$('gmailAddress').value=s.gmail.address||'';$('naverId').value=s.naver.id||'';$('naverCal').checked=!!s.naverCal.enabled;$('googleClientId').value=s.googleCal.clientId||'';$('browserPath').value=s.browser.path||''}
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
 step(8,s.models.active.length,s.models.active.length?('쓰는 예상기: '+s.models.active.join(', ')):'선택 — 예상기 파일을 넣어 주세요');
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
 const ml=$('models');ml.textContent='';
 for(const m of s.models.all){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(m.mtime);t.textContent=(d.getMonth()+1)+'/'+d.getDate();const k=document.createElement('span');k.className='k';k.textContent=s.models.active.includes(m.name)?'사용':'옛 판';const x=document.createElement('span');x.textContent=m.name+' ('+Math.round(m.size/1024)+'KB) ';const del=document.createElement('button');del.className='danger';del.textContent='지우기';del.style.padding='2px 8px';del.onclick=async()=>{if(!confirm(m.name+' 파일을 지울까요?'))return;render((await call('/api/models/remove',{name:m.name})).state)};x.append(del);li.append(t,k,x);ml.append(li)}
 const log=$('log');log.textContent='';
 for(const a of s.activity){const li=document.createElement('li');const t=document.createElement('time');const d=new Date(a.t);t.textContent=(d.getMonth()+1)+'/'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');const k=document.createElement('span');k.className='k';k.textContent=a.kind;const x=document.createElement('span');x.textContent=a.text;li.append(t,k,x);log.append(li)}
 if(!s.activity.length){const li=document.createElement('li');li.textContent='아직 없습니다.';log.append(li)}}
async function refresh(){try{render(await call('/api/state'))}catch(e){}}
const FIELDS={1:['anthropicKey','model','dailyBudgetUsd','ownerName'],2:['telegramToken'],3:['gmailAddress','gmailAppPassword'],4:['naverId','naverAppPassword','naverCal'],5:['googleClientId','googleClientSecret'],6:['browserPath'],9:['daangnRegionUrl','daangnInterval'],10:['priceInterval']};
document.querySelectorAll('[data-save]').forEach(b=>b.onclick=async()=>{const n=b.dataset.save;const body={};for(const f of FIELDS[n]){const e=$(f);body[f]=e.type==='checkbox'?e.checked:e.value}
 b.disabled=true;try{const r=await call('/api/save',body);render(r.state);say(n,r.ok!==false,r.ok===false?r.message:'저장했습니다.')}catch(e){say(n,false,'저장 실패: '+e.message)}b.disabled=false});
const TN={claude:1,telegram:2,gmail:3,naver:4,naverCal:4,googleCal:5};
document.querySelectorAll('[data-test]').forEach(b=>b.onclick=async()=>{const w=b.dataset.test;b.disabled=true;say(TN[w],true,'확인하는 중…');try{const r=await call('/api/test',{what:w});say(TN[w],r.ok,r.message)}catch(e){say(TN[w],false,e.message)}b.disabled=false});
$('pair').onclick=async()=>{try{const r=await call('/api/pair',{});if(!r.ok)return say(2,false,r.message);await refresh();say(2,true,'코드를 봇에게 보내세요.')}catch(e){say(2,false,e.message)}};
$('unpair').onclick=async()=>{if(!confirm('텔레그램 연결을 끊을까요?'))return;await call('/api/unpair',{});refresh()};
$('gconnect').onclick=async()=>{const r=await call('/api/google/start',{});if(!r.ok)return say(5,false,r.message);window.open(r.url,'_blank','noopener');say(5,true,'열린 창에서 구글 계정을 고르고 허용하세요.')};
$('openBrowser').onclick=async()=>{say(6,true,'여는 중…');const r=await call('/api/browser',{});say(6,r.ok,r.ok?'열었습니다. 필요한 사이트에 로그인해 두세요.':r.message)};
$('autostart').onchange=async e=>{const r=await call('/api/autostart',{on:e.target.checked});if(!r.ok){say(7,false,r.message);e.target.checked=!e.target.checked}else{render(r.state);say(7,true,e.target.checked?'켰습니다.':'껐습니다.')}};
$('addModels').onclick=async()=>{const fs=[...$('modelFiles').files];if(!fs.length)return say(8,false,'파일을 고르세요.');say(8,true,'넣는 중…');const files=[];for(const f of fs){const b=new Uint8Array(await f.arrayBuffer());let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));files.push({name:f.name,data:btoa(s)})}const r=await call('/api/models/add',{files});if(!r.ok)return say(8,false,r.message);render(r.state);say(8,true,'넣었습니다: '+r.saved.join(', '));$('modelFiles').value=''};
$('quit').onclick=async()=>{if(!confirm('비서를 끌까요? 텔레그램으로 일을 받지 못합니다.'))return;await call('/api/quit',{});document.body.innerHTML='<main><h1>길잡이 비서를 껐습니다</h1><p>다시 켜려면 길잡이비서 프로그램을 실행하세요.</p></main>'};
refresh();setInterval(refresh,4000);
</script></body></html>`;
}

function message(title, text) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${CSS}</style></head><body><main><h1>${esc(title)}</h1><p>${esc(text)}</p></main></body></html>`;
}

module.exports = { html, message };
