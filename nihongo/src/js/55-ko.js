// ───────────────────────── 실시간 자막: 우리말로 옮기는 줄 ─────────────────────────
// 차례: Claude(내 키로 켰을 때만, 쓴 만큼 돈이 든다) → 브라우저 번역(기기 안, 무료) → 앱 안 번역기(v1.7, 기기 안, 무료. 브라우저 번역이 없는 휴대폰에서) → MyMemory(무료, 하루에 쓸 수 있는 양이 있다. 앱 번역기를 받는 동안과 못 쓸 때)
// 키는 이 브라우저(nihongo.ai)에만 두고 기록 옮기기에도 넣지 않는다. 사용자가 단추로 켜기 전에는 Claude 에 묻지 않는다.
const CA_STORE = 'nihongo.ai', CA_URL = 'https://api.anthropic.com/v1/messages';
const CA = {
  key: '', on: false, err: '', use: {},
  load() {
    try {
      const x = JSON.parse(localStorage.getItem(CA_STORE) || 'null');
      if (x && typeof x === 'object') { this.key = String(x.key || ''); this.on = !!x.on; this.err = String(x.err || ''); this.use = x.use && typeof x.use === 'object' ? x.use : {}; }
    } catch (e) { /* 무시 */ }
  },
  keep() { try { localStorage.setItem(CA_STORE, JSON.stringify({ key: this.key, on: this.on, err: this.err, use: this.use })); } catch (e) { /* 무시 */ } },
  // 같은 사이트의 ‘영어 통역’에 넣어 둔 키(파일 판에서는 보이지 않음)
  otherKey() { try { const x = JSON.parse(localStorage.getItem('talk.key') || 'null'); return x && x.key ? String(x.key) : ''; } catch (e) { return ''; } },
  ready() { return this.on && !!this.key && !this.err; },
  // q { system, user } → 답 글. onText 지금까지 온 글. 안 되면 { text, fatal, wait, again } 을 던진다
  async ask(q, { max = 1500, onText, key } = {}) {
    const ctl = new AbortController(), used = { i: 0, o: 0 };
    let timer = 0, text = '', stop = '', bad = null, res;
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), 20000); };
    const net = () => ({ again: true, text: 'Claude에 닿지 않습니다. 인터넷 연결을 확인해 주세요.' });
    try {
      wait();
      try {
        res = await fetch(CA_URL, { method: 'POST', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl.signal,
          headers: { 'content-type': 'application/json', 'x-api-key': key || this.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
          body: JSON.stringify({ model: AI_MODEL.id, max_tokens: max, stream: true, thinking: { type: 'disabled' }, system: q.system, messages: [{ role: 'user', content: q.user }] }) });
      } catch (e) { throw net(); }
      if (!res.ok) { let j = null; try { j = await res.json(); } catch (e) { j = null; } throw aiErr(res.status, j, res.headers.get('retry-after')); }
      const eat = block => {
        const d = block.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join(''), ev = d && tryJson(d);
        if (!ev) return;
        wait();
        if (ev.type === 'message_start') { const u = (ev.message && ev.message.usage) || {}; used.i = (u.input_tokens | 0) + (u.cache_read_input_tokens | 0) + (u.cache_creation_input_tokens | 0); used.o = u.output_tokens | 0; }
        else if (ev.type === 'content_block_delta' && ev.delta && ev.delta.type === 'text_delta') { text += ev.delta.text; if (onText) onText(text); }
        else if (ev.type === 'message_delta') { if (ev.delta && ev.delta.stop_reason) stop = ev.delta.stop_reason; if (ev.usage) used.o = ev.usage.output_tokens | 0; }
        else if (ev.type === 'error') bad = aiErr(0, ev);
      };
      try {
        const rd = res.body.getReader(), dec = new TextDecoder();
        for (let buf = ''; ;) {
          const { value, done } = await rd.read();
          buf += dec.decode(value || new Uint8Array(), { stream: !done }).replace(/\r/g, '');
          const bs = buf.split('\n\n');
          buf = done ? '' : bs.pop();
          bs.forEach(eat);
          if (done) break;
        }
      } catch (e) { throw net(); }
    } finally {
      clearTimeout(timer);
      if (used.i || used.o) { this.use = addAiUse(this.use, monthKey(), used.i, used.o); this.keep(); }
    }
    if (bad) throw bad;
    if (stop === 'refusal') throw { text: 'Claude가 이 말은 옮기지 않겠다고 했습니다.' };
    if (!text.trim()) throw { again: true, text: 'Claude가 빈 답을 보냈습니다.' };
    return text;
  },
  check(key) { return this.ask({ system: 'Reply with the single word OK.', user: 'Ready?' }, { max: 16, key }); },
};
CA.load();

