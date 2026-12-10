'use strict';
// 비밀이 아닌 설정(config.json). 비밀 값은 secrets.js
const crypto = require('crypto');
const { dataPath, readJson, writeJson } = require('./core');

const DEFAULTS = {
  model: 'claude-sonnet-5-5',
  dailyBudgetUsd: 3,
  ownerName: '',
  telegram: { ownerChatId: null, ownerName: '', pairCode: '', pairUntil: 0, offset: 0 },
  gmail: { address: '' },
  naver: { id: '' },
  naverCal: { enabled: false },
  googleCal: { clientId: '', connected: false, calendarId: 'primary' },
  browser: { path: '' },
  daangn: { regionUrl: '', intervalHours: 3 },
  price: { intervalHours: 6 },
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
function load() { cfg = merge(DEFAULTS, readJson(FILE(), {})); return cfg; }
function get() { return cfg || load(); }
function save() { writeJson(FILE(), get()); }
function update(patch) { cfg = merge(get(), patch); save(); return cfg; }

function newPairCode() {
  const code = String(crypto.randomInt(100000, 1000000));
  update({ telegram: { pairCode: code, pairUntil: Date.now() + 30 * 60e3 } });
  return code;
}

module.exports = { load, get, save, update, newPairCode, DEFAULTS };
