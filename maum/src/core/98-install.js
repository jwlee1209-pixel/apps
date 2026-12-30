// ───────────────────────── 휴대폰에 앱으로 설치: 어디서 열었는지 보고 가장 쉬운 방법을 고른다 ─────────────────────────
// 종류(kind)
// · chrome  안드로이드 크롬: 브라우저가 주는 설치 창을 단추 하나로. 설치 창은 화면을 한 번 누르고 30초쯤 지나야 오므로(크롬 규칙) 메뉴 순서도 함께
// · tochrome 삼성 인터넷·파이어폭스 등 안드로이드의 다른 브라우저, 네이버·밴드·인스타그램 같은 앱 안 화면: 크롬으로 옮겨서
// · leave   카카오톡·라인 안 화면: 그 앱이 정해 둔 방법으로 휴대폰 브라우저로 옮겨서
// · ios     아이폰: Safari 의 ‘홈 화면에 추가’ 순서
// · qr      컴퓨터: 휴대폰 카메라로 비출 QR
// 화면은 src/js/55-install.js
const A2HS_HIDE_DAYS = 60;    // 처음 화면 카드를 닫으면 이만큼 숨긴다
const A2HS_WAIT = 40;         // 설치 창을 이만큼(초) 기다려도 안 오면 메뉴 순서로 안내한다
const A2HS_ASK = '?add=home'; // 이 주소로 열면 설치 화면이 바로 뜬다(QR·다른 앱에서 옮겨 올 때)
function a2hsEnvOf(ua, touchPoints) {
  ua = String(ua || '');
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (touchPoints | 0) > 1);   // 아이패드는 맥이라고 알려 온다
  const android = /Android/i.test(ua);
  const kakao = /KAKAOTALK/i.test(ua);
  const line = /\sLine\//.test(ua);
  // 네이버·다음·인스타그램·페이스북·밴드 앱 안 화면, 그 밖의 안드로이드 웹뷰(; wv)
  const inapp = kakao || line || /NAVER\(inapp|DaumApps|Instagram|FBAN|FBAV|FB_IAB|BAND\//i.test(ua) || (android && /;\s?wv\)/.test(ua));
  const samsung = !inapp && /SamsungBrowser/i.test(ua);
  const chrome = android && !inapp && !samsung && /Chrome\/\d/.test(ua) && !/EdgA|OPR\/|Whale|Firefox|DuckDuckGo|YaBrowser|MiuiBrowser|UCBrowser|HuaweiBrowser/i.test(ua);
  return { ios, android, kakao, line, inapp, samsung, chrome, mobile: ios || android };
}
function a2hsKindOf(env) {
  if (!env.mobile) return 'qr';
  if (env.kakao || env.line) return 'leave';
  if (env.ios) return env.inapp ? 'leave' : 'ios';
  return env.chrome ? 'chrome' : 'tochrome';
}
// 순서 안내: 줄마다 조각 배열 — 글자, { b: 굵은 글자(메뉴 이름) }, { k: 단추 글자 }, { k: 'share' }(아이폰 공유 그림)
function a2hsStepsOf(kind, env) {
  const b = t => ({ b: t }), k = t => ({ k: t });
  if (kind === 'ios') return [
    ['공유 단추 ', k('share'), '를 눌러요. 안 보이면 ', k('⋯'), ' 단추를 누르고 ', b('공유'), '를 눌러요.'],
    ['목록을 위로 올려 ', b('홈 화면에 추가'), '를 눌러요.'],
    ['오른쪽 위 ', b('추가'), '를 눌러요.']];
  if (kind === 'chrome') return [
    ['오른쪽 위 ', k('⋮'), ' 단추를 눌러요.'],
    [b('홈 화면에 추가'), '를 눌러요.'],
    [b('설치'), '를 눌러요. ‘바로가기 만들기’는 고르지 마세요.']];
  // 앱 안 화면에서 저절로 옮기지 못했을 때
  if (env.kakao && env.ios) return [
    ['오른쪽 아래 공유 단추 ', k('share'), '를 눌러요.'],
    ['목록에서 ', b('Safari'), '를 골라요.']];
  if (env.kakao) return [
    ['오른쪽 아래 ', k('⋮'), ' 메뉴를 눌러요.'],
    [b('다른 브라우저로 열기'), '를 눌러요.']];
  if (env.ios) return [
    ['화면 위나 아래의 ', k('⋯'), ' 메뉴(또는 공유 단추)를 눌러요.'],
    [b('Safari로 열기'), '를 눌러요.']];
  return [
    ['화면 위나 아래의 ', k('⋮'), ' 메뉴를 눌러요.'],
    [b('Chrome으로 열기'), '(또는 ', b('다른 브라우저로 열기'), ')를 눌러요.']];
}
// 옮겨 갈 주소(누른 자리에서만 열린다). 옮겨 간 브라우저에서 설치 화면이 바로 뜨게 ?add=home 을 붙인다. 방법이 없으면 null
function a2hsExternalOf(env, url) {
  const u = url + A2HS_ASK;
  if (env.kakao) return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(u);
  if (env.line) return u + '&openExternalBrowser=1';
  if (env.android && !env.chrome) return `intent://${u.replace(/^https:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent('https://play.google.com/store/apps/details?id=com.android.chrome')};end`;
  return null;
}
// 덧붙이는 알림
function a2hsNoteOf(kind) {
  if (kind === 'ios') return '아이폰의 홈 화면 앱에서는 마이크(음성 인식)가 안 될 수 있어요. 그러면 Safari에서 열어 쓰세요. 홈 화면 앱은 Safari와 저장 공간이 따로라, 키를 넣고 우리말 인식기를 받는 것도 그 앱에서 한 번 더 해야 해요.';
  if (kind === 'chrome') return '메뉴에 없으면 ‘Chrome에서 열기’를 먼저 누르세요.';
  return '';
}
