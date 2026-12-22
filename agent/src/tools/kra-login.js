'use strict';
// 말혈통정보(studbook.kra.co.kr) 자동 로그인 — 설정 ⑬에 저장한 한국마사회(KRA) 회원 아이디·비밀번호로 로그인한다.
// · 비서용 크롬이 말혈통정보를 열다가 한국마사회 회원 로그인 화면(https://www.kra.co.kr/memb/login.do)으로
//   넘겨졌을 때, 그 화면에서만 넣는다(다른 주소·http 화면에는 넣지 않음).
// · 말혈통정보와 로그인 화면 사이에는 통합 로그인 화면(ssodmz.kra.co.kr, 자바스크립트로 저절로 넘어감)을 거친다(2026-12-22 확인).
//   그 중간 주소를 보고 ‘로그인됨’이나 ‘모르는 화면’으로 잘못 알지 않게, 말혈통정보 화면이나 로그인 화면에 닿을 때까지 기다린다.
// · 아이디·비밀번호는 Claude(AI)에게 보내지 않고(도구로 내보내지 않음), 기록·대화·오류 메시지에도 남기지 않는다.
//   값은 페이지 스크립트 글에 넣지 않고 함수 인자로 칸 값을 바꾼다(키 입력은 쓰지 않음 — 크롬에 저장된 비밀번호와 겹침).
//   비밀번호는 secrets.dat(DPAPI)에만 둔다.
// · 로그인이 되지 않으면 같은 아이디·비밀번호로는 다시 시도하지 않는다(계정 잠김 방지) — 설정에서 다시 저장하면 한 번 더.
// · 보안 문자(자동입력 방지)가 보이면 시도하지 않는다.
const crypto = require('crypto');
const config = require('../config');
const secrets = require('../secrets');
const browser = require('./browser');
const { note, clip, sleep } = require('../core');

const EP = () => config.get().endpoints || {};
const LOGIN = () => String(EP().kraLogin || 'https://www.kra.co.kr/memb/login.do');
const STUDBOOK = () => String(EP().studbook || 'https://studbook.kra.co.kr').replace(/\/$/, '');
const GAP = () => +(EP().kraLoginGapMs ?? 60000);     // 로그인하고 이만큼 안에 또 로그인 화면이 나오면 다시 하지 않음(되풀이 방지)
const LAND = () => +(EP().kraLandMs ?? 15000);        // 통합 로그인 화면을 거쳐 말혈통정보나 로그인 화면에 닿기를 기다리는 시간
const WAIT = () => +(EP().kraLoginWaitMs ?? 20000);   // 로그인 단추를 누르고 말혈통정보로 돌아오기를 기다리는 시간

const SETUP_HINT = '설정 화면 ⑬(이퀴미터 조교 분석)에 한국마사회 회원 아이디·비밀번호를 저장해 두면 비서가 자동으로 로그인합니다';
const RETRY_HINT = '같은 아이디·비밀번호로는 다시 시도하지 않습니다(계정 잠김 방지). 비서용 크롬에서 직접 로그인하거나, 설정 ⑬에서 아이디·비밀번호를 확인해 다시 저장하면 한 번 더 시도합니다';

const hostOf = u => { try { return new URL(u).host; } catch { return ''; } };
// 말혈통정보가 로그인 화면으로 넘긴 주소인지
const needsLogin = u => /\/memb\/login|login\.do|login_?proc|\/sso\//i.test(String(u || ''));
const where = u => (/^https?:/.test(String(u || '')) ? hostOf(u) : '') || '연결 오류';   // 주인에게 보일 화면 이름
const pathOf = u => { try { return new URL(u).pathname; } catch { return ''; } };
const LOGINISH = /\/memb\/login|login\.do|login_?proc|\/sso\//i;
// 말혈통정보 화면이 열려 있는지 / 넘겨지기가 끝났는지(말혈통정보 화면이거나 로그인 화면)
const inside = u => !!hostOf(u) && hostOf(u) === hostOf(STUDBOOK()) && !LOGINISH.test(pathOf(u));
const landed = u => inside(u) || /\/memb\/login|login\.do$/i.test(pathOf(u));
// 지금 주소에서 저절로 넘겨지는 것이 끝날 때까지 기다린 주소. 첫 방문에는 쿠키만 심고 곧바로 다시 여는 빈 화면이 먼저 오므로 글이 보일 때까지 본다
async function arrive(at) {
  if (!landed(at)) at = await browser.landTrusted(landed, LAND());
  for (let i = 0; i < 20 && inside(at); i++) {
    const n = await browser.evalTrusted('(document.body ? document.body.innerText : "").trim().length').catch(() => 0);
    if (n > 0) break;
    await sleep(250);
    at = await browser.currentUrl().catch(() => at);
    if (!landed(at)) at = await browser.landTrusted(landed, LAND());
  }
  return at;
}
// 아이디·비밀번호를 넣어도 되는 화면: 설정한 한국마사회 로그인 화면과 프로토콜·주소·경로가 같을 때만
function isLoginPage(u) {
  try { const a = new URL(u), b = new URL(LOGIN()); return a.origin === b.origin && a.pathname === b.pathname; } catch { return false; }
}

