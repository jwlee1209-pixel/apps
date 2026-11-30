// 시험 공통: 빌드한 아티팩트 판(dist/artifact/index.html)을 claude.ai 가 게시할 때처럼 문서 뼈대로 감싸
// 가짜 주소(https://ear.test/)로 열고, 기기 목소리(speechSynthesis)를 흉내 낸다. 먼저 node build.js
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
// 한글 파일 이름을 받으려면 브라우저 로캘이 UTF-8 이어야 한다(리눅스)
const { routeFonts } = require('../tools/fonts');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = path.join(__dirname, 'out');
fs.mkdirSync(SHOTS, { recursive: true });
const URL0 = 'https://ear.test/';

function wrap() {
  const file = path.join(ROOT, 'dist', 'artifact', 'index.html');
  if (!fs.existsSync(file)) throw new Error('먼저 node build.js');
  const body = fs.readFileSync(file, 'utf8');
  return '<!doctype html><html><head><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}body{margin:0}[hidden]:not([hidden=until-found i]){display:none!important}</style></head><body>' + body + '</body></html>';
}

// 가짜 기기 목소리: 말한 문장을 window.__speech 에 남기고 잠시 뒤 끝 신호
const SPEECH_MOCK = `(() => {
  const log = []; window.__speech = log;
  const voices = [
    { name: 'Samantha', lang: 'en-US', voiceURI: 'Samantha', localService: true, default: true },
    { name: 'Daniel', lang: 'en-GB', voiceURI: 'Daniel', localService: true, default: false },
    { name: 'Karen', lang: 'en-AU', voiceURI: 'Karen', localService: true, default: false },
    { name: 'Bubbles', lang: 'en-US', voiceURI: 'Bubbles', localService: true, default: false },
    { name: 'Yuna', lang: 'ko-KR', voiceURI: 'Yuna', localService: true, default: false },
  ];
  let speaking = false, cur = null, timer = 0;
  const synth = {
    get speaking() { return speaking; }, get pending() { return false; }, paused: false,
    getVoices: () => voices.slice(),
    speak(u) { speaking = true; cur = u; log.push({ text: u.text, rate: u.rate, voice: u.voice && u.voice.name, lang: u.lang });
      timer = setTimeout(() => { speaking = false; cur = null; u.onend && u.onend({}); }, window.__speechMs || 30); },
    cancel() { if (cur) { clearTimeout(timer); const u = cur; cur = null; speaking = false; u.onerror && u.onerror({ error: 'interrupted' }); } },
    pause() {}, resume() {}, onvoiceschanged: null, addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; this.rate = 1; this.voice = null; this.lang = ''; this.onend = null; this.onerror = null; };
})();`;

let failures = 0;
function ok(cond, msg) { if (cond) console.log('  ok  ' + msg); else { failures++; console.log('  FAIL ' + msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), `${msg} (${JSON.stringify(a)}${JSON.stringify(a) === JSON.stringify(b) ? '' : ' != ' + JSON.stringify(b)})`); }

async function open(opts = {}) {
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, args: opts.args || [] });
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 390, height: 844 }, colorScheme: opts.dark ? 'dark' : 'light', deviceScaleFactor: opts.dsf || 1, hasTouch: !!opts.touch, isMobile: !!opts.mobile, acceptDownloads: true });
  await routeFonts(ctx);
  const html = wrap();
  await ctx.route('https://ear.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
  await ctx.addInitScript(SPEECH_MOCK);
  if (opts.init) await ctx.addInitScript(opts.init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.goto(URL0);
  await page.waitForSelector('.go');
  return { browser, ctx, page, errors };
}
const speech = page => page.evaluate(() => window.__speech.slice());
const lastSpoken = async page => { const s = await speech(page); return s.length ? s[s.length - 1].text : null; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function shot(page, name) { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); }
function done() { console.log(failures ? `\n${failures} FAILED` : '\nALL OK'); process.exitCode = failures ? 1 : 0; }

module.exports = { open, ok, eq, speech, lastSpoken, sleep, shot, done, ROOT, SHOTS, SPEECH_MOCK };
