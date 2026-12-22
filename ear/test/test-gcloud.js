// v1.12 구글 클라우드 목소리 시험(웹 판·파일 판·아티팩트 판). 먼저 node build.js
//  · 가짜 구글 Cloud Text-to-Speech: 빈 키·틀린 키·맞는 키 → 영어 목소리 목록(HD·Neural2·WaveNet만, 미국·영국·호주) → 고르면 바로 들려줌
//  · 받아쓰기·통으로 듣기·소리 구별: 구글 목소리로, 다음 것 미리 만들기, 다시 듣기·천천히는 저장한 소리로, 대화는 남녀로, 멈춤, 다시 열어도 저장한 소리
//  · 안 될 때: API 꺼짐·요청 몰림·인터넷 끊김 → 기기 목소리(저장한 소리는 그대로), 기기 목소리가 없는 화면
//  · 같은 주소의 ‘영어 입 트기’·‘나란히 일본어’ 키 쓰기, 키 지우기·저장한 소리 지우기, 키가 기록·기록 파일에 들어가지 않음
//  · 아티팩트 판: 구글을 쓸 수 없다는 안내와 웹 주소 판으로 가는 단추(?go=voice)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { routeFonts } = require('../tools/fonts');
const { artifactHtml, ok, eq, sleep, done, ROOT, SHOTS, SPEECH_MOCK } = require('./common');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(ROOT, 'dist', `영어귀트기_v${pkg.appVersion}.html`), WEB = path.join(ROOT, 'dist', 'web', 'ear');
const BASE = 'https://jwlee1209-pixel.github.io/apps/ear/', ART = 'https://ear.test/';
const MP3 = path.join(SHOTS, 'tone.mp3');
if (!fs.existsSync(MP3)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=520:duration=0.35', '-ar', '24000', '-ac', '1', '-b:a', '32k', MP3]);
const LONG = path.join(SHOTS, 'tone-long.mp3');
if (!fs.existsSync(LONG)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=6', '-ar', '24000', '-ac', '1', '-b:a', '32k', LONG]);
const B64 = { short: fs.readFileSync(MP3).toString('base64'), long: fs.readFileSync(LONG).toString('base64') };
const GOOD = 'AIzaGOOD-test-key', BAD = 'AIzaBAD-test-key', OTHER = 'AIzaGOOD-other-app';
// 구글이 주는 목록 흉내: HD 여덟 사람 × 세 억양, Neural2·WaveNet, 그리고 빼야 할 것(Standard·Studio·News·다른 말)
const HDN = ['Zephyr:FEMALE', 'Kore:FEMALE', 'Charon:MALE', 'Aoede:FEMALE', 'Puck:MALE', 'Orus:MALE', 'Leda:FEMALE', 'Fenrir:MALE'];
const V = (lang, name, g) => ({ languageCodes: [lang], name, ssmlGender: g, naturalSampleRateHertz: 24000 });
const GVOICES = { voices: [].concat(
  [V('en-US', 'en-US-Standard-A', 'MALE'), V('en-US', 'en-US-Studio-O', 'FEMALE'), V('en-US', 'en-US-News-K', 'FEMALE'), V('ko-KR', 'ko-KR-Chirp3-HD-Kore', 'FEMALE'), V('en-IN', 'en-IN-Chirp3-HD-Kore', 'FEMALE')],
  [V('en-US', 'en-US-Wavenet-F', 'FEMALE'), V('en-US', 'en-US-Wavenet-B', 'MALE'), V('en-US', 'en-US-Neural2-F', 'FEMALE'), V('en-US', 'en-US-Neural2-D', 'MALE'), V('en-GB', 'en-GB-Neural2-A', 'FEMALE'), V('en-GB', 'en-GB-Neural2-B', 'MALE'), V('en-AU', 'en-AU-Neural2-A', 'FEMALE')],
  ...['en-US', 'en-GB', 'en-AU'].map(l => HDN.map(s => V(l, `${l}-Chirp3-HD-${s.split(':')[0]}`, s.split(':')[1])))) };
const N_OK = 7 + 24;
const NO_SYNTH = `Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true }); window.SpeechSynthesisUtterance = undefined;`;
// 영어 목소리가 하나도 없는 창(한국어 목소리만)
const KO_ONLY = SPEECH_MOCK.replace(/\{ name: '(Samantha|Daniel|Karen|Bubbles)'[^\n]*\n/g, '');
// 튼 소리를 적음(소리 길을 여는 0.1초 무음은 onended 가 없으므로 뺌)
const PLAY_SPY = `window.__played = []; window.__opened = 0; { const p0 = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { const p = p0.call(this); if (this.onended) window.__played.push({ rate: this.playbackRate }); else window.__opened++; return p; }; }`;
const IN_CLAUDE = `window.claude = { use: () => Promise.resolve(null) };`;
const all = [];

(async () => {
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const open = async (o = {}) => {
    const g = { syn: [], list: 0, calls: 0, mode: o.mode || '', clip: 'short', delay: 0 };
    const ctx = o.ctx || await browser.newContext({ viewport: { width: o.w || 390, height: o.h || 844 }, colorScheme: o.dark ? 'dark' : 'light', locale: 'ko-KR', acceptDownloads: true });
    if (!o.ctx) {
      await routeFonts(ctx);
      await ctx.addInitScript(o.synth || SPEECH_MOCK);
      await ctx.addInitScript(PLAY_SPY);
      if (o.pre) await ctx.addInitScript(o.pre);
      ctx.g = g;
      await ctx.route(/^https:\/\/texttospeech\.googleapis\.com\//, async r => {
        const g = ctx.g, req = r.request(), u = new URL(req.url()), key = u.searchParams.get('key');
        const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json; charset=utf-8' };
        const bad = (code, status, message, reason) => r.fulfill({ status: code, headers: H, body: JSON.stringify({ error: { code, message, status, details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason }] } }) });
        if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H, body: '' });
        const syn = u.pathname.endsWith('/text:synthesize');
        if (syn) g.calls++;
        if (g.delay) await sleep(g.delay);
        if (g.mode === 'net') return r.abort('internetdisconnected');
        if (key !== GOOD && key !== OTHER) return bad(400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.', 'API_KEY_INVALID');
        if (g.mode === 'ref') return bad(403, 'PERMISSION_DENIED', 'Requests from referer https://jwlee1209-pixel.github.io/ are blocked.', 'API_KEY_HTTP_REFERRER_BLOCKED');
        if (!syn) { g.list++; return r.fulfill({ status: 200, headers: H, body: JSON.stringify(GVOICES) }); }
        if (g.mode === 'off') return bad(403, 'PERMISSION_DENIED', 'Cloud Text-to-Speech API has not been used in project 123 before or it is disabled.', 'SERVICE_DISABLED');
        if (g.mode === 'busy') return bad(429, 'RESOURCE_EXHAUSTED', 'Quota exceeded for quota metric.', 'RATE_LIMIT_EXCEEDED');
        if (g.mode === 'bill') return bad(403, 'PERMISSION_DENIED', 'This API method requires billing to be enabled.', 'BILLING_DISABLED');
        const b = JSON.parse(req.postData() || '{}');
        g.syn.push({ v: b.voice && b.voice.name, lang: b.voice && b.voice.languageCode, text: b.input && b.input.text, enc: b.audioConfig && b.audioConfig.audioEncoding, extra: Object.keys(b.audioConfig || {}).length });
        return r.fulfill({ status: 200, headers: H, body: JSON.stringify({ audioContent: B64[g.clip] }) });
      });
      await ctx.route(BASE + '**', r => {
        const f = new URL(r.request().url()).pathname.slice('/apps/ear/'.length) || 'index.html', fp = path.join(WEB, f);
        if (!fs.existsSync(fp)) return r.fulfill({ status: 404, body: 'nf' });
        return r.fulfill({ status: 200, contentType: { html: 'text/html; charset=utf-8', json: 'application/json', js: 'text/javascript', png: 'image/png' }[f.split('.').pop()], body: fs.readFileSync(fp) });
      });
      await ctx.route(ART + '**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: artifactHtml() }));
    }
    const page = await ctx.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', e => all.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) all.push('console: ' + m.text()); });
    await page.goto(o.url || BASE);
    await page.waitForSelector(o.wait || '.go');
    return { ctx, page, g: ctx.g };
  };
  const wide = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const shot = async (p, n, full = true) => { await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }); };
  const settings = p => p.click('.mode:has-text("설정")');
  const dev = p => p.evaluate(() => window.__speech.length);
  const played = p => p.evaluate(() => window.__played.slice());
  const store = p => p.evaluate(() => JSON.parse(localStorage.getItem('gwi-teugi.gc') || 'null'));
  const idle = p => p.waitForFunction(() => !window.__ear.A.playing, null, { timeout: 15000 });
  const until = async (fn, ms = 5000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(40); } return false; };
  const toastText = p => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
  const connect = async (p, key = GOOD) => { await settings(p); await p.click('.seg button:has-text("구글 클라우드")'); await p.fill('#gcKey', key); await p.click('#gcCheck'); await p.waitForSelector('#gcVoice'); await idle(p); };
  const home = p => p.click('.bar .x');

  console.log('1. 웹 판: 설정에서 고르기, 빈 키·틀린 키·맞는 키');
  {
    const { ctx, page: p, g } = await open();
    await settings(p);
    eq(await p.$$eval('.field:first-child .seg button', b => b.map(x => [x.textContent, x.getAttribute('aria-pressed')])), [['기기 목소리', 'true'], ['구글 클라우드', 'false']], '목소리 칸에서 두 가지 가운데 고름(처음은 기기 목소리)');
    ok(await p.$('select[aria-label="기기 목소리"]') && !(await p.$('#gcKey')), '기기 목소리일 때는 기기 목소리 목록만');
    await shot(p, 'gc-1-device');
    await p.click('.seg button:has-text("구글 클라우드")');
    ok(await p.$('#gcKey') && await p.$('#gcCheck') && !(await p.$('#gcVoice')), '구글 클라우드를 누르면 키 넣는 칸');
    ok(await p.evaluate(() => document.querySelector('details.help').open), '키가 없으면 ‘구글 키 만드는 법’이 펼쳐짐');
    eq(await p.evaluate(() => window.__ear.engine()), 'device', '키를 확인할 때까지는 기기 목소리');
    ok(!(await p.$('.gcother')), '다른 앱에 넣은 키가 없으면 그 단추도 없음');
    await shot(p, 'gc-2-key');
    await p.click('#gcCheck');
    eq(await p.textContent('#gcMsg'), '키를 붙여 넣어 주세요.', '빈 칸으로 누르면 안내');
    await p.fill('#gcKey', BAD); await p.click('#gcCheck');
    await p.waitForFunction(() => /올바르지 않습니다/.test(document.querySelector('#gcMsg').textContent));
    ok(await p.evaluate(() => document.querySelector('#gcMsg').classList.contains('bad') && !document.querySelector('#gcCheck').disabled), '틀린 키: 까닭을 붉은 글씨로, 다시 누를 수 있음');
    ok(!JSON.stringify(await store(p)).includes(BAD), '틀린 키는 저장하지 않음');
    eq(await p.inputValue('#gcKey'), BAD, '쓴 키는 칸에 남음');
    // 쓰다 만 키: 화면을 다시 그려도(다른 설정을 바꿔도) 남음
    await p.fill('#gcKey', 'AIzaDRAFT'); await p.click('.seg button:has-text("고급")');
    eq(await p.inputValue('#gcKey'), 'AIzaDRAFT', '다른 설정을 바꿔도 쓰다 만 키가 남음');
    await p.click('.seg button:has-text("중급")');
    await p.focus('#gcKey');
    await p.evaluate(() => speechSynthesis.onvoiceschanged());
    ok(await p.evaluate(() => document.activeElement.id === 'gcKey'), '키를 쓰는 동안 기기 목소리 목록이 늦게 와도 칸을 놓치지 않음');
    g.mode = 'net';
    await p.fill('#gcKey', GOOD); await p.click('#gcCheck');
    await p.waitForFunction(() => /닿지 않습니다/.test(document.querySelector('#gcMsg').textContent));
    ok(true, '인터넷이 끊겼으면 그렇게 알림');
    g.mode = '';
    await p.fill('#gcKey', '  ' + GOOD + ' '); await p.press('#gcKey', 'Enter');
    await p.waitForSelector('#gcVoice');
    ok(/구글 영어 목소리 31개/.test(await toastText(p)), '맞는 키(앞뒤 빈칸은 뺌, Enter 로도): 목소리 수를 알림');
    await idle(p);
    const st = await store(p);
    eq([st.key, st.on, st.voices.length], [GOOD, true, N_OK], '키와 영어 목소리만 저장(Standard·Studio·News·다른 말은 뺌)');
    eq(await p.$$eval('#gcVoice optgroup', gs => gs.map(x => [x.label, x.children.length])), [['HD · 미국', 8], ['HD · 영국', 8], ['HD · 호주', 8], ['Neural2 · 미국', 2], ['Neural2 · 영국', 2], ['Neural2 · 호주', 1], ['WaveNet · 미국', 2]], '목록은 좋은 갈래부터, 억양별로 묶음');
    eq(await p.$$eval('#gcVoice optgroup:first-child option', os => os.map(x => x.textContent)), ['Kore (여, 미국)', 'Charon (남, 미국)', 'Aoede (여, 미국)', 'Puck (남, 미국)', 'Leda (여, 미국)', 'Orus (남, 미국)', 'Zephyr (여, 미국)', 'Fenrir (남, 미국)'], '이름과 여·남, 억양');
    eq(await p.$eval('#gcVoice option[value="en-GB-Neural2-A"]', o => o.textContent), 'Neural2 A (여, 영국)', 'HD 가 아닌 것은 갈래도 함께');
    eq(await p.inputValue('#gcVoice'), 'en-US-Chirp3-HD-Kore', '고르지 않으면 HD 미국 목소리');
    eq([g.syn.length, g.syn[0].v, g.syn[0].lang, g.syn[0].enc, g.syn[0].extra], [1, 'en-US-Chirp3-HD-Kore', 'en-US', 'MP3', 1], '연결되면 바로 한 문장 들려줌(MP3, 빠르기는 보내지 않음)');
    eq([await dev(p), (await played(p)).pop().rate], [0, 0.95], '기기 목소리가 아니라 받은 소리를 지금 빠르기로');
    eq(await p.evaluate(() => window.__opened), 1, '아이폰: 누르는 순간 소리 길을 한 번만 열어 둠');
    ok(!(await p.evaluate(k => Object.keys(localStorage).filter(x => x !== 'gwi-teugi.gc').some(x => localStorage.getItem(x).includes(k)), GOOD)), '키는 구글 칸에만(연습 기록에는 없음)');
    await p.waitForFunction(() => /저장해 둔 소리 1개/.test(document.querySelector('#gcStat').textContent));
    ok(/보낸 글자 42자/.test(await p.textContent('#gcStat')), `보낸 글자 수와 저장한 소리 수(${await p.textContent('#gcStat')})`);
    await shot(p, 'gc-3-on');
    // 목소리 고르기
    await p.selectOption('#gcVoice', 'en-GB-Chirp3-HD-Charon'); await until(() => g.syn.length === 2); await idle(p);
    eq([g.syn[1].v, g.syn[1].lang, (await store(p)).pick], ['en-GB-Chirp3-HD-Charon', 'en-GB', 'en-GB-Chirp3-HD-Charon'], '목소리를 고르면 바로 그 목소리로 들려주고 저장');
    await p.click('button:has-text("목소리 들어 보기")'); await sleep(150); await idle(p);
    eq([g.syn.length, (await played(p)).length >= 3], [2, true], '다시 들으면 저장한 소리로(다시 보내지 않음)');
    // 섞어 듣기
    ok(/번갈아 들려 드립니다/.test(await p.textContent('.field')), '섞어 듣기가 켜져 있으면 번갈아 들린다고 알림');
    await p.click('label:has-text("여러 목소리를 섞어 듣기") input');
    ok(!/번갈아 들려 드립니다/.test(await p.textContent('.field')), '끄면 그 안내도 없어짐');
    eq(await p.inputValue('#gcVoice'), 'en-GB-Chirp3-HD-Charon', '고른 목소리는 그대로');
    const solo = await p.evaluate(() => { const E = window.__ear; return { pool: E.voicePool().slice(0, 2), duo: E.voicesFor([['A', 'x'], ['B', 'y'], ['A', 'z']]), mono: E.voicesFor([['', 'x'], ['', 'y']]) }; });
    eq(solo.duo, ['en-GB-Chirp3-HD-Charon', 'en-GB-Chirp3-HD-Kore', 'en-GB-Chirp3-HD-Charon'], '한 목소리로: 대화 상대는 같은 억양의 다른 성별');
    eq(solo.mono, ['en-GB-Chirp3-HD-Charon', 'en-GB-Chirp3-HD-Charon'], '한 사람 지문은 고른 목소리로만');
    await p.click('label:has-text("여러 목소리를 섞어 듣기") input');
    const mix = await p.evaluate(() => { const E = window.__ear, sex = v => E.GC.g(v); const a = []; for (let i = 0; i < 60; i++) { const v = E.voicesFor([['A', 'x'], ['B', 'y']]); a.push([v[0] !== v[1], sex(v[0]) !== sex(v[1]), v[0]]); } return { ok: a.every(x => x[0] && x[1]), firsts: new Set(a.map(x => x[2])).size, pool: E.voicePool(), words: E.voicePool(true) }; });
    ok(mix.ok, '섞어 듣기: 대화 두 사람은 늘 남녀로');
    ok(mix.firsts >= 5, `섞어 듣기: 지문마다 다른 목소리(${mix.firsts}가지)`);
    ok(mix.pool.length === 8 && mix.pool[0] === 'en-GB-Chirp3-HD-Charon' && mix.pool.every(v => /Chirp3-HD/.test(v)) && ['en-US', 'en-GB', 'en-AU'].every(l => mix.pool.some(v => v.startsWith(l))), `섞을 목소리는 고른 것 + HD 미국·영국·호주 ${mix.pool.length}개`);
    ok(mix.words.length && mix.words.every(v => /Neural2|Wavenet/.test(v)), `낱말 하나씩 듣는 소리 구별은 또렷한 Neural2·WaveNet 으로(${mix.words.length}개)`);
    await home(p);
    ok(/구글 목소리, 주제/.test(await p.textContent('.mode:has-text("설정")')) && /구글 클라우드 목소리로 들려 드립니다/.test(await p.textContent('.foot')), '처음 화면에도 구글 목소리로 표시');
    // 기록 파일에는 키가 없음
    await settings(p);
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("기록 파일로 저장")')]);
    const txt = fs.readFileSync(await dl.path(), 'utf8');
    ok(txt.length > 50 && !txt.includes('AIza') && !txt.includes('Chirp3'), '기록 파일에 키와 구글 목소리가 들어가지 않음');
    // 기기 목소리로 돌아가기 → 다시 구글(키를 다시 넣지 않음)
    await p.click('.seg button:has-text("기기 목소리")');
    ok(await p.$('select[aria-label="기기 목소리"]') && await p.evaluate(() => window.__ear.engine()) === 'device', '기기 목소리로 되돌리기');
    const n0 = g.syn.length;
    await p.click('button:has-text("목소리 들어 보기")'); await idle(p);
    eq([g.syn.length, await dev(p)], [n0, 1], '되돌리면 기기 목소리로 말함');
    await p.click('.seg button:has-text("구글 클라우드")');
    ok(await p.$('#gcVoice'), '다시 고르면 키를 넣지 않아도 바로 목소리 목록');
    await ctx.close();
  }

  console.log('2. 받아쓰기: 미리 만들기, 다시 듣기·천천히, 멈춤, 다시 열기');
  {
    const { ctx, page: p, g } = await open();
    await connect(p); await home(p);
    const base = g.syn.length;
    await p.click('.mode:has-text("지문을 골라 한 문장씩")');
    await p.click('.item >> nth=0');
    await until(() => g.syn.length >= base + 2);
    await idle(p);
    const two = g.syn.slice(base).map(x => x.text);
    eq(two.length, 2, '첫 문장과 다음 문장(미리)만 보냄');
    const n1 = (await played(p)).length;
    await p.click('.btn.play'); await sleep(120); await idle(p);
    await p.click('button:has-text("천천히")'); await sleep(120); await idle(p);
    const pl = (await played(p)).slice(n1);
    eq([g.syn.length - base, pl.length], [2, 2], '다시 듣기·천천히는 저장한 소리로(보내지 않음)');
    ok(Math.abs(pl[0].rate - 0.95) < 1e-6 && Math.abs(pl[1].rate - 0.76) < 1e-6, `빠르기만 바꿔 틂(${pl.map(x => x.rate).join(', ')})`);
    await p.fill('textarea', 'hello'); await p.click('button:has-text("확인")'); await p.click('button:has-text("다음 문장")');
    await until(() => g.syn.length >= base + 3); await idle(p);
    eq(g.syn.slice(base).map(x => x.text).filter((x, i, a) => a.indexOf(x) !== i), [], '다음 문장으로 가도 같은 문장을 두 번 보내지 않음');
    eq(await dev(p), 0, '기기 목소리는 쓰지 않음');
    // 멈춤: 긴 소리를 듣다가
    await p.click('.bar .x'); g.clip = 'long';
    await p.click('.item >> nth=2');
    await p.waitForFunction(() => { const a = window.__ear.AUD.el; return a && !a.paused && a.currentTime > 0.1 && a.duration > 5; });
    ok(await p.evaluate(() => document.querySelector('.btn.play').classList.contains('on')), '듣는 동안 ‘멈춤’ 단추');
    await p.click('.btn.play'); await sleep(80);
    ok(await p.evaluate(() => window.__ear.AUD.el.paused && !window.__ear.A.playing), '누르면 바로 멈춤');
    // 듣는 중에 ‘그만하기’ → 소리도 멈춤
    await p.click('.btn.play'); await p.waitForFunction(() => !window.__ear.AUD.el.paused);
    await p.click('.bar .x'); await sleep(80);
    ok(await p.evaluate(() => window.__ear.AUD.el.paused), '그만하면 소리도 멈춤');
    g.clip = 'short';
    // 받는 중에 멈추면 나중에 도착한 소리를 틀지 않음
    g.delay = 400;
    await p.click('.item >> nth=4'); await sleep(120);
    const n2 = (await played(p)).length;
    await p.click('.bar .x'); await sleep(700);
    eq((await played(p)).length, n2, '받는 중에 그만두면 늦게 온 소리를 틀지 않음');
    g.delay = 0;
    // 다시 열어도 저장한 소리
    const said = await p.evaluate(async () => { const n = await window.__ear.CLIPS.count(); return n; });
    ok(said >= 6, `기기에 저장한 소리 ${said}개`);
    await p.reload(); await p.waitForSelector('.go');
    const n3 = g.syn.length, sm = 'This is how I sound at your current speed.';
    await settings(p); await p.waitForSelector('#gcVoice');
    await p.click('button:has-text("목소리 들어 보기")'); await sleep(150); await idle(p);
    eq([g.syn.length, g.list, (await played(p)).length], [n3, 1, 1], '다시 열어도 키 확인·다시 보내기 없이 저장한 소리로');
    // 오프라인: 저장한 소리는 나오고, 새 글은 기기 목소리로
    g.mode = 'net';
    await p.click('button:has-text("목소리 들어 보기")'); await sleep(150); await idle(p);
    eq([await dev(p), (await played(p)).length], [0, 2], '인터넷이 끊겨도 저장한 소리는 그대로');
    await p.selectOption('#gcVoice', 'en-US-Chirp3-HD-Aoede'); await until(async () => (await dev(p)) === 1); await idle(p);
    ok(/구글에 닿지 않아/.test(await toastText(p)), `새 글은 기기 목소리로 읽고 알림(“${await toastText(p)}”)`);
    eq((await store(p)).err, '', '인터넷 끊김은 키 문제로 적지 않음');
    eq(await p.evaluate(() => window.__speech[0].text), sm, '같은 글을 기기 목소리로');
    // 옛 소리 지우기(2,000개까지)
    const kept = await p.evaluate(async () => {
      const C = window.__ear.CLIPS;
      await C.clear();
      for (let i = 0; i < 12; i++) { await C.put('v|t' + i, new ArrayBuffer(8)); await new Promise(r => setTimeout(r, 2)); }
      await C.trim(5); C.mem.clear();
      const has = []; for (let i = 0; i < 12; i++) if (await C.get('v|t' + i)) has.push(i);
      return has;
    });
    eq(kept, [7, 8, 9, 10, 11], '많아지면 오래된 소리부터 지움');
    await ctx.close();
  }

  console.log('3. 통으로 듣기·소리 구별·오늘의 훈련');
  {
    const { ctx, page: p, g } = await open();
    await connect(p); await home(p);
    let base = g.syn.length;
    await p.click('.mode:has-text("통으로 듣기")');
    await p.click('.item:has-text("대화") >> nth=0');
    await sleep(300); await idle(p);
    const said = g.syn.slice(base), lines = await p.evaluate(() => document.querySelectorAll('.script li').length);
    eq([said.length, new Set(said.map(x => x.text)).size], [lines, lines], `지문 ${lines}줄을 한 번씩`);
    const sex = await p.evaluate(vs => vs.map(v => window.__ear.GC.g(v)), [...new Set(said.map(x => x.v))]);
    ok(sex.length === 2 && sex[0] !== sex[1], `대화는 두 목소리, 남녀로(${sex.join('·')})`);
    ok(await p.evaluate(() => !document.querySelector('.script li.now')), '끝나면 표시도 끝');
    eq(await dev(p), 0, '기기 목소리는 쓰지 않음');
    await p.click('.bar .x'); await p.click('.bar .x');
    base = g.syn.length;
    await p.click('.mode:has-text("소리 구별")'); await p.click('button:has-text("시작")');
    await until(() => g.syn.length >= base + 2); await idle(p);
    ok(g.syn.slice(base).every(x => /Neural2|Wavenet/.test(x.v)), `소리 구별은 ${[...new Set(g.syn.slice(base).map(x => x.v))].join(', ')}`);
    await p.click('.choice >> nth=0'); await p.click('button:has-text("두 낱말 비교")'); await sleep(200); await idle(p);
    eq(await dev(p), 0, '두 낱말 비교도 구글 목소리로');
    await p.click('.bar .x'); await p.click('.bar .x');
    // 오늘의 훈련 한 번: 끝까지 가며 보낸 글자 수를 잼
    const used0 = await p.evaluate(() => window.__ear.GC.used());
    await p.click('.go');
    for (let k = 0; k < 90; k++) {
      const v = await p.evaluate(() => (document.querySelector('.bar h1') || {}).textContent || '');
      if (/끝/.test(v)) break;
      const did = await p.evaluate(() => {
        const vis = e => e && !e.hidden && e.offsetParent !== null, q = s => [...document.querySelectorAll(s)].find(vis);
        const next = [...document.querySelectorAll('.btn.pri')].find(b => vis(b) && /다음|마치기/.test(b.textContent));
        if (next) { next.click(); return 'next'; }
        const c = q('.choice'); if (c) { c.click(); return 'choice'; }
        const os = [...document.querySelectorAll('.q')].map(x => x.querySelector('.opt')).filter(vis); if (os.length) { os.forEach(o => o.click()); return 'opt'; }
        const t = q('textarea'); if (t && !t.readOnly) { [...document.querySelectorAll('.btn.pri')].find(b => b.textContent === '확인').click(); return 'check'; }
        const s = [...document.querySelectorAll('.btn')].find(b => vis(b) && b.textContent === '따라 했어요'); if (s) { s.click(); return 'shadow'; }
        return '';
      });
      await sleep(did === 'next' ? 450 : 60);
    }
    ok(/끝/.test(await p.textContent('.bar h1')), '오늘의 훈련을 끝까지');
    await sleep(500);
    const used = await p.evaluate(() => window.__ear.GC.used()) - used0;
    ok(used > 300 && used < 6000, `오늘의 훈련 한 번에 보낸 글자 ${used}자`);
    eq(await dev(p), 0, '훈련 내내 구글 목소리로');
    await ctx.close();
  }

  console.log('4. 안 될 때: API 꺼짐 → 다시 확인, 요청 몰림, 결제, 웹사이트 제한');
  {
    const { ctx, page: p, g } = await open();
    await connect(p);
    g.mode = 'off';
    await p.selectOption('#gcVoice', 'en-US-Chirp3-HD-Puck');
    await p.waitForSelector('#gcErr');
    ok(/Cloud Text-to-Speech API가 꺼져/.test(await p.textContent('#gcErr')) && /기기 목소리로 들려 드립니다/.test(await p.textContent('#gcErr')), 'API 꺼짐: 까닭을 설정에 붉게');
    eq(await dev(p), 1, '그 자리에서 기기 목소리로 들려줌');
    eq([/꺼져/.test(await toastText(p)), await p.evaluate(() => document.querySelector('#gcMsg').textContent)], [false, ''], '설정에서는 까닭을 한 곳에만(알림·키 칸에 되풀이하지 않음)');
    ok(await p.evaluate(() => [...document.querySelectorAll('details.help')][0].open && document.querySelector('#gcCheck').textContent === '다시 확인'), '키 칸이 펼쳐지고 단추는 ‘다시 확인’');
    await shot(p, 'gc-4-err');
    const c0 = g.calls;
    await p.click('button:has-text("목소리 들어 보기")'); await sleep(150); await idle(p);
    eq([g.calls, await dev(p)], [c0, 2], '막힌 동안은 구글에 보내지 않고 기기 목소리로');
    await home(p);
    ok(/구글 목소리 확인 필요/.test(await p.textContent('.mode:has-text("설정")')), '처음 화면 설정 줄에도 표시');
    ok(/휴대폰·컴퓨터에 들어 있는 영어 목소리로/.test(await p.textContent('.foot')), '맨 아래 글은 지금 쓰는 기기 목소리로');
    g.mode = ''; await settings(p); await p.click('#gcCheck');
    await p.waitForFunction(() => !document.querySelector('#gcErr') && document.querySelector('#gcVoice')); await idle(p);
    eq([(await store(p)).err, await p.inputValue('#gcVoice')], ['', 'en-US-Chirp3-HD-Puck'], '고친 뒤 다시 확인하면 풀리고, 고른 목소리도 그대로');
    g.mode = 'busy';
    const d0 = await dev(p);
    await p.selectOption('#gcVoice', 'en-US-Chirp3-HD-Orus'); await until(async () => (await dev(p)) === d0 + 1); await idle(p);
    ok(/요청이 몰려/.test(await toastText(p)) && !(await p.$('#gcErr')), '요청이 몰리면 잠시만 기기 목소리로');
    const c1 = g.calls;
    await p.click('button:has-text("목소리 들어 보기")'); await sleep(120); await idle(p);
    eq(g.calls, c1, '쉬는 동안 다시 보내지 않음');
    await p.evaluate(() => { window.__ear.GC.hold = 0; });
    g.mode = 'bill';
    await p.click('button:has-text("목소리 들어 보기")'); await p.waitForSelector('#gcErr');
    ok(/결제 계정/.test(await p.textContent('#gcErr')), '결제가 안 이어졌으면 그 까닭');
    g.mode = 'ref'; await p.click('#gcCheck');
    await p.waitForFunction(() => /웹사이트 제한/.test(document.querySelector('#gcMsg').textContent));
    ok(true, '웹사이트 제한에 걸렸으면 넣을 주소를 알림');
    await shot(p, 'gc-5-ref');
    // 훈련하다가 막히면 알림으로 알리고 기기 목소리로 이어 감
    g.mode = ''; await p.click('#gcCheck'); await p.waitForFunction(() => !document.querySelector('#gcErr')); await idle(p);
    g.mode = 'off'; const d1 = await dev(p);
    await home(p); await p.click('.mode:has-text("지문을 골라 한 문장씩")'); await p.click('.item >> nth=1');
    await until(async () => (await dev(p)) > d1); await idle(p);
    const tt = await toastText(p);
    ok(/API가 꺼져/.test(tt) && /설정에서 ‘다시 확인’/.test(tt), `훈련하다가 막히면 알림(${tt.length}자)`);
    ok(await p.evaluate(() => { const r = document.querySelector('#toast').getBoundingClientRect(); return r.width > innerWidth * 0.8 && r.left >= 0 && r.right <= innerWidth; }), '긴 알림은 화면 너비만큼 씀');
    await shot(p, 'gc-5b-toast', false);
    await p.click('.bar .x'); await p.click('.bar .x'); g.mode = ''; await settings(p);
    await p.click('#gcCheck'); await p.waitForFunction(() => !document.querySelector('#gcErr')); await idle(p);
    // 한 달 90만 자: 스스로 멈춤(저장한 소리는 그대로)
    const c2 = g.calls, d2 = await dev(p);
    await p.evaluate(() => { const G = window.__ear.GC; G.use[G.month()] = 899990; });
    await p.click('button:has-text("목소리 들어 보기")'); await sleep(150); await idle(p);
    eq([g.calls, await dev(p)], [c2, d2], '90만 자에 가까워도 저장한 소리는 그대로 나옴');
    await p.selectOption('#gcVoice', 'en-US-Chirp3-HD-Leda'); await until(async () => (await dev(p)) === d2 + 1); await idle(p);
    eq([g.calls, /90만 자/.test(await toastText(p)), (await store(p)).err], [c2, true, ''], '한 달 90만 자가 되면 보내지 않고 기기 목소리로, 까닭을 알림');
    await p.evaluate(() => { const G = window.__ear.GC; G.use[G.month()] = 0; G.hold = 0; });
    // 저장한 소리 지우기·키 지우기(두 번 눌러야)
    await p.click('summary:has-text("구글 키와 저장한 소리")');
    ok(await p.evaluate(() => window.__ear.CLIPS.count()) > 0, '저장한 소리가 있음');
    await p.click('button:has-text("저장한 소리 지우기")');
    await p.waitForFunction(() => /저장해 둔 소리 0개/.test(document.querySelector('#gcStat').textContent));
    ok(await p.evaluate(() => window.__ear.CLIPS.mem.size) === 0, '저장한 소리 지우기');
    await p.click('#gcForget');
    ok(await p.$('#gcVoice') && /한 번 더/.test(await p.textContent('#gcForget')), '키 지우기는 한 번 더 물음');
    await p.click('#gcForget');
    const st = await store(p);
    eq([st.key, st.on, st.voices.length, await p.evaluate(() => window.__ear.engine())], ['', false, 0, 'device'], '키를 지우면 기기 목소리로');
    await ctx.close();
  }

  console.log('5. 다른 앱에 넣은 키 쓰기');
  {
    const seed = (k, v) => `if (!localStorage.getItem('${k}')) localStorage.setItem('${k}', JSON.stringify(${JSON.stringify(v)}));`;
    const { ctx, page: p, g } = await open({ pre: seed('speak.gc', { key: OTHER, voices: [], use: {}, err: '' }) + seed('nihongo.gc', { key: OTHER, voices: [], use: {}, err: '' }) });
    await settings(p); await p.click('.seg button:has-text("구글 클라우드")');
    eq(await p.$$eval('.gcother', b => b.map(x => x.textContent)), ['‘영어 입 트기’에 넣은 키 쓰기'], '‘영어 입 트기’ 키가 있으면 단추(두 앱의 키가 같으면 하나만)');
    ok(!(await p.evaluate(() => document.querySelector('details.help').open)), '쓸 키가 있으면 만드는 법은 접어 둠');
    eq(await p.inputValue('#gcKey'), '', '그 키를 화면에 채워 넣지는 않음');
    await shot(p, 'gc-6-other');
    await p.click('.gcother'); await p.waitForSelector('#gcVoice'); await idle(p);
    eq([(await store(p)).key, g.syn.length, await p.$$eval('.gcother', b => b.length)], [OTHER, 1, 0], '누르면 바로 연결');
    eq(await p.evaluate(() => JSON.parse(localStorage.getItem('speak.gc')).key), OTHER, '다른 앱의 키는 건드리지 않음');
    ok(await p.evaluate(() => document.querySelector('.helpin').textContent.includes('읽을 영어 글')), '무엇을 구글로 보내는지 알림');
    await ctx.close();
    const b = await open({ pre: seed('speak.gc', { key: BAD, err: '키가 올바르지 않습니다.' }) + seed('nihongo.gc', { key: GOOD, err: '' }) });
    await settings(b.page); await b.page.click('.seg button:has-text("구글 클라우드")');
    eq(await b.page.$$eval('.gcother', x => x.map(y => y.textContent)), ['‘나란히 일본어’에 넣은 키 쓰기', '‘영어 입 트기’에 넣은 키 쓰기'], '막힌 키는 뒤로');
    await b.page.click('.gcother >> nth=1');
    await b.page.waitForFunction(() => /올바르지 않습니다/.test(document.querySelector('#gcMsg').textContent));
    ok(await b.page.evaluate(() => ![...document.querySelectorAll('.gcother')].some(x => x.disabled)), '틀린 키면 까닭을 보이고 다른 단추를 누를 수 있음');
    await b.ctx.close();
  }

  console.log('6. 아티팩트 판의 안내 → 웹 주소 판으로');
  {
    const { ctx, page: p } = await open({ url: ART, pre: IN_CLAUDE + `localStorage.setItem('gwi-teugi.gc', JSON.stringify({ on: true, key: 'x', voices: [['en-US-Chirp3-HD-Kore', 'f']], use: {}, err: '' }));`, synth: KO_ONLY });
    await settings(p);
    const f = await p.textContent('.field');
    ok(!(await p.$('.seg button:has-text("구글 클라우드")')) && !(await p.$('#gcKey')), '아티팩트 판에는 구글 고르기·키 칸이 없음(연결할 수 없으므로)');
    ok(/이 창에는 영어 목소리가 없어/.test(f) && /구글 클라우드 목소리는 웹 주소 판에서/.test(f), '영어 목소리가 없는 창이라는 것과 웹 주소 판에서 된다는 안내');
    eq(await p.getAttribute('a:has-text("웹 주소 판에서 구글 목소리 고르기")', 'href'), BASE + '?go=voice', '바로 가는 단추');
    eq(await p.evaluate(() => window.__ear.engine()), 'device', '저장소에 무엇이 있어도 구글로 보내지 않음');
    await shot(p, 'gc-7-artifact');
    await ctx.close();
    const c = await open({ url: ART, pre: IN_CLAUDE });
    await settings(c.page);
    ok(!/이 창에는 영어 목소리가 없어/.test(await c.page.textContent('.field')), '영어 목소리가 있는 창에서는 그 말이 없음');
    await c.ctx.close();
    const w = await open({ url: BASE + '?go=voice', wait: '#gcKey' });
    eq([await w.page.evaluate(() => location.search), await w.page.textContent('.bar h1')], ['', '설정'], '그 주소로 열면 바로 설정의 구글 칸(주소는 깨끗이)');
    await w.ctx.close();
  }

  console.log('7. 기기 목소리가 없는 화면·파일 판');
  {
    const { ctx, page: p, g } = await open({ synth: NO_SYNTH });
    ok(/소리를 낼 수 없습니다/.test(await p.textContent('.foot')), '처음에는 소리를 낼 수 없다고');
    await connect(p); await home(p);
    ok(/구글 클라우드 목소리로/.test(await p.textContent('.foot')), '구글을 연결하면 소리를 낼 수 있음');
    await p.click('.mode:has-text("통으로 듣기")'); await p.click('.item >> nth=0'); await sleep(300); await idle(p);
    ok(g.syn.length > 4 && await p.$('.script'), '지문 듣기도 됨');
    g.mode = 'net';
    await p.click('.bar .x'); await p.click('.item >> nth=3'); await idle(p);
    ok(/구글에 닿지 않아|잠시 쓸 수 없습니다/.test(await toastText(p)), '끊기면 알리고 멈춤(오류 없이)');
    await ctx.close();
    const f = await open({ url: FILE });
    await connect(f.page);
    eq([await f.page.inputValue('#gcVoice'), f.g.syn.length], ['en-US-Chirp3-HD-Kore', 1], '파일 판에서도 됨');
    await f.ctx.close();
  }

  console.log('8. 자막: 구글로 가는 글 알림, 좁은 화면·어두운 화면');
  {
    const { ctx, page: p, g } = await open({ w: 320, h: 700, dark: true });
    await settings(p); await p.click('.seg button:has-text("구글 클라우드")');
    ok(await wide(p) <= 0, '320px 키 칸: 옆으로 넘치지 않음');
    await shot(p, 'gc-8-dark320-key');
    await p.fill('#gcKey', GOOD); await p.click('#gcCheck'); await p.waitForSelector('#gcVoice'); await idle(p);
    await p.evaluate(() => { for (const d of document.querySelectorAll('details.help')) d.open = true; });
    ok(await wide(p) <= 0, '320px 연결된 칸(모두 펼침): 옆으로 넘치지 않음');
    await shot(p, 'gc-9-dark320-on');
    await home(p);
    await p.click('.mode:has-text("자막으로 연습")');
    ok(/읽을 문장만 구글로 보냅니다/.test(await p.textContent('.card')), '자막 연습: 구글 목소리로 읽을 때 문장이 구글로 간다고 알림');
    const srt = '1\n00:00:01,000 --> 00:00:03,000\nWe should leave before it gets dark.\n\n2\n00:00:04,000 --> 00:00:06,000\nI already packed your bag.\n';
    await p.setInputFiles('input[type=file]', { name: 'made-up.srt', mimeType: 'text/plain', buffer: Buffer.from(srt) });
    await p.waitForSelector('button:has-text("처음부터 시작")');
    ok(/읽을 문장을 구글로 보냅니다/.test(await p.textContent('.stage')), '영상 칸에도');
    ok(await wide(p) <= 0, '320px 자막 화면: 넘치지 않음');
    await p.click('button:has-text("처음부터 시작")'); await p.click('button:has-text("받아쓰기 시작")');
    await until(() => g.syn.some(x => /packed your bag/.test(x.text)));
    ok(g.syn.some(x => /gets dark/.test(x.text)) && await dev(p) === 0, '자막 문장을 구글 목소리로, 다음 문장은 미리');
    await ctx.close();
  }

  eq(all, [], '콘솔 오류 없음');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
