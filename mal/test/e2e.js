// Mal 편집기 화면 시험(Playwright): node test/e2e.js
//  파이썬 엔진(Pyodide 핵심)은 내려받아 둔 npm 꾸러미(PYODIDE_DIR)로 대신한다. pandas 같은 꾸러미 바퀴는 없어서
//  표·그림·머신러닝은 PC 시험(test_mal.py)에서 보고, 여기서는 화면·엔진 연결을 본다.
//  A. 파일 판(file://): 예제 실행, 빨간 펜(문법·실행 오류·부른 곳), 실행 중 묻기(ask, JSPI), 멈춤, 공책 손맛(자동 end·Tab·주석),
//     내 프로그램(새로·이름·다시 열기), 파일(올리기·읽고 쓰기·받기·다시 열어도 남음), 파이썬 보기, 도움말·F1,
//     ai() 함수와 AI 도우미(모의 API·스스로 고치기), 꾸러미를 못 받을 때, 미리 넣을 값(JSPI 없는 브라우저), 좁은 화면·어두운 화면
//  B. 웹 판(https, 서비스 워커): 설치 정보, 인터넷 끊고 다시 열기, 내 폴더 연결(OPFS 손잡이)로 실제 파일 읽고 쓰기
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const FILE = 'file://' + path.join(ROOT, 'dist', `Mal_v${pkg.appVersion}.html`);
const WEB = path.join(ROOT, 'dist', 'web', 'mal');
const BASE = 'https://jwlee1209-pixel.github.io/apps/mal/';
const PYO_DIR = process.env.PYODIDE_DIR || `/home/claude/pyo/${pkg.pyodideVersion}/package/`;
let fails = 0;
const t = async (name, fn) => { try { await fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', e.message.split('\n').slice(0, 6).join(' | ')); } };
const CT = f => f.endsWith('.wasm') ? 'application/wasm' : /\.m?js$/.test(f) ? 'text/javascript' : f.endsWith('.json') ? 'application/json' :
  f.endsWith('.html') || f === '' ? 'text/html' : f.endsWith('.png') ? 'image/png' : f.endsWith('.otf') ? 'font/otf' : 'application/octet-stream';

// 이 환경(로캘 없음)에서는 한글 파일 이름(OPFS·파일 올리기)이 깨지므로 브라우저를 UTF-8 로캘로 띄운다
const ENV = { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
async function open(browser, { width = 1360, height = 880, dark = false, url = FILE, persist = null, init = null } = {}) {
  const copt = { viewport: { width, height }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', locale: 'ko-KR', acceptDownloads: true };
  let ctx;
  if (persist) { fs.rmSync(persist, { recursive: true, force: true }); ctx = await chromium.launchPersistentContext(persist, { ...copt, env: ENV }); }
  else ctx = await browser.newContext(copt);
  ctx.__api = [];
  ctx.__seen = [];
  await ctx.route(/^https:\/\/cdn\.jsdelivr\.net\/pyodide\/v[\d.]+\/full\/(.*)$/, r => {
    if (ctx.__offline) return r.abort('internetdisconnected');
    const f = r.request().url().replace(/^.*\/full\//, '').split('?')[0];
    ctx.__seen.push(f);
    const p = path.join(PYO_DIR, f);
    if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: 'not here', headers: { 'access-control-allow-origin': '*' } });
    r.fulfill({ status: 200, body: fs.readFileSync(p), headers: { 'content-type': CT(f), 'access-control-allow-origin': '*' } });
  });
  await ctx.route(/^https:\/\/jwlee1209-pixel\.github\.io\/apps\/mal\/.*/, r => {
    if (ctx.__offline) return r.abort('internetdisconnected');
    const f = new URL(r.request().url()).pathname.replace('/apps/mal/', '') || 'index.html';
    const p = path.join(WEB, f);
    if (!fs.existsSync(p)) return r.fulfill({ status: 404, body: 'no' });
    r.fulfill({ status: 200, body: fs.readFileSync(p), headers: { 'content-type': CT(f), 'access-control-allow-origin': '*' } });
  });
  await ctx.route('https://api.anthropic.com/v1/messages', async r => {
    const req = r.request();
    if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    const body = JSON.parse(req.postData() || '{}');
    ctx.__api.push({ headers: req.headers(), body });
    const hdr = { 'access-control-allow-origin': '*' };
    if (body.stream) {
      const n = ctx.__api.filter(a => a.body.stream).length;
      const text = n === 1 && ctx.__badFirst
        ? '이렇게 하면 됩니다.\n\n```mal\nhorses = read "horses.csv"\nif true\n  show horses | top 3\n```\n'
        : '성별마다 평균 체중을 구해 막대그림으로 그립니다.\n\n```mal\nhorses = read "horses.csv"\navg = horses | group 성별 | summarize 평균체중 = mean(체중)\nshow avg\navg | bar 성별, 평균체중\n```\n\n- `group` 으로 묶고\n- **summarize** 로 요약합니다.';
      const ev = (type, o) => `event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`;
      let sse = ev('message_start', { message: { id: 'm', role: 'assistant', content: [] } }) + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } });
      for (let i = 0; i < text.length; i += 17) sse += ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: text.slice(i, i + 17) } });
      sse += ev('content_block_stop', { index: 0 }) + ev('message_delta', { delta: { stop_reason: 'end_turn' } }) + ev('message_stop', {});
      return r.fulfill({ status: 200, body: sse, headers: { ...hdr, 'content-type': 'text/event-stream' } });
    }
    if (req.headers()['x-api-key'] === 'bad') return r.fulfill({ status: 401, body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }), headers: { ...hdr, 'content-type': 'application/json' } });
    const q = body.messages[0].content;
    r.fulfill({ status: 200, headers: { ...hdr, 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'x', type: 'message', role: 'assistant', content: [{ type: 'text', text: '모의 답: ' + q.slice(0, 20) }], stop_reason: 'end_turn' }) });
  });
  if (init) await ctx.addInitScript(init);
  const page = ctx.pages()[0] || await ctx.newPage();
  page.__errors = [];
  page.on('pageerror', e => page.__errors.push(e.message));
  page.on('dialog', d => { const v = page.__dialog; page.__dialog = null; v === false ? d.dismiss() : d.accept(typeof v === 'string' ? v : undefined); });
  await page.goto(url);
  return { ctx, page };
}
const engineReady = page => page.waitForFunction(() => /준비됨/.test(document.querySelector('#engText').textContent), null, { timeout: 90000 });
async function setCode(page, code) { await page.fill('#code', code); }
async function run(page, { wait = true } = {}) {
  const head = () => page.evaluate(() => { const r = [...document.querySelectorAll('.run')].pop(); return r ? r.querySelector('.run__head').textContent : ''; });
  const before = await head();
  await page.click('#runBtn');
  if (!wait) return;
  await page.waitForFunction(b => {
    const r = [...document.querySelectorAll('.run')].pop();
    return r && r.querySelector('.run__head').textContent !== b && r.querySelector('.o-done, .o-err');
  }, before, { timeout: 60000 });
}
const progIs = (page, name) => page.waitForFunction(n => document.querySelector('#progName').textContent === n, name, { timeout: 10000 });
const lastRun = page => page.locator('.run').last();
const lastText = async page => (await lastRun(page).textContent()) || '';

