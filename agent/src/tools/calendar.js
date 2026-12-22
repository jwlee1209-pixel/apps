'use strict';
// 일정: 네이버 캘린더(CalDAV, 앱 비밀번호)·구글 캘린더(REST, OAuth). 시간은 한국 시간 기준.
const crypto = require('crypto');
const config = require('../config');
const secrets = require('../secrets');
const { parseTime, isDateOnly, kst, p2, WD, KST_MS, note, log, clip } = require('../core');

let approver = async () => false;
function setApprover(fn) { approver = fn; }

// ── iCalendar
const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsUnesc = s => String(s || '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
function fold(line) {
  const out = [];
  let cur = '', bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > 73) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join('\r\n');
}
const utcStamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const dateStamp = d => { const k = kst(d); return `${k.y}${p2(k.m)}${p2(k.d)}`; };
function buildIcs(ev) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gilnavi Agent//KO', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${ev.uid}`, `DTSTAMP:${utcStamp(new Date())}`];
  if (ev.allDay) lines.push(`DTSTART;VALUE=DATE:${dateStamp(ev.start)}`, `DTEND;VALUE=DATE:${dateStamp(ev.end)}`);
  else lines.push(`DTSTART:${utcStamp(ev.start)}`, `DTEND:${utcStamp(ev.end)}`);
  lines.push(`SUMMARY:${icsEsc(ev.title)}`);
  if (ev.location) lines.push(`LOCATION:${icsEsc(ev.location)}`);
  if (ev.memo) lines.push(`DESCRIPTION:${icsEsc(ev.memo)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
// 다른 시간대(TZID)의 벽시계 시각 → UTC
function zoned(y, m, d, h, mi, s, tz) {
  if (!tz || /seoul|korea/i.test(tz)) return new Date(Date.UTC(y, m - 1, d, h, mi, s) - KST_MS);
  try {
    const guess = Date.UTC(y, m - 1, d, h, mi, s);
    const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const parts = Object.fromEntries(f.formatToParts(new Date(guess)).map(x => [x.type, x.value]));
    const asTz = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    return new Date(guess - (asTz - guess));
  } catch { return new Date(Date.UTC(y, m - 1, d, h, mi, s) - KST_MS); }
}
function parseIcsDate(val, params) {
  const m = String(val).match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  if (!m[4]) return { date: zoned(+m[1], +m[2], +m[3], 0, 0, 0, 'Asia/Seoul'), allDay: true };
  if (m[7]) return { date: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])), allDay: false };
  return { date: zoned(+m[1], +m[2], +m[3], +m[4], +m[5], +m[6], params.TZID), allDay: false };
}
function parseIcs(text) {
  const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const events = [];
  let ev = null, depth = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = {}; depth = 0; continue; }
    if (!ev) continue;
    if (/^BEGIN:/.test(line)) { depth++; continue; }
    if (/^END:/.test(line) && depth > 0) { depth--; continue; }
    if (line === 'END:VEVENT') { events.push(ev); ev = null; continue; }
    if (depth) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...ps] = line.slice(0, i).split(';');
    const params = Object.fromEntries(ps.map(p => p.split('=')).map(([k, v]) => [k.toUpperCase(), (v || '').replace(/^"|"$/g, '')]));
    const val = line.slice(i + 1);
    switch (name.toUpperCase()) {
      case 'UID': ev.uid = val; break;
      case 'SUMMARY': ev.title = icsUnesc(val); break;
      case 'LOCATION': ev.location = icsUnesc(val); break;
      case 'DESCRIPTION': ev.memo = icsUnesc(val); break;
      case 'DTSTART': { const d = parseIcsDate(val, params); if (d) { ev.start = d.date; ev.allDay = d.allDay; } break; }
      case 'DTEND': { const d = parseIcsDate(val, params); if (d) ev.end = d.date; break; }
      case 'DURATION': ev.duration = val; break;
      case 'RRULE': ev.rrule = val; break;
      case 'RECURRENCE-ID': ev.recurrenceId = val; break;
      case 'STATUS': ev.status = val; break;
    }
  }
  for (const e of events) {
    if (!e.end && e.start) {
      const dm = String(e.duration || '').match(/P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?/);
      const add = dm ? ((+dm[1] || 0) * 86400 + (+dm[2] || 0) * 3600 + (+dm[3] || 0) * 60) * 1000 : (e.allDay ? 86400e3 : 3600e3);
      e.end = new Date(e.start.getTime() + (add || (e.allDay ? 86400e3 : 3600e3)));
    }
  }
  return events.filter(e => e.start);
}
// 반복 일정 펼치기(간단: FREQ·INTERVAL·COUNT·UNTIL·BYDAY)
const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
function expand(ev, from, to) {
  if (!ev.rrule) return ev.end > from && ev.start < to ? [ev] : [];
  const r = Object.fromEntries(ev.rrule.split(';').map(x => x.split('=')));
  const freq = r.FREQ, interval = Math.max(1, +r.INTERVAL || 1), count = +r.COUNT || 0;
  const until = r.UNTIL ? (parseIcsDate(r.UNTIL, {}) || {}).date : null;
  const byday = r.BYDAY ? r.BYDAY.split(',').map(x => DAYS[x.slice(-2)]).filter(x => x !== undefined) : null;
  const dur = ev.end - ev.start;
  const out = [];
  let n = 0;
  const startK = new Date(ev.start.getTime() + KST_MS);
  for (let i = 0; i < 3000; i++) {
    const c = new Date(startK);
    if (freq === 'DAILY') c.setUTCDate(c.getUTCDate() + i * interval);
    else if (freq === 'WEEKLY') c.setUTCDate(c.getUTCDate() + Math.floor(i / 7) * 7 * interval + (i % 7));
    else if (freq === 'MONTHLY') c.setUTCMonth(c.getUTCMonth() + i * interval);
    else if (freq === 'YEARLY') c.setUTCFullYear(c.getUTCFullYear() + i * interval);
    else break;
    if (freq === 'WEEKLY') {
      const want = byday && byday.length ? byday : [startK.getUTCDay()];
      if (!want.includes(c.getUTCDay())) continue;
    }
    const s = new Date(c.getTime() - KST_MS);
    if (s < ev.start) continue;
    if ((until && s > until) || (count && n >= count) || s >= to) break;
    n++;
    if (s.getTime() + dur > from.getTime()) out.push({ ...ev, start: s, end: new Date(s.getTime() + dur), recurring: true });
  }
  return out;
}

function fmtEvent(e) {
  const k = kst(e.start), ke = kst(new Date(e.end.getTime() - (e.allDay ? 1 : 0)));
  const day = `${k.m}/${k.d}(${WD[k.wd]})`;
  let when;
  if (e.allDay) when = `${day} 종일` + (ke.d !== k.d || ke.m !== k.m ? `~${ke.m}/${ke.d}(${WD[ke.wd]})` : '');
  else when = `${day} ${p2(k.h)}:${p2(k.mi)}~` + (ke.d !== k.d ? `${ke.m}/${ke.d} ` : '') + `${p2(ke.h)}:${p2(ke.mi)}`;
  return `${when} ${e.title || '(제목 없음)'}${e.location ? ' @' + e.location : ''}${e.recurring ? ' (반복)' : ''} — ${e.id}`;
}

// ── 네이버(CalDAV)
// 네이버는 표준 찾기(루트의 current-user-principal)에 답하지 않아 tsdav 기본 로그인이
// ‘cannot find principalUrl’ 로 실패한다. 네이버가 쓰는 사용자 주소 /principals/users/<아이디>/ 로 바로 가고,
// 안 되면 표준 찾기 → 그래도 안 되면 무엇을 시도했는지 우리말로 알려 준다.
const DAV_KO = [
  [/cannot find principalUrl/i, '사용자 주소를 찾지 못함'],
  [/cannot find homeUrl/i, '캘린더 모음 주소를 찾지 못함'],
  [/Calendar discovery failed/i, '캘린더 목록을 받지 못함'],
];
const davKo = m => { for (const [re, ko] of DAV_KO) if (re.test(m)) return ko; return m; };
let naverAccCache = null;   // { key, account } — 같은 아이디·서버면 다시 찾지 않는다

// 실패했을 때만: 주요 주소에 PROPFIND 를 대 보고 응답 코드와 들어 있는 항목을 적는다(비밀 값은 적지 않음)
async function davProbe(base, id, headers) {
  const body = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop><d:current-user-principal/><c:calendar-home-set/><d:resourcetype/></d:prop></d:propfind>';
  const out = [];
  for (const [label, url] of [['/', base + '/'], ['/.well-known/caldav', base + '/.well-known/caldav'], [`/principals/users/${id}/`, `${base}/principals/users/${encodeURIComponent(id)}/`]]) {
    try {
      const r = await fetch(url, { method: 'PROPFIND', redirect: 'manual', signal: AbortSignal.timeout(15000), headers: { ...headers, Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' }, body });
      const t = await r.text().catch(() => '');
      const has = [/current-user-principal>\s*<[^>]*href/i.test(t) && '사용자 주소', /calendar-home-set>\s*<[^>]*href/i.test(t) && '캘린더 모음', /<[^>]*:?calendar\s*\/>/i.test(t) && '캘린더'].filter(Boolean);
      out.push(`${label} → ${r.status}${r.headers.get('location') ? ' ' + r.headers.get('location') : ''}${has.length ? ' (' + has.join('·') + ')' : ''}`);
    } catch (e) { out.push(`${label} → 연결 실패(${(e.cause && e.cause.code) || e.name})`); }
  }
  return out;
}

// 응답 XML 에서 <…:태그><…:href>값</…:href> 을 너그럽게 찾는다(접두어·공백·따옴표가 서버마다 달라서)
function davHref(xml, tag) {
  const m = String(xml || '').match(new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>\\s*<(?:[\\w-]+:)?href\\b[^>]*>\\s*([^<\\s][^<]*?)\\s*<`, 'i'));
  return m ? m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'") : null;
}
async function davPropfind(url, headers, depth, props) {
  const body = `<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"><d:prop>${props}</d:prop></d:propfind>`;
  const r = await fetch(url, { method: 'PROPFIND', redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { ...headers, Depth: depth, 'Content-Type': 'application/xml; charset=utf-8' }, body });
  return { status: r.status, location: r.headers.get('location'), text: await r.text().catch(() => '') };
}
const credErr = url => Object.assign(new Error(`Invalid credentials: PROPFIND ${url} returned 401 Unauthorized`), { status: 401 });

