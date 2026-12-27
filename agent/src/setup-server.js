'use strict';
// 설정 화면: 이 PC 안(127.0.0.1)에서만 열리는 웹 페이지. 매번 새 토큰이 있어야 쓸 수 있다.
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const config = require('./config');
const secrets = require('./secrets');
const claude = require('./claude');
const browser = require('./tools/browser');
const mail = require('./tools/mail');
const calendar = require('./tools/calendar');
const race = require('./tools/race');
const training = require('./tools/training');
const daangn = require('./tools/daangn');
const price = require('./tools/price');
const shop = require('./tools/shop');
const phone = require('./tools/phone');
const equimetre = require('./tools/equimetre');
const knicks = require('./tools/knicks');
const kraLogin = require('./tools/kra-login');
const conformation = require('./tools/conformation');
const battery = require('./tools/battery');
const bets = require('./tools/bets');
const autostart = require('./autostart');
const { testToken } = require('./bot');
const { activity, VERSION, APP_ID, log, note, writeJson, dataPath, dataDir } = require('./core');
const diag = require('./diag');
const PAGE = require('./setup-page');

// 설정 화면 ⑫(전화 대행) 값 확인 → config.phone 에 넣을 조각. 전화 칸이 하나도 없으면 null. 잘못된 값이면 이유와 함께 throw
const PHONE_KEYS = ['phoneProvider', 'phoneNumber', 'twilioSid', 'sipAddress', 'sipUser', 'sipTransport', 'phoneCallback', 'bookingName', 'voiceId', 'phoneLlm', 'phoneMaxMinutes', 'phoneDailyMax', 'phoneHourFrom', 'phoneHourTo'];
function phonePatch(b) {
  if (!PHONE_KEYS.some(k => k in b)) return null;
  const cur = config.get().phone;
  const out = {};
  const s = k => (typeof b[k] === 'string' ? b[k].trim() : null);
  if (s('phoneProvider') !== null) { if (!['twilio', 'sip'].includes(s('phoneProvider'))) throw new Error('전화 방식은 Twilio 또는 SIP 중 하나입니다.'); out.provider = s('phoneProvider'); }
  if (s('phoneNumber') !== null) out.number = phone.normalizeOwn(s('phoneNumber'));
  if (s('twilioSid') !== null) { if (s('twilioSid') && !/^AC[0-9a-zA-Z]{8,64}$/.test(s('twilioSid'))) throw new Error('Twilio Account SID 는 AC 로 시작합니다(Twilio 콘솔 첫 화면의 Account Info).'); out.twilioSid = s('twilioSid'); }
  if (s('sipAddress') !== null) { const v = s('sipAddress').replace(/^sips?:/i, ''); if (v && !/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(v)) throw new Error('SIP 서버 주소는 sip.example.com 또는 sip.example.com:5060 꼴로 넣어 주세요.'); out.sipAddress = v; }
  if (s('sipUser') !== null) { if (/\s/.test(s('sipUser')) || s('sipUser').length > 64) throw new Error('SIP 아이디에 띄어쓰기를 넣을 수 없습니다.'); out.sipUser = s('sipUser'); }
  if (s('sipTransport') !== null) { if (!['auto', 'udp', 'tcp', 'tls'].includes(s('sipTransport'))) throw new Error('SIP 전송 방식이 맞지 않습니다.'); out.sipTransport = s('sipTransport'); }
  if (s('phoneCallback') !== null) out.callback = s('phoneCallback') ? phone.normalize(s('phoneCallback')).display : '';
  if (s('bookingName') !== null) out.bookingName = s('bookingName').slice(0, 20);
  if (s('voiceId') !== null) {
    if (s('voiceId') && !/^[A-Za-z0-9_-]{4,64}$/.test(s('voiceId'))) throw new Error('목소리 ID는 영문·숫자로 된 ID입니다(ElevenLabs 목소리의 ID 복사).');
    out.voiceId = s('voiceId');
    if (out.voiceId !== cur.voiceId) out.voiceName = '';
  }
  if (s('phoneLlm') !== null) { if (!phone.LLMS.includes(s('phoneLlm'))) throw new Error('통화 두뇌 모델이 맞지 않습니다.'); out.llm = s('phoneLlm'); }
  const n = (k, lo, hi, what) => { if (b[k] == null || b[k] === '') return null; const v = Math.round(+b[k]); if (!(v >= lo && v <= hi)) throw new Error(`${what}는 ${lo}~${hi} 사이로 넣어 주세요.`); return v; };
  const mm = n('phoneMaxMinutes', 1, 10, '최대 통화 시간(분)'); if (mm != null) out.maxMinutes = mm;
  const dm = n('phoneDailyMax', 1, 50, '하루 최대 통화 수'); if (dm != null) out.dailyMax = dm;
  const hf = n('phoneHourFrom', 0, 23, '전화 거는 시작 시각'), ht = n('phoneHourTo', 1, 24, '전화 거는 끝 시각');
  if (hf != null || ht != null) {
    const [a0, b0] = phone.hoursOf(cur);
    const a = hf != null ? hf : a0, z = ht != null ? ht : b0;
    if (z <= a) throw new Error('전화 거는 끝 시각은 시작 시각보다 늦어야 합니다.');
    out.hours = `${a}-${z}`;
  }
  return out;
}

