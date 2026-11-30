// 자막으로 연습: 자막 읽기(.srt·.vtt·.smi·.ass, EUC-KR, 통합 자막), 영상 구간 재생(앞뒤 여유·조금 앞부터·
// 자막 시간 맞추기·영상 가리기), 우리말 뜻, 놓친 줄, 이어서 하기, 다시 열기(목소리로 읽기), 건너뛸 줄.
// 시험용 영상은 ffmpeg 로 만든다(VP8+Opus WebM, 30초). 시험 문장은 이 시험에서 지어낸 것.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { open, ok, eq, lastSpoken, sleep, shot, done, SHOTS } = require('./common');

const NUM = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six'];
const ts = t => { const ms = Math.round(t * 1000); return `00:00:${String(Math.floor(ms / 1000)).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
const cue = i => ({ s: +(1 + i * 1.1).toFixed(2), e: +(1 + i * 1.1 + 0.9).toFixed(2) });
const special = { 5: 'Yes.', 9: '♪ la la la ♪', 12: '[DOOR SLAMS]', 14: 'ANNA: Wait for me at the station.', 15: '- Are you sure?\n- I am sure.' };
const enText = i => special[i] || `This is practice line number ${NUM[i]} for the clip.`;
function fixtures() {
  const v = path.join(SHOTS, 'clip.webm');
  if (!fs.existsSync(v)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=10:duration=30', '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=30', '-shortest', '-c:v', 'libvpx', '-b:v', '150k', '-c:a', 'libopus', '-b:a', '32k', v]);
  let en = '﻿', ko = '';
  for (let i = 0; i < 26; i++) {
    const c = cue(i);
    en += `${i + 1}\r\n${ts(c.s)} --> ${ts(c.e)}\r\n${enText(i).replace(/\n/g, '\r\n')}\r\n\r\n`;
    ko += `${i + 1}\r\n${ts(c.s)} --> ${ts(c.e)}\r\n연습 문장 ${i + 1}\r\n\r\n`;
  }
  fs.writeFileSync(path.join(SHOTS, 'en.srt'), en);
  fs.writeFileSync(path.join(SHOTS, 'ko.srt'), execFileSync('iconv', ['-f', 'UTF-8', '-t', 'CP949'], { input: ko }));   // 우리말 자막은 EUC-KR 로
  fs.writeFileSync(path.join(SHOTS, 'ko-only.srt'), ko);
  fs.writeFileSync(path.join(SHOTS, 'junk.txt'), 'hello world, nothing to see');
  return { video: v, en: path.join(SHOTS, 'en.srt'), ko: path.join(SHOTS, 'ko.srt'), koOnly: path.join(SHOTS, 'ko-only.srt'), junk: path.join(SHOTS, 'junk.txt') };
}

(async () => {
  const F = fixtures();
  const { browser, page, errors } = await open({ args: ['--autoplay-policy=no-user-gesture-required'] });

  console.log('자막 읽기');
  const P = (fn, txt) => page.evaluate(([fn, txt]) => { const E = window.__ear; const raw = fn === 'smi' ? E.parseSmi(txt) : fn === 'ass' ? E.parseAss(txt) : E.parseSrtVtt(txt); if (fn === 'smi') return raw; return E.toCues(raw).map(c => [c.s, c.e, c.en, c.ko, c.song]); }, [fn, txt]);
  const srt = '﻿1\r\n00:00:01,000 --> 00:00:03,200\r\n<i>Where are you going?</i>\r\n\r\n2\r\n00:00:03,500 --> 00:00:05,000\r\n- Home.\r\n- Now?\r\n\r\n3\r\n00:00:05,500 --> 00:00:07,000\r\n[DOOR SLAMS]\r\n\r\n4\r\n00:00:07,500 --> 00:00:09,000\r\nANNA: You forgot your keys (sighs) again.\r\n\r\n5\r\n00:00:09,500 --> 00:00:11,000\r\n♪ la la la ♪\r\n';
  eq(await P('srt', srt), [[1, 3.2, 'Where are you going?', '', false], [3.5, 5, 'Home. Now?', '', false], [7.5, 9, 'You forgot your keys again.', '', false], [9.5, 11, 'la la la', '', true]], 'SRT: 꾸밈 태그·대화 대시·효과음·화자·노래');
  const vtt = 'WEBVTT\n\nNOTE 설명은 건너뜀\n\n00:01.000 --> 00:04.000 align:start\n<v Roger>Hello there, how are you?\n\nid2\n00:00:05.000 --> 00:00:06.500\nI\'m fine, thanks.\n';
  eq(await P('vtt', vtt), [[1, 4, 'Hello there, how are you?', '', false], [5, 6.5, "I'm fine, thanks.", '', false]], 'VTT: 시:분 없는 시간·말한 사람 태그');
  const smi = '<SAMI><BODY>\n<SYNC Start=1000><P Class=ENCC>Where are you going?\n<SYNC Start=1000><P Class=KRCC>어디 가?\n<SYNC Start=3200><P Class=ENCC>&nbsp;\n<SYNC Start=3200><P Class=KRCC>&nbsp;\n<SYNC Start=3500><P Class=ENCC>I&#39;m going home.<br>See you later.\n<SYNC Start=3500><P Class=KRCC>집에 가.<br>나중에 봐.\n<SYNC Start=6000><P Class=ENCC>&nbsp;\n<SYNC Start=6000><P Class=KRCC>&nbsp;\n</BODY></SAMI>';
  const tr = await P('smi', smi);
  eq(Object.keys(tr).sort(), ['ENCC', 'KRCC'], 'SMI: 언어 둘');
  eq(tr.ENCC.map(c => [c.s, c.e, c.t]), [[1, 3.2, 'Where are you going?\n'], [3.5, 6, "I'm going home.\nSee you later.\n"]], 'SMI: 영어 줄과 끝 시간(&nbsp; 지우기)');
  const ass = '[Script Info]\nTitle: test\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize\nStyle: Default,Arial,20\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,{\\i1}Well, I think so,{\\i0} said the man.\\NReally.\n';
  eq(await P('ass', ass), [[1, 3.5, 'Well, I think so, said the man. Really.', '', false]], 'ASS: 글 속 쉼표·꾸밈·줄바꿈');
  const both = '1\n00:00:01,000 --> 00:00:02,000\n어디 가니?\nWhere are you going?\n';
  eq(await P('srt', both), [[1, 2, 'Where are you going?', '어디 가니?', false]], '통합 자막: 우리말·영어 나누기');

  console.log('자막 고르기');
  await page.click('.mode:has-text("자막으로 연습")');
  await page.waitForSelector('button:has-text("영어 자막 고르기")');
  await shot(page, 'subs-empty-390');
  await page.setInputFiles('input[type=file] >> nth=0', F.junk);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('자막을 읽지 못했습니다'));
  ok(true, '자막이 아닌 파일은 거절');
  await page.setInputFiles('input[type=file] >> nth=0', F.koOnly);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('우리말 자막만'));
  ok(true, '우리말만 있는 자막은 영어 자막으로 받지 않음');
  await page.setInputFiles('input[type=file] >> nth=0', F.en);
  await page.waitForSelector('text=대사 25줄, 연습할 줄 23줄');
  ok(true, '대사 25줄(효과음만 있는 줄 뺌), 연습할 줄 23줄(짧은 줄·노래 뺌)');
  eq(await page.$$eval('.list .item', xs => xs.map(x => x.querySelector('.tag').textContent)), ['20줄', '3줄'], '20줄씩 구간');
  await page.setInputFiles('input[type=file] >> nth=1', F.ko);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('우리말 뜻 25줄'));
  ok(true, 'EUC-KR 우리말 자막을 시간으로 맞춤(25줄)');
  await page.setInputFiles('input[type=file] >> nth=2', F.video);
  await page.waitForSelector('text=영상: clip.webm (0:30)');
  ok(true, '영상 파일(길이 0:30)');
  await shot(page, 'subs-setup-390');

  console.log('영상 구간 재생');
  await page.click('button:has-text("처음부터 시작")');
  await page.waitForSelector('.media video');
  await page.waitForFunction(() => !document.querySelector('.media video').paused, null, { timeout: 4000 });
  const t0 = await page.$eval('.media video', v => v.currentTime);
  ok(t0 >= 0.8 && t0 < 2.3, `첫 줄(1.0~1.9초) 앞 0.15초부터 재생 중(${t0.toFixed(2)}초)`);
  await page.waitForFunction(() => document.querySelector('.media video').paused, null, { timeout: 5000 });
  const t1 = await page.$eval('.media video', v => v.currentTime);
  ok(t1 >= 2.1 && t1 <= 2.6, `줄 끝 + 0.35초에서 멈춤(${t1.toFixed(2)}초)`);
  ok(await page.$eval('.btn.play', b => !b.classList.contains('on')), '멈춘 뒤 재생 단추로 돌아옴');
  await page.fill('textarea', 'This is practice line number one for the clip');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', '1번째 줄 100%');
  eq(await page.textContent('.ko'), '연습 문장 1', '우리말 뜻');
  await page.keyboard.press('Enter');
  await page.waitForSelector('textarea:not([readonly])');
  await page.fill('textarea', 'This is practice');
  await page.press('textarea', 'Enter');
  ok((await page.textContent('main')).includes('‘놓친 줄’에 넣었습니다'), '못 들은 줄은 놓친 줄로');
  await page.keyboard.press('Enter');
  await page.waitForSelector('textarea:not([readonly])');
  await sleep(300);
  await page.click('button:has-text("조금 앞부터")');
  await sleep(120);
  const t2 = await page.$eval('.media video', v => v.currentTime);
  ok(t2 >= 1.6 && t2 < 2.2, `조금 앞부터: 줄 시작(3.2초) 1.5초 앞에서(${t2.toFixed(2)}초)`);
  await page.click('button[aria-label="자막을 0.25초 늦추기"]');
  await sleep(150);
  const t3 = await page.$eval('.media video', v => v.currentTime);
  ok(t3 >= 3.25 && t3 < 3.7, `자막 시간 +0.25초: 3.2+0.25−0.15초부터(${t3.toFixed(2)}초)`);
  eq(await page.textContent('.offrow b'), '+0.25초', '자막 시간 표시');
  await page.click('.mtog');
  ok(await page.$eval('.media', m => m.classList.contains('hide')), '영상 가리기');
  ok(/blur/.test(await page.$eval('.media video', v => getComputedStyle(v).filter)), '가린 영상은 흐리게');
  await shot(page, 'subs-practice-390');
  const n0 = await page.evaluate(() => Object.values(window.__ear.S.days).reduce((a, d) => a + d.n, 0));
  await page.click('.x');

  console.log('놓친 줄·이어서 하기');
  await page.waitForSelector('text=이어서 하기(3번째 줄');
  ok(true, '이어서 하기: 3번째 줄부터');
  ok(await page.isVisible('button:has-text("놓친 줄만 다시(1줄)")'), '놓친 줄 1줄');
  ok((await page.$eval('.list .item .tag', t => t.textContent)) !== '20줄', `첫 구간 정확도 표시(${await page.$eval('.list .item .tag', t => t.textContent)})`);
  eq(await page.evaluate(() => { const S = window.__ear.S; const k = Object.keys(S.subs)[0]; return [S.subs[k].off, S.subs[k].miss, S.set.subHide]; }), [0.25, [1], true], '자막 시간·놓친 줄·가리기를 기록');
  await page.click('button:has-text("놓친 줄만 다시(1줄)")');
  await page.waitForSelector('.media video');
  await page.fill('textarea', 'This is practice line number two for the clip');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', '놓친 줄 다시: 100%');
  await page.keyboard.press('Enter');
  await page.waitForSelector('text=이어서 하기(3번째 줄');
  ok(!(await page.isVisible('button:has-text("놓친 줄만 다시")')), '다 들으면 놓친 줄에서 빠짐');
  eq(await page.evaluate(() => Object.values(window.__ear.S.days).reduce((a, d) => a + d.n, 0)), n0 + 1, '받아쓴 줄은 오늘 기록에 더함');

  console.log('다시 열기(영상 없이 목소리로)');
  await page.reload(); await page.waitForSelector('.go');
  await page.click('.mode:has-text("자막으로 연습")');
  await page.waitForSelector('text=대사 25줄');
  ok((await page.textContent('main')).includes('지난번 파일: clip.webm'), '자막은 남고, 영상은 다시 고르라고 안내');
  await page.click('button:has-text("이어서 하기")');
  await page.waitForSelector('textarea');
  eq(await lastSpoken(page), 'This is practice line number three for the clip.', '영상이 없으면 자막을 목소리로');
  ok((await page.textContent('main')).includes('영상 없이 자막을 목소리로'), '안내 문구');
  await page.fill('textarea', 'this is practice line number 3 for the clip');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', '3 → three');
  eq(await page.textContent('.ko'), '연습 문장 3', '우리말 뜻도 남아 있음');
  await page.click('.x');
  await page.uncheck('label:has-text("세 낱말이 안 되는 짧은 줄") input');
  await page.waitForSelector('text=연습할 줄 24줄');
  ok(true, '짧은 줄도 넣으면 24줄');
  await shot(page, 'subs-setup-again-390');
  eq(errors, [], '페이지 오류 없음');
  await browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