function creds() {
  const id = String((config.get().kra || {}).id || '').trim();
  const pw = secrets.get('kraPassword');
  return id && pw ? { id, pw } : null;
}
// 실패한 아이디·비밀번호를 알아보는 지문 — 이 프로그램이 켜져 있는 동안 메모리에만
const fp = c => crypto.createHash('sha256').update(`${c.id}\n${c.pw}`).digest('hex');
// 혹시라도 사이트 글·오류에 아이디·비밀번호가 섞여 나오면 가린다
function scrub(s, c) {
  let t = String(s || '');
  for (const v of [c.pw, c.id]) if (v && v.length >= 3) t = t.split(v).join('***');
  return t;
}

let failed = { fp: '', why: '' };
let lastOk = 0;

// 로그인 화면 살피기: 아이디·비밀번호 칸에 표시(data-gn-login)를 달고, 보안 문자·로그인 단추가 있는지 본다(값은 읽지 않음)
const LOOK = `(() => {
  const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  document.querySelectorAll('[data-gn-login]').forEach(e => e.removeAttribute('data-gn-login'));
  let pw = document.getElementById('fe_loginPwd');
  if (!pw || pw.type !== 'password' || !vis(pw)) { const ps = [...document.querySelectorAll('input[type=password]')].filter(vis); pw = ps.length === 1 ? ps[0] : null; }
  let id = document.getElementById('fe_loginId');
  if (!id || !vis(id)) id = pw ? [...document.querySelectorAll('input')].filter(e => vis(e) && /^(text|email|tel)?$/i.test(e.getAttribute('type') || '') && (e.compareDocumentPosition(pw) & Node.DOCUMENT_POSITION_FOLLOWING)).pop() || null : null;
  const captcha = !!document.querySelector('[id*=captcha i],[name*=captcha i],[class*=captcha i],img[src*=captcha i],iframe[src*=recaptcha],iframe[src*=hcaptcha],.g-recaptcha,.h-captcha,[data-sitekey]')
    || /자동\\s*입력\\s*방지|보안\\s*문자/.test(document.body ? document.body.innerText : '');
  if (id) id.setAttribute('data-gn-login', 'id');
  if (pw) pw.setAttribute('data-gn-login', 'pw');
  const btn = !!document.querySelector('button[onclick*="fnLogin"],a[onclick*="fnLogin"],input[onclick*="fnLogin"]') || typeof window.fnLogin === 'function';
  const af = e => { try { return !!e && (e.matches(':autofill') || e.matches(':-webkit-autofill')); } catch (x) { try { return !!e && e.matches(':-webkit-autofill'); } catch (y) { return false; } } };
  return { id: !!id, pw: !!pw, captcha, btn, autofill: af(id) || af(pw) };
})()`;
// 넣은 글자 수만 확인(값은 읽지 않음)
const LENS = `(() => { const n = k => { const e = document.querySelector('[data-gn-login=' + k + ']'); return e ? String(e.value).length : -1; }; return n('id') + ',' + n('pw'); })()`;
const CLICK = `(() => {
  const b = document.querySelector('button[onclick*="fnLogin"],a[onclick*="fnLogin"],input[onclick*="fnLogin"]');
  if (b) { b.click(); return 'button'; }
  if (typeof window.fnLogin === 'function') { window.fnLogin(); return 'fn'; }
  return '';
})()`;
// 실패하면 칸을 비운다(아이디가 화면에 남아 다른 일에 보이지 않게)
const CLEAR = `(() => { document.querySelectorAll('[data-gn-login],#fe_loginId,#fe_loginPwd,#loginId,#loginPwd').forEach(e => { try { e.value = ''; } catch {} e.removeAttribute('data-gn-login'); }); return true; })()`;
const clear = () => browser.evalTrusted(CLEAR).catch(() => {});

