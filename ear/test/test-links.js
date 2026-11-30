// 연음(v1.6): 유형 8가지·배우기(끊어서·이어서 듣기)·받아쓰기(줄인 말로 들려주고 어느 쪽으로 써도 맞음)·기록·약한 연음
const { open, ok, eq, lastSpoken, sleep, shot, done } = require('./common');

(async () => {
  const { browser, page, errors } = await open({});

  console.log('채점: 줄인 말');
  const G = (a, b) => page.evaluate(([a, b]) => window.__ear.grade(a, b).score, [a, b]);
  eq(await G("I'm going to call you later.", 'im gonna call you later'), 1, 'gonna = going to');
  eq(await G("I'm gonna call you later.", 'I am going to call you later'), 1, '원문이 gonna 여도 going to 로 써서 맞음');
  eq(await G("I don't know what to do.", 'I dunno what to do'), 1, 'dunno = do not know');
  eq(await G('Let me think about it.', 'lemme think about it'), 1, 'lemme = let me');
  eq(await G("It's kind of cold today.", 'its kinda cold today'), 1, 'kinda = kind of');
  eq(await G('Do you want to grab lunch?', 'do you wanna grab lunch'), 1, 'wanna = want to');

  console.log('연음 목록');
  const names = await page.evaluate(() => window.__ear.LINKS.map(l => l.name));
  eq(names.length, 8, '연음 8가지');
  await page.click('.mode:has-text("연음")');
  await page.waitForSelector('.list .item');
  eq(await page.$$eval('.list .item b', bs => bs.map(b => b.textContent.replace(/^\d+\.\s*/, ''))), names, '목록에 8가지 모두');
  eq(await page.$$eval('.list .item .tag', ts => ts.map(t => t.textContent)), Array(8).fill('처음'), '아직 안 한 유형은 ‘처음’');
  ok((await page.textContent('.weakl')).endsWith(`${names[0]} · ${names[1]}`), '약한 연음 연습: 안 한 것부터 두 가지');
  await shot(page, 'links-menu-390');

  console.log('배우기: 끊어서·이어서');
  await page.click('.item:has-text("줄여 말하기")');
  await page.waitForSelector('.lex');
  eq(await page.$$eval('.lex .lexw', ls => ls.length), 6, '예 6개');
  eq(await page.textContent('.lex .lexw'), 'going to‘거너’', '쓴 말과 우리말로 적은 소리');
  const n0 = await page.evaluate(() => window.__speech.length);
  await page.click('button[aria-label="going to 끊어서 듣기"]');
  await page.waitForFunction(n => window.__speech.length >= n + 2, n0, { timeout: 4000 });
  eq(await page.evaluate(n => window.__speech.slice(n).map(x => x.text), n0), ['going', 'to'], '끊어서: 낱말마다 따로');
  await sleep(400);
  await page.click('button[aria-label="going to 이어서 듣기"]');
  await sleep(150);
  eq(await lastSpoken(page), 'gonna', '이어서: 줄인 말(gonna)로');
  await shot(page, 'links-learn-390');

  console.log('받아쓰기');
  await page.click('button:has-text("받아쓰기 연습")');
  await page.waitForSelector('textarea');
  await sleep(80);
  eq(await lastSpoken(page), "I'm gonna call you later.", '문장은 줄인 말로 들려줌');
  ok((await page.evaluate(() => window.__speech[window.__speech.length - 1].rate)) >= 1, '1배속 이상 자연스러운 빠르기');
  eq(await page.textContent('.card > .row .chip'), '1 / 6', '이 유형의 문장 6개');
  await page.fill('textarea', "I'm gonna call you later");
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', 'gonna 로 써도 100%');
  ok((await page.textContent('.note')).includes('거너'), '확인하면 어디서 소리가 이어졌는지(소리 메모)');
  ok((await page.textContent('.ko')).includes('나중에 전화할게'), '뜻도');
  await shot(page, 'links-dict-390');
  await page.keyboard.press('Enter');
  await page.waitForSelector('textarea:not([readonly])');
  await page.fill('textarea', 'do you want to grab lunch');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', 'want to 로 써도 100%');
  for (let i = 2; i < 6; i++) {
    await page.keyboard.press('Enter');
    await page.waitForSelector('textarea:not([readonly])');
    await page.fill('textarea', 'x');
    await page.press('textarea', 'Enter');
  }
  await page.click('button:has-text("마치기")');
  await page.waitForSelector('.lex');
  ok((await page.textContent('#toast')).startsWith('연음 받아쓰기'), '끝나면 결과 알림, 그 유형 화면으로');
  const rec = await page.evaluate(() => window.__ear.S.links.cut);
  ok(rec && rec.n === 6 && rec.acc > 0.3 && rec.acc < 0.4, `유형별 기록(6문장, 정확도 ${rec && rec.acc})`);
  ok((await page.evaluate(() => { const S = window.__ear.S; const d = Object.values(S.days).pop(); return d && d.n; })) >= 6, '오늘 받아쓴 문장에도 더함');

  console.log('약한 연음 연습');
  await page.click('.x');
  await page.waitForSelector('.list .item');
  ok((await page.textContent('.item:has-text("줄여 말하기") .tag')).endsWith('%'), '한 유형은 정확도로');
  ok((await page.textContent('.weakl')).endsWith(`${names[0]} · ${names[1]}`), '안 한 유형이 먼저');
  await page.click('.card .btn.pri');
  await page.waitForSelector('textarea');
  eq(await page.textContent('.card > .row .chip'), '1 / 8', '두 가지에서 4문장씩, 8문장');
  await sleep(80);
  ok((await page.evaluate(() => window.__ear.LINKS[0].say.map(x => x[0]))).includes(await lastSpoken(page)), '첫 유형(자음 + 모음 잇기)의 문장부터(섞어서)');
  await page.click('.x');
  await page.waitForSelector('.list .item');
  await page.click('.x');

  console.log('기록');
  await page.click('.mode:has-text("기록")');
  await page.waitForSelector('.lbar');
  ok((await page.textContent('.lbar')).includes('줄여 말하기'), '기록: 연음 유형별 받아쓰기 정확도');
  await page.click('.x');

  eq(errors, [], '페이지 오류 없음');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
