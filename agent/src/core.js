'use strict';
// 공통 도구: 데이터 폴더, 기록(로그), JSON 저장, 한국 시간
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';
const APP_ID = 'gilnavi-agent';
const VERSION = '1.12.1';

function dataDir() {
  if (process.env.GILNAVI_AGENT_HOME) return process.env.GILNAVI_AGENT_HOME;
  if (IS_WIN) return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'GilnaviAgent');
  return path.join(os.homedir(), '.gilnavi-agent');
}
const dataPath = (...p) => path.join(dataDir(), ...p);
function ensureDirs() {
  for (const d of [dataDir(), dataPath('reports'), dataPath('shots'), dataPath('inbox')]) fs.mkdirSync(d, { recursive: true });
}

// 잠깐 멈춤(시작할 때 파일이 잠겨 있으면 조금 기다렸다 다시 읽는다)
function sleepSync(ms) { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch {} }
const tsName = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');

// 파일 읽기 결과를 자세히: 없으면 missing, 잠겼거나(백신 검사 등) 깨졌으면 몇 번 다시 읽고 error
function readJsonInfo(file, tries = 5) {
  let last = null;
  for (let i = 0; i < tries; i++) {
    try { return { ok: true, value: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) }; }
    catch (e) {
      if (e.code === 'ENOENT') return { ok: false, missing: true };
      last = e;
      if (i < tries - 1) sleepSync(200 * (i + 1));
    }
  }
  return { ok: false, error: last };
}
// 읽지 못한 파일은 지우지 않고 옆에 남긴다 → 남긴 파일 이름(못 남기면 '')
function keepCopy(file, tag) {
  const to = `${file}.${tag}-${tsName()}`;
  try { fs.copyFileSync(file, to); return path.basename(to); } catch { return ''; }
}
// 목록·상태 파일용: 없으면 fallback. 읽지 못하면 바로 전 판(.bak)으로, 그것도 없으면 원본을 남기고 fallback
function readJson(file, fallback) {
  const r = readJsonInfo(file);
  if (r.ok) return r.value;
  if (r.error) {
    log('파일 읽기 실패', path.basename(file), r.error.code || r.error.message);
    const b = readJsonInfo(file + '.bak', 1);
    if (b.ok) { log('바로 전 판(.bak)으로 읽음', path.basename(file)); return b.value; }
    keepCopy(file, 'unreadable');
  }
  return fallback;
}
// 쓰기: 임시 파일에 쓰고 바꿔 넣는다. 바로 전 판은 .bak 으로 남긴다. 잠겨 있으면 몇 번 다시 시도
function writeJson(file, obj) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  try { fs.copyFileSync(file, file + '.bak'); } catch {}
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, file); return; }
    catch (e) {
      if (i >= 6 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { try { fs.unlinkSync(tmp); } catch {} throw e; }
      sleepSync(150 * (i + 1));
    }
  }
}

// ── 기록: 파일에만 쓴다(창 없는 프로그램이라 표준 출력이 없을 수 있음)
let logFile = null;
const activity = [];
function initLog() {
  logFile = dataPath('log.txt');
  try {
    if (fs.statSync(logFile).size > 2 * 1024 * 1024) fs.renameSync(logFile, dataPath('log.1.txt'));
  } catch {}
}
function stamp() { return fmtKst(new Date(), true); }
function log(...a) {
  const line = `[${stamp()}] ` + a.map(x => (x instanceof Error ? (x.stack || x.message) : typeof x === 'string' ? x : safeJson(x))).join(' ');
  if (logFile) { try { fs.appendFileSync(logFile, line + '\n'); } catch {} }
  if (process.env.GILNAVI_LOG_STDOUT) { try { process.stdout.write(line + '\n'); } catch {} }
}
function safeJson(x) { try { return JSON.stringify(x); } catch { return String(x); } }
// 설정 화면에 보여 줄 최근 활동(비밀 값은 넣지 않는다)
function note(kind, text) {
  activity.push({ t: Date.now(), kind, text: String(text).slice(0, 300) });
  if (activity.length > 200) activity.splice(0, activity.length - 200);
  log(`(${kind}) ${text}`);
}

// ── 한국 시간(UTC+9, 서머타임 없음)
const KST_MS = 9 * 3600e3;
const WD = ['일', '월', '화', '수', '목', '금', '토'];
function kst(d = new Date()) {
  const t = new Date(d.getTime() + KST_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes(), s: t.getUTCSeconds(), wd: t.getUTCDay() };
}
const p2 = n => String(n).padStart(2, '0');
function kstDate(d = new Date()) { const k = kst(d); return `${k.y}-${p2(k.m)}-${p2(k.d)}`; }
function fmtKst(d = new Date(), sec = false) {
  const k = kst(d);
  return `${k.y}-${p2(k.m)}-${p2(k.d)}(${WD[k.wd]}) ${p2(k.h)}:${p2(k.mi)}${sec ? ':' + p2(k.s) : ''}`;
}
// '2026-12-11T15:00', '2026-12-11 15:00', '2026-12-11' → Date. 시간대 표시가 없으면 한국 시간으로 본다.
function parseTime(s) {
  if (s instanceof Date) return s;
  const str = String(s || '').trim();
  if (!str) return null;
  if (/([zZ]|[+-]\d\d:?\d\d)$/.test(str)) { const d = new Date(str); return isNaN(d) ? null : d; }
  const m = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - KST_MS;
  return new Date(ms);
}
const isDateOnly = s => /^\d{4}-\d{1,2}-\d{1,2}$/.test(String(s || '').trim());
function kstIso(d) { const k = kst(d); return `${k.y}-${p2(k.m)}-${p2(k.d)}T${p2(k.h)}:${p2(k.mi)}`; }

const sleep = ms => new Promise(r => setTimeout(r, ms));
function clip(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + `…(이하 ${s.length - n}자 생략)` : s; }

module.exports = {
  IS_WIN, APP_ID, VERSION, dataDir, dataPath, ensureDirs, readJson, readJsonInfo, keepCopy, writeJson, sleepSync,
  initLog, log, note, activity, kst, kstDate, fmtKst, parseTime, isDateOnly, kstIso, KST_MS, WD, p2, sleep, clip,
};
