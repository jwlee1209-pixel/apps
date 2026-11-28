// 화면 시험: node test/e2e.js
// 리눅스용으로 빌드한 프로그램을 띄우고, 시험 서버(도구 배포본·영상 파일)와 시험용 yt-dlp(진짜 yt-dlp 를 감싼 것)로
// 첫 준비 → 받기(진짜 yt-dlp + ffmpeg 합치기) → 이미 받은 파일 → 오류 → 업데이트 → 취소 → 재생목록 → 끝내기를 확인한다.
// 필요: go, ffmpeg, ffprobe, zip 대신 python3, yt-dlp(파이썬 패키지, YTFAKE_REAL 로 경로를 줌)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs'), path = require('path'), os = require('os');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const REAL = process.env.YTFAKE_REAL || 'yt-dlp';
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) fails++; console.log(c ? '  ok  ' : '  FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'ytmp4-e2e-'));
  const FX = path.join(T, 'fx'), DATA = path.join(T, 'data'), HOME = path.join(T, 'home'), VID = path.join(T, '내 영상');
  for (const d of [FX, DATA, HOME, path.join(FX, 'media')]) fs.mkdirSync(d, { recursive: true });

  // ── 시험 자료: 영상(H.264)·소리(AAC)·썸네일, 도구 zip ──
  const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '4', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', path.join(FX, 'media', 'v.mp4'));
  ff('-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=44100', '-t', '4', '-c:a', 'aac', '-b:a', '128k', path.join(FX, 'media', 'a.m4a'));
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-t', '20', '-c:v', 'libx264', '-b:v', '2M', '-pix_fmt', 'yuv420p', '-an', path.join(FX, 'media', 'big.mp4'));
  ff('-f', 'lavfi', '-i', 'testsrc2=size=480x270', '-frames:v', '1', path.join(FX, 'media', 'thumb.jpg'));
  fs.writeFileSync(path.join(FX, 'version.txt'), '2026.11.23');
  const tools = path.join(T, 'tools');
  fs.mkdirSync(tools);
  fs.copyFileSync(path.join(__dirname, 'fake-ytdlp.py'), path.join(tools, 'yt-dlp'));
  const mkzip = (zipPath, files) => execFileSync('python3', ['-c', `
import sys, zipfile, json
z = zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED)
for name, body in json.loads(sys.argv[2]).items():
    i = zipfile.ZipInfo(name); i.external_attr = 0o755 << 16
    z.writestr(i, body)
z.close()`, zipPath, JSON.stringify(files)]);
  mkzip(path.join(tools, 'deno.zip'), { 'deno': '#!/bin/sh\necho "deno 2.9.8 (stable, release, x86_64-unknown-linux-gnu)"\n' });
  mkzip(path.join(tools, 'ffmpeg.zip'), {
    'ffmpeg-master-latest-linux64-gpl-shared/bin/ffmpeg': '#!/bin/sh\nexec /usr/local/bin/ffmpeg "$@"\n',
    'ffmpeg-master-latest-linux64-gpl-shared/bin/ffprobe': '#!/bin/sh\nexec ffprobe "$@"\n',
    'ffmpeg-master-latest-linux64-gpl-shared/doc/ffmpeg': 'not a binary',
    'ffmpeg-master-latest-linux64-gpl-shared/LICENSE.txt': 'license',
  });

  // ── 시험 서버: 도구 배포본(첫 ffmpeg 요청은 실패), 영상 파일(느린 것 포함) ──
  let failFfmpeg = 1;
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/tools/ffmpeg.zip' && failFfmpeg-- > 0) { res.writeHead(502); return res.end('bad gateway'); }
    let file = null, slow = false;
    if (u.pathname.startsWith('/tools/')) file = path.join(tools, path.basename(u.pathname));
    else if (u.pathname.startsWith('/media/')) file = path.join(FX, 'media', path.basename(u.pathname));
    else if (u.pathname.startsWith('/slow/')) { file = path.join(FX, 'media', 'big.mp4'); slow = true; }
    if (!file || !fs.existsSync(file)) { res.writeHead(404); return res.end('nf'); }
    const buf = fs.readFileSync(file);
    let start = 0;
    const m = /bytes=(\d+)-/.exec(req.headers.range || '');
    if (m) start = Math.min(+m[1], buf.length);
    res.writeHead(m ? 206 : 200, { 'Content-Length': buf.length - start, 'Accept-Ranges': 'bytes', ...(m ? { 'Content-Range': `bytes ${start}-${buf.length - 1}/${buf.length}` } : {}) });
    if (!slow) return res.end(buf.subarray(start));
    let pos = start;   // 1초에 약 100KB: 취소 시험용
    const tick = setInterval(() => {
      if (res.destroyed) return clearInterval(tick);
      const next = Math.min(pos + 10000, buf.length);
      res.write(buf.subarray(pos, next)); pos = next;
      if (pos >= buf.length) { clearInterval(tick); res.end(); }
    }, 100);
    res.on('close', () => clearInterval(tick));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const SP = srv.address().port;
  const media = `http://127.0.0.1:${SP}`;

  // 영상 정보(유튜브가 주는 것과 같은 모양: 화질별 영상만·소리만 형식)
  const fmts = (v, a) => [
    { format_id: '140', url: a, ext: 'm4a', vcodec: 'none', acodec: 'mp4a.40.2', abr: 128, tbr: 128, protocol: 'http' },
    { format_id: '251', url: a, ext: 'webm', vcodec: 'none', acodec: 'opus', abr: 160, tbr: 160, protocol: 'http' },
    { format_id: '136', url: v, ext: 'mp4', vcodec: 'avc1.4d401f', acodec: 'none', width: 1280, height: 720, fps: 30, tbr: 1500, protocol: 'http' },
    { format_id: '137', url: v, ext: 'mp4', vcodec: 'avc1.640028', acodec: 'none', width: 1920, height: 1080, fps: 30, tbr: 3000, protocol: 'http' },
    { format_id: '248', url: v, ext: 'webm', vcodec: 'vp9', acodec: 'none', width: 1920, height: 1080, fps: 30, tbr: 2500, protocol: 'http' },
    { format_id: '313', url: v, ext: 'webm', vcodec: 'vp9', acodec: 'none', width: 3840, height: 2160, fps: 30, tbr: 15000, protocol: 'http' },
    { format_id: '18', url: v, ext: 'mp4', vcodec: 'avc1.42001E', acodec: 'mp4a.40.2', width: 640, height: 360, fps: 30, tbr: 500, protocol: 'http' },
  ];
  const info = (id, title, extra = {}, v = `${media}/media/v.mp4`, a = `${media}/media/a.m4a`) => ({
    id, title, uploader: '시험 채널', duration: 4, thumbnail: `${media}/media/thumb.jpg`, extractor: 'youtube', extractor_key: 'Youtube',
    webpage_url: 'https://www.youtube.com/watch?v=' + id, _type: 'video', epoch: 1700000000, formats: fmts(v, a), ...extra });
  const wj = (name, o) => fs.writeFileSync(path.join(FX, name), JSON.stringify(o));
  wj('merge.json', info('merge01', '말 체고 재는 법 / 시험: 영상?'));
  wj('merge2.json', info('korean02', '두 번째 영상 — 한글 제목'));
  wj('merge3.json', info('best03', '세 번째 — 최고 화질'));
  wj('slow.json', info('slow01', '느린 영상', {}, `${media}/slow/v.mp4`, `${media}/media/a.m4a`));
  wj('pl.json', { _type: 'playlist', id: 'PL1', title: '말 영상 모음', uploader: '시험 채널', extractor: 'youtube:tab', extractor_key: 'YoutubeTab',
    webpage_url: 'https://www.youtube.com/playlist?list=PL1',
    entries: [info('p1', '첫 번째 영상'), info('p2', '두 번째 영상', {}, `${media}/media/none.mp4`, `${media}/media/none.m4a`), info('p3', '세 번째 영상')] });

  // ── 프로그램 빌드·실행 ──
  const BIN = path.join(OUT, 'ytmp4-test');
  execFileSync('go', ['build', '-o', BIN, '.'], { cwd: ROOT, stdio: 'inherit' });
  const pickFile = path.join(T, 'pick.txt');
  fs.writeFileSync(pickFile, VID);
  const env = { ...process.env, HOME, YTFAKE_DIR: FX, YTFAKE_REAL: REAL, YTMP4_TEST_PICK_FILE: pickFile };
  function startApp(extra = []) {
    const p = spawn(BIN, ['-no-browser', '-test', '-data', DATA, '-tools-base', `${media}/tools/`, ...extra], { env });
    let outBuf = '';
    p.stderr.on('data', d => process.stderr.write(d));
    return new Promise((res, rej) => {
      p.stdout.on('data', d => {
        outBuf += d;
        const m = /READY (\d+) ([0-9a-f]+)/.exec(outBuf);
        if (m) res({ proc: p, port: +m[1], token: m[2] });
      });
      p.on('exit', c => rej(new Error('프로그램이 바로 끝남: ' + c)));
    });
  }
  let app = await startApp();
  const base = `http://127.0.0.1:${app.port}`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 2, locale: 'ko-KR', permissions: ['clipboard-read', 'clipboard-write'] });
  const errors = [];
  let page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/#t=${app.token}`);
  const api = async (p, body) => page.evaluate(async ([p, body, t]) => {
    const r = await fetch(p, { method: body ? 'POST' : 'GET', headers: { 'X-Token': t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return r.json();
  }, [p, body, app.token]);
  const jobs = async () => (await api('/api/state')).jobs;
  const waitJob = async (pred, ms = 30000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const j = (await jobs()).find(pred); if (j && j.state !== 'wait' && j.state !== 'run') return j; await sleep(300); }
    return (await jobs()).find(pred);
  };
  const calls = () => fs.readFileSync(path.join(FX, 'calls.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));

  console.log('① 보안: 다른 주소·표 없는 요청 막기');
  {
    const r1 = await fetch(`${base}/api/state`);
    ok(r1.status === 403, '표 없는 API 요청 → 403');
    const r2 = await new Promise(r => http.get({ host: '127.0.0.1', port: app.port, path: '/api/state', headers: { 'X-Token': app.token, Host: `evil.example:${app.port}` } }, res => { res.resume(); r(res.statusCode); }));
    ok(r2 === 403, '다른 이름(Host)으로 온 요청(DNS 리바인딩) → 403: ' + r2);
    ok(!/t=/.test(page.url()), '주소창에서 표를 지움: ' + page.url());
  }

  console.log('② 첫 준비(도구 받기, 첫 시도 실패 → 다시 시도)');
  {
    await page.waitForSelector('.setup');
    ok(/처음 한 번 준비/.test(await page.textContent('.setup')), '준비 화면');
    ok((await page.$$('.tools li')).length === 3, '도구 세 가지 설명: ' + (await page.$$eval('.tools b', b => b.map(x => x.textContent))).join(', '));
    await page.screenshot({ path: path.join(OUT, 'yt-1-setup.png') });
    await page.click('#btnSetup');
    await page.waitForSelector('.errbox', { timeout: 15000 });
    const eb = await page.textContent('.errbox');
    ok(/받지 못했습니다/.test(eb) && /HTTP 502/.test(eb), '실패하면 이유와 직접 받는 방법: ' + eb.slice(0, 60));
    ok(await page.isVisible('#btnToolsDir') && /다시 시도/.test(await page.textContent('#btnSetup')), '도구 폴더 열기·다시 시도');
    await page.screenshot({ path: path.join(OUT, 'yt-2-setup-fail.png') });
    await page.click('#btnSetup');
    await page.waitForSelector('#urls', { timeout: 20000 });
    const bin = fs.readdirSync(path.join(DATA, 'bin')).sort();
    ok(['deno', 'ffmpeg', 'ffprobe', 'yt-dlp'].every(f => bin.includes(f)) && !bin.some(f => /LICENSE|download|\.new$/.test(f)), '도구 폴더: ' + bin.join(', '));
    await page.waitForFunction(() => /yt-dlp 2026\.11\.23/.test(document.querySelector('#foot').textContent) && /Deno 2\.9\.8/.test(document.querySelector('#foot').textContent), null, { timeout: 10000 });
    ok(true, '아래쪽에 도구 판: ' + (await page.textContent('#foot')).replace(/\s+/g, ' ').slice(70, 150));
  }

  console.log('③ 저장 위치 바꾸기');
  {
    ok((await page.textContent('#folderText')) === path.join(HOME, 'Downloads'), '처음 저장 위치: 다운로드 폴더');
    await page.click('#btnPick');
    await page.waitForFunction(v => document.querySelector('#folderText').textContent === v, VID, { timeout: 5000 });
    ok(fs.existsSync(VID), '고른 폴더로 바꾸고 폴더를 만듦');
    fs.writeFileSync(pickFile, 'unavailable');
    await page.click('#btnPick');
    await page.waitForSelector('#folderInput');
    ok(/직접 적어/.test(await page.textContent('#typed')), '폴더 고르기 창이 막히면 직접 입력');
    await page.fill('#folderInput', 'C:상대경로');
    await page.click('#btnTypedSave');
    await page.waitForTimeout(300);
    ok(/전체 경로/.test(await page.textContent('#toast')), '잘못된 경로는 알림');
    await page.fill('#folderInput', VID);
    await page.click('#btnTypedSave');
    await page.waitForTimeout(400);
    ok(!(await page.$('#folderInput')) && (await page.textContent('#folderText')) === VID, '직접 입력으로도 바꿈');
  }

  console.log('④ 받기: 1080p H.264 + AAC → MP4 하나로(진짜 yt-dlp·ffmpeg)');
  let mergedPath = '';
  {
    await page.fill('#urls', 'https://www.youtube.com/watch?v=merge01');
    await page.click('#btnGo');
    await page.waitForSelector('.job');
    const j = await waitJob(x => x.url.includes('merge01'));
    ok(j && j.state === 'done', '저장했습니다: ' + (j && (j.err || j.state)));
    mergedPath = j.files[0];
    ok(path.dirname(mergedPath) === VID && /말 체고 재는 법 ⧸ 시험： 영상？\.mp4$/.test(mergedPath), '파일 이름(윈도우에서 못 쓰는 글자는 비슷한 글자로): ' + path.basename(mergedPath));
    const probe = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name', '-of', 'csv=p=0', mergedPath]).toString().trim().split('\n').sort();
    ok(probe.join(' ') === 'aac,audio h264,video', 'MP4 안에 H.264 영상과 AAC 소리: ' + probe.join(' / '));
    const c = calls().filter(a => a.includes('--') && a[a.indexOf('--') + 1].includes('merge01')).pop();
    const s = c.join(' ');
    ok(/-S lang,res:1080,vcodec:h264/.test(s) && /--merge-output-format mp4/.test(s) && /--js-runtimes deno:\S+\/deno/.test(s) && /--ffmpeg-location/.test(s), 'yt-dlp 인자: 1080p·H.264 우선, MP4 로 합치기, Deno 위치');
    await page.waitForSelector('.job .jstat--ok');
    const card = await page.textContent('.job');
    ok(/말 체고 재는 법/.test(card) && /시험 채널/.test(card) && /1080p H\.264/.test(card) && /저장했습니다/.test(card), '카드: 제목·채널·화질·저장했습니다');
    await page.click('.job [data-act="play"]');
    await page.click('.job [data-act="reveal"]');
    await page.waitForTimeout(300);
    const opened = await api('/api/test/opened');
    ok(opened.includes('play:' + mergedPath) && opened.includes('reveal:' + mergedPath), '재생·폴더에서 보기 → 그 파일');
    await page.screenshot({ path: path.join(OUT, 'yt-3-done.png') });
  }

  console.log('④-2 MP3 로 받기: 가장 좋은 소리 → MP3 192kbps, 제목·채널·표지 그림');
  {
    await page.click('#fseg [data-f="mp3"]');
    ok((await page.textContent('#qlabel')) === '음질' && (await page.textContent('#btnGo')) === 'MP3로 저장', 'MP3 를 고르면 ‘음질’과 ‘MP3로 저장’');
    ok((await page.getAttribute('#qseg [data-q="192"]', 'aria-pressed')) === 'true' && /표지 그림/.test(await page.textContent('#qnote')), '기본 192kbps, 설명');
    await page.screenshot({ path: path.join(OUT, 'yt-8-mp3-form.png') });
    await page.fill('#urls', 'https://www.youtube.com/watch?v=merge01');
    await page.click('#btnGo');
    const a = await waitJob(x => x.url.includes('merge01') && x.format === 'mp3');
    ok(a && a.state === 'done' && /말 체고 재는 법 ⧸ 시험： 영상？\.mp3$/.test((a.files || [])[0] || ''), '같은 영상도 MP3 로 따로 받음: ' + (a && (a.err || path.basename(a.files[0]))));
    const pr = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,codec_type,bit_rate:stream_disposition=attached_pic:format_tags=title,artist', '-of', 'json', a.files[0]]).toString());
    const au = pr.streams.find(x => x.codec_type === 'audio'), pic = pr.streams.find(x => x.disposition && x.disposition.attached_pic);
    ok(au && au.codec_name === 'mp3' && Math.abs(+au.bit_rate - 192000) < 2000, `MP3 ${au && au.bit_rate / 1000}kbps`);
    ok(pr.format.tags && pr.format.tags.title === '말 체고 재는 법 / 시험: 영상?' && pr.format.tags.artist === '시험 채널', '태그: 제목·채널 → ' + JSON.stringify(pr.format.tags));
    ok(!!pic, '표지 그림(썸네일) 넣음');
    const c = calls().filter(x => x.includes('--') && x[x.indexOf('--') + 1].includes('merge01') && x.includes('-x')).pop().join(' ');
    ok(/-f ba\/b -x --audio-format mp3 --audio-quality 192K --embed-metadata --embed-thumbnail/.test(c) && !/--merge-output-format/.test(c), 'yt-dlp 인자: 소리만 받아 MP3 로, 태그·표지');
    await page.waitForFunction(id => { const li = document.querySelector(`.job[data-id="${id}"]`); return !!(li && li.querySelector('.jstat--ok') && /MP3 192kbps/.test(li.textContent)); }, a.id, { timeout: 5000 });
    ok(true, '카드: MP3 192kbps · 저장했습니다');
    await page.screenshot({ path: path.join(OUT, 'yt-9-mp3-done.png') });
    await page.click('#qseg [data-q="128"]');
    await page.waitForTimeout(300);
    let st = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8'));
    ok(st.format === 'mp3' && st.aquality === '128', '형식·음질 기억: ' + st.format + ' ' + st.aquality);
    await page.click('#fseg [data-f="mp4"]');
    ok((await page.textContent('#qlabel')) === '화질' && (await page.getAttribute('#qseg [data-q="1080"]', 'aria-pressed')) === 'true', 'MP4 로 돌아가면 화질(1080p) 그대로');
    await page.waitForTimeout(300);
    st = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8'));
    ok(st.format === 'mp4' && st.quality === '1080' && st.aquality === '128', '설정: ' + JSON.stringify([st.format, st.quality, st.aquality]));
  }

  console.log('⑤ 같은 영상 다시, 주소 여러 개, 잘못된 주소');
  {
    await page.fill('#urls', 'https://www.youtube.com/watch?v=merge01\nhttps://youtu.be/korean02?si=abc');
    ok(/주소 2개/.test(await page.textContent('#urlHint')), '주소 2개 알림');
    await page.click('#btnGo');
    const j1 = await waitJob(x => x.url.includes('merge01') && x.format === 'mp4' && x.id > 1);
    ok(j1 && j1.state === 'done' && j1.existed, '이미 받은 영상: 받지 않고 ‘이미 받아 둔 파일’');
    const j2 = await waitJob(x => x.url.includes('korean02'));
    ok(j2 && j2.state === 'done' && /두 번째 영상 — 한글 제목\.mp4$/.test((j2.files || [])[0]), '두 번째 주소(youtu.be 짧은 주소)도 차례로: ' + (j2 && (j2.err || path.basename((j2.files || [])[0] || ''))));
    await page.fill('#urls', '안녕하세요');
    ok(/주소가 아닌 글자/.test(await page.textContent('#urlHint')), '주소가 아니면 입력 칸 아래 경고');
    await page.click('#btnGo');
    await page.waitForTimeout(300);
    ok(/알아볼 수 없습니다/.test(await page.textContent('#toast')), '저장을 눌러도 알림');
    await page.fill('#urls', '');
  }

  console.log('⑥ 오류: 봇 확인·삭제된 영상·유튜브 변경(업데이트 단추)');
  {
    await page.fill('#urls', 'https://www.youtube.com/watch?v=bot01\nhttps://www.youtube.com/watch?v=gone01\nhttps://www.youtube.com/watch?v=sig01');
    await page.click('#btnGo');
    const b = await waitJob(x => x.url.includes('bot01'));
    ok(b.state === 'error' && /자동 접속으로 의심/.test(b.err), '봇 확인: ' + b.err);
    const g = await waitJob(x => x.url.includes('gone01'));
    ok(/볼 수 없는 영상/.test(g.err), '삭제된 영상: ' + g.err);
    const s = await waitJob(x => x.url.includes('sig01'));
    ok(s.hint === 'update' && /yt-dlp 업데이트/.test(s.err), '유튜브 변경: ' + s.err);
    await page.waitForSelector('.job--err [data-act="update"]');
    await page.screenshot({ path: path.join(OUT, 'yt-4-errors.png'), fullPage: true });
    await page.click('.job--err [data-act="update"]');
    await page.waitForFunction(() => /2026\.12\.01/.test(document.querySelector('#foot').textContent), null, { timeout: 15000 });
    await page.waitForFunction(() => /2026\.12\.01 판으로 업데이트/.test(document.querySelector('#toast').textContent), null, { timeout: 5000 });
    ok(true, '업데이트 단추 → yt-dlp -U → 새 판 알림');
    ok(calls().some(a => a[0] === '-U'), 'yt-dlp -U 실행');
    // 다시 받기 → 목록에서 지우기
    const before = (await jobs()).length;
    await page.click(`.job[data-id="${g.id}"] [data-act="retry"]`);
    await sleep(400);
    const g2 = await waitJob(x => x.id === g.id);
    ok(g2.state === 'error', '다시 받기(같은 결과)');
    await page.click(`.job[data-id="${g.id}"] [data-act="remove"]`);
    await page.waitForTimeout(400);
    ok((await jobs()).length === before - 1 && !(await page.$(`.job[data-id="${g.id}"]`)), '목록에서 지우기');
  }

  console.log('⑦ 취소: 받는 중 진행률 → 취소 → 임시 파일 정리');
  {
    await page.fill('#urls', 'https://www.youtube.com/watch?v=slow01');
    await page.click('#btnGo');
    await page.waitForFunction(() => /영상 받는 중 \d+%/.test(document.body.textContent), null, { timeout: 20000 });
    await page.waitForFunction(() => { const i = document.querySelector('.strip i'); return i && parseFloat(i.style.width) > 3; }, null, { timeout: 15000 });
    const st = await page.textContent('.job .jstat');
    ok(/영상 받는 중 \d+% · [\d.]+(KB|MB)\/s/.test(st), '진행률·속도: ' + st);
    await page.screenshot({ path: path.join(OUT, 'yt-5-progress.png') });
    const parts = fs.readdirSync(VID).filter(f => /\.part$/.test(f));
    ok(parts.length > 0, '받는 중 임시 파일: ' + parts.join(', '));
    await page.click('.job [data-act="cancel"]');
    const c = await waitJob(x => x.url.includes('slow01'), 10000);
    ok(c.state === 'cancel', '취소했습니다');
    await sleep(500);
    ok(!fs.readdirSync(VID).some(f => /\.part$|\.ytdl$|\.f\d+\./.test(f)), '임시 파일 정리: ' + fs.readdirSync(VID).join(', '));
  }

  console.log('⑧ 재생목록(3개 중 1개 실패)');
  {
    await page.fill('#urls', 'https://www.youtube.com/playlist?list=PL1');
    ok(await page.isVisible('#plCheck') && await page.isChecked('#plCheck') && await page.isDisabled('#plCheck'), '재생목록만 가리키는 주소: 전체 받기 켜짐(바꿀 수 없음)');
    await page.click('#btnGo');
    const p = await waitJob(x => x.url.includes('list=PL1'), 40000);
    ok(p.state === 'done' && p.files.length === 2 && p.failed === 1, `2개 저장·1개 실패: ${p.files.length}/${p.failed} ${p.err}`);
    ok(p.files.every(f => path.dirname(f) === path.join(VID, '말 영상 모음')) && /001 첫 번째 영상\.mp4$/.test(p.files[0]), '재생목록 이름 폴더 안에 번호 붙여: ' + p.files.map(f => path.basename(f)).join(', '));
    await page.waitForFunction(() => /2개 저장했습니다 · 1개는 받지 못했습니다/.test(document.body.textContent), null, { timeout: 5000 });
    ok(/재생목록 · 말 영상 모음/.test(await page.textContent(`.job[data-id="${p.id}"]`)), '카드 제목: 재생목록 이름');
    await page.fill('#urls', 'https://www.youtube.com/watch?v=merge01&list=PL1');
    ok(!(await page.isChecked('#plCheck')) && !(await page.isDisabled('#plCheck')), '영상+재생목록 주소: 기본은 영상 하나만(바꿀 수 있음)');
    await page.fill('#urls', '');
  }

  console.log('⑨ 최고 화질은 VP9 4K, 화질 기억');
  {
    await page.click('#qseg [data-q="best"]');
    ok(/4K/.test(await page.textContent('#qnote')), '최고 화질 설명');
    await page.fill('#urls', 'https://www.youtube.com/watch?v=best03');
    await page.click('#btnGo');
    const j = await waitJob(x => x.url.includes('best03'));
    ok(j.state === 'done' && !j.existed && j.height === 2160 && /^vp0?9/.test(j.vcodec) && fs.existsSync(j.files[0]), `최고 화질: ${j.height}p ${j.vcodec} → ${path.basename(j.files[0] || '')}`);
    const c = calls().filter(a => a.includes('--') && a[a.indexOf('--') + 1].includes('best03')).pop().join(' ');
    ok(/-S lang,res,vcodec:vp9/.test(c), 'yt-dlp 인자: 해상도 우선, VP9');
    const s = JSON.parse(fs.readFileSync(path.join(DATA, 'settings.json'), 'utf8'));
    ok(s.quality === 'best' && s.folder === VID, '설정 저장: 화질·폴더');
    await page.click('#qseg [data-q="1080"]');
  }

  console.log('⑩ 어두운 화면·좁은 창');
  {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.screenshot({ path: path.join(OUT, 'yt-6-dark.png') });
    await page.setViewportSize({ width: 420, height: 900 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    ok(!over, '좁은 창에서 옆으로 넘치지 않음');
    await page.screenshot({ path: path.join(OUT, 'yt-7-narrow.png') });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 900, height: 1000 });
  }

  console.log('⑪ 한 번에 하나만 켜기, 끝내기, 탭을 닫으면 저절로 끝남');
  {
    const second = spawn(BIN, ['-data', DATA], { env: { ...env, PATH: '/nonexistent' } });   // 브라우저 열기는 실패해도 됨
    const code = await new Promise(r => { const t = setTimeout(() => { second.kill(); r('timeout'); }, 5000); second.on('exit', c => { clearTimeout(t); r(c); }); });
    ok(code === 0, '이미 켜져 있으면 두 번째 실행은 바로 끝남: ' + code);
    ok((await fetch(`${base}/api/ping`, { headers: { 'X-Token': app.token } })).status === 200, '첫 번째는 그대로');
    const exited = new Promise(r => app.proc.on('exit', r));
    await page.click('#btnQuit');
    await page.waitForSelector('.bye');
    await Promise.race([exited, sleep(5000)]);
    ok(app.proc.exitCode !== null, '끝내기 → 프로그램 종료');
    ok(!fs.existsSync(path.join(DATA, 'instance.json')), '실행 표시 파일 정리');

    app = await startApp();
    const b2 = `http://127.0.0.1:${app.port}`;
    const p2 = await ctx.newPage();
    await p2.goto(`${b2}/#t=${app.token}`);
    await p2.waitForSelector('#urls');
    ok((await p2.textContent('#folderText')) === VID, '다시 켜도 저장 위치 유지');
    const ex2 = new Promise(r => app.proc.on('exit', r));
    await p2.close({ runBeforeUnload: true });
    const t0 = Date.now();
    await Promise.race([ex2, sleep(12000)]);
    ok(app.proc.exitCode !== null, `탭을 닫으면 몇 초 뒤 저절로 끝남(${((Date.now() - t0) / 1000).toFixed(1)}초)`);
  }

  ok(!errors.length, '화면 오류 없음' + (errors.length ? ': ' + errors.slice(0, 3).join(' / ') : ''));
  await browser.close();
  srv.close();
  try { if (app.proc.exitCode === null) app.proc.kill(); } catch (e) { /* 끝남 */ }
  fs.rmSync(T, { recursive: true, force: true });
  console.log(fails ? `\n${fails}개 실패 (${n}개 중)` : `\ne2e: ${n}개 통과`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
