// ───────────────────────── 애니 자막: 자막 파일 읽기·대사 다듬기·읽기 사전 결과를 나란히 덩이로 ─────────────────────────
// 가지고 있는 일본어 자막(.srt·.vtt·.smi·.ass)을 이 기기 안에서 읽는다. 우리말 자막이 있으면 시간이 겹치는 줄에 붙인다.
// 읽기 사전(kuromoji, IPADIC)이 낱말로 나누고 읽기를 주면: 한자 위 후리가나·한글 소리·조사 색·배운 낱말 뜻을 붙인다.
const SUB_CHUNK = 20;
const tsec = (hh, mm, ss, frac) => (+hh || 0) * 3600 + (+mm) * 60 + (+ss) + (frac ? +frac / Math.pow(10, String(frac).length) : 0);
const reCount = (s, re) => (String(s).match(re) || []).length;
const HIRA_G = /[ぁ-ゖ]/g, KATA_G = /[ァ-ヺ]/g, KANJI_G = /[㐀-䶿一-鿿々]/g, HANGUL_G = /[가-힣]/g;
const KO_COMMON = /[이다는가고에요지하서도를을은의한게기어아나거로니리라해있그걸데]/g;   // 우리말 글에 흔한 글자(인코딩 가리기)
const hasJa = s => /[ぁ-ゖァ-ヺ]/.test(s) || (reCount(s, KANJI_G) > 0 && !reCount(s, HANGUL_G));
// 글자 꼴(인코딩): UTF-16(BOM) → UTF-8 → 일본 자막은 Shift_JIS(CP932)·EUC-JP, 우리나라 자막은 EUC-KR(CP949)이 흔하다
function decodeSubBytes(b, lang = 'ja') {
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { /* 다른 꼴 */ }
  let best = null;
  for (const enc of ['shift_jis', 'euc-kr', 'euc-jp']) {
    let t;
    try { t = new TextDecoder(enc).decode(b); } catch (e) { continue; }
    const bad = reCount(t, /�/g);
    const score = (lang === 'ko' ? reCount(t, KO_COMMON) : reCount(t, HIRA_G) * 2 + reCount(t, KATA_G)) - bad * 10;
    if (!best || score > best.score) best = { t, score };
  }
  return best ? best.t : new TextDecoder('windows-1252').decode(b);
}
function parseSrtVtt(txt) {
  const out = [], T = /(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})/;
  for (const block of txt.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/)) {
    const lines = block.split('\n'), i = lines.findIndex(l => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->'), ma = a.match(T), mb = b && b.match(T);
    if (!ma || !mb) continue;
    const s = tsec(ma[1], ma[2], ma[3], ma[4]), e = tsec(mb[1], mb[2], mb[3], mb[4]);
    out.push({ s, e: Math.max(e, s + 0.3), t: lines.slice(i + 1).join('\n') });
  }
  return out;
}
function smiText(s) {
  return s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;?/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16))).replace(/&amp;/gi, '&');
}
// SAMI(.smi): 언어마다 class(JPCC·KRCC …)가 따로. 다음 SYNC 가 그 줄의 끝(&nbsp; 줄은 지우기 신호)
function parseSmi(txt) {
  const by = {}, re = /<sync[^>]*?start\s*=\s*["']?(\d+)[^>]*>([\s\S]*?)(?=<sync|<\/body|$)/gi;
  let m;
  while ((m = re.exec(txt))) {
    const s = +m[1] / 1000, parts = m[2].split(/<p\b/i);
    for (const p of (parts.length > 1 ? parts.slice(1) : [' >' + parts[0]])) {
      const cm = p.match(/^[^>]*class\s*=\s*["']?([\w-]+)/i), cls = cm ? cm[1].toUpperCase() : '_';
      (by[cls] = by[cls] || []).push({ s, t: smiText(p.replace(/^[^>]*>/, '')) });
    }
  }
  const tracks = {};
  for (const [cls, arr] of Object.entries(by)) {
    arr.sort((x, y) => x.s - y.s);
    tracks[cls] = arr.map((x, i) => ({ s: x.s, e: Math.max(i + 1 < arr.length ? arr[i + 1].s : x.s + 4, x.s + 0.3), t: x.t })).filter(x => x.t.trim());
  }
  return tracks;
}
function parseAss(txt) {
  const out = [];
  let fmt = null;
  for (const line of txt.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^format\s*:/i.test(line) && /\btext\b/i.test(line)) { fmt = line.slice(line.indexOf(':') + 1).split(',').map(x => x.trim().toLowerCase()); continue; }
    if (!/^dialogue\s*:/i.test(line)) continue;
    const f = fmt || ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text'];
    const parts = line.slice(line.indexOf(':') + 1).split(','), ti = f.indexOf('text');
    const ts = v => { const x = String(v || '').trim().match(/^(\d+):(\d{2}):(\d{2})[.,](\d{1,3})$/); return x ? tsec(x[1], x[2], x[3], x[4]) : NaN; };
    const s = ts(parts[f.indexOf('start')]), e = ts(parts[f.indexOf('end')]);
    if (isNaN(s) || isNaN(e) || ti < 0) continue;
    const style = String(parts[f.indexOf('style')] || '').trim(), ni = f.indexOf('name');
    out.push({ s, e: Math.max(e, s + 0.3), style, who: ni >= 0 && ni < ti ? String(parts[ni] || '').trim() : '', t: parts.slice(ti).join(',').replace(/\{[^}]*\}/g, '').replace(/\\[Nn]/g, '\n').replace(/\\h/g, ' ') });
  }
  return out.sort((a, b) => a.s - b.s);
}
const isSmi = (nm, txt) => /\.(smi|sami)$/i.test(nm) || /<sync/i.test(txt.slice(0, 6000));
const isAss = (nm, txt) => /\.(ass|ssa)$/i.test(nm) || /^\s*\[script info\]/i.test(txt);
// 한 줄에 일본어·우리말이 같이 있는 통합 자막은 줄마다 글자로 나눈다
function splitLangJa(t) {
  const ja = [], ko = [];
  for (const line of String(t).split('\n')) {
    const l = line.trim();
    if (!l) continue;
    if (reCount(l, HANGUL_G) > reCount(l, HIRA_G) + reCount(l, KATA_G)) ko.push(l); else ja.push(l);
  }
  return { ja: ja.join('\n'), ko: ko.join(' ') };
}
// 대사만 남기기: 꾸밈 태그, 화자 표시((太郎)·【太郎】·太郎：), 소리 설명(（笑）·［音楽］), 화면 밖 목소리 표시(≪≫), 줄 앞 대시
function cleanJa(t) {
  const lines = String(t).replace(/<[^>]*>/g, '').replace(/\{[^}]*\}/g, '').split('\n').map(l => l
    .replace(/[（(][^（）()]{0,14}[）)]/g, ' ')
    .replace(/[【［\[〔][^】］\]〕]{0,16}[】］\]〕]/g, ' ')
    .replace(/^\s*[^\s：:]{1,8}[：:]\s*/, '')
    .replace(/[≪≫《》]/g, '')
    .replace(/^\s*[-－―ー→]+\s*/, '')
    .replace(/[\s　]+/g, ' ').replace(/^[～〜 ]+|[～〜 ]+$/g, '').trim());
  return lines.filter(l => hasJa(l)).join(' ').trim();
}
// 말하는 사람: 줄 앞 화자 표시 （太郎）·(太郎)·【太郎】·［太郎］·太郎： (소리 설명 （笑い声）·（拍手）은 빼고)
const SFX_RE = /[笑泣♪♫]|拍手|音楽|BGM|ため息|足音|物音|歓声|ざわ|チャイム|ノック|(声|音)$/;
function speakerOf(t) {
  const l = String(t || '').replace(/<[^>]*>/g, '').replace(/\{[^}]*\}/g, '').split('\n').map(x => x.trim()).find(Boolean) || '';
  const m = l.match(/^[（(]([^（）()]{1,10})[）)]/) || l.match(/^[【［\[〔]([^】］\]〕]{1,10})[】］\]〕]/) || l.match(/^([^\s：:（）()「」『』、。！？!?]{1,8})[：:]/);
  const w = m ? m[1].trim() : '';
  return w && !SFX_RE.test(w) ? w : '';
}
const cleanKoLine = t => String(t).replace(/<[^>]*>/g, ' ').replace(/\{[^}]*\}/g, ' ').replace(/^\s*[-–—]+\s*/gm, '').replace(/\s+/g, ' ').trim();
const isSong = t => /[♪♫〜～]{1,}\s*$|^\s*[♪♫]/m.test(t) || /[♪♫]/.test(t);
function toCuesJa(raw) {
  const out = [];
  for (const c of raw) {
    const { ja, ko } = splitLangJa(c.t), j = cleanJa(ja.replace(/[♪♫]/g, ' '));
    if (j) out.push({ s: c.s, e: c.e, ja: j, ko: cleanKoLine(ko), song: isSong(c.t) || /^(op|ed|song|insert)/i.test(c.style || ''), who: c.who || speakerOf(ja) });
  }
  return out;
}
// 우리말 자막을 시간이 가장 많이 겹치는 일본어 줄에 붙인다
function attachKo(cues, ko, force) {
  let j = 0, n = 0;
  for (const c of cues) {
    while (j < ko.length && ko[j].e < c.s - 0.5) j++;
    let best = null, bo = 0;
    for (let k = j; k < ko.length && ko[k].s < c.e + 0.5; k++) { const o = Math.min(c.e, ko[k].e) - Math.max(c.s, ko[k].s); if (o > bo) { bo = o; best = ko[k]; } }
    if (best && (force || !c.ko)) { c.ko = best.t; n++; }
  }
  return n;
}
// 자막 글 → 일본어 대사(우리말이 함께 있으면 붙여서)
function parseSubText(txt, nm = '') {
  let raw = [], koRaw = [];
  if (isSmi(nm, txt)) {
    const tr = parseSmi(txt), keys = Object.keys(tr);
    const jaShare = k => { const all = tr[k].map(c => c.t).join(' '); const a = reCount(all, HIRA_G) + reCount(all, KATA_G); return a / Math.max(1, a + reCount(all, HANGUL_G)); };
    const jaK = keys.find(k => /^J[AP]/.test(k)) || keys.slice().sort((a, b) => jaShare(b) - jaShare(a))[0];
    const koK = keys.find(k => /^K[RO]/.test(k)) || keys.slice().sort((a, b) => jaShare(a) - jaShare(b))[0];
    if (jaK) raw = tr[jaK];
    if (koK && koK !== jaK) koRaw = tr[koK];
  } else raw = isAss(nm, txt) ? parseAss(txt) : parseSrtVtt(txt);
  const cues = toCuesJa(raw);
  if (koRaw.length) attachKo(cues, koRaw.map(c => ({ s: c.s, e: c.e, t: cleanKoLine(c.t) })).filter(c => c.t), false);
  const koOnly = !cues.length && raw.some(c => reCount(c.t, HANGUL_G) > 3);
  return { cues, koOnly };
}
function parseKoText(txt, nm = '') {
  let raw;
  if (isSmi(nm, txt)) { const tr = parseSmi(txt), k = Object.keys(tr).find(x => /^K[RO]/.test(x)) || Object.keys(tr)[0]; raw = k ? tr[k] : []; }
  else raw = isAss(nm, txt) ? parseAss(txt) : parseSrtVtt(txt);
  return raw.map(c => ({ s: c.s, e: c.e, t: cleanKoLine(splitLangJa(c.t).ko || c.t) })).filter(c => c.t && reCount(c.t, HANGUL_G) > 0);
}
function subKeyOf(name, cues) {
  let x = 5381;
  const s = name + '|' + cues.length + '|' + (cues.length ? Math.round(cues[cues.length - 1].e) : 0);
  for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0;
  return 's' + x.toString(36);
}
// 파일 이름에서 제목과 회차: ‘[제작진] 제목 - 03 (1080p).mkv’·‘제목.S01E03.ja.srt’·‘제목 第3話.ass’·‘제목 3화.smi’ → { all, title, ep: 3 }(회차를 모르면 ep -1)
const EP_PAT = [/\bs\d{1,2} ?e(\d{1,3})(?!\d)/, /第 ?(\d{1,3}) ?[話回]/, /(\d{1,3}) ?[話화회](?=\s|$)/, /(?:^| )(?:ep|episode|#) ?(\d{1,3})(?!\d)/, /(?:^| )(\d{1,3})(?:v\d)?(?= |$)(?!.* \d{1,3}(?:v\d)?(?: |$))/];
function fileEp(name) {
  const s = String(name).normalize('NFKC').toLowerCase().replace(/\.(?:srt|vtt|smi|sami|ass|ssa|txt|mp4|m4v|mov|mkv|webm|ogv|avi|mp3|m4a|aac|wav|ogg|opus|flac)$/, '')
    .replace(/[[(【「『][^\])】」』]*[\])】」』]/g, m => (/^.(?:第 ?|#)?\d{1,3}(?:v\d| ?[話回화회])?.$/.test(m) ? ` ${m.slice(1, -1)} ` : ' '))   // 묶음표 안의 제작진·화질은 버리고 회차만 남긴다
    .replace(/\d{3,4}[px]\d*|[xh]\.?26[45]|hevc|av1|\d+ ?bit|(?:aac|ac3|flac|dts|opus)[\d.]*|blu-?ray|(?:bd|dvd|web)-?(?:rip|dl)|hdtv/g, ' ')
    .replace(/ - ?(\d{1,3})(?:v\d)?(?= |$)/, ' ep$1 ')   // 제목 - 03 - 이야기 제목 2
    .replace(/[_.\-–—~+]+/g, ' ').replace(/(^|\s)(?:ja|jp|jpn|japanese|ko|kr|kor|korean|한글|자막|일본어|日本語|cc|subs?)(?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim();
  for (const p of EP_PAT) { const m = p.exec(s); if (m) return { all: s, title: s.slice(0, m.index).trim(), ep: +m[1] }; }
  return { all: s, title: s, ep: -1 };
}
// 두 파일이 같은 회차인가: 1 같음 · -1 다름 · 0 이름으로는 모름(회차는 같은데 제목이 다른 말로 적혔거나, 회차가 없는 이름)
function sameEp(a, b) {
  const x = fileEp(a), y = fileEp(b), words = s => s.split(' ').filter(w => w.length > 1);
  if (x.all && x.all === y.all) return 1;
  if (x.ep < 0 || y.ep < 0) return 0;
  if (x.ep !== y.ep) return -1;
  return !x.title || !y.title || x.title === y.title || words(x.title).some(w => words(y.title).includes(w)) ? 1 : 0;
}
// 자막을 바꿔 열 때 붙어 있는 영상을 그대로 둘까. 이름으로 모르면 앞 자막으로 틀어 본 영상은 떼고, 아직 안 튼 영상은 둔다(이제 열 자막의 영상을 먼저 고른 것)
const keepsVideo = (video, sub, played) => { const k = sameEp(video, sub); return k ? k > 0 : !played; };
// 공부할 줄: 노래 빼고(고를 수 있음), 일본어 글자 셋 이상
const studyable = (c, songs = false) => (songs || !c.song) && reCount(c.ja, /[ぁ-ゖァ-ヺ㐀-鿿々]/g) >= 3;

// ── 읽기 사전(kuromoji) 결과 → 나란히 덩이 ──
// 한자 낱말의 읽기를 한자 덩이에만: 食べ(たべ) → 食[た]べ, 引っ越し(ひっこし) → 引[ひ]っ越[こ]し
function alignFuri(surface, reading) {
  const r = toHira(reading || '');
  if (!r || !KANJI_RE.test(surface)) return surface;
  const parts = surface.match(/[㐀-䶿一-鿿々〆ヶ]+|[^㐀-䶿一-鿿々〆ヶ]+/g);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('^' + parts.map(p => (KANJI_RE.test(p[0]) ? '(.+?)' : esc(toHira(p)))).join('') + '$');
  const m = r.match(re);
  if (!m) return surface;
  let k = 0;
  return parts.map(p => (KANJI_RE.test(p[0]) ? `${p}[${m[++k]}]` : p)).join('');
}
// 배운 낱말 찾기: 사전 기본형·글자 그대로, 다른 표기(美味しい → おいしい), 가나로 쓴 것(わたし → 私)
const ALT_SPELL = { 美味しい: 'おいしい', 鞄: 'かばん', 椅子: 'いす', 眼鏡: 'めがね', 綺麗: 'きれい', 優しい: 'やさしい', 易しい: 'やさしい', 賑やか: 'にぎやか',
  解る: '分かる', 判る: '分かる', 分る: '分かる', 子ども: '子供', 友だち: '友達', 御飯: 'ご飯' };
const KANA2WORD = (() => {
  const m = {}, dup = new Set();
  for (const w of WORDS) {
    if (w.kana.length < 2 || w.cat === '인사') continue;
    if (m[w.kana] && m[w.kana] !== w.id) dup.add(w.kana);
    m[w.kana] = w.id;
  }
  for (const k of dup) delete m[k];
  return m;
})();
// 사전 품사와 낱말 갈래가 맞을 때만(ある日 의 ある 는 ‘있다’가 아님)
function posFits(w, t) {
  if (w.kind === 'v') return t.pos === '動詞';
  if (w.kind === 'i') return t.pos === '形容詞';
  if (w.kind === 'na') return t.pos === '名詞' || t.pos === '形容動詞';
  return t.pos === '名詞' || t.pos === '副詞' || t.pos === '感動詞';
}
function wordForToken(t) {
  for (const k of [t.basic_form, t.surface_form]) {
    if (!k || k === '*') continue;
    for (const id of [k, ALT_SPELL[k], KANA2WORD[toHira(k)]]) if (id && WORD[id] && posFits(WORD[id], t)) return id;
  }
  return null;
}
// 낱말들을 덩이로: 내용어(명사·동사·형용사·부사…) 하나에 뒤따르는 조사·조동사·보조 동사·접미어를 붙인다
const tokFunc = t => t.pos === '助詞' || t.pos === '助動詞' || ((t.pos === '動詞' || t.pos === '形容詞') && t.pos_detail_1 === '非自立')
  || (t.pos === '名詞' && (t.pos_detail_1 === '非自立' || t.pos_detail_1 === '接尾')) || (t.pos === '動詞' && t.pos_detail_1 === '接尾');
function tokensToSent(tokens) {
  const groups = [];
  let cur = null, prefix = false, prev = null;
  for (const t of tokens) {
    if (t.pos === '記号' && /空白/.test(t.pos_detail_1)) { prev = t; continue; }
    const suru = prev && t.pos === '動詞' && /^(する|できる)$/.test(t.basic_form) && prev.pos === '名詞' && prev.pos_detail_1 === 'サ変接続';
    if (t.pos === '記号') { if (cur && !/括弧開/.test(t.pos_detail_1)) cur.push(t); else { cur = [t]; groups.push(cur); } }
    else if (cur && (prefix || suru || tokFunc(t)) && !cur.every(x => x.pos === '記号')) cur.push(t);
    else if (cur && cur.every(x => x.pos === '記号') && /括弧開/.test(cur[cur.length - 1].pos_detail_1)) cur.push(t);   // 「 + 낱말
    else { cur = [t]; groups.push(cur); }
    prefix = t.pos === '接頭詞';
    prev = t;
  }
  const mk = x => x.map(t => {
    let m = alignFuri(t.surface_form, t.reading);
    if (t.pos === '動詞' && t.conjugated_form === '基本形' && /う$/.test(m)) m = m.slice(0, -1) + '+う';   // 思う 오모우(긴소리 아님)
    return m;
  }).join('');
  const chunks = [], known = [];
  for (const g of groups) {
    let end = g.length;
    while (end > 0 && g[end - 1].pos === '記号') end--;
    let pi = end;
    while (pi > 0 && g[pi - 1].pos === '助詞') pi--;
    if (pi === 0) pi = end;                                // 조사만 있는 덩이는 글 그대로
    const ids = [];
    for (let i = 0; i < end; i++) {
      const t = g[i];
      if (t.pos === '記号' || tokFunc(t)) continue;
      let id = wordForToken(t);
      const nx = g[i + 1];
      if (t.pos === '名詞' && t.pos_detail_1 === 'サ変接続' && nx && nx.basic_form === 'する' && WORD[t.surface_form + 'する']) id = t.surface_form + 'する';   // 勉強 + する
      if (id && !ids.includes(id)) ids.push(id);
    }
    ids.forEach(id => { if (!known.includes(id)) known.push(id); });
    const body = g.slice(0, end);
    if (!body.length) {                                    // 기호뿐(… 」)이면 앞 덩이에 붙인다
      const tail = g.map(t => t.surface_form).join('');
      if (chunks.length) chunks[chunks.length - 1].tail += tail; else chunks.push({ ja: tail, jp: '', tail: '', ko: '', kp: '', pred: false, ids: [], noun: false });
      continue;
    }
    chunks.push({
      ja: mk(g.slice(0, pi)), jp: g.slice(pi, end).map(t => t.surface_form).join(''), tail: g.slice(end).map(t => t.surface_form).join(''),
      ko: ids.length ? WORD[ids[0]].head : '', kp: '', ids,
      pred: body.some(t => (t.pos === '動詞' && t.pos_detail_1 !== '非自立') || t.pos === '形容詞' || t.pos === '助動詞'),
      noun: g.slice(0, pi).some(t => t.pos === '名詞' && !/非自立|代名詞|数|接尾/.test(t.pos_detail_1)),
    });
  }
  // 조사 고르기에 쓸 덩이: 명사 + 조사 하나(は·が·を·に·で·へ·と·も·の·から·まで·より·や)
  const pq = chunks.map((c, i) => (c.noun && DRILL_P.includes(c.jp) ? i : -1)).filter(i => i >= 0);
  return { chunks, known, pq };
}
// 사전 없이: 한자로 쓴 배운 낱말만 글자로 찾는다(긴 것부터, 한 글자 줄기는 바로 뒤가 가나일 때만)
const FALLBACK_KEYS = (() => {
  const out = [];
  for (const w of WORDS) {
    if (!KANJI_RE.test(w.id)) continue;
    if (w.kind === 'n' || w.kind === 'na') out.push([w.id, w.id, false]);
    else { const st = w.id.endsWith('する') ? w.id.slice(0, -2) : w.id.slice(0, -1); if (st) out.push([st, w.id, /^[㐀-鿿々]$/.test(st)]); }
  }
  return out.sort((a, b) => b[0].length - a[0].length);
})();
function fallbackKnown(text) {
  const taken = new Array(text.length).fill(false), ids = [];
  for (const [k, id, needKana] of FALLBACK_KEYS) {
    let from = 0;
    for (;;) {
      const i = text.indexOf(k, from);
      if (i < 0) break;
      from = i + 1;
      if (taken.slice(i, i + k.length).some(Boolean)) continue;
      if (needKana && !/[ぁ-ゖ]/.test(text[i + k.length] || '')) continue;
      if (k.length === 1 && WORD[id] && WORD[id].kind === 'n' && /[㐀-鿿々]/.test((text[i - 1] || '') + (text[i + 1] || ''))) continue;
      for (let j = i; j < i + k.length; j++) taken[j] = true;
      if (!ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}
// 예시 자막(이 앱을 위해 지은 대사 — 영상 없이 목소리로). [대사, 우리말, 말하는 사람 A·B]
const SAMPLE_SUB = {
  name: '예시 자막 — 아침 등굣길',
  cues: [
    ['おはよう！ 今日[きょう]は早[はや]いね。', '안녕! 오늘은 일찍 나왔네.', 'A'],
    ['うん、学校[がっこう]で試験[しけん]があるんだ。', '응, 학교에서 시험이 있거든.', 'B'],
    ['えっ、試験[しけん]？ 何[なん]の試験[しけん]？', '어, 시험? 무슨 시험?', 'A'],
    ['日本語[にほんご]の試験[しけん]だよ。毎日[まいにち]勉強[べんきょう]してるんだ。', '일본어 시험이야. 날마다 공부하고 있어.', 'B'],
    ['すごいね。私[わたし]も日本語[にほんご]を習[なら]いたい。', '대단하다. 나도 일본어를 배우고 싶어.', 'A'],
    ['じゃあ、一緒[いっしょ]に勉強[べんきょう]しようよ。', '그럼 같이 공부하자.', 'B'],
    ['本当[ほんとう]？ ありがとう！', '정말? 고마워!', 'A'],
    ['あ、電車[でんしゃ]が来[き]た！ 急[いそ]いで！', '앗, 전철 왔다! 서둘러!', 'B'],
    ['駅[えき]まで走[はし]ろう！', '역까지 뛰자!', 'B'],
    ['待[ま]って！ かばんを忘[わす]れた！', '잠깐! 가방을 두고 왔어!', 'A'],
    ['もう…早[はや]く家[いえ]に帰[かえ]って！', '정말… 얼른 집에 가 봐!', 'B'],
    ['ごめん！ 先[さき]に学校[がっこう]へ行[い]ってて。', '미안! 먼저 학교에 가 있어.', 'A'],
  ],
};
