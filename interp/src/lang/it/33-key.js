// ───────────────────────── 이탈리아어: 견주는 꼴, 앞에 붙는 말, 물음의 모양 ─────────────────────────
// 반말·여럿에게 하는 말을 Lei 꼴로 모은다: Hai prenotato? · Avete prenotato? → ha prenotato
const TU_IT = { hai: 'ha', avete: 'ha', sei: 'e', siete: 'e', vuoi: 'vuole', volete: 'vuole', puoi: 'puo', potete: 'puo', desiderate: 'desidera', desideri: 'desidera', preferisci: 'preferisce', preferite: 'preferisce', prendi: 'prende', prendete: 'prende', vai: 'va', andate: 'va', vieni: 'viene', venite: 'viene', resti: 'resta', restate: 'resta', cerchi: 'cerca', cercate: 'cerca', parli: 'parla', parlate: 'parla', capisci: 'capisce', capite: 'capisce', paghi: 'paga', pagate: 'paga', stai: 'sta', state: 'sta', ti: 'le', vi: 'le', tuo: 'suo', tua: 'sua', tuoi: 'suoi', tue: 'sue', vostro: 'suo', vostra: 'sua', vostri: 'suoi', scusa: 'scusi', aspetta: 'aspetti', guarda: 'guardi', senti: 'senta', dimmi: 'mi dica', accomodatevi: 'si accomodi', accomodati: 'si accomodi', seguimi: 'mi segua', seguitemi: 'mi segua', beve: 'beve', bevete: 'beve', scelto: 'scelto' };
function keyOf(s) {
  let t = ' ' + deaccent(bareFo(s)).replace(/'/g, "' ") + ' ';
  t = t.replace(/ ecco a (?:lei|voi|te) /g, ' eccoalei ');
  t = t.replace(/ (?:per favore|per piacere|per cortesia|signor[ae]?|signori|signorina|prego|allora|ecco|dunque|senta|guardi|scusi|pure|gia|anche|adesso|ora|lei|voi|tu)(?= )/g, ' ').replace(/^ +(?:e|ma|si|bene|ok|quindi)(?= )/, ' ');
  t = squash(t) || squash(' ' + deaccent(bareFo(s)).replace(/'/g, "' "));
  t = t.split(' ').map(w => TU_IT[w] || w).join(' ');
  return squash(t.replace(/\b(?:desidera|gradisce|vorrebbe|le va|le andrebbe)\b/g, 'vuole').replace(/\bpotrebbe\b/g, 'puo').replace(/\bche cosa\b/g, 'cosa').replace(/\bdov' e\b/g, 'dove e').replace(/\bcos' e\b/g, 'cosa e').replace(/\bcom' e\b/g, 'come e').replace(/'/g, ''));
}
const LANG_LEAD = [
  [/^(?:attenzione|gentili (?:viaggiatori|passeggeri|clienti|ospiti)|signore e signori|gentile clientela)[,.!:]*\s+/i, '여러분,'],
  [/^(?:buongiorno|buon giorno|buona ?sera|salve|ciao)(?: signor[ae]?)?[,.!]?\s+(?:benvenut[oiae][,.!]?\s+)?/i, '안녕하세요.'], [/^(?:mi scusi|scusi|mi dispiace|purtroppo)[,.!]?\s+(?:ma )?/i, '죄송합니다.'],
  [/^(?:sì|va bene|certo|certamente|d['’]accordo|perfetto|benissimo|bene|esatto|ok)[,.!]?\s+/i, '네.'], [/^no,\s+/i, '아니요.'], [/^grazie(?: mille)?[,.!]?\s+/i, '감사합니다.'], [/^un (?:attimo|momento|secondo)(?:,? per favore)?[,.!]?\s+/i, '잠시만요.'], [/^prego[,.!]?\s+/i, ''],
  [/^(?:e|allora|quindi|ma|poi|adesso)[,.]?\s+/i, ''], [/^oggi\s+/i, '오늘'], [/^domani\s+/i, '내일'],
];
const askShape = s => { const k = bareFo(s); return / o /.test(k) && !/ o no$/.test(k) ? 'either' : WH_IT.test(k) ? 'wh' : /^(?:e )?(?:vuole|volete|desidera|le (?:serve|va|porto)|preferisce|prende|gradisce)/.test(k) ? 'want' : /^(?:e )?(?:può|potrebbe|posso|va bene|le va bene|è possibile)/.test(k) ? 'can' : 'yesno'; };
const isRequest = s => /per (?:favore|cortesia|piacere)/i.test(s) || /^(?:aspetti|venga|vada|firmi|compili|metta|inserisca|digiti|guardi|mi (?:segua|dia|dica|mostri)|apra|giri|prenda|si (?:accomodi|sieda|sdrai)|lasci|entri|attenda|passi)(?:\s|$)/i.test(bareFo(s));
