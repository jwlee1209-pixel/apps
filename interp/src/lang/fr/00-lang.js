// ───────────────────────── 불어 ─────────────────────────
const LANG = {
  id: 'fr', dir: 'francais', en: 'French', where: 'in France or another French-speaking country', heap: 540,
  get tag() { return 'fr-FR'; }, voice: () => ['fr-FR', 'fr-BE', 'fr-CH', 'fr-CA'], gc: () => 'fr-FR',
  places: [['', '']], placeNote: '',
  hello: () => 'Bonjour. Je parle seulement un peu français.',
  termEx: 'délai de livraison=납기',
  readNote: '콧소리(an·on·in)와 r은 우리말에 없는 소리라 가까운 소리로 적었어요. 참고만 하세요.',
  sexNote: 'perdu(남자)·perdue(여자)처럼 말하는 사람에 따라 달라지는 낱말에 써요.',
  notes: { entry: '유럽은 들어갈 때 얼굴 사진과 지문을 찍어요. 온라인 여행 허가(ETIAS)는 2026년 12월에 보니 2027년 4~6월에 시작할 예정이에요. 떠나기 전에 공식 누리집(travel-europe.europa.eu)에서 확인하세요. 여권, 돌아가는 표, 숙소 예약을 바로 보여 줄 수 있게 준비하면 말이 막혀도 괜찮아요.', rail: '표를 산 뒤 타기 전에 단말기에 찍어야 하는 노선이 있어요. 표는 내릴 때까지 버리지 마세요.' },
  abbr: /^(?:m|mm|mme|mmes|mlle|dr|pr|st|ste|av|bd|env|max|min|tél|n|p|ex|no)\.$/i,
  ordNext: /(?!)/,
  greet: /^(bonjour(?: (?:monsieur|madame|messieurs[- ]dames))?|bonsoir(?: (?:monsieur|madame))?|salut|pardon|excusez-moi|oui|non|d'accord|ok|bon|bien|très bien|bien sûr|entendu|parfait|désolée?|je suis désolée?|merci(?: beaucoup| bien)?|un instant(?: s'il vous plaît)?|un moment(?: s'il vous plaît)?|bienvenue|avec plaisir|pas de problème|tenez|voilà),\s+(?=\S+\s+\S+)/i,
  // 불어는 ? ! : ; 앞을 띄운다. 줄이 바뀌며 떨어지지 않게 붙는 빈칸으로
  neat: s => s.replace(/['`´]/g, '’').replace(/\s*([?!:;»])/g, (m, p, i, all) => (p === ':' && /\d$/.test(all.slice(0, i)) ? m.trim() : '\u00a0' + p)).replace(/«\s*/g, '«\u00a0').replace(/([?!])\u00a0(?=[?!])/g, '$1'),
  units: 'heures?|euros?|centimes?|francs?|minutes?|jours?|nuits?|semaines?|mois|ans|an|années?|mètres?|kilomètres?|kilos?|grammes?|litres?|personnes?|degrés?|pour cent|millions?|km|kg|cm|mm|g|m|l|h',
  ask: {
    heard: 'jument as "jugement", poulain as "poulet", quai as "gai"',
    num: 'soixante-quinze mille euros → 75,000유로, huit heures moins le quart → 7시 45분, midi et demi → 12시 30분, douze euros cinquante → 12.50유로, quatre-vingt-dix-sept → 97',
    traps: '"huit heures moins le quart" is 7:45. "premier étage" is one floor above the ground floor: write 1층(우리나라식 2층), and rez-de-chaussée is 1층. "quinze jours" is two weeks and "huit jours" is a week. "Merci" alone after an offer often declines; "d’accord", "entendu" and "ça marche" agree. "à tout à l’heure" is 이따 봐요.',
    tone: 'Always use vous, never tu.',
    sample: 'Oui, je reste trois nuits.',
  },
};
