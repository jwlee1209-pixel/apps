// ───────────────────────── 쉐도잉 5단계 + 문장 변형 ─────────────────────────
// ① 글 없이 듣기(들린 만큼 따라 말하기) → ② 글 확인(안 들린 곳·이어 말하기) → ③ 리듬·억양 따라 5번 → ④ 보지 않고 말하기 → ⑤ 일부를 바꿔 내 이야기로
// 연음(이어 말하기)이 많은 실용 회화 문장. m: 소리 악보, ko: 뜻, v: 바꿔 말한 예[영어, 뜻]
const SHADOW = [
  { m: '*What* do_you *think* we should *do*? ↘', ko: '우리가 어떻게 해야 한다고 생각하세요?', v: [
    ['What do you think we should buy?', '우리가 뭘 사야 한다고 생각하세요?'], ['What do you think we should change?', '우리가 뭘 바꿔야 한다고 생각하세요?'],
    ['When do you think we should start?', '언제 시작해야 한다고 생각하세요?'], ['How much do you think we should pay?', '얼마를 내야 한다고 생각하세요?'],
    ['Which horse do you think we should choose?', '어느 말을 골라야 한다고 생각하세요?']] },
  { m: '*Did*_you *get*_a *chance* to *look*_at_it? ↗', ko: '그거 한번 보셨어요?', v: [
    ['Did you get a chance to check the X-rays?', '엑스레이 확인해 보셨어요?'], ['Did you get a chance to call the vet?', '수의사한테 전화해 보셨어요?'],
    ['Did you get a chance to read my email?', '제 메일 읽어 보셨어요?'], ['Did you get a chance to see him work?', '그 말 조교하는 거 보셨어요?']] },
  { m: "I'm *go*ing to *need* a *lit*tle more *time*.", ko: '시간이 조금 더 필요할 것 같아요.', v: [
    ["I'm going to need a few more days.", '며칠 더 필요할 것 같아요.'], ["I'm going to need some help with this.", '이건 도움이 좀 필요할 것 같아요.'],
    ["I'm going to need the full report.", '전체 보고서가 필요할 것 같아요.'], ["We're going to need a bigger budget.", '예산이 더 필요할 것 같아요.']] },
  { m: '*Could*_you *tell* me a *lit*tle *more*_a*bout*_him? ↗', ko: '그 말에 대해 조금 더 말씀해 주시겠어요?', v: [
    ['Could you tell me a little more about her pedigree?', '그 말 혈통에 대해 조금 더 말씀해 주시겠어요?'], ['Could you tell me a little more about the plan?', '계획에 대해 조금 더 말씀해 주시겠어요?'],
    ['Could you tell me a little more about his last race?', '그 말 지난 경주에 대해 조금 더 말씀해 주시겠어요?'], ['Could you tell me a little more about your farm?', '목장에 대해 조금 더 말씀해 주시겠어요?']] },
  { m: '*Let* me *get* *back* to_you_on *that*.', ko: '그건 나중에 다시 연락드릴게요.', v: [
    ['Let me get back to you on the price.', '가격은 나중에 다시 연락드릴게요.'], ['Let me get back to you after the meeting.', '회의 끝나고 다시 연락드릴게요.'],
    ['Let me get back to you by Friday.', '금요일까지 다시 연락드릴게요.'], ["I'll get back to you on that tomorrow.", '그건 내일 다시 연락드릴게요.']] },
  { m: "He's_been *train*ing *real*ly *well* *late*ly.", ko: '그 말은 요즘 조교를 아주 잘하고 있어요.', v: [
    ["She's been eating really well lately.", '그 말은 요즘 아주 잘 먹고 있어요.'], ["He's been moving really well lately.", '그 말은 요즘 아주 잘 움직여요.'],
    ["They've been doing really well lately.", '그들은 요즘 아주 잘하고 있어요.'], ["I've been sleeping really well lately.", '저는 요즘 잠을 아주 잘 자요.']] },
  { m: '*What*_are_you *go*ing to *do* with_him? ↘', ko: '그 말은 어떻게 하실 거예요?', v: [
    ['What are you going to do with the filly?', '그 암망아지는 어떻게 하실 거예요?'], ['What are you going to do after the sale?', '경매 끝나고 뭐 하실 거예요?'],
    ['What are you going to do this weekend?', '이번 주말에 뭐 하실 거예요?'], ['Where are you going to send him?', '그 말을 어디로 보내실 거예요?']] },
  { m: 'I *did*n\'t *get*_a *chance* to *talk* to_him.', ko: '그분과 이야기할 기회가 없었어요.', v: [
    ["I didn't get a chance to see the horse.", '그 말을 볼 기회가 없었어요.'], ["I didn't get a chance to read the report.", '보고서를 읽을 시간이 없었어요.'],
    ["I didn't get a chance to call her back.", '그분께 다시 전화할 시간이 없었어요.'], ["I didn't get a chance to eat lunch.", '점심 먹을 시간이 없었어요.']] },
  { m: '*Do*_you *want* me to *send*_it to_you? ↗', ko: '그거 보내 드릴까요?', v: [
    ['Do you want me to call him?', '제가 그분께 전화할까요?'], ['Do you want me to book a table?', '제가 자리 예약할까요?'],
    ['Do you want me to check the schedule?', '제가 일정 확인할까요?'], ['Do you want me to pick you up?', '제가 데리러 갈까요?']] },
  { m: "It's_a *lot*_of *mon*ey for_a *year*ling.", ko: '1세마치고는 큰돈이에요.', v: [
    ["It's a lot of work for one person.", '한 사람이 하기엔 일이 많아요.'], ["It's a lot of pressure for a young horse.", '어린 말에게는 부담이 커요.'],
    ["It's a lot of time for a short trip.", '짧은 출장치고는 시간이 많이 들어요.'], ["That's a lot of money for a filly.", '암망아지치고는 큰돈이네요.']] },
  { m: 'We *should*_have *bought*_him *last* *year*.', ko: '그 말을 작년에 샀어야 했어요.', v: [
    ['We should have called them earlier.', '그쪽에 더 일찍 전화했어야 했어요.'], ['We should have checked his feet.', '그 말 발굽을 확인했어야 했어요.'],
    ['I should have asked more questions.', '질문을 더 했어야 했어요.'], ['We should have waited a little longer.', '조금 더 기다렸어야 했어요.']] },
  { m: "I'll *let*_you *know* as *soon*_as_I *hear*_*any*thing.", ko: '소식 들리는 대로 바로 알려 드릴게요.', v: [
    ["I'll let you know as soon as I get the results.", '결과 나오는 대로 바로 알려 드릴게요.'], ["I'll let you know as soon as he arrives.", '그 말이 도착하는 대로 알려 드릴게요.'],
    ["I'll let you know as soon as I decide.", '결정하는 대로 알려 드릴게요.'], ["I'll call you as soon as I hear anything.", '소식 들리는 대로 전화드릴게요.']] },
  { m: '*Where* did_you *get* the_i*de*a? ↘', ko: '그 생각은 어디서 얻으셨어요?', v: [
    ['Where did you get the data?', '그 데이터는 어디서 구하셨어요?'], ['Where did you get this horse?', '이 말은 어디서 구하셨어요?'],
    ['When did you get the results?', '결과는 언제 받으셨어요?'], ['How did you get the price down?', '가격을 어떻게 낮추셨어요?']] },
  { m: "I *don't* *know* *what* to *say*.", ko: '뭐라고 해야 할지 모르겠어요.', v: [
    ["I don't know what to do.", '어떻게 해야 할지 모르겠어요.'], ["I don't know which one to choose.", '어느 걸 골라야 할지 모르겠어요.'],
    ["I don't know where to start.", '어디서부터 시작해야 할지 모르겠어요.'], ["I don't know who to ask.", '누구한테 물어봐야 할지 모르겠어요.']] },
  { m: '*Would*_you *mind*_if_I *asked*_you *some*thing? ↗', ko: '뭐 하나 여쭤봐도 될까요?', v: [
    ['Would you mind if I took a picture?', '사진 한 장 찍어도 될까요?'], ['Would you mind if I called you later?', '나중에 전화드려도 될까요?'],
    ['Would you mind if I joined you?', '같이 가도 될까요?'], ['Would you mind if I left a little early?', '조금 일찍 가도 될까요?']] },
  { m: '*Have*_you *heard*_*any*thing from the *vet*? ↗', ko: '수의사한테서 소식 들으셨어요?', v: [
    ['Have you heard anything from the trainer?', '조교사한테서 소식 들으셨어요?'], ['Have you heard anything about the sale?', '경매에 대해 들으신 거 있어요?'],
    ['Have you heard anything from the farm?', '목장에서 소식 들으셨어요?'], ['Have you heard back from the buyer?', '구매자한테서 답 들으셨어요?']] },
  { m: "I've *got* to *go*, | but *let's* *talk* *lat*er.", ko: '이제 가 봐야 하는데, 나중에 이야기해요.', v: [
    ["I've got to run, but I'll call you tonight.", '이제 가 봐야 하는데, 오늘 밤에 전화할게요.'], ["I've got to go, but let's meet tomorrow.", '이제 가 봐야 하는데, 내일 만나요.'],
    ["I've got to leave, but I'll email you.", '이제 가 봐야 하는데, 메일 보낼게요.'], ["We've got to go, but let's catch up soon.", '이제 가 봐야 하는데, 곧 또 만나요.']] },
  { m: '*What* *kind*_of *horse* are_you *look*ing for? ↘', ko: '어떤 말을 찾으세요?', v: [
    ['What kind of food do you like?', '어떤 음식 좋아하세요?'], ['What kind of work do you do?', '어떤 일 하세요?'],
    ['What kind of data do you use?', '어떤 데이터를 쓰세요?'], ['What kind of trainer are you looking for?', '어떤 조교사를 찾으세요?']] },
  { m: '*Let* me *know*_if_you *need*_*any*thing *else*.', ko: '다른 거 필요하시면 말씀해 주세요.', v: [
    ['Let me know if you have any questions.', '궁금한 게 있으면 말씀해 주세요.'], ['Let me know if you change your mind.', '마음이 바뀌면 말씀해 주세요.'],
    ['Let me know if he gets any better.', '그 말이 좀 나아지면 알려 주세요.'], ['Let me know if anything comes up.', '무슨 일 생기면 알려 주세요.']] },
  { m: '*Thanks* for *get*ting *back* to_me so *quick*ly.', ko: '이렇게 빨리 답 주셔서 고마워요.', v: [
    ['Thanks for getting back to me so soon.', '이렇게 금방 답 주셔서 고마워요.'], ['Thanks for sending it so quickly.', '이렇게 빨리 보내 주셔서 고마워요.'],
    ['Thanks for taking care of it so quickly.', '이렇게 빨리 처리해 주셔서 고마워요.'], ['Thanks for answering all my questions.', '제 질문에 다 답해 주셔서 고마워요.']] },
  { m: '*How* *long* have_you_been *work*ing *here*? ↘', ko: '여기서 일하신 지 얼마나 됐어요?', v: [
    ['How long have you been training horses?', '말 조교하신 지 얼마나 됐어요?'], ['How long have you been in this business?', '이 일 하신 지 얼마나 됐어요?'],
    ['How long have you been waiting?', '얼마나 기다리셨어요?'], ['How long has he been in training?', '그 말은 조교한 지 얼마나 됐어요?']] },
  { m: 'Is_it o*kay*_if we *move*_it to *Fri*day? ↗', ko: '금요일로 옮겨도 괜찮을까요?', v: [
    ['Is it okay if we start a little later?', '조금 늦게 시작해도 괜찮을까요?'], ['Is it okay if we meet at the barn?', '마방에서 만나도 괜찮을까요?'],
    ['Is it okay if I bring a colleague?', '동료를 데려가도 괜찮을까요?'], ['Is it okay if we talk on the phone?', '전화로 이야기해도 괜찮을까요?']] },
  { m: 'I was *go*ing to *ask*_you the *same* *thing*.', ko: '저도 똑같은 걸 여쭤보려고 했어요.', v: [
    ['I was going to tell you the same thing.', '저도 똑같은 말을 하려고 했어요.'], ['I was going to call you about that.', '그 일로 전화드리려고 했어요.'],
    ['I was going to send it this morning.', '오늘 아침에 보내려고 했어요.'], ['I was just going to say that.', '저도 막 그 말을 하려던 참이었어요.']] },
  { m: '*Did*_you *want* to *take*_a *look*_at_him? ↗', ko: '그 말 한번 보실래요?', v: [
    ['Did you want to see her walk?', '그 말 걷는 거 보실래요?'], ['Did you want to talk to the vet?', '수의사와 이야기해 보실래요?'],
    ['Did you want to come with us?', '저희랑 같이 가실래요?'], ['Did you want to grab some coffee?', '커피 한잔하실래요?']] },
  { m: '*Not*_as *much*_as_I ex*pect*ed.', ko: '생각했던 것만큼은 아니에요.', v: [
    ['Not as fast as I expected.', '생각했던 것만큼 빠르진 않아요.'], ['Not as good as last year.', '작년만큼 좋진 않아요.'],
    ['Not as easy as it looks.', '보이는 것만큼 쉽진 않아요.'], ['Not as bad as I thought.', '생각했던 것만큼 나쁘진 않아요.']] },
  { m: "We'll *have* to *wait*_and *see*.", ko: '좀 지켜봐야겠어요.', v: [
    ["We'll have to wait for the results.", '결과를 기다려 봐야겠어요.'], ["We'll have to talk about it later.", '그건 나중에 이야기해 봐야겠어요.'],
    ["We'll have to think about it.", '좀 생각해 봐야겠어요.'], ["You'll have to ask the trainer.", '조교사한테 물어보셔야 할 거예요.']] },
  { m: '*What* *time* does the *sale* *start*? ↘', ko: '경매는 몇 시에 시작해요?', v: [
    ['What time does the meeting start?', '회의는 몇 시에 시작해요?'], ['What time does the race start?', '경주는 몇 시에 시작해요?'],
    ['What time does your flight leave?', '비행기는 몇 시에 떠나요?'], ['What time does the office open?', '사무실은 몇 시에 열어요?']] },
  { m: 'He *ran*_a *lot* *bet*ter than_I *thought*.', ko: '그 말은 생각보다 훨씬 잘 뛰었어요.', v: [
    ['She ran a lot faster than I thought.', '그 말은 생각보다 훨씬 빨리 뛰었어요.'], ['It went a lot better than I thought.', '생각보다 훨씬 잘 됐어요.'],
    ['He looks a lot bigger than I thought.', '그 말은 생각보다 훨씬 커 보여요.'], ['It took a lot longer than I thought.', '생각보다 훨씬 오래 걸렸어요.']] },
  { m: '*Could*_you *say* that_a*gain* a *lit*tle *slow*er? ↗', ko: '조금 천천히 다시 말씀해 주시겠어요?', v: [
    ['Could you say that again, please?', '다시 한번 말씀해 주시겠어요?'], ['Could you spell that for me?', '철자를 불러 주시겠어요?'],
    ['Could you repeat the last part?', '마지막 부분을 다시 말씀해 주시겠어요?'], ['Could you speak a little louder?', '조금 크게 말씀해 주시겠어요?']] },
  { m: "I'm *not* *sure* what_you *mean* by *that*.", ko: '그게 무슨 뜻인지 잘 모르겠어요.', v: [
    ["I'm not sure what you mean by later.", '나중이라는 게 언제인지 잘 모르겠어요.'], ["I'm not sure what he meant by that.", '그분이 무슨 뜻으로 그랬는지 모르겠어요.'],
    ["I'm not sure what she's talking about.", '그분이 무슨 이야기를 하는지 모르겠어요.'], ["I'm not sure what we should do next.", '다음에 뭘 해야 할지 모르겠어요.']] },
];
SHADOW.forEach((s, i) => { s.id = 'h' + (i + 1); s.n = i + 1; });
const SH_BY_ID = new Map(SHADOW.map(s => [s.id, s]));
const shOf = id => SH_BY_ID.get(id) || null;
// 오늘 쉐도잉할 문장: 안 해 본 것 차례로, 다 했으면 들린 비율이 낮았던 것부터
function planShadow(shd, n = 3) {
  const fresh = SHADOW.filter(s => !(shd && shd[s.id])).map(s => s.id);
  if (fresh.length >= n) return fresh.slice(0, n);
  const old = SHADOW.filter(s => shd && shd[s.id]).sort((a, b) => (shd[a.id].cap || 0) - (shd[b.id].cap || 0) || (shd[a.id].d || 0) - (shd[b.id].d || 0)).map(s => s.id);
  return [...fresh, ...old].slice(0, n);
}
function shadowSteps(id) { return ['sh1', 'sh2', 'sh3', 'sh4', 'sh5'].map(t => ({ t, h: id })); }
// ① 글 없이 듣고 따라 말한 것에서 ‘들린 낱말’ 비율(맞음 1, 비슷함 0.5)
function caughtOf(j) {
  const ws = (j && j.words) || [];
  if (!ws.length) return { got: 0, total: 0, pct: 0 };
  const got = ws.reduce((a, m) => a + (m === 'ok' ? 1 : m === 'near' ? 0.5 : 0), 0);
  return { got, total: ws.length, pct: Math.round((got / ws.length) * 100) };
}
// ⑤ 바꿔 말하기: 원래 문장의 틀을 절반 넘게 살리면서 한 낱말 이상 바꿨는지
function varCheck(model, said) {
  const a = normWords(model), b = normWords(said);
  if (!b.length) return { ok: false, keep: 0, changed: 0, same: false };
  const bag = new Map(); for (const w of a) bag.set(w, (bag.get(w) || 0) + 1);
  let keep = 0; for (const w of b) if (bag.get(w)) { keep++; bag.set(w, bag.get(w) - 1); }
  const same = a.join(' ') === b.join(' ');
  const changed = b.length - keep + (a.length - keep);
  const ratio = keep / a.length;
  return { ok: !same && ratio >= 0.5 && changed >= 1, keep: Math.round(ratio * 100), changed, same };
}
