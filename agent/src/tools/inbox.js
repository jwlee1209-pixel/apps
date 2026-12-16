'use strict';
// 받은 파일함: 텔레그램으로 받은 파일을 PC 데이터 폴더(inbox)에 저장해 도구가 이름으로 쓴다(이퀴미터 리포트·K-NICKS 표 등).
// 이름: 받은때(YYYYMMDD-HHMMSS)-두 글자_원래이름. 30일 지난 파일은 저장할 때 지운다.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { dataPath, kst } = require('../core');

const DIR = () => { const d = dataPath('inbox'); fs.mkdirSync(d, { recursive: true }); return d; };
const KEEP_MS = 30 * 86400e3;
const safeName = s => String(s || 'file').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(-80) || 'file';
const original = n => String(n || '').replace(/^\d{8}-\d{6}-\w{2}_/, '');

function stamp() {
  const k = kst();
  const p = x => String(x).padStart(2, '0');
  return `${k.y}${p(k.m)}${p(k.d)}-${p(k.h)}${p(k.mi)}${p(k.s)}`;
}
function cleanup() {
  const now = Date.now();
  try {
    for (const f of fs.readdirSync(DIR())) {
      const full = path.join(DIR(), f);
      try { if (now - fs.statSync(full).mtimeMs > KEEP_MS) fs.unlinkSync(full); } catch {}
    }
  } catch {}
}
// 저장하고 저장한 이름을 돌려준다
function save(buf, name) {
  cleanup();
  const n = `${stamp()}-${crypto.randomBytes(1).toString('hex')}_${safeName(name)}`;
  fs.writeFileSync(path.join(DIR(), n), buf);
  return n;
}
// 이름(받은 파일 목록의 이름 또는 원래 이름)으로 경로 찾기 — 원래 이름이면 가장 최근 것
function find(name) {
  const b = path.basename(String(name || ''));
  if (!b) return null;
  const full = path.join(DIR(), b);
  if (fs.existsSync(full)) return full;
  let list = [];
  try { list = fs.readdirSync(DIR()).filter(f => original(f) === safeName(b)).sort(); } catch {}
  return list.length ? path.join(DIR(), list[list.length - 1]) : null;
}

module.exports = { save, find, original, DIR, safeName };
