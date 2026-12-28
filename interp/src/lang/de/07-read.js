// ───────────────────────── 독일어 글 → 소리 조각 ─────────────────────────
const READ_OPT = { rEnd: true };
const readJoin = s => s;
// 낱말의 이음매(앞가지·붙은 말)에 ‘|’를 넣는다. 이음매 앞의 r 은 ‘어’(Verkehr 페어케어), b·d·g 는 맑은소리(ab|holen 아프홀렌), 이음매 뒤의 st·sp 는 슈트·슈프(Halte|stelle 할테슈텔레)
const DE_ER = new RegExp('^[^aeiouäöüy|]{0,4}?(?:(?<!m)merk|(?<!l)lern|wert|werk|werb|werf|berg|kerl|(?<!c)her[rzbd]|ernst|sterb|pferd|perl|sperr|termin|terra|person|fertig|schwer|werd|zert|serv|nerv|kerz|schmerz|scherz|berl)');
const DE_ERW = /modern(?!isier)|intern(?:$|e[nrsm]?$)|extern|konzern|dessert|alternativ|konzert|expert|allerg|energ|synerg|(?:uni|kon|di|re|contro|kontro)vers|version|camembert/;
const DE_SECOND = '(?<!^|tran)(?=st(?:(?<!(?:ka|pa|kon)st)ell|and(?!ard)|änd|eig|ieg|ück|raß|rasse|adt|ädt|ation|(?<!inst)all|äll|ute|unde|ünd|art(?!i)|off|uhl|ühl|eck|ein|olz|ark|ärk|ill(?!er)|imm|reck|rand|rom|römung|ütz|ätte|euer|eh(?:en|t)|unge)|sp(?:iel|ort|rach|rech|rich|ät|ritz|ray|eis|iegel|aß|ann|eicher|ezial|rung|ring|ur|ül))|(?<=[kptfgdbhs])(?=s(?:ach|äch|ack|äck|eite|aison|atz|ätz|itz|aal|äle|ee(?!l)|icht|ieg|onn|uch|am(?:$|e|k)|alz|eil|ohn|öhn|ommer|icher|etz|ag(?:e|t)|eh(?:en|e$)|ieh|egel|eife|elbst|enk|inn|aft|attel|ättel|amen))|(?<=n)(?=s(?:am(?:$|e|k)))|(?<=[aeiou]n)(?=g(?:eh(?:en|t|e$)|egangen|enommen|ebracht|ebroch|estell|efass|ebot|ebühr|epäck|eschicht|efühl|eräusch|eschäft|erät|ericht|esamt|ebäud|ebiet|eburt|ewicht|esetz|espräch|arant))|(?<=t)(?=sch(?:ein|rift|ule|uld(?!i)|utz|lag|rank|uh|nitt|lüssel|wein|warz|mitt))|(?<=d)(?=gep)|(?<=[aeiouäöü](?:[^aeiouäöüy|]{0,3}))(?=(?:lich|heit|bar|(?<!ten|den|pe)nis|los(?:$|e)|schaft|(?<!sc)haft|sam)(?:$|[eks]))';
const DE_CUT = new RegExp(DE_SECOND, 'g');
function deParts(w) {
  let s = w.replace(/t(?=h(?:in|aus|äus|of|öf|otel|alt|ält|eit|elf|eim|alle|and|änd|öh|ose|err|er$))/g, 't|');
  // 앞가지. 두 번까지(un|ver|gess…)
  s = s.replace(/^(un|ein|selbst|miss|an|vor|zu|wieder|aus|auf|mit)?(ver)(?!a$|ena$|ona|b$|be?n$|bal|s$|sen?$|sion|tikal|mont|ifi|anda|dun|ve)(?=[a-zäöü]{2})/, (m, a, b) => (a ? a + '|' : '') + 'veR|')
    .replace(/^(un|her|an)?(er)(?!st|nst|d[ebgns]|b[est]|nt|z(?:$|e$)|ker|ik|o[st]|n[ae]?$|$|e$|en$)(?=[a-zäöü]{2})/, (m, a, b) => (a ? a + '|' : '') + 'eR|')
    .replace(/^zer(?=[bdfgklmnprstw])/, 'zeR|').replace(/^vor(?!n|de|t(?:e$|$)|[aeiouäöü])/, 'voR|').replace(/^für(?=sorg|wort)/, 'füR|').replace(/^ur(?=laub|kund|sach|spr|teil|alt|enkel|groß)/, 'uR|')
    .replace(/^her(?=k|st|ge|vor|gestell|zeig|b?ring)/, 'heR|')
    .replace(/^(un|hin)?(unter|über|wieder|hinter|nieder)(?!e[nrsm]?$|n$)(?=[a-zäöü]{2})/, (m, a, b) => (a ? a + '|' : '') + b.slice(0, -2) + 'R|')
    .replace(/^(ab)(?=[bcdfghjklmnpqrstvwz]|änder|arbeit)(?!b[eé]y)/, '$1|').replace(/^(auf|aus)(?=[a-zäöü])(?!sser|ssen|ß|ster|tral|kt|$)/, '$1|')
    .replace(/^(hin|un|ein|hinein|herein|zusammen|kennen|weiter)(?=g|k|s[tp])(?!st$|sten?s$)/, '$1|').replace(/^an(?=g(?!el[ns]?$|elika|st|l[ie]k|e$)|k(?!er|ara|e$)|s[tp]|n(?:ah|eh|imm|omm|äh|ot))/, 'an|').replace(/^(ein|un)(?=n[aeiouäöü])/, '$1|').replace(/^mit(?=teil)/, 'mit|').replace(/^un(ab|auf|aus|an)(?=[bdfghklmnprstvwz])/, 'un|$1|').replace(/^(be|ge|zu|da|wo|mit|nach|bei|früh|haupt|fest|weg|los|gast|zwischen)(?=s[tp][aeiouäöürl])(?!st(?:e[nrsm]?$|ern|i))/, '$1|')
    .replace(/^(ge|be|zu|da|wo|vor|voR|bis|nach|mit|dort)(?=h)(?!h(?:e?|en|e?st|e?t|end\w*|mt|n\w*|r\w*|l\w*)$)/, '$1|').replace(/^(ge|be)(?=i(?:mpf|rr|nhalt)|e(?!$|r|t|tt|h$))/, '$1|')
    .replace(/^(ent)(?=[a-zäöü]{2})(?!ent?e)/, '$1|').replace(/^(auf|vor)\|?(ent)(?=h)/, '$1|$2|').replace(/^(ab|auf|aus|an|ein|zu|vor|voR|mit|nach|un|um|be)\|?(ge)(?=s[tp]|h)/, '$1|$2|').replace(/^(ver|veR\||vor|voR\|)?(an|be)(?=st)(?!ste)/, (m, a, b) => (a || '') + b + '|');
  s = s.replace(DE_CUT, '|').replace(/(ss|häus|mäus|päus|rös|gläs)(?=chen)/, '$1|').replace(/t(?=schaft)/g, 't|').replace(/\|+/g, '|');
  // 앞에 모음이 있고 힘주지 않는 -er- + 자음: Kinder|bett, gefüttert, wandern
  return s.replace(/(?<=[aeiouäöüy][^|]*?)((?:[bcdfghjklmnpqrstvwxzß]|\|(?=h))+)er(?=[bcdfghjklmnpqrstvwxz|])/g, (m, c, at, all) => (DE_ERW.test(all) || DE_ER.test(all.slice(at)) ? m : /v$/.test(c) && at > 2 ? c + 'eR' : c + 'R'));
}
const DE_VF = /^v(?:eR|er(?!b$|s$|sion|tik|anda|ona|t$)|oR|or|om$|oll(?!ey)|iel|ier|at(?:er|R|i$)|ät|ieh|og|ög|ol[kl]|öl[kl]|on(?=$|ein|stat)|etter|eilch|lies)/, DE_VL = /(?:uni|kon|di|re|ad|contro|kontro|a|in)vers|silvest|klavier|revier|novem|serv|vatikan|revol/;      // 우리 귀의 ‘ㅍ’인 v(Vater)와 ‘ㅂ’인 v(Visum)
// 낱말 하나(작은 글자) → 소리 조각
function soundOf(w) {
  const w1 = w.replace(/'/g, '').normalize('NFC');
  let s = deParts(w1).replace(/dt(?=z)/g, 't|').replace(/dt(?![a-zäöü])|(?<=st[aä])dt/g, 't').replace(/(?<=[aeo])y(?=[aeiou])/g, 'i').replace(/^rh/, 'r').replace(/th/g, 't').replace(/ph/g, 'f').replace(/ß/g, 'ss');
  const loan = DE_VL.test(w1);
  s = s.replace(/(?<!s)tion/g, 'Tion').replace(/tient/, 'Tient').replace(/tiell/, 'Tiell').replace(/ou/g, 'u').replace(/train(?=er|ing|ier)/, 'trän').replace(/y(?=[aeiouäöü])/g, 'j').replace(/(?<=[a-zäöü]{2})y(?=$|s$)/, 'i')
    .replace(/ien(?=isch)/, 'i|en').replace(/ng(?=r|[aou](?!r?t$|ng))/g, 'ŋg').replace(/een$/, 'e|en').replace(/([eä])um$/, '$1|um').replace(/(famil|lin|stud|petersil|ser|akt|kast)ie(?=s?$)/, '$1i|e');
  const v = 'aeiouäöüy', out = [];
  for (let i = 0; i < s.length;) {
    const r = s.slice(i), head = i === 0 || s[i - 1] === '|', p = s[i - 1] || '', after = n => s[i + n] || '', E = (n, u) => { out.push(u); i += n; };
    let m;
    if (r[0] === '|') { i++; continue; }
    if ((m = /^(?:tt|[td])s(?!ch)/.exec(r))) { E(m[0].length, v.includes(s[i + m[0].length] || '-') ? 'T@' : 'T'); continue; }      // nichts 니히츠, Arbeitsamt 아르바이츠암트
    if (/^h[eiu]/.test(r) && i > 0 && v.includes(p) && /^h(?:e|ig|ung)/.test(r)) { i++; continue; }                     // gehen 게엔, ruhig 루이히
    if (r[0] === 'T' || r[0] === 'R') { E(1, r[0]); continue; }
    if (r.startsWith('ssch')) { E(4, 'sS'); continue; }
    if (r.startsWith('tsch')) { E(4, after(4) && v.includes(after(4)) ? 'H' : 'H'); continue; }
    if (r.startsWith('sch')) { E(3, 'S'); continue; }
    if (head && /^s[tp]/.test(r)) { E(1, 'S'); continue; }
    if (r.startsWith('chs') && /(?:se|wa|wä|wu|fu|fü|(?<!h)o|la|we|a|sa|sä|da|bü|lu|dre)$/.test(s.slice(0, i)) && !/(?:^|\|)(?:ma|spri|bra|nä|hö|rau|su|be)$/.test(s.slice(0, i))) { E(3, 'ks'); continue; }
    if (r.startsWith('ch')) { E(2, i === 0 ? (/^ch[ei]/.test(r) ? 'C' : 'k') : /[aou]/.test(p) && !(p === 'u' && /[eä]/.test(s[i - 2] || '')) ? 'X' : 'C'); continue; }
    if (/^ig(?=$|s$|t(?:$|e|st)|st|k)/.test(r)) { E(2, 'iC'); continue; }
    if (/^eur(?:$|e|s)/.test(r) && i > 1) { E(2, 'O'); continue; }
    if (r.startsWith('ck')) { E(2, 'k'); continue; }
    if (r.startsWith('tz')) { E(2, 'T'); continue; }
    if (r.startsWith('ng')) { E(2, 'N' + (/^ng[aeiouäöü]/.test(r) && !/^ng(?:e[nrsm]?|er[ns]?|el[ns]?|ig)(?![a-zäöü])/.test(r) && !/^ng(?:st|s|t)/.test(r) ? '' : '')); if (v.includes(s[i] || '-')) out[out.length - 1] = 'N'; continue; }
    if (r.startsWith('nk') || r[0] === 'ŋ') { E(1, 'N'); continue; }                                 // Ungarn 웅가른, Kongress 콩그레스
    if (r.startsWith('pf')) { E(2, 'f'); continue; }                                                // Kopf 코프, Impfung 임풍
    if (/^her$/.test(r) && i && head) { E(3, 'heR'); continue; }                                    // vorher 포어헤어
    if (r.startsWith('qu')) { E(2, 'kv'); continue; }
    // 모음
    if ((m = /^(?:ei|ai|ey|ay)/.exec(r))) { E(2, 'ai'); continue; }
    if ((m = /^(?:eu|äu)/.exec(r))) { E(2, 'oi'); continue; }
    if (r.startsWith('au')) { E(2, 'au'); continue; }
    if (/^ie(?:r|h|b|s|t|d|n|f|g|l|m|v|c|k|p|z|w|$)/.test(r) && !(/^(?:ien(?:$|s$)|iell)/.test(r) && !/^(?:w|d|sch|ersch)$/.test(s.slice(0, i))) && !(/^ient/.test(r) && /(?:T|or|kl|gred|grad|quo)$/.test(s.slice(0, i)))) { E(2, 'i'); if (s[i] === 'h' && !v.includes(s[i + 1] || '-')) i++; continue; }
    if (r === 'ie') { E(2, 'i'); continue; }
    if (r === 'er' && i > 0 && !head && /[aeiouäöüR]/.test(s.slice(0, i).replace(/qu/, 'q'))) { E(2, 'R'); continue; }
    if (/^er(?=[tdnkw])/.test(r) && /(?:au|eu|äu|ei|ai)$/.test(s.slice(0, i))) { E(2, 'R'); continue; }                        // dauert 다우어트
    if (/^er(?:n|s|e?t)?$/.test(r) && !DE_ERW.test(w1) && i > 1 && !head && /[aeiouäöü]/.test(s.slice(0, i).replace(/qu/, 'q')) && !/^er(?:t|et)$/.test(r)) { E(2, 'R'); continue; }
    if (/^[aeiouäöüy]/.test(r)) {
      const c = r[0], two = after(1) === c && 'aeo'.includes(c) ? 2 : 1;
      E(two, { a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', ä: 'e', ö: 'O', ü: 'y', y: 'y' }[c]);
      if (s[i] === 'h' && !(v.includes(s[i + 1] || '-') && /^h[aou]/.test(s.slice(i)))) i++;                // 모음 뒤의 h 는 소리가 없다
      if (s[i] === 'r' && !v.includes(s[i + 1] || '-') && i + 1 >= s.replace(/s$/, '').length && s.length > 1) { /* 말끝의 r 은 toHangul 이 ‘어’로 */ }
      continue;
    }
    // 자음
    const c = r[0], dbl = after(1) === c ? 2 : 1, end = i + dbl >= s.length || after(dbl) === '|' || /^(?:s|t|st)$/.test(s.slice(i + dbl));
    const hardN = end || /[tsfkpbdgwzmjh]/.test(after(dbl)) && after(dbl) !== c;                                              // erlebte: b 가 p 로
    if (c === 'b') { E(dbl, after(dbl) === 'j' ? 'p-' : hardN ? 'p' : 'b'); continue; }
    if (c === 'd') { E(dbl, hardN ? 't' : 'd'); continue; }
    if (c === 'g') { E(dbl, hardN ? 'k' : 'g'); continue; }
    if (c === 's') { E(dbl, dbl === 1 && v.includes(after(1) || '-') && (head || /[aeiouäöüyhlrnmR|]/.test(p)) ? 'z' : 's'); continue; }
    if (c === 'v') { E(dbl, end || !v.includes(after(dbl)) && !/^[rl]/.test(after(dbl)) || !loan && DE_VF.test(r) ? 'f' : 'v'); continue; }
    if (c === 'w') { E(dbl, 'v'); continue; }
    if (c === 'z') { E(dbl, 'T'); continue; }
    if (c === 'x') { E(1, 'ks'); continue; }
    if (c === 'j') { E(1, 'j'); continue; }
    if (c === 'c') { E(dbl, /[eiäy]/.test(after(dbl)) ? 'T' : 'k'); continue; }
    if (c === 'h') { E(1, head || v.includes(after(1) || '-') ? 'h' : ''); continue; }
    if ('fklmnprtq'.includes(c)) { E(dbl, c === 'q' ? 'k' : c); continue; }
    if (c === 'é' || c === 'è' || c === 'ê') { E(1, 'e'); continue; }
    if (c === 'á' || c === 'à' || c === 'â') { E(1, 'a'); continue; }
    if (c === 'ç') { E(1, 's'); continue; }
    if (c === 'ñ') { E(1, 'J'); continue; }
    i++;
  }
  return out.join('');
}
const DE_TEEN = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'], DE_TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
const DE_SUB = v => (v < 20 ? DE_TEEN[v].replace(/^eins$/, 'ein') : (v % 10 ? DE_SUB(v % 10) + 'und' : '') + DE_TENS[Math.floor(v / 10)]);
function numWord(v) {
  if (v === 1) return 'eins';
  if (v < 100) return DE_SUB(v).replace(/^ein$/, 'eins');
  if (v < 1000) return DE_SUB(Math.floor(v / 100)) + 'hundert' + (v % 100 ? DE_SUB(v % 100).replace(/^ein$/, 'eins') : '');
  if (v < 1e6) return (v < 2000 ? 'ein' : numWord(Math.floor(v / 1000)).replace(/eins$/, 'ein')) + 'tausend' + (v % 1000 ? numWord(v % 1000) : '');
  return String(v);
}
// 읽을 때는 숫자를 낱말로: 8:30 Uhr → acht Uhr dreißig, 12,50 Euro → zwölf Euro fünfzig, 15. März → fünfzehnten März
const sayNums = s => s.replace(/(\d{1,2}):(\d{2}) Uhr/g, (m, h, x) => `${numWord(+h).replace(/^eins$/, 'ein')} Uhr${+x ? ' ' + numWord(+x) : ''}`).replace(/(\d+),(\d{2}) ?(?:Euro|€)/g, (m, a, b) => `${numWord(+a).replace(/^eins$/, 'ein')} Euro ${+b ? numWord(+b) : ''}`).replace(/€ ?(\d[\d.]*)|(\d[\d.]*) ?€/g, (m, a, b) => (a || b) + ' Euro')
  .replace(/\b(\d{1,2})\.(?= ?(?:[A-ZÄÖÜ]))/g, (m, d) => ({ 1: 'ersten', 3: 'dritten', 7: 'siebten', 8: 'achten' }[d] || numWord(+d) + (+d < 20 ? 'ten' : 'sten'))).replace(/(\d) ?%/g, '$1 Prozent').replace(/\d{1,3}(?:\.\d{3})+|\d+/g, x => { const v = +x.replace(/\./g, ''); return x[0] === '0' && x.length > 1 ? [...x].map(d => DE_TEEN[d]).join(' ') : v < 1e6 ? numWord(v) : x; }).replace(/(\p{L}+),(\p{L}+)(?=\s|$)/gu, '$1 Komma $2');
