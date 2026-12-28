// ───────────────────────── 불어: 낱말의 꼴, 세기, 때 ─────────────────────────
// le café · l'addition:f · l'eau:f~ · les toilettes+
const FR_V = /^(?:[aeiouyàâéèêëîïôöùûüœ]|h(?!aras|uit|aut|ors|andicap|éros|alle|aie|anche|arnais|aricot|asard|ongre|omard|all\b|amburger))/i;
const plFr = w => { const [a, ...r] = w.split(' '); return [/[sxz]$/.test(a) ? a : /(?:eau|eu)$/.test(a) ? a + 'x' : /al$/.test(a) ? a.replace(/al$/, 'aux') : a + 's', ...r].join(' '); };
function nounOf(s) { const m = /^(?:(le|la|les) |(l)['’])([^/~+:]+)(?:\/([^~+:]+))?(?::([mf]))?([~+])?$/.exec(s.trim()) || ['', 'le', '', s.trim(), '', '', '']; const many = m[6] === '+' || m[1] === 'les', w = m[3].trim(); return { g: m[5] || (m[1] === 'la' ? 'f' : 'm'), many, w, pl: many ? w : (m[4] || plFr(w)).trim(), mass: m[6] === '~', v: FR_V.test(w) }; }
function npOf(n, f = 'd') {
  const w = n.w, el = n.v && !n.many, p = (m, fe, v, x) => (n.many ? x + ' ' : el ? v : (n.g === 'f' ? fe : m) + ' ') + w;
  if (f === 'b') return w;
  if (f === 'k') return n.v ? `d’${w}` : `de ${w}`;
  if (/[ei]/.test(f)) return n.mass ? p('du', 'de la', 'de l’', 'des') : n.many ? `des ${w}` : `${n.g === 'f' ? 'une' : 'un'} ${w}`;
  if (f === 'n') return n.mass || n.many ? npOf(n, 'k') : `d’${npOf(n, 'e')}`;
  if (f === 't') return p('au', 'à la', 'à l’', 'aux');
  if (f === 'f') return p('du', 'de la', 'de l’', 'des');
  if (/[my]/.test(f)) return n.many ? `mes ${w}` : `${n.g === 'f' && !n.v ? 'ma' : 'mon'} ${w}`;
  if (f === 'w') return p('dans le', 'dans la', 'dans l’', 'dans les');
  return p('le', 'la', 'l’', 'les');
}
const FR_CNT = { 병: ['une bouteille', 'bouteilles'], 잔: ['un verre', 'verres'], 컵: ['une tasse', 'tasses'], 캔: ['une canette', 'canettes'], 봉지: ['un sachet', 'sachets'], 조각: ['une part', 'parts'], 인분: ['une portion', 'portions'], 접시: ['une assiette', 'assiettes'] };
const cntOf = (n, v, u) => { const c = FR_CNT[u], own = u === '잔' && !n.mass; return c && !own ? `${v === 1 ? c[0] : numWord(v) + ' ' + c[1]} ${n.v ? 'd’' : 'de '}${n.w}` : v === 1 ? npOf(n, 'e') : `${numWord(v)} ${n.pl}`; };
const FR_WD = { 월: 'lundi', 화: 'mardi', 수: 'mercredi', 목: 'jeudi', 금: 'vendredi', 토: 'samedi', 일: 'dimanche' }, FR_MON_N = ['', 'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function whenOut(w) {
  const out = [], P = { 아침: 'matin', 새벽: 'tôt le matin', 오전: 'matin', 점심: 'midi', 낮: 'midi', 정오: 'midi', 오후: 'après-midi', 저녁: 'soir', 밤: 'soir' }[w.part];
  if (w.day) out.push({ 오늘: 'aujourd’hui', 내일: 'demain', 모레: 'après-demain', 글피: 'dans trois jours', 어제: 'hier', 그저께: 'avant-hier' }[w.day]);
  if (w.wd) out.push(FR_WD[w.wd] + (w.wk === '다음주' ? ' prochain' : ''));
  if (w.span) out.push({ 다음주: 'la semaine prochaine', 이번주말: 'ce week-end', 주말: 'le week-end', 다음달: 'le mois prochain' }[w.span]);
  if (w.d) out.push(`le ${w.d === 1 ? '1er' : w.d}${w.mo ? ' ' + FR_MON_N[w.mo] : ''}`);
  if (w.h === null) { if (P) out.push(out.length ? P : P === 'midi' ? 'à midi' : /matin|soir/.test(P) ? 'le ' + P.replace(/^tôt le /, '') : 'l’' + P); } else out.push(w.h === 12 && !w.m ? 'à midi' : `à ${w.h}\u00a0h${w.m ? '\u00a0' + p2(w.m) : ''}`.replace(/\u00a0h\u00a0/, 'h'));
  return out.join(' ').replace(/^aujourd’hui soir$/, 'ce soir').replace(/^aujourd’hui matin$/, 'ce matin').replace(/^aujourd’hui après-midi$/, 'cet après-midi');
}
const moneyOut = (v, u) => `${fmtFr(v)} ${{ 유로: 'euros', 원: 'wons', 달러: 'dollars', 페소: 'pesos', 루피아: 'roupies' }[u]}`;
const numOf = n => ({ many: n.many, f: n.g === 'f' });
const placeTo = p => (p.kind === 'station' ? `à la gare de ${p.fo}` : p.kind === 'airport' ? `à l’aéroport de ${p.fo}` : p.kind === 'centre' ? `au centre de ${p.fo}` : /^(?:États-Unis|Pays-Bas)$/.test(p.fo) ? `aux ${p.fo}` : /^(?:Japon|Mexique|Chili|Pérou|Brésil|Portugal|Canada)$/.test(p.fo) ? `au ${p.fo}` : /^(?:Corée|Allemagne|France|Espagne|Autriche|Suisse|Italie|Angleterre|Irlande|Belgique|Hollande|Chine|Amérique|Argentine|Colombie|Europe|Normandie|Indonésie)/.test(p.fo) ? `en ${p.fo}` : `à ${p.fo}`);
const placeName = p => (p.kind === 'station' ? `la gare de ${p.fo}` : p.kind === 'airport' ? `l’aéroport de ${p.fo}` : p.kind === 'centre' ? `le centre de ${p.fo}` : p.fo);
Object.assign(LANG, { and: 'et', sorry: 'Excusez-moi, ', sorryRe: /^(?:Pardon|Excusez[- ]moi|Désolée?|Je suis désolée?)[,.!]?\s*/i, keepCap: /^(?:Corée|France|Paris|Séoul)\b/u, glue: s => s.replace(/(?<!\p{L})à le (?=\p{Ll})/gu, 'au ').replace(/(?<!\p{L})de le (?=\p{Ll})/gu, 'du ').replace(/(?<!\p{L})de les (?=\p{Ll})/gu, 'des ').replace(/(?<!\p{L})à les (?=\p{Ll})/gu, 'aux ') });
