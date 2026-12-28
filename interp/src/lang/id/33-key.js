// ───────────────────────── 인도네시아어: 견주는 꼴, 앞에 붙는 말, 물음의 모양 ─────────────────────────
// 입말의 꼴을 한 꼴로 모은다: nggak·gak → tidak, udah → sudah, gimana → bagaimana. 부르는 말(Pak·Bu·Mas·Mbak)과 군말(ya·dong·sih·kok)은 뺀다
const ID_SAME = { nggak: 'tidak', enggak: 'tidak', gak: 'tidak', ga: 'tidak', ndak: 'tidak', tak: 'tidak', udah: 'sudah', dah: 'sudah', gimana: 'bagaimana', dimana: 'di mana', kemana: 'ke mana', darimana: 'dari mana', disini: 'di sini', disana: 'di sana', kesini: 'ke sini', kesana: 'ke sana', aja: 'saja', pengen: 'mau', pengin: 'mau', ingin: 'mau', hendak: 'mau', kalo: 'kalau', sampe: 'sampai', bayarnya: 'bayar', apakah: '', kasih: 'kasih', makasih: 'terima kasih', trims: 'terima kasih', pake: 'pakai', dapet: 'dapat', bener: 'benar', betul: 'benar', iya: 'ya', baiklah: 'baik', oke: 'baik', ok: 'baik', kamu: 'anda', kalian: 'anda', saudara: 'anda', silahkan: 'silakan', mohon: 'tolong', harap: 'tolong', cuma: 'hanya', cuman: 'hanya', butuh: 'perlu', membutuhkan: 'perlu', memesan: 'pesan', menunggu: 'tunggu', membayar: 'bayar', menginap: 'menginap', nginap: 'menginap', nginep: 'menginap', toilet: 'toilet', kudanya: 'dia', hp: 'hp', handphone: 'hp', ponsel: 'hp' };
function keyOf(s) {
  const raw = ' ' + deaccent(bareFo(s)) + ' ';
  let t = squash(raw).split(' ').map(w => (w in ID_SAME ? ID_SAME[w] : w)).filter(Boolean).join(' ');
  t = ` ${t} `.replace(/ (?:pak|bapak|bu|ibu|mas|mbak|kak|bang|om|tante|dong|sih|deh|kok|lho|loh|nih|tuh|yah|nya|anda|para|saja dulu)(?= )/g, ' ').replace(/ ya (?=$)/, ' ').replace(/^ (?:ya|jadi|nah|oh|lalu|terus|dan)(?= \S)/, ' ').replace(/ (?:tidak|belum)(?= $)/, m => (/(?:^| )(?:mau|bisa|ada|perlu|sudah|boleh|suka|enak|punya|jadi) /.test(t) ? '' : m));
  return squash(t) || squash(raw);
}
const LANG_LEAD = [
  [/^(?:perhatian|(?:para )?penumpang(?: yang terhormat)?|bapak(?:,| dan)? ibu(?: yang terhormat| sekalian)*)[,.!:]*\s+/i, '여러분,'],
  [/^(?:selamat (?:pagi|siang|sore|malam)|halo|hai|permisi)(?:,? (?:pak|bu|mas|mbak))?[,.!]?\s+(?:selamat datang(?: di \p{L}+)?[,.!]?\s+)?/iu, '안녕하세요.'], [/^selamat datang(?: di \p{L}+)?[,.!]?\s+/iu, '어서 오세요.'], [/^(?:mohon )?maaf(?:,? (?:pak|bu|mas|mbak))?[,.!]?\s+/i, '죄송합니다.'],
  [/^(?:ya|iya|baik|oke|betul|siap|boleh),?\s+(?:pak|bu|mas|mbak)[,.!]?\s+|^(?:ya|iya|baik|oke|betul|siap)[,.]\s+/i, '네.'], [/^(?:tidak|bukan|belum),\s+/i, '아니요.'], [/^terima kasih(?: banyak)?(?:,? (?:pak|bu|mas|mbak))?[,.!]?\s+/i, '감사합니다.'], [/^(?:sebentar|tunggu sebentar|mohon tunggu sebentar)(?: ya|,|\.)?[,.!]?\s+(?=saya )/i, '잠시만요.'], [/^(?:sebentar|tunggu sebentar)(?: ya)?[,.!]\s+/i, '잠시만요.'],
  [/^(?:jadi|lalu|terus|nah|dan|oh)[,.]?\s+/i, ''], [/^(?:pak|bu|mas|mbak)[,.]?\s+/i, ''], [/^hari ini\s+/i, '오늘'], [/^besok\s+/i, '내일'],
];
const askShape = s => { const k = bareFo(s); return / atau /.test(k) && !/ atau (?:tidak|belum|nggak)$/.test(k) ? 'either' : WH_ID.test(k) && !/^(?:apakah|apa) (?:mau|bisa|boleh|sudah|ada|anda)/.test(k) ? 'wh' : /(?:^|\s)(?:mau|perlu|butuh|ingin)(?:\s|$)/.test(k) ? 'want' : /(?:^|\s)(?:bisa|boleh)(?:\s|$)/.test(k) ? 'can' : 'yesno'; };
const isRequest = s => /^(?:tolong|silakan|silahkan|mohon|harap|coba|tunggu|ikut|masuk|isi|tanda tangan|jangan)(?:\s|$)/i.test(bareFo(s)) || /\btolong\b/i.test(s);
