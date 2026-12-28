// ───────────────────────── 스페인어: 말을 끊을 자리의 낱말표 ─────────────────────────
const words = s => new Set(s.split(/\s+/).filter(Boolean));
const CUT = (() => {
  const open2 = words('y e o u pero porque que si el la los las un una unos unas de del al a en con sin por para mi mis su sus nuestro nuestra nuestros nuestras este esta estos estas ese esa esos esas muy tan cada como cuando donde aunque mientras sobre entre hasta desde hacia según eh em pues ni lo le les se me nos más');
  const open1 = words('es son está están era eran fue ser estar ha han he hemos había tiene tienen tengo tenemos hay puede pueden puedo podemos debe deben quiere quieren quiero va van voy vamos usted ustedes yo él ella ellos nosotros no ya también solo entonces unos casi aproximadamente alrededor qué quién cuándo dónde cómo cuál cuánto');
  const filler = words('eh em este mmm hm pues bueno ah ay');
  const subj = words('yo usted ustedes él ella ellos ellas nosotros nosotras tú');
  const what = words('esto eso este esta ese esa el la los las mi su nuestro nuestra lo le les se me nos no te');
  const aux = words('es son está están estaba era eran fue fueron ha han he hemos había tiene tienen tengo tenemos tenía hay puede pueden puedo podemos podría debe deben quiere quieren quiero queremos va van voy vamos iba necesita necesitan necesito creo pienso dice dicen dijo sabe sabemos hace hacen quería sería tendría llega sale viene cuesta vale');
  const wh = words('qué quién quiénes cuándo dónde adónde cómo cuál cuáles cuánto cuánta cuántos cuántas');
  const tied = words('y e o u ni pero porque que si como cuando donde aunque mientras de del a al en con sin por para muy no ya también solo entonces luego después ahora hoy mañana ayer aquí allí más el la los las un una lo le les se me nos creo dice sabe');
  const prep = words('de del a al en con sin por para sobre entre hasta desde hacia según durante contra ante tras');
  const det = words('el la los las un una unos unas mi su sus nuestro nuestra este esta estos estas ese esa esos esas');
  const when = words('lunes martes miércoles jueves viernes sábado domingo enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre hoy mañana ayer noche tarde año semana mes próximo próxima pasado pasada las');
  const says = words('dice dicen dijo dijeron cree creen creo piensa afirma aseguró explicó señaló informó sabe');
  return { open2, open1, filler, subj,
    seam(p, a, b, c) {
      const S = subj.has(b), W = what.has(b), V = aux.has(b);
      if (a === 'y' || a === 'e') return S || V || /^(entonces|luego|después|ahora|si|cuando|también|además|allí|aquí)$/.test(b) || /^(se|me|nos|lo|le|les|no)$/.test(b) ? 50 : W && aux.has(c) ? 44 : 0;
      if (a === 'pero') return 50;
      if (a === 'porque') return 46;
      if (a === 'así' && b === 'que') return 52;
      if (a === 'aunque' || a === 'mientras') return tied.has(p) ? 0 : 38;
      if (a === 'o') return S || V ? 40 : 0;
      if (/^(entonces|luego|después|además|también|ahora|bueno|pues|vale)$/.test(a)) return tied.has(p) || aux.has(p) ? 0 : S || V || W ? 44 : 8;
      if (a === 'si' || a === 'cuando') return tied.has(p) ? 0 : 30;
      if (wh.has(a)) return tied.has(p) ? 0 : V || W ? 42 : 20;
      if (subj.has(a) && (V || b === 'no')) return tied.has(p) ? 0 : 34;
      if (/^(quiere|puede|tiene|necesita|desea|le|les|hay|está|es)$/.test(a) && !tied.has(p) && !aux.has(p) && !subj.has(p)) return a === 'le' || a === 'les' ? 22 : 20;
      if (/^(esto|eso)$/.test(a) && V) return tied.has(p) ? 0 : 30;
      return 0;
    },
    clause(p, a, b, c) {
      const S = subj.has(b) || what.has(b);
      if (a === 'y' || a === 'e') return S ? 24 : 7;
      if (a === 'que') return says.has(p) ? 26 : tied.has(p) ? 0 : 20;
      if (a === 'donde' || a === 'quien' || a === 'como') return tied.has(p) ? 0 : 22;
      if (/^(según|además|mientras|finalmente|sin|durante|tras)$/.test(a)) return tied.has(p) ? 0 : 32;
      if (a === 'para' || a === 'por') return tied.has(p) ? 0 : when.has(b) ? 4 : 15;
      if (prep.has(a)) return tied.has(p) || a === 'de' || a === 'del' ? 0 : when.has(b) ? 4 : 12;
      if (det.has(a) && aux.has(c)) return tied.has(p) ? 0 : 32;
      return 0;
    } };
})();
