// ───────────────────────── 스페인어: 낱말의 꼴, 세기, 때 ─────────────────────────
// el billete · la cuenta · el agua~ · las toallas+
const plEs = w => { const [a, ...r] = w.split(' '), p = /[aeiouáéó]$/.test(a) ? a + 's' : /z$/.test(a) ? a.replace(/z$/, 'ces') : /[íú]$/.test(a) ? a + 'es' : /s$/.test(a) && !/[áéíóú]s$/.test(a) ? a : a.replace(/[áéíóú](?=[ns]$)/, c => ({ á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' })[c]) + 'es'; return [p, ...r].join(' '); };
function nounOf(s) { const m = /^(el|la|los|las) ([^/~+]+)(?:\/([^~+]+))?([~+])?$/.exec(s.trim()) || ['', 'el', s.trim(), '', '']; const g = /^(?:la|las)$/.test(m[1]) ? 'f' : 'm', many = m[4] === '+' || /s$/.test(m[1]); return { g, many, w: m[2].trim(), pl: many ? m[2].trim() : (m[3] || plEs(m[2].trim())).trim(), mass: m[4] === '~' }; }
const ES_ART = { d: ['el', 'la', 'los', 'las'], e: ['un', 'una', '', ''], t: ['al', 'a la', 'a los', 'a las'], f: ['del', 'de la', 'de los', 'de las'], m: ['mi', 'mi', 'mis', 'mis'], w: ['en el', 'en la', 'en los', 'en las'] };
const npOf = (n, f = 'd') => { const k = { o: 'd', i: 'e', y: 'm' }[f] || f; return f === 'b' || f === 'k' || n.mass && k === 'e' ? n.w : squash(`${ES_ART[k][(n.g === 'f' ? 1 : 0) + (n.many ? 2 : 0)]} ${n.w}`); };
const ES_CNT = { 병: ['una botella', 'botellas'], 잔: ['un vaso', 'vasos'], 컵: ['una taza', 'tazas'], 캔: ['una lata', 'latas'], 봉지: ['una bolsa', 'bolsas'], 조각: ['un trozo', 'trozos'], 인분: ['una ración', 'raciones'], 접시: ['un plato', 'platos'] };
const wordEs = (v, g) => (v === 1 ? (g === 'f' ? 'una' : 'un') : numWord(v).replace(/uno$/, g === 'f' ? 'una' : 'ún'));
const cntOf = (n, v, u) => { const c = ES_CNT[u], own = u === '잔' && !n.mass; return c && !own ? `${v === 1 ? c[0] : wordEs(v, /a/.test(c[0].slice(0, 3)) ? 'f' : 'm') + ' ' + c[1]} de ${n.w}` : v === 1 ? npOf(n, 'e') : `${wordEs(v, n.g)} ${n.pl}`; };
const ES_WD = { 월: 'lunes', 화: 'martes', 수: 'miércoles', 목: 'jueves', 금: 'viernes', 토: 'sábado', 일: 'domingo' }, ES_MON_N = ['', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
function whenOut(w) {
  const out = [], am = /아침|오전|새벽/.test(w.part), P = am ? 'por la mañana' : /점심|낮|정오/.test(w.part) ? 'al mediodía' : w.part === '오후' ? 'por la tarde' : w.part ? 'por la noche' : '';
  if (w.day) out.push({ 오늘: 'hoy', 내일: 'mañana', 모레: 'pasado mañana', 글피: 'dentro de tres días', 어제: 'ayer', 그저께: 'anteayer' }[w.day]);
  if (w.wd) out.push((w.wk === '다음주' ? 'el próximo ' : 'el ') + ES_WD[w.wd]);
  if (w.span) out.push({ 다음주: 'la semana que viene', 이번주말: 'este fin de semana', 주말: 'el fin de semana', 다음달: 'el mes que viene' }[w.span]);
  if (w.d) out.push(`el ${w.d}${w.mo ? ' de ' + ES_MON_N[w.mo] : ''}`);
  if (w.h === null) { if (P) out.push(w.day === '오늘' && w.part !== '아침' ? { 'por la noche': 'por la noche' }[P] || P : P); } else { const h = w.h % 12 || 12, t = `a la${h === 1 ? '' : 's'} ${h}${w.m ? ':' + p2(w.m) : ''}`; out.push(w.part || w.h > 12 ? `${t} de la ${w.h < 12 ? 'mañana' : w.h < 20 ? 'tarde' : 'noche'}` : t); }
  return out.join(' ').replace(/^hoy por la noche$/, 'esta noche').replace(/^hoy por la tarde$/, 'esta tarde').replace(/^hoy por la mañana$/, 'esta mañana');
}
const moneyOut = (v, u) => `${fmtEs(v)} ${{ 유로: 'euros', 원: 'wones', 달러: 'dólares', 페소: 'pesos', 루피아: 'rupias' }[u]}`;
const numOf = n => ({ many: n.many, f: n.g === 'f' });
const placeTo = p => (p.kind === 'station' ? `a la estación de ${p.fo}` : p.kind === 'airport' ? `al aeropuerto de ${p.fo}` : p.kind === 'centre' ? `al centro de ${p.fo}` : `a ${p.fo}`);
const placeName = p => (p.kind === 'station' ? `la estación de ${p.fo}` : p.kind === 'airport' ? `el aeropuerto de ${p.fo}` : p.kind === 'centre' ? `el centro de ${p.fo}` : p.fo);
Object.assign(LANG, { and: 'y', sorry: 'Perdone, ', sorryRe: /^(?:Perdone?|Perdón|Disculpe|Lo siento)[,.!]?\s*/i, keepCap: /^(?:Corea|España|Madrid|Barcelona|México|Seúl)\b/u, glue: s => s.replace(/(?<!\p{L})a el (?=\p{Ll})/gu, 'al ').replace(/(?<!\p{L})de el (?=\p{Ll})/gu, 'del ').replace(/ y (?=h?i(?![aeou]))/gu, ' e ') });