// 칸 하나의 상태(글자 수는 알리지 않음)
const fieldState = (got, want) => (got === want ? '맞음' : got < 0 ? '칸이 사라짐' : got === 0 ? '비어 있음' : got > want ? '더 길게 들어감' : '덜 들어감');

// 아이디·비밀번호 넣기: 화면을 살피고 넣은 뒤 글자 수로 확인. 화면이 늦게 다시 그려지는 경우를 생각해 두 번까지
async function fill(c) {
  let look = null, state = '';
  for (let round = 0; round < 2; round++) {
    if (round) await sleep(800);
    look = await browser.evalTrusted(LOOK);
    if (look.captcha) return { why: '로그인 화면에 보안 문자(자동입력 방지)가 있어 자동 로그인을 하지 않았습니다 — 비서용 크롬에서 직접 로그인해 주세요' };
    if (!look.id || !look.pw || !look.btn) { state = 'none'; continue; }
    await browser.fillTrusted('[data-gn-login=id]', c.id);
    await browser.fillTrusted('[data-gn-login=pw]', c.pw);
    const [li, lp] = String(await browser.evalTrusted(LENS)).split(',').map(Number);
    if (li === c.id.length && lp === c.pw.length) return { ok: true };
    state = `아이디 칸: ${fieldState(li, c.id.length)} · 비밀번호 칸: ${fieldState(lp, c.pw.length)}`;
  }
  await clear();
  if (state === 'none') return { why: '로그인 화면에서 아이디·비밀번호 칸이나 로그인 단추를 찾지 못했습니다(사이트 화면이 바뀌었을 수 있음) — 비서용 크롬에서 직접 로그인해 주세요' };
  return { why: `아이디·비밀번호 칸에 제대로 들어가지 않아 로그인 단추를 누르지 않았습니다(${state}${look && look.autofill ? ' · 크롬에 저장된 로그인 정보가 칸에 채워져 있었음' : ''})` };
}

// 한 번 로그인해 보기 → { ok, url } 또는 { why, tried, stuck }(tried: 로그인 단추까지 눌렀는데 들어가지 못함)
async function attempt(c, target) {
  const f = await fill(c);
  if (!f.ok) return { why: f.why };
  const act = await browser.actTrusted(CLICK, inside, WAIT());
  if (act.ret === '') { await clear(); return { why: '로그인 단추를 누르지 못했습니다' }; }
  if (isLoginPage(act.url)) await clear();
  const now = await arrive(await browser.gotoTrusted(target));   // 원래 열려던 화면을 다시 열어 로그인됐는지 본다
  if (inside(now)) return { ok: true, url: now };
  const why = act.alert ? `로그인 화면 알림: “${act.alert}”`
    : isLoginPage(act.url) ? '로그인 단추를 눌렀지만 로그인 화면에서 넘어가지 않았습니다(아이디·비밀번호를 확인해 주세요)'
      : landed(now) ? '로그인한 뒤에도 말혈통정보가 다시 로그인을 요구했습니다' : `로그인한 뒤 확인 화면(${where(now)})에서 말혈통정보로 넘어가지 않았습니다`;
  // 로그인은 넘어갔는데 확인 화면에서 멈춘 것(사이트가 느림 등)은 비밀번호가 틀린 것이 아니므로 막아 두지 않는다
  const stuck = !landed(now) && !act.alert && !isLoginPage(act.url);
  return { tried: !stuck, stuck, why };
}