function create({ bot, onQuit }) {
  const token = crypto.randomBytes(24).toString('hex');
  let port = 0;
  let oauth = null;

  const okHost = h => h === `127.0.0.1:${port}` || h === `localhost:${port}`;
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const page = (res, html) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" }); res.end(html); };
  const body = async (req, max = 1e6) => { let s = ''; for await (const c of req) { s += c; if (s.length > max) throw new Error('too big'); } return s ? JSON.parse(s) : {}; };
  const redirectUri = () => `http://127.0.0.1:${port}/oauth/google`;

  function state() {
    const c = config.get();
    const s = secrets.summary();
    const acc = mail.accounts();
    return {
      version: VERSION, model: c.model, dailyBudgetUsd: c.dailyBudgetUsd, todayUsd: claude.todayUsd(), monthUsd: claude.monthUsd(),
      ownerName: c.ownerName, keys: { anthropic: s.anthropicKey || '', telegram: s.telegramToken || '', gmail: s.gmailAppPassword || '', naver: s.naverAppPassword || '', googleSecret: s.googleClientSecret || '', elevenlabs: s.elevenlabsKey || '', twilio: s.twilioToken || '', sip: s.sipPassword || '', dataGo: s.dataGoKey || '', kra: s.kraPassword ? '●●●●' : '' },
      kraLogin: kraLogin.status(),
      phone: phone.status(),
      telegram: { status: bot.status, bot: bot.me ? bot.me.username : '', owner: c.telegram.ownerChatId ? (c.telegram.ownerName || '연결됨') : '', pairCode: c.telegram.pairUntil > Date.now() ? c.telegram.pairCode : '' },
      gmail: { address: c.gmail.address, ready: !!acc.gmail }, naver: { id: c.naver.id, ready: !!acc.naver },
      naverCal: { enabled: c.naverCal.enabled }, googleCal: { clientId: c.googleCal.clientId, connected: c.googleCal.connected, redirect: redirectUri() },
      browser: { ...browser.status(), path: c.browser.path }, autostart: autostart.status(), exe: process.execPath,
      agent: bot.agent.status(), activity: activity.slice(-40).reverse(),
      models: { all: race.allModels().map(m => ({ name: m.name, size: m.size, mtime: m.mtime })), active: race.models().map(m => m.name) },
      trn: training.status(),
      bets: bets.status(),
      equimetre: equimetre.status(),
      conformation: conformation.status(),
      battery: battery.status(),
      daangn: { regionUrl: (c.daangn || {}).regionUrl || '', intervalHours: (c.daangn || {}).intervalHours || 3, watches: daangn.loadW().map(w => ({ id: w.id, query: w.query, min_price: w.min_price, max_price: w.max_price, last: w.last })) },
      price: { intervalHours: (c.price || {}).intervalHours || 6, watches: price.load().map(w => ({ id: w.id, label: w.label, url: w.url, price: w.price, low: w.low, target: w.target, last: w.last })) },
      owned: shop.ownedAll().map(x => ({ id: x.id, name: x.name, brand: x.brand, category: x.category })),
      health: { config: config.loadInfo(), secrets: secrets.loadInfo(), dataDir: dataDir(), files: diag.files(), log: diag.startLog() },
    };
  }

  async function api(req, res, url) {
    const p = url.pathname;
    if (req.method === 'GET' && p === '/api/state') return json(res, 200, state());
    if (req.method !== 'POST') return json(res, 404, { error: 'not found' });
    const b = await body(req, p === '/api/models/add' || p === '/api/knicks/add' || p === '/api/conformation/add' ? 60e6 : 1e6);
    switch (p) {
      case '/api/save': {
        const sec = {};
        const pick = (k, v) => { if (typeof v === 'string' && v.trim()) sec[k] = v.trim(); };
        pick('anthropicKey', b.anthropicKey); pick('telegramToken', b.telegramToken); pick('gmailAppPassword', b.gmailAppPassword);
        pick('naverAppPassword', b.naverAppPassword); pick('googleClientSecret', b.googleClientSecret);
        pick('elevenlabsKey', b.elevenlabsKey); pick('twilioToken', b.twilioToken); pick('sipPassword', b.sipPassword); pick('dataGoKey', b.dataGoKey); pick('kraPassword', b.kraPassword);
        for (const k of b.clear || []) if (['anthropicKey', 'telegramToken', 'gmailAppPassword', 'naverAppPassword', 'googleClientSecret', 'googleRefreshToken', 'elevenlabsKey', 'twilioToken', 'sipPassword', 'dataGoKey', 'kraPassword'].includes(k)) sec[k] = null;
        const tokenChanged = 'telegramToken' in sec;
        // 전화 설정은 저장 전에 모두 확인한다(잘못된 값이면 아무것도 바꾸지 않음)
        let ph = null;
        try { ph = phonePatch(b); } catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
        // 이퀴미터 기준(⑬): eq_ 로 시작하는 칸. 값을 먼저 모두 확인한다
        const eqSet = Object.fromEntries(Object.entries(b).filter(([k]) => k.startsWith('eq_') && Object.prototype.hasOwnProperty.call(equimetre.CRIT, k.slice(3))).map(([k, v]) => [k.slice(3), v]));
        if (Object.keys(eqSet).length) { try { equimetre.cleanCrit(eqSet); } catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); } }
        try { await secrets.set(sec); } catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
        const patch = {};
        if (ph) {
          const cur = config.get().phone;
          const changed = Object.keys(ph).some(k => ph[k] !== cur[k]) || ['twilioToken', 'sipPassword', 'elevenlabsKey'].some(k => k in sec);
          patch.phone = changed ? { ...ph, agentVersion: 0 } : ph;   // 바뀌면 다음 통화 때 에이전트를 다시 맞춘다
        }
        if (typeof b.model === 'string' && /^claude-[\w.-]+$/.test(b.model)) patch.model = b.model;
        if (b.dailyBudgetUsd != null) { const v = +b.dailyBudgetUsd; if (v > 0 && v <= 100) patch.dailyBudgetUsd = v; }
        if (typeof b.ownerName === 'string') patch.ownerName = b.ownerName.trim().slice(0, 30);
        if (typeof b.gmailAddress === 'string') patch.gmail = { address: b.gmailAddress.trim() };
        if (typeof b.naverId === 'string') patch.naver = { id: b.naverId.trim().replace(/@naver\.com$/i, '') };
        if (typeof b.naverCal === 'boolean') patch.naverCal = { enabled: b.naverCal };
        if (typeof b.googleClientId === 'string') patch.googleCal = { clientId: b.googleClientId.trim() };
        if (typeof b.browserPath === 'string') patch.browser = { path: b.browserPath.trim() };
        if (typeof b.confFolder === 'string') {
          const v = b.confFolder.trim().replace(/^"|"$/g, '');
          if (v && !(fs.existsSync(v) && fs.statSync(v).isDirectory())) return json(res, 200, { ok: false, message: `그 폴더가 없습니다: ${v}`, state: state() });
          patch.conformation = { ...(patch.conformation || {}), folder: v };
        }
        if (typeof b.confModel === 'string' && /^claude-[\w.-]+$/.test(b.confModel)) patch.conformation = { ...(patch.conformation || {}), complexModel: b.confModel };
        if (typeof b.batteryNight === 'boolean' || b.batteryAt) {
          try { battery.setNight({ on: typeof b.batteryNight === 'boolean' ? b.batteryNight : undefined, at: b.batteryAt }); } catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
        }
        if ('betTarget' in b || 'betUnits' in b || 'betWon' in b) {
          try { bets.set({ target: b.betTarget, units: b.betUnits, won: b.betWon }); } catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
        }
        if (typeof b.kraId === 'string') patch.kra = { id: b.kraId.trim().slice(0, 50) };
        if (b.clear && b.clear.includes('googleRefreshToken')) patch.googleCal = { ...(patch.googleCal || {}), connected: false };
        if (typeof b.daangnRegionUrl === 'string') {
          const v = b.daangnRegionUrl.trim();
          if (v) { try { const u = new URL(v); if (!/(^|\.)daangn\.com$/i.test(u.hostname)) throw 0; } catch { return json(res, 200, { ok: false, message: '당근 주소는 daangn.com 주소여야 합니다.', state: state() }); } }
          patch.daangn = { ...(patch.daangn || {}), regionUrl: v };
        }
        if (b.priceInterval != null) { const h = Math.round(+b.priceInterval); if (h >= 3 && h <= 48) patch.price = { intervalHours: h }; }
        if (b.daangnInterval != null) { const h = Math.round(+b.daangnInterval); if (h >= 1 && h <= 24) patch.daangn = { ...(patch.daangn || {}), intervalHours: h }; }
        config.update(patch);
        if (Object.keys(eqSet).length) equimetre.saveCrit(eqSet);
        if ('kraId' in b || 'kraPassword' in b || (b.clear || []).includes('kraPassword')) kraLogin.reset();   // 다시 저장하면 자동 로그인을 한 번 더 시도
        if (tokenChanged) { config.update({ telegram: { ownerChatId: null, ownerName: '', offset: 0 } }); await bot.start(); }
        note('설정', '저장');
        return json(res, 200, { ok: true, state: state() });
      }
      case '/api/reload': {
        // 저장 파일을 다시 읽는다(잠겨 있었거나 보안 프로그램이 잠깐 막았던 경우)
        config.load();
        await secrets.load();
        if (secrets.get('telegramToken')) await bot.start().catch(e => log('봇 다시 시작 실패', e.message));
        note('설정', '저장 파일 다시 읽음');
        return json(res, 200, { ok: true, state: state() });
      }
      case '/api/test': {
        let r;
        if (b.what === 'claude') r = secrets.get('anthropicKey') ? await claude.testKey(secrets.get('anthropicKey'), config.get().model) : { ok: false, message: '키를 먼저 저장해 주세요.' };
        else if (b.what === 'telegram') r = secrets.get('telegramToken') ? await testToken(secrets.get('telegramToken')) : { ok: false, message: '토큰을 먼저 저장해 주세요.' };
        else if (b.what === 'gmail' || b.what === 'naver') r = await mail.test(b.what);
        else if (b.what === 'naverCal') r = await calendar.test('naver');
        else if (b.what === 'googleCal') r = await calendar.test('google');
        else if (b.what === 'phone') r = await phone.test();
        else if (b.what === 'kra') r = await kraLogin.test();
        else if (b.what === 'battery') r = await battery.test().catch(e => ({ ok: false, message: e.message }));
        else if (b.what === 'conformation') r = await conformation.test().catch(e => ({ ok: false, message: e.message }));
        else r = { ok: false, message: '?' };
        return json(res, 200, r);
      }
      case '/api/phone/connect': { const r = await phone.connect(); return json(res, 200, { ...r, state: state() }); }
      case '/api/phone/testcall': {
        const ch = bot.channel();
        const r = phone.testCall({ send: t => ch.send(t), sendDocument: (bf, n, c) => ch.sendDocument(bf, n, c).catch(() => {}) });
        return json(res, 200, { ...r, state: state() });
      }
      case '/api/phone/noai/remove': phone.noAiRemove(String(b.to || '')); return json(res, 200, { ok: true, state: state() });
      case '/api/pair': {
        if (!bot.tg) await bot.start();
        if (!bot.tg) return json(res, 200, { ok: false, message: '텔레그램 봇 토큰을 먼저 저장해 주세요.' });
        const code = config.newPairCode();
        return json(res, 200, { ok: true, code, bot: bot.me && bot.me.username });
      }
      case '/api/unpair': config.update({ telegram: { ownerChatId: null, ownerName: '' } }); return json(res, 200, { ok: true });
      case '/api/google/start': {
        if (!config.get().googleCal.clientId || !secrets.get('googleClientSecret')) return json(res, 200, { ok: false, message: '클라이언트 ID와 보안 비밀번호를 먼저 저장해 주세요.' });
        oauth = { ...calendar.oauthStart(redirectUri()), until: Date.now() + 10 * 60e3 };
        return json(res, 200, { ok: true, url: oauth.url });
      }
      case '/api/browser': {
        try { await browser.openForLogin(); return json(res, 200, { ok: true }); }
        catch (e) { return json(res, 200, { ok: false, message: e.message }); }
      }
      case '/api/autostart': {
        try { await autostart.set(!!b.on); return json(res, 200, { ok: true, state: state() }); }
        catch (e) { return json(res, 200, { ok: false, message: e.message }); }
      }
      case '/api/models/add': {
        try {
          const saved = [];
          for (const f of [].concat(b.files || [])) saved.push(race.saveModel(f.name, Buffer.from(String(f.data || ''), 'base64')));
          return json(res, 200, { ok: true, saved, state: state() });
        } catch (e) { return json(res, 200, { ok: false, message: e.message }); }
      }
      case '/api/knicks/add': {
        try {
          const buf = Buffer.from(String(b.data || ''), 'base64');
          if (!buf.length) throw new Error('파일이 비어 있습니다');
          const t = knicks.load(buf, String(b.name || 'knicks.xlsx'));
          return json(res, 200, { ok: true, message: knicks.loadText(t), state: state() });
        } catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
      }
      case '/api/battery/card':
        if (!bot.tg || !bot.owner()) return json(res, 200, { ok: false, message: '텔레그램을 먼저 연결해 주세요(②).' });
        await bot.batteryCard({ ready: !!b.ready });
        return json(res, 200, { ok: true, message: '텔레그램으로 보냈습니다. 휴대폰에서 단추를 눌러 보세요.' });
      case '/api/conformation/add': {
        // 평가 프로그램(HTML) 또는 자료 묶음(JSON)
        try {
          const out = [];
          for (const f of [].concat(b.files || [])) {
            const buf = Buffer.from(String(f.data || ''), 'base64');
            if (conformation.isData(buf)) { const r = conformation.importData(buf); out.push(`자료 ${r.n}건을 넣었습니다 — ${conformation.dataText()}`); }
            else out.push(conformation.programText(conformation.saveProgram(buf)));
          }
          if (!out.length) throw new Error('파일을 고르세요');
          return json(res, 200, { ok: true, message: out.join('\n'), state: state() });
        } catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
      }
      case '/api/models/remove': race.removeModel(b.name); return json(res, 200, { ok: true, state: state() });
      case '/api/race/trncheck': {
        // 조교 자료 확인: 공공데이터 일별 조교로 예상기 조교표를 다시 계산해 맞춰 본다(처음에는 두세 달치를 받아 몇 분 걸림)
        try { const r = await training.check(race.models()); return json(res, 200, { ok: !!r.pass, message: r.text, state: state() }); }
        catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
      }
      case '/api/race/oddscheck': {
        // 배당 자료 확인: 지난 경주일 1경주의 승식별 배당을 받아 본다
        try { return json(res, 200, { ...(await bets.checkOdds()), state: state() }); }
        catch (e) { return json(res, 200, { ok: false, message: e.message, state: state() }); }
      }
      case '/api/owned/remove': try { shop.ownedRemove({ name: String(b.id || '') }); } catch {} return json(res, 200, { ok: true, state: state() });
      case '/api/price/remove': try { price.watchRemove({ id: String(b.id || '') }); } catch {} return json(res, 200, { ok: true, state: state() });
      case '/api/daangn/remove': try { daangn.watchRemove({ id: String(b.id || '') }); } catch {} return json(res, 200, { ok: true, state: state() });
      case '/api/quit': json(res, 200, { ok: true }); setTimeout(onQuit, 300); return;
      default: return json(res, 404, { error: 'not found' });
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (!okHost(req.headers.host || '')) { res.writeHead(403); return res.end(); }
      const url = new URL(req.url, `http://127.0.0.1:${port}`);
      if (url.pathname === '/ping') return json(res, 200, { app: APP_ID, version: VERSION, pid: process.pid });
      if (url.pathname === '/oauth/google') {
        const st = url.searchParams.get('state'), code = url.searchParams.get('code');
        if (!oauth || st !== oauth.state || Date.now() > oauth.until) return page(res, PAGE.message('구글 연결 실패', '요청이 오래되었거나 맞지 않습니다. 설정 화면에서 다시 눌러 주세요.'));
        const o = oauth; oauth = null;
        if (!code) return page(res, PAGE.message('구글 연결 취소', url.searchParams.get('error') || '허용하지 않았습니다.'));
        try { await calendar.oauthFinish(code, redirectUri(), o.verifier); note('설정', '구글 캘린더 연결'); return page(res, PAGE.message('구글 캘린더 연결됨', '이 창을 닫고 설정 화면으로 돌아가세요.')); }
        catch (e) { return page(res, PAGE.message('구글 연결 실패', e.message)); }
      }
      if (url.pathname === '/' && req.method === 'GET') {
        if (url.searchParams.get('t') !== token) return page(res, PAGE.message('길잡이 비서', '설정 화면은 프로그램(길잡이비서.exe)을 다시 실행하면 열립니다.'));
        return page(res, PAGE.html(token));
      }
      if (url.pathname.startsWith('/api/')) {
        if (req.headers['x-token'] !== token) return json(res, 403, { error: 'token' });
        return await api(req, res, url);
      }
      res.writeHead(404); res.end();
    } catch (e) {
      log('설정 화면 오류', e);
      if (!res.headersSent) json(res, 500, { error: e.message });
    }
  });

  return {
    token,
    get port() { return port; },
    url: () => `http://127.0.0.1:${port}/?t=${token}`,
    listen: p => new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(p, '127.0.0.1', () => {
        port = server.address().port;
        writeJson(dataPath('session.json'), { port, token, pid: process.pid, version: VERSION });
        resolve(port);
      });
    }),
    close: () => new Promise(r => { server.closeAllConnections && server.closeAllConnections(); server.close(r); }),
    state,
  };
}

module.exports = { create };
