// ───────────────────────── 중국어 읽는 소리: 한자 → 병음 → 한글 ─────────────────────────
// 소리는 따로 적어 두지 않고 그때그때 만든다(03-han.js 의 표). Claude 가 준 답이든 직접 적은 말이든 같은 길로 읽는다
//  · 한글 발음은 여행 회화책처럼 한 글자씩 소리 나는 대로: 你好 니 하오, 多少钱 뚜어샤오 치엔. 1성·4성의 b d g j z zh 는 된소리로 적는다(실제로 그렇게 들린다)
//  · 땅·사람 이름을 우리말 문장에 넣을 때는 외래어 표기법(stdKo): 虹桥 훙차오, 望京 왕징
const HAN = new Map(), HAN_W = new Map();
for (const g of HAN_PY.split(' ')) { const m = /^([a-z]+\d)(.+)$/.exec(g); for (const c of m[2]) HAN.set(c, m[1]); }
const hanPut = (w, i, p) => { let a = HAN_W.get(w); if (!a) HAN_W.set(w, a = new Array([...w].length).fill('')); a[i] = p; };
for (const g of HAN_ALT.split('|')) { const [k, ...ws] = g.split(' '); for (const w of ws) [...w].forEach((c, i) => { if (c === k[0]) hanPut(w, i, k.slice(1)); }); }
for (const w of HAN_SOFT.split(' ')) { const n = [...w].length; if (!(HAN_W.get(w) || [])[n - 1]) hanPut(w, n - 1, '5'); }
const isHanzi = c => /[\u3400-\u4dbf\u4e00-\u9fff]/.test(c || '');
// 끝에 붙는 儿(날·쩔·디얼). 儿子·儿童·女儿 은 제 소리대로
const ER_AFTER = '这那哪会点玩事味花孩口同棍包座今明昨活头样名块条边份本面根盘罐伴劲空圈字门缝馅串杯瓶趟阵', ER_WORD = /^儿(?:子|童|科|女|媳|歌|戏|时|马)/;
const NUM_HAN = '〇零一二两三四五六七八九十百千万亿幺半几';
const ORD_NEXT = /^(?:月|号|楼|层|路|日|等|级|期|环|中|班|院|线|厅|单元|段|区|队|组|排|栋|幢|座(?!位))/;
// 글자마다의 소리. [{ c 글자, p 병음+성조(글자가 아니면 ''), er 앞 글자에 붙은 儿 인지 }]
function hanOf(text) {
  const cs = [...String(text || '')], out = [];
  for (let i = 0; i < cs.length;) {
    let hit = null, n = 1;
    if (isHanzi(cs[i])) for (n = Math.min(5, cs.length - i); n > 1; n--) { hit = HAN_W.get(cs.slice(i, i + n).join('')); if (hit) break; }
    if (!hit) { out.push({ c: cs[i], p: isHanzi(cs[i]) ? HAN.get(cs[i]) || '?' : '' }); i++; continue; }
    for (let k = 0; k < n; k++) { const base = HAN.get(cs[i + k]) || '?', p = hit[k]; out.push({ c: cs[i + k], p: !p ? base : p === '5' ? base.slice(0, -1) + '5' : p }); }
    i += n;
  }
  out.forEach((x, i) => {
    const a = out[i - 1] || { c: '', p: '' }, b = out[i + 1] || { c: '', p: '' }, rest = () => out.slice(i, i + 3).map(y => y.c).join('');
    if (x.c === '儿' && ER_AFTER.includes(a.c) && a.c && !ER_WORD.test(rest())) x.er = true;
    if (x.c === '不' && a.c !== '' && isHanzi(a.c) && b.c === '了' && !/[我你他她要就可也都]/.test(a.c)) { b.p = 'liao3'; }      // 去不了 (갈 수 없다)
    if (x.c === '地' && i > 1 && a.c === out[i - 2].c && /[慢轻好静悄缓]/.test(a.c)) x.p = 'de5';
    if (x.c === '喂' && !isHanzi(a.c) && !isHanzi(b.c)) x.p = 'wei2';                                                       // 전화 받을 때의 ‘여보세요’
  });
  out.forEach((x, i) => {                                                                                                   // 소리가 바뀌는 不·一
    const a = out[i - 1] || { c: '', p: '' }, b = out[i + 1] || { c: '', p: '' }, t = b.p.slice(-1);
    if (x.c === '不') x.p = t === '4' ? 'bu2' : /^(.)不\1$/.test(a.c + '不' + b.c) ? 'bu5' : 'bu4';
    if (x.c !== '一') return;
    if (a.c && a.c === b.c) { x.p = 'yi5'; return; }                                                                      // 看一看
    const num = NUM_HAN.includes(a.c) && a.c || a.c === '第' || b.c && NUM_HAN.replace(/[百千万亿半几]/g, '').includes(b.c);
    if (num || !b.p || ORD_NEXT.test(out.slice(i + 1, i + 4).map(y => y.c).join('')) || /[周期拜初]/.test(a.c)) x.p = 'yi1';
    else x.p = t === '4' || b.c === '个' ? 'yi2' : t === '5' ? 'yi1' : 'yi4';
  });
  return out;
}
// ── 병음 글: zhong1 → zhōng
const TONE_MARK = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
function markPy(p) {
  const t = +p.slice(-1), s = p.replace(/\d$/, '').replace(/v/g, 'ü');
  if (!(t >= 1 && t <= 4)) return s;
  const i = /[ae]/.test(s) ? s.search(/[ae]/) : s.includes('ou') ? s.indexOf('o') : Math.max(...['i', 'o', 'u', 'ü'].map(v => s.lastIndexOf(v)));
  return i < 0 ? s : s.slice(0, i) + TONE_MARK[s[i]][t - 1] + s.slice(i + 1);
}
// ── 한글: 첫소리 + 끝소리
const KO_INI = { b: 'ㅂ', p: 'ㅍ', m: 'ㅁ', f: 'ㅍ', d: 'ㄷ', t: 'ㅌ', n: 'ㄴ', l: 'ㄹ', g: 'ㄱ', k: 'ㅋ', h: 'ㅎ', j: 'ㅈ', q: 'ㅊ', x: 'ㅅ', zh: 'ㅈ', ch: 'ㅊ', sh: 'ㅅ', r: 'ㄹ', z: 'ㅈ', c: 'ㅊ', s: 'ㅆ' };
const KO_HARD = { ㅂ: 'ㅃ', ㄷ: 'ㄸ', ㄱ: 'ㄲ', ㅈ: 'ㅉ' };
const KO_FIN = { a: '아', o: '오', e: '어', ai: '아이', ei: '에이', ao: '아오', ou: '오우', an: '안', en: '언', ang: '앙', eng: '엉', ong: '옹', i: '이', ia: '이아', ie: '이에', iao: '이아오', iu: '이우', ian: '이엔', in: '인', iang: '이앙', ing: '잉', iong: '이옹', io: '이오', u: '우', ua: '우아', uo: '우어', uai: '우아이', ui: '우이', uan: '우안', un: '운', uang: '우앙', v: '위', ve: '위에', van: '위엔', vn: '윈', er: '얼' };
const KO_SOLO = { yi: '이', ya: '야', yo: '요', ye: '예', yai: '야이', yao: '야오', you: '요우', yan: '옌', yin: '인', yang: '양', ying: '잉', yong: '용', yu: '위', yue: '위에', yuan: '위엔', yun: '윈', wu: '우', wa: '와', wo: '워', wai: '와이', wei: '웨이', wan: '완', wen: '원', wang: '왕', weng: '웡', a: '아', o: '오', e: '어', ai: '아이', ei: '에이', ao: '아오', ou: '오우', an: '안', en: '은', ang: '앙', er: '얼', m: '음', n: '은', ng: '응', hm: '흠' };
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
// ㅇ 으로 시작하는 한글(이엔)의 첫소리를 바꾼다(티엔)
const withIni = (s, ini) => String.fromCharCode(s.charCodeAt(0) - 11 * 588 + CHO.indexOf(ini) * 588) + s.slice(1);
const splitPy = s => { const m = /^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])(.+)$/.exec(s); return m ? [m[1], /^[jqx]/.test(m[1]) ? m[2].replace(/^u/, 'v') : m[2]] : ['', s]; };
function pyKo(p, er) {
  const t = p.slice(-1), s = p.replace(/\d$/, ''), hard = t === '1' || t === '4';
  if (!s || s === '?') return '';
  if (KO_SOLO[s]) return er ? erKo(KO_SOLO[s]) : KO_SOLO[s];
  const [i, f] = splitPy(s);
  let ini = KO_INI[i], fin = KO_FIN[f];
  if (!ini || !fin) return '';
  if (hard) ini = KO_HARD[ini] || (i === 'x' && !/^(?:iao|iang)$/.test(f) ? 'ㅆ' : ini);
  if (f === 'i' && /^(?:z|c|s|zh|ch|sh|r)$/.test(i)) fin = '으';
  else if (i === 'sh') fin = { a: '야', ai: '야이', ao: '야오', an: '얀', ang: '양', e: '여', en: '연', eng: '영', ei: '예이', ou: '요우', u: '유', ua: '유아', uo: '유어', uai: '유아이', ui: '유이', uan: '유안', un: '윤', uang: '유앙' }[f] || fin;
  else if (i === 'zh') fin = { a: '야', ai: '야이', ao: '야오', an: '얀', ang: '양', ong: '웅' }[f] || fin;
  else if (i === 'ch' && f === 'ong') fin = '웅';
  else if (/^[gkh]$/.test(i) && /^ua/.test(f)) fin = { ua: '와', uai: '와이', uan: '완', uang: '왕' }[f];
  else if (i === 'l' && /^(?:ia|iang|iao)$/.test(f)) fin = { ia: '야', iang: '양', iao: '야오' }[f];
  else if (i === 'x' && /^(?:iang|iao)$/.test(f)) fin = { iang: '양', iao: '야오' }[f];                                   // 想 샹, 小 샤오
  const w = withIni(fin, ini);
  return er ? erKo(w) : w;
}
// 끝에 儿 이 붙은 소리: 哪儿 날, 点儿 디얼, 会儿 훨, 事儿 셜
function erKo(w) {
  const sp = { 후이: '훨', 스: '셜', 웨이: '월', 하이: '할', 콰이: '콸', 토우: '톨', 코우: '콜', 즈: '절', 쯔: '쩔' };
  if (sp[w]) return sp[w];
  const c = w.charCodeAt(w.length - 1) - 0xac00, end = c % 28, v = Math.floor(c / 28) % 21, z = w.slice(0, -1), put = (vowel, k) => z + String.fromCharCode(0xac00 + (Math.floor(c / 588) * 21 + vowel) * 28 + k);
  if (end === 4) return put(v === 5 ? 4 : v, 8);            // 안→알, 엔→얼, 완→왈
  if (!end && v !== 20) return put(v, 8);                   // 나→날, 쩌→쩔
  return w + '얼';
}
// 숫자 → 읽을 한자. n 정수(12자리까지)
const DIG = '零一二三四五六七八九';
function hanInt(n) {
  n = Math.floor(n);
  if (!(n >= 0) || n > 999999999999) return String(n);
  if (n < 10) return DIG[n];
  const four = (x, head) => { let s = '', gap = false; [1000, 100, 10, 1].forEach((u, k) => { const d = Math.floor(x / u) % 10; if (!d) { gap = gap || !!s; return; } s += (gap ? '零' : '') + (d === 1 && u === 10 && !s && head ? '' : d === 2 && u >= 1000 ? '两' : d === 2 && u === 100 ? '两' : DIG[d]) + ['千', '百', '十', ''][k]; gap = false; }); return s; };
  let out = '';
  for (const [u, name] of [[100000000, '亿'], [10000, '万'], [1, '']]) {
    const x = Math.floor(n / u) % 10000;
    if (!x) continue;
    out += (out && x < 1000 ? '零' : '') + (x === 2 && name ? '两' : four(x, !out)) + name;
  }
  return out;
}
const hanDigits = (s, phone) => [...s].map(c => (phone && c === '1' ? '幺' : DIG[+c])).join('');
const NUM_TWO = /^(?:点(?!\d)|个|位|块|元|毛|人|天|次|张|瓶|杯|间|份|匹|头|只|条|件|双|碗|盘|晚|岁|周(?!年)|小时|分钟|秒|公里|公斤|斤|米|站|家|辆|种|倍|包|盒|片|粒|颗|针|场|趟|遍|排(?!\d)|胎|年(?!\d)|百|千|万|亿|周岁)/;
// 글 속의 아라비아 숫자를 소리 나는 한자로(읽는 소리를 만들 때만 쓴다). 화면의 글은 그대로다
function sayNumsZh(text) {
  return String(text || '').replace(/(\d{1,2})[:：](\d{2})(?!\d)/g, (m, h, x) => `${+h === 2 ? '两' : hanInt(+h)}点${x === '00' ? '' : +x < 10 ? '零' + DIG[+x] + '分' : hanInt(+x) + '分'}`)
    .replace(/[¥￥]\s?(\d[\d,.]*)/g, '$1元').replace(/(\d+(?:\.\d+)?)\s?[%％]/g, (m, n) => '百分之' + n).replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/\d+(?:\.\d+)?/g, (m, at, all) => {
      const r = all.slice(at + m.length), l = all.slice(Math.max(0, at - 4), at), [a, b] = m.split('.');
      if (b) return (+a === 2 ? '二' : hanInt(+a)) + '点' + hanDigits(b);
      if (/^(?:110|119|120|122)$/.test(m) && !/^(?:块|元|个|人|米|公|斤|匹|头|张)/.test(r)) return hanDigits(m, true);
      if (/^\d{4}$/.test(m) && /^年/.test(r) || m[0] === '0' && m.length > 1) return hanDigits(m, m.length > 4);
      if (m.length > 7 || m.length >= 3 && (/^(?:号|房|室|路|次)/.test(r) || /(?:电话|手机|号码|房间|[A-Z])$/.test(l))) return hanDigits(m, true);
      if (m === '2' && NUM_TWO.test(r) && !/第$/.test(l)) return '两';
      return hanInt(+m);
    });
}
// ── 낱말로 묶기: 브라우저에 든 중국어 나누기(Intl.Segmenter)를 쓴다. 없으면 두 글자까지의 사전 낱말로만 묶는다. 的·了·吗 같은 말은 앞말에 붙인다
let segZh = null;
try { segZh = new Intl.Segmenter('zh', { granularity: 'word' }); } catch (e) { /* 없는 브라우저 */ }
const HAN_JOIN = new Set('航班 车次 检票 充值 左转 右转 带上 韩元 后备箱 入场 退税 打车 发车 退换 马掌 大赛 私下 票价 登机 中文 韩国人 中国人'.split(' '));   // 나머지는 뒤의 낱말 표들(33-place·34-phrase…)이 채운다
const ME_WORD = /^(?:[我你您他她它咱](?:们|俩|好|国)|他人)/;     // 브라우저는 ‘我是·您说·我还没’도 한 낱말로 묶는다 — 임자말은 떼어야 읽기 쉽다
const CLING = /^(?:[的地得了着过吗呢吧啊呀嘛们]|的话|[了的着过][吗吧呢])$/;
const FIX_WORD = /大概|好吃|好喝|一点儿|手术|有点(?![菜单餐])|晚点|韩元|微信|谢谢|吃药|比如说|什么样|种公马|公马|母马|一共|多大|便宜|卖完|填好|付好|太贵|流拍|退赛|楼梯/g;
function wordsZh(text) {
  const s = String(text || ''), out = [];
  const raw = segZh ? [...segZh.segment(s)].map(x => x.segment) : (() => { const a = [], cs = [...s]; for (let i = 0; i < cs.length;) { let n = 4; while (n > 1 && !HAN_W.has(cs.slice(i, i + n).join(''))) n--; a.push(cs.slice(i, i + n).join('')); i += n; } return a; })();
  if (raw.length > 1) {                                                                       // 브라우저가 자주 어긋나게 자르는 낱말(大|概要 → 大概|要)은 자리를 바로잡는다
    const cut = new Set(); let at = 0, m; for (const w of raw) cut.add(at += w.length);
    for (FIX_WORD.lastIndex = 0; (m = FIX_WORD.exec(s));) { if (m[0] === '晚点' && /[今昨明每当]/.test(s[m.index - 1] || '')) continue; cut.add(m.index); for (let k = 1; k < m[0].length; k++) cut.delete(m.index + k); cut.add(m.index + m[0].length); }
    raw.length = 0; at = 0; for (const k of [...cut].sort((a, b) => a - b)) if (k > at) { raw.push(s.slice(at, k)); at = k; }
  }
  const known = w => HAN_JOIN.has(w) || HAN_W.has(w);
  for (let i = 0; i < raw.length; i++) { const w = raw[i]; if (w.length > 1 && !known(w) && (/^[我你您他她它]/.test(w) ? !ME_WORD.test(w) : w[0] === '有' && NUM_HAN.includes(w[1]))) raw.splice(i++, 1, w[0], w.slice(1)); }
  for (let i = 0; i < raw.length; i++) {
    let w = raw[i];
    for (let k = Math.min(4, raw.length - i); k > 1; k--) { const j = raw.slice(i, i + k).join(''); if (known(j)) { w = j; i += k - 1; break; } }      // 앱이 아는 낱말(航站楼·配种费)은 나누지 않는다
    const z = out[out.length - 1] || '';
    if (CLING.test(w) && isHanzi(z.slice(-1)) || w[0] && NUM_HAN.includes(w[0]) && w[0] !== '半' && (z && NUM_HAN.includes(z.slice(-1)) || /^[A-Z]$/.test(z))) out[out.length - 1] += w; else out.push(w);
  }
  return out;
}
const LETTER_KO = { A: '에이', B: '비', C: '씨', D: '디', E: '이', F: '에프', G: '지', H: '에이치', I: '아이', J: '제이', K: '케이', L: '엘', M: '엠', N: '엔', O: '오', P: '피', Q: '큐', R: '알', S: '에스', T: '티', U: '유', V: '브이', W: '더블유', X: '엑스', Y: '와이', Z: '지' };
const LATIN_KO = { wifi: '와이파이', 'wi-fi': '와이파이', app: '앱', ok: '오케이', hello: '헬로우', logo: '로고', taxi: '택시', bar: '바', email: '이메일', sim: '심', size: '사이즈' };
const latinKo = w => LATIN_KO[w.toLowerCase()] || (/^[A-Z]{1,5}$/.test(w) ? [...w].map(c => LETTER_KO[c]).join('') : w);
// mode 'ko' 한글 · 'py' 병음
const readMemo = new Map();
function readZh(text, mode = 'ko') {
  const key = mode + text, had = readMemo.get(key);
  if (had !== undefined) return had;
  const s = sayNumsZh(text), H = hanOf(s), out = [];
  let i = 0;
  for (const w of wordsZh(s)) {
    const n = [...w].length, part = H.slice(i, i + n);
    i += n;
    if (part.some(x => x.p)) {
      let t = '';
      part.forEach((x, k) => {
        if (x.er) return;
        const er = !!(part[k + 1] && part[k + 1].er);
        if (!x.p) { if (/\S/.test(x.c) && !/[·‧]/.test(x.c)) t += /[A-Z]/.test(x.c) && mode !== 'py' ? LETTER_KO[x.c] : x.c; return; }
        if (/[A-Z]/.test((part[k - 1] || {}).c || '') && x.p !== '?') t += ' ';                            // G七十九·X光: 글자와 수를 띄운다
        if (x.p === '?') { t += x.c; return; }
        if (mode === 'py') { const y = markPy(x.p) + (er ? 'r' : ''); t += (t && /^[aeoāáǎàēéěèōóǒò]/.test(y) ? "'" : '') + y; } else t += x.c === '个' ? '거' : pyKo(x.p, er) || x.c;
      });
      const alone = part[0].er && out.length;                                                          // 낱말이 儿 로 시작하면(나누기가 어긋남) 앞 낱말에 붙인다
      if (alone) { const z = out.pop(); out.push(mode === 'py' ? z + 'r' : erKo(z)); if (t) out.push(t); } else out.push(t);
    } else if (/^[A-Za-z][\w'-]*$/.test(w)) out.push(mode === 'py' ? w : latinKo(w));
    else if (/\S/.test(w)) { const q = /[？?]/.test(w) ? '?' : /[。！!.；;]/.test(w) ? '.' : /[，,、：:]/.test(w) ? ',' : ''; if (q && out.length) { if (!/[?.,]$/.test(out[out.length - 1])) out[out.length - 1] += q; } else if (!q && !/^[“”‘’"'（）()《》…—\-·]+$/.test(w)) out.push(w); }
  }
  const r = out.join(' ').replace(/씨에 ?시에/g, '씨에씨에').replace(/\.$/, '').trim();
  if (readMemo.size > 1500) readMemo.clear();
  readMemo.set(key, r);
  return r;
}
// ── 땅·사람 이름을 외래어 표기법으로(문교부 고시, 중국어)
const STD_INI = { b: 'ㅂ', p: 'ㅍ', m: 'ㅁ', f: 'ㅍ', d: 'ㄷ', t: 'ㅌ', n: 'ㄴ', l: 'ㄹ', g: 'ㄱ', k: 'ㅋ', h: 'ㅎ', j: 'ㅈ', q: 'ㅊ', x: 'ㅅ', zh: 'ㅈ', ch: 'ㅊ', sh: 'ㅅ', r: 'ㄹ', z: 'ㅉ', c: 'ㅊ', s: 'ㅆ' };
const STD_FIN = { a: '아', o: '오', e: '어', ai: '아이', ei: '에이', ao: '아오', ou: '어우', an: '안', en: '언', ang: '앙', eng: '엉', ong: '웅', i: '이', ia: '야', ie: '예', iao: '야오', iu: '유', ian: '옌', in: '인', iang: '양', ing: '잉', iong: '융', u: '우', ua: '와', uo: '워', uai: '와이', ui: '우이', uan: '완', un: '운', uang: '왕', v: '위', ve: '웨', van: '위안', vn: '윈' };
const STD_SOLO = { yi: '이', ya: '야', yo: '요', ye: '예', yai: '야이', yao: '야오', you: '유', yan: '옌', yin: '인', yang: '양', ying: '잉', yong: '융', yu: '위', yue: '웨', yuan: '위안', yun: '윈', wu: '우', wa: '와', wo: '워', wai: '와이', wei: '웨이', wan: '완', wen: '원', wang: '왕', weng: '웡', a: '아', o: '오', e: '어', ai: '아이', ei: '에이', ao: '아오', ou: '어우', an: '안', en: '언', ang: '앙', er: '얼' };
const STD_FLAT = { 야: '아', 예: '에', 요: '오', 유: '우', 야오: '아오', 옌: '엔', 양: '앙', 융: '웅' };                      // ㅈ·ㅊ 뒤에서는 자·제·조·주
function stdSyl(p) {
  const s = p.replace(/\d$/, '');
  if (STD_SOLO[s]) return STD_SOLO[s];
  const [i, f] = splitPy(s), ini = STD_INI[i];
  let fin = STD_FIN[f];
  if (!ini || !fin) return '';
  if (f === 'i' && /^(?:z|c|s|zh|ch|sh|r)$/.test(i)) fin = '으';
  if (/^[jq]$/.test(i)) fin = STD_FLAT[fin] || fin;
  return withIni(fin, ini);
}
const stdKo = zh => hanOf(sayNumsZh(zh)).map(x => (x.er ? '' : x.p ? stdSyl(x.p) || x.c : x.c)).join('');
