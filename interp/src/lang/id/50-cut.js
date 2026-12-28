// ───────────────────────── 인도네시아어: 말을 끊을 자리의 낱말표 ─────────────────────────
const words = s => new Set(s.split(/\s+/).filter(Boolean));
const CUT = (() => {
  const open2 = words('dan atau tetapi tapi karena kalau yang di ke dari untuk dengan pada dalam oleh sebagai supaya agar jika bahwa sangat para si sang seorang sebuah seekor setiap tentang antara tanpa seperti sampai hingga sejak serta sedang akan se per eh em anu kira-kira sekitar');
  const open1 = words('saya kami kita dia mereka anda bapak ibu ini itu ada adalah bisa boleh mau harus perlu sudah belum masih tidak bukan juga hanya cuma lebih paling jam nomor berapa apa siapa mana kapan jadi lalu terus kemudian');
  const filler = words('eh em anu hmm hm ah oh nah');
  const subj = words('saya kami kita dia mereka anda bapak ibu aku beliau'), what = words('ini itu ada');
  const aux = words('ada adalah bisa boleh mau harus perlu sudah belum masih tidak akan sedang punya jadi');
  const wh = words('apa siapa kapan mana berapa bagaimana gimana kenapa mengapa apakah');
  const tied = words('dan atau tapi tetapi karena kalau yang di ke dari untuk dengan pada dalam oleh jika bahwa supaya agar seperti sangat sudah belum tidak juga hanya akan bisa mau harus ini itu kepada buat bagi milik sama antara kira tahu bilang kata');
  const prep = words('di ke dari untuk dengan pada dalam oleh tentang tanpa sampai hingga sejak antara selama');
  const when = words('senin selasa rabu kamis jumat sabtu minggu januari februari maret april mei juni juli agustus september oktober november desember hari ini besok kemarin lusa pagi siang sore malam tahun bulan jam');
  const says = words('bilang kata mengatakan berkata pikir kira percaya yakin tahu harap berharap');
  return { open2, open1, filler, subj,
    seam(p, a, b, c) {
      const S = subj.has(b), V = aux.has(b);
      if (a === 'dan') return S || V || /^(kemudian|lalu|setelah|sekarang|juga)$/.test(b) ? 50 : what.has(b) ? 40 : 0;
      if (a === 'tapi' || a === 'tetapi' || a === 'namun') return 50;
      if (a === 'karena' || a === 'soalnya' || a === 'sehingga') return 46;
      if (a === 'jadi') return tied.has(p) || aux.has(p) ? 0 : S || V || what.has(b) ? 48 : 12;
      if (a === 'atau') return S || V ? 40 : 0;
      if (a === 'lalu' && (when.has(p) || /^(tahun|bulan|minggu|hari|abad|jam|menit|waktu|masa|malam|yang)$/.test(p)) || a === 'terus' && b === 'menerus') return 0;      // tahun lalu(지난해) · terus menerus(줄곧)
      if (/^(lalu|kemudian|terus|setelah|sekarang|selain|makanya)$/.test(a)) return tied.has(p) ? 0 : 44;
      if (/^(kalau|jika|ketika|waktu|saat|sebelum|sesudah|walaupun|meskipun)$/.test(a)) return tied.has(p) ? 0 : S || V ? 34 : 24;
      if (/^(apakah|kenapa|bagaimana|gimana|berapa|kapan|siapa)$/.test(a)) return tied.has(p) ? 0 : 38;
      if (subj.has(a) && (V || !tied.has(p))) return tied.has(p) || aux.has(p) ? 0 : V ? 34 : 24;
      if (/^(ada|silakan|tolong|mohon|boleh|mau)$/.test(a)) return tied.has(p) || subj.has(p) || aux.has(p) ? 0 : 30;
      return 0;
    },
    clause(p, a, b, c) {
      if (a === 'yang') return tied.has(p) ? 0 : 18;
      if (a === 'bahwa') return says.has(p) ? 26 : 22;
      if (/^(menurut|selain|akhirnya|sementara|sedangkan|untuk|supaya|agar)$/.test(a)) return tied.has(p) ? 0 : a === 'untuk' ? 16 : 32;
      if (prep.has(a)) return tied.has(p) ? 0 : when.has(b) ? 4 : 13;
      return 0;
    } };
})();
