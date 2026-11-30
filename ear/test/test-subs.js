// 자막으로 연습: 자막 읽기(.srt·.vtt·.smi·.ass, EUC-KR, 통합 자막), 끊긴 줄을 한 문장으로 잇기, 영상 구간 재생
// (앞뒤 여유·조금 앞부터·자막 시간 맞추기·영상 가리기), 우리말 해석(우리말 자막 → 브라우저 번역 → MyMemory),
// 놓친 문장, 이어서 하기, 다시 열기(목소리로 읽기), 문장 정리 설정.
// 시험용 영상은 ffmpeg 로 만든다(VP8+Opus WebM, 30초). 시험 문장은 이 시험에서 지어낸 것.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { open, ok, eq, lastSpoken, sleep, shot, done, SHOTS } = require('./common');

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty'];
const numWord = n => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : ''));
const N = 46;
const ts = t => { const ms = Math.round(t * 1000); return `00:00:${String(Math.floor(ms / 1000)).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
const cue = i => ({ s: +(1 + i * 0.62).toFixed(2), e: +(1 + i * 0.62 + 0.5).toFixed(2) });
const special = { 5: 'Yes.', 9: '♪ la la la ♪', 12: '[DOOR SLAMS]', 14: 'ANNA: Wait for me at the station.', 15: '- Are you sure?\n- I am sure.',
  16: 'I was going to tell you', 17: 'about the party last night.', 18: "So we'd better...", 19: '...leave now.', 20: 'Wait...', 21: 'Never mind.' };
const enText = i => special[i] || `This is practice line number ${numWord(i + 1)} for the clip.`;
function fixtures() {
  const v = path.join(SHOTS, 'clip.webm');
  if (!fs.existsSync(v)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=10:duration=30', '-f', 'lavfi', '-i', 'sine=frequency=330:sample_rate=48000:duration=30', '-shortest', '-c:v', 'libvpx', '-b:v', '150k', '-c:a', 'libopus', '-b:a', '32k', v]);
  let en = '﻿', ko = '';
  for (let i = 0; i < N; i++) {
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
// 크롬 내장 번역(Translator API) 흉내: 번역한 횟수를 센다
const TRANSLATOR = `self.Translator = { availability: async () => 'available', create: async () => ({ translate: async t => { window.__trCount = (window.__trCount || 0) + 1; return '[브라우저] ' + t; } }) };`;
const vtime = page => page.$eval('.media video', v => v.currentTime);

(async () => {
  const F = fixtures();
  const { browser, page, errors } = await open({ args: ['--autoplay-policy=no-user-gesture-required'], init: TRANSLATOR });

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

  console.log('한 문장으로 잇기');
  const U = (cues, join = true) => page.evaluate(([cues, join]) => window.__ear.buildUnits(cues, join).map(u => [u.first, u.last, u.en, u.ko, +u.s.toFixed(2), +u.e.toFixed(2)]), [cues, join]);
  const c = (s, e, en, ko = '', song = false) => ({ s, e, en, ko, song });
  eq(await U([c(1, 2, 'I was going to tell you', '말하려고 했어'), c(2.1, 3, 'about the party last night.', '어젯밤 파티 얘기'), c(3.2, 4, 'Okay.')]),
    [[0, 1, 'I was going to tell you about the party last night.', '말하려고 했어 어젯밤 파티 얘기', 1, 3], [2, 2, 'Okay.', '', 3.2, 4]], '마침표 없는 줄 + 다음 줄 = 한 문장(우리말도 이어 붙임)');
  eq((await U([c(1, 2, "So we'd better..."), c(2.1, 3, '...leave now.')])).map(x => x[2]), ["So we'd better leave now."], '‘…’로 이어지는 줄');
  eq((await U([c(1, 2, 'Wait...'), c(2.1, 3, 'Never mind.')])).map(x => x[2]), ['Wait...', 'Never mind.'], '‘…’ 뒤에 대문자로 새로 시작하면 따로');
  eq((await U([c(1, 2, 'and then'), c(4, 5, 'we left.')])).length, 2, '1.6초 넘게 떨어지면 따로');
  eq((await U([c(1, 2, 'la la', '', true), c(2.1, 3, 'and so on.')])).length, 2, '노래 줄은 잇지 않음');
  eq((await U([c(1, 2, 'I was going to tell you'), c(2.1, 3, 'about the party.')], false)).length, 2, '잇기 끔');
  eq((await U(Array.from({ length: 8 }, (_, i) => c(1 + i, 1.9 + i, 'and more')))).map(x => x[1] - x[0] + 1), [5, 3], '한 문장은 다섯 줄까지');

  console.log('자막 고르기');
  await page.click('.mode:has-text("자막으로 연습")');
  await page.waitForSelector('button:has-text("영어 자막 고르기")');
  await page.setInputFiles('input[type=file] >> nth=0', F.junk);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('자막을 읽지 못했습니다'));
  ok(true, '자막이 아닌 파일은 거절');
  await page.setInputFiles('input[type=file] >> nth=0', F.koOnly);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('우리말 자막만'));
  ok(true, '우리말만 있는 자막은 영어 자막으로 받지 않음');
  await page.setInputFiles('input[type=file] >> nth=0', F.en);
  await page.waitForSelector('text=자막 45줄 → 문장 43개, 연습할 문장 39개');
  ok(true, '자막 45줄(효과음만 있는 줄 뺌) → 문장 43개(끊긴 줄 두 곳 이음) → 연습할 문장 39개(짧은 문장·노래 뺌)');
  eq(await page.$$eval('.list .item', xs => xs.map(x => x.querySelector('.tag').textContent)), ['20문장', '19문장'], '20문장씩 구간');
  await page.setInputFiles('input[type=file] >> nth=2', F.video);
  await page.waitForSelector('text=영상: clip.webm (0:30)');
  ok(true, '영상 파일(길이 0:30)');
  await shot(page, 'subs-setup-390');

  console.log('영상 구간 재생·브라우저 번역');
  await page.click('button:has-text("처음부터 시작")');
  await page.waitForSelector('.media video');
  await page.waitForFunction(() => !document.querySelector('.media video').paused, null, { timeout: 4000 });
  const t0 = await vtime(page);
  ok(t0 >= 0.7 && t0 < 2.05, `첫 문장(1.0~1.5초) 0.25초 앞부터 재생 중(${t0.toFixed(2)}초)`);
  await page.waitForFunction(() => document.querySelector('.media video').paused, null, { timeout: 5000 });
  const t1 = await vtime(page);
  ok(t1 >= 1.95 && t1 <= 2.4, `문장 끝 + 0.5초에서 멈춤(${t1.toFixed(2)}초)`);
  await page.fill('textarea', 'This is practice line number one for the clip');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', '1번째 문장 100%');
  await page.waitForFunction(() => document.querySelector('.ko') && document.querySelector('.ko').textContent.includes('[브라우저]'));
  eq(await page.textContent('.ko .mtsrc'), '브라우저 번역', '우리말 자막이 없으면 브라우저 번역(출처 표시)');
  eq(await page.evaluate(() => window.__trCount), 20, '구간 20문장을 시작할 때 미리 번역');
  await shot(page, 'subs-mt-browser-390');
  await page.keyboard.press('Enter');
  await page.waitForSelector('textarea:not([readonly])');
  await page.fill('textarea', 'This is practice');
  await page.press('textarea', 'Enter');
  ok((await page.textContent('main')).includes('‘놓친 문장’에 넣었습니다'), '못 들은 문장은 놓친 문장으로');
  await page.keyboard.press('Enter');
  await page.waitForSelector('textarea:not([readonly])');
  await sleep(300);
  await page.click('button:has-text("조금 앞부터")');
  await sleep(120);
  const t2 = await vtime(page);
  ok(t2 >= 0.7 && t2 < 1.3, `조금 앞부터: 문장 시작(2.24초) 1.5초 앞에서(${t2.toFixed(2)}초)`);
  await page.click('button[aria-label="자막을 0.25초 늦추기"]');
  await sleep(150);
  const t3 = await vtime(page);
  ok(t3 >= 2.2 && t3 < 2.65, `자막 시간 +0.25초: 2.24+0.25−0.25초부터(${t3.toFixed(2)}초)`);
  eq(await page.textContent('.offrow b'), '+0.25초', '자막 시간 표시');
  await page.click('.mtog');
  ok(await page.$eval('.media', m => m.classList.contains('hide')), '영상 가리기');
  ok(/blur/.test(await page.$eval('.media video', v => getComputedStyle(v).filter)), '가린 영상은 흐리게');
  await page.click('button[aria-label="자막을 0.25초 앞당기기"]');
  await page.click('.x');

  console.log('이어 붙인 문장 재생');
  await page.waitForSelector('text=이어서 하기(3번째 문장');
  ok(true, '이어서 하기: 3번째 문장부터');
  const recAt = () => page.evaluate(() => { const S = window.__ear.S; return S.subs[Object.keys(S.subs)[0]].at; });
  const atBefore = await recAt();
  await page.evaluate(() => { const E = window.__ear; const u = E.getUnits().find(x => x.en.startsWith('I was going')); E.runSub([u], E.subItems()); });
  await page.waitForSelector('.media video');
  eq(await page.$$eval('.strip .w', ws => ws.length), 11, '두 줄을 이은 한 문장(11낱말)');
  await page.waitForFunction(() => !document.querySelector('.media video').paused, null, { timeout: 4000 });
  const t4 = await vtime(page);
  ok(t4 >= 10.6 && t4 < 11.6, `첫 줄(10.92초) 0.25초 앞부터(${t4.toFixed(2)}초)`);
  await page.waitForFunction(() => document.querySelector('.media video').paused, null, { timeout: 5000 });
  const t5 = await vtime(page);
  ok(t5 >= 12.45 && t5 <= 12.9, `둘째 줄 끝(12.04초) + 0.5초까지 이어서 재생(${t5.toFixed(2)}초)`);
  await page.fill('textarea', 'I was going to tell you about the party last night');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', '이은 문장 100%');
  await page.waitForFunction(() => document.querySelector('.ko') && document.querySelector('.ko').textContent.includes('[브라우저] I was going to tell you about the party last night.'));
  ok(true, '이은 문장을 통째로 번역');
  await shot(page, 'subs-joined-390');
  await page.keyboard.press('Enter');
  await page.waitForSelector('text=이어서 하기(15번째 문장');
  ok(true, '구간 밖 문장을 하면 이어서 할 곳도 그 뒤로');
  await page.evaluate(a => { const S = window.__ear.S; S.subs[Object.keys(S.subs)[0]].at = a; }, atBefore);   // 아래 시험을 위해 되돌림

  console.log('놓친 문장·우리말 자막');
  await page.waitForSelector('button:has-text("놓친 문장만 다시(1개)")');
  ok(true, '놓친 문장 1개');
  eq(await page.evaluate(() => { const S = window.__ear.S; const k = Object.keys(S.subs)[0]; return [S.subs[k].off, S.subs[k].miss, S.set.subHide]; }), [0, [1], true], '자막 시간·놓친 문장·가리기를 기록');
  await page.setInputFiles('input[type=file] >> nth=1', F.ko);
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('우리말 뜻 45줄'));
  ok((await page.textContent('main')).includes('우리말 자막 43문장'), 'EUC-KR 우리말 자막을 시간으로 맞춤(43문장)');
  await page.click('button:has-text("놓친 문장만 다시(1개)")');
  await page.waitForSelector('.media video');
  await page.fill('textarea', 'This is practice line number two for the clip');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', '놓친 문장 다시: 100%');
  eq(await page.textContent('.ko'), '연습 문장 2', '우리말 자막이 있으면 그것(번역 표시 없음)');
  await page.keyboard.press('Enter');
  await page.waitForSelector('text=이어서 하기(3번째 문장');
  ok(!(await page.isVisible('button:has-text("놓친 문장만 다시")')), '다 들으면 놓친 문장에서 빠짐');

  console.log('다시 열기(영상 없이 목소리로, 번역은 남아 있음)');
  await page.reload(); await page.waitForSelector('.go');
  await page.click('.mode:has-text("자막으로 연습")');
  await page.waitForSelector('text=문장 43개');
  ok((await page.textContent('main')).includes('지난번 파일: clip.webm'), '자막은 남고, 영상은 다시 고르라고 안내');
  await page.uncheck('label:has-text("끊긴 자막 줄을 한 문장으로 잇기") input');
  await page.waitForSelector('text=자막 45줄 → 문장 45개');
  ok(true, '잇기를 끄면 줄마다 따로(45문장)');
  await page.check('label:has-text("끊긴 자막 줄을 한 문장으로 잇기") input');
  await page.waitForSelector('text=자막 45줄 → 문장 43개');
  await page.click('button:has-text("이어서 하기")');
  await page.waitForSelector('textarea');
  eq(await lastSpoken(page), 'This is practice line number three for the clip.', '영상이 없으면 자막을 목소리로');
  await page.fill('textarea', 'this is practice line number 3 for the clip');
  await page.press('textarea', 'Enter');
  eq(await page.textContent('.score'), '100%', '3 → three');
  eq(await page.textContent('.ko'), '연습 문장 3', '우리말 자막도 남아 있음');
  eq(await page.evaluate(() => window.__trCount || 0), 0, '이미 번역한 문장은 다시 번역하지 않음');
  eq(errors, [], '페이지 오류 없음');
  await browser.close();

  console.log('MyMemory 번역(브라우저 번역이 없을 때)');
  const b2 = await open({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let mm = 0, quota = false;
  await b2.ctx.route(/api\.mymemory\.translated\.net\/get/, r => {
    mm++;
    const q = new URL(r.request().url()).searchParams.get('q');
    const body = quota ? { responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.' }, responseStatus: 429 } : { responseData: { translatedText: '[MM] ' + q + ' &amp; ok' }, responseStatus: 200 };
    r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  });
  const p2 = b2.page;
  await p2.evaluate(() => { try { delete self.Translator; } catch (e) { self.Translator = undefined; } });
  await p2.click('.mode:has-text("자막으로 연습")');
  await p2.setInputFiles('input[type=file] >> nth=0', F.en);
  await p2.waitForSelector('text=문장 43개');
  await p2.click('button:has-text("처음부터 시작")');
  await p2.waitForSelector('textarea');
  await p2.fill('textarea', 'This is practice line number one for the clip');
  await p2.press('textarea', 'Enter');
  await p2.waitForFunction(() => document.querySelector('.ko') && document.querySelector('.ko').textContent.includes('[MM]'));
  eq(await p2.textContent('.ko .mtsrc'), '기계 번역(MyMemory)', 'MyMemory 번역(출처 표시)');
  ok((await p2.textContent('.ko')).includes('& ok'), 'HTML 문자 풀기(&amp; → &)');
  await p2.waitForFunction(() => window.__ear.MT.pending.size === 0, null, { timeout: 15000 });
  eq(mm, 20, '구간 20문장을 한 문장씩');
  await p2.click('.x');
  quota = true;
  await p2.evaluate(() => { const E = window.__ear; E.MT.mmOff = false; E.MT.err = ''; });
  await p2.click('.list .item >> nth=1');
  await p2.waitForSelector('textarea');
  await p2.fill('textarea', 'x');
  await p2.press('textarea', 'Enter');
  await p2.waitForFunction(() => document.querySelector('.ko') && document.querySelector('.ko').textContent.includes('오늘 쓸 수 있는 무료 번역'));
  ok(true, '하루 쓸 수 있는 양을 넘으면 안내');
  await p2.click('.x');
  const before = mm;
  await p2.uncheck('label:has-text("우리말 자막이 없는 문장은 기계 번역") input');
  await p2.click('.list .item >> nth=1');
  await p2.waitForSelector('textarea');
  await p2.fill('textarea', 'x');
  await p2.press('textarea', 'Enter');
  ok((await p2.textContent('.ko')).includes('번역을 켜세요'), '번역을 끄면 보내지 않고 안내');
  eq(mm, before, '번역을 끄면 번역 서버에 보내지 않음');
  eq(b2.errors, [], '페이지 오류 없음');
  await b2.browser.close();
  done();
})().catch(e => { console.error(e); process.exit(1); });
