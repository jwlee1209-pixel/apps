'use strict';
// 설정 화면 ‘진단 정보’: 저장 파일 상태와 최근 시작 기록. 비밀 값은 넣지 않는다.
const fs = require('fs');
const { dataDir, dataPath, fmtKst } = require('./core');

function files() {
  let names = [];
  try { names = fs.readdirSync(dataDir()); } catch {}
  return names.filter(n => /^(config\.json|secrets\.dat)(\.|$)/.test(n) && !/\.tmp$/.test(n)).sort().map(n => {
    try {
      const st = fs.statSync(dataPath(n));
      let kind = '';
      if (n.startsWith('secrets.dat')) {
        const fd = fs.openSync(dataPath(n), 'r');
        const b = Buffer.alloc(6);
        fs.readSync(fd, b, 0, 6, 0);
        fs.closeSync(fd);
        kind = b.toString().startsWith('dpapi:') ? '암호화' : b.toString().startsWith('plain:') ? '평문' : '알 수 없음';
      }
      return { name: n, size: st.size, mtime: fmtKst(st.mtime, true), kind };
    } catch { return { name: n, size: -1, mtime: '', kind: '' }; }
  });
}

// log.txt 끝부분에서 시작·이어받기·저장 파일 관련 줄만
const KEY = /길잡이 비서 v[\d.]+ 시작|이어받|이미 실행 중|비밀 값|설정 (읽기|되살림|파일)|파일 읽기 실패|바로 전 판|예전 (비밀 값|설정)|PowerShell|DPAPI|시작 실패|포트 .* 사용 중/;
function startLog(n = 14) {
  const out = [];
  for (const name of ['log.1.txt', 'log.txt']) {
    try {
      const f = dataPath(name);
      const st = fs.statSync(f);
      const len = Math.min(st.size, 256 * 1024);
      const fd = fs.openSync(f, 'r');
      const b = Buffer.alloc(len);
      fs.readSync(fd, b, 0, len, st.size - len);
      fs.closeSync(fd);
      for (const l of b.toString('utf8').split('\n')) if (KEY.test(l)) out.push(l.slice(0, 240));
    } catch {}
  }
  return out.slice(-n);
}

module.exports = { files, startLog };
