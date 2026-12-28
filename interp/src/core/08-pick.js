// ───────────────────────── 말하는 사람과 곳에 따라 달라지는 말 ─────────────────────────
// 앱에 적어 둔 문장에는 두 가지 표를 쓸 수 있다
//  · <perdu/perdue>  남자가 할 때/여자가 할 때(설정의 ‘말하는 사람’)
//  · {billete/boleto} 스페인/중남미(설정의 ‘어디 말로 할까요’. 다른 말에서는 늘 앞의 것)
const WHO = { sex: () => 'm', place: () => '' };          // 저장소를 읽은 뒤 00-util.js 가 채운다
const pickFo = s => String(s || '').replace(/<([^<>/]*)\/([^<>/]*)>/g, (m, a, b) => (WHO.sex() === 'f' ? b : a)).replace(/\{([^{}/]*)\/([^{}/]*)\}/g, (m, a, b) => (WHO.place() === 'la' ? b : a)).replace(/\s{2,}/g, ' ').trim();
// 적어 둔 문장의 두 표를 모두 펼친 것(견줄 때)
const allFo = s => { const out = [String(s || '')]; for (const re of [/<([^<>/]*)\/([^<>/]*)>/, /\{([^{}/]*)\/([^{}/]*)\}/]) for (let k = 0; k < 6 && out.some(x => re.test(x)); k++) out.splice(0, out.length, ...out.flatMap(x => { const m = re.exec(x); return m ? [x.replace(m[0], m[1]), x.replace(m[0], m[2])] : [x]; })); return [...new Set(out.map(squash))]; };
const optOf = o => (o ? Object.assign({}, o, { fo: LANG.neat(pickFo(o.fo)) }) : o);
