// ───────────────────────── 인도네시아어: 앱 인식기가 귀 기울일 말, 앱 번역기에 넣기 전후에 손보는 말 ─────────────────────────
const EAR_HORSE = 'kuda, kuda pacu, pejantan, induk, bunting, anak kuda, joki, kandang, pacuan, peternakan, pelatih, silsilah, tapal kuda, pincang, kolik, rontgen, lelang, betina, jantan, kebiri, yearling, trot, galop';
const HEARD_LIFE = [], HEARD_HORSE = [[/\bbanting\b(?! harga)/gi, 'bunting'], [/\bjogi\b/gi, 'joki'], [/\bkadang (?=kuda|ini|nomor|\d)/gi, 'kandang ']];
const hm = (h, m) => { h = +h; const t = ((h * 60 + m) % 1440 + 1440) % 1440, hh = Math.floor(t / 60); return `${h <= 12 && !hh ? 12 : hh}:${p2(t % 60)}`; };       // 8, -30 → 7:30
const EASY_LIFE = [
  [/\b(?:jam |pukul )?setengah (\d{1,2})\b(?! ?(?:kilo|liter|jam|hari|juta|ribu))/gi, (m, h) => `jam ${hm(h, -30)}`], [/\b(jam|pukul) (\d{1,2}) (lewat|lebih|kurang) (seperempat|\d{1,2})(?: menit)?\b/gi, (m, j, h, s, x) => `jam ${hm(h, (/^s/i.test(x) ? 15 : +x) * (/^k/i.test(s) ? -1 : 1))}`],
  [/\b(?:Rp\.? ?)?(\d[\d.,]*) (ribu|juta|miliar)\b(?! ?(?:orang|kali|ekor|euro|dolar|won|penduduk|kilometer|km|meter))(?: rupiah| perak)?/gi, (m, n, u) => `${fmtId(Math.round(numVal(n) * ({ r: 1e3, j: 1e6, m: 1e9 }[u[0].toLowerCase()])))} IDR`], [/\bRp\.? ?(\d[\d.]*)/gi, '$1 IDR'], [/\brupiah\b/gi, 'IDR'], [/\b(harga|total|ongkos|biaya|tarif)(nya)? (?:adalah |jadi |itu |semua(?:nya)? )?(\d{1,3}\.\d{3}(?:\.\d{3})*)(?! ?(?:IDR|euro|dolar|won|orang|kilo|meter|\d))/gi, '$1$2 $3 IDR'],      // rupiah 는 달러로 옮긴다 → IDR 로 넣으면 그대로 둔다
  [/\b(?:nggak|gak|enggak|ga)\b/gi, 'tidak'], [/\budah\b/gi, 'sudah'], [/\bgimana\b/gi, 'bagaimana'], [/\baja\b/gi, 'saja'], [/\bpengen\b/gi, 'ingin'], [/\bkalo\b/gi, 'kalau'], [/ (?:ya|dong|sih|deh|kok|lho|nih|kan)(?=[?.!,]|$)/gi, ''], [/^(?:Pak|Bu|Mas|Mbak|Kak)[, ]+/i, ''], [/[, ]+(?:Pak|Bu|Mas|Mbak|Kak)(?=[?.!,]|$)/gi, ''],
  [/\btidak usah\b/gi, 'tidak perlu'], [/\bkembaliannya (?:buat|untuk) (?:\w+ )?saja\b|\bambil saja kembaliannya\b/gi, 'Anda boleh menyimpan sisa uangnya'], [/\bkembaliannya\b/gi, 'uang sisanya'], [/\bdibungkus\b/gi, 'dibawa pulang'], [/\b(kamar|paspor|koper|tas|nama|pesanan|barang|tiket|meja|kunci|bagasi|alamat|reservasi|kartu)nya\b/gi, '$1 Anda'], [/\bjalur (\d+)/gi, 'peron $1'], [/\bmenyimpan sisa uangnya\b/gi, 'menyimpan sisa uangnya'],
];
// 번역기는 영어로 옮길 때 영어 낱말을 그대로 두는 일이 많다 → 잘못 옮기는 말 용어는 아예 영어 낱말로 바꿔 넣는다(Decktaxe → stud fee)
const EASY_HORSE = [
  [/\bbunting\b/gi, 'hamil'], [/\bhamil (?:dari|oleh) (?=\p{L})/giu, 'hamil oleh '], [/\b(?:biaya|harga|tarif) (?:kawin|pejantan|pemacekan|pacak)(nya)?( (?:pejantan|kuda) ini)?\b/gi, (m, a, b) => 'stud fee' + (b ? ' untuk kuda ini' : '')], [/\banak kuda jantan\b|\bkuda jantan muda\b/gi, 'foal jantan'], [/\banak kuda betina\b|\bkuda betina muda\b/gi, 'foal betina'], [/\bkuda jantan\b/gi, 'pejantan'], [/\binduknya\b/gi, 'ibunya'], [/\b(\d+) (?:ekor )?induk\b/gi, '$1 mares'], [/\binduk\b(?! perusahaan)/gi, 'broodmare'], [/\bmengawini\b/gi, 'kawin dengan'],
  [/\banak kuda (?:umur|berumur|usia) (?:satu|1) tahun\b/gi, 'yearling'], [/\banak kuda\b/gi, 'foal'], [/\bkuda (?:kebiri|yang (?:sudah )?dikebiri)\b/gi, 'gelding'], [/\b(\d+) kandang\b/gi, '$1 kandang kuda'], [/\bkandang(?:nya)?\b(?! kuda)/gi, 'kandang kuda'], [/\btukang tapal(?: kuda)?\b/gi, 'tukang besi'],
  [/\b(?:pernah |sedang |kena )?kolik\b/gi, m => (/^p/i.test(m) ? 'pernah sakit perut' : 'sakit perut')], [/\bkaki (depan|belakang) (kiri|kanan)\b/gi, 'di kaki $1 $2'], [/\bdi di\b/gi, 'di'], [/\bsilsilahnya\b/gi, 'pedigree-nya'], [/\bsilsilah\b/gi, 'pedigree'], [/\bpacuan(?: kuda)?\b/gi, 'balapan kuda'], [/\bharga (?:dasar|batas)\b/gi, 'harga minimum'], [/\bberanak\b/gi, 'melahirkan'],
];
LANG.dayPart = /\b(?:pagi|siang|sore|malam|subuh|dini hari|tengah malam)\b/i;
// 앱 번역기가 낸 인도네시아어: kamu·kau 로 나온 말을 Anda 로, 지어낸 달러 빼기
// 우리말 → 영어 → 외국어의 가운데 영어에서, 이 말로 옮길 때만 틀리는 말 낱말
const EN_FO_HORSE = [[/\bcolt\b/gi, 'young male horse'], [/\bfilly\b/gi, 'young female horse'], [/\bmares\b/gi, 'female horses'], [/\bmare\b/gi, 'female horse'], [/\blame in\b/gi, 'limping on']];
function OWN_FO(t, ko, horse) {
  const like = (a, b) => (/^\p{Lu}/u.test(a) ? capFo(b) : b);
  t = t.replace(/\b(?:kamu|kau|engkau|kalian)\b/gi, 'Anda').replace(/\b(\p{L}{3,})mu\b(?!\p{L})/gu, (m, w) => (/^(?:ka|se|ta|te|ra|ja|bu|le|ne|ke|pertem|ber|ti)$/i.test(w) || /^(?:bertem|jam|tam|ilm|sem|kam|menem|pertem)u?$/i.test(w) ? m : `${w} Anda`)).replace(/\b(?:aku|gue|gw)\b/gi, m => like(m, 'saya')).replace(/\b(?:nggak|gak)\b/gi, m => like(m, 'tidak'));
  if (!/오전|아침|새벽|오후|낮|저녁|밤/.test(ko)) t = t.replace(/ (?:pagi|siang|sore|malam)(?=[ .,?!]|$)/g, (m, i, s) => (/(?:jam|pukul) [\d:.]+$/i.test(s.slice(0, i)) ? '' : m));
  if (/루피아/.test(ko)) t = t.replace(/\b(?:dolar|won|euro)\b/gi, 'rupiah');
  t = t.replace(/\b(?:platform|anjungan)\b/gi, m => like(m, 'peron')).replace(/\b(perut|kepala|kaki|tangan|gigi|leher|punggung|teman|istri|suami|anak|paspor|dompet|tas|koper|nama|kamar|mobil|ponsel|tiket|kuda)ku\b/gi, '$1 saya').replace(/\b(padaku|kepadaku)\b/g, 'kepada saya');
  if (/빼/.test(ko)) t = t.replace(/\bmenghapus\b/g, 'tidak memakai');
  if (horse) t = t.replace(/\bhamil\b/g, 'bunting').replace(/\b(?:biaya|harga|tarif) (?:pembiakan|penangkaran|perkawinan|stud|peternakan)\b/gi, 'biaya kawin').replace(/\bkuda jantan (?:untuk )?pembiakan\b/g, 'pejantan').replace(/\bkuda poni betina\b/g, 'kuda betina muda').replace(/\bfarrier\b/gi, 'tukang tapal kuda').replace(/\b(?:ketimpangan|lumpuh)\b/g, 'pincang').replace(/\bbiaya (?:pejantan|kuda jantan)\b/g, 'biaya kawin');
  return capFo(t);
}
