
// ───────────────────────── 실시간 자막: 앱 안에서 트는 유튜브, 안 들릴 때의 까닭 ─────────────────────────
// 앱 안에서 바로 틀 수 있는 방송 [이름, 풀이, 유튜브 영상 번호]
const TUBES = [
  ['テレ朝NEWS24', '24시간 뉴스 생방송', 'coYw-eVU0Ks'],
  ['日テレNEWS', '24시간 뉴스 생방송', 't9kwjZBLI-A'],
];
const tubeSec = s => { const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(String(s || '')); return m ? (m[1] | 0) * 3600 + (m[2] | 0) * 60 + (m[3] | 0) : 0; };
// 유튜브 주소 → { id, at 시작 초 } 또는 { channel }(그 채널의 생방송), 영상 주소가 아니면 null
function tubeOf(text) {
  const s = String(text || '').trim(), okId = x => /^[\w-]{11}$/.test(x || '');
  if (okId(s)) return { id: s, at: 0 };
  let u;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
  const host = u.hostname.toLowerCase().replace(/^(?:www|m|music)\./, ''), p = u.pathname.split('/').filter(Boolean), q = u.searchParams;
  if (!['youtube.com', 'youtube-nocookie.com', 'youtu.be'].includes(host)) return null;
  const id = host === 'youtu.be' ? p[0] : p[0] === 'watch' ? q.get('v') : ['live', 'embed', 'shorts', 'v'].includes(p[0]) ? p[1] : '';
  const channel = p[0] === 'embed' && p[1] === 'live_stream' ? q.get('channel') : p[0] === 'channel' ? p[1] : '';
  if (/^UC[\w-]{22}$/.test(channel || '')) return { channel };
  return okId(id) ? { id, at: tubeSec(q.get('t') || q.get('start')) } : null;
}
const tubeSrc = (v, still) => `https://www.youtube.com/embed/${v.channel ? `live_stream?channel=${v.channel}&` : `${v.id}?`}autoplay=${still ? 0 : 1}&playsinline=1&rel=0&hl=ko${v.at ? `&start=${v.at}` : ''}`;

// 왜 자막이 안 나오나: '' 괜찮거나 아직 모름 · 'quiet' 소리가 안 들어옴 · 'words' 소리는 오는데 말로 알아듣지 못함 · 'stuck' 처음부터 오래 그러함 · 'dead' 휴대폰의 인식기가 켜지지도 않음
// { now, open 듣기 시작한 때, meter 소리 크기를 잴 수 있는지, loud 마지막으로 소리가 난 때, heard 마지막으로 글이 나온 때, android, ear 인식기가 마이크를 열었다고 했는지, sound 소리를 들었다고 했는지(휴대폰) }
// 안드로이드 크롬 159까지는 ‘그 언어의 자료가 없음’ 오류를 받고도 아무 신호를 주지 않는다(크로미움 소스로 확인) → 마이크를 열었다는 신호가 끝내 없으면 그 때문으로 본다
function earHint({ now, open, meter, loud, heard, android, ear, sound }) {
  if (!open) return '';
  if (!meter && heard) return '';
  if (!meter && android && !ear) return now - open > 8000 ? 'dead' : '';
  if (!meter) return now - open > 12000 ? (sound ? 'words' : 'quiet') : '';
  if (now - Math.max(open, loud || 0) > (heard ? 10000 : 6000)) return 'quiet';
  if (heard) return now - heard > 40000 ? 'words' : '';
  return now - open > 45000 ? 'stuck' : now - open > 15000 ? 'words' : '';
}
// 그 까닭을 듣는 곳에 맞는 말로. { src 'tube'·'tab'·'mic', mobile, android, stops 듣는 동안 이 휴대폰의 다른 소리를 멈추는 크롬인지, tab 컴퓨터 소리를 바로 받을 수 있는지, other 크롬이 아닌 브라우저인지 }
function hintText(code, { src, mobile, android, stops, tab, other }) {
  const pack = android ? ' 크게 틀어도 그대로면 휴대폰에 일본어 자료가 없는 것일 수 있습니다.' : '';
  if (code === 'dead') return '휴대폰의 음성 인식이 일본어에 답하지 않습니다. 소리 크기 탓이 아니라 휴대폰에 일본어 자료가 없는 것 같습니다.';
  if (code === 'quiet') {
    if (src === 'mic' && mobile) return `아직 일본어가 들리지 않습니다. ${stops ? '이 휴대폰에서 튼 영상은 들을 수 없으니(듣는 동안 크롬이 그 소리를 멈춥니다) 컴퓨터나 TV에서 틀고' : '소리 나는 쪽에'} 가까이 두세요.${pack}`;
    if (src === 'mic') return `마이크로 소리가 들어오지 않습니다. 마이크가 꺼져 있거나 다른 마이크가 골라져 있는지 봐 주세요.${tab ? ' 이 컴퓨터에서 튼 영상은 마이크 없이 바로 들을 수 있습니다.' : ''}`;
    if (src === 'tube') return mobile ? `아직 일본어가 들리지 않습니다. 영상이 재생되고 있는지 보고, 이어폰을 빼고 소리를 키워 보세요.${pack}` : '영상 소리가 들어오지 않습니다. 영상이 재생되고 있는지, 영상의 소리가 꺼져 있지 않은지 봐 주세요.';
    return '고른 탭에서 소리가 들어오지 않습니다. 영상이 재생되고 있는지, 탭이나 영상의 소리가 꺼져 있지 않은지 봐 주세요.';
  }
  if (code === 'stuck') return `소리는 들어오는데 음성 인식이 답하지 않습니다. ${other ? '이 브라우저에서는 안 될 수 있으니 크롬으로 열어 보세요.' : '멈춘 뒤 ‘알아듣기 시험’을 눌러 보세요.'}`;
  if (code !== 'words') return '';
  if (src !== 'mic' && !mobile) return '소리는 들어오는데 아직 일본어 말소리를 알아듣지 못했습니다. 음악이나 현장 소리만 나오는 동안에는 자막이 없습니다.';
  if (mobile) return `소리는 들리는데 일본어로 알아듣지 못하고 있습니다. 스피커에 더 가까이 두고 주변 소리를 줄여 보세요.${pack}`;
  return `소리는 들어오는데 일본어로 알아듣지 못하고 있습니다.${tab ? ' 이 컴퓨터에서 튼 영상이면 마이크 없이 바로 듣는 쪽이 훨씬 낫습니다.' : ' 스피커에 더 가까이 두어 보세요.'}`;
}
