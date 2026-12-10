'use strict';
// 윈도우 시작 시 자동 실행(현재 사용자 Run 레지스트리)
const { execFile } = require('child_process');
const { IS_WIN } = require('./core');
const config = require('./config');

const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const NAME = 'GilnaviAgent';
const run = args => new Promise((resolve, reject) => execFile('reg.exe', args, { windowsHide: true }, (e, out) => (e ? reject(e) : resolve(out))));

async function set(on) {
  if (!IS_WIN) { config.update({ autostart: !!on }); return; }
  if (on) await run(['add', KEY, '/v', NAME, '/t', 'REG_SZ', '/d', `"${process.execPath}" --background`, '/f']);
  else await run(['delete', KEY, '/v', NAME, '/f']).catch(() => {});
  config.update({ autostart: !!on });
}
// 프로그램을 옮겼으면 자동 실행 경로도 지금 위치로 고친다
async function refresh() {
  if (!IS_WIN || !config.get().autostart) return;
  try {
    const out = await run(['query', KEY, '/v', NAME]);
    if (!out.includes(process.execPath)) await set(true);
  } catch { await set(true).catch(() => {}); }
}
const status = () => !!config.get().autostart;
module.exports = { set, refresh, status };
