// ───────────────────────── 불어: 견주는 꼴, 앞에 붙는 말, 물음의 모양 ─────────────────────────
// 묻는 꼴 셋을 하나로 모은다: Avez-vous réservé ? · Est-ce que vous avez réservé ? · Vous avez réservé ? → vous avez reserve
const TU_FR = [[/\btu as\b|\bas tu\b|\bt'as\b/g, 'vous avez'], [/\btu es\b|\bes tu\b|\bt'es\b/g, 'vous etes'], [/\btu veux\b|\bveux tu\b/g, 'vous voulez'], [/\btu peux\b|\bpeux tu\b/g, 'vous pouvez'], [/\btu vas\b|\bvas tu\b/g, 'vous allez'], [/\btu viens\b|\bviens tu\b/g, 'vous venez'], [/\btu prends\b|\bprends tu\b/g, 'vous prenez'], [/\btu parles\b/g, 'vous parlez'], [/\btu restes\b/g, 'vous restez'], [/\btu cherches\b/g, 'vous cherchez'], [/\bte\b/g, 'vous'], [/\btoi\b/g, 'vous'], [/\bton\b|\bta\b/g, 'votre'], [/\btes\b/g, 'vos']];
function keyOf(s) {
  let t = ' ' + deaccent(bareFo(s)).replace(/-/g, ' ') + ' ';
  t = t.replace(/ (?:s'il vous plait|s'il te plait|monsieur|madame|mademoiselle|messieurs dames|messieurs|alors|donc|euh|heu|ben|bah|voila|tenez|la|deja|juste|bien sur|je vous prie|est ce que|est ce qu'(?=\S))(?= |\S)/g, m => (/qu'$/.test(m) ? ' ' : ' ')).replace(/^ +(?:et|bon|mais|oui|ok)(?= )/, ' ');
  t = squash(t) || squash(deaccent(bareFo(s)));                  // Voilà. 처럼 그 말뿐이면 남긴다
  for (const [re, to] of TU_FR) t = t.replace(re, to);
  t = t.replace(/\b(\p{L}{2,}(?:ez|es|ommes)) vous\b(?! \p{L}+(?:ez|er)\b)/gu, (m, v) => (/^(?:asseyez|installez|presentez|adressez|servez|arretez|rendez|allongez|deshabillez|inscrivez|mettez|chez|dirigez|rapprochez)$/.test(v) ? m : 'vous ' + v)).replace(/\b(puis|dois|peux) je\b/g, 'je $1').replace(/\b(est|a|fait|y a|part|arrive|va|reste|coute|dure|ouvre|ferme|commence)(?: t)? (il|elle|ca|on|ce)\b/g, '$2 $1').replace(/\bil y a t il\b|\by a t il\b/g, 'il y a');
  return squash(t.replace(/\b(?:vous desirez|vous souhaitez|vous aimeriez|vous voudriez|vous voudrez)\b/g, 'vous voulez').replace(/\bvous pourriez\b/g, 'vous pouvez').replace(/\bcela\b/g, 'ca').replace(/\bne |\bn'/g, ''));
}
const LANG_LEAD = [
  [/^(?:attention|mesdames(?:,| et) messieurs(?:,? les voyageurs)?|(?:chers|chères et chers) (?:voyageurs|passagers|clients)|votre attention,? s['’]il vous plaît)[,.!:]*\s+/i, '여러분,'],
  [/^(?:bonjour|bonsoir|salut)(?: (?:monsieur|madame|messieurs[- ]dames))?[,.!]?\s+(?:bienvenue[,.!]?\s+)?/i, '안녕하세요.'], [/^(?:pardon|excusez[- ]moi|désolée?|je suis désolée?)[,.!]?\s+(?:mais )?/i, '죄송합니다.'],
  [/^(?:oui|d['’]accord|ok|entendu|très bien|bien sûr|parfait|bien|bon|exactement)[,.!]?\s+/i, '네.'], [/^non[,.!]?\s+/i, '아니요.'], [/^merci(?: beaucoup| bien)?[,.!]?\s+/i, '감사합니다.'], [/^(?:un (?:petit )?(?:instant|moment)|une (?:petite )?(?:seconde|minute))(?:,? s['’]il vous plaît)?[,.!]?\s+/i, '잠시만요.'],
  [/^(?:et|alors|donc|mais|ensuite|maintenant)[,.]?\s+/i, ''], [/^aujourd['’]hui[,]?\s+/i, '오늘'], [/^demain[,]?\s+/i, '내일'],
];
const askShape = s => { const k = bareFo(s); return / ou (?!est|sont|se)/.test(k) && !/ ou non$/.test(k) ? 'either' : WH_FR.test(k) || /(?:^|\s)(?:où|combien|quand|comment|quel(?:le)?s?|pourquoi)(?:\s|$)/.test(k) ? 'wh' : /(?:vous voulez|voulez-vous|vous désirez|désirez-vous|vous souhaitez|souhaitez-vous|vous prenez|ça vous (?:dit|tente)|il vous faut)/.test(k) ? 'want' : /(?:vous pouvez|pouvez-vous|vous pourriez|pourriez-vous|je peux|puis-je|ça vous (?:va|convient))/.test(k) ? 'can' : 'yesno'; };
const isRequest = s => /s['’]il vous plaît/i.test(s) || /^(?:veuillez|\p{L}+ez)(?:\s|-|$)/iu.test(bareFo(s));
