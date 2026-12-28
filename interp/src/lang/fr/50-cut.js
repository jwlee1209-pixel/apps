// ───────────────────────── 불어: 말을 끊을 자리의 낱말표 ─────────────────────────
const words = s => new Set(s.split(/\s+/).filter(Boolean));
const CUT = (() => {
  const open2 = words("et ou mais car que qu' si le la les l' un une des du de d' au aux à en dans sur sous avec sans pour par chez vers mon ma mes votre vos notre nos son sa ses leur leurs ce cet cette ces très plus moins comme quand lorsque parce puisque quoique bien-que euh hum ne n' se s' me m' où dont ni entre depuis jusqu'à pendant selon");
  const open1 = words("je j' il elle on nous vous ils elles c' c'est est sont était étaient suis êtes sommes a ai avez avons ont avait aura va vont vais allons allez peut peuvent peux pouvez doit doivent dois devez veut voulez faut fait pas tout tous toute toutes environ aussi alors donc y qui quoi quel quelle combien comment pourquoi il-y il-y-a presque");
  const filler = words('euh heu hum hm mmm bah ben ah bon');
  const subj = words("je j' il elle on nous vous ils elles c' ça cela tu");
  const what = words("le la les l' ce cet cette ces un une mon ma mes votre vos notre nos son sa ses il-y");
  const aux = words("est sont était étaient suis êtes sommes a ai avez avons ont avait aura va vont vais allons allez peut peuvent peux pouvez pouvons doit doivent dois devez devons veut veulent voulez faut fait font pense pensent dit disent sera seront serait reste arrive part coûte vaut");
  const wh = words("qui quoi quand combien comment où pourquoi quel quelle quels quelles qu'est-ce");
  const tied = words("et ou ni mais car que qu' si comme quand lorsque parce puisque qui dont où de d' du des à au aux en dans sur avec sans pour par très pas aussi donc alors puis ensuite maintenant aujourd'hui demain hier ici là le la les l' un une ne n' se s' est-ce pense dit crois je j' il elle on nous vous ils elles ce me m' y");
  const prep = words("à au aux en dans sur sous avec sans pour par chez vers entre depuis jusqu'à pendant selon contre avant après durant dès");
  const det = words("le la les l' un une des mon ma mes votre vos notre nos son sa ses leur leurs ce cet cette ces");
  const when = words('lundi mardi mercredi jeudi vendredi samedi dimanche janvier février mars avril mai juin juillet août septembre octobre novembre décembre heures heure matin soir midi minuit an année semaine mois fin début');
  const says = words('dit disent pense pensent croit crois affirme explique annonce indique sais savez trouve');
  return { open2, open1, filler, subj,
    seam(p, a, b, c) {
      const S = inSet(subj, b), W = inSet(what, b);
      if (a === 'et') return S || /^(puis|ensuite|après|si|quand|là|alors|donc|maintenant)$/.test(b) ? 52 : W && aux.has(c) ? 44 : 0;
      if (a === 'mais') return 50;
      if (a === 'parce' || a === 'car' || a === 'puisque') return 46;
      if (a === 'donc' || a === 'alors' || a === 'puis' || a === 'ensuite' || a === 'après') return tied.has(p) || aux.has(p) ? 0 : S || W ? 46 : 10;
      if (a === 'ou') return S || aux.has(b) ? 40 : 0;
      if (/^(quand|lorsque|si|comme|bien)$/.test(a)) return tied.has(p) || aux.has(p) ? 0 : S || inSet(words("qu' que"), b) ? 32 : 10;
      if (/^est-ce$/.test(a) || a === "qu'est-ce") return wh.has(p) ? 0 : 50;
      if (/-(?:vous|t-il|t-elle|ce|t-on)$/.test(a)) return tied.has(p) || wh.has(p) ? 0 : 42;
      if (wh.has(a)) return tied.has(p) ? 0 : 36;
      if (/^(d'accord|voilà|bon|ben|oui|non|ok)$/.test(a)) return tied.has(p) || aux.has(p) ? 0 : 36;
      if (inSet(subj, a) && !inSet(tied, p)) return aux.has(p) ? 0 : 32;
      return 0;
    },
    clause(p, a, b, c) {
      const S = inSet(subj, b);
      if (a === 'et') return S ? 42 : aux.has(b) || aux.has(c) ? 34 : 7;
      if (a === 'que' || a.startsWith("qu'")) return says.has(p) ? 26 : tied.has(p) ? 0 : 20;
      if (a === 'qui' || a === 'dont' || a === 'où') return tied.has(p) ? 0 : 26;
      if (/^(selon|enfin|cependant|pourtant|toutefois|pendant|après|avant|sans)$/.test(a)) return tied.has(p) ? 0 : 30;
      if (a === 'pour') return tied.has(p) ? 0 : 17;
      if (prep.has(a)) return inSet(tied, p) ? 0 : when.has(b) ? 4 : 12;
      if (inSet(det, a) && aux.has(c)) return inSet(tied, p) ? 0 : 32;
      return 0;
    } };
})();
