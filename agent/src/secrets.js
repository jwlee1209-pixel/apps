'use strict';
// 비밀 값(API 키·앱 비밀번호·토큰) 보관.
// 윈도우: DPAPI(현재 사용자)로 암호화해 secrets.dat 에 저장 — 같은 윈도우 계정에서만 풀린다.
// 그 밖(개발·시험): 평문 JSON(권한 600). 화면·기록·대화에는 절대 내보내지 않는다.
const fs = require('fs');
const { spawn } = require('child_process');
const { IS_WIN, dataPath, log } = require('./core');

const PS = {
  protect: "Add-Type -AssemblyName System.Security;$s=[Console]::In.ReadToEnd().Trim();$b=[Convert]::FromBase64String($s);$o=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($o))",
  unprotect: "Add-Type -AssemblyName System.Security;$s=[Console]::In.ReadToEnd().Trim();$b=[Convert]::FromBase64String($s);$o=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($o))",
};

function powershell(script, input) {
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true });
    let out = '', err = '';
    ps.stdout.on('data', d => (out += d));
    ps.stderr.on('data', d => (err += d));
    ps.on('error', reject);
    ps.on('close', code => (code === 0 ? resolve(out.trim()) : reject(new Error('PowerShell 오류: ' + err.slice(0, 300)))));
    ps.stdin.end(input);
  });
}

const FILE = () => dataPath('secrets.dat');
let cache = {};

async function load() {
  let raw;
  try { raw = fs.readFileSync(FILE(), 'utf8').trim(); } catch { cache = {}; return cache; }
  try {
    if (raw.startsWith('dpapi:')) {
      const b64 = await powershell(PS.unprotect, raw.slice(6));
      cache = JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
    } else if (raw.startsWith('plain:')) {
      cache = JSON.parse(Buffer.from(raw.slice(6), 'base64').toString('utf8'));
    } else cache = {};
  } catch (e) {
    log('비밀 값 읽기 실패', e);
    cache = {};
  }
  return cache;
}

async function save() {
  const b64 = Buffer.from(JSON.stringify(cache), 'utf8').toString('base64');
  let text;
  if (IS_WIN && !process.env.GILNAVI_PLAIN_SECRETS) {
    try { text = 'dpapi:' + (await powershell(PS.protect, b64)); }
    catch (e) { log('DPAPI 암호화 실패 — 사용자 폴더에 그대로 저장', e.message); text = 'plain:' + b64; }
  } else text = 'plain:' + b64;
  const tmp = FILE() + '.tmp';
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.renameSync(tmp, FILE());
}

const get = k => cache[k] || '';
async function set(values) {
  let changed = false;
  for (const [k, v] of Object.entries(values)) {
    if (v === null || v === '') { if (k in cache) { delete cache[k]; changed = true; } }
    else if (typeof v === 'string' && cache[k] !== v.trim()) { cache[k] = v.trim(); changed = true; }
  }
  if (changed) await save();
}
// 설정 화면용: 저장 여부와 끝 네 글자만
function summary() {
  const out = {};
  for (const [k, v] of Object.entries(cache)) out[k] = v ? '…' + String(v).slice(-4) : '';
  return out;
}

module.exports = { load, save, get, set, summary, _powershell: powershell };
