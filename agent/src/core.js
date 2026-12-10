'use strict';
// 공통 도구: 데이터 폴더, 기록(로그), JSON 저장, 한국 시간
const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';
const APP_ID = 'gilnavi-agent';
const VERSION = '1.0';

function dataDir() {
  if (process.env.GILNAVI_AGENT_HOME) return process.env.GILNAVI_AGENT_HOME;
  if (IS_WIN) return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'GilnaviAgent');
  return path.join(os.homedir(), '.gilnavi-agent');
}
const dataPath = (...p) => path.join(dataDir(), ...p);
function ensureDirs() {
  for (const d of [dataDir(), dataPath('reports'), dataPath('shots'), dataPath('inbox')]) fs.mkdirSync(d, { recursive: true });
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJson(file, obj) {
  const tmp = file + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
  fs.renameSync(tmp, file);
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
  IS_WIN, APP_ID, VERSION, dataDir, dataPath, ensureDirs, readJson, writeJson,
  initLog, log, note, activity, kst, kstDate, fmtKst, parseTime, isDateOnly, kstIso, KST_MS, WD, p2, sleep, clip,
};
