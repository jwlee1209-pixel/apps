// 기기 목소리만 있는 경우(Claude 기능 없음): 채점, 오늘의 훈련 전체, 복습, 지문 목록, 소리 구별, 기록, 설정
const { open, ok, eq, speech, lastSpoken, sleep, shot, done } = require('./common');

const SEED = JSON.stringify({ v: 1, ts: 1, set: { engine: 'device', mix: true, dvoice: '', cvoice: 'airy', speed: 0.95, auto: true, level: 1, topics: ['daily'], ko: true, blocks: true }, days: {}, sessions: [], pairs: {}, review: [], done: {}, gen: [] });
const INIT = `if (!localStorage.getItem('gwi-teugi.v1')) localStorage.setItem('gwi-teugi.v1', ${JSON.stringify(SEED)});`;

(async () => {
  const { browser, page, errors } = await open({ init: INIT });

  console.log('채점');
  const G = (r, t) => page.evaluate(([r, t]) => { const g = window.__ear.grade(r, t); return { s: Math.round(g.score * 1000) / 1000, st: g.words.map(w => w.st).join(','), x: g.extra }; }, [r, t]);
  eq((await G("I'm calling because I need to change my flight to Chicago.", 'I am calling because I need to change my flight to chicago')).s, 1, '축약 풀어 쓰기');
  eq((await G("It's Daniel Brooks, and I'm booked on Friday morning.", 'its daniel brooks and im booked on friday morning')).s, 1, '아포스트로피 빠뜨림');
  eq((await G('Of course. That will be four fifty.', "of course that'll be $4.50")).s, 1, "that'll, $4.50");
  eq((await G('More than five thousand people visited on the first day.', 'more than 5,000 people visited on the 1st day')).s, 1, '5,000, 1st');
  eq((await G('Later that afternoon, the nappers remembered about twenty percent more words.', 'later that afternoon the nappers remembered about 20% more words')).s, 1, '20%');
  eq((await G('One group took a forty-five minute nap', 'one group took a 45 minute nap')).s, 1, '45 → forty five');
  eq((await G("I can't come", 'I cannot come')).s, 1, "can't = cannot");
  eq((await G("We won't wait", 'we will not wait')).s, 1, "won't = will not");
  eq((await G('How is the gray filly today?', 'how is the grey filly today')).s, 1, 'grey = gray');
  eq((await G('How about two o’clock in my office?', 'how about 2:00 in my office')).s, 1, '2:00 → two o’clock');
  eq((await G('Is there a place to sit upstairs?', 'is there place to sit')).st, 'hit,hit,miss,hit,hit,hit,miss', '빠진 낱말');
  eq((await G('He breezed five furlongs', 'he breezed five furlong')).st, 'hit,hit,hit,near', '한 글자 차이는 거의');
  const ex = await G('Hi, could I get a medium latte, please?', 'hi hi could I get a medium latte please');
  ok(ex.s === 1 && ex.x.join() === 'hi', '덧붙인 말은 감점 없이 따로 보여 줌');
  eq((await G('The dog wagged its tail.', "the dog wagged it's tail")).s, 1, "its(소유격)에 it's라고 써도 맞음");
  eq((await G('Hot, please. And can I pay by card?', '')).s, 0, '빈 답');

  console.log('처음 화면');
  eq(await page.title(), '영어 귀 트기', '제목');
  eq(await page.textContent('.ladder__num'), '0.95×', '빠르기 0.95×');
  const modes = await page.$$eval('.mode', bs => bs.filter(b => !b.hidden).map(b => b.querySelector('b').textContent));
  eq(modes, ['받아쓰기', '소리 구별', '연음', '통으로 듣기', '실시간 자막', '자막으로 연습', '복습', '기록', '설정'], 'Claude 기능이 없으면 새 지문 만들기는 숨김');
  ok((await page.textContent('.foot')).includes('이 브라우저에 저장'), '기록은 이 브라우저에');
  await shot(page, 'home-390');

  console.log('오늘의 훈련: 소리 구별');
  await page.click('.go');
  await page.waitForSelector('.choice');
  let wrongAt = 2, right = 0;
  for (let i = 0; i < 12; i++) {
    const word = await lastSpoken(page);
    const texts = await page.$$eval('.choice', bs => bs.map(b => b.textContent));
    ok(texts.includes(word), `${i + 1}번: 들려준 낱말 ‘${word}’이 보기 [${texts.join(', ')}]에 있음`);
    const pickIdx = i === wrongAt ? texts.findIndex(t => t !== word) : texts.indexOf(word);
    if (i !== wrongAt) right++;
    await page.click(`.choice >> nth=${pickIdx}`);
    if (i === wrongAt) ok(await page.$eval(`.choice >> nth=${pickIdx}`, b => b.classList.contains('no')), '틀린 보기는 빨강');
    if (i === 0) await shot(page, 'pairs-390');
    const nextText = i === 11 ? '마치기' : '다음';
    await page.click(`.out-next, button.btn.pri:has-text("${nextText}")`);
  }

  console.log('오늘의 훈련: 연음');
  await page.waitForSelector('textarea');
  ok((await page.textContent('.kicker')).startsWith('2단계 연음: 자음 + 모음 잇기'), '2단계 연음: 아직 안 한 한 가지(자음 + 모음 잇기)');
  eq(await page.$$eval('.steps i', is => is.length), 5, '단계 다섯(소리 구별·연음·받아쓰기·따라 말하기·통으로 듣기)');
  const cvSay = await page.evaluate(() => window.__ear.LINKS[0].say.map(x => x[0]));
  const lkSaid = [];
  for (let i = 0; i < 4; i++) {
    await sleep(120);
    const s = await lastSpoken(page);
    lkSaid.push(s);
    if (i === 0) ok((await speech(page)).slice(-1)[0].rate >= 1, '연음은 1배속 이상 자연스러운 빠르기');
    await page.fill('textarea', s);
    await page.press('textarea', 'Enter');
    eq(await page.textContent('.score'), '100%', `연음 ${i + 1}번 100%`);
    await page.keyboard.press('Enter');
  }
  ok(lkSaid.every(x => cvSay.includes(x)) && new Set(lkSaid).size === 4, '그 유형 문장 5개 가운데 4개(섞어서)');

  console.log('오늘의 훈련: 받아쓰기');
  await page.waitForSelector('textarea');
  await page.waitForFunction(() => /3단계 받아쓰기/.test(document.querySelector('.kicker').textContent));
  const plan = {
    'Hi, could I get a medium latte, please?': 'hi could i get a medium latte please',
    'Sure. Would you like it hot or iced?': 'Sure would you like it hot or iced',
    'Hot, please. And can I pay by card?': 'Hot please and can I pay by car',
    'Of course. That will be four fifty.': "of course that'll be 4.50",
    'Is there a place to sit upstairs?': 'is there place to sit',
    'Yes, but it gets busy around noon.': 'Yes, but it gets busy around noon.',
  };
  const expect = ['100%', '100%', '94%', '100%', '71%', '100%'];
  for (let i = 0; i < 6; i++) {
    const s = await lastSpoken(page);
    ok(s in plan, `${i + 1}번 문장을 들려줌: ${s}`);
    if (i === 3) {                                         // Ctrl 키만 눌렀다 떼면 다시 듣기
      const n0 = (await speech(page)).length;
      await page.keyboard.press('Control');
      eq((await speech(page)).length, n0 + 1, 'Ctrl로 다시 듣기');
      await page.click('button:has-text("천천히")');
      await sleep(120);
      const sp = await speech(page);
      eq(sp[sp.length - 1].rate, 0.76, '천천히는 0.8배(0.76)');
      ok((await page.textContent('.chip:has-text("번 들음")')) === '3번 들음', '들은 횟수 3번');
    }
    await page.fill('textarea', plan[s]);
    await page.press('textarea', 'Enter');
    await page.waitForSelector('.score');
    ok(!(await page.isVisible('button:has-text("확인")')), '확인한 뒤엔 확인 단추를 숨김');
    eq(await page.textContent('.score'), expect[i], `${i + 1}번 점수`);
    if (i === 2) {
      eq(await page.$$eval('.strip .w', ws => ws.map(w => w.className.replace('w ', ''))), ['hit', 'hit', 'hit', 'hit', 'hit', 'hit', 'hit', 'near'], 'card → car 는 거의');
      ok((await page.textContent('.strip')).includes('car'), '내가 쓴 철자를 아래에 보여 줌');
      ok((await page.textContent('.ko')).includes('카드로'), '우리말 뜻');
      await shot(page, 'dict-checked-390');
    }
    if (i === 0) ok(await page.evaluate(() => document.activeElement && document.activeElement.textContent === '다음 문장'), '확인 뒤 ‘다음 문장’에 초점');
    if (i === 0) {                                          // 소리 메모
      ok((await page.$$('.note')).length === 0, '1번 문장엔 메모 없음');
    }
    if (i === 1) ok((await page.textContent('.note')).includes('우쥬'), '2번 문장 소리 메모(Would you like it)');
    await page.keyboard.press('Enter');                    // 초점이 간 ‘다음 문장’
    await sleep(60);
  }

  console.log('오늘의 훈련: 따라 말하기');
  await page.waitForSelector('button:has-text("따라 했어요")');
  ok(!(await page.$('button:has-text("따라 말하기")')), '음성 입력이 없으면 마이크 단추 없음');
  let before = 0;
  for (let i = 0; i < 6; i++) {
    await page.click('button:has-text("따라 했어요")');
    if (i === 5) before = (await speech(page)).length;
    await page.click(`button.btn.pri:has-text("${i === 5 ? '마치기' : '다음 문장'}")`);
  }

  console.log('오늘의 훈련: 통으로 듣기');
  await page.waitForSelector('.opt');
  ok(!(await page.isVisible('.script')), '문제를 풀기 전에는 대본을 숨김');
  ok(!(await page.isVisible('button.btn.pri:has-text("마치기")')), '문제를 풀기 전에는 다음 단추를 숨김');
  await sleep(2200);
  const all = (await speech(page)).slice(before).map(x => x.text);
  eq(all.length, 6, '여섯 문장을 차례로 들려줌');
  eq(all[0], 'Hi, could I get a medium latte, please?', '첫 문장부터');
  const rates = (await speech(page)).slice(before).map(x => x.rate);
  ok(rates.every(r => Math.abs(r - 1.05) < 1e-9), '통으로 듣기는 0.1 빠르게(1.05)');
  const voices = (await speech(page)).slice(before).map(x => x.voice);
  ok(voices[0] !== voices[1] && voices[0] === voices[2], `대화는 두 목소리로 번갈아(${voices.join(',')})`);
  ok(!voices.includes('Bubbles'), '장난감 목소리는 쓰지 않음');
  await page.click('.opt:has-text("A hot latte")');
  await page.click('.opt:has-text("The café closes")');
  ok(await page.isVisible('.script'), '문제를 다 풀면 대본이 나옴');
  await shot(page, 'listen-390');
  await page.click('button.btn.pri:has-text("마치기")');

  console.log('끝 화면');
  await page.waitForSelector('.big');
  eq(await page.textContent('.big'), '94%', '받아쓰기 정확도');
  ok((await page.textContent('.card')).includes('1.00×'), '90% 넘어서 1.00×로 빨라짐');
  ok((await page.textContent('.sum')).includes('1/2'), '통으로 듣기 문제 1/2');
  ok((await page.textContent('.sum')).includes(`${Math.round(right / 12 * 100)}%`), `소리 구별 ${right}/12`);
  ok((await page.textContent('.sum')).includes('100%연음: 자음 + 모음 잇기'), '끝 화면에 연음(유형·정확도)');
  await shot(page, 'done-390');
  await page.click('button:has-text("처음 화면으로")');
  await page.waitForSelector('.go');
  eq(await page.textContent('.ladder__num'), '1.00×', '처음 화면 빠르기 1.00×');
  eq(await page.textContent('.go'), '오늘 한 번 더 훈련', '오늘 한 번 했으면 ‘한 번 더’');
  ok(await page.$eval('.cal span.today', e => e.classList.contains('l3')), '오늘 칸은 90% 이상 색');
  ok((await page.textContent('.stats')).includes('10문장'), '받아쓴 문장 10(받아쓰기 6 + 연음 4)');
  ok((await page.textContent('.stats')).includes('1일'), '이어서 1일');

  console.log('저장과 복습');
  await page.reload(); await page.waitForSelector('.go');
  eq(await page.textContent('.ladder__num'), '1.00×', '새로 열어도 1.00×');
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('gwi-teugi.v1')));
  eq(st.review.map(r => r.key).sort(), ['d1#2', 'd1#4'], '94%·71% 문장이 복습으로');
  eq(st.sessions.length, 1, '훈련 기록 1');
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('gwi-teugi.v1')); const d = new Date(); const t = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; s.review.forEach(r => { r.due = t; }); s.ts = Date.now(); localStorage.setItem('gwi-teugi.v1', JSON.stringify(s)); });
  await page.reload(); await page.waitForSelector('.go');
  ok((await page.textContent('.meta')).includes('복습 2문장 포함'), '복습할 문장 수가 시작 단추 옆에');
  await page.click('.mode:has-text("복습")');
  await page.waitForSelector('textarea');
  for (let i = 0; i < 2; i++) {
    const s = await lastSpoken(page);
    await page.fill('textarea', s);
    await page.press('textarea', 'Enter');
    eq(await page.textContent('.score'), '100%', `복습 ${i + 1}`);
    await page.keyboard.press('Enter');
    await sleep(60);
  }
  await page.waitForSelector('.go');
  const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('gwi-teugi.v1')));
  ok(st2.review.every(r => r.box === 2), '다 들은 복습 문장은 다음 간격(3일)으로');

  console.log('지문 목록');
  await page.click('.mode:has-text("받아쓰기")');
  await page.waitForSelector('.item');
  eq((await page.$$('.item')).length, 12, '내장 지문 12개');
  eq(await page.$$eval('main h2', hs => hs.map(x => x.textContent)), ['기초(지금 단계)', '중급', '고급'], '수준별');
  await page.click('.item:has-text("경매장에서 1세마 보기")');
  await page.waitForSelector('textarea');
  ok((await lastSpoken(page)).startsWith('Hip two forty-one'), '경매 지문 첫 문장');
  await page.click('.x');
  await page.waitForSelector('.item');
  ok(true, '그만하기 → 지문 목록');
  await page.click('.item:has-text("항공편 바꾸기")');
  await page.waitForSelector('textarea');
  eq(await page.$$eval('.strip .w.nm .t', ts => ts.map(t => t.textContent)), ['Chicago'], '지문의 땅 이름은 철자를 미리(Chicago)');
  await page.fill('textarea', "hi I'm calling because I need to change my flight to Chicago");
  await page.press('textarea', 'Enter');
  await page.keyboard.press('Enter'); await page.waitForSelector('textarea:not([readonly])');
  await page.fill('textarea', 'x'); await page.press('textarea', 'Enter');
  await page.keyboard.press('Enter'); await page.waitForSelector('textarea:not([readonly])');
  eq(await page.$$eval('.strip .w.nm .t', ts => ts.map(t => t.textContent)), ['Daniel', 'Brooks', 'Friday'], '이름(Daniel Brooks)·요일도');
  await page.click('.x');
  await page.waitForSelector('.item');
  await page.click('.x');

  console.log('소리 구별 따로(키보드)');
  await page.click('.mode:has-text("소리 구별")');
  eq((await page.$$('.seg button[aria-pressed=true]')).length, 2, '약한 두 쌍을 미리 고름');
  await page.click('button:has-text("시작")');
  await page.waitForSelector('.choice');
  for (let i = 0; i < 16; i++) { await page.keyboard.press(i % 3 ? '1' : '2'); await page.keyboard.press('Enter'); await sleep(20); }
  await page.waitForSelector('.seg');
  ok((await page.textContent('#toast')).startsWith('소리 구별'), '끝나면 결과 알림');
  await page.click('.x');

  console.log('기록');
  await page.click('.mode:has-text("기록")');
  await page.waitForSelector('.chart svg circle');
  ok((await page.$$('.hbar')).length >= 2, '소리 쌍별 막대');
  await shot(page, 'stats-390');
  await page.click('.x');

  console.log('설정');
  await page.click('.mode:has-text("설정")');
  await page.waitForSelector('select');
  ok(!(await page.$('.seg button:has-text("Claude 목소리")')), 'Claude 목소리가 없으면 고르는 단추도 없음');
  eq(await page.$$eval('select option', os => os.map(o => o.textContent)), ['Samantha (en-US)', 'Daniel (en-GB)', 'Karen (en-AU)'], '영어 목소리만, 장난감 목소리 빼고');
  await page.click('button:has-text("목소리 들어 보기")');
  eq(await lastSpoken(page), 'This is how I sound at your current speed.', '목소리 들어 보기');
  await page.click('.seg button:has-text("고급")');
  eq(await page.evaluate(() => window.__ear.S.set.level), 3, '수준 바꾸기');
  await page.click('button:has-text("기록 모두 지우기")');
  ok((await page.textContent('button:has-text("정말")')).includes('한 번 더'), '지우기는 두 번 눌러야');
  await page.click('button:has-text("정말")');
  eq(await page.evaluate(() => Object.keys(window.__ear.S.days).length), 0, '기록 지움');
  eq(await page.evaluate(() => window.__ear.S.set.level), 3, '설정은 남김');

  eq(errors, [], '페이지 오류 없음');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
