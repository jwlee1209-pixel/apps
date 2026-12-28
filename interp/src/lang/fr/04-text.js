// ───────────────────────── 불어: 묻는 말인지 ─────────────────────────
const WH_FR = /^(?:et |mais |alors |bon |donc |bonjour |pardon |excusez-moi |oui |s'il vous plaît )*(?:(?:à|a|de|en|avec|pour|par|depuis|jusqu'à|d'|chez|sur|dans|vers) ?)?(?:qui|quoi|quand|combien|comment|où|pourquoi|quel|quelle|quels|quelles|lequel|laquelle|qu'est-ce|que (?:voulez|désirez|prenez|cherchez|faites|puis|pensez)|laquelle)(?=\s|$|-)/i;
const NOT_WH_FR = /^(?:quel(?:le)? (?:beau|belle|bon|bonne|chance|dommage|plaisir|joli|jolie)\b|quand (?:vous|je|on|il|elle|même|c')(?! (?:partez|arrivez|voulez))|qui (?:est|sont) (?:très|bien)|comme|où (?:que))/i;
const INV_FR = /(?:^|\s)\p{L}+(?:-t)?-(?:vous|je|tu|il|elle|on|nous|ils|elles|ce)(?=[\s,?]|$)/iu;
// 시키는 말도 …-vous 꼴이다: Asseyez-vous
const CMD_FR = /^(?:s'il vous plaît )?(?:asseyez|installez|présentez|adressez|servez|dépêchez|arrêtez|tournez|rendez|calmez|allongez|couchez|déshabillez|inscrivez|tenez|mettez|occupez|inquiétez|ne vous)-vous\b/i;
const V1_FR = /^(?:et |mais |alors |bon |donc |bonjour |pardon |oui )*(?:est-ce qu|qu'est-ce|vous (?:voulez|désirez|avez (?:une réservation|réservé|choisi|besoin|mal|fini|la monnaie|une carte|votre|déjà|un rendez-vous|des (?:allergies|questions))|êtes (?:prêts?|sûre?|combien|d'où)|prenez quoi|venez d'où|connaissez|parlez)|ça (?:va|vous (?:va|convient|plaît|dit))$|autre chose|et avec ceci|sur place ou|c'est (?:pour combien|combien|à quel nom|pour quand))/i;
function isAsk(s) {
  s = squash(s);
  if (Q_END.test(s)) return true;
  if (STOP_END.test(s) && !/\.{2,}$/.test(s)) return false;
  const t = bareFo(s);
  return WH_FR.test(t) && !NOT_WH_FR.test(t) || INV_FR.test(t) && !CMD_FR.test(t) || V1_FR.test(t) || /\b(?:non|n'est-ce pas|c'est ça|d'accord)$/.test(t) && t.split(' ').length > 3;
}