// 사용자 주소(principal)와 캘린더 모음 주소(calendar-home-set)를 직접 찾는다.
// 1) 네이버가 쓰는 /principals/users/<아이디>/  2) 표준 찾기(.well-known → 루트의 current-user-principal)
async function naverAccount(base, id, credentials, headers) {
  const key = require('crypto').createHash('sha256').update(`${base}|${id}|${credentials.password}`).digest('hex');
  if (naverAccCache && naverAccCache.key === key) return naverAccCache.account;
  const tried = [];
  const homeOf = async (principalUrl, label) => {
    const r = await davPropfind(principalUrl, headers, '0', '<d:current-user-principal/><c:calendar-home-set/>');
    if (r.status === 401) throw credErr(principalUrl);
    if (r.status < 200 || r.status >= 300) { tried.push(`${label}: 응답 ${r.status}`); return null; }
    const home = davHref(r.text, 'calendar-home-set');
    if (!home) { tried.push(`${label}: 캘린더 모음 주소가 없음`); return null; }
    return new URL(home, principalUrl).href;
  };
  const found = async (principalUrl, label) => {
    const homeUrl = await homeOf(principalUrl, label);
    if (!homeUrl) return null;
    const account = { serverUrl: base, rootUrl: base + '/', principalUrl, homeUrl, accountType: 'caldav', credentials };
    naverAccCache = { key, account };
    return account;
  };
  // 1) 네이버 사용자 주소
  let acc = await found(`${base}/principals/users/${encodeURIComponent(id)}/`, '네이버 사용자 주소');
  if (acc) return acc;
  // 2) 표준 찾기
  const roots = [];
  try {
    const w = await davPropfind(base + '/.well-known/caldav', headers, '0', '<d:resourcetype/>');
    if (w.status === 401) throw credErr(base + '/.well-known/caldav');
    if (w.status >= 300 && w.status < 400 && w.location) roots.push(new URL(w.location, base + '/').href);
  } catch (e) { if (e.status === 401) throw e; }
  roots.push(base + '/');
  for (const root of [...new Set(roots)]) {
    let r;
    try { r = await davPropfind(root, headers, '0', '<d:current-user-principal/>'); } catch (e) { tried.push(`표준 찾기 ${new URL(root).pathname}: 연결 실패`); continue; }
    if (r.status === 401) throw credErr(root);
    const p = r.status >= 200 && r.status < 300 ? davHref(r.text, 'current-user-principal') : null;
    if (!p) { tried.push(`표준 찾기 ${new URL(root).pathname}: ${r.status >= 200 && r.status < 300 ? '사용자 주소가 없음' : '응답 ' + r.status}`); continue; }
    acc = await found(new URL(p, root).href, `표준 찾기 → ${new URL(p, root).pathname}`);
    if (acc) return acc;
  }
  const probe = await davProbe(base, id, headers);
  const err = new Error(['네이버 캘린더 주소를 찾지 못했습니다.', ...tried.map(t => '· ' + t), '서버 응답: ' + probe.join(' / ')].join('\n'));
  err.davTrace = true;
  throw err;
}

