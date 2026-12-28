// ───────────────────────── 독일어: 견주는 꼴, 앞에 붙는 말, 물음의 모양 ─────────────────────────
// 반말로 말해도 뜻은 같다: Hast du reserviert? → haben Sie reserviert
const DU = [[/\bhast du\b/g, 'haben sie'], [/\bbist du\b/g, 'sind sie'], [/\bkannst du\b/g, 'können sie'], [/\bmöchtest du\b/g, 'möchten sie'], [/\bwillst du\b/g, 'wollen sie'], [/\bbrauchst du\b/g, 'brauchen sie'], [/\bmagst du\b/g, 'mögen sie'], [/\bkommst du\b/g, 'kommen sie'], [/\bbleibst du\b/g, 'bleiben sie'], [/\bheißt du\b/g, 'heißen sie'], [/\bheisst du\b/g, 'heissen sie'], [/\bsprichst du\b/g, 'sprechen sie'], [/\bgehst du\b/g, 'gehen sie'], [/\bsuchst du\b/g, 'suchen sie'], [/\bzahlst du\b/g, 'zahlen sie'], [/\bdu\b/g, 'sie'], [/\bdich\b/g, 'sie'], [/\bdir\b/g, 'ihnen'], [/\bdein(e[nrm]?|em)?\b/g, 'ihr$1'], [/\bihr (?=(?:habt|seid|möchtet|wollt)\b)/g, 'sie '], [/\bhabt ihr\b/g, 'haben sie'], [/\bseid ihr\b/g, 'sind sie'], [/\bmöchtet ihr\b/g, 'möchten sie']];
const DE_SAME = [[/\bgibt'?s\b/g, 'gibt es'], [/\bgeht'?s\b/g, 'geht es'], [/\bhaben'?s\b/g, 'haben sie'], [/\bwar'?s\b/g, 'war es'], [/\bdarf'?s\b/g, 'darf es'], [/\bist'?s\b/g, 'ist es'], [/\bwie'?s\b/g, 'wie es'], [/\bhab'?\b/g, 'habe'], [/\b'?ne\b/g, 'eine'], [/\b'?nen\b/g, 'einen'], [/\bfürs\b/g, 'für das'], [/\bgerade\b|\bgrad\b/g, ''], [/\bwollen sie\b/g, 'möchten sie'], [/\bhätten sie gerne?\b/g, 'möchten sie'], [/\bbezahlen\b/g, 'zahlen'], [/\bbekommen sie\b/g, 'möchten sie'], [/\bbenötigen\b/g, 'brauchen']];
function keyOf(s) {
  let t = ' ' + bareFo(s).replace(/ß/g, 'ss') + ' ';
  t = t.replace(/ (?:bitte(?! (?:schön|sehr) )|mal|denn|doch|eigentlich|eben|halt|also|äh|ähm|ehm|naja|na|ja|(?<!(?:stimmt|passt) )so|herr \p{L}+|frau \p{L}+|mein herr|die dame|der herr|die herrschaften|meine damen und herren)(?= )/gu, ' ').replace(/ (?:okay|ok|gut|und|dann|jetzt)(?= )/, (m, i) => (i < 1 ? ' ' : m));
  t = squash(t) || squash(bareFo(s).replace(/ß/g, 'ss'));                  // Ja. Bitte. 처럼 그 말뿐이면 남긴다
  for (const [re, to] of DU) t = t.replace(re, to);
  for (const [re, to] of DE_SAME) t = t.replace(re, to);
  return squash(t.replace(/ß/g, 'ss').replace(/'/g, ''));
}
const LANG_LEAD = [
  [/^(?:achtung|sehr geehrte (?:fahrgäste|damen und herren|gäste|kunden|reisende|passagiere)|(?:liebe|verehrte) (?:fahrgäste|gäste|kunden|reisende|passagiere)|meine damen und herren)[,.!:]*\s+/i, '여러분,'],
  [/^(?:guten (?:tag|morgen|abend)|hallo|grüß gott|moin|servus)[,.!]?\s+(?:und )?(?:herzlich )?(?:willkommen[,.!]?\s+)?/i, '안녕하세요.'], [/^(?:entschuldigung|entschuldigen sie|verzeihung|tut mir leid|es tut mir leid)[,.!]?\s+(?:aber )?/i, '죄송합니다.'],
  [/^(?:ja|genau|okay|ok|alles klar|gut|gerne?|sehr gerne?|natürlich|selbstverständlich|klar)[,.!]?\s+/i, '네.'], [/^(?:nein|leider nein|nee)[,.!]?\s+/i, '아니요.'], [/^(?:leider)[,.]?\s+/i, '죄송하지만'], [/^(?:danke(?: schön| sehr)?|vielen dank)[,.!]?\s+/i, '감사합니다.'], [/^(?:einen )?(?:kleinen )?moment(?: bitte)?[,.!]?\s+/i, '잠시만요.'],
  [/^(?:und|dann|also|so|jetzt|aber)[,.]?\s+/i, ''], [/^heute\s+/i, '오늘'], [/^morgen\s+/i, '내일'],
];
const askShape = s => { const k = bareFo(s); return / oder /.test(k) && !/ oder$/.test(k) ? 'either' : WH_DE.test(k) ? 'wh' : /^(?:und |dann )?(?:möchten|wollen|brauchen|darf|soll|hätten|nehmen)/.test(k) ? 'want' : /^(?:und |dann )?(?:können|könnten|dürfen|würden|geht|passt|ist (?:das|es) (?:in ordnung|ok))/.test(k) ? 'can' : 'yesno'; };
const isRequest = s => /\bbitte\b/i.test(s) || /^\p{L}+en sie\b/iu.test(bareFo(s));