// ── 브라우저에 든 번역기(크롬·엣지) ── 처음에는 번역 자료를 내려받아야 하고, 그때는 사용자가 단추를 눌러야 한다
const TR = { st: '', pct: 0, watch: new Set() };   // st '' 모름·'no' 쓸 수 없음·'need' 내려받아야 함·'load' 여는 중·'ok'
const trNotify = () => { for (const f of [...TR.watch]) f(); };
async function trOpen() {
  if (TR.st === 'load' || MT.tr) { if (MT.tr) TR.st = 'ok'; return; }
  TR.st = 'load'; TR.pct = 0; trNotify();
  try {
    MT.tr = await self.Translator.create({ sourceLanguage: 'ja', targetLanguage: 'ko', monitor: m => m.addEventListener('downloadprogress', e => { TR.pct = Math.round((e.total ? e.loaded / e.total : e.loaded || 0) * 100); trNotify(); }) });
    TR.st = 'ok'; KQ.dry = 0; pumpKo();
  } catch (e) { TR.st = 'need'; if (e && e.name !== 'NotAllowedError') toast('번역 자료를 내려받지 못했습니다. 잠시 뒤 다시 눌러 주세요.', 4000); }
  trNotify();
}
async function trCheck() {
  if (MT.tr) { TR.st = 'ok'; return; }
  if (TR.st && TR.st !== 'no') return;
  let av = '';
  try { if (self.Translator && typeof self.Translator.create === 'function') av = await self.Translator.availability({ sourceLanguage: 'ja', targetLanguage: 'ko' }); } catch (e) { av = ''; }
  if (av === 'available' || av === 'readily') { await trOpen(); return; }
  TR.st = /download/.test(av) ? 'need' : 'no';
  trNotify();
}
// 앱 안 번역기를 쓸지: 끄지 않았고, 켤 수 있고, 브라우저 번역기를 아직 쓸 수 없을 때
//  · 휴대폰은 늘. 크롬 161부터 휴대폰에도 생기는 브라우저 번역기는 번역 자료를 따로 받아야 쓸 수 있다('need') → 받을 때까지 앱 번역기로
//  · 브라우저에 번역기가 든 컴퓨터는 자료를 받는 동안 무료 번역으로 옮긴다. 그것을 오늘 다 썼거나 앱 번역기를 이미 받아 두었으면 앱 번역기로
const ownKoCan = () => ownCan() && KIT.ko.st !== 'bad' && !(store.kitDied && store.kitDied.ko);
const wantOwnKo = () => ownKoCan() && store.settings.lvKoOwn && wantKo() && !CA.ready() && !MT.tr && !!TR.st && (TR.st === 'no' || DEV.mobile || !!KIT.ko.st && !KIT.ko.miss || KQ.dry === dayNo());
const callOwnKo = () => { if (wantOwnKo() && !(KIT.ko.miss && cellNow())) kitLoad('ko'); };      // 휴대폰 데이터로는 번역기까지 받지 않는다(무료 번역 서버로)
const koSoon = () => wantOwnKo() && ['load', 'boot'].includes(KIT.ko.st);      // 받거나 켜는 중

const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no({ slow: true }), ms))]);   // 답이 영영 오지 않는 일을 막는다

