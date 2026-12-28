// ───────────────────────── 스페인어 ─────────────────────────
const LANG = {
  id: 'es', dir: 'espanol', en: 'Spanish', where: 'in Spain or Latin America', heap: 740,
  get tag() { return WHO.place() === 'la' ? 'es-MX' : 'es-ES'; }, voice: () => (WHO.place() === 'la' ? ['es-MX', 'es-US', 'es-419', 'es-CO', 'es-AR', 'es-CL'] : ['es-ES']), gc: () => (WHO.place() === 'la' ? 'es-US' : 'es-ES'),
  places: [['', '스페인'], ['la', '중남미']], placeNote: '스페인에서는 billete·coche, 중남미에서는 boleto·carro처럼 낱말이 달라요. 목소리와 알아듣기도 그 지역 말로 바꿔요.',
  hello: () => 'Hola, buenos días. Hablo solo un poco de español.',
  termEx: 'plazo de entrega=납기',
  readNote: 'rr은 혀를 떨어 내는 소리예요. 스페인의 z·ci는 영어 th에 가깝지만 ㅅ으로 적었어요.',
  sexNote: 'perdido(남자)·perdida(여자)처럼 말하는 사람에 따라 끝이 달라지는 낱말에 써요.',
  notes: { entry: '스페인은 들어갈 때 얼굴 사진과 지문을 찍어요. 온라인 여행 허가(ETIAS)는 2026년 12월에 보니 2027년 4~6월에 시작할 예정이에요. 떠나기 전에 공식 누리집(travel-europe.europa.eu)에서 확인하세요. 중남미는 나라마다 달라요. 여권, 돌아가는 표, 숙소 예약을 바로 보여 줄 수 있게 준비하면 말이 막혀도 괜찮아요.', rail: '고속열차(AVE)는 타기 전에 짐 검사를 해요. 표는 내릴 때까지 버리지 마세요.', help: '스페인에서는 어디서나 112예요. 중남미는 나라마다 달라요(멕시코·아르헨티나는 911). 여권을 잃어버리면 경찰 신고서를 받아 한국 대사관에 연락하세요.' },
  abbr: /^(?:sr|sra|sres|srta|dr|dra|d|dña|ud|uds|vd|vds|av|avda|c|núm|no|tel|aprox|pág|ee|uu|izda|dcha)\.$|^(?:p\.ej|p\.m|a\.m)\.$/i,
  ordNext: /(?!)/,
  greet: /^(hola|buenos días|buenas tardes|buenas noches|buenas|perdone?|perdón|disculpe|oiga|mire|sí|no|vale|de acuerdo|bueno|muy bien|claro(?: que sí)?|por supuesto|lo siento(?: mucho)?|gracias|muchas gracias|un momento(?: por favor)?|perfecto|bienvenidos?|bienvenida|estupendo|genial|con mucho gusto|no hay problema),\s+(?=¿?\S+\s+\S+)/i,
  neat: s => s.replace(/(^|[.!?…]["”»)]*\s+)([^¿?.!…]*[^¿?.!…\s])\?/g, (m, a, b) => a + markAsk(b) + '?'),
  units: 'horas?|euros?|céntimos?|pesos?|dólares|dólar|minutos?|días?|noches?|semanas?|meses|mes|años?|metros?|kilómetros?|kilos?|gramos?|litros?|personas?|grados?|por ciento|millones|millón|km|kg|cm|mm|g|m|l|h',
  ask: {
    heard: 'yegua as "llega", potro as "otro", andén as "anden"',
    num: 'setenta y cinco mil euros → 75,000유로, las siete y media → 7시 30분, las ocho menos cuarto → 7시 45분, doce con cincuenta → 12.50유로',
    traps: '"las ocho menos cuarto" is 7:45. In Spain "primera planta" (primer piso) is one floor above the ground floor: write 1층(우리나라식 2층), and "planta baja" is 1층. "quince días" is two weeks and "ocho días" is a week. "mañana por la mañana" is 내일 아침. "vale", "venga" and "claro" agree; "no, gracias" declines.',
    tone: 'Always use usted, never tú.',
    sample: 'Sí, me quedo tres noches.',
    place: { '': 'Speak the Spanish of Spain (billete, coche, zumo, móvil).', la: 'Speak neutral Latin American Spanish (boleto, carro, jugo, celular) and never use the verb "coger".' },
  },
};
