// ───────────────────────── 이탈리아어: 묻는 말인지 ─────────────────────────
const WH_IT = /^(?:e |ma |allora |scusi |buongiorno |senta |quindi |per favore )*(?:(?:a|di|da|in|con|per|su|fra|tra|fino a) )?(?:chi|che cosa|cosa|che|quando|quanto|quanta|quanti|quante|quale|quali|qual|come|dove|perché|dov'è|com'è|cos'è|qual'è|quant'è|quand'è)(?=\s|$)/i;
const NOT_WH_IT = /^(?:che (?:bello|bella|bel|buono|buona|peccato|caldo|freddo|fortuna|meraviglia|piacere)|come (?:no|dicevo|vede)|quando (?:vuole|arriva|è pronto),)\b/i;
const V1_IT = /^(?:e |ma |allora |scusi |senta |buongiorno |lei )*(?:vuole|volete|desidera|desiderate|preferisce|le serve|le va|le piace|vi piace|le interessa|vi interessa|le fa male|le sta bene|le dispiace|è lei|siete voi|è stato lei|ha (?:prenotato|una|un|bisogno|già|la|il|allergie|qualcosa|bagagli|capito|finito|deciso|scelto|febbre)|avete (?:prenotato|scelto|bisogno|deciso|già)|può|potrebbe|posso|possiamo|mi può|mi dice|parla|capisce|conosce|altro|qualcos'altro|serve|basta così|tutto bene|è (?:la prima|pronto|pronta|qui|allergic)|sa |viene|paga|le porto|vi porto|gradisce|prende)(?=\s|$)/i;
function isAsk(s) {
  s = squash(s);
  if (Q_END.test(s)) return true;
  if (STOP_END.test(s) && !/\.{2,}$/.test(s)) return false;
  const t = bareFo(s);
  if (/^perché /i.test(t) && (t.split(' ').length > 9 || /^perché (?:l[àìi] |qui |oggi |domani |ieri |poi |c'è|ci sono|così|altrimenti|sennò|se |il |la |i |le |gli |lo |l'|un |una |in |a |al |alla |di |del |della |con )/i.test(t))) return false;      // ‘왜냐하면’일 때가 많다
  return WH_IT.test(t) && !NOT_WH_IT.test(t) || V1_IT.test(t) || /\b(?:vero|giusto|no|va bene|d'accordo)$/.test(t) && t.split(' ').length > 3;
}
