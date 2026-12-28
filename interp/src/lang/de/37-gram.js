// ───────────────────────── 독일어: 낱말의 꼴, 세기, 때 ─────────────────────────
// der Bahnhof/Bahnhöfe · das Wasser~ · die Handtücher+
function nounOf(s) { const m = /^(der|die|das) ([^/~+]+)(?:\/([^~+]+))?([~+])?$/.exec(s.trim()) || ['', 'das', s.trim(), '', '']; return { g: m[4] === '+' ? 'p' : { der: 'm', die: 'f', das: 'n' }[m[1]], w: m[2].trim(), pl: (m[3] || m[2]).trim(), mass: m[4] === '~' }; }
const DE_ART = { d: ['der', 'die', 'das', 'die'], o: ['den', 'die', 'das', 'die'], e: ['einen', 'eine', 'ein', ''], i: ['ein', 'eine', 'ein', ''], k: ['keinen', 'keine', 'kein', 'keine'], t: ['zum', 'zur', 'zum', 'zu den'], f: ['vom', 'von der', 'vom', 'von den'], m: ['meinen', 'meine', 'mein', 'meine'], y: ['mein', 'meine', 'mein', 'meine'], w: ['im', 'in der', 'im', 'in den'] };
// 앞에 그림씨가 붙은 낱말(der letzte Zug)은 꼴에 따라 끝이 바뀐다: den letzten Zug, ein letzter Zug, zum letzten Zug, grünen Tee
const deAdj = (n, f) => { const m = /^(\p{Ll}\p{L}*)e(?= |$)/u.exec(n.w); if (!m || n.g === 'p') return n.w; const e = f === 'd' ? 'e' : /[tfw]/.test(f) ? 'en' : n.g === 'f' ? 'e' : n.g === 'm' ? (/[iy]/.test(f) ? 'er' : 'en') : f === 'o' ? 'e' : 'es'; return m[1] + e + n.w.slice(m[0].length); };
const npOf = (n, f = 'd') => (f === 'b' || n.mass && /[ei]/.test(f) ? deAdj(n, f) : squash(`${DE_ART[f]['mfnp'.indexOf(n.g)]} ${deAdj(n, f)}`));
const DE_CNT = { 병: ['eine Flasche', 'Flaschen'], 잔: ['ein Glas', 'Gläser'], 컵: ['eine Tasse', 'Tassen'], 캔: ['eine Dose', 'Dosen'], 봉지: ['eine Tüte', 'Tüten'], 조각: ['ein Stück', 'Stück'], 인분: ['eine Portion', 'Portionen'], 접시: ['eine Portion', 'Portionen'] };
const cntOf = (n, v, u) => { const c = DE_CNT[u], own = u === '잔' && !n.mass; return c && !own ? `${v === 1 ? c[0] : numWord(v) + ' ' + c[1]} ${n.w}` : v === 1 ? npOf(n, 'e') : `${numWord(v)} ${n.pl.replace(/^(\p{Ll}\p{L}*)en(?= |$)/u, '$1e')}`; };
const DE_WDN = { 월: 'Montag', 화: 'Dienstag', 수: 'Mittwoch', 목: 'Donnerstag', 금: 'Freitag', 토: 'Samstag', 일: 'Sonntag' }, DE_MON_N = ['', 'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function whenOut(w) {
  const out = [], P = { 아침: 'früh', 오전: 'Vormittag', 점심: 'Mittag', 낮: 'Mittag', 정오: 'Mittag', 오후: 'Nachmittag', 저녁: 'Abend', 밤: 'Abend', 새벽: 'früh' }[w.part];
  if (w.day) out.push({ 오늘: 'heute', 내일: 'morgen', 모레: 'übermorgen', 글피: 'in drei Tagen', 어제: 'gestern', 그저께: 'vorgestern' }[w.day]);
  if (w.wd) out.push((w.wk === '다음주' ? 'nächsten ' : 'am ') + DE_WDN[w.wd]);
  if (w.span) out.push({ 다음주: 'nächste Woche', 이번주말: 'am Wochenende', 주말: 'am Wochenende', 다음달: 'nächsten Monat' }[w.span]);
  if (w.d) out.push(`am ${w.d}.${w.mo ? ' ' + DE_MON_N[w.mo] : ''}`);
  if (w.h === null) { if (P) out.push(out.length ? (w.day === '오늘' && P === 'früh' ? 'Morgen' : P) : { 아침: 'morgens', 오전: 'vormittags', 점심: 'mittags', 낮: 'mittags', 정오: 'mittags', 오후: 'nachmittags', 저녁: 'abends', 밤: 'nachts', 새벽: 'früh am Morgen' }[w.part]); } else out.push(`um ${w.h}${w.m ? ':' + p2(w.m) : ''} Uhr`);
  return out.join(' ');
}
const moneyOut = (v, u) => `${fmtDe(v)} ${{ 유로: 'Euro', 원: 'Won', 달러: 'Dollar', 페소: 'Pesos', 루피아: 'Rupiah' }[u]}`;
const numOf = n => ({ many: n.g === 'p', f: n.g === 'f' });
const placeTo = p => (p.kind === 'station' ? `zum ${p.fo} Hauptbahnhof` : p.kind === 'airport' ? `zum Flughafen ${p.fo}` : p.kind === 'centre' ? `in die Innenstadt von ${p.fo}` : /^(?:Schweiz|Normandie|Provence|Bretagne|Türkei)$/.test(p.fo) ? `in die ${p.fo}` : `nach ${p.fo}`);
const placeName = p => (p.kind === 'station' ? `${p.fo} Hauptbahnhof` : p.kind === 'airport' ? `Flughafen ${p.fo}` : p.kind === 'centre' ? `die Innenstadt von ${p.fo}` : p.fo);
Object.assign(LANG, { and: 'und', sorry: 'Entschuldigung, ', sorryRe: /^(?:Entschuldigung|Entschuldigen Sie(?: bitte)?|Verzeihung|Tut mir leid)[,.!]?\s*/i, keepCap: /^(?:Sie|Ihr|Ihre[nmrs]?|Ihnen|[A-ZÄÖÜ]\p{L}*(?:heit|ung|keit)|Frankfurt|Berlin|Korea|Deutsch|Englisch|Koreanisch)\b/u, glue: s => s });