// 캘린더 모음 주소 아래의 캘린더들을 직접 읽는다: <response> 마다 href·이름·종류
async function davCalendars(homeUrl, headers) {
  const r = await davPropfind(homeUrl, headers, '1', '<d:displayname/><d:resourcetype/><c:supported-calendar-component-set/>');
  if (r.status === 401) throw credErr(homeUrl);
  if (r.status < 200 || r.status >= 300) throw new Error(`캘린더 모음 주소가 응답 ${r.status}`);
  const out = [];
  for (const blk of r.text.split(/<(?:[\w-]+:)?response\b[^>]*>/i).slice(1)) {
    const href = (blk.match(/<(?:[\w-]+:)?href\b[^>]*>\s*([^<]+?)\s*</i) || [])[1];
    const rt = (blk.match(/<(?:[\w-]+:)?resourcetype\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?resourcetype>/i) || [])[1] || '';
    if (!href || !/<(?:[\w-]+:)?calendar\b/i.test(rt)) continue;
    const name = (blk.match(/<(?:[\w-]+:)?displayname\b[^>]*>([^<]*)</i) || [])[1] || '';
    const comps = [...blk.matchAll(/<(?:[\w-]+:)?comp\b[^>]*name="([^"]+)"/gi)].map(m => m[1].toUpperCase());
    out.push({ url: new URL(href.replace(/&amp;/g, '&'), homeUrl).href, displayName: name.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'), components: comps.length ? comps : undefined, resourcetype: ['calendar'] });
  }
  if (!out.length) throw new Error('캘린더 모음 주소 아래에 캘린더가 없음');
  return out;
}

async function naverClient() {
  const c = config.get();
  const id = String(c.naver.id || '').replace(/@naver\.com$/i, '');
  const pw = secrets.get('naverAppPassword').replace(/\s+/g, '');
  if (!c.naverCal.enabled || !id || !pw) throw new Error('네이버 캘린더가 연결되어 있지 않습니다(설정 화면).');
  const { DAVClient, getBasicAuthHeaders } = require('tsdav');
  const base = String((c.endpoints || {}).naverCalDav || 'https://caldav.calendar.naver.com').replace(/\/+$/, '');
  const credentials = { username: id, password: pw };
  const client = new DAVClient({ serverUrl: base, credentials, authMethod: 'Basic', defaultAccountType: 'caldav' });
  client.authHeaders = getBasicAuthHeaders(credentials);
  client.account = await naverAccount(base, id, credentials, client.authHeaders);
  let all = [], firstErr = null;
  try { all = await client.fetchCalendars(); } catch (e) { firstErr = e; }
  // tsdav 가 응답을 못 알아들으면(서버마다 XML 모양이 달라서) 직접 읽는다
  if (!all.length) {
    try { all = await davCalendars(client.account.homeUrl, client.authHeaders); }
    catch (e) { naverAccCache = null; throw new Error(`네이버 캘린더 목록을 받지 못했습니다: ${davKo(String((firstErr || e).message || e))}`); }
  }
  const cals = all.filter(x => !x.components || x.components.includes('VEVENT'));
  if (!cals.length) throw new Error('네이버 캘린더 목록을 받지 못했습니다(일정 캘린더가 없음)');
  const want = c.naverCal.calendarUrl;
  const cal = cals.find(x => x.url === want) || cals.find(x => /내 ?캘린더|기본/.test(String(x.displayName || ''))) || cals[0];
  return { client, cal, cals };
}
async function naverList(from, to) {
  const { client, cals } = await naverClient();
  const out = [];
  for (const cal of cals) {
    let objs;
    const range = { start: from.toISOString(), end: to.toISOString() };
    try { objs = await client.fetchCalendarObjects({ calendar: cal, timeRange: range, expand: true, urlFilter: () => true }); }
    catch { objs = await client.fetchCalendarObjects({ calendar: cal, timeRange: range, urlFilter: () => true }); }
    for (const o of objs) {
      for (const e of parseIcs(o.data || '')) {
        for (const x of expand(e, from, to)) out.push({ ...x, id: 'naver:' + o.url, src: '네이버' + (cals.length > 1 && cal.displayName ? `·${cal.displayName}` : '') });
      }
    }
  }
  return out;
}
async function naverAdd(ev) {
  const { client, cal } = await naverClient();
  const uid = crypto.randomUUID() + '@gilnavi';
  const filename = uid.replace(/[^\w-]/g, '') + '.ics';
  const r = await client.createCalendarObject({ calendar: cal, filename, iCalString: buildIcs({ ...ev, uid }) });
  if (r && r.ok === false) throw new Error('네이버 캘린더에 넣지 못했습니다(HTTP ' + r.status + ')');
  return 'naver:' + new URL(filename, cal.url.endsWith('/') ? cal.url : cal.url + '/').href;
}
async function naverDelete(url) {
  const { client } = await naverClient();
  const r = await client.deleteCalendarObject({ calendarObject: { url } });
  if (r && r.ok === false && r.status !== 404) throw new Error('지우지 못했습니다(HTTP ' + r.status + ')');
}

// ── 구글(REST + OAuth)
const G = () => {
  const ep = config.get().endpoints || {};
  return { auth: ep.googleAuth || 'https://accounts.google.com/o/oauth2/v2/auth', token: ep.googleToken || 'https://oauth2.googleapis.com/token', api: ep.googleApi || 'https://www.googleapis.com/calendar/v3' };
};
const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
function oauthStart(redirectUri) {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const state = crypto.randomBytes(16).toString('hex');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const q = new URLSearchParams({ client_id: config.get().googleCal.clientId, redirect_uri: redirectUri, response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', state, code_challenge: challenge, code_challenge_method: 'S256' });
  return { url: `${G().auth}?${q}`, state, verifier };
}
async function oauthFinish(code, redirectUri, verifier) {
  const res = await fetch(G().token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: config.get().googleCal.clientId, client_secret: secrets.get('googleClientSecret'), redirect_uri: redirectUri, grant_type: 'authorization_code', code_verifier: verifier }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.refresh_token) throw new Error('구글 연결 실패: ' + (j.error_description || j.error || res.status));
  await secrets.set({ googleRefreshToken: j.refresh_token });
  access = { token: j.access_token, until: Date.now() + (j.expires_in || 3000) * 1000 - 60e3 };
  config.update({ googleCal: { connected: true } });
}
let access = null;
async function gToken() {
  if (access && access.until > Date.now()) return access.token;
  const rt = secrets.get('googleRefreshToken');
  if (!config.get().googleCal.clientId || !rt) throw new Error('구글 캘린더가 연결되어 있지 않습니다(설정 화면에서 ‘구글 계정 연결’).');
  const res = await fetch(G().token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.get().googleCal.clientId, client_secret: secrets.get('googleClientSecret'), refresh_token: rt, grant_type: 'refresh_token' }) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (j.error === 'invalid_grant') { config.update({ googleCal: { connected: false } }); throw new Error('구글 연결이 만료되었습니다. 설정 화면에서 ‘구글 계정 연결’을 다시 눌러 주세요.'); }
    throw new Error('구글 인증 오류: ' + (j.error_description || j.error || res.status));
  }
  access = { token: j.access_token, until: Date.now() + (j.expires_in || 3000) * 1000 - 60e3 };
  return access.token;
}
async function gFetch(path, opt = {}) {
  const res = await fetch(G().api + path, { ...opt, headers: { authorization: 'Bearer ' + (await gToken()), 'content-type': 'application/json', ...(opt.headers || {}) } });
  if (res.status === 204) return null;
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('구글 캘린더 오류: ' + ((j.error && j.error.message) || res.status));
  return j;
}
const gCal = () => encodeURIComponent(config.get().googleCal.calendarId || 'primary');
async function googleList(from, to) {
  const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '100' });
  const j = await gFetch(`/calendars/${gCal()}/events?${q}`);
  return (j.items || []).filter(x => x.status !== 'cancelled').map(x => {
    const allDay = !!(x.start && x.start.date);
    const start = allDay ? parseTime(x.start.date) : new Date(x.start.dateTime);
    const end = allDay ? parseTime(x.end.date) : new Date(x.end.dateTime);
    return { id: `google:${x.id}`, title: x.summary, location: x.location, memo: x.description, start, end, allDay, recurring: !!x.recurringEventId, src: '구글' };
  });
}
async function googleAdd(ev) {
  const d = x => { const k = kst(x); return `${k.y}-${p2(k.m)}-${p2(k.d)}`; };
  const body = { summary: ev.title, location: ev.location || undefined, description: ev.memo || undefined,
    start: ev.allDay ? { date: d(ev.start) } : { dateTime: ev.start.toISOString(), timeZone: 'Asia/Seoul' },
    end: ev.allDay ? { date: d(ev.end) } : { dateTime: ev.end.toISOString(), timeZone: 'Asia/Seoul' } };
  const j = await gFetch(`/calendars/${gCal()}/events`, { method: 'POST', body: JSON.stringify(body) });
  return 'google:' + j.id;
}
async function googleDelete(id) { await gFetch(`/calendars/${gCal()}/events/${encodeURIComponent(id)}`, { method: 'DELETE' }); }