// ── MyMemory ── 이 앱이 오늘 보낸 글자 수를 세어 둔다(양은 인터넷 주소마다 매겨지므로 다른 앱과 함께 쓴다)
const MM_DAY = 5000;
const mmUsed = () => (store.mm && store.mm.d === dayNo() ? store.mm.n | 0 : 0);
async function mmAsk(text) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 15000), q = text.slice(0, 480);
  let r, j = null;
  try {
    r = await fetch('https://api.mymemory.translated.net/get?langpair=ja%7Cko&q=' + encodeURIComponent(q), { signal: ctl.signal });
    j = await r.json();
  } catch (e) { if (!r || r.ok) throw { again: true, text: '무료 번역 서버에 닿지 못했습니다.' }; } finally { clearTimeout(timer); }
  const t = String((j && j.responseData && j.responseData.translatedText) || ''), why = t + ' ' + String((j && j.responseDetails) || '');
  if (r.status === 429 || /MYMEMORY WARNING|USED ALL AVAILABLE/i.test(why)) throw { dry: true, text: '오늘 쓸 수 있는 무료 번역(MyMemory)을 다 썼습니다.' };
  if (!r.ok || !t || +(j && j.responseStatus) !== 200 || /QUERY LENGTH LIMIT|INVALID/i.test(why)) throw { again: r.status >= 500, text: '무료 번역이 이 문장을 옮기지 못했습니다.' };
  store.mm = { d: dayNo(), n: mmUsed() + q.length }; save();
  return smiText(t).replace(/\s+/g, ' ').trim();
}

