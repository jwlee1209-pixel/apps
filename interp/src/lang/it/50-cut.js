// ───────────────────────── 이탈리아어: 말을 끊을 자리의 낱말표 ─────────────────────────
const words = s => new Set(s.split(/\s+/).filter(Boolean));
const CUT = (() => {
  const open2 = words("e ed o ma perché che se il lo la i gli le l' un uno una un' di del dello della dei degli delle dell' d' a al allo alla ai agli alle all' da dal dalla dai dalle dall' in nel nella nei nelle nell' con su sul sulla sui sulle per tra fra senza mio mia miei mie suo sua suoi sue nostro nostra questo questa questi queste quello quella quel molto come quando dove mentre anche non mi si ci ne più ehm beh");
  const open1 = words("è sono era ho ha abbiamo hanno sta stanno va vanno può possono posso deve devono vuole vogliono vorrei c'è ci già ancora solo allora circa quasi io lei lui noi loro chi cosa quale quanto quanti");
  const filler = words('eh ehm mah beh boh mmm hm ah oh');
  const subj = words('io lei lui noi loro voi'), what = words("il lo la i gli le l' un una questo questa quello quella mi si ci ne gli non c'è");
  const aux = words("è sono era erano ho ha abbiamo hanno sta stanno va vanno può possono posso possiamo deve devono dobbiamo vuole vogliono vorrei vorremmo c'è ci fa fanno credo penso dice sa costa arriva parte viene serve bisogna");
  const wh = words("chi cosa che quando dove dov'è come com'è quale quali quanto quanti quante perché");
  const tied = words("e ed o ma perché che se come quando dove mentre di del della a al alla da in nel nella con su per tra non già anche solo allora poi adesso oggi domani ieri qui lì più il lo la i gli le l' un una uno mi si ci ne lo credo dice so");
  const prep = words("di del dello della dei degli delle dell' a al allo alla ai agli alle all' da dal dalla in nel nella con su sul sulla per tra fra senza durante secondo verso contro");
  const det = words("il lo la i gli le l' un uno una un' mio mia suo sua nostro nostra questo questa quel quella");
  const when = words('lunedì martedì mercoledì giovedì venerdì sabato domenica gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre oggi domani ieri mattina sera notte anno settimana mese le');
  const says = words('dice dicono detto crede credo penso pensa afferma spiega so sa sembra');
  return { open2, open1, filler, subj,
    seam(p, a, b, c) {
      const S = subj.has(b), W = inSet(what, b), V = aux.has(b);
      if (a === 'e' || a === 'ed') return S || V || /^(poi|allora|adesso|dopo|quindi|se|quando|anche|non|mi|ci|si|lo|la|li)$/.test(b) ? 50 : W && aux.has(c) ? 44 : 0;
      if (a === 'ma' || a === 'però') return 50;
      if (a === 'perché') return tied.has(p) ? 0 : 44;
      if (a === 'quindi' || a === 'così') return tied.has(p) || aux.has(p) ? 0 : 48;
      if (a === 'o') return S || V ? 40 : 0;
      if (/^(allora|poi|dopo|inoltre|adesso|bene|ecco|insomma)$/.test(a)) return tied.has(p) || aux.has(p) ? 0 : S || V || W ? 44 : 8;
      if (a === 'se' || a === 'quando' || a === 'mentre' || a === 'anche') return tied.has(p) ? 0 : a === 'anche' ? (b === 'se' ? 36 : 0) : 30;
      if (wh.has(a)) return tied.has(p) ? 0 : V || W ? 42 : 20;
      if (subj.has(a) && (V || b === 'non')) return tied.has(p) ? 0 : 34;
      if (/^(vuole|può|ha|c'è|è|deve|bisogna)$/.test(a) && !tied.has(p) && !aux.has(p) && !subj.has(p)) return 20;
      return 0;
    },
    clause(p, a, b, c) {
      const S = subj.has(b) || inSet(what, b);
      if (a === 'e' || a === 'ed') return S ? 24 : 7;
      if (a === 'che') return says.has(p) ? 26 : tied.has(p) ? 0 : 20;
      if (a === 'dove' || a === 'cui' || a === 'come') return tied.has(p) ? 0 : 22;
      if (/^(secondo|inoltre|mentre|infine|senza|durante|dopo|prima)$/.test(a)) return tied.has(p) ? 0 : 30;
      if (a === 'per') return tied.has(p) ? 0 : when.has(b) ? 4 : 15;
      if (inSet(prep, a)) return tied.has(p) || /^d/.test(a) ? 0 : when.has(b) ? 4 : 12;
      if (inSet(det, a) && aux.has(c)) return tied.has(p) ? 0 : 32;
      return 0;
    } };
})();
