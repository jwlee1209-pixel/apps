// ───────────────────────── 이탈리아어: 낱말의 꼴, 세기, 때 ─────────────────────────
// il caffè · l'acqua:f~ · gli asciugamani+ · la stazione · lo scontrino. 여럿 꼴은 /로 적거나 끝 글자로 만든다
const plIt = (w, f) => { const [a, ...r] = w.split(' '); return [/[àèéìòù]$/.test(a) || /[^aeiou]$/.test(a) ? a : /[cg]a$/.test(a) ? a.replace(/a$/, 'he') : /io$/.test(a) ? a.slice(0, -1) : /[cg]o$/.test(a) ? a.replace(/o$/, 'hi') : /a$/.test(a) ? a.slice(0, -1) + (f ? 'e' : 'i') : a.slice(0, -1) + 'i', ...r].join(' '); };
function nounOf(s) { const m = /^(?:(il|lo|la|i|gli|le) |(l)['’])([^/~+:]+)(?:\/([^~+:]+))?(?::([mf]))?([~+])?$/.exec(s.trim()) || ['', 'il', '', s.trim(), '', '', '']; const f = m[5] === 'f' || /^(?:la|le)$/.test(m[1] || ''), many = m[6] === '+' || /^(?:i|gli|le)$/.test(m[1] || ''), w = m[3].trim(); return { g: f ? 'f' : 'm', many, w, pl: many ? w : (m[4] || plIt(w, f)).trim(), mass: m[6] === '~', v: /^[aeiouàèéìòùh]/i.test(w), z: /^(?:s[bcdfgklmnpqrtvz]|z|gn|ps|pn|x|y)/i.test(w) }; }
function npOf(n, f = 'd') {
  const w = n.w, fe = n.g === 'f', art = fe ? (n.many ? 'le ' : n.v ? 'l’' : 'la ') : n.many ? (n.v || n.z ? 'gli ' : 'i ') : n.v ? 'l’' : n.z ? 'lo ' : 'il ';
  const join = pre => { const b = { a: ['al ', 'allo ', 'all’', 'ai ', 'agli ', 'alla ', 'all’', 'alle '], di: ['del ', 'dello ', 'dell’', 'dei ', 'degli ', 'della ', 'dell’', 'delle '], in: ['nel ', 'nello ', 'nell’', 'nei ', 'negli ', 'nella ', 'nell’', 'nelle '] }[pre]; return (fe ? (n.many ? b[7] : n.v ? b[6] : b[5]) : n.many ? (n.v || n.z ? b[4] : b[3]) : n.v ? b[2] : n.z ? b[1] : b[0]) + w; };
  if (f === 'b' || f === 'k') return w;
  if (/[ei]/.test(f)) return n.mass || n.many ? join('di') : (fe ? (n.v ? 'un’' : 'una ') : n.z ? 'uno ' : 'un ') + w;
  if (f === 't') return join('a');
  if (f === 'f') return join('di');
  if (f === 'w') return join('in');
  if (/[my]/.test(f)) return `${fe ? (n.many ? 'le mie' : 'la mia') : n.many ? 'i miei' : 'il mio'} ${w}`;
  return art + w;
}
const IT_CNT = { 병: ['una bottiglia', 'bottiglie'], 잔: ['un bicchiere', 'bicchieri'], 컵: ['una tazza', 'tazze'], 캔: ['una lattina', 'lattine'], 봉지: ['un sacchetto', 'sacchetti'], 조각: ['un pezzo', 'pezzi'], 인분: ['una porzione', 'porzioni'], 접시: ['un piatto', 'piatti'] };
const cntOf = (n, v, u) => { const c = IT_CNT[u], own = u === '잔' && !n.mass; return c && !own ? `${v === 1 ? c[0] : numWord(v) + ' ' + c[1]} di ${n.w}` : v === 1 ? npOf(n, 'e') : `${numWord(v)} ${n.pl}`; };
const IT_WD = { 월: 'lunedì', 화: 'martedì', 수: 'mercoledì', 목: 'giovedì', 금: 'venerdì', 토: 'sabato', 일: 'domenica' }, IT_MON_N = ['', 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
function whenOut(w) {
  const out = [], P = { 아침: 'mattina', 새벽: 'mattina presto', 오전: 'mattina', 점심: 'a mezzogiorno', 낮: 'a mezzogiorno', 정오: 'a mezzogiorno', 오후: 'pomeriggio', 저녁: 'sera', 밤: 'notte' }[w.part];
  if (w.day) out.push({ 오늘: 'oggi', 내일: 'domani', 모레: 'dopodomani', 글피: 'tra tre giorni', 어제: 'ieri', 그저께: 'l’altro ieri' }[w.day]);
  if (w.wd) out.push(IT_WD[w.wd] + (w.wk === '다음주' ? ' prossimo' : ''));
  if (w.span) out.push({ 다음주: 'la settimana prossima', 이번주말: 'questo fine settimana', 주말: 'nel fine settimana', 다음달: 'il mese prossimo' }[w.span]);
  if (w.d) out.push(`il ${w.d === 1 ? '1°' : w.d}${w.mo ? ' ' + IT_MON_N[w.mo] : ''}`);
  if (w.h === null) { if (P) out.push(out.length || /^a /.test(P) ? P : 'di ' + P.replace('pomeriggio', 'pomeriggio')); } else out.push(`${w.h === 1 || w.h === 13 && false ? 'all’' : 'alle '}${w.h}${w.m ? ':' + p2(w.m) : ''}`);
  return out.join(' ').replace(/^oggi mattina$/, 'stamattina').replace(/^oggi sera$/, 'stasera').replace(/^oggi notte$/, 'stanotte').replace(/^oggi pomeriggio$/, 'oggi pomeriggio');
}
const moneyOut = (v, u) => `${fmtIt(v)} ${{ 유로: 'euro', 원: 'won', 달러: 'dollari', 페소: 'pesos', 루피아: 'rupie' }[u]}`;
const numOf = n => ({ many: n.many, f: n.g === 'f' });
const placeTo = p => (p.kind === 'station' ? `alla stazione di ${p.fo}` : p.kind === 'airport' ? `all’aeroporto di ${p.fo}` : p.kind === 'centre' ? `in centro a ${p.fo}` : /^(?:Corea|Germania|Francia|Spagna|Austria|Svizzera|Italia|Inghilterra|Irlanda|Belgio|Olanda|Giappone|Cina|America|Messico|Argentina|Cile|Perù|Colombia|Brasile|Europa|Normandia|Indonesia|Toscana|Sicilia|Sardegna)/.test(p.fo) ? `in ${p.fo}` : `a ${p.fo}`);
const placeName = p => (p.kind === 'station' ? `la stazione di ${p.fo}` : p.kind === 'airport' ? `l’aeroporto di ${p.fo}` : p.kind === 'centre' ? `il centro di ${p.fo}` : p.fo);
Object.assign(LANG, { and: 'e', sorry: 'Scusi, ', sorryRe: /^(?:Mi scusi|Scusi|Scusa|Mi dispiace)[,.!]?\s*/i, keepCap: /^(?:Corea|Italia|Roma|Milano|Seul|Lei)\b/u, glue: s => s.replace(/(?<!\p{L})a il (?=\p{Ll})/gu, 'al ').replace(/(?<!\p{L})a la (?=\p{Ll})/gu, 'alla ').replace(/(?<!\p{L})a l’/gu, 'all’').replace(/(?<!\p{L})di il (?=\p{Ll})/gu, 'del ').replace(/(?<!\p{L})di la (?=\p{Ll})/gu, 'della ').replace(/(?<!\p{L})di l’/gu, 'dell’') });