// ── 줄 세우기 ── 한 줄 x 의 상태: x.st 'wait' 옮기는 중 · 'bad' 못 함. 옮긴 곳 x.by 'claude'·'browser'·'own'·'mymemory'
const KQ = { wait: [], busy: 0, timer: 0, why: '', dry: 0 };   // dry 무료 번역을 다 쓴 날
const koEngine = () => (CA.ready() ? 'claude' : MT.tr ? 'browser' : KIT.ko.st === 'ok' && ownKoCan() && store.settings.lvKoOwn ? 'own' : store.settings.subMT && KQ.dry !== dayNo() ? 'mymemory' : '');
const KO_BY = { claude: 'Claude 번역(내 키)', browser: '브라우저 번역(무료)', own: '앱 번역기(무료)', mymemory: '무료 번역(MyMemory)' };
const wantKo = () => store.settings.lvView !== 'ja';
const noKo = T => T.lines.filter(x => !x.ko && x.st !== 'wait');
function sendKo(T, xs) {
  if (!koEngine() && !koSoon()) { xs.forEach(x => { x.st = 'bad'; paintLine(T, x); }); return; }
  for (const x of xs) { x.st = 'wait'; KQ.wait.push({ T, x, tries: 0 }); paintLine(T, x); }
  pumpKo();
}
function holdKo(ms) { clearTimeout(KQ.timer); KQ.timer = setTimeout(() => { KQ.timer = 0; pumpKo(); }, ms); }
function pumpKo() {
  if (KQ.timer || !KQ.wait.length) return;
  const g = koEngine();
  if (!g) { if (!koSoon()) dropKo(KQ.wait.splice(0)); return; }      // 앱 번역기를 받는 중이면 기다린다
  if (g !== 'claude') { if (!KQ.busy) oneKo(); return; }
  while (KQ.busy < 2 && KQ.wait.length) {   // 밀리면 묶어서(다섯까지, 같은 이야기끼리)
    const a = KQ.wait[0];
    let n = 1;
    while (!a.solo && n < Math.min(5, KQ.wait.length) && KQ.wait[n].T === a.T && !KQ.wait[n].solo) n++;
    manyKo(KQ.wait.splice(0, n));
  }
}
function dropKo(jobs) { for (const c of jobs) if (c.x.st === 'wait') { c.x.st = 'bad'; c.x.ko = c.x.by ? c.x.ko : ''; paintLine(c.T, c.x); } }
// 못 옮긴 것을 다시 줄 세운다
function againKo(jobs, e) {
  KQ.why = (e && e.text) || '';
  for (const c of jobs) if (!c.x.by) c.x.ko = '';
  if (e && e.fatal) {   // 키를 고쳐야 하는 문제: 켜 둔 Claude 를 멈추고 무료 번역으로 잇는다
    if (!CA.err) { CA.err = e.text; CA.keep(); toast(e.text + (koEngine() ? ' 그동안은 무료 번역으로 옮깁니다.' : ''), 6000); }
    KQ.wait.unshift(...jobs); return;
  }
  if (e && e.dry) { KQ.dry = dayNo(); KQ.wait.unshift(...jobs); if (LV.on && byOwn()) callOwnKo(); return; }
  const pack = jobs.length > 1, no = !(e && (e.again || e.wait)), left = [];
  for (const c of jobs) { c.tries++; if (no ? pack : c.tries < 5) left.push(Object.assign(c, { solo: no })); else dropKo([c]); }
  KQ.wait.unshift(...left);
  if (e && e.wait) DF.off = Date.now() + 60000;   // 몰렸으면 초벌을 1분 쉬고 줄 번역에 자리를 준다
  if (left.length && !no) holdKo(e.wait ? e.wait * 1000 : [700, 2000, 5000, 9000][left[0].tries - 1] || 9000);
}
async function manyKo(jobs) {
  KQ.busy++;
  const T = jobs[0].T, xs = jobs.map(c => c.x), at = T.lines.indexOf(xs[0]);
  let err = null, rows = [];
  const show = text => {
    rows = parseJaKo(text, xs.length);
    jobs.forEach((c, i) => { const k = rows.filter(r => r.n === i + 1).map(r => r.ko).filter(Boolean).join(' '); if (k && k !== c.x.ko) { c.x.ko = k; paintLine(T, c.x); } });
  };
  try { show(await CA.ask(askKo(xs.map(x => x.ja), at > 0 ? T.lines.slice(Math.max(0, at - 3), at) : [], store.settings.lvTopic), { onText: show })); } catch (e) { err = e && e.text ? e : { text: '번역하지 못했습니다.' }; }
  KQ.busy--;
  const left = [];
  jobs.forEach((c, i) => {
    const r = rows.filter(x => x.n === i + 1 && x.done);
    if (!r.some(x => x.ko) || err && !rows.some(x => x.n > i + 1)) { left.push(c); return; }   // 도중에 끊겼으면 마지막 토막은 덜 온 것일 수 있다
    placeKo(T, c.x, fitJa(c.x.ja, r));
  });
  if (left.length) againKo(left, err || { text: '번역이 비어 있습니다.' }); else KQ.why = '';
  LOGS.soon(); pumpKo();
}
// 답을 놓는다: 첫 문장은 그 줄에, 나머지는 바로 뒤에 새 줄로
function placeKo(T, x, out) {
  const s = x.s, d = Math.max(0, x.e - x.s), size = out.reduce((a, o) => a + o.ja.length, 0) || 1;
  let sum = 0;
  out.forEach((o, k) => {
    let y = x;
    if (k) { y = { id: `${x.id}-${k}`, by: '' }; T.lines.splice(T.lines.indexOf(x) + k, 0, y); }
    y.s = s + d * sum / size; sum += o.ja.length; y.e = s + d * sum / size;
    Object.assign(y, { ja: o.ja, ko: o.ko, by: o.ko ? 'claude' : '', st: o.ko ? '' : 'bad' });
    paintLine(T, y);
  });
}
// 무료 번역: 한 줄씩
async function oneKo() {
  KQ.busy++;
  while (KQ.wait.length && !KQ.timer) {
    const g = koEngine();
    if (!g || g === 'claude') break;
    if (g === 'own' && lagging(2.5)) { holdKo(600); break; }      // 일본어 자막이 밀려 있으면 번역은 틈이 날 때까지 쉰다
    const c = KQ.wait.shift();
    try {
      const ko = String((g === 'browser' ? await within(MT.tr.translate(c.x.ja), 15000) : g === 'own' ? await within(mtOwn(c.x.ja), 20000) : await mmAsk(c.x.ja)) || '').replace(/\s+/g, ' ').trim();
      if (!ko) throw { text: '번역이 비어 있습니다.' };
      Object.assign(c.x, { ko, by: g, st: '' }); KQ.why = ''; if (g === 'own') MTQ.bad = 0;
      paintLine(c.T, c.x);
    } catch (e) {
      if (g === 'own' && !(e && e.text)) { if (e && e.slow) mtFell('대답이 없음'); KQ.wait.unshift(c); }      // 다시 켜지면 마저 옮긴다
      else if (g === 'browser' && !(e && e.text)) { if (c.tries++ > 1) { MT.tr = null; TR.st = 'no'; } KQ.wait.unshift(c); } else againKo([c], e && e.text ? e : { text: '번역하지 못했습니다.' });
    }
  }
  KQ.busy--;
  LOGS.soon(); pumpKo();
}

