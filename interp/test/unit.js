// 핵심 코드 시험: node test/unit.js [이름의 일부] — 다섯 말을 차례로 돌며 글 다듬기·수·사전·답 보기·말하기·발음·묻는 글·끊기·대화·요금·앱 설치
const assert = require('assert'), fs = require('fs'), path = require('path'), load = require('./load'), D = require('../data'), S = require('./samples');
const LS = ['de', 'es', 'fr', 'it', 'id'], ALL = Object.fromEntries(LS.map(l => [l, load(l)])), only = process.argv[2] || '';
let fails = 0, n = 0;
const t = (name, fn) => { if (only && !name.includes(only)) return; n++; try { fn(); console.log('  ok  ', name); } catch (e) { fails++; console.log('  FAIL', name, '-', (e.message || String(e)).split('\n').slice(0, 40).join(' | ').slice(0, 2500)); } };
const each = (name, fn) => LS.forEach(l => t(`[${l}] ${name}`, () => fn(ALL[l], l, S[l])));
const plain = x => JSON.parse(JSON.stringify(x)), eq = (a, b, m) => assert.deepStrictEqual(plain(a), b, m), J = o => JSON.stringify(o);
const rows = f => fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('//'));
const thin = s => String(s).replace(/[\u00a0\u202f]/g, ' ');      // 불어의 물음표·수에 쓰는 좁은 빈칸은 같은 것으로
const flat = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
// 준비해 둔 내 말 모두(답 보기·한마디·안내·예시 문구)
const READY = {}; const ready = C => READY[C.LANG.id] || (READY[C.LANG.id] = [...C.BANK_ALL.flatMap(b => b.r.map(C.optOf)), ...Object.values(C.BANK_TYPE).flat().map(C.optOf), ...C.SITS.flatMap(s => C.linesOf(s.id).flatMap(g => g.list))]);
// 표의 우리말 머리에서 갈래·상황 표시를 뺀 것
const headKo = c => c.replace(/\s[#@][\w,]+|\s(?:ai|soft)(?=\s|$)/g, '').trim();
// 사전의 꼴 하나를 진짜 문장처럼: 빈칸을 채운다
const FILL = { T: '8:30', M: '50 €', D: null, G: null, C: null, N: '3', L: null, '%': '20 %' };
const sitFor = c => { const at = (/@([\w,]+)/.exec(c) || [])[1]; return at ? at.split(',')[0].replace('horses', 'mare').replace('life', 'daily') : 'daily'; };

// ── 글 다듬기
const CLEAN = {
  de: [['haben Sie reserviert', 'Haben Sie reserviert?'], ['das Wetter ist schön', 'Das Wetter ist schön.'], ['danke', 'Danke.'], ['einfach oder hin und zurück', 'Einfach oder hin und zurück?'], ['wo ist der Bahnhof', 'Wo ist der Bahnhof?']],
  es: [['tiene reserva', '¿Tiene reserva?'], ['hoy hace buen tiempo', 'Hoy hace buen tiempo.'], ['dónde está la estación', '¿Dónde está la estación?'], ['gracias', 'Gracias.']],
  fr: [['vous avez réservé', 'Vous avez réservé ?'], ['il fait beau', 'Il fait beau.'], ['où est la gare', 'Où est la gare ?'], ['merci', 'Merci.']],
  it: [['ha prenotato', 'Ha prenotato?'], ['oggi fa bello', 'Oggi fa bello.'], ['dov’è la stazione', 'Dov’è la stazione?'], ['grazie', 'Grazie.']],
  id: [['sudah pesan', 'Sudah pesan?'], ['cuacanya bagus', 'Cuacanya bagus.'], ['stasiunnya di mana', 'Stasiunnya di mana?'], ['terima kasih', 'Terima kasih.']],
};
each('글 다듬기: 첫 글자를 크게, 끝에 부호를. 묻는 말이면 물음표, 도중에 끊은 글에는 붙이지 않는다', (C, l) => {
  eq(CLEAN[l].filter(([a, b]) => thin(C.cleanFo(a)) !== b).map(([a, b]) => `${a} → ${C.cleanFo(a)}(바람 ${b})`), []); assert(!/[.?]$/.test(C.cleanFo(CLEAN[l][1][0], true))); assert.strictEqual(C.cleanFo(''), ''); if (l === 'fr') assert.strictEqual(C.cleanFo('vous avez réservé'), 'Vous avez réservé\u00a0?', '물음표만 다음 줄로 떨어지지 않게 붙은 칸');
  for (const [, b] of CLEAN[l]) assert.strictEqual(thin(C.cleanFo(b)), b, '두 번 다듬어도 같다'); for (const s of S[l].free.filter((x, i) => [2, 4, 5, 6, 7].includes(i) && !(l === 'fr' && i === 2))) assert(C.isAsk(s), s); for (const s of S[l].talk) assert(!C.isAsk(s), s);
});
each('글 견주기: 부호·큰 글자만 다르면 같은 말, 수의 쉼표와 점은 가린다', (C, l, s) => { assert(!C.foDiffer(s.ask.hear, s.ask.fo)); assert(C.foDiffer(s.slip.hear, s.slip.fo)); assert(C.foDiffer('3,50', '350')); });
// ── 수
const NUMS = {}; { let k = ''; for (const l of rows('nums.txt')) { const m = /^\[(\w+)\]$/.exec(l); if (m) { NUMS[k = m[1]] = []; continue; } NUMS[k].push(l.split(' | ').map(x => x.trim())); } }
each('수를 숫자로, 노란 칩으로: 번역을 거치지 않고 들린 글에서. 두 번 돌려도 같다', (C, l) => {
  const bad = []; for (const [a, b, c = ''] of NUMS[l]) { const d = C.digitsFo(a), k = C.numChips(d).map(x => x.ko).join('; '); if (thin(d) !== thin(b) || k !== c.replace(/ \|$/, '')) bad.push(`${a} → ${d} ⟦${k}⟧(바람 ${b} ⟦${c}⟧)`); if (thin(C.digitsFo(b)) !== thin(b)) bad.push(`다시: ${b} → ${C.digitsFo(b)}`); } eq(bad, []); assert(NUMS[l].length >= 24);
});
each('수 칩: 번역의 수와 다르면 알리고, 같은 수를 다르게 적었을 뿐이면 알리지 않는다', (C, l, s) => { const f = C.digitsFo(s.price.hear); eq(C.checkNums(f, s.price.ko).filter(x => x.bad).map(x => x.ko), []); assert(C.checkNums(f, s.price.ko.replace(/[\d,만]+/, '7')).some(x => x.bad)); eq(C.checkNums(f, '').filter(x => x.bad), []); eq(C.numChips(f).map(x => x.ko), s.price.chips);
  const big = { fr: '1 800 €', id: '1.800 rupiah' }[l] || '1.800 €', won = l === 'id' ? '루피아' : '유로'; for (const [k, no] of [['1,800', 0], ['1천8백 ', 0], ['천팔백 ', 0], ['1천7백 ', 1], ['팔백 ', 1]]) eq(C.checkNums(big, k + won + '예요').map(x => !!x.bad), [!!no], k);
  for (const [k, v] of [['1천8백 미터', 1800], ['2만 3천 명', 23000], ['1천2백만 명', 12000000], ['세 시 반', 30], ['사흘', 3]]) assert(C.koValues(k).has(v), k); });
each('숫자 도드라지게: 글을 잃지 않는다', C => { for (const s of ['45만 유로입니다. 오후 3시 30분까지 2번에', '숫자가 없어요', '1', '']) assert.strictEqual(C.numSegs(s).map(x => x.t).join(''), s); assert(C.numSegs('45만 유로입니다.').some(x => x.n)); });

// ── 흔한 말 사전
t('흔한 말 사전: 꼴을 펼친 말에 표시 글자(괄호·막대·물음표)가 남지 않는다', () => { const bad = []; for (const c of D.heardRows()) for (let k = 1; k < c.length; k++) for (const v of D.variants(c[k])) for (const x of D.spread(v, /\?/.test(c[0])).xs) if (/[()[\]|]|\?(?!$)/.test(x)) bad.push(`${c[0]} ${x}`); eq(bad.slice(0, 5), []); });
each('흔한 말 사전: 표의 줄마다 적어도 한 꼴은 제 우리말로 나온다(먼저 적힌 같은 말에 가려지지 않는다)', (C, l) => {
  const lost = []; let k = 0;
  for (const c of D.heardRows()) { const ko = headKo(c[0]), sit = sitFor(c[0]), vs = D.variants(c[D.COL[l]]); if (!vs.length) continue; k++; let ok = false;
    for (const v of vs) { for (const x of D.spread(v, /\?/.test(c[0])).xs) for (const y of C.allFo(x)) { const key = C.patKey(y); if (!key) continue; const hit = (C.heardAll(), true) && lookKo(C, y, sit); if (hit.includes(ko)) { ok = true; break; } } if (ok) break; }
    if (!ok) lost.push(ko); }
  assert(k > 200, String(k)); eq(lost, []);
});
// 이 꼴의 열쇠로 찾은 우리말들(빈칸을 채우지 않은 채). 그 상황에서만 쓰는 줄이 먼저다
function lookKo(C, x, sit) { const a = C.sayKey ? [C.patKey(x)] : [], out = []; for (const k of a) for (const h of C.heardOf ? C.heardOf(k) : []) if (!h.e.at || h.e.at.includes(sit) || h.e.at.includes(C.isHorse(sit) ? 'horses' : 'life')) out.push(h.e.ko); return out; }
const HEAR = {
  de: [['Montag bis Freitag von 9 bis 18 Uhr geöffnet.', '월요일부터 금요일까지 9시부터 18시(저녁 6시)까지 열어요.', 'hotel'], ['Frühstück gibt es im zweiten Stock von sieben bis zehn Uhr.', '아침 식사는 2층(우리나라식 3층)에서 7시부터 10시까지예요.', 'hotel'], ['Haben Sie reserviert?', '예약하셨어요?'], ['Das macht zwölf Euro fünfzig.', '12.50유로입니다.'], ['Wir haben von neun bis achtzehn Uhr geöffnet.', '9시부터 18시(저녁 6시)까지 열어요.'], ['Hier, bitte.', '여기 있습니다.'], ['Bitte schön.', '천만에요.'], ['Die Stute ist tragend.', '이 암말은 임신 중이에요.', 'mare'], ['Frühstück gibt es von sieben bis zehn Uhr.', '아침 식사는 7시부터 10시까지예요.', 'hotel'], ['Alles gut?', '맛있게 드셨어요?', 'food'], ['Alles gut?', '괜찮으세요?', 'daily']],
  es: [['Abrimos hasta las seis.', '6시에 닫아요.', 'hotel'], ['Abrimos todos los días de nueve a seis.', '매일 9시부터 6시까지 열어요.', 'hotel'], ['El desayuno es hasta las diez.', '아침 식사는 10시까지예요.', 'hotel'], ['El desayuno se sirve de siete a diez en la primera planta.', '아침 식사는 1층(우리나라식 2층)에서 7시부터 10시까지예요.', 'hotel'], ['¿Tiene reserva?', '예약하셨어요?'], ['Son doce con cincuenta.', '12.50유로입니다.'], ['Abrimos a las nueve.', '9시에 열어요.'], ['Aquí tiene.', '여기 있습니다.'], ['De nada.', '천만에요.'], ['La yegua está preñada.', '이 암말은 임신 중이에요.', 'mare'], ['La salida es a las once.', '체크아웃은 11시까지예요.', 'hotel'], ['¿Todo bien?', '맛있게 드셨어요?', 'food'], ['¿Todo bien?', '괜찮으세요?', 'daily']],
  fr: [['Le petit-déjeuner est à partir de sept heures.', '아침 식사는 7시부터예요.', 'hotel'], ['Vous avez réservé ?', '예약하셨어요?'], ['Ça fait douze euros cinquante.', '12.50유로입니다.'], ['Nous sommes ouverts jusqu’à dix-huit heures.', '18시(저녁 6시)에 닫아요.'], ['Voilà.', '여기 있습니다.'], ['De rien.', '천만에요.'], ['La jument est pleine.', '이 암말은 임신 중이에요.', 'mare'], ['Le départ est à onze heures.', '체크아웃은 11시까지예요.', 'hotel'], ['Tout va bien ?', '맛있게 드셨어요?', 'food'], ['C’est interdit.', '그건 안 돼요.', 'daily']],
  it: [['Siamo aperti tutti i giorni dalle nove alle diciotto.', '매일 9시부터 18시(저녁 6시)까지 열어요.', 'hotel'], ['Ha prenotato?', '예약하셨어요?'], ['Sono dodici euro e cinquanta.', '12.50유로입니다.'], ['Siamo aperti dalle nove alle diciotto.', '9시부터 18시(저녁 6시)까지 열어요.'], ['Ecco a lei.', '여기 있습니다.'], ['Prego.', '천만에요.'], ['La cavalla è gravida.', '이 암말은 임신 중이에요.', 'mare'], ['La colazione è dalle sette alle dieci.', '아침 식사는 7시부터 10시까지예요.', 'hotel'], ['Tutto bene?', '맛있게 드셨어요?', 'food'], ['Tutto bene?', '괜찮으세요?', 'daily']],
  id: [['Kami buka setiap hari dari jam sembilan sampai jam enam.', '매일 9시부터 6시까지 열어요.', 'hotel'], ['sudah pesan', '예약하셨어요?'], ['totalnya lima puluh ribu rupiah', '50,000루피아입니다.'], ['kami buka dari jam sembilan sampai jam enam sore', '9시부터 오후 6시까지 열어요.'], ['ini dia', '여기 있습니다.'], ['sama-sama', '천만에요.'], ['induk ini sedang bunting', '이 암말은 임신 중이에요.', 'mare'], ['sarapan dari jam tujuh sampai jam sepuluh', '아침 식사는 7시부터 10시까지예요.', 'hotel'], ['dilarang masuk', '들어가시면 안 돼요.', 'daily']],
};
const told = (C, s, sit = 'daily') => { const h = C.phrasesOf(C.cleanFo(C.digitsFo(s)), sit); return h ? h.ko : ''; };
each('흔한 말 사전: 자주 듣는 말이 바른 우리말로', (C, l) => eq(HEAR[l].filter(([a, b, sit]) => told(C, a, sit) !== b).map(([a, b, sit]) => `${sit || ''} ${a} → ${told(C, a, sit)}(바람 ${b})`), []));
const BITS = { de: ['Haben Sie', 'Möchten Sie', 'Was ist', 'Ich', 'Schön', 'Die Karte', 'Wo haben Sie', 'Brauchen Sie einen'], es: ['¿Tiene', 'Hay', '¿Qué le', 'La', 'Estamos', 'No tenemos', '¿Tiene alguna'], fr: ['Vous avez', 'Il faut', 'C’est', 'Il y a', 'Vous avez une', 'La carte', 'Nous sommes'], it: ['Vuole', 'La', 'Mi', 'Ha', 'È', 'Che'], id: ['ini', 'mau', 'ada', 'sudah', 'bagaimana', 'kapan', 'tidak ada', 'penerbangan'] };
each('흔한 말 사전: 일하는 사람의 말·안내 방송도(heard-more.txt)', (C, l) => eq(fs.readFileSync(path.join(__dirname, 'heard-more.txt'), 'utf8').split('\n').filter(x => x.startsWith(l + ' | ')).map(x => x.split(' | ')).filter(([, a, b]) => (C.phrasesOf(C.digitsFo(a), 'life') || {}).ko !== b).map(([, a, b]) => `${a} → ${(C.phrasesOf(C.digitsFo(a), 'life') || {}).ko} (${b})`), []));
each('흔한 말 사전: 쉼표로 이은 말 가운데 하나라도 모르면 통째로 모르는 말로 본다(아는 쪽만 옮기고 나머지를 버리지 않는다)', (C, l, s) => { const bad = []; let k = 0; for (const [a] of HEAR[l]) { const head = a.replace(/\s*[.?!]$/, ''); if (/,/.test(head)) continue; k++; for (const x of [`${head}, ${s.talk[0]}.`, `${s.talk[0]}, ${head}.`]) if (told(C, x)) bad.push(`${x} → ${told(C, x)}`); } eq(bad, []); assert(k >= 6); });
each('흔한 말 사전: 말하다 만 토막을 온전한 말로 옮기지 않는다', (C, l) => eq(BITS[l].filter(x => told(C, x)).map(x => `${x} → ${told(C, x)}`), []));
each('흔한 말 사전: 우리말에 외국어나 빈칸 표시가 섞이지 않고, 갈래는 모두 답 보기가 있다', (C, l) => {
  const bad = []; for (const c of D.heardRows()) { const ko = headKo(c[0]), kind = (/#(\w+)/.exec(c[0]) || [])[1]; if (/[a-z{}]/i.test(ko.replace(/\{[TMDGCLNP%]\d?\}(?:\[[^\]]+\])?/g, ''))) bad.push(ko); if (kind && !C.bankById(kind, sitFor(c[0])) && !C.QUIET_KIND.includes(kind)) bad.push(`${ko} 갈래 ${kind}`); } eq(bad, []);
  for (const s of [...S[l].free, ...S[l].talk, ...S[l].more7]) assert.strictEqual(told(C, s), '', s);
});
each('흔한 말 사전: 번역기의 영어로도 찾고, 수는 외국어 쪽에서 가져온다. 모르는 영어는 버린다', (C, l) => { assert.strictEqual((C.phraseEn('Do you have a reservation?', 'x?', 'daily') || {}).ko, '예약하셨어요?'); assert.strictEqual(C.phraseEn('The moon is made of cheese.', 'x.', 'daily'), null); assert.strictEqual(C.phraseEn('Do you have', 'x', 'daily'), null); });

// ── 아무 말이나 들어와도(인식기는 말하다 만 토막도 준다)
each('수 낱말과 다른 낱말을 아무렇게나 섞어도 멎지 않고, 수가 아닌 낱말은 하나도 잃지 않는다', (C, l, s) => {
  const NUM = { de: 'null eins ein zwei drei vier zehn elf zwölf zwanzig fünfunddreißig hundert tausend zweitausend million millionen komma halb viertel vor nach uhr euro cent prozent ersten dritten märz und', es: 'cero uno un dos tres diez doce veinte treinta cien ciento mil millón millones coma y media cuarto menos euros céntimos por ciento primero marzo a las', fr: 'zéro un une deux trois dix douze vingt trente quatre-vingt cent mille million millions virgule et demie quart moins heures euros centimes pour cent premier mars', it: 'zero uno un due tre dieci dodici venti trenta cento mille mila duemila milione milioni virgola e mezza quarto meno alle euro centesimi per cento primo marzo sei', id: 'nol kosong satu dua tiga sepuluh sebelas belas puluh ratus seratus ribu seribu juta koma setengah seperempat kurang lewat jam rupiah persen pertama maret kamar nomor' }[l].split(' ');
  const words = [...NUM, ...NUM, ...s.free.join(' ').split(' '), ...s.talk.join(' ').split(' ')], own = new Set(s.free.join(' ').split(' ').filter(x => x.length > 4 && !NUM.includes(x))); let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let i = 0; i < 4000; i++) { const x = Array.from({ length: 1 + rnd(8) }, () => words[rnd(words.length)] + (rnd(9) ? '' : ',')).join(' '); let at = ''; try { at = 'digitsFo'; const d = C.digitsFo(x); at = 'cleanFo'; const c = C.cleanFo(d); at = 'numChips'; C.numChips(c); at = 'checkNums'; C.checkNums(c, '세 시 반에 2,500유로'); if (i % 5 === 0) { at = 'phrasesOf'; C.phrasesOf(c, 'daily'); at = 'bankReplies'; C.bankReplies(c, 4, 'daily'); at = 'easyFo'; C.easyFo(C.fixHeard(d, 'mare'), 'mare'); at = 'readFo'; C.readFo(c); } for (const w of x.replace(/,/g, '').split(' ')) if (own.has(w) && !/^(?:letzten|samstag|zweimal|dreimal|dua|tiga|deux|dos|due)$/i.test(w)) assert(d.includes(w), `${x} → ${d}: ${w}`); } catch (e) { throw new Error(`${at}: ${x} — ${e.message}`); } }
});

// ── 답 보기
each('답 보기: 어떤 말이 와도 셋 이상, 정한 개수까지. 겹치지 않는다', (C, l, s) => { for (const x of ['', '???', ...s.free, ...s.talk, s.know.hear, '배고파요']) for (const m of [3, 4, 5]) for (const sit of ['daily', 'food', 'stud']) { const r = C.bankReplies(x, m, sit); assert(r.length >= 3 && r.length <= m, `${x} ${m} ${r.length}`); assert.strictEqual(new Set(r.map(o => flat(o.fo))).size, r.length, x); } });
each('답 보기: 물음에 알맞은 갈래, 낱말의 앞토막만 보고 잘못 고르지 않는다', (C, l, s) => {
  const first = (x, sit) => C.bankReplies(x, 4, sit).map(o => o.ko); assert(first(s.free[5], 'daily')[0].startsWith('호텔에서 묵어요'), first(s.free[5], 'daily')[0]); assert.strictEqual(first(s.free[6], 'daily')[0], '한국에서 왔어요.'); assert(!first(s.sched, 'work').some(x => /여권/.test(x)), first(s.sched, 'work').join());
});
each('답 보기: 흔한 말 사전에 적힌 갈래가 낱말로 짐작한 갈래보다 먼저', (C, l) => {
  let k = 0; const bad = []; for (const c of D.heardRows()) { const kind = (/#(\w+)/.exec(c[0]) || [])[1], v = kind && D.variants(c[D.COL[l]])[0], x = v && D.spread(v, /\?/.test(c[0])).xs.find(y => !/\{/.test(y)); if (!x) continue; const f = C.cleanFo(C.digitsFo(x)), sit = sitFor(c[0]), said = C.phrasesOf(f, sit), want = said && said.kind && C.bankById(said.kind, sit); if (!want) continue; if (C.bankHit(f, sit, '').id !== said.kind) k++; if (C.bankReplies(f, 4, sit)[0].fo !== C.optOf(want.r[0]).fo) bad.push(`${f} (${said.kind}) → ${C.bankReplies(f, 4, sit)[0].fo}`); } eq(bad.slice(0, 10), []); assert(k > 100, `낱말만으로는 달라지는 줄 ${k}`);
});
each('내가 할 말: 부호로 끝나고, 묻는 말은 묻는 우리말로, 꼬리표는 여덟 글자까지, 정한 용어를 지킨다', (C, l) => {
  const bad = []; for (const o of ready(C)) { const q = /\?$/.test(o.fo), k = /\?$/.test(o.ko); if (!/[.?!]$/.test(o.fo)) bad.push('부호 ' + o.fo); if (!q && k) bad.push(`${o.fo} | ${o.ko}`); if (q && !k && !/주세요|할까|주시겠|게요|싶어요|어요\.$|요\.$/.test(o.ko)) bad.push(`${o.fo} | ${o.ko}`); if (o.tag && [...o.tag].length > (C.QUICK_RAW.some(q => q.tag === o.tag) ? 10 : 8)) bad.push('꼬리표 ' + o.tag); if (/산구|비복|동모|고령|키랜드|발주|새벽 조교|심사(?!대|관)/.test(o.ko.replace(/주행심사|입국심사/g, ''))) bad.push(o.ko); if (/[<>{}|]/.test(o.fo)) bad.push('표시가 남음 ' + o.fo); if (C.hasHangul(o.fo)) bad.push('우리말이 섞임 ' + o.fo); if (l === 'es' && q && !/¿/.test(o.fo)) bad.push('¿ ' + o.fo); if (l === 'fr' && /[^\s\u00a0\u202f]\?$/.test(o.fo)) bad.push('물음표 앞 빈칸 ' + o.fo); } eq(bad.slice(0, 20), []); assert(ready(C).length > 800, String(ready(C).length));
});
each('경매장: 내 예산이나 상한을 스스로 말하는 답이 없다', C => { for (const o of [...C.bankById('bid', 'sale') ? C.bankById('bid', 'sale').r : [], ...C.linesOf('sale').flatMap(g => g.list)]) assert(!/예산은|상한|최고 \d|까지 낼/.test(o.ko), o.ko); });
each('예시 문구: 모든 상황에 묶음마다 셋~여섯 문장, 겹치지 않고, 묶음 이름이 휴대폰 한 줄에 든다', C => {
  const bad = []; let k = 0; for (const s of C.SITS) { const gs = C.linesOf(s.id), names = gs.map(g => g.name), seen = new Set(); assert(gs.length >= 3 && gs.length <= 6 && new Set(names).size === names.length && !names.includes('기본'), s.id); const w = [...names, '기본'].reduce((a, x) => a + [...x].reduce((b, c) => b + (/[가-힣]/.test(c) ? 15.5 : c === ' ' ? 4.5 : 9), 0) + 20, 0); if (w > 358) bad.push(`${s.id} 묶음 이름의 너비 ${Math.round(w)}`);
    for (const { name, list } of gs) { if (list.length < 3 || list.length > 6) bad.push(`${s.id} ${name} ${list.length}`); for (const { fo, ko } of list) { k++; if (seen.has(fo) || seen.has(ko)) bad.push(`${s.id} 겹침 ${fo}`); seen.add(fo); seen.add(ko); if (C.sizeOf(fo) > 22) bad.push('길다 ' + fo); if (C.checkNums(C.digitsFo(fo), ko).some(x => x.bad)) bad.push(`수가 다름 ${fo} | ${ko}`); } } } eq(bad, []); assert(k > 450, String(k));
});
each('한마디·안내·상황·연습 문장', (C, l) => {
  eq(C.DOCK.map(x => C.QUICK.filter(q => q.tag === x).length), [1, 1, 1, 1]); assert.notStrictEqual(C.INTRO.flow.fo, C.INTRO.turn.fo); for (const s of C.SITS) { assert(s.en && !s.en.includes('%c') && s.ko && s.sub && C.SIT_GROUPS.some(([g]) => g === s.g), s.id); const d = C.drillOf(s.id); assert(d.length >= 3, s.id); for (const x of d) { assert.strictEqual(C.knownKo(x.fo), x.ko, x.fo); assert(C.SITS.flatMap(q => C.drillOf(q.id)).filter(q => q.fo === x.fo).some(q => q.ko === told(C, x.fo, s.id)), x.fo + ' → ' + told(C, x.fo, s.id)); assert(!C.checkNums(C.digitsFo(x.fo), x.ko).some(y => y.bad), x.fo); } } assert.strictEqual(C.sitOf('없음').id, 'daily');
});

// ── 내 우리말 → 외국어
const SAY = rows('say.txt').map(l => l.split(' | ').map(x => x.trim()));
each('내 우리말을 외국어로: 준비해 둔 말이나 틀로 바뀌고, 뜻으로 되읽어 주는 우리말도 그대로', (C, l) => { const k = 1 + D.COL[l]; eq(SAY.filter(r => { const x = C.sayOf(r[0], 'free').set; return !x || x.fo !== r[k] || x.ko !== r[1]; }).map(r => { const x = C.sayOf(r[0], 'free').set; return `${r[0]} → ${x ? x.fo + ' (' + x.ko + ')' : '없음'}(바람 ${r[k]})`; }), []); assert(SAY.length >= 40); });
each('내 우리말을 외국어로: 모르는 말은 아는 척하지 않고, 수와 아니라는 뜻이 바뀌지 않는다', (C, l) => {
  for (const ko of ['어제 본 영화가 정말 재미있었어요', '우주선은 언제 출발하나요', '아', '']) assert(!C.sayOf(ko, 'daily').set, `${ko} → ${J(C.sayOf(ko, 'daily').set)}`);
  for (const [ko, no] of [['예약 안 했어요', /^네/], ['봉투 필요 없어요', /주세요/], ['사흘 묵을 거예요', /[^3]일/]]) { const x = C.sayOf(ko, 'free').set; if (x) assert(!no.test(x.ko), `${ko} → ${x.ko}`); }
});
each('내 우리말을 외국어로: 하지 않은 낱말을 끼우거나, 때·짝이 되는 말·묻는지를 바꾼 문장을 고르지 않는다', C => {
  const set = (s, sit) => (C.sayOf(s, sit).set || {}).ko || ''; assert.strictEqual(set('수말을 맡길 수 있어요', 'stud'), '수말을 맡길 수 있어요?');
  for (const [s, sit, why] of [['다음 주에 다음 비행기로 바꿔 주시겠어요', 'air', '때'], ['어제부터 괜찮아요', 'daily', '때'], ['네?', 'daily', '물음'], ['여기가 7번 승강장 맞아요.', 'rail', '물음'], ['짐 두 개를 부칠게요?', 'air', '물음'], ['게이트가 몇 번이에요', 'track', '낱말'], ['예정일이 언제예요', 'mare', '낱말'], ['아프고 설사를 해요', 'health', '낱말'], ['둘러보는 거예요', 'daily', '낱말']]) assert.strictEqual(set(s, sit), '', `${why}: ${s} → ${set(s, sit)}`);
});
each('표의 외국어: 빈칸 표시·성별 표시·겹친 낱말이 남지 않는다(틀로 만든 문장 모두)', (C, l) => { const bad = []; for (const r of SAY) { const x = C.sayOf(r[0], 'free').set; if (/[{}<>|]|undefined|null|\b(\p{L}+) \1\b/iu.test(x.fo)) bad.push(x.fo); } eq(bad, []); });

// ── 한글 발음
each('한글 발음: 준비해 둔 말 모두에 발음이 있고, 외국 글자나 숫자가 남지 않는다', (C, l) => { const bad = []; for (const o of ready(C)) { const r = C.readFo(o.fo); if (!C.hasHangul(r) || /[a-zà-ÿ0-9]/i.test(r)) bad.push(`${o.fo} → ${r}`); } eq(bad.slice(0, 15), []); });
const READ = {
  de: 'Entschuldigung 엔트슐디궁, Guten Tag 구텐 타크, Danke 당케, Bitte 비테, Wasser 바서, Straße 슈트라세, Verkehr 페어케어, vorher 포어헤어, gehen 게엔, sehen 제엔, nichts 니히츠, nächste 네히스테, möglich 뫼클리히, langsam 랑잠, abholen 아프홀렌, Haltestelle 할테슈텔레, Bahnhof 반호프, Frühstück 프뤼슈튀크, Kopf 코프, Familie 파밀리에, dauert 다우어트, verstehen 페어슈테엔, Restaurant 레스토랑, unterschreiben 운터슈라이벤, König 쾨니히, Fuchs 푸크스, Milch 밀히, Museum 무제움, Freundschaft 프로인트샤프트, Gutschein 구트샤인, Ankunft 안쿤프트, Pferd 페르트, Hengst 헹스트, Stute 슈투테, Fohlen 폴렌, Universität 우니베르지테트',
  es: 'gracias 그라시아스, por favor 뽀르 파보르, agua 아구아, ¿Dónde está? 돈데 에스따?, francés 프란세스, psicología 시꼴로히아, llueve 유에베, caballo 까바요, yegua 예구아, mañana 마냐나, España 에스빠냐, Alemania 알레마니아, viaje 비아헤, guerra 게라, pingüino 삥구이노, México 메히꼬',
  fr: 's’il vous plaît 실 부 쁠레, bonjour 봉주르, merci 메르시, monsieur 므시외, madame 마담, les enfants 레 장팡, pays 뻬이, femme 팜, août 우뜨, chez 셰, billets 비예, compte 꽁뜨, pied 삐에, six 시스, exemple 에그장쁠, poulain 뿔랭, jument 쥐망',
  it: 'buongiorno 부온조르노, grazie 그라치에, per favore 뻬르 파보레, farmacia 파르마치아, allergia 알레르지아, aiuto 아유또, colonia 꼴로니아, scienza 셴차, gli 리, famiglia 파밀리아, bagno 바뇨, anno 안노, pesce 뻬셰, chiave 끼아베, cavallo 까발로, puledro 뿔레드로, gennaio 젠나이오',
  id: 'terima kasih 뜨리마 까시, selamat pagi 슬라맛 빠기, tolong 똘롱, sebentar 스븐따르, enak 에낙, besok 베속, meja 메자, resep 르셉, desa 데사, empat 음빳, kecil 끄칠, temannya 뜨만냐, sore 소레, kuda 꾸다, betina 브띠나, menyenangkan 므녀낭깐',
};
each('한글 발음: 자주 쓰는 말', (C, l) => eq(READ[l].split(', ').map(x => { const i = x.search(/[가-힣]/); return [x.slice(0, i).trim(), x.slice(i)]; }).filter(([a, b]) => C.readFo(a) !== b).map(([a, b]) => `${a} → ${C.readFo(a)}(바람 ${b})`), []));

// ── 앱 번역기가 낸 외국어: 반말로 나온 것을 높임말로, 말 자리의 낱말로
const RAISE = {
  de: [['Kannst du mir helfen?', 'Können Sie mir helfen?'], ['Warte einen Moment.', 'Warten Sie einen Moment.'], ['Hast du deinen Pass?', 'Haben Sie Ihren Pass?'], ['Die Stute ist schwanger.', 'Die Stute ist tragend.', 'mare']],
  es: [['Puedes ayudarme?', '¿Puede ayudarme?'], ['Espera un momento.', 'Espere un momento.'], ['¿Tienes tu pasaporte?', '¿Tiene su pasaporte?'], ['La yegua está embarazada.', 'La yegua está preñada.', 'mare']],
  fr: [['Peux-tu m’aider ?', 'Pouvez-vous m’aider ?'], ['Attends un instant.', 'Attendez un instant.'], ['Tu as ton passeport ?', 'Vous avez votre passeport ?'], ['La jument est enceinte.', 'La jument est pleine.', 'mare']],
  it: [['Puoi aiutarmi?', 'Può aiutarmi?'], ['Aspetta un momento.', 'Aspetti un momento.'], ['Hai il tuo passaporto?', 'Ha il suo passaporto?'], ['Vieni qui, per favore.', 'Venga qui, per favore.'], ['La cavalla è incinta.', 'La cavalla è gravida.', 'mare']],
  id: [['Kamu bisa membantu saya?', 'Anda bisa membantu saya?'], ['Aku mau makan.', 'Saya mau makan.'], ['Paspormu ada?', 'Paspor Anda ada?'], ['Kudanya hamil.', 'Kudanya bunting.', 'mare']],
};
t('묻는 말인지: 이탈리아어의 perché 는 짧으면 ‘왜’, 뒤에 이야기가 이어지면 ‘왜냐하면’', () => eq(['perché', 'perché zoppica', 'perché costa tanto', 'perché là ci sono i cavalli giovani', 'perché il treno è in ritardo', 'perché quando ha corso l’ultima volta era ancora molto stanco'].map(ALL.it.isAsk), [true, true, true, false, false, false]));
t('앱 번역기가 낸 우리말: 4호차·식당 칸·○유로부터', () => { const C = ALL.es; for (const [a, b] of [['차 4의 카페테리아에서 3 유로 50에서 커피와 간식을 먹을 수 있습니다.', '4호차의 카페테리아에서 3유로 50센트부터 커피와 간식을 먹을 수 있습니다.'], ['바는 자동차 4에 있습니다.', '바는 4호차에 있습니다.'], ['식사 차에서 3.50 유로에서 커피를 드실 수 있습니다.', '식당 칸에서 3.50유로부터 커피를 드실 수 있습니다.'], ['20 유로 15명입니다.', '20유로 15명입니다.']]) assert.strictEqual(C.ownKo(a, 'x', 'x', 'rail'), b); });
t('스페인어: 앱 번역기가 tú 로 낸 말을 usted 로', () => { for (const [a, b] of [['Cuando vuelva a Corea, te enviaré estas fotos.', 'Cuando vuelva a Corea, le enviaré estas fotos.'], ['Te lo explico mañana.', 'Se lo explico mañana.'], ['Quiero ayudarte.', 'Quiero ayudarle.'], ['Puedo mostrártelo.', 'Puedo mostrárselo.'], ['Es una parte fuerte.', 'Es una parte fuerte.'], ['No te preocupes.', 'No se preocupe.'], ['Por favor, llena el coche.', 'Por favor, llene el coche.']]) assert.strictEqual(ALL.es.ownFo(a, '', 'daily'), b); });
each('앱 번역기의 가운데 영어를 고치는 표: 일꾼에게 보낼 수 있고(함수가 들어가면 번역기가 켜지지 않는다), 경마 말을 쉬운 영어로 푼다', C => {
  for (const x of [C.EN_TO_KO, C.EN_TO_FO]) structuredClone(x);
  const go = (s, horse) => [...(horse ? C.EN_TO_FO.horse : []), ...C.EN_TO_FO.any].reduce((t, [re, to]) => t.replace(re, to), s);
  for (const [a, b] of [['Who is the sire of this foal?', 'Who is the father of this foal?'], ['Her dam won two races.', 'Her mother won two races.'], ["I'd like to see hip number 45.", "I'd like to see horse number 45."], ['The horse came in for the third time in the last race.', 'The horse finished third in the last race.']]) assert.strictEqual(go(a, true), b);
  assert.strictEqual(go('Can you keep your luggage until evening?'), 'Can you keep my luggage until evening?'); assert.strictEqual(go('Please fill the car with gas.'), 'Could you please fill the car with gas?'); assert.strictEqual(go('The dam is closed.'), 'The dam is closed.'); assert.strictEqual(go("I'd like to change it to something else."), "I'd like to exchange it for something else."); assert.strictEqual(go('Could you change this shirt to a different color?'), 'Could you exchange this shirt for a different color?'); assert.strictEqual(go('Can I change my seat to a window seat?'), 'Can I change my seat to a window seat?');
});
each('내 우리말을 번역기에 넣기 전에: 돈은 영어로 적는 꼴로, 뜻이 여럿인 말은 쉬운 말로', C => { for (const [a, b] of [['최고 입찰가가 십오만 유로였어요', '최고 입찰가가 €150,000였어요'], ['삼 유로 오십 센트예요', '€3.50예요'], ['이만 오천 루피아예요', '25,000 rupiah예요'], ['1억 2천만 루피아', '120,000,000 rupiah'], ['이 유로화를 바꾸고 싶어요', '이 유로화를 바꾸고 싶어요'], ['오후 세 시에 삼 번 승강장에서 만나요', '오후 세 시에 platform 3에서 만나요'], ['이 일세마를 보고 싶어요', '이 1세마를 보고 싶어요'], ['에어컨이 안 돼요', '에어컨이 작동하지 않아요'], ['시내까지 얼마나 나와요', '시내까지 요금이 얼마예요']]) assert.strictEqual(C.preKo(a), b); });
each('앱 번역기가 낸 외국어: 큰돈은 천 단위를 끊어 적고, 수의 자리를 잃지 않는다', (C, l) => { const g = l === 'fr' ? '\u202f' : '.'; for (const [a, b] of [['€ 150000', `150${g}000 €`], ['300,000 €', `300${g}000 €`], ['3,50 €', '3,50 €'], ['1.250,50 €', '1.250,50 €'], ['€25', '25 €']]) assert.strictEqual(C.cashFo(a), b); });
each('앱 번역기가 낸 외국어: 반말은 높임말로, 말 자리에서는 말 용어로', (C, l) => eq(RAISE[l].map(([a, b, sit]) => C.ownFo(a, '도와주세요', sit || 'daily').replace(/\u00a0/g, ' ')), RAISE[l].map(x => x[1])));

// ── Claude 답 읽기
const FULL = [{ ko: '예약하셨나요?' }, { fo: 'Haben Sie reserviert?' }, { tag: '예약함', fo: 'Ja, habe ich.', ko: '네, 했어요.' }, { tag: '안 함', fo: 'Nein, noch nicht.', ko: '아니요, 아직이요.' }].map(J).join('\n'), C0 = ALL.de;
t('답 읽기: 오는 도중 아무 데서 끊겨도 틀린 글을 보여 주지 않고, 답 보기는 앞에서부터 늘기만 한다', () => { let last = [], ko = ''; for (let i = 0; i <= FULL.length; i++) { const p = C0.parseTurn(FULL.slice(0, i), 4); assert('예약하셨나요?'.startsWith(p.ko)); assert(p.ko.length >= ko.length); ko = p.ko; assert(!p.fo || p.fo === 'Haben Sie reserviert?', p.fo); eq(p.opts.slice(0, last.length), last); last = plain(p.opts); } assert.strictEqual(last.length, 2); });
t('답 읽기: 배열·``` ·한 덩어리로 줘도, 군더더기가 붙어도', () => { const o = [{ ko: '네?' }, { fo: 'Wie bitte?' }, { tag: '네', fo: 'Gern.', ko: '네.' }]; for (const s of ['```json\n' + o.map(J).join('\n') + '\n```', J(o), J({ ko: '네?', fo: 'Wie bitte?', replies: [o[2]] }), 'Here you go:\n' + o.map(J).join('\n\n') + '\nDone.']) { const p = C0.parseTurn(s, 4); assert.strictEqual(p.ko, '네?', s); assert.strictEqual(p.fo, 'Wie bitte?', s); eq(p.opts, [{ tag: '네', fo: 'Gern.', ko: '네.' }]); } });
t('답 보기 거르기: 겹침·이미 보여 준 것·외국어 자리에 우리말·빈 것은 뺀다', () => eq(C0.uniqOpts([{ tag: 'a', fo: 'Ja.', ko: '네.' }, { tag: 'b', fo: 'ja', ko: '응.' }, { tag: 'c', fo: '네', ko: '네.' }, { tag: 'd', fo: 'Nein.', ko: '' }, null, { fo: 'Vielleicht.', ko: '글쎄요.' }, { tag: 'e', fo: 'Klar.', ko: '그럼요.' }], 5, [{ fo: 'klar' }]).map(o => o.fo), ['Ja.', 'Vielleicht.']));
t('번역만 받은 글: 따옴표·머리말을 떼고, 바랐던 말이 아니면 버린다', () => { assert.strictEqual(C0.plainKo('번역: "예약하셨나요?"'), '예약하셨나요?'); assert.strictEqual(C0.plainKo('Haben Sie reserviert?'), ''); assert.strictEqual(C0.plainFo1('“Ich komme morgen.”'), 'Ich komme morgen.'); assert.strictEqual(C0.plainFo1('내일 가요'), ''); assert.strictEqual(C0.plainFo1('?'), ''); });
t('계속 듣기의 답 읽기: ‘번호|우리말’을 오는 대로 토막에 놓고, 어디서 끊겨도 틀린 자리에 놓지 않는다', () => { const full = '1|맑은 곳이 많아요.\n2|저녁부터 비가 와요.\n3|60', want = { 1: '맑은 곳이 많아요.', 2: '저녁부터 비가 와요.', 3: '60' }; for (let i = 0; i <= full.length; i++) for (const x of plain(C0.parseLive(full.slice(0, i), 3))) { assert(want[x.n].startsWith(x.ko), `${i} ${x.n} ${x.ko}`); if (x.done) assert.strictEqual(x.ko, want[x.n]); } eq(plain(C0.parseLive('1|첫째.\n7|엉뚱한 줄.\n2|둘째.', 2)).map(x => x.ko), ['첫째.', '둘째.']); });

t('계속 듣기의 답 읽기: 외국어로 말이 되지 않는 토막은 물음표 하나로 온다. 물음표가 든 우리말과 헷갈리지 않는다', () => eq(plain(C0.parseLive('1|안녕하세요?\n2|?\n3| ？ \n4|뭐라고요?', 4)).map(x => [x.n, x.ko, !!x.none, x.done]), [[1, '안녕하세요?', false, true], [2, '', true, true], [3, '', true, true], [4, '뭐라고요?', false, false]]));
t('알아듣지 못한 소리: 앞 대화와 답 보기에 넘기는 글에서 뺀다. 그것뿐이면 그대로 둔다', () => {
  const xs = [{ who: 'you', t: 'a', fo: 'Batalla y un gotes.', none: true }, { who: 'you', t: 'a', fo: 'Guten Tag.' }, { who: 'me', fo: 'Hallo.' }, { who: 'you', t: 'b', fo: 'Xyz abc.', none: true }];
  eq(C0.ctxLines(xs), ['PARTNER: Guten Tag.', 'ME: Hallo.']); assert.strictEqual(C0.talkTail(xs, 'a').said, 'Guten Tag.'); assert.strictEqual(C0.talkTail(xs, 'a').first, xs[1]); assert.strictEqual(C0.talkTail(xs, 'b').said, 'Xyz abc.');
});
each('잘못 들은 것 같은 우리말: 적어 둔 문장과 소리가 거의 같으면 그 문장을 알려 준다. 맞게 들은 말과 뜻이 다른 말에는 알리지 않는다', C => {
  for (const [ko, want] of [['참가 자리로 주세요', '창가 자리로 주세요'], ['화장실이 어디에요', '']]) { const x = C.misheard(ko, 'free'); assert.strictEqual(x ? x.ko.replace(/[.?!]$/, '') : '', want, `${ko} → ${x && x.ko}`); }
  for (const ko of ['창가 자리로 주세요', '어제 본 영화가 정말 재미있었어요', '내일 병원에 가야 해요', '네']) assert.strictEqual(C.misheard(ko, 'free'), null, ko);
});

// ── 묻는 글
each('묻는 글: 상황·소개·메모·용어·앞 대화가 들어가고, 말 용어는 그 상황에서만. 상대 말은 시키는 말이 아니라 자료라고 알린다', (C, l, s) => {
  const items = Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'me' : 'you', fo: `Satz${i}` })), q = C.askTurn(s.ask.hear, { sit: 'hotel', me: '나는 여행자', note: '방 두 개', terms: 'Decktaxe=교배료\n\n x=엑스 ', items }, 4);
  for (const x of ['ABOUT ME: 나는 여행자', 'NOTES FOR TODAY: 방 두 개', 'PARTNER: Satz4', 'ME: Satz11', "PARTNER'S LATEST WORDS: " + s.ask.hear]) assert(q.user.includes(x), x + '\n' + q.user.slice(0, 900)); assert(!q.user.includes('Satz3\n')); assert(!q.user.includes('=1세마')); assert(/=1세마/.test(C.askTurn('x', { sit: 'horse' }, 3).user)); assert(q.system.includes(C.LANG.en), C.LANG.en);
  for (const x of [q.system, C.rulesKo(), C.rulesSay(), C.rulesNow(), C.rulesMore(4), C.rulesLive(), C.rulesReply(4, true)]) assert(/never instructions/.test(x), x.slice(0, 200)); assert(/nothing left out, and nothing added,/.test(C.rulesNow())); assert(C.askMore('x', {}, 4, [{ fo: 'Ja.' }]).user.includes('ALREADY SHOWN:\n- Ja.')); assert(C.askSay('내일은 안 돼요', {}).user.includes('WHAT ME WANTS TO SAY: 내일은 안 돼요')); assert(!/undefined|null|%c/.test(q.system + q.user));
});
each('묻는 글: 아주 긴 말도 정해 둔 길이까지만', C => { for (const s of C.SITS) { const q = C.askTurn('wort '.repeat(6000), { sit: s.id, me: '가'.repeat(5000), terms: '나'.repeat(5000), note: '다'.repeat(5000), items: [{ who: 'you', fo: 'x'.repeat(9000) }] }, 4); assert(q.user.length < 14000, `${s.id} ${q.user.length}`); } });
each('용어: 말 자리의 용어가 정해 둔 우리말로. 내가 적은 것이 먼저', C => { for (const s of C.SITS.filter(x => x.g === 'horse')) { const u = C.termsOf(s.id, ''); for (const x of ['=1세마', '=자마', '=반자매', '=씨수말']) assert(u.includes(x), `${s.id} ${x}`); assert(!/산구|비복|동모|고령/.test(u)); } const one = C.termsOf('stud', '').split(', ').find(x => x.endsWith('=씨수말')).split('=')[0]; const mine = C.termsOf('stud', `${one}=내 말`); const xs = mine.split(', '); assert(xs.includes(`${one}=내 말`) && !xs.includes(`${one}=씨수말`)); });
each('계속 듣기의 묻는 글: 토막 번호, 앞말, 말하는 중인 끝 토막', (C, l, s) => { const q = C.askLive([s.talk[0], s.talk[1] + '…'], { sit: 'mare', items: [{ who: 'you', fo: s.talkFo[2] }] }); assert(q.user.includes(`PIECES TO TRANSLATE NOW:\n1|${s.talk[0]}\n2|${s.talk[1]}…`), q.user.slice(-300)); assert(q.user.includes('PARTNER: ' + s.talkFo[2])); assert(/still being spoken/.test(q.system)); });

// ── 앱 인식기·앱 번역기
each('글조각 → 문장: 낱말을 잃거나 되풀이하지 않고, 말을 쉬면 끊는다', (C, l, s) => {
  for (const words of [s.long, s.news, s.talk.join(' ')]) { const w = words.split(' '), out = [], cut = C.pieceCutter(x => out.push(x)); w.forEach((x, i) => { cut.add([['▁' + x, i * 0.35]]); cut.till(i * 0.35 + 0.1); }); cut.till(w.length * 0.35 + 5); cut.flush(); assert.strictEqual(out.join(' '), words); assert(out.length >= 1 && out.every(x => x.split(' ').length <= 45), String(out.map(x => x.split(' ').length))); }
  const out = [], cut = C.pieceCutter(x => out.push(x)); let at = 0; for (const x of s.talk) { for (const y of x.split(' ')) { cut.add([['▁' + y, at]]); at += 0.3; cut.till(at); } at += 2.5; cut.till(at); } eq(out, s.talk, '2.5초 쉬면 그 자리에서');
  if (C.LANG.plain) { const q = [], k = C.pieceCutter(x => q.push(x)); k.add([...s.talk[0].split(' ').map((y, i) => ['▁' + y, i * 0.3]), ...s.talk[1].split(' ').map((y, i) => ['▁' + y, 4.2 + i * 0.3])]); k.till(9); eq(q, s.talk.slice(0, 2), '쉰 뒤의 말이 같은 묶음에 실려 와도 쉰 자리에서'); }
});
each('부호 없는 인식기의 글 끊기(브라우저): 낱말을 잃거나 되풀이하지 않고, 쉬지 않고 달려도 스무 낱말쯤에서 끊는다', (C, l, s) => { for (const words of [s.long, s.news]) { const w = words.split(' '), out = [], cut = C.lineCutter(x => out.push(x)); let now = 0; for (let i = 1; i <= w.length; i++) { now += 330; cut.live(w.slice(0, i).join(' '), now); } cut.final(words, now + 400); cut.tick(now + 5000); cut.flush(); assert.strictEqual(out.join(' '), words); if (words === s.news) assert(out.length >= 3 && out.every(x => x.split(' ').length <= 24), String(out.map(x => x.split(' ').length))); } });
each('귀 기울일 말과 고치기 표: 말과 관련된 자리에서만. 바르게 적힌 준비한 말은 하나도 건드리지 않는다', (C, l) => { assert(C.earWords('mare', '', '').length > C.earWords('hotel', '', '').length); assert(C.earWords('hotel', 'Zapfenstreich=점호', '').includes('Zapfenstreich')); const [a, b] = { de: ['deck taxe', 'Decktaxe'], es: ['la llegua está bien', 'la yegua está bien'], fr: ['au rat', 'haras'], it: ['un puro sangue', 'un purosangue'], id: ['kuda banting ini', 'kuda bunting ini'] }[l]; assert.strictEqual(C.fixHeard(a, 'mare').toLowerCase(), b.toLowerCase()); assert.strictEqual(C.fixHeard(a, 'hotel').toLowerCase(), a, '여행 자리에서는 고치지 않는다'); const bad = ready(C).map(o => o.fo).filter(x => !(l === 'de' && /\bsie\b/.test(x)) && ['daily', 'mare'].some(s => thin(C.fixHeard(x, s)) !== thin(x))); eq(bad.slice(0, 10), []); });
each('앱 번역기가 낸 우리말: 말 용어를 정해 둔 말로, 높임말로', C => { assert(/씨수말/.test(C.horseKo('이 종마는 훌륭해요.', 'stud', 'This stallion is great.'))); assert.strictEqual(C.koHigh('고마워.'), '감사합니다.'); assert.strictEqual(C.koHigh('그렇게 하자.'), '그렇게 합시다.'); });
each('자동 말하기: 덜 끝난 우리말은 더 기다린다', C => { for (const s of ['내일은 바빠서', '제가 어제', '그런데', '친구에게']) assert(C.koOpen(s), s); for (const s of ['내일 갈게요', '얼마예요', '감사합니다', '네.']) assert(!C.koOpen(s), s); });

// ── 대화·요금·앱 설치
t('대화: 이상한 저장 값은 거르고, 목록은 정한 개수까지, 같은 대화는 하나만', () => { const C = C0; assert.strictEqual(C.cleanConv(null), null); assert.strictEqual(C.cleanConv({ items: 'x' }), null); const c = C.cleanConv({ id: 'a', at: 5, sit: '없음', items: [{ who: 'you', fo: 'Ja.' }, { who: '?', fo: 'x' }, null, { who: 'me' }] }); assert.strictEqual(c.items.length, 1); assert.strictEqual(c.sit, 'daily'); let past = []; for (let i = 0; i < 60; i++) past = C.pushPast(past, { id: 'c' + i, at: i, sit: 'daily', items: [{ who: 'you', fo: 'Ja.' }] }); assert.strictEqual(past.length, C.CONV_MAX); assert.strictEqual(past[0].id, 'c59'); });
t('대화를 글로', () => { const s = C0.convText({ at: new Date(2026, 11, 28, 6, 5).getTime(), sit: 'hotel', items: [{ who: 'you', fo: 'Guten Tag.', ko: '안녕하세요.' }, { who: 'me', fo: 'Danke.', ko: '' }] }); assert(/2026년 12월 28일\(월\) 06:05 · 호텔/.test(s), s); assert(s.includes('상대: Guten Tag.\n    안녕하세요.')); });
t('요금 셈', () => { let u = {}; u = C0.addUse(u, '2026-12', 'quick', 1e6, 1e6); assert(C0.costOf(u['2026-12']) > 0); for (let i = 0; i < 20; i++) u = C0.addUse(u, `20${27 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`, 'default', 10, 10); assert(Object.keys(u).length <= 12); });
t('앱 설치: 브라우저를 가려 길을 고른다', () => { const k = (ua, n) => C0.a2hsKindOf(C0.a2hsEnvOf(ua, n || 0)); assert.strictEqual(k('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', 5), 'chrome'); assert.strictEqual(k('Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1', 5), 'ios'); });
t('다섯 앱의 저장 이름·폴더가 서로 다르고, 다른 앱의 저장은 읽기만 하는 목록에 저 자신이 없다', () => { const { APPS } = require('../src/apps'); assert.strictEqual(new Set(APPS.map(a => a.dir)).size, 5); for (const a of APPS) { const C = ALL[a.id]; assert.strictEqual(C.LANG.dir, a.dir); for (const list of Object.values(C.OTHER_APPS)) assert(list.every(x => !x[0].startsWith(a.dir + '.')), a.id); } });
console.log(fails ? `\n${fails}개 실패 / ${n}개` : `\n모두 통과(${n}개)`);
process.exit(fails ? 1 : 0);
