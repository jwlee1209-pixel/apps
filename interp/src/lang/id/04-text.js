// ───────────────────────── 인도네시아어: 묻는 말인지 ─────────────────────────
// 앱 인식기는 부호를 주지 않는다 → 묻는 낱말(문장 어디에나 온다), 끝의 ya·kan·tidak·nggak, 앞의 apakah·boleh·bisa·mau 로 가린다
const WH_ID = /(?:^|\s)(?:apa|apakah|siapa|kapan|di mana|dimana|ke mana|kemana|dari mana|darimana|yang mana|mana|berapa|bagaimana|gimana|kenapa|mengapa|ngapain|keberapa|seberapa)(?=\s|$)/i;
const NOT_WH_ID = /(?:^|\s)(?:apa-apa|apa pun|apapun|siapa pun|siapapun|kapan saja|mana saja|berapa pun|apa saja boleh|tidak apa)(?=\s|$)|(?:tidak|nggak|belum|kurang) tahu (?:apa|kapan|di mana|berapa)/i;
const V1_ID = /^(?:pak |bu |mas |mbak |maaf |permisi |halo |selamat \p{L}+ )*(?:mau|boleh|bisa|perlu|butuh|ada|sudah|suka|punya|pernah|masih|jadi|betul)(?=\s).*(?:tidak|nggak|gak|enggak|belum|ya|kan)$|^(?:pak |bu |mas |mbak |maaf |permisi )*(?:mau |perlu |butuh |boleh saya|boleh kami|bisa saya|bisa kami|bisa tolong|bisa bantu|sudah (?:pesan|siap|selesai|booking|punya)|ada (?:yang|alergi|bagasi|lagi|keluhan|demam|reservasi)|punya )/iu;
const TAG_ID = /\s(?:kan|ya kan|bukan|atau tidak|atau belum|nggak|gak|tidak)$/i;
function isAsk(s) {
  s = squash(s);
  if (Q_END.test(s)) return true;
  if (STOP_END.test(s) && !/\.{2,}$/.test(s)) return false;
  const t = bareFo(s);
  return WH_ID.test(t) && !NOT_WH_ID.test(t) || V1_ID.test(t) || TAG_ID.test(t) && t.split(' ').length > 2;
}