// ── 말하는 중인 글의 초벌 ── 줄이 끊기기 전에도 우리말을 흐리게 먼저 보인다. 어순이 같아 앞에서부터 옮겨도 거의 바뀌지 않는다
// 양에 제한이 없는 브라우저 번역·앱 번역기와 Claude 로 옮길 때만 한다. 줄이 끊기면 그 줄에 올려 두었다가 제 번역이 오면 바꾼다
// no 지금 말의 번호(줄이 끊길 때마다 바뀜), of·at 마지막으로 옮긴 글의 토막 수와 때, ko·kof 초벌과 거기 든 토막 수, last 바로 앞에 끊긴 줄, off 이때까지 쉰다
const DF = { no: 0, of: 0, at: 0, busy: false, ko: '', kof: 0, last: null, off: 0 };
const lagging = s => !!(LV.on && LV.h && LV.h.own && LV.h.lag() > s);      // 앱 인식기가 이만큼(초) 밀려 있는지
const DF_PACE = { browser: { min: 6, more: 4, beat: 600 }, own: { min: 6, more: 4, beat: 700 }, claude: { min: 9, more: 8, beat: 2600 } };   // 이만큼 들렸을 때부터, 이만큼 늘 때마다, 이 사이를 두고(Claude 는 내 키로 분당 50번쯤부터 막힐 수 있다)
function draftKo() {
  const g = koEngine(), r = DF_PACE[g], T = LV.T, text = LV.text;
  if (!r || !T || LV.ending || !wantKo() || DF.busy || KQ.timer || KQ.wait.length || Date.now() < DF.off || Date.now() - DF.at < (g === 'own' ? Math.max(r.beat, MTQ.ms * 2.5) : r.beat) || g === 'own' && lagging(1)) return;
  const n = unitsJa(text).length, no = DF.no;
  if (n < Math.max(r.min, DF.of + r.more)) return;
  Object.assign(DF, { of: n, at: Date.now(), busy: true });
  const put = (ko, done) => {
    if (no === DF.no) { if (ko && (done || ko.length > DF.ko.length)) { Object.assign(DF, { ko, kof: n }); paintNow(); } } else if (done && DF.last && DF.last.no === no) hintKo(DF.last.T, DF.last.x, ko, n);
  };
  (g === 'browser' ? within(MT.tr.translate(text), 8000).then(t => oneLine(t, 500)) : g === 'own' ? within(mtOwn(text, true), 8000).then(t => oneLine(t, 500)) : CA.ask(askDraft(text, T.lines[T.lines.length - 1], store.settings.lvTopic), { max: 400, onText: t => put(plainKo(t), false) }).then(plainKo))
    .then(ko => { DF.busy = false; put(ko, true); }, e => { DF.busy = false; DF.off = Date.now() + (e && (e.wait || e.fatal) ? 60000 : 10000); });   // 막히면 쉰다. 까닭은 줄 번역이 알린다
}
// 끊긴 줄 x 에 초벌을 올린다. n 초벌에 든 토막 수(그 줄의 절반도 안 되면 두지 않는다)
function hintKo(T, x, ko, n) { if (ko && x.st === 'wait' && !x.ko && n * 2 >= unitsJa(x.ja).length && n > (x.hof || 0)) { x.hint = ko; x.hof = n; paintLine(T, x); } }
// 줄이 하나 끊겼다(x). 듣기를 시작하거나 마칠 때는 x 없이
function nextDraft(T, x) {
  if (x) { DF.last = { no: DF.no, T, x }; hintKo(T, x, DF.ko, DF.kof); } else Object.assign(DF, { last: null, at: 0, off: 0 });
  Object.assign(DF, { no: DF.no + 1, of: 0, ko: '', kof: 0 });
}

