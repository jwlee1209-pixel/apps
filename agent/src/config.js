'use strict';
// 비밀이 아닌 설정(config.json). 비밀 값은 secrets.js
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { dataPath, readJsonInfo, keepCopy, writeJson, log } = require('./core');

const DEFAULTS = {
  model: 'claude-sonnet-5-6',   // 처음 설치할 때의 두뇌(이미 쓰던 PC 는 config.json 에 적힌 것 그대로)
  dailyBudgetUsd: 3,
  ownerName: '',
  telegram: { ownerChatId: null, ownerName: '', pairCode: '', pairUntil: 0, offset: 0 },
  gmail: { address: '' },
  naver: { id: '' },
  naverCal: { enabled: false },
  googleCal: { clientId: '', connected: false, calendarId: 'primary' },
  browser: { path: '' },
  // 베팅 조합 분석(bets.js, 모의): 고를 기대 회수율 기준(%) · 한 경주에 나눠 놓을 단위 · 1단위 금액(원, 보기 쉽게 적는 데만 씀)
  bets: { target: 90, units: 10, won: 1000 },
  daangn: { regionUrl: '', intervalHours: 3 },
  price: { intervalHours: 6 },
  // 1세마 체형·보행 평가(conformation.js): 평가 프로그램의 AI 물음에 쓰는 모델(보통 일·정밀 판독)과, 텔레그램으로 못 받는 큰 영상을 찾을 PC 폴더(비우면 다운로드)
  conformation: { model: 'claude-sonnet-5-6', complexModel: 'claude-opus-5-6', folder: '' },
  // 휴대폰 배터리 방전 대비(battery.js): 외출 일정이 있으면 전날 밤 at 에 충전 알림
  battery: { night: true, at: '22:00' },
  // 말혈통정보 자동 로그인: 한국마사회 회원 아이디(비밀번호는 secrets.js 의 kraPassword)
  kra: { id: '' },
  // 전화 대행(ElevenLabs 음성 에이전트 + Twilio 또는 SIP 번호). 비밀 값(키·토큰·SIP 비밀번호)은 secrets.js
  phone: { provider: 'twilio', number: '', twilioSid: '', sipAddress: '', sipUser: '', sipTransport: 'auto', callback: '', bookingName: '', voiceId: '', voiceName: '',
    llm: 'claude-haiku-5-5', maxMinutes: 5, dailyMax: 10, hours: '9-21', agentId: '', agentVersion: 0, phoneNumberId: '', numberKey: '' },
  autostart: false,
  port: 47615,
  firstRunDone: false,
  // 시험용으로만 바꾸는 주소들(평소에는 비워 둔다)
  endpoints: {},
};

let cfg = null;
const FILE = () => dataPath('config.json');

function merge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' ? merge(base[k], v) : v;
  }
  return out;
}
// 읽은 결과: ok(정상) · first(처음 실행) · recovered(백업에서 되살림) · unreadable(읽지 못함)
let info = { status: 'ok' };
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const meaningful = c => !!(c.telegram.ownerChatId || c.gmail.address || c.naver.id || c.googleCal.clientId || c.daangn.regionUrl);

// 설정 읽기. 읽지 못했다고 빈 설정으로 덮어쓰지 않는다:
// 원본은 옆에 남기고, 마지막으로 잘 읽었던 판(.good) → 바로 전 판(.bak) 순서로 되살린다.
function load() {
  const f = FILE();
  const r = readJsonInfo(f);
  if (r.ok && isObj(r.value)) {
    cfg = merge(DEFAULTS, r.value);
    info = { status: 'ok' };
    if (!meaningful(cfg)) healFromKept(f);
    if (meaningful(cfg)) { try { fs.copyFileSync(f, f + '.good'); } catch {} }
    return cfg;
  }
  const hasBackup = fs.existsSync(f + '.good') || fs.existsSync(f + '.bak');
  if (r.missing && !hasBackup) { cfg = merge(DEFAULTS, {}); info = { status: 'first' }; return cfg; }
  const why = r.missing ? 'config.json 이 없습니다' : r.ok ? 'config.json 내용이 설정 형식이 아닙니다' : `config.json 을 읽지 못했습니다(${r.error.code || r.error.message})`;
  const kept = r.missing ? '' : keepCopy(f, 'unreadable');
  for (const alt of [f + '.good', f + '.bak']) {
    const b = readJsonInfo(alt, 1);
    if (b.ok && isObj(b.value) && meaningful(merge(DEFAULTS, b.value))) {
      cfg = merge(DEFAULTS, b.value);
      info = { status: 'recovered', reason: `${why} — ${path.basename(alt)} 에서 되살렸습니다`, kept };
      log('설정 되살림:', info.reason, kept ? `(원본은 ${kept})` : '');
      writeJson(f, cfg);
      return cfg;
    }
  }
  cfg = merge(DEFAULTS, {});
  // 원본을 남기지 못했으면(잠겨 있음) 덮어쓰지 않도록 저장을 막는다 — 설정 화면의 ‘다시 읽기’로 풀린다
  info = { status: r.missing ? 'first' : 'unreadable', reason: why, kept, readOnly: !r.missing && !kept };
  log('설정 읽기 실패:', why, kept ? `(원본은 ${kept})` : '');
  return cfg;
}
// 지금 설정이 비어 있는데, 전에 읽지 못해 남겨 둔 원본(.unreadable-…)이 이제 읽히면 그것으로 되살린다
function healFromKept(f) {
  let kept = [];
  try { kept = fs.readdirSync(path.dirname(f)).filter(n => n.startsWith(path.basename(f) + '.unreadable-')).sort().reverse(); } catch {}
  for (const n of kept) {
    const full = path.join(path.dirname(f), n);
    const b = readJsonInfo(full, 1);
    if (b.ok && isObj(b.value) && meaningful(merge(DEFAULTS, b.value))) {
      cfg = merge(DEFAULTS, b.value);
      info = { status: 'recovered', reason: `전에 읽지 못해 남겨 둔 ${n} 에서 되살렸습니다` };
      log('설정 되살림:', info.reason);
      writeJson(f, cfg);
      try { fs.renameSync(full, full.replace('.unreadable-', '.restored-')); } catch {}
      return true;
    }
  }
  return false;
}
function get() { return cfg || load(); }
function save() {
  if (info.readOnly) { log('설정 파일을 읽지 못한 상태라 저장하지 않습니다'); return; }
  writeJson(FILE(), get());
}
const loadInfo = () => ({ ...info });
function update(patch) { cfg = merge(get(), patch); save(); return cfg; }

function newPairCode() {
  const code = String(crypto.randomInt(100000, 1000000));
  update({ telegram: { pairCode: code, pairUntil: Date.now() + 30 * 60e3 } });
  return code;
}

module.exports = { load, get, save, update, newPairCode, loadInfo, DEFAULTS };
