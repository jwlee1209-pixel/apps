// ───────────────────────── 스페인어: 묻는 말인지, 거꾸로 선 물음표 ─────────────────────────
const WH_ES = /^(?:y |pero |entonces |bueno |vale |hola |perdone? |perdón |disculpe |por favor )*(?:(?:a|de|en|con|para|por|desde|hasta|sobre) )?(?:qué|quién|quiénes|cuándo|cuánt[oa]s?|cuál|cuáles|cómo|dónde|adónde)(?!\p{L})/iu;
const NOT_WH_ES = /^(?:qué (?:bien|bueno|buena|bonit[oa]|rico|rica|pena|lástima|lindo|linda|amable|suerte|calor|frío)|cómo no)\b/i;
const V1_ES = /^(?:y |pero |entonces |bueno |vale |hola |perdone? |perdón |disculpe |usted )*(?:quiere|quieren|desea|desean|necesita|necesitan|prefiere|prefieren|le gustaría|les gustaría|le apetece|les apetece|le parece|le importa|le molesta|algo más|alguna cosa más|sabe|habla|conoce|trae|viaja|me permite|podría|podrían|ha estado|han estado|ha probado|se encuentra|le duele|le interesa|les interesa|le gusta|les gusta|le va bien|les va bien|le viene bien|le encaja|fue usted|es usted|son ustedes|está usted|están ustedes|va a|van a|le ayudo|les ayudo|le traigo|les traigo|le pongo|les pongo|tiene (?:alguna?|algún|reserva|fiebre|alergia|alergias|el pasaporte|cambio|suelto|hambre|sed|tarjeta|cita|seguro|equipaje|algo)|es (?:su|la) primera vez|lo quiere|la quiere|está (?:seguro|segura|todo|listo|lista)|están (?:listos|listas)|puedo|podemos|me puede|me deja|nos puede)\b/i;
function isAsk(s) {
  s = squash(s);
  if (Q_END.test(s) || s.includes('¿')) return true;
  if (STOP_END.test(s) && !/\.{2,}$/.test(s)) return false;
  const t = bareFo(s);
  return WH_ES.test(t) && !NOT_WH_ES.test(t) || V1_ES.test(t) || /\b(?:verdad|no cree|sí o no|vale)$/.test(t) && t.split(' ').length > 2;
}
// 물음의 머리에 ¿ 를 붙인다. 인사나 부르는 말이 앞에 있으면 그 뒤에: Perdone, ¿dónde está…?
function markAsk(b) {
  const m = LANG.greet.exec(b + ' x x');
  if (m && m[0].length < b.length) return m[0] + '¿' + b.slice(m[0].length);
  const k = b.lastIndexOf(', ');
  if (k > 0 && WH_ES.test(bareFo(b.slice(k + 2))) && !WH_ES.test(bareFo(b))) return b.slice(0, k + 2) + '¿' + b.slice(k + 2);
  return '¿' + b;
}