// ── 우리말 번역 고르는 칸 ──
const linkEl = (url, text) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer', text });
function koCard() {
  const box = h('div', { class: 'card', id: 'koCard' });
  let open = !!CA.err;   // ‘Claude로’ 칸을 펴 두었는지(다시 그려도 그대로)
  const draw = () => {
    if (!box.isConnected && box.dataset.on) { TR.watch.delete(draw); kitWatch.delete(kitDraw); return; }
    box.dataset.on = '1';
    const g = koEngine(), S = store.settings;
    paintEng(); paintKit();
    const now = g === 'claude' ? '들은 말을 다듬어 가장 자연스럽게 옮깁니다. 쓴 만큼 내 Claude API 크레딧이 듭니다.'
      : g === 'browser' ? '이 기기 안에서 옮깁니다. 양에 제한이 없습니다.'
        : g === 'own' ? '이 기기 안에서 옮깁니다. 양에 제한이 없고 글이 밖으로 나가지 않습니다. 영어를 거쳐 옮기므로 어색하거나 틀린 곳이 있습니다.'
        : g === 'mymemory' ? `하루 ${fmtN(MM_DAY)}자, 쉬지 않고 들으면 15분쯤까지입니다. 이 앱이 오늘 쓴 글자 ${fmtN(mmUsed())}자.`
          : KQ.dry === dayNo() ? '오늘 쓸 수 있는 무료 번역을 다 썼습니다. 일본어 자막은 그대로 나옵니다.' : '번역을 꺼 두었습니다. 일본어 자막만 나옵니다.';
    box.replaceChildren(h('p', { class: 'vnow', id: 'koNow', style: 'margin:0', text: g ? `지금: ${KO_BY[g]}` : '지금: 번역 없음' }), h('p', { class: 'hint', style: 'margin:2px 0 0', text: now }),
      TR.st === 'need' || TR.st === 'load' ? h('div', { class: 'kopick' }, h('b', { text: '브라우저 번역(무료)' }),
        h('p', { class: 'hint', text: TR.st === 'load' ? `번역 자료를 내려받는 중입니다${TR.pct ? ` · ${TR.pct}%` : ''}` : '이 브라우저에 든 번역기입니다. 번역 자료를 한 번 내려받으면 양에 제한 없이 옮깁니다.' }),
        TR.st === 'need' ? h('button', { class: 'btn', type: 'button', id: 'btnTr', text: '번역 자료 내려받기', onclick: trOpen }) : null) : '',
      TR.st && !MT.tr && ownCan() ? switchRow('앱 번역기 쓰기', KIT.ko.st === 'bad' ? `켜지 못했습니다(${KIT.ko.err}). 껐다 켜면 다시 해 봅니다.` : ownKoCan() ? kitText(KIT.ko) && KIT.ko.p ? kitText(KIT.ko) : !wantOwnKo() && TR.st !== 'no' && !DEV.mobile && KIT.ko.miss ? `무료 번역을 다 쓴 날에 이 기기 안에서 옮깁니다(처음 한 번 ${mb(KIT.ko.miss)}MB)` : `이 기기 안에서 옮깁니다. 양에 제한이 없습니다${KIT.ko.miss ? `(처음 한 번 ${mb(KIT.ko.miss)}MB, 듣기 시작할 때 받습니다)` : ''}` : '지난번에 켜다 화면이 멎어 쉬고 있습니다. 껐다 켜면 다시 해 봅니다.', S.lvKoOwn && ownKoCan(), v => { S.lvKoOwn = v; if (v) { if (KIT.ko.st === 'bad') KIT.ko.st = KIT.ko.miss ? 'need' : 'have'; MTQ.bad = 0; if (store.kitDied) delete store.kitDied.ko; } save(); draw(); if (v && LV.on && !cellNow()) kitLoad('ko'); }) : '',
      claudeBox(draw, open, v => { open = v; }),
      switchRow('무료 번역 서버 쓰기', '들은 일본어 글을 MyMemory 번역 서버로 보냅니다', S.subMT, v => { S.subMT = v; save(); draw(); }));
  };
  const kitDraw = () => { const s = `${KIT.ko.st}|${KIT.ko.miss}|${kitPct(KIT.ko)}`; if (s === seen) return; seen = s; const a = document.activeElement; if (!(a && box.contains(a) && /^(?:INPUT|TEXTAREA)$/.test(a.tagName))) draw(); };      // 글을 넣는 중이면 다시 그리지 않는다
  let seen = '';
  TR.watch.add(draw); kitWatch.add(kitDraw);
  draw();
  Promise.resolve().then(trCheck);      // 이 칸이 화면에 붙은 뒤에(번역기가 없는 브라우저에서는 그 자리에서 답이 난다)
  return box;
}
function claudeBox(draw, open, onOpen) {
  const other = CA.otherKey(), useOther = other && other !== CA.key && (!CA.key || !!CA.err), m = CA.use[monthKey()];
  const keyIn = h('input', { class: 'inp', id: 'aiKey', type: 'password', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'sk-ant-로 시작하는 키', 'aria-label': 'Claude API 키' });
  const msg = h('p', { class: 'hint' + (CA.err ? ' bad' : ''), id: 'aiMsg', role: 'status', text: CA.err || (CA.key ? `이번 달 이 앱에서 ${m ? `${fmtN(m.n)}번 묻고 ${aiCostText(aiCost(m))}` : '아직 쓰지 않았습니다'}` : '') });
  const check = async k => {
    const bad = k ? aiKeyShape(k) : '키를 붙여 넣어 주세요.';
    if (bad) { msg.classList.add('bad'); msg.textContent = bad; return; }
    box.querySelectorAll('button').forEach(b => { b.disabled = true; });
    msg.classList.remove('bad'); msg.textContent = 'Claude에 확인하는 중입니다…';
    try { await CA.check(k); Object.assign(CA, { key: k, on: true, err: '' }); CA.keep(); toast('Claude 번역을 켰습니다.'); draw(); pumpKo(); }
    catch (e) { box.querySelectorAll('button').forEach(b => { b.disabled = false; }); msg.classList.add('bad'); msg.textContent = (e && e.text) || '확인하지 못했습니다. 다시 눌러 주세요.'; }
  };
  keyIn.addEventListener('keydown', e => { if (e.key === 'Enter') check(keyIn.value.trim()); });
  const topic = h('input', { class: 'inp', id: 'lvTopic', type: 'text', maxlength: '200', autocomplete: 'off', style: 'width:100%', placeholder: '예: 지진 연구 발표, 단층, 내진 설계', 'aria-label': '듣는 주제와 자주 나올 말' });
  topic.value = store.settings.lvTopic;
  topic.addEventListener('change', () => { store.settings.lvTopic = topic.value.trim(); save(); });
  const box = h('details', { class: 'kopick', id: 'claudeBox', open: open || null, ontoggle: () => onOpen(box.open) }, h('summary', { text: CA.ready() ? 'Claude 번역 켜짐' : 'Claude로 더 자연스럽게(유료)' }),
    CA.key && !CA.err ? h('div', null,
      switchRow('Claude로 옮기기', '켜면 쓴 만큼 내 크레딧이 듭니다', CA.on, v => { CA.on = v; CA.keep(); draw(); if (v) pumpKo(); }), msg,
      h('div', { class: 'field', style: 'margin:12px 0 0' }, h('label', { class: 'lab', for: 'lvTopic', text: '무엇을 듣나요(적으면 잘못 들은 말을 더 잘 고칩니다)' }), topic),
      h('button', { class: 'btn btn--ghost', type: 'button', id: 'aiForget', style: 'margin-top:12px;color:var(--bad)', text: '이 앱에서 키 지우기', onclick: () => { Object.assign(CA, { key: '', on: false, err: '' }); CA.keep(); draw(); toast('이 앱에서 키를 지웠습니다.'); } }))
      : h('div', null,
        h('p', { class: 'hint', text: `들은 일본어의 잘못 들은 말을 고치고 문장 부호를 넣어 우리말로 옮깁니다. 내 Claude API 키가 있어야 하고 쓴 만큼 돈이 듭니다. 1시간 내내 들으면 0.2달러 안팎으로 어림합니다(${AI_MODEL.name}, 2026년 12월 요금).` }),
        useOther ? h('button', { class: 'btn btn--primary btn--block', type: 'button', id: 'aiOther', style: 'margin:10px 0', text: '‘영어 통역’에 넣은 키로 켜기', onclick: () => check(other) }) : null,
        h('div', { class: 'keyrow', style: 'margin-top:8px' }, keyIn, h('button', { class: 'btn', type: 'button', id: 'aiCheck', text: '확인', onclick: () => check(keyIn.value.trim()) })), msg,
        h('p', { class: 'hint' }, '키는 ', linkEl('https://platform.claude.com/keys/api-keys', 'Claude Console의 API keys'), '에서 ‘Create key’로 만듭니다(Scope는 워크스페이스 하나). 크레딧은 ', linkEl('https://platform.claude.com/settings/billing', '결제(Billing)'), '에서 채웁니다. 키는 이 브라우저에만 두고 Claude 서버로만 보냅니다.')));
  return box;
}