async function once(target, at) {
  // 저절로 넘겨지는 것이 끝난 주소로 본다(다른 일이 로그인하는 동안 기다렸으면 다시 연다). 통합 로그인이 살아 있으면 여기서 이미 들어가 있음
  at = await arrive(at == null ? await browser.gotoTrusted(target) : at);
  if (inside(at)) return { ok: true, url: at };
  const c = creds();
  if (!c) return { ok: false, none: true, why: SETUP_HINT };
  const f = fp(c);
  if (failed.fp === f) return { ok: false, why: `앞서 자동 로그인이 되지 않았습니다(${failed.why}). ${RETRY_HINT}` };
  if (!landed(at)) return { ok: false, why: `말혈통정보가 로그인 확인 화면(${where(at)})에서 넘어가지 않았습니다 — 잠시 뒤 다시 하거나 비서용 크롬에서 직접 열어 보세요` };
  if (!isLoginPage(at)) return { ok: false, why: `넘겨진 로그인 화면(${where(at)})이 한국마사회 회원 로그인 화면이 아니어서 자동 로그인을 하지 않았습니다 — 비서용 크롬에서 직접 로그인해 주세요` };
  if (Date.now() - lastOk < GAP()) return { ok: false, why: '조금 전에 로그인했는데 말혈통정보가 다시 로그인을 요구해, 되풀이하지 않으려고 이번에는 자동 로그인을 하지 않았습니다' };
  let r;
  try { r = await attempt(c, target); }
  catch (e) { await clear(); r = { tried: true, why: `자동 로그인 중 오류 — ${clip(e.message, 150)}` }; }
  r.why = scrub(r.why, c);
  if (r.ok) {
    lastOk = Date.now();
    failed = { fp: '', why: '' };
    note('로그인', '말혈통정보 자동 로그인');
    return { ok: true, url: r.url };
  }
  if (r.tried) failed = { fp: f, why: r.why };
  else if (r.stuck) lastOk = Date.now();   // 곧바로 되풀이하지만 않게
  note('로그인', `말혈통정보 자동 로그인 못 함 — ${r.why}`);
  return { ok: false, why: r.tried ? `자동 로그인이 되지 않았습니다(${r.why}). ${RETRY_HINT}` : r.why };
}

// target: 열려던 말혈통정보 주소, at: 지금 주소(로그인 화면으로 넘겨진 주소, 모르면 생략)
// → { ok: true, url }(target 이 로그인된 채 열려 있음) 또는 { ok: false, why, none }(none: 아이디·비밀번호를 저장하지 않음)
// 한 번에 하나씩만 한다.
let chain = Promise.resolve(), queued = 0;
function login(target, at = null) {
  const waited = queued > 0;
  queued++;
  const p = chain.then(() => once(target, waited ? null : at)).finally(() => { queued--; });
  chain = p.catch(() => {});
  return p;
}

// 비서(Claude)가 browser_open 으로 연 말혈통정보 주소가 로그인 화면으로 넘겨졌으면 저장된 정보로 로그인하고 그 주소를 다시 연다.
// 말혈통정보 주소가 아니거나 로그인이 필요 없었으면 null (아이디·비밀번호는 비서에게 보이지 않음)
async function forOpen(url) {
  if (hostOf(url) !== hostOf(STUDBOOK())) return null;
  const at = await browser.currentUrl();
  return inside(at) ? null : login(String(url), at);
}

// 설정 화면 ‘로그인 시험’: 로그인이 필요한 말혈통정보 화면(프로필)을 열어 보고, 로그인 화면이 나오면 한 번 로그인해 본다
async function test() {
  if (!creds()) return { ok: false, message: '아이디와 비밀번호를 먼저 저장해 주세요.' };
  const target = `${STUDBOOK()}/html/info/ind/s_hr_profile.jsp?mabun=0000001`;
  try {
    const at = await arrive(await browser.gotoTrusted(target));
    if (inside(at)) return { ok: true, message: '말혈통정보에 이미 로그인되어 있습니다. 로그인이 풀리면 비서가 저장된 아이디·비밀번호로 다시 로그인합니다.' };
    const r = await login(target, at);
    return r.ok ? { ok: true, message: '로그인했습니다. 앞으로 말혈통정보가 로그인을 요구하면 비서가 자동으로 로그인합니다.' } : { ok: false, message: r.why };
  } catch (e) { return { ok: false, message: `비서용 크롬으로 말혈통정보를 열지 못했습니다: ${e.message}` }; }
}

function status() {
  const c = creds(), blocked = !!(c && failed.fp === fp(c));
  return { id: String((config.get().kra || {}).id || ''), saved: !!c, blocked, why: blocked ? failed.why : '', lastOk };
}
// 설정에서 아이디·비밀번호를 다시 저장하면 한 번 더 시도할 수 있게
function reset() { failed = { fp: '', why: '' }; lastOk = 0; }

module.exports = { login, forOpen, test, status, reset, needsLogin, inside, landed, isLoginPage, SETUP_HINT };
