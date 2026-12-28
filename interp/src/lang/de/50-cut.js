// ───────────────────────── 독일어: 말을 끊을 자리의 낱말표 ─────────────────────────
const words = s => new Set(s.split(/\s+/).filter(Boolean));
const CUT = (() => {
  // 이 말로 끝나면 뒤가 더 있다(open2 틀림없이, open1 그럴 수도)
  const open2 = words('und oder aber sondern denn weil dass ob wenn als wie der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner mein meine meinen meinem meiner sein seine seinen ihr ihre ihren ihrem ihrer unser unsere unseren unserem unserer dieser diese dieses diesen diesem jeder jede jedes jeden zum zur im am beim vom ins ans für mit ohne durch gegen sehr zwischen äh ähm also damit obwohl während bevor nachdem falls sowie beziehungsweise');
  const open1 = words('ich wir er sie es man ist sind war waren bin habe haben hat hatte hatten wird werden wurde wurden kann können könnte könnten muss müssen soll sollen sollte will wollen möchte möchten darf dürfen auf an in zu von bei nach aus seit bis um über unter vor hinter neben ab nicht noch schon auch nur dann da so etwas etwa ungefähr circa rund wo was wer wann warum wohin woher welche welcher welches');
  const filler = words('äh ähm ehm hm hmm mhm ja tja naja öh');
  const subj = words("ich wir er sie es man");
  const what = words('das der die dies dieser diese dieses mein meine unser unsere ihr ihre sein seine der');
  const aux = words('ist sind war waren bin habe haben hat hatte hatten wird werden wurde wurden kann können könnte könnten konnte konnten muss müssen musste mussten soll sollen sollte sollten will wollen wollte wollten möchte möchten darf dürfen durfte geht gibt gab ging kommt kam macht machen machte steht stand liegt lag läuft lief bleibt blieb braucht brauchen glaube denke finde sagt sagte heißt würde würden wäre wären hätte hätten');
  const wh = words('was wer wann wo warum wieso weshalb wie welche welcher welches welchen wohin woher');
  const tied = words('und oder aber sondern denn weil dass ob wenn als wie was wer wo wann warum damit obwohl während bevor nachdem falls bis seit der die das den dem ein eine einen einem einer zu von mit für auf an in bei nach aus um über unter vor nicht auch nur noch schon sehr dann da so jetzt heute morgen gestern hier dort deshalb deswegen darum trotzdem natürlich vielleicht leider gerade');
  const prep = words('in im ins an am auf für mit ohne durch gegen bei beim von vom nach aus seit bis über unter vor hinter neben zwischen während wegen trotz zu zum zur um');
  const det = words('der die das den dem des ein eine einen einem einer kein keine keinen mein meine unser unsere ihr ihre sein seine dieser diese dieses');
  const when = words('montag dienstag mittwoch donnerstag freitag samstag sonnabend sonntag januar februar märz april mai juni juli august september oktober november dezember uhr heute morgen gestern abend nacht mittag jahr woche monat wochenende ende anfang');
  const says = words('sagt sagte sagen sagten meint meinte glaubt glaube denkt denke heißt berichtet berichten erklärt erklärte teilte');
  return { open2, open1, filler, subj,
    seam(p, a, b, c) {
      const S = subj.has(b), W = what.has(b), V = aux.has(b);
      if (a === 'und') return S || V || /^(dann|da|wenn|jetzt|danach|deshalb|deswegen|dort|hier|vielleicht)$/.test(b) ? 52 : W && aux.has(c) ? 46 : W ? 22 : 0;
      if (a === 'aber') return 50;
      if (a === 'denn') return S || W ? 46 : 0;
      if (a === 'sondern') return 40;
      if (a === 'weil' || a === 'obwohl' || a === 'damit' || a === 'nachdem' || a === 'bevor') return tied.has(p) ? 0 : 44;
      if (a === 'oder') return S || V || W && aux.has(c) ? 42 : 0;
      if (/^(also|deshalb|deswegen|darum|trotzdem|außerdem|danach|dann|allerdings)$/.test(a)) return tied.has(p) || aux.has(p) ? 0 : V || S ? 46 : 12;
      if (a === 'wenn' || a === 'falls' || a === 'während') return tied.has(p) ? 0 : S || W ? 34 : 14;
      if (/^(okay|ok|gut|genau|ja|nein)$/.test(a)) return tied.has(p) || aux.has(p) ? 0 : S || V || W ? 40 : 0;
      if (/^(haben|möchten|können|könnten|wollen|sind|brauchen|dürfen|kennen|wissen|würden)$/.test(a) && b === 'sie') return tied.has(p) ? 0 : 50;
      if (wh.has(a) && aux.has(b)) return tied.has(p) ? 0 : 40;
      if (subj.has(a) && V) return tied.has(p) || aux.has(p) ? 0 : 32;
      if (/^(das|es|der|die|hier|da|dort|heute|morgen|jetzt)$/.test(a) && V) return tied.has(p) || aux.has(p) ? 0 : 28;
      return 0;
    },
    clause(p, a, b, c) {
      const S = subj.has(b) || what.has(b);
      if (a === 'und') return aux.has(b) || aux.has(c) ? 40 : 7;
      if (a === 'dass' || a === 'ob') return says.has(p) ? 26 : 22;
      if (a === 'wo' || a === 'wie' || a === 'als') return tied.has(p) ? 0 : S ? 28 : 8;
      if (/^(um|ohne|statt)$/.test(a)) return tied.has(p) ? 0 : 20;
      if (/^(der|die|das|denen|deren|dessen)$/.test(a) && S) return tied.has(p) ? 0 : 18;
      if (/^(meanwhile|inzwischen|unterdessen|schließlich|zudem|darüber|gleichzeitig|laut|nach)$/.test(a)) return a === 'nach' ? 14 : 42;
      if (prep.has(a)) return when.has(b) ? 4 : tied.has(p) || det.has(p) ? 0 : 13;
      if (det.has(a) && aux.has(c)) return tied.has(p) ? 0 : 32;
      return 0;
    } };
})();
