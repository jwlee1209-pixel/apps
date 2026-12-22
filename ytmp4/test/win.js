// 윈도우용 exe 시험(선택): node test/win.js [exe 경로]
// 내놓을 exe 를 Wine 에서 띄우고, 진짜 윈도우용 도구(yt-dlp·FFmpeg·Deno 공식 배포본)로
// 받기 → 이름 붙이기 → 취소 → 망가진 도구 다시 받기 → 줄이기 → 끝내기·갑자기 꺼짐을 확인한다. 유튜브에는 접속하지 않는다(시험 서버의 영상만).
// 필요: wine64(apt install wine64 wine), go, ffmpeg, python3. 도구는 처음 한 번 GitHub 에서 받아 YTWIN_CACHE(기본 /tmp/ytmp4-win)에 둔다.
// yt-dlp.exe(한 파일) 는 압축을 풀 때 쓰는 임시 이름 함수를 Wine 이 다르게 만들어 돌지 않는다 → 풀어 둔 공식 배포본(yt-dlp_win.zip)을
// 작은 껍데기 exe 로 띄운다. 진짜도 부모(압축 풀기)와 자식(받기) 두 프로그램이라 모양이 같다.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const CACHE = process.env.YTWIN_CACHE || '/tmp/ytmp4-win';
let fails = 0, n = 0;
const ok = (c, m) => { n++; if (!c) fails++; console.log(c ? '  ok  ' : '  FAIL', m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WRAP = `package main
import ("os"; "os/exec")
func main() {
	c := exec.Command(os.Getenv("YTWIN_REAL"), os.Args[1:]...)
	c.Stdout, c.Stderr = os.Stdout, os.Stderr
	if err := c.Run(); err != nil {
		if e, ok := err.(*exec.ExitError); ok { os.Exit(e.ExitCode()) }
		os.Exit(255)
	}
}
`;

(async () => {
  fs.mkdirSync(CACHE, { recursive: true });
  const T = fs.mkdtempSync(path.join(os.tmpdir(), 'ytmp4-win-t-'));
  const tools = path.join(T, 'tools'), media = path.join(T, 'media');
  for (const d of [tools, media]) fs.mkdirSync(d);

  // ── 도구: 공식 배포본 ──
  const need = (name, url) => { const p = path.join(CACHE, name); if (!fs.existsSync(p)) { console.log('받는 중:', url); execFileSync('curl', ['-fsSL', '-o', p + '.tmp', url]); fs.renameSync(p + '.tmp', p); } return p; };
  const ffzip = need('ffmpeg.zip', 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl-shared.zip');
  const denozip = need('deno.zip', 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip');
  const ytzip = need('yt-dlp_win.zip', 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_win.zip');
  const ytdir = path.join(CACHE, 'yt-dlp_win');
  if (!fs.existsSync(path.join(ytdir, 'yt-dlp.exe'))) execFileSync('python3', ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', ytzip, ytdir]);
  fs.symlinkSync(ffzip, path.join(tools, 'ffmpeg.zip'));
  fs.symlinkSync(denozip, path.join(tools, 'deno.zip'));
  fs.writeFileSync(path.join(T, 'wrap.go'), WRAP);
  const goenv = { ...process.env, GOOS: 'windows', GOARCH: 'amd64', CGO_ENABLED: '0' };
  execFileSync('go', ['build', '-o', path.join(tools, 'yt-dlp.exe'), path.join(T, 'wrap.go')], { cwd: T, env: goenv, stdio: 'inherit' });
  let EXE = process.argv[2] && path.resolve(process.argv[2]);
  if (!EXE) { EXE = path.join(T, 'ytmp4.exe'); execFileSync('go', ['build', '-ldflags', '-H=windowsgui', '-o', EXE, '.'], { cwd: ROOT, env: goenv, stdio: 'inherit' }); }

  // ── 영상: 영상·소리가 따로인 DASH(유튜브와 같은 모양), 주소의 파일 이름이 제목이 된다 ──
  const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
  const dash = (dir, name, src, freq, secs, rate) => {
    fs.mkdirSync(path.join(media, dir));
    ff('-f', 'lavfi', '-i', `${src}=size=1280x720:rate=30`, '-f', 'lavfi', '-i', `sine=frequency=${freq}:sample_rate=44100`, '-t', String(secs),
      '-filter_complex', '[0:v]split=2[a][b];[b]scale=640:360[c]', '-map', '[a]', '-map', '[c]', '-map', '1:a', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', ...(rate ? ['-b:v:0', rate] : []), '-g', '60', '-c:a', 'aac', '-b:a', '128k',
      '-f', 'dash', '-seg_duration', '2', '-use_template', '1', '-use_timeline', '1', '-adaptation_sets', 'id=0,streams=v id=1,streams=a', path.join(media, dir, name + '.mpd'));
  };
  dash('a', '오늘의 경기', 'testsrc2', 440, 6);
  dash('b', '오늘의 경기', 'smptebars', 880, 6);
  dash('slow', '느린 영상', 'testsrc2', 440, 20, '3M');
  ff('-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30', '-f', 'lavfi', '-i', 'sine', '-t', '20', '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '5M', '-c:a', 'aac', '-shortest', path.join(media, '줄일 영상.mp4'));

  fs.mkdirSync(path.join(media, 'many'));   // 한 쪽에 영상이 셋
  for (const [f, src] of [['x1.mp4', 'testsrc2'], ['x2.mp4', 'smptebars'], ['x3.mp4', 'testsrc']]) ff('-f', 'lavfi', '-i', `${src}=size=640x360:rate=30`, '-f', 'lavfi', '-i', 'sine', '-t', '3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', path.join(media, 'many', f));
  fs.writeFileSync(path.join(media, 'many', '글.html'), '<!doctype html><html><head><meta charset="utf-8"><title>여러 영상</title></head><body>' + [1, 2, 3].map(i => `<video controls><source src="x${i}.mp4" type="video/mp4"></video>`).join('') + '</body></html>');

  const toolHits = [];
  let toolsDown = false, slowOn = false;
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u.startsWith('/tools/')) { toolHits.push(path.basename(u)); if (toolsDown) { res.writeHead(502); return res.end(); } }
    const f = u.startsWith('/tools/') ? path.join(tools, path.basename(u)) : path.join(media, u);
    if (!f.startsWith(T) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    const buf = fs.readFileSync(f), slow = slowOn && u.startsWith('/slow/') && !/\.mpd$/.test(u);
    res.writeHead(200, { 'Content-Length': buf.length, 'Content-Type': /\.mpd$/.test(u) ? 'application/dash+xml' : /\.html$/.test(u) ? 'text/html; charset=utf-8' : /\.mp4$/.test(u) ? 'video/mp4' : 'application/octet-stream' });
    if (req.method === 'HEAD') return res.end();
    if (!slow) return res.end(buf);
    let pos = 0;   // 1초에 약 100KB
    const tick = setInterval(() => { if (res.destroyed) return clearInterval(tick); res.write(buf.subarray(pos, pos += 10000)); if (pos >= buf.length) { clearInterval(tick); res.end(); } }, 100);
    res.on('close', () => clearInterval(tick));
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const U = (dir, name) => `${base}/${dir}/${encodeURIComponent(name)}.mpd`;

  // ── Wine ──
  const PFX = path.join(T, 'prefix'), C = path.join(PFX, 'drive_c');
  const wenv = { HOME: T, PATH: '/usr/bin:/bin', LANG: 'C.UTF-8', WINEPREFIX: PFX, WINEDEBUG: '-all', WINEDLLOVERRIDES: 'mscoree=;mshtml=', YTWIN_REAL: 'Z:' + path.join(ytdir, 'yt-dlp.exe').replace(/\//g, '\\') };
  execFileSync('wine', ['wineboot', '-i'], { env: wenv, stdio: 'ignore' });
  const DATA = path.join(C, 'ytdata'), BIN = path.join(DATA, 'bin'), OUT = path.join(C, '내 영상');
  let app;
  async function start() {
    const p = spawn('wine', [EXE, '-no-browser', '-test', '-data', 'C:\\ytdata', '-tools-base', base + '/tools/'], { env: wenv, stdio: ['ignore', 'pipe', 'ignore'] });
    let buf = '';
    const m = await new Promise((r, j) => {
      p.stdout.on('data', d => { buf += d; const x = /READY (\d+) ([0-9a-f]+)/.exec(buf); if (x) r(x); });
      p.on('exit', c => j(new Error('exe 가 바로 끝남 ' + c)));
      setTimeout(() => j(new Error('exe 가 시작되지 않음')), 60000).unref();
    });
    app = { proc: p, gone: new Promise(r => p.on('exit', r)), port: +m[1], token: m[2] };
  }
  const api = (p, body) => fetch(`http://127.0.0.1:${app.port}${p}`, { method: body ? 'POST' : 'GET', headers: { 'X-Token': app.token, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(r => r.json());
  const state = () => api('/api/state');
  const until = async (f, ms = 60000) => { const t0 = Date.now(); for (;;) { const v = await f(); if (v || Date.now() - t0 > ms) return v; await sleep(200); } };
  const lastId = async () => Math.max(0, ...(await state()).jobs.map(j => j.id));
  const finished = (pred, ms = 90000) => until(async () => (await state()).jobs.find(j => pred(j) && j.state !== 'wait' && j.state !== 'run'), ms);
  const get = async (url, format = 'mp4', quality = '720') => { const id = await lastId(); await api('/api/jobs', { urls: [url], format, quality }); return (await finished(j => j.id > id)) || { state: '시간 초과', files: [] }; };
  const again = async id => { await api(`/api/jobs/${id}/retry`, {}); await sleep(300); return finished(j => j.id === id); };
  const setupDone = () => until(async () => { const s = await state(); return !s.setup.running && (s.setup.error || s.tools.every(t => t.version || t.bad)) && s; }, 120000);
  const names = () => fs.readdirSync(OUT).sort();
  const noStage = () => !names().some(f => f.startsWith('.ytmp4-'));
  const win = f => 'C:\\내 영상\\' + f, lin = w => path.join(C, ...w.replace(/^C:\\/i, '').split('\\'));
  const sha = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
  const probe = f => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name,height:format=duration', '-of', 'json', f]));
  const said = j => `${j.state} ${(j.files || [])[0] || ''} ${j.err || ''} ${j.detail || ''}`.replace(/\s+/g, ' ').trim();

  console.log('① 첫 준비: 공식 도구를 받아 풀고 판을 읽기');
  await start();
  await api('/api/setup', {});
  let s = await setupDone();
  ok(s.ready && s.tools.every(t => t.ok && !t.bad && t.version), '도구: ' + s.tools.map(t => t.name + ' ' + t.version).join(', ') + ' ' + s.setup.error + s.setup.detail);
  ok(fs.readdirSync(BIN).some(f => /^avcodec-\d+\.dll$/.test(f)) && fs.existsSync(path.join(BIN, 'ffprobe.exe')), 'FFmpeg dll·ffprobe');
  await api('/api/folder', { folder: 'C:\\내 영상' });
  ok((await state()).settings.folder === 'C:\\내 영상', '저장 위치(한글·빈칸): ' + (await state()).settings.folder);

  console.log('② 받기·합치기·제목이 같은 영상');
  const a1 = await get(U('a', '오늘의 경기'));
  ok(a1.state === 'done' && a1.files[0] === win('오늘의 경기.mp4') && probe(lin(a1.files[0])).streams.map(x => x.codec_name).sort().join() === 'aac,h264', '받아서 합침: ' + said(a1));
  const h1 = sha(lin(win('오늘의 경기.mp4')));
  const a2 = await get(U('b', '오늘의 경기'));
  ok(a2.state === 'done' && a2.files[0] === win('오늘의 경기 (2).mp4') && /번호를 붙였습니다/.test(a2.note), '제목이 같은 다른 영상: ' + said(a2));
  const a3 = await get(U('a', '오늘의 경기')), a4 = await get(U('b', '오늘의 경기'));
  ok(a3.existed && a3.files[0] === win('오늘의 경기.mp4') && a4.existed && a4.files[0] === win('오늘의 경기 (2).mp4'), '다시 넣으면 이미 있음: ' + said(a3) + ' / ' + said(a4));
  const a5 = await get(U('a', '오늘의 경기'), 'mp4', '360');
  ok(a5.files[0] === win('오늘의 경기 (360p).mp4') && probe(lin(a5.files[0])).streams.some(x => x.height === 360), '다른 화질: ' + said(a5));
  const m1 = await get(U('a', '오늘의 경기'), 'mp3', '192'), hm = m1.state === 'done' && sha(lin(m1.files[0]));
  const m2 = await get(U('b', '오늘의 경기'), 'mp3', '192'), m3 = await get(U('a', '오늘의 경기'), 'mp3', '192');
  ok(m1.files[0] === win('오늘의 경기.mp3') && m2.files[0] === win('오늘의 경기 (2).mp3') && m3.existed && m3.files[0] === m1.files[0] && sha(lin(m1.files[0])) === hm, 'MP3 도: ' + [m1, m2, m3].map(said).join(' / '));
  ok(sha(lin(win('오늘의 경기.mp4'))) === h1 && noStage() && !fs.existsSync(path.join(DATA, 'work.txt')), '먼저 받은 파일은 그대로, 임시 폴더 없음: ' + names().join(', '));

  const mv = await get(`${base}/many/${encodeURIComponent('글')}.html`);
  ok(mv.state === 'done' && mv.files.length === 3 && new Set(mv.files).size === 3 && mv.files.every(f => fs.existsSync(lin(f))) && noStage(), '한 쪽에 영상이 셋이면 모두: ' + (mv.files || []).join(', ') + ' ' + mv.err + mv.detail);

  console.log('③ 이미 있으면 받지 않고 끝내기(통로를 닫으면 yt-dlp 가 스스로 끝나는가)·취소');
  await get(U('slow', '느린 영상'));
  slowOn = true;   // 이제부터는 받는 데 1분 넘게 걸린다
  let t0 = Date.now();
  const sl = await get(U('slow', '느린 영상'));
  const sec = (Date.now() - t0) / 1000;
  ok(sl.existed && sl.files[0] === win('느린 영상.mp4') && sec < 6, `바로 끝남(강제로 멈추는 6초보다 먼저): ${sec.toFixed(1)}초 ${said(sl)}`);
  fs.rmSync(path.join(OUT, '느린 영상.mp4'));
  let id = await lastId();
  await api('/api/jobs', { urls: [U('slow', '느린 영상')], format: 'mp4', quality: '720' });
  const downloading = () => until(async () => (await state()).jobs.some(j => j.id > id && j.pct > 0), 60000);
  ok(await downloading() && !noStage(), '받는 중에는 임시 폴더에: ' + names().filter(f => f.startsWith('.')).join());
  await api(`/api/jobs/${id + 1}/cancel`, {});
  const cx = await finished(j => j.id === id + 1, 20000);
  ok(cx && cx.state === 'cancel' && noStage() && !names().some(f => /느린/.test(f)), '취소하면 임시 폴더째 지움: ' + names().join(', '));

  console.log('④ 망가진 도구');
  const orig = Object.fromEntries(['yt-dlp.exe', 'ffmpeg.exe', 'ffprobe.exe'].map(f => [f, sha(path.join(BIN, f))]));
  const healed = () => Object.entries(orig).every(([f, h]) => fs.existsSync(path.join(BIN, f)) && sha(path.join(BIN, f)) === h) && !fs.readdirSync(BIN).some(f => /\.(old|new|download)$/.test(f));
  const renew = async j => {   // 알림이 뜰 때까지(판까지 다 읽은 뒤에 뜬다)
    toolHits.length = 0;
    const was = ((await state()).notice || {}).at || 0;
    await api('/api/setup', { tool: j.tool || 'ffmpeg' });
    return until(async () => { const s = await state(); return s.notice && s.notice.at !== was && s; }, 120000);
  };
  for (const [what, spoil] of [
    ['ffmpeg.exe 가 깨짐', () => fs.writeFileSync(path.join(BIN, 'ffmpeg.exe'), Buffer.alloc(5000, 7))],
    ['ffmpeg.exe 가 잘림', () => fs.truncateSync(path.join(BIN, 'ffmpeg.exe'), 200)],
    ['dll 이 없어짐', () => fs.rmSync(path.join(BIN, fs.readdirSync(BIN).find(f => /^avcodec-/.test(f))))],
  ]) {
    fs.rmSync(lin(win('오늘의 경기 (360p).mp4')), { force: true });
    spoil();
    t0 = Date.now();
    const j = await get(U('a', '오늘의 경기'), 'mp4', '360');
    ok(j.state === 'error' && j.hint === 'setup' && noStage() && !names().some(f => /360p/.test(f)), `${what}: ${((Date.now() - t0) / 1000).toFixed(1)}초 ${j.err}`);
    s = await renew(j);
    ok(s.ready && toolHits.join() === 'ffmpeg.zip' && healed() && s.tools.every(t => !t.bad && t.version), '도구 다시 받기: ' + toolHits.join() + ' ' + s.setup.detail);
    const k = await again(j.id);
    ok(k.state === 'done' && k.files[0] === win('오늘의 경기 (360p).mp4'), '다시 받으면 됨: ' + said(k));
  }
  fs.writeFileSync(path.join(BIN, 'yt-dlp.exe'), Buffer.alloc(5000, 7));
  const y = await get(U('a', '오늘의 경기'));
  ok(y.state === 'error' && y.hint === 'setup' && y.tool === 'ytdlp', 'yt-dlp.exe 가 깨짐: ' + y.err + ' ' + y.detail);
  s = await renew(y);
  ok(toolHits.join() === 'yt-dlp.exe' && healed() && (await again(y.id)).state === 'done', 'yt-dlp 만 새로 받아 다시 됨: ' + toolHits.join());
  toolsDown = true;
  s = await renew({ tool: 'ffmpeg' });
  ok(s.ready && healed() && /쓰던 것을 그대로/.test(s.notice.text), '받지 못하면 쓰던 도구 그대로: ' + s.notice.text);
  toolsDown = false;

  console.log('⑤ 동영상 줄이기');
  fs.copyFileSync(path.join(media, '줄일 영상.mp4'), path.join(OUT, '줄일 영상.mp4'));
  id = await lastId();
  await api('/api/shrink', { files: [{ path: win('줄일 영상.mp4') }], paths: [win('줄일 영상.mp4')], opt: { mode: 'size', mb: 2, q: 'mid' } });
  const sh = await finished(j => j.id > id && j.kind === 'shrink', 120000) || { state: '시작 안 됨', files: [] };
  ok(sh.state === 'done' && sh.files.length === 1 && fs.statSync(lin(sh.files[0])).size <= 2e6, `2MB 이하로: ${said(sh)} ${sh.outSize}바이트`);

  console.log('⑥ 받는 중에 끝내기·갑자기 꺼짐');
  id = await lastId();
  await api('/api/jobs', { urls: [U('slow', '느린 영상')], format: 'mp4', quality: '720' });
  await downloading();
  await api('/api/quit', {});
  await Promise.race([app.gone, sleep(15000)]);
  ok(app.proc.exitCode !== null && noStage() && !fs.existsSync(path.join(DATA, 'work.txt')), '끝내면 임시 폴더를 지우고 꺼짐: ' + names().join(', '));
  await start();
  id = await lastId();
  await api('/api/jobs', { urls: [U('slow', '느린 영상')], format: 'mp4', quality: '720' });
  await downloading();
  execFileSync('wineserver', ['-k'], { env: wenv });   // 정전처럼 모두 한꺼번에 꺼짐
  await app.gone;
  ok(!noStage(), '갑자기 꺼지면 임시 폴더가 남음');
  await start();
  ok(await until(() => noStage() && !fs.existsSync(path.join(DATA, 'work.txt')), 10000), '다시 켜면 지움: ' + names().join(', '));
  ok((await get(U('b', '오늘의 경기'))).existed, '다시 켜도 받은 기록으로 알아봄');
  await api('/api/quit', {});
  await Promise.race([app.gone, sleep(15000)]);

  srv.close();
  try { execFileSync('wineserver', ['-k'], { env: wenv, stdio: 'ignore' }); } catch (e) { /* 이미 끝남 */ }
  if (process.env.YTWIN_KEEP) console.log('남김:', T); else fs.rmSync(T, { recursive: true, force: true });
  console.log(fails ? `\n${fails}개 실패 (${n}개 중)` : `\nwin: ${n}개 통과`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
