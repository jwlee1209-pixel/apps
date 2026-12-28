// ───────────────────────── 독일어 ─────────────────────────
const LANG = {
  id: 'de', dir: 'deutsch', en: 'German', where: 'in a German-speaking country', heap: 540,
  get tag() { return 'de-DE'; }, voice: () => ['de-DE', 'de-AT', 'de-CH'], gc: () => 'de-DE',
  places: [['', '']], placeNote: '',
  hello: () => 'Guten Tag. Ich spreche nur wenig Deutsch.',
  termEx: 'Liefertermin=납기',
  readNote: 'ö·ü·ch·r처럼 우리말에 없는 소리는 가까운 소리로 적었으니 참고만 하세요.',
  sexNote: '독일어는 말하는 사람에 따라 달라지는 일이 드물어요. Koreaner(남자)·Koreanerin(여자) 같은 낱말에만 써요.',
  range: s => s.replace(/\b(von|zwischen) (\d{1,2})(?: Uhr)? (bis|und) (?=\d{1,2}(?:[:.]\d\d)? Uhr)/gi, '$1 $2 Uhr $3 '),      // von 9 bis 18 Uhr → 두 시각으로(사전과 견줄 때만)
  notes: { entry: '유럽은 들어갈 때 얼굴 사진과 지문을 찍어요. 온라인 여행 허가(ETIAS)는 2026년 12월에 보니 2027년 4~6월에 시작할 예정이에요. 떠나기 전에 공식 누리집(travel-europe.europa.eu)에서 확인하세요. 여권, 돌아가는 표, 숙소 예약을 바로 보여 줄 수 있게 준비하면 말이 막혀도 괜찮아요.', rail: '종이표는 타기 전에 단말기에 찍어 시각을 남겨야 하는 곳이 많아요. 찍지 않으면 표가 있어도 벌금을 낼 수 있어요.' },
  abbr: /^(?:dr|prof|hr|fr|str|nr|ca|bzw|usw|evtl|inkl|zzgl|max|min|tel|st|bspw|ggf|vgl|abs|mio|mrd|z|b|d|h|u|o)\.$|^(?:z\.b|d\.h|u\.a|o\.ä)\.$/i,
  ordNext: /^(?:januar|jänner|februar|feber|märz|april|mai|juni|juli|august|september|oktober|november|dezember|jan|feb|apr|aug|sept?|okt|nov|dez|stock|stockwerk|etage|obergeschoss|untergeschoss|og|ug|klasse|rennen|platz|reihe|runde|lebensjahr|jahr|monat|monats|tag|woche|\d{1,2}\.)/i,
  greet: /^(guten (?:tag|morgen|abend)|hallo|grüß gott|moin|servus|entschuldigung|entschuldigen sie(?: bitte)?|verzeihung|ja|nein|okay|ok|alles klar|gut|gerne?|sehr gerne?|natürlich|klar|tut mir leid|leider nein|leider nicht|danke(?: schön)?|vielen dank|bitte(?: schön| sehr)?|einen moment(?: bitte)?|moment(?: bitte)?|herzlich willkommen|willkommen|sehr gut|perfekt|prima|genau|kein problem),\s+(?=\S+\s+\S+)/i,
  neat: s => s,
  units: 'Uhr|Euro|Cent|Franken|Prozent|Minuten?|Stunden?|Tagen?|Tage|Nächten?|Nächte|Wochen?|Monaten?|Monate|Jahren?|Jahre|Meter|Kilometer|Kilogramm|Kilo|Gramm|Liter|Personen|Grad|Stück|Millionen|Million|km|kg|cm|mm|g|m|l',
  ask: {
    heard: 'Stute as "Stunde", Hengst as "hängst", Gleis as "gleich"',
    num: 'fünfundsiebzigtausend Euro → 75,000유로, halb sieben → 6시 30분, Viertel vor sieben → 6시 45분, dreiviertel sieben → 6시 45분, zwölf Euro fünfzig → 12.50유로',
    traps: '"halb sieben" is 6:30, never 7:30. "erster Stock" (1. Stock) is one floor above the ground floor: write 1층(우리나라식 2층), and Erdgeschoss is 1층. "in acht Tagen" is in a week and "in vierzehn Tagen" is in two weeks. "Stimmt so" means keep the change. "Danke" alone after an offer usually declines; "gerne", "genau" and "passt" agree.',
    tone: 'Always use Sie, never du.',
    sample: 'Ja, ich bleibe drei Nächte.',
  },
};
