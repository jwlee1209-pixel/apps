// ───────────────────────── 홈 화면에 추가(v2.1): 어느 브라우저인지 보고 방법을 고른다 ─────────────────────────
// · 크롬·엣지(안드로이드): 브라우저가 주는 설치 창을 단추 하나로 띄운다(화면은 src/js/55-install.js)
// · 아이폰·삼성 인터넷, 설치 창을 아직 못 받은 크롬: 그 브라우저의 메뉴 순서를 보여 준다
// · 카카오톡·라인 같은 앱 안 화면은 홈 화면 추가를 막으므로 먼저 휴대폰 브라우저로 옮긴다
const A2HS_HIDE_DAYS = 60;   // 처음 화면 카드를 닫으면 이만큼 숨긴다
function a2hsEnvOf(ua, touchPoints) {
  ua = String(ua || '');
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (touchPoints | 0) > 1);   // 아이패드는 맥이라고 알려 온다
  const android = /Android/i.test(ua);
  const kakao = /KAKAOTALK/i.test(ua);
  const line = /\sLine\//.test(ua);
  // 네이버·다음·인스타그램·페이스북·밴드 앱 안 화면, 그 밖의 안드로이드 웹뷰(; wv)
  const inapp = kakao || line || /NAVER\(inapp|DaumApps|Instagram|FBAN|FBAV|FB_IAB|BAND\//i.test(ua) || (android && /;\s?wv\)/.test(ua));
  return { ios, android, kakao, line, inapp, samsung: !inapp && /SamsungBrowser/i.test(ua), mobile: ios || android };
}
// 이 브라우저에서 보여 줄 안내 종류
const a2hsKindOf = env => (env.inapp ? 'inapp' : env.ios ? 'ios' : env.samsung ? 'samsung' : 'android');
// 순서 안내: 줄마다 조각 배열 — 글자, { b: 굵은 글자(메뉴 이름) }, { k: 단추 글자 }, { k: 'share' }(아이폰 공유 그림)
function a2hsStepsOf(kind, env) {
  const b = t => ({ b: t }), k = t => ({ k: t });
  if (kind === 'ios') return [
    ['공유 단추 ', k('share'), '를 눌러요. 안 보이면 ', k('⋯'), ' 단추를 누르고 ', b('공유'), '를 눌러요.'],
    ['목록을 위로 올려 ', b('홈 화면에 추가'), '를 눌러요.'],
    ['오른쪽 위 ', b('추가'), '를 눌러요.']];
  if (kind === 'samsung') return [
    ['오른쪽 아래 ', k('≡'), ' 메뉴를 눌러요.'],
    [b('현재 페이지 추가'), ' → ', b('홈 화면'), '을 차례로 눌러요. 메뉴에 없으면 ', b('도구'), ' 안에 있어요.'],
    [b('추가'), '를 눌러요.']];
  if (kind === 'inapp') {
    if (env.kakao && env.ios) return [
      ['오른쪽 아래 공유 단추 ', k('share'), '를 눌러요.'],
      ['목록에서 ', b('Safari'), '를 골라요.'],
      ['Safari에서 열리면 ', b('홈 화면에 추가'), '를 다시 눌러요.']];
    if (env.kakao) return [
      ['오른쪽 아래 ', k('⋮'), ' 메뉴를 눌러요.'],
      [b('다른 브라우저로 열기'), '를 눌러요.'],
      ['열린 브라우저에서 ', b('홈 화면에 추가'), '를 다시 눌러요.']];
    if (env.ios) return [
      ['화면 위나 아래의 ', k('⋯'), ' 메뉴(또는 공유 단추)를 눌러요.'],
      [b('Safari로 열기'), '를 눌러요.'],
      ['Safari에서 열리면 ', b('홈 화면에 추가'), '를 다시 눌러요.']];
    return [
      ['화면 위나 아래의 ', k('⋮'), ' 메뉴를 눌러요.'],
      [b('다른 브라우저로 열기'), '(또는 ', b('Chrome으로 열기'), ')를 눌러요.'],
      ['열린 브라우저에서 ', b('홈 화면에 추가'), '를 다시 눌러요.']];
  }
  return [   // 크롬 등 안드로이드 브라우저(설치 창을 아직 못 받았을 때)
    ['오른쪽 위 ', k('⋮'), ' 메뉴를 눌러요.'],
    [b('홈 화면에 추가'), ' 또는 ', b('앱 설치'), '를 눌러요.'],
    [b('설치'), '(또는 ', b('추가'), ')를 눌러요.']];
}
// 앱 안 화면에서 휴대폰 브라우저로 옮기는 주소. 옮겨 간 브라우저가 바로 안내를 띄우도록 ?add=home 을 붙인다.
// 카카오톡은 기본 브라우저로, 라인은 외부 브라우저로. 다른 앱은 여는 방법이 제각각이라 null(메뉴 안내만)
function a2hsExternalOf(env, url) {
  const u = url + '?add=home';
  if (env.kakao) return 'kakaotalk://web/openExternal?url=' + encodeURIComponent(u);
  if (env.line) return u + '&openExternalBrowser=1';
  return null;
}
// 덧붙이는 알림. o.has 연습 기록이 있음, o.hear 이 브라우저에서 음성 인식(채점)이 됨
// · 앱 안 화면·아이폰 홈 화면 앱은 저장 공간이 따로라 기록이 옮겨지지 않는다
// · 아이폰 홈 화면 앱은 음성 인식이 안 될 수 있고, 안드로이드는 음성 인식이 되는 브라우저(크롬)에서 추가해야 채점까지 된다
function a2hsNoteOf(kind, env, o) {
  o = o || {};
  if (kind === 'inapp') return o.has ? `${env.kakao ? '카카오톡' : '앱'} 안 화면에서 연습한 기록은 브라우저로 옮겨지지 않아요. 옮기려면 설정 → 기록 옮기기에서 내보낸 파일을 옮겨 간 브라우저에서 가져오세요.` : '';
  if (kind === 'ios') return '아이폰의 홈 화면 앱에서는 음성 인식(따라 말하기 채점)이 안 될 수 있어요. 그러면 Safari에서 열어 주세요.' + (o.has ? ' 홈 화면 앱은 Safari와 기록을 따로 저장해요. 설정 → 기록 옮기기의 파일로 옮길 수 있어요.' : '');
  if (!o.hear) return '이 브라우저는 음성 인식(따라 말하기 채점)이 안 돼요. 채점까지 쓰려면 크롬에서 이 주소를 열어 홈 화면에 추가하세요.';
  return '';
}