// ── 도구
function which() {
  const c = config.get();
  return { naver: !!(c.naverCal.enabled && c.naver.id && secrets.get('naverAppPassword')), google: !!(c.googleCal.connected && secrets.get('googleRefreshToken')) };
}
function range(from, to) {
  const f = parseTime(from) || new Date(Date.now() - (Date.now() + KST_MS) % 86400e3);
  let t = parseTime(to);
  if (!t || (isDateOnly(to) && t <= f)) t = new Date((t || f).getTime() + 86400e3);
  else if (isDateOnly(to)) t = new Date(t.getTime() + 86400e3);
  return [f, t];
}
const sources = () => { const w = which(); return ['naver', 'google'].filter(k => w[k]); };
// 일정 그대로(시작 순). bad: 읽지 못한 캘린더와 까닭
async function events(f, t, srcs = sources()) {
  const evs = [], bad = [];
  for (const s of srcs) {
    try { evs.push(...(s === 'naver' ? await naverList(f, t) : await googleList(f, t))); }
    catch (e) { bad.push(`(${s === 'naver' ? '네이버' : '구글'}: ${e.message})`); }
  }
  return { evs: evs.sort((a, b) => a.start - b.start), bad };
}
async function list({ from, to, calendar = 'all' } = {}) {
  const [f, t] = range(from, to || from);
  const srcs = calendar === 'all' ? sources() : [calendar];
  if (!srcs.length) throw new Error('연결된 캘린더가 없습니다. 설정 화면에서 네이버·구글 캘린더를 연결해 주세요.');
  const { evs, bad: lines } = await events(f, t, srcs);
  const head = `${fmtRange(f, t)} 일정 ${evs.length}개`;
  return [head, ...evs.map(e => `• [${e.src}] ` + fmtEvent(e)), ...lines].join('\n');
}
function fmtRange(f, t) {
  const a = kst(f), b = kst(new Date(t.getTime() - 1));
  return a.y === b.y && a.m === b.m && a.d === b.d ? `${a.m}/${a.d}(${WD[a.wd]})` : `${a.m}/${a.d}(${WD[a.wd]})~${b.m}/${b.d}(${WD[b.wd]})`;
}
async function add({ calendar, title, start, end, all_day, location, memo } = {}) {
  const w = which();
  const target = calendar && calendar !== 'all' ? calendar : w.naver ? 'naver' : w.google ? 'google' : null;
  if (!target || !w[target]) throw new Error('일정을 넣을 캘린더가 연결되어 있지 않습니다.');
  if (!title) throw new Error('일정 제목을 주세요');
  const allDay = !!all_day || isDateOnly(start);
  const s = parseTime(start);
  if (!s) throw new Error('시작 시각을 YYYY-MM-DDTHH:MM(한국 시간) 형식으로 주세요');
  let e = parseTime(end);
  if (allDay) e = e && e > s ? new Date(e.getTime() + (isDateOnly(end) ? 86400e3 : 0)) : new Date(s.getTime() + 86400e3);
  else if (!e || e <= s) e = new Date(s.getTime() + 3600e3);
  const ev = { title: String(title).slice(0, 200), start: s, end: e, allDay, location, memo };
  const id = target === 'naver' ? await naverAdd(ev) : await googleAdd(ev);
  note('일정', `넣음: ${title}`);
  return `${target === 'naver' ? '네이버' : '구글'} 캘린더에 넣었습니다: ${fmtEvent({ ...ev, id })}`;
}
async function remove({ id, title } = {}) {
  const s = String(id || '');
  const ok = await approver({ title: '이 일정을 지울까요?', detail: `${title || ''}\n${s}`.trim() });
  if (!ok) return '주인이 승인하지 않아 지우지 않았습니다.';
  if (s.startsWith('naver:')) await naverDelete(s.slice(6));
  else if (s.startsWith('google:')) await googleDelete(s.slice(7));
  else throw new Error('일정 번호 형식이 맞지 않습니다(naver:… 또는 google:…)');
  note('일정', `지움: ${title || s}`);
  return '지웠습니다.';
}
async function test(kind) {
  if (kind === 'naver') {
    const c = config.get();
    if (!c.naver.id || !secrets.get('naverAppPassword')) return { ok: false, message: '네이버 아이디와 애플리케이션 비밀번호를 먼저 저장해 주세요.' };
    if (!c.naverCal.enabled) return { ok: false, message: '‘네이버 캘린더도 쓰기’에 체크하고 저장한 뒤 시험해 주세요.' };
  }
  try {
    if (kind === 'naver') { const { cals } = await naverClient(); return { ok: true, message: `연결됨 — 캘린더 ${cals.length}개(${cals.map(c => c.displayName).filter(Boolean).slice(0, 4).join(', ')})` }; }
    const now = new Date();
    const n = (await googleList(now, new Date(now.getTime() + 7 * 86400e3))).length;
    return { ok: true, message: `연결됨 — 앞으로 7일 일정 ${n}개` };
  } catch (e) {
    const m = String(e.message || e);
    if (kind === 'naver' && /Invalid credentials|\b401\b/i.test(m)) return { ok: false, message: ['네이버 캘린더가 로그인을 거부했습니다. 확인할 것:',
      '① 네이버 로그인 비밀번호가 아니라 ‘애플리케이션 비밀번호’를 넣었는지(내정보 → 보안설정 → 2단계 인증 관리)',
      '② 아이디가 맞는지(@naver.com 앞부분)', '③ 애플리케이션 비밀번호를 지웠거나 새로 만들었다면 새 것으로 다시 저장했는지'].join('\n') };
    if (e.davTrace) return { ok: false, message: m };
    if (/fetch failed|ENOTFOUND|ETIMEDOUT|ECONNREFUSED|ECONNRESET|EAI_AGAIN|aborted|timeout/i.test(m + ' ' + ((e.cause && e.cause.code) || ''))) return { ok: false, message: `${kind === 'naver' ? '네이버' : '구글'} 캘린더 서버에 연결하지 못했습니다. 인터넷 연결과 방화벽·백신을 확인해 주세요.` };
    return { ok: false, message: m };
  }
}

module.exports = { _davCalendars: davCalendars, _davHref: davHref, _resetNaverCache: () => { naverAccCache = null; }, setApprover, buildIcs, parseIcs, expand, list, events, connected: () => sources().length > 0, add, remove, test, which, oauthStart, oauthFinish, fmtEvent, _reset: () => { access = null; } };
