'use strict';
// 실행 파일(SEA)과 `node src/entry.js` 의 시작점
const { log } = require('./core');
require('./main').main().catch(e => { log('시작 실패', e); setTimeout(() => process.exit(1), 300); });
