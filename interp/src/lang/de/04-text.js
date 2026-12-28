// ───────────────────────── 독일어: 묻는 말인지 ─────────────────────────
const WH_DE = /^(?:und |aber |also |ja |okay |gut |entschuldigung |bitte |hallo )*(?:(?:an|auf|für|mit|von|bis|seit|ab|zu|bei|in|um|aus|nach) )?(?:wer|wen|wem|wessen|was|wann|wo|warum|wieso|weshalb|wie|welche[rnsm]?|wohin|woher|womit|wofür|worauf|worum|wovon|wozu|wieviele?)\b/i;
const NOT_WH_DE = /^(?:was für (?:ein|eine|einen) (?:schöne|tolle|gute)|wie (?:schön|gut|nett|schade|toll)|wer (?:möchte|will|noch)|wo (?:immer)|wie gesagt|was (?:mich|uns)|wie (?:sie|ich|wir) )/i;      // 감탄·딸린절
const ASK_VERB = 'haben|möchten|können|könnten|wollen|brauchen|sind|waren|dürfen|dürften|würden|wären|hätten|kennen|wissen|sprechen|verstehen|reisen|suchen|wohnen|arbeiten|bezahlen|zahlen|trinken|essen|mögen|finden|glauben|meinen|bleiben|benötigen|wünschen|interessieren|heißen|leben|studieren|erinnern|fühlen|planen|besitzen|züchten';
const V1_DE = new RegExp(`^(?:und |aber |also |ja |okay |gut |entschuldigung |hallo |guten tag |dann )*(?:(?:${ASK_VERB}) (?:sie|wir|die|das|ihre?)\\b|(?:ist|war|geht|gibt|passt|stimmt|kommt|wird|hat|kann|darf|soll|möchte|muss|will|fährt|hält|reicht|schmeckt|gefällt|kostet|funktioniert|dauert|liegt|steht|gehört|bin|habe|soll|dürfte|könnte|wäre|sollen|müssen|darf|tut|braucht) (?:ich|er|sie|es|das|der|die|wir|ihnen|ihr|ihre|ihren|jemand|man|noch|hier|da|dieser?|diese[sn]?|alles|euch|bei|in|heute|sonst|eine?|ein)\\b|(?:noch|sonst noch|darf's|geht's|gibt's|war's|haben's) (?:etwas|was|ein|irgendetwas|noch))`, 'i');
const V1_NOT = /^(?:es (?:ist|gibt|geht)|bin gleich|ist gut\b|geht klar|passt schon|stimmt so)/i;
function isAsk(s) {
  s = squash(s);
  if (Q_END.test(s)) return true;
  if (STOP_END.test(s) && !/\.{2,}$/.test(s)) return false;
  const t = bareFo(s);
  return WH_DE.test(t) && !NOT_WH_DE.test(t) || V1_DE.test(t) && !V1_NOT.test(t) || /\b(?:oder|nicht wahr|stimmt's|richtig|ja oder nein)$/.test(t) && t.split(' ').length > 2;
}
