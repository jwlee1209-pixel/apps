'use strict';
// 길잡이 비서 — 시작점. 창 없이 돌고, 설정은 브라우저 화면(127.0.0.1)으로 한다.
const path = require('path');
const { spawn } = require('child_process');
const core = require('./core');
const config = require('./config');
const secrets = require('./secrets');
const autostart = require('./autostart');
const browser = require('./tools/browser');
const conformation = require('./tools/conformation');
const bets = require('./tools/bets');
const { Bot } = require('./bot');
const setup = require('./setup-server');
const { IS_WIN, APP_ID, VERSION, dataPath, readJson, log, note, sleep } = core;

function openUrl(url) {
  try {
    if (IS_WIN) spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    else if (!process.env.GILNAVI_NO_OPEN) spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref();
  } catch (e) { log('주소 열기 실패', e.message); }
}

async function ping(port) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/ping`, { signal: AbortSignal.timeout(1500) });
    return await r.json();
  } catch { return null; }
}

async function main() {
  core.ensureDirs();
  core.initLog();
  const background = process.argv.includes('--background');
  log(`길잡이 비서 v${VERSION} 시작 (pid ${process.pid}${background ? ', 자동 실행' : ''})`);
  process.on('uncaughtException', e => log('처리 못 한 오류', e));
  process.on('unhandledRejection', e => log('처리 못 한 약속 오류', e));

  // 이미 켜져 있으면: 같은 판이면 설정 화면만 열고 끝, 다른 판이면 옛것을 끄고 이어받는다
  const sess = readJson(dataPath('session.json'), null);
  if (sess && sess.port) {
    const p = await ping(sess.port);
    if (p && p.app === APP_ID && p.pid !== process.pid) {
      if (p.version === VERSION || background) {
        if (!background) openUrl(`http://127.0.0.1:${sess.port}/?t=${sess.token}`);
        log('이미 실행 중 — 설정 화면만 엽니다');
        process.exit(0);
      }
      log(`다른 판(v${p.version}) 실행 중 — 끄고 이어받습니다`);
      await fetch(`http://127.0.0.1:${sess.port}/api/quit`, { method: 'POST', headers: { 'x-token': sess.token, 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
      for (let i = 0; i < 20 && (await ping(sess.port)); i++) await sleep(300);
      await sleep(800); // 옛것이 파일을 다 닫고 끝날 때까지 조금 더 기다린다
    }
  }

  config.load();
  await secrets.load();
  const ci = config.loadInfo(), si = secrets.loadInfo();
  log(`저장 파일: 설정 ${ci.status}${ci.reason ? ' — ' + ci.reason : ''} · 비밀 값 ${si.status}${si.reason ? ' — ' + si.reason : ''}`);
  const bot = new Bot();
  let quitting = false, tick = null;
  const stopAll = async () => {
    clearInterval(tick);
    await bot.stop().catch(() => {});
    await browser.shutdown(false).catch(() => {});
    await server.close().catch(() => {});
  };
  const quit = async () => {
    if (quitting) return;
    quitting = true;
    note('종료', '비서를 끕니다');
    await stopAll();
    setTimeout(() => process.exit(0), 200);
  };
  const server = setup.create({ bot, onQuit: quit });
  try { await server.listen(config.get().port); }
  catch (e) {
    if (e.code !== 'EADDRINUSE') throw e;
    log(`포트 ${config.get().port} 사용 중 — 다른 포트로`);
    await server.listen(0);
  }
  log('설정 화면 포트', server.port);
  // 프로그램 옆(또는 그 옆 ‘체형평가’ 폴더)에 둔 평가 프로그램·자료를 가져온다
  let got = [];
  try { got = conformation.importNear(path.dirname(process.execPath)); } catch (e) { log('체형 평가 파일 가져오기 실패', e.message); }
  // 옆 ‘베팅’ 폴더의 과거 회수율 근거(주인 자료)
  let rules = [];
  try { rules = [...bets.importNear(path.dirname(process.execPath)), ...bets.importModels(path.dirname(process.execPath))]; } catch (e) { log('베팅 폴더 가져오기 실패', e.message); }
  await bot.start();
  if (rules.length) bot.channel().send(`‘베팅’ 폴더의 파일을 가져왔습니다(${rules.join(', ')}). “오늘 서울 베팅 조합”이나 “서울 5경주 베팅”이라고 보내 보세요.`);
  if (got.length) bot.channel().send(`체형·보행 평가 파일을 가져왔습니다(${got.join(', ')}).\n쓰는 프로그램: ${conformation.verT(conformation.current()) || '없음'} · ${conformation.dataText()}`);
  await autostart.refresh().catch(e => log('자동 실행 갱신 실패', e.message));
  tick = setInterval(() => bot.tickSchedules().catch(e => log('예약 처리 오류', e)), 20000);
  setTimeout(() => bot.tickSchedules().catch(() => {}), 3000);

  const c = config.get();
  if (!background || !secrets.get('anthropicKey') || !c.telegram.ownerChatId) {
    if (!background) openUrl(server.url());
  }
  if (ci.status === 'first' && !c.firstRunDone) config.update({ firstRunDone: true });
  process.on('SIGINT', quit);
  process.on('SIGTERM', quit);
  return { bot, server, quit, stopAll };
}

module.exports = { main };
