'use strict';
// 시험용: 임시 데이터 폴더, 간단한 HTTP 서버
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

function tempHome() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gnagent-'));
  process.env.GILNAVI_AGENT_HOME = d;
  return d;
}
function serve(handler) {
  return new Promise(resolve => {
    const srv = http.createServer(handler);
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}
const CHROME = ['/opt/pw-browsers/chromium-1243/real/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'].find(p => fs.existsSync(p));
module.exports = { tempHome, serve, CHROME };
