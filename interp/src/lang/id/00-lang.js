// ───────────────────────── 인도네시아어 ─────────────────────────
// 앱 인식기가 부호도 큰 글자도 주지 않는다(plain) → 말을 쉬는 곳에서 끊고, 첫 글자와 끝 부호는 앱이 붙인다
const LANG = {
  id: 'id', dir: 'indonesia', en: 'Indonesian', where: 'in Indonesia', heap: 540, plain: true, coin: '루피아',
  get tag() { return 'id-ID'; }, voice: () => ['id-ID'], gc: () => 'id-ID',
  places: [['', '']], placeNote: '',
  hello: () => 'Selamat siang. Saya hanya bisa sedikit bahasa Indonesia.',
  termEx: 'waktu pengiriman=납기',
  readNote: '글자 e는 ‘에’로도 ‘으’로도 소리 나는데 글만으로는 알 수 없어, 자주 쓰는 낱말만 맞춰 두었어요.',
  sexNote: '',
  earBy: 'spacewave의 zipformer(MIT)', mtBy: '과 Helsinki-NLP의 OPUS-MT(Apache 2.0, 인도네시아어→영어)',
  notes: { track: '인도네시아에서는 돈을 거는 일이 법으로 금지돼 있어요. 경주는 보기만 하세요.', entry: '도착 사흘 전부터 온라인 입국 신고서(allindonesia.imigrasi.go.id, 무료)를 쓸 수 있어요. 받은 QR을 사진으로 남겨 두고 공항에서 보여 주세요. 비자는 따로예요. 여권, 돌아가는 표, 숙소 예약을 바로 보여 줄 수 있게 준비하면 말이 막혀도 괜찮아요.', rail: '장거리 기차는 탈 때 표의 이름과 여권을 견줘 봐요. 여권을 꺼내기 쉬운 곳에 두세요.', car: '인도네시아는 차가 왼쪽으로 다녀요. 운전기사가 딸린 차를 빌리면 마음이 놓여요.', shop: '시장이나 기념품 가게에서는 값을 깎아 부르는 일이 흔해요. 대형 마트와 백화점은 정한 값대로 받아요.', taxi: '차를 부르는 앱(Grab·Gojek)은 값이 미리 정해져 흥정할 일이 없어요. 택시는 미터기(argo)를 켰는지 보세요.', help: '경찰은 110, 구급차는 118·119, 소방은 113, 여러 곳에서 112로도 돼요. 여권을 잃어버리면 경찰 신고서를 받아 한국 대사관에 연락하세요.' },
  tel: { help: '경찰 110 · 구급 119 · 소방 113 · 영사안전콜센터 +82-2-3210-0404', health: '구급 119' },
  abbr: /^(?:dr|drs|prof|ir|jl|jln|no|rp|bpk|sdr|tgl|hlm|dll|dsb|dst|yth|tlp|telp|min|maks|kec|kab|a|m)\.$|^(?:s\.d|a\.n|u\.p)\.$/i,
  ordNext: /(?!)/,
  greet: /^(selamat (?:pagi|siang|sore|malam|datang)|halo|hai|permisi|terima kasih(?: banyak)?),?\s+(?=\S+\s+\S+)|^(maaf|ya|iya|tidak|baik|oke|sebentar|silakan|betul|boleh),\s+(?=\S+\s+\S+)/i,
  neat: s => s,
  units: 'jam|menit|detik|hari|malam|minggu|bulan|tahun|rupiah|ribu|juta|miliar|euro|dolar|orang|buah|ekor|meter|kilometer|kilo|gram|liter|derajat|persen|km|kg|cm|mm|g|m|l',
  ask: {
    heard: 'joki as "jogi", kandang as "kadang", bunting as "banting"',
    num: 'dua puluh lima ribu rupiah → 25,000루피아, seratus lima puluh ribu → 150,000루피아, setengah delapan → 7시 30분, jam tujuh kurang seperempat → 6시 45분',
    traps: '"setengah delapan" is 7:30, never 8:30. Prices are often said without rupiah, and sometimes even without ribu: add 루피아 when it is clearly a price. pagi is 아침, siang is 낮, sore is 오후 and malam is 저녁 or 밤. "lantai dua" is 2층. Bapak, Ibu, Pak, Bu, Mas and Mbak only address people: write 선생님, 기사님 or 저기요, or leave them out. "boleh", "bisa" and "siap" accept; "tidak usah", "nanti saja" and "belum" decline or mean not yet.',
    tone: 'Use polite everyday Indonesian (Anda, tolong, boleh, bisa), neither stiff nor slangy, and do not guess whether PARTNER is Bapak or Ibu.',
    sample: 'Ya, saya menginap tiga malam.',
  },
};
