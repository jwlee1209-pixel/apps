// ───────────────────────── 이탈리아어 ─────────────────────────
const LANG = {
  id: 'it', dir: 'italiano', en: 'Italian', where: 'in Italy or another Italian-speaking place', heap: 740,
  get tag() { return 'it-IT'; }, voice: () => ['it-IT', 'it-CH'], gc: () => 'it-IT',
  places: [['', '']], placeNote: '',
  hello: () => 'Buongiorno. Parlo solo un po’ di italiano.',
  termEx: 'termine di consegna=납기',
  readNote: 'gli·gn처럼 우리말에 없는 소리는 가까운 소리로 적었으니 참고만 하세요.',
  sexNote: 'stanco(남자)·stanca(여자)처럼 말하는 사람에 따라 끝이 달라지는 낱말에 써요.',
  notes: { entry: '유럽은 들어갈 때 얼굴 사진과 지문을 찍어요. 온라인 여행 허가(ETIAS)는 2026년 12월에 보니 2027년 4~6월에 시작할 예정이에요. 떠나기 전에 공식 누리집(travel-europe.europa.eu)에서 확인하세요. 여권, 돌아가는 표, 숙소 예약을 바로 보여 줄 수 있게 준비하면 말이 막혀도 괜찮아요.', rail: '종이표는 타기 전에 역에 있는 단말기에 찍어 시각을 남겨야 해요. 찍지 않으면 표가 있어도 벌금을 낼 수 있어요.', car: '도심에는 허가받은 차만 들어가는 구역(ZTL)이 많아요. 표지가 보이면 들어가지 마세요. 나중에 벌금이 나와요.' },
  abbr: /^(?:sig|sigg|dott|prof|ing|avv|arch|geom|n|nr|tel|ca|pag|art|min|max|es)\.$|^(?:sig\.ra|sig\.na|dott\.ssa|p\.es|a\.m|p\.m)\.?$/i,
  ordNext: /(?!)/,
  greet: /^(buongiorno|buona ?sera|salve|ciao|scusi|mi scusi|sì|no|va bene|d['’]accordo|certo|certamente|perfetto|benissimo|mi dispiace|grazie(?: mille)?|un (?:attimo|momento)(?: per favore)?|prego|benvenut[oiae]|ecco|bene|ottimo|ok),\s+(?=\S+\s+\S+)/i,
  neat: s => s.replace(/['`´]/g, '’'),
  units: 'ore|ora|euro|centesimi|centesimo|minuti|minuto|giorni|giorno|notti|notte|settimane|settimana|mesi|mese|anni|anno|metri|metro|chilometri|chilometro|chili|chilo|grammi|litri|litro|persone|persona|gradi|per cento|milioni|milione|km|kg|cm|mm|g|m|l|h',
  ask: {
    heard: 'monta as "molta", fattrice as "fattore", binario as "bimario"',
    num: 'settantacinquemila euro → 75,000유로, le sette e mezza → 7시 30분, le otto meno un quarto → 7시 45분, dodici e cinquanta → 12.50유로',
    traps: '"le otto meno un quarto" is 7:45. "primo piano" is one floor above the ground floor: write 1층(우리나라식 2층), and "piano terra" is 1층. "quindici giorni" is two weeks and "otto giorni" is a week. "Prego" can mean 천만에요, 들어오세요, 말씀하세요 or 여기 있습니다: choose by the situation. "va bene", "certo" and "volentieri" agree; "no, grazie" declines.',
    tone: 'Always use Lei, never tu.',
    sample: 'Sì, resto tre notti.',
  },
};
