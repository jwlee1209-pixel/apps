// ───────────────────────── 진료 때 보여 줄 2주 요약(Word) ─────────────────────────
const SLEEPY = ['졸리지 않음', '조금 졸림', '꽤 졸림', '참기 어려움'];
const TAGNAME = { alcohol: '술', coffee: '오후 커피', water: '저녁 물·국물', snack: '야식', nap: '낮잠', tube: '유튜브', side: '옆으로 잠', pap: '양압기', head: '아침 두통', dry: '입 마름' };
const hm = ms => { const d = new Date(ms); return `${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const reportNights = (nights, today) => slept(nights).filter(n => n.up && n.id > addDays(today, -15)).slice(-14);
function reportBody(nights, today, S = {}) {
  const N = reportNights(nights, today), D = N.filter(n => n.am), v = avgOf(N), has = t => D.filter(n => tag(n, t)).length, A = [];
  const first = N[0], last = N[N.length - 1], most = Math.max(0, ...D.map(n => n.am.wc || 0)), num = x => (x == null ? '기록 없음' : String(x));
  A.push(dP('수면 기록 요약', { style: 'Title' }));
  A.push(dP(`${dayText(first.id)}부터 ${dayText(last.id)}까지 ${N.length}일 밤의 기록`, { color: '4A5473', after: 80 }));
  A.push(dP('스스로 적은 기록과, 머리맡에 둔 휴대폰의 마이크로 들은 코골이입니다. 검사나 진단 결과가 아닙니다.', { color: '4A5473' }));
  A.push(dP('한눈에 보기', { style: 'Heading1' }));
  const sleepy = D.map(n => n.am.sleepy).filter(x => x != null), sol = mean(D.map(n => n.am.sol)), waso = mean(D.map(n => n.am.waso)), rows = [
    ['잠자리에 드는 때', `평균 ${clockText(v.bed)}`], ['일어나는 때', `평균 ${clockText(v.up)}`], ['누워 있는 시간', `평균 ${lenText(v.tib)}`],
    ...(sol != null ? [['잠드는 데 걸린 시간', `평균 ${lenText(sol)}`]] : []),
    ['밤에 깨는 수', v.wake == null ? '기록 없음' : `평균 ${v.wake}번${waso != null ? `, 깨어 있던 시간 평균 ${lenText(waso)}` : ''}`], ['밤에 화장실 가는 수', D.length ? `평균 ${num(v.wc)}번, 가장 많은 날 ${most}번` : '기록 없음'],
    ['코골이', v.heardN ? `평균 ${lenText(v.snore)} (들은 밤 ${v.heardN}일)` : '듣지 않음'],
    ...(v.heardN ? [['코골이가 10초 넘게 끊겼다 이어진 수', `하룻밤 평균 ${v.gaps}번${v.gapHour != null ? `, 들은 시간으로 나누면 한 시간에 ${v.gapHour}번` : ''}`]] : []),
    ...(sleepy.length ? [['낮의 졸림', SLEEPY.map((t, i) => [t, sleepy.filter(x => x === i).length]).filter(x => x[1]).map(([t, n]) => `${t} ${n}일`).join(', ')]] : []),
    ...(D.length ? [['아침 두통과 입 마름', `두통 ${has('head')}일, 입 마름 ${has('dry')}일 (${D.length}일 가운데)`], ['술', `${has('alcohol')}일 (${D.length}일 가운데)`]] : []),
    ...(S.pap === 'use' ? [['양압기', `${has('pap')}일 사용 (${D.length}일 가운데)`]] : [])];
  A.push(dTable(rows, [3500, 6138], { label: true }));
  A.push(dP('날마다', { style: 'Heading1' }));
  A.push(dTable([['날짜', '누움', '일어남', '깸', '화장실', '코골이', '끊김', '적은 것'], ...N.map(n => { const s = sumOf(n), d = dateOf(n.id); return [`${d.getMonth() + 1}/${d.getDate()} ${WEEK[d.getDay()]}`, hm(n.bed), hm(n.up), n.am ? s.wake : '-', n.am ? s.wc : '-', s.ear ? `${Math.round(s.ear.snore)}분` : '-', s.ear ? s.ear.gaps : '-', n.am ? [...(n.am.sleepy >= 2 ? [SLEEPY[n.am.sleepy]] : []), ...['alcohol', 'pap', 'side', 'head', 'dry', 'water', 'coffee', 'nap'].filter(t => tag(n, t)).map(t => TAGNAME[t])].join(', ') || '-' : '적지 않음']; })],
    [1020, 900, 900, 640, 860, 900, 700, 3718], { head: true, align: ['left', 'center', 'center', 'center', 'center', 'center', 'center', 'left'], size: 20 }));
  A.push(dP('코골이 기록을 읽을 때', { style: 'Heading1' }));
  A.push(dP('‘끊김’은 고르게 코를 골다가 10초에서 90초까지 코골이가 들리지 않은 뒤 다시 코골이로 돌아온 수입니다. 그동안 숨을 쉬었는지는 소리만으로 알 수 없으므로 무호흡·저호흡 지수(AHI)와 다릅니다. 소리가 나지 않는 무호흡은 세지 못하고, 곁에서 자는 사람의 코골이가 섞일 수 있습니다.'));
  A.push(dP('진료 때 물어볼 것', { style: 'Heading1' }));
  A.push(dList([...(S.pap === 'use' ? ['양압기의 압력과 마스크가 지금 저에게 맞는지'] : ['수면다원검사를 받아야 하는지, 건강보험이 되는지', '검사 결과에 따라 양압기나 구강 장치 가운데 무엇이 맞는지']), '밤에 화장실에 가는 것이 무호흡과 관계있을 수 있는지, 비뇨의학과나 혈당 검사가 필요한지', '지금 먹는 약(이뇨제가 든 혈압약, 수면제, 안정제 등)이 잠이나 소변에 영향을 주는지']));
  return A.join('');
}