(async () => {
  const browser = await chromium.launch({ env: ENV });
  console.log('A. 파일 판');
  const { ctx, page } = await open(browser);

  await t('엔진 준비 + 첫 예제 실행', async () => {
    await engineReady(page);
    assert.match(await page.textContent('#engText'), /Python 3\.1\d/);
    assert.equal(await page.textContent('#progName'), '첫걸음');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /번개는 3살입니다/);
    assert.match(out, /10 4 21 3\.5 1024/);
    assert.match(out, /합계: 15/);
    assert.match(out, /끝 ·/);
  });

  await t('문법 오류 → 빨간 펜(물결·쪽지·줄 번호 동그라미)과 결과 판 설명', async () => {
    await setCode(page, 'show "시작"\nscore = 87\nif score > 3\n  show "크다"\n');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /문법 오류/);
    assert.match(out, /3번째 줄/);
    assert.match(out, /end/);
    assert.equal(await page.locator('.mk-wave').count(), 1);
    assert.equal(await page.locator('.mk-note').count(), 1);
    assert.equal((await page.textContent('.ed__nums .is-err')).trim(), '3');
    await page.screenshot({ path: path.join(OUT, 'a-syntax-error.png') });
    await page.type('#code', ' ');
    assert.equal(await page.locator('.mk-wave').count(), 0, '고치기 시작하면 빨간 펜이 지워져야 함');
  });

  await t('실행 오류 → 한국어 설명·줄 번호·부른 곳, 줄로 가기', async () => {
    await setCode(page, 'fun f(x)\n  return x / 0\nend\nshow f(3)\n');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /0으로 나눌 수 없습니다/);
    assert.match(out, /2번째 줄/);
    assert.match(out, /f 는 4번째 줄/);
    await page.locator('.o-err .lnk', { hasText: '2번째 줄' }).last().click();
    assert.match(await page.textContent('#pos'), /줄 2,/);
  });

  await t('글자 + 숫자, 오타 이름 알려 주기', async () => {
    await setCode(page, 'age = 3\nshow "나이: " + age\nscore = 1\nshow scroe\n');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /나이: 3/);
    assert.match(out, /scroe/);
    assert.match(out, /score/);
  });

  await t('실행 도중 묻기(ask): 입력 칸 → 답 넣기 → 이어서 실행', async () => {
    await setCode(page, 'name = ask("이름은?")\nshow "안녕 {name}"\nn = ask("숫자는?")\nshow n * 2\n');
    await run(page, { wait: false });
    await page.waitForSelector('.o-ask input', { timeout: 30000 });
    await page.fill('.o-ask input', '번개');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('.o-ask input').length === 1 && /숫자는/.test(document.querySelector('.o-ask').textContent), null, { timeout: 15000 });
    await page.fill('.o-ask input', '21');
    await page.click('.o-ask button');
    await page.waitForSelector('.run:last-child .o-done', { timeout: 15000 });
    const out = await lastText(page);
    assert.match(out, /안녕 번개/);
    assert.match(out, /\b42\b/);
    assert.match(out, /이름은\? 번개/);
  });

  await t('wait: 결과가 먼저 보이고 기다린 뒤 이어짐', async () => {
    await setCode(page, 'show "하나"\nwait(0.8)\nshow "둘"\n');
    await run(page, { wait: false });
    await page.waitForFunction(() => /하나/.test([...document.querySelectorAll('.run')].pop().textContent), null, { timeout: 10000 });
    assert.doesNotMatch(await lastText(page), /둘/);
    await page.waitForSelector('.run:last-child .o-done', { timeout: 10000 });
    const out = await lastText(page);
    assert.match(out, /둘/);
    const ms = +((out.match(/끝 · ([\d.]+)(ms|초)/) || [])[1] || 0) * (/초/.test(out) ? 1000 : 1);
    assert.ok(ms >= 750, '기다린 시간 ' + ms);
  });

  await t('끝나지 않는 반복 → 멈춤 → 엔진 다시 준비 → 다시 실행', async () => {
    await setCode(page, 'n = 0\nrepeat\n  n += 1\nend\n');
    await run(page, { wait: false });
    await page.waitForFunction(() => /실행 중/.test(document.querySelector('#engText').textContent), null, { timeout: 10000 });
    await page.waitForTimeout(500);
    assert.equal(await page.isDisabled('#stopBtn'), false);
    await page.click('#stopBtn');
    assert.match(await lastText(page), /멈췄습니다/);
    await engineReady(page);
    await setCode(page, 'show "다시 됨"\n');
    await run(page);
    assert.match(await lastText(page), /다시 됨/);
  });

  await t('공책 손맛: 블록 열면 end 자동, Tab·Shift+Tab, Ctrl+/ 주석, else 내어쓰기', async () => {
    await setCode(page, '');
    await page.focus('#code');
    await page.keyboard.type('if x > 1');
    await page.keyboard.press('Enter');
    let v = await page.inputValue('#code');
    assert.equal(v, 'if x > 1\n  \nend');
    await page.keyboard.type('show x');
    await page.keyboard.press('Enter');
    await page.keyboard.type('else');
    v = await page.inputValue('#code');
    assert.equal(v, 'if x > 1\n  show x\nelse\nend', '줄 맨 앞으로 내어 써야 함: ' + JSON.stringify(v));
    await page.keyboard.press('Enter');
    await page.keyboard.type('show 0');
    v = await page.inputValue('#code');
    assert.equal(v, 'if x > 1\n  show x\nelse\n  show 0\nend');
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Control+/');
    v = await page.inputValue('#code');
    assert.ok(v.split('\n').every(l => l.trimStart().startsWith('# ')), v);
    await page.keyboard.press('Control+/');
    assert.equal(await page.inputValue('#code'), 'if x > 1\n  show x\nelse\n  show 0\nend');
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Tab');
    assert.equal(await page.inputValue('#code'), '  if x > 1\n    show x\n  else\n    show 0\n  end');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.inputValue('#code'), 'if x > 1\n  show x\nelse\n  show 0\nend');
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('fun sq(n) = n * n');
    await page.keyboard.press('Enter');
    v = await page.inputValue('#code');
    assert.ok(v.endsWith('fun sq(n) = n * n\n'), '한 줄 함수에는 end 를 붙이지 않음: ' + JSON.stringify(v.slice(-30)));
    await page.keyboard.press('Control+z');
    assert.ok((await page.inputValue('#code')).endsWith('fun sq(n) = n * n'), '되돌리기(Ctrl+Z)가 되어야 함');
  });

  await t('내 프로그램: 새로 만들기·이름 바꾸기·바꿔 열기·다시 열어도 남음', async () => {
    await page.click('#progBtn');
    await page.locator('#progMenu .menu__i', { hasText: '새 프로그램' }).click();
    await progIs(page, '새 프로그램');
    await setCode(page, 'show "두 번째 프로그램"\n');
    page.__dialog = '판매 정리';
    await page.click('#progBtn');
    await page.locator('#progMenu .menu__i', { hasText: '이름 바꾸기' }).click();
    await page.waitForFunction(() => document.querySelector('#progName').textContent === '판매 정리');
    await page.waitForTimeout(700);
    await page.click('#progBtn');
    await page.locator('#progMenu .menu__i', { hasText: '첫걸음' }).click();
    await progIs(page, '첫걸음');
    assert.notEqual(await page.inputValue('#code'), 'show "두 번째 프로그램"\n');
    await page.click('#progBtn');
    await page.locator('#progMenu .menu__i', { hasText: '판매 정리' }).click();
    assert.equal(await page.inputValue('#code'), 'show "두 번째 프로그램"\n');
    await page.waitForTimeout(800);
    await page.reload();
    await engineReady(page);
    assert.equal(await page.textContent('#progName'), '판매 정리');
    assert.equal(await page.inputValue('#code'), 'show "두 번째 프로그램"\n');
  });

  await t('예제 차림표: 예제 열기 → 새 프로그램 + horses.csv 준비', async () => {
    await page.click('#exBtn');
    assert.equal(await page.locator('#exMenu .menu__ex').count(), 8);
    await page.locator('#exMenu .menu__ex', { hasText: '함수와 목록' }).click();
    await progIs(page, '함수와 목록');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /BMI: 22\.9/);
    assert.match(out, /구름 \(470kg\)/);
    await page.click('#exBtn');
    await page.locator('#exMenu .menu__ex', { hasText: '표 분석' }).click();
    await page.click('.tab[data-tab="files"]');
    await page.waitForFunction(() => /horses\.csv/.test(document.querySelector('#flist').textContent), null, { timeout: 10000 });
    await page.click('.tab[data-tab="out"]');
  });

  await t('파일: 올리기 → 프로그램이 읽고 쓰기 → 받기 → 다시 열어도 남음', async () => {
    const up = path.join(OUT, '메모.txt');
    fs.writeFileSync(up, '오늘 할 일\n보고서 쓰기');
    await page.setInputFiles('#upFiles', up);
    await page.waitForFunction(() => /메모\.txt/.test(document.querySelector('#flist').textContent), null, { timeout: 10000 });
    await page.click('#progBtn');
    await page.locator('#progMenu .menu__i', { hasText: '새 프로그램' }).click();
    await page.waitForFunction(() => document.querySelector('#progName').textContent.startsWith('새 프로그램'));
    await setCode(page, 't = read "메모.txt"\nshow t\nwrite("결과/줄수.txt", "줄 {size(split(t, "\\n"))}개")\nshow files("**/*.txt")\n');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /보고서 쓰기/);
    assert.match(out, /결과\/줄수\.txt/);
    assert.match(out, /저장함/);
    await page.click('.tab[data-tab="files"]');
    await page.waitForFunction(() => /결과\/줄수\.txt/.test(document.querySelector('#flist').textContent));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#flist li', { hasText: '줄수.txt' }).locator('.lnk', { hasText: '받기' }).click()]);
    const p = await dl.path();
    assert.equal(fs.readFileSync(p, 'utf8'), '줄 2개');
    await page.waitForTimeout(1200);
    await page.reload();
    await engineReady(page);
    await page.click('.tab[data-tab="files"]');
    await page.waitForFunction(() => /줄수\.txt/.test(document.querySelector('#flist').textContent) && /메모\.txt/.test(document.querySelector('#flist').textContent), null, { timeout: 10000 });
    page.__dialog = true;
    await page.locator('#flist li', { hasText: '메모.txt' }).locator('.lnk.del').click();
    await page.waitForFunction(() => !/메모\.txt/.test(document.querySelector('#flist').textContent));
    await page.click('.tab[data-tab="out"]');
  });

  await t('파이썬 보기', async () => {
    await setCode(page, 'fun sq(x) = x ^ 2\nshow sq(4)\n');
    await page.click('.tab[data-tab="py"]');
    await page.waitForFunction(() => /def sq\(x\)/.test(document.querySelector('#pyCode').textContent), null, { timeout: 10000 });
    assert.match(await page.textContent('#pyCode'), /\*\* 2/);
    await page.click('.tab[data-tab="out"]');
  });

  await t('도움말: 찾기 · F1 로 커서 아래 낱말', async () => {
    await page.click('.tab[data-tab="help"]');
    await page.fill('#help input[type=search]', '평균');
    const vis = await page.$$eval('#help .fx', rows => rows.filter(r => !r.hidden).map(r => r.dataset.name));
    assert.ok(vis.includes('mean'), vis.join(','));
    assert.ok(!vis.includes('read'));
    await setCode(page, 'x = read "a.csv"\n');
    await page.focus('#code');
    await page.evaluate(() => { const ta = document.querySelector('#code'); ta.setSelectionRange(6, 6); });
    await page.keyboard.press('F1');
    await page.waitForSelector('#help .fx.is-hit');
    assert.equal(await page.getAttribute('#help .fx.is-hit', 'data-name'), 'read');
    assert.match(await page.textContent('#wordDoc'), /read\(path/);
    await page.click('.tab[data-tab="out"]');
  });

  await t('ai() 함수: 열쇠 없으면 안내, 넣으면 Claude 에 묻기(요청 모양 확인)', async () => {
    await setCode(page, 'answer = ai("말에 대한 시를 써 줘")\nshow answer\n');
    await run(page);
    assert.match(await lastText(page), /열쇠/);
    await page.click('#setBtn');
    await page.fill('#aiKey', 'test-key');
    await page.click('#setOk');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /모의 답: 말에 대한 시를 써 줘/);
    const req = ctx.__api[ctx.__api.length - 1];
    assert.equal(req.headers['x-api-key'], 'test-key');
    assert.equal(req.headers['anthropic-version'], '2026-10-21');
    assert.equal(req.headers['anthropic-dangerous-direct-browser-access'], 'true');
    assert.equal(req.body.model, 'claude-sonnet-5-5');
  });

  await t('AI 도우미: 말로 부탁 → 코드 → 문법 오류면 스스로 다시 묻기 → 새 프로그램으로 열기', async () => {
    ctx.__badFirst = true;
    const n0 = ctx.__api.length;
    await page.click('.tab[data-tab="ai"]');
    await page.fill('#ai textarea', '성별마다 평균 체중을 막대그림으로');
    await page.locator('#ai .btn--run', { hasText: '만들기' }).click();
    await page.waitForFunction(() => document.querySelectorAll('#ai .ai__code').length >= 2 && [...document.querySelectorAll('#ai .ai__code button')].some(b => b.textContent.includes('새 프로그램')), null, { timeout: 20000 });
    assert.equal(await page.locator('#ai .ai__code').first().locator('button').count(), 0, '문법 오류가 난 첫 코드에는 단추가 없어야 함');
    assert.equal(ctx.__api.length - n0, 2, '문법 오류가 난 첫 답 다음에 한 번 더 물어야 함');
    const second = ctx.__api[ctx.__api.length - 1].body;
    assert.match(second.messages[2].content, /문법 오류/);
    assert.match(second.system, /Mal/);
    assert.match(await page.textContent('#ai'), /group/);
    await page.locator('#ai .ai__code').last().locator('button', { hasText: '새 프로그램으로 열기' }).click();
    await progIs(page, 'AI 가 만든 프로그램');
    assert.match(await page.inputValue('#code'), /summarize 평균체중 = mean\(체중\)/);
    await page.screenshot({ path: path.join(OUT, 'a-ai-helper.png') });
    ctx.__badFirst = false;
    await page.click('.tab[data-tab="out"]');
  });

  await t('꾸러미(pandas)를 받지 못하면 알기 쉬운 안내', async () => {
    await setCode(page, 't = table(이름: ["가", "나"], 값: [1, 2])\nshow t\n');
    await run(page);
    const out = await lastText(page);
    assert.match(out, /라이브러리를 받지 못했습니다\(pandas\)/);
    assert.match(out, /pandas' 라이브러리를 불러오지 못했습니다/);
  });

  await t('오류 → "AI 에게 설명 듣기" 는 오류와 프로그램을 함께 보냄', async () => {
    const n0 = ctx.__api.length;
    await setCode(page, 'show 1 / 0\n');
    await run(page);
    await lastRun(page).locator('.lnk', { hasText: 'AI 에게 설명 듣기' }).click();
    await page.waitForFunction(() => [...document.querySelectorAll('#ai .ai__code button')].some(b => b.textContent.includes('새 프로그램')), null, { timeout: 20000 });
    const req = ctx.__api[n0].body.messages[0].content;
    assert.match(req, /0으로 나눌 수 없습니다/);
    assert.match(req, /show 1 \/ 0/);
    await page.click('.tab[data-tab="out"]');
  });

  await t('좁은 화면·어두운 화면 모습', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setCode(page, (await page.evaluate(() => MalApp.Programs.list.find(p => p.name === '함수와 목록').code)) + '\nshow undefined_name\n');
    await run(page);
    await page.screenshot({ path: path.join(OUT, 'a-narrow.png'), fullPage: true });
    await page.setViewportSize({ width: 1360, height: 880 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await setCode(page, (await page.evaluate(() => MalApp.Programs.list.find(p => p.name === '첫걸음').code)));
    await run(page);
    await setCode(page, 'show "끝"\nrepeat i = 1 to 3\n  show i ^ 2\nend\nfun f(x)\n  return x +\nend\n');
    await run(page);
    await page.screenshot({ path: path.join(OUT, 'a-dark.png') });
    await page.emulateMedia({ colorScheme: 'light' });
  });

  await t('화면 오류 없음', async () => { assert.deepEqual(page.__errors, []); });
  await ctx.close();

  console.log('A2. 실행 도중 묻기가 안 되는 브라우저(미리 넣을 값)');
  {
    const { ctx: c2, page: p2 } = await open(browser, { init: () => localStorage.setItem('mal.noJspi', '1') });
    await t('미리 넣을 값 상자 → 실행', async () => {
      await engineReady(p2);
      await setCode(p2, 'a = ask("첫째?")\nb = ask("둘째?")\nshow a + b\nc = ask("셋째?")\n');
      await p2.click('#runBtn');
      await p2.waitForSelector('#inDlg[open]');
      await p2.fill('#inVals', '3\n4');
      await p2.locator('#inDlg .btn--run').click();
      await p2.waitForFunction(() => { const r = [...document.querySelectorAll('.run')].pop(); return r && r.querySelector('.o-done, .o-err'); }, null, { timeout: 30000 });
      const out = await lastText(p2);
      assert.match(out, /첫째\? 3/);
      assert.match(out, /\b7\b/);
      assert.match(out, /입력을 받을 수 없습니다/);
      assert.match(out, /4번째 줄/);
    });
    await c2.close();
  }

  console.log('B. 웹 판(https)');
  {
    const prof = path.join(OUT, 'profile-web');
    const { ctx: c3, page: p3 } = await open(browser, { url: BASE, persist: prof });
    await t('웹 판: 엔진 준비, manifest·서비스 워커', async () => {
      await engineReady(p3);
      assert.equal(await p3.getAttribute('link[rel=manifest]', 'href'), 'manifest.json');
      await p3.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, { timeout: 15000 });
      const mf = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.json'), 'utf8'));
      assert.equal(mf.id, '/apps/mal/');
      assert.equal(mf.start_url, './');
    });
    await t('웹 판: 내 폴더 연결(OPFS) → 실제 파일을 읽고 쓰기', async () => {
      await p3.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const dir = await root.getDirectoryHandle('업무폴더', { create: true });
        const f = await dir.getFileHandle('명단.txt', { create: true });
        const w = await f.createWritable(); await w.write('번개\n구름\n바람'); await w.close();
        await MalApp.Files.mount(dir);
      });
      await p3.waitForFunction(() => /내 폴더 연결됨/.test(document.querySelector('#engText').textContent), null, { timeout: 15000 });
      await p3.click('.tab[data-tab="files"]');
      await p3.waitForFunction(() => /명단\.txt/.test(document.querySelector('#flist').textContent));
      assert.match(await p3.textContent('#filesWhere'), /업무폴더/);
      await setCode(p3, 'names = read_lines("명단.txt")\nrepeat n in names\n  write("인사/{n}.txt", "{n} 님 안녕하세요")\nend\nshow size(files("인사/*.txt"))\n');
      await run(p3);
      assert.match(await lastText(p3), /\b3\b/);
      const got = await p3.evaluate(async () => {
        const root = await navigator.storage.getDirectory();
        const dir = await (await root.getDirectoryHandle('업무폴더')).getDirectoryHandle('인사');
        const out = [];
        for await (const [name, hnd] of dir.entries()) out.push(name + '=' + await (await hnd.getFile()).text());
        return out.sort();
      });
      assert.deepEqual(got, ['구름.txt=구름 님 안녕하세요', '바람.txt=바람 님 안녕하세요', '번개.txt=번개 님 안녕하세요']);
      await p3.click('.tab[data-tab="files"]');
      await p3.click('#unmountBtn');
      await p3.waitForFunction(() => !/내 폴더/.test(document.querySelector('#engText').textContent));
    });
    await t('웹 판: 인터넷이 끊겨도 화면은 열림(엔진은 안내)', async () => {
      await p3.waitForTimeout(500);
      c3.__offline = true;
      await p3.reload();
      await p3.waitForSelector('#code');
      assert.ok((await p3.inputValue('#code')).length > 0);
      await p3.waitForFunction(() => /받지 못했습니다|준비됨/.test(document.querySelector('#engText').textContent), null, { timeout: 30000 });
      c3.__offline = false;
    });
    await t('웹 판 화면 오류 없음', async () => { assert.deepEqual(p3.__errors, []); });
    await c3.close();
  }

  await browser.close();
  console.log(fails ? `\n${fails}개 실패` : '\n모두 통과');
  process.exit(fails ? 1 : 0);
})();
