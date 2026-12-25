// 실시간 자막이 말을 얼마나 따라가는지 재기: node test/bench-live.js [분당 글자 수=350] — 지어낸 뉴스를 쉬지 않고 읽고, 글자마다 ‘말한 때 → 그 글자의 우리말이 처음 보인 때’를 잰다
// 번역은 흉내(번역한 글에 일본어를 그대로 담아 돌려줌): 브라우저 번역 0.15초, 무료 번역 서버 0.5초, Claude 첫 글자까지 0.7초
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), M = require('./mocks-live.js');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')), FILE = 'file://' + path.join(__dirname, '..', 'dist', `나란히일본어_v${pkg.appVersion}.html`);
const CPM = +process.argv[2] || 350;
const NEWS = ['政府は物価の上昇が続いていることを受けて来月から電気料金とガス料金の補助を再開する方針を固め与党と最終的な調整を進めていることが分かりました', 'この補助はことし3月にいったん終了していましたが冬に暖房の使用が増えることを踏まえ家庭の負担を軽くする必要があると判断したものです',
  '一方で野党からは一時的な補助ではなく賃金を引き上げるための政策を優先すべきだという声が上がっています', '続いて経済です', 'きょうの東京株式市場は半導体に関連する銘柄を中心に買い注文が広がり平均株価は先週末より300円余り値上がりして取引を終えました', '気象庁によりますとあすは西から前線が近づくため九州から近畿の広い範囲で雨が降り雷を伴って激しく降るところもある見込みです'];
const units = t => t.match(/[A-Za-z0-9]+(?:[.,%][0-9]+)?%?|[^\s]/g) || [];
const DRAFT = `(() => { const old = window.fetch; window.fetch = (u, o) => { if (o && String(u).includes('api.anthropic.com')) { const p = JSON.parse(o.body).messages[0].content, m = /TEXT: (.*)$/.exec(p); if (m) { window.__api.reply = () => '초벌 ' + m[1]; const r = old(u, o); window.__api.reply = null; return r; } } return old(u, o); }; })();`;
(async () => {
  const b = await chromium.launch();
  for (const [name, init] of [['무료 번역 서버', ''], ['브라우저 번역', `self.Translator = { availability: async () => 'available', create: async () => ({ translate: x => new Promise(r => setTimeout(() => r('기기 ' + x), 150)) }) };`], ['Claude', `localStorage.setItem('nihongo.ai', JSON.stringify({ key: 'sk-ant-api03-${'x'.repeat(40)}', on: true, err: '', use: {} })); window.__api.first = 700; window.__api.gap = 25;`]]) {
    const ctx = await b.newContext({ viewport: { width: 1000, height: 800 }, locale: 'ko-KR' });
    for (const s of ['self.Translator = undefined;', M.SR_JA, M.CAP_MOCK, M.CLAUDE_JA, DRAFT, init]) if (s) await ctx.addInitScript(s);
    await ctx.route(/mymemory/, async r => { const q = new URL(r.request().url()).searchParams.get('q'); await new Promise(z => setTimeout(z, 500)); r.fulfill({ status: 200, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ responseStatus: 200, responseData: { translatedText: '무료 ' + q } }) }); });
    const P = await ctx.newPage(); P.on('pageerror', e => console.log('오류', e.message));
    await P.goto(FILE); await P.click('#tLive'); await P.waitForTimeout(300); await P.click('#btnLive'); await P.waitForFunction(() => window.__voice.ear);
    const all = NEWS.flatMap(units), gap = 60000 / CPM;
    await P.evaluate(([news, g]) => {
      const N = window.__nihongo, bare = s => s.replace(/[^ぁ-ヺー㐀-鿿々A-Za-z0-9.,%]/g, ''), full = news.join('');
      window.__voice.rest = 500; window.__seen = []; let at = Date.now() + 20; window.__said = [];
      for (const s of news) { window.__voice.say(s, { gap: g, pause: 350 }); }
      let done = 0; window.__iv = setInterval(() => {   // 우리말 칸에 담긴 일본어가 앞에서부터 어디까지 덮었는지
        const T = N.LV.T; if (!T) return; let s = ''; for (const x of T.lines) { const k = bare(String(x.ko || x.hint || '').replace(/^(무료|기기|초벌)/, '').replace(/^뜻|입니다$/g, '')); if (!k) break; s += k; }
        const d = bare(String(N.DF.ko || '').replace(/^(기기|초벌)/, '')); if (T.lines.every(x => x.ko || x.hint)) s += d;
        const n = Math.min(s.length, full.length); while (done < n) window.__seen[done++] = Date.now();
      }, 40);
      window.__t0 = Date.now();
    }, [NEWS, gap]);
    const ms = await P.evaluate(() => window.__voice.at - Date.now()); await P.waitForTimeout(ms + 5000);
    const r = await P.evaluate(() => ({ seen: window.__seen, t0: window.__t0, api: window.__api.log.length, lines: window.__nihongo.LV.T.lines.length }));
    // 글자마다 말한 때
    const said = []; let t = r.t0; for (const s of NEWS) { for (const u of units(s)) { t += gap; for (let k = 0; k < u.length; k++) said.push(t); } t += 350; }
    const lag = r.seen.map((x, i) => x - said[i]).filter(x => x > -500).sort((x, y) => x - y), q = p => (lag[Math.floor(lag.length * p)] / 1000).toFixed(1);
    console.log(`${name}: 말한 뒤 첫 우리말까지 가운데 ${q(.5)}초, 90% ${q(.9)}초, 가장 늦음 ${q(.99)}초 · 덮은 글자 ${r.seen.length}/${said.length} · 줄 ${r.lines} · Claude 에 물은 수 ${r.api}(분당 ${(r.api / (ms / 60000)).toFixed(0)})`);
    await ctx.close();
  }
  await b.close();
})();
