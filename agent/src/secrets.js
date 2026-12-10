'use strict';
// 비밀 값(API 키·앱 비밀번호·토큰) 보관.
// 윈도우: DPAPI(현재 사용자)로 암호화해 secrets.dat 에 저장 — 같은 윈도우 계정에서만 풀린다.
// 그 밖(개발·시험): 평문 JSON(권한 600). 화면·기록·대화에는 절대 내보내지 않는다.
const fs = require('fs');
const { spawn } = require('child_process');
const { IS_WIN, dataPath, log, keepCopy, sleepSync, clip } = require('./core');

const PS = {
  protect: "Add-Type -AssemblyName System.Security;$s=[Console]::In.ReadToEnd().Trim();$b=[Convert]::FromBase64String($s);$o=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($o))",
  unprotect: "Add-Type -AssemblyName System.Security;$s=[Console]::In.ReadToEnd().Trim();$b=[Convert]::FromBase64String($s);$o=[Security.Cryptography.ProtectedData]::Unprotect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::Out.Write([Convert]::ToBase64String($o))",
};

// PowerShell 로 DPAPI 를 부른다. 막히거나 멈추면 이유를 분명히 알려 준다.
function powershell(script, input, timeoutMs = 45000) {
  return new Promise((resolve, reject) => {
    let ps;
    try { ps = spawn(process.env.GILNAVI_POWERSHELL || 'powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true }); }
    catch (e) { return reject(new Error(`PowerShell 을 실행하지 못했습니다(${e.code || e.message}) — 백신·보안 프로그램이 막았을 수 있습니다`)); }
    let out = '', err = '', done = false;
    const finish = (fn, v) => { if (!done) { done = true; clearTimeout(timer); fn(v); } };
    const timer = setTimeout(() => { try { ps.kill(); } catch {} finish(reject, new Error(`PowerShell 이 ${Math.round(timeoutMs / 1000)}초 안에 끝나지 않았습니다`)); }, timeoutMs);
    ps.stdout.on('data', d => (out += d));
    ps.stderr.on('data', d => (err += d));
    ps.on('error', e => finish(reject, new Error(`PowerShell 을 실행하지 못했습니다(${e.code || e.message}) — 백신·보안 프로그램이 막았을 수 있습니다`)));
    ps.on('close', code => (code === 0 ? finish(resolve, out.trim()) : finish(reject, new Error(`PowerShell 오류(끝 코드 ${code}): ${clip(err.replace(/\s+/g, ' ').trim(), 300)}`))));
    ps.stdin.on('error', () => {});
    ps.stdin.end(input);
  });
}

const FILE = () => dataPath('secrets.dat');
let cache = {};
// 읽은 결과: none(저장된 것 없음) · ok · failed(풀지 못함 — 파일은 그대로 둠)
let info = { status: 'none' };
let retryMs = +process.env.GILNAVI_SECRET_RETRY_MS || 1500;

async function decode(raw) {
  if (raw.startsWith('dpapi:')) {
    const b64 = await powershell(PS.unprotect, raw.slice(6));
    return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  }
  if (raw.startsWith('plain:')) return JSON.parse(Buffer.from(raw.slice(6), 'base64').toString('utf8'));
  throw new Error('알 수 없는 저장 형식입니다');
}

// 읽지 못했다고 빈 값으로 덮어쓰지 않는다: 몇 번 다시 시도하고, 그래도 안 되면 파일은 그대로 두고 이유를 남긴다
async function load() {
  const f = FILE();
  let raw = null, readErr = null;
  for (let i = 0; i < 5 && raw === null; i++) {
    try { raw = fs.readFileSync(f, 'utf8').replace(/^﻿/, '').trim(); }
    catch (e) { if (e.code === 'ENOENT') { cache = {}; info = { status: 'none' }; return cache; } readErr = e; sleepSync(200 * (i + 1)); }
  }
  let last = readErr;
  if (raw !== null) {
    for (let i = 0; i < 3; i++) {
      try {
        const v = await decode(raw);
        if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('내용이 비밀 값 형식이 아닙니다');
        cache = v;
        info = { status: 'ok', kind: raw.startsWith('dpapi:') ? 'dpapi' : 'plain' };
        await healFromKept(f);
        if (Object.keys(cache).length) { try { fs.copyFileSync(f, f + '.good'); } catch {} }
        return cache;
      } catch (e) {
        last = e;
        if (/알 수 없는 저장 형식|형식이 아닙니다/.test(e.message)) break;
        if (i < 2) await new Promise(r => setTimeout(r, retryMs * (i + 1)));
      }
    }
  }
  log('비밀 값 읽기 실패 — 파일은 그대로 둡니다:', last && last.message);
  cache = {};
  info = { status: 'failed', reason: clip((last && (last.code || last.message)) || '알 수 없음', 300), kind: raw && raw.startsWith('dpapi:') ? 'dpapi' : raw && raw.startsWith('plain:') ? 'plain' : '' };
  return cache;
}

// 전에 풀지 못해 남겨 둔 파일(.unreadable-…)이 이제 풀리면, 지금 없는 값만 되살려 합친다
async function healFromKept(f) {
  const dir = require('path').dirname(f), base = require('path').basename(f) + '.unreadable-';
  let kept = [];
  try { kept = fs.readdirSync(dir).filter(n => n.startsWith(base)).sort().reverse(); } catch {}
  let added = [];
  for (const n of kept) {
    const full = require('path').join(dir, n);
    try {
      const v = await decode(fs.readFileSync(full, 'utf8').trim());
      for (const [k, val] of Object.entries(v || {})) if (val && !cache[k]) { cache[k] = val; added.push(k); }
      try { fs.renameSync(full, full.replace('.unreadable-', '.restored-')); } catch {}
    } catch (e) { log('남겨 둔 비밀 값 파일은 아직 풀리지 않음:', n, e.message); }
  }
  if (added.length) {
    log('예전 비밀 값 되살림:', added.join(', '));
    info = { ...info, restored: added };
    try { await save(); } catch (e) { log('되살린 비밀 값 저장 실패', e.message); }
  }
}

async function save() {
  // 풀지 못한 예전 파일이 있으면 새로 쓰기 전에 옆에 남긴다(나중에 ‘다시 읽기’ 대신 꺼내 쓸 수 있게)
  if (info.status === 'failed') {
    const kept = keepCopy(FILE(), 'unreadable');
    if (!kept) throw new Error('읽지 못한 예전 비밀 값 파일을 남겨 두지 못해 저장을 멈췄습니다. 설정 화면의 ‘다시 읽기’를 먼저 눌러 보세요.');
    log('읽지 못한 예전 비밀 값 파일을 남김:', kept);
    info = { status: 'ok', kept };
  }
  const b64 = Buffer.from(JSON.stringify(cache), 'utf8').toString('base64');
  let text;
  if (IS_WIN && !process.env.GILNAVI_PLAIN_SECRETS) {
    try { text = 'dpapi:' + (await powershell(PS.protect, b64)); }
    catch (e) { log('DPAPI 암호화 실패 — 사용자 폴더에 그대로 저장', e.message); text = 'plain:' + b64; }
  } else text = 'plain:' + b64;
  const tmp = FILE() + '.tmp';
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  try { fs.copyFileSync(FILE(), FILE() + '.bak'); } catch {}
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, FILE()); break; }
    catch (e) { if (i >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; sleepSync(150 * (i + 1)); }
  }
  info = { ...info, status: 'ok', kind: text.slice(0, 5) === 'dpapi' ? 'dpapi' : 'plain' };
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

const loadInfo = () => ({ ...info });
module.exports = { load, save, get, set, summary, loadInfo, _powershell: powershell, _setRetryMs: ms => { retryMs = ms; } };
