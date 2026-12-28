// ───────────────────────── 상황 스물둘: 낱말·조심할 것·혼자 연습하는 상대 말, 입국심사·말 자리의 답 보기 ─────────────────────────
// 앱을 여는 사람은 여행·출장으로 중국에 가거나 중국 손님을 맞는 한국 사람, 특히 말(馬) 일을 하는 사람이다
//  · en·tip 은 Claude 에게, note 는 화면에, terms 는 Claude 와 앱 인식기에(귀 기울일 말), drill 은 ‘혼자 연습하기’에. 답 보기의 예시 문구는 36-lines.js
//  · note 에는 확인한 것만 적는다. 근거는 상황마다 줄 위에
const SIT_GROUPS = [['life', '여행·생활'], ['horse', '경마·목장']];
const DRILLS = text => text.trim().split('\n').map(l => { const [zh, ko] = l.split('|'); return { zh, ko }; });
// 해외 가축농장에 다녀온 사람의 신고와 5일 동안의 가축 접촉 금지: 인천공항 동물 검역 안내(airport.kr/ap_ko/916/subview.do, 2026-12-28 확인)
const FARM_NOTE = '목장에서는 방역 때문에 신발을 갈아신거나 소독하라고 할 수 있어요. 한국에 돌아올 때는 목장에 다녀온 사실을 세관에 신고해 검역을 받고, 5일 동안은 가축을 만지지 마세요.';
const FARM_TIP = ' At a farm PARTNER may first ask about hygiene: disinfecting, changing shoes, whether ME visited another farm recently. Never guess those facts; give a yes and a no.';
const SITS = [
  { id: 'daily', g: 'life', ko: '일상', sub: '인사와 가벼운 이야기', en: 'everyday small talk with a Chinese person', drill: DRILLS(`
您是第一次来中国吗？|중국은 처음이세요?
您是从哪儿来的？|어디에서 오셨어요?
您是做什么工作的？|어떤 일을 하세요?
您中文说得真好！|중국어를 정말 잘하시네요!
您打算在中国待几天？|중국에 며칠 계실 거예요?
要不要我帮您拍张照？|사진 찍어 드릴까요?
`) },
  // 3C 없는 보조 배터리의 국내선 휴대 금지(2025-06-28 시행, 중국 민항국). 2026-12 현재 더 엄한 기준(두 개까지·기내 사용 금지·국제선에도 3C)이 의견을 받는 중이라 확정되면 고칠 것
  { id: 'air', g: 'life', ko: '공항·비행기', sub: '체크인, 보안 검색, 탑승, 기내, 짐', en: 'at a Chinese airport or on a plane: check-in, security, boarding, in the cabin, baggage claim or a cancelled flight',
    note: '중국 국내선에는 3C 표시가 없는 보조 배터리를 들고 탈 수 없어요. 보조 배터리는 부치지도 못해요.',
    tip: 'PARTNER may be airline staff, a security officer or cabin crew. Keep gate, seat, flight, weight and time numbers exact.',
    terms: '登机口=탑승구, 登机牌=탑승권, 托运=수하물로 부치기, 手提行李=들고 타는 짐, 行李转盘=짐 찾는 곳, 安检=보안 검색, 充电宝=보조 배터리, 值机柜台=체크인 카운터, 延误=지연, 取消=결항, 转机=환승, 退票=환불, 改签=표 바꾸기, 航站楼=터미널', drill: DRILLS(`
您有几件行李要托运？|부치실 짐이 몇 개예요?
您要靠窗的还是靠过道的？|창가 자리로 드릴까요, 통로 자리로 드릴까요?
充电宝不能托运，请随身携带。|보조 배터리는 부칠 수 없으니 직접 들고 타세요.
登机口是23号，10点40分开始登机。|탑승구는 23번이고, 10시 40분부터 탑승합니다.
请把包里的电脑拿出来。|가방에서 노트북을 꺼내 주세요.
飞机快要降落了，请调直座椅靠背。|비행기가 곧 착륙하니 좌석 등받이를 세워 주세요.
因为天气原因，航班延误了，起飞时间还没定。|날씨 때문에 비행기가 늦어졌고, 출발 시각은 아직 정해지지 않았습니다.
`) },
  // 온라인 입국 카드(2025-11-20~): s.nia.gov.cn, 무료. 동식물·그 제품은 신고(중국 해관). 심사대에서 휴대폰을 못 쓰게 할 수 있음
  { id: 'entry', g: 'life', ko: '입국심사', sub: '입국 심사관, 세관, 검역', en: 'at Chinese passport control, customs or quarantine',
    note: '입국 카드는 떠나기 전에 온라인(s.nia.gov.cn, 무료)으로 미리 쓸 수 있어요. 돈을 받는 비슷한 사이트는 가짜예요. 고기·과일·동식물은 가져갈 수 없거나 신고해야 해요. 심사대 앞에서는 휴대폰을 못 쓸 수 있으니 ‘혼자 연습하기’로 미리 해 보세요.',
    tip: 'PARTNER is usually an immigration, customs or quarantine officer. Replies are short, direct and honest. Never guess about visas, past refusals, arrests, money or goods: give yes, no and ask-back replies. When the question is complicated, let one reply ask for a Korean interpreter.',
    terms: '入境=입국, 入境卡=입국 카드, 护照=여권, 签证=비자, 免签=무비자, 停留=체류, 指纹=지문, 海关=세관, 申报=신고, 检疫=검역, 动植物=동식물, 肉类=육류, 返程机票=돌아가는 비행기 표, 邀请函=초청장', drill: DRILLS(`
您来中国的目的是什么？|중국에 온 목적이 무엇인가요?
您打算待几天？|며칠 동안 머무실 건가요?
您住在哪家酒店？|어느 호텔에 묵으시나요?
请出示您的返程机票。|돌아가는 비행기 표를 보여 주세요.
请把四个手指放在这里。|손가락 네 개를 여기에 올려 주세요.
您带了肉类或者水果吗？|고기나 과일을 가지고 오셨나요?
请把箱子打开看一下。|가방을 열어 보여 주세요.
最近去过农场吗？|최근에 농장에 간 적이 있나요?
`) },
  // 여권으로 표를 사고, 자동 개찰구가 외국 여권을 읽지 못하는 역이 많아 직원이 있는 통로로(12306·Trip.com 안내, 2026-12-28 확인)
  { id: 'rail', g: 'life', ko: '지하철·고속철', sub: '표, 갈아타기, 고속철, 버스', en: 'at a Chinese metro or high-speed rail station, on a train or a bus: tickets, security check, gates, platforms, transfers, delays',
    note: '고속철은 여권으로 표를 사고 타요. 자동 개찰구가 여권을 못 읽는 역이 많으니 직원이 있는 통로로 가세요. 큰 역은 보안 검색과 검표가 있어 한 시간쯤 일찍 가는 것이 좋아요.',
    tip: 'PARTNER may be a station clerk, a guard, a bus driver or a passer-by, and loudspeaker announcements also come in. Keep line, gate, platform, train, car, seat and time numbers exact and leave station names as they are.',
    terms: '高铁=고속철, 地铁=지하철, 检票口=개찰구, 站台=승강장, 候车室=대합실, 换乘=갈아타기, 二等座=2등석, 一等座=1등석, 商务座=비즈니스석, 无座=입석, 改签=표 바꾸기, 退票=환불, 晚点=연착, 人工通道=직원이 있는 통로, 安检=보안 검색, 终点站=종점, 末班车=막차, 乘车码=교통 QR', drill: DRILLS(`
您要去哪儿？几点的车？|어디 가세요? 몇 시 기차요?
二等座没有了，一等座可以吗？|2등석이 없는데 1등석도 괜찮으세요?
请走人工通道，出示护照。|직원이 있는 통로로 가서 여권을 보여 주세요.
G1次列车开始检票了，请到12号检票口。|G1 열차 개찰을 시작했습니다. 12번 개찰구로 가 주세요.
在人民广场站换乘2号线。|인민광장역에서 2호선으로 갈아타세요.
这趟车晚点20分钟。|이 열차는 20분 늦습니다.
末班车已经开走了。|막차는 벌써 떠났어요.
`) },
  { id: 'taxi', g: 'life', ko: '택시·길', sub: '택시, 디디, 길 묻기', en: 'taking a taxi or a DiDi ride, or asking for directions on the street in China',
    note: '중국말 주소를 보여 주는 것이 가장 정확해요. 디디(滴滴)로 부른 차는 기사가 전화번호 뒷자리(尾号)를 물어요.',
    tip: 'PARTNER may be a driver or a passer-by. Drivers of ride-hailing cars ask for the last four digits of the phone number: never make up a number. Keep street names and numbers exact.',
    terms: '打表=미터기로 가기, 尾号=전화번호 뒷자리, 上车点=타는 곳, 高速费=고속도로 통행료, 堵车=차 막힘, 红绿灯=신호등, 左拐=좌회전, 右拐=우회전, 直走=직진, 掉头=유턴, 对面=맞은편, 发票=영수증', drill: DRILLS(`
您好，去哪儿？|안녕하세요, 어디로 갈까요?
手机尾号是多少？|휴대폰 번호 뒷자리가 어떻게 되세요?
现在有点儿堵，大概要四十分钟。|지금 좀 막혀서 40분쯤 걸려요.
走高速吗？高速费要您自己付。|고속도로로 갈까요? 통행료는 손님이 내셔야 해요.
到了，一共36块。|다 왔어요. 모두 36위안이에요.
一直走，到第二个红绿灯右拐。|쭉 가다가 두 번째 신호등에서 오른쪽으로 도세요.
走路大概十分钟。|걸어서 10분쯤 걸려요.
`) },
  // 숙박 등록: 호텔은 호텔이, 그 밖의 집은 24시간 안에 본인이나 집주인이 파출소에(국가이민관리국, 2026-12-28 확인)
  { id: 'hotel', g: 'life', ko: '호텔', sub: '체크인, 아침 식사, 부탁, 체크아웃', en: 'at a hotel or guesthouse in China: check-in, deposit, breakfast, room problems, check-out',
    note: '체크인할 때 여권을 꼭 보여 줘야 해요. 호텔이 아니라 아는 사람 집에 묵으면 24시간 안에 파출소에 숙박 등록을 해야 해요.',
    tip: 'PARTNER is hotel staff. A deposit (押金) at check-in is normal. Keep room numbers, floors, times and amounts exact.',
    terms: '入住=체크인, 退房=체크아웃, 押金=보증금, 房卡=방 카드키, 大床房=더블 침대 방, 双床房=트윈 룸, 早餐=아침 식사, 前台=프런트, 续住=더 묵기, 行李寄存=짐 맡기기, 发票=영수증, 毛巾=수건', drill: DRILLS(`
请出示一下护照，我给您办理入住。|여권을 보여 주세요. 체크인해 드리겠습니다.
您订的是大床房，住三晚，对吗？|더블 침대 방으로 3박 예약하셨죠?
押金五百，退房的时候退给您。|보증금은 500위안이고 체크아웃할 때 돌려드립니다.
房间在12楼，1206号，电梯在那边。|방은 12층 1206호이고 엘리베이터는 저쪽입니다.
早餐在二楼，七点到十点。|아침 식사는 2층에서 7시부터 10시까지입니다.
退房时间是中午十二点以前。|체크아웃은 낮 12시 전입니다.
现在还没有打扫好，您可以先把行李放在这儿。|아직 청소가 안 끝났으니 짐을 먼저 여기에 두셔도 됩니다.
`) },
  { id: 'food', g: 'life', ko: '식당', sub: '자리, 주문, 계산', en: 'at a restaurant, a cafe or a street food stall in China',
    note: '식탁의 QR을 찍어 주문하고 계산하는 곳이 많아요. 못 먹는 것(忌口)과 고수(香菜)는 주문할 때 미리 말하세요.',
    tip: 'PARTNER is a server or the owner. If ABOUT ME or NOTES mention an allergy, food ME cannot eat or no alcohol, keep to it in every reply. 忌口 asks what ME cannot or will not eat.',
    terms: '扫码点餐=QR로 주문, 菜单=메뉴, 忌口=못 먹는 음식, 香菜=고수, 微辣=조금 맵게, 中辣=중간 맵기, 不辣=안 맵게, 打包=포장, 买单=계산, 结账=계산, 服务员=종업원, 主食=밥이나 면, 餐具=수저와 그릇, 包间=룸, 招牌菜=대표 요리, 冰=얼음', drill: DRILLS(`
您好，几位？有预约吗？|안녕하세요, 몇 분이세요? 예약하셨어요?
扫桌上的二维码点菜就可以了。|식탁에 있는 QR 코드를 찍어 주문하시면 돼요.
有什么忌口吗？能吃辣吗？|못 드시는 것 있으세요? 매운 거 드실 수 있어요?
米饭要几碗？|밥은 몇 그릇 드릴까요?
这个菜今天卖完了。|이 요리는 오늘 다 팔렸어요.
要冰的还是常温的？|차가운 걸로 드릴까요, 실온으로 드릴까요?
吃不完可以打包，打包盒一块钱一个。|남으면 포장하실 수 있어요. 포장 용기는 하나에 1위안이에요.
一共168，您扫这里。|모두 168위안입니다. 여기를 찍어 주세요.
`) },
  { id: 'shop', g: 'life', ko: '쇼핑·흥정', sub: '고르기, 값 깎기, 교환', en: 'at a shop, a market or a convenience store in China: choosing, bargaining, returns',
    note: '‘打8折’는 20% 할인이에요(80%가 아니에요). 과일과 채소의 값은 한 근(斤, 500g) 값일 때가 많아요.',
    tip: 'PARTNER is a shop clerk or a stall owner. At markets, let one reply ask for a lower price politely. 斤 is 500 g.',
    terms: '打折=할인, 便宜=싸다, 最低价=가장 낮은 값, 试穿=입어 보기, 尺码=치수, 大号=큰 치수, 小号=작은 치수, 断货=품절, 小票=영수증, 退货=반품, 换货=교환, 袋子=봉투, 正品=정품, 斤=근(500g), 免税=면세', drill: DRILLS(`
您好，随便看看。|어서 오세요. 편하게 둘러보세요.
这个现在打八折。|이건 지금 20% 할인해요.
您穿多大号的？|치수가 어떻게 되세요?
这是最低价了，不能再便宜了。|이게 가장 낮은 값이라 더는 못 깎아 드려요.
这个是最后一件了。|이게 마지막 하나예요.
要袋子吗？袋子五毛钱。|봉투 필요하세요? 봉투는 5마오예요.
七天之内，凭小票可以退换。|7일 안에 영수증이 있으면 반품이나 교환이 돼요.
`) },
  // 알리페이·위챗페이 외국 카드 수수료: 한 번에 200위안까지 없음, 넘으면 전체의 3%(2026-12 확인)
  { id: 'pay', g: 'life', ko: '결제·QR', sub: '알리페이, 위챗페이, 카드, 현금', en: 'paying in China by Alipay, WeChat Pay, a foreign card or cash, or changing money',
    note: '알리페이·위챗페이에 외국 카드를 달아 쓰면 한 번에 200위안까지는 수수료가 없고, 넘으면 3%가 붙어요. ‘我扫您’은 내가 가게 QR을 찍는 것, ‘您扫我’는 가게가 내 QR을 찍는 거예요.',
    tip: 'PARTNER is usually a cashier. The usual question is who scans whose QR code. Never give a PIN, a password or a card number in a reply.',
    terms: '支付宝=알리페이, 微信支付=위챗페이, 扫码=QR 찍기, 二维码=QR 코드, 付款码=결제 QR, 刷卡=카드 결제, 现金=현금, 找零=거스름돈, 余额=잔액, 外卡=외국 카드, 密码=비밀번호, 验证码=인증 번호, 发票=영수증, 换钱=환전, 汇率=환율', drill: DRILLS(`
微信还是支付宝？|위챗페이로 하세요, 알리페이로 하세요?
您扫我还是我扫您？|손님이 저희 QR을 찍으시겠어요, 제가 손님 QR을 찍을까요?
请打开付款码。|결제 QR을 열어 주세요.
对不起，外国的卡刷不了。|죄송하지만 외국 카드는 안 돼요.
没有付款成功，您再试一次。|결제가 안 됐어요. 다시 한번 해 보세요.
我没有零钱找您。|거슬러 드릴 잔돈이 없어요.
要发票吗？|영수증 필요하세요?
`) },
  { id: 'sight', g: 'life', ko: '관광지', sub: '입장권, 예약, 보안 검색, 사진', en: 'at a museum, a scenic area or a tourist sight in China: tickets, booking, security check, rules',
    note: '큰 박물관과 명소는 여권 번호로 미리 예약해야 들어갈 수 있는 곳이 많아요. 여권을 들고 가세요.',
    tip: 'PARTNER may be ticket staff, a guard or a guide. Passport booking is common. Keep times, prices and ticket kinds exact.',
    terms: '门票=입장권, 预约=예약, 成人票=어른표, 学生票=학생표, 免票=무료입장, 讲解器=오디오 가이드, 导游=가이드, 缆车=케이블카, 索道=케이블카, 闭馆=휴관, 入口=입구, 出口=출구, 存包处=짐 맡기는 곳, 游客中心=관광 안내소', drill: DRILLS(`
您预约了吗？请出示护照。|예약하셨어요? 여권을 보여 주세요.
今天的票已经卖完了。|오늘 표는 다 팔렸습니다.
成人票60，学生票半价。|어른은 60위안이고 학생은 반값이에요.
五点停止入场，六点关门。|5시에 입장을 마감하고 6시에 문을 닫습니다.
这里不能拍照。|여기서는 사진을 찍으면 안 됩니다.
大包要寄存。|큰 가방은 맡기셔야 해요.
要租讲解器吗？有韩语的。|오디오 가이드 빌리시겠어요? 한국어도 있어요.
`) },
  { id: 'spa', g: 'life', ko: '마사지', sub: '예약, 시간, 세기', en: 'at a massage or foot massage shop in China',
    tip: 'PARTNER is the desk or the masseur. Questions are about time, strength, sore spots and extras. Let one reply decline extras politely.',
    terms: '足疗=발 마사지, 全身按摩=전신 마사지, 推拿=추나, 力度=세기, 轻一点=살살, 重一点=세게, 钟头=시간, 技师=마사지사, 加钟=시간 늘리기, 拔罐=부항, 刮痧=괄사, 精油=오일', drill: DRILLS(`
做足疗还是全身按摩？|발 마사지로 하실래요, 전신 마사지로 하실래요?
六十分钟的还是九十分钟的？|60분으로 하실래요, 90분으로 하실래요?
要男技师还是女技师？|남자 마사지사와 여자 마사지사 가운데 어느 쪽이 좋으세요?
力度可以吗？疼的话跟我说。|세기 괜찮으세요? 아프면 말씀해 주세요.
哪里不舒服？|어디가 불편하세요?
请趴着躺。|엎드려 주세요.
要不要加个钟？|시간을 더 늘리시겠어요?
`) },
  { id: 'health', g: 'life', ko: '병원·약국', sub: '접수, 증상, 약', en: 'at a hospital, a clinic or a pharmacy in China',
    tel: '구급차 120',
    note: '구급차는 120번이에요. 병원에서는 먼저 접수(挂号)하고 돈을 낸 뒤에 진료를 받아요. 여행자 보험에 쓰게 진단서와 영수증을 꼭 받으세요.',
    tip: 'PARTNER is a doctor, a nurse or a pharmacist. ABOUT ME and NOTES may hold allergies, illnesses and medicines: use them and never guess symptoms, allergies or pregnancy. Give replies with different values so ME can pick the true one.',
    terms: '挂号=접수, 内科=내과, 外科=외과, 急诊=응급실, 医保=중국 의료 보험, 过敏=알레르기, 发烧=열, 量体温=체온 재기, 验血=피 검사, 打针=주사, 输液=수액 맞기, 处方=처방, 饭后=식후, 饭前=식전, 病历=진료 기록, 诊断书=진단서, 布洛芬=이부프로펜, 头孢=세파 계열 항생제, 青霉素=페니실린', drill: DRILLS(`
您哪里不舒服？|어디가 불편하세요?
从什么时候开始的？|언제부터 그러셨어요?
先去一楼挂号，然后到三楼内科。|먼저 1층에서 접수하고 3층 내과로 가세요.
量一下体温。发烧三十八度五。|체온을 재 볼게요. 열이 38.5도예요.
对什么药过敏吗？|알레르기가 있는 약이 있으세요?
这个药一天三次，一次两片，饭后吃。|이 약은 하루 세 번, 한 번에 두 알, 식후에 드세요.
需要验血，先去交费。|피 검사를 해야 하니 먼저 돈을 내고 오세요.
如果还疼，明天再来。|계속 아프면 내일 다시 오세요.
`) },
  // 긴급 전화: 북경시·호남성 정부 안내, 영국 외교부. 대사관 번호: 주중대사관 누리집(2026-12-28 확인)
  { id: 'help', g: 'life', ko: '긴급·분실', sub: '경찰, 분실, 사고, 도움 청하기', en: 'an emergency, a lost item, a theft or an accident in China: police, station or hotel staff, passers-by',
    tel: '경찰 110 · 구급차 120 · 화재 119 · 교통사고 122 · 주중 한국대사관(24시간) +86-186-1173-0089 · 영사안전콜센터 +82-2-3210-0404',
    note: '여권을 잃어버리면 먼저 파출소(派出所)에서 분실 신고 확인서를 받고, 한국 대사관이나 총영사관에서 여권이나 여행 증명서를 만들어요.',
    tip: 'Safety first. PARTNER may be police or staff. Give short replies with facts to confirm (place, time, what was lost). Never admit fault or guess facts. Let one reply ask for the Korean embassy or an interpreter.',
    terms: '报警=경찰에 신고, 派出所=파출소, 丢了=잃어버렸다, 被偷了=도둑맞았다, 失物招领处=분실물 보관소, 报案回执=신고 확인서, 大使馆=대사관, 总领事馆=총영사관, 救护车=구급차, 追尾=추돌, 保险=보험, 监控=CCTV', drill: DRILLS(`
怎么了？需要帮忙吗？|무슨 일이세요? 도와드릴까요?
什么时候在哪里丢的？|언제 어디에서 잃어버리셨어요?
包里有什么东西？|가방 안에 무엇이 들어 있었나요?
请填一下这张表，留个电话。|이 서류를 쓰고 전화번호를 남겨 주세요.
有没有受伤？要叫救护车吗？|다친 데는 없으세요? 구급차를 부를까요?
我们看一下监控。|저희가 CCTV를 확인해 보겠습니다.
找到了会给您打电话。|찾으면 전화드리겠습니다.
`) },
  { id: 'work', g: 'life', ko: '회의·식사 자리', sub: '명함, 회의, 약속, 술자리', en: 'a business meeting, a company visit or a business dinner with Chinese partners',
    note: '명함은 두 손으로 주고받아요. 식사 자리에서 ‘干杯’는 잔을 비우자는 말이고, 못 마시면 ‘随意’(마시고 싶은 만큼)라고 하면 돼요.',
    tip: 'Business Chinese, warm and polite. For contracts and prices never commit: offer to check with headquarters or ask for it in writing. At toasts, let one reply drink little and stay polite. If ABOUT ME says ME does not drink, keep to it.',
    terms: '名片=명함, 合作=협력, 合同=계약서, 报价=견적, 样品=샘플, 交货期=납기, 付款方式=지급 방식, 总部=본사, 请示=윗선에 여쭙기, 会议纪要=회의록, 干杯=건배, 随意=마시고 싶은 만큼, 敬您一杯=한 잔 올리겠습니다, 加微信=위챗 친구 맺기', drill: DRILLS(`
这是我的名片，请多关照。|제 명함입니다. 잘 부탁드립니다.
路上辛苦了，先喝杯茶吧。|오시느라 고생하셨습니다. 먼저 차 한잔 드세요.
我们先看一下今天的议程。|먼저 오늘 의제를 보겠습니다.
这个价格能不能再考虑一下？|이 가격을 한 번 더 생각해 주실 수 있을까요?
合同的细节下周再确认。|계약서의 세부 내용은 다음 주에 다시 확인하겠습니다.
我们加个微信吧。|위챗 친구를 맺죠.
来，我敬您一杯！|자, 제가 한 잔 올리겠습니다!
`) },
  { id: 'stud', g: 'horse', ko: '종마장·씨수말', sub: '씨수말 보기, 교배료, 계약', en: 'at a stud farm in China: viewing stallions, stud fees, mating contracts',
    note: FARM_NOTE,
    tip: 'PARTNER is stud staff or an agent. Stud fees, live foal guarantees and payment dates must be exact. Never promise a mating.' + FARM_TIP,
    terms: '配种季=교배 시즌, 活驹保证=산 망아지 보장, 本交=자연 교배, 冻精=동결 정액, 全血=전혈통', drill: DRILLS(`
这匹种公马今年的配种费是八万块。|이 씨수말의 올해 교배료는 8만 위안입니다.
去年一共配了68匹母马，受胎率百分之八十五。|작년에 암말 68두를 교배했고 수태율은 85%입니다.
我们保证活驹，没生下来不收钱。|산 망아지를 보장합니다. 태어나지 않으면 돈을 받지 않습니다.
它的第一批后代明年上赛道。|첫 세대 자마가 내년에 데뷔합니다.
它父亲是美国的冠军马，外祖父也很有名。|부마가 미국 챔피언이고 외조부마도 유명합니다.
请先消毒，再换一下鞋。|먼저 소독하고 신발을 갈아신어 주세요.
`) },
  { id: 'mare', g: 'horse', ko: '씨암말·망아지', sub: '씨암말, 임신, 분만, 망아지', en: 'at a breeding farm in China: broodmares, pregnancy, foaling, foals, weaning',
    note: FARM_NOTE,
    tip: 'PARTNER is a breeder or farm staff. Keep due dates, ages, number of foals and the sire of the foal in utero exact.' + FARM_TIP,
    terms: '预产期=분만 예정일, 流产=유산, 胎位=태아 자세, 初乳=초유, 哺乳=젖 먹이기, 奶妈马=유모마', drill: DRILLS(`
这匹繁殖母马三月十号预产期。|이 씨암말의 분만 예정일은 3월 10일입니다.
昨天晚上生了一匹小公驹，很健康。|어젯밤에 수망아지를 한 마리 낳았고 건강합니다.
肚子里的马驹是哪匹种公马的？|배 속의 망아지는 어느 씨수말의 자마인가요?
去年没怀上，今年是空怀。|작년에 수태가 안 되어 올해는 공태입니다.
马驹六个月左右断奶。|망아지는 6개월쯤에 젖을 뗍니다.
白天晚上都在外面放牧。|낮에도 밤에도 밖에서 방목합니다.
`) },
  { id: 'sale', g: 'horse', ko: '경매장', sub: '말 보기, 상장 번호, 낙찰', en: 'at a horse sale or auction in China: inspecting horses, lot numbers, bidding, buying',
    tip: "PARTNER is a consignor, sales staff or an agent. Never state ME's budget, limit or real interest, and never agree to buy. Let one reply ask about the vet report, tax or payment. Keep lot numbers and prices exact.",
    terms: '拍卖=경매, 拍品=상장마, 买家=구매자, 卖家=판매자, 佣金=수수료, 含税=세금 포함, 不含税=세금 별도, 体检报告=검진 보고서, 举牌=번호판 들기', drill: DRILLS(`
125号拍品，两岁公马。|상장 번호 125번, 2세 수말입니다.
起拍价十五万，每次加价五千。|시작 가격은 15만 위안이고 5천 위안씩 올립니다.
落槌价是不含税的。|낙찰가는 세금 별도입니다.
这匹马没到底价，流拍了。|이 말은 최저 가격에 못 미쳐 유찰됐습니다.
要不要再牵着走一圈给您看看？|한 바퀴 더 끌어서 보여 드릴까요?
体检报告和X光片在那边可以看。|검진 보고서와 엑스레이는 저쪽에서 보실 수 있습니다.
`) },
  { id: 'train', g: 'horse', ko: '육성·조교', sub: '순치, 조교, 기록', en: 'at a training farm or training track in China: breaking, daily work, times, condition',
    note: FARM_NOTE,
    tip: 'PARTNER is a trainer, a rider or farm staff. Keep distances, times, weights and dates exact.' + FARM_TIP,
    terms: '驯马=순치, 上鞍=안장 얹기, 慢跑=구보, 快跑=습보, 踱步=평보, 遛马机=워킹머신, 游泳池=수영장, 训练费=조교 비용', drill: DRILLS(`
这批周岁马上个月刚开始调教。|이 1세마들은 지난달에 막 조교를 시작했습니다.
现在每天慢跑两千米。|지금은 매일 구보로 2,000m를 달립니다.
昨天试闸，八百米跑了四十九秒三。|어제 주행심사에서 800m를 49초 3에 뛰었습니다.
闸箱练习很顺利。|출발대 연습은 잘되고 있습니다.
它有点管骨骨膜炎，要休息两个星期。|관골 골막염이 조금 있어 2주 쉬어야 합니다.
下个月就可以送到马房了。|다음 달이면 마사로 보낼 수 있습니다.
`) },
  { id: 'track', g: 'horse', ko: '경마장·마방', sub: '출전, 기수, 결과', en: 'at a racecourse, a race meeting or a training stable in China',
    tip: 'PARTNER is a trainer, a jockey, an official or stable staff. Keep race, draw, weight, distance, position and time numbers exact. Never give betting advice.',
    terms: '赛道=경주로, 直路=직선 주로, 终点=결승선, 马身=마신, 报名=출전 등록, 退出比赛=출전 취소, 沙圈=예시장, 骑师服=기수복', drill: DRILLS(`
下一场跑1400米草地赛。|다음 경주는 잔디 1,400m입니다.
骑师还没定，负磅五十六公斤。|기수는 아직 안 정해졌고 부담중량은 56kg입니다.
抽到第八档，位置不太好。|8번 틀을 뽑아서 자리가 별로 안 좋습니다.
昨天下雨，今天是黏地。|어제 비가 와서 오늘은 주로가 무겁습니다.
最后直路追上来，跑了第二名。|마지막 직선에서 따라붙어 2착을 했습니다.
练马师现在在马房。|조교사는 지금 마사에 있습니다.
`) },
  { id: 'rehab', g: 'horse', ko: '재활·휴양', sub: '회복, 운동, 돌보기', en: 'at a rehabilitation or spelling farm in China: recovery, exercise, daily care',
    note: FARM_NOTE,
    tip: 'PARTNER is farm staff or a vet. Keep dates, weeks, exercise times and body weight exact. Never promise a return date.' + FARM_TIP,
    terms: '休养=휴양, 康复=재활, 恢复=회복, 牵遛=끌어 걷기, 冷敷=냉찜질, 冲水=물로 식히기, 绷带=붕대, 复查=재검사, 复出=복귀', drill: DRILLS(`
它得了屈腱炎，已经休养半年了。|굴건염에 걸려 반년째 쉬고 있습니다.
现在每天牵着走三十分钟。|지금은 매일 30분씩 끌어 걷기를 합니다.
肿已经消了，但是还有点发热。|부기는 빠졌지만 아직 열감이 조금 있습니다.
下个星期再做一次超声波检查。|다음 주에 초음파 검사를 한 번 더 합니다.
每天早上冲冷水十五分钟。|매일 아침 15분씩 찬물로 식혀 줍니다.
吃得很好，体重长了二十公斤。|사료를 잘 먹어서 체중이 20kg 늘었습니다.
`) },
  { id: 'vet', g: 'horse', ko: '수의사·장제', sub: '진찰, 검사, 편자', en: 'with an equine vet or a farrier in China: lameness, X-rays, treatment, shoeing',
    note: FARM_NOTE,
    tip: 'PARTNER is a vet or a farrier. Left and right, front and hind, joint names, drug names and days must be exact. Never agree to surgery or treatment: let one reply ask about cost, risk or time to decide.' + FARM_TIP,
    terms: '保守治疗=수술 없는 치료, 手术=수술, 麻醉=마취, 消炎药=소염제, 抗生素=항생제, 止痛药=진통제, 拍片=엑스레이 찍기, 钉子=편자못, 削蹄=삭제(발굽 깎기)', drill: DRILLS(`
左前腿的球节里有一块小骨片。|왼쪽 앞다리 구절 안에 작은 골편이 있습니다.
它走路有点跛，要拍X光。|걸을 때 조금 절어서 엑스레이를 찍어야 합니다.
右后腿的籽骨骨折了。|오른쪽 뒷다리의 종자골이 부러졌습니다.
昨天晚上疝痛，打了点滴。|어젯밤에 산통이 와서 수액을 맞혔습니다.
做手术的话，要休息三个月。|수술하면 석 달을 쉬어야 합니다.
四个蹄子都要重新钉蹄铁。|네 발 모두 편자를 새로 박아야 합니다.
`) },
  { id: 'horse', g: 'horse', ko: '말 이야기', sub: '혈통, 산업, 승마', en: 'talking about horses, pedigrees, breeding or the horse industry with Chinese horse people',
    tip: 'PARTNER knows horses. Keep pedigree relations, colours, ages, names and numbers exact. Do not state facts about Korean racing that are not in ABOUT ME or NOTES.',
    terms: '马产业=말산업, 马术=승마, 速度赛马=속도 경마, 耐力赛=지구력 경주, 俱乐部=클럽, 马会=마회, 基因=유전자, 育种=육종', drill: DRILLS(`
这匹马是什么品种的？|이 말은 무슨 품종이에요?
它的外祖父是谁？|외조부마가 누구예요?
这是一匹栗色的骟马，额头上有一颗白星。|이 말은 밤색 거세마이고 이마에 흰 별이 있습니다.
韩国有多少匹赛马？|한국에는 경주마가 몇 두 있어요?
这匹马的血统很好，它的半姐赢过大赛。|이 말은 혈통이 좋습니다. 반자매인 누나가 큰 경주에서 이겼습니다.
您也骑马吗？|말도 타세요?
`) },
];
const sitOf = id => SITS.find(s => s.id === id) || SITS[0];
const isHorse = id => sitOf(id).g === 'horse';
// 말 자리에서 함께 쓰는 용어. 우리말은 정해 둔 표기로(자마·외조부마·반자매·주행심사)
const HORSE_TERMS = '种公马=씨수말, 种马=씨수말, 繁殖母马=씨암말, 母马=암말, 公马=수말, 骟马=거세마, 马驹=망아지, 公驹=수망아지, 母驹=암망아지, 后代=자마, 产驹=자마, 周岁马=1세마, 一岁马=1세마, 两岁马=2세마, 三岁马=3세마, 当年驹=당세마, 父亲=부마, 母亲=모마, 外祖父=외조부마, 外公=외조부마, 祖父=조부마, 全兄弟=전형제, 半姐妹=반자매, 半兄弟=반형제, 血统=혈통, 血统证书=혈통서, 纯血马=더러브렛, 配种=교배, 配种费=교배료, 受胎=수태, 受胎率=수태율, 怀孕=임신, 空怀=공태, 产驹=자마, 接生=분만 돕기, 断奶=이유, 放牧=방목, 牧场=목장, 起拍价=경매 시작 가격, 底价=최저 매매 가격, 落槌价=낙찰가, 流拍=유찰, 成交=거래 성사, 练马师=조교사, 骑师=기수, 马主=마주, 马房=마사, 马夫=말 관리사, 调教=조교, 晨操=새벽 조교, 试闸=주행심사, 闸箱=출발대, 档位=출발 번호, 负磅=부담중량, 草地=잔디 주로, 泥地=모래 주로, 好地=양호 주로, 黏地=무거운 주로, 状态=컨디션, 骨片=골편, 球节=구절, 管骨=관골, 籽骨=종자골, 飞节=비절, 腕关节=앞무릎, 屈腱炎=굴건염, 悬韧带=계인대, 骨膜炎=골막염, 疝痛=산통, 喉镜=후두 내시경, 跛行=파행, 肿=부기, 蹄铁=편자, 钉蹄=편자 박기, 兽医=수의사, 栗色=밤색, 骝色=갈색(베이), 青色=회색, 黑色=가라색(검은색), 白章=흰 무늬, 四肢=네 다리, 肩膀=어깨, 后躯=엉덩이와 뒷다리, 步态=걸음새';
// 말 자리에서 말끝마다 나오는 것: 자막에는 나오지 않아도 늘 넣는다
const HORSE_CORE = ['后代', '种公马', '繁殖母马', '外祖父', '周岁马', '流拍', '试闸', '负磅', '空怀', '配种费'];
const pairsOf = t => String(t || '').split(/[\n,，]/).map(squash).filter(Boolean);
const bareTerm = x => squash(x.split('=')[0].replace(/\([^)]*\)/g, ''));
// 상황의 용어 + (말 자리면) 말 용어 + 내가 적은 용어. 내가 적은 것이 먼저이고, 같은 말은 한 번만
function termsOf(id, mine) {
  const s = sitOf(id), seen = new Set(), out = [];
  mine = clip(mine, TERMS_MAX);
  for (const x of [...pairsOf(mine), ...pairsOf(s.terms), ...(s.g === 'horse' ? pairsOf(HORSE_TERMS) : [])]) { const k = bareTerm(x); if (!k || seen.has(k)) continue; seen.add(k); out.push(x); }
  const own = pairsOf(mine).length;
  let n = 0;
  return out.filter((x, i) => i < own && n < TERMS_MAX && (n += x.length + 2) || i >= own && (n += x.length + 2) < TERMS_MAX + 900).join(', ');
}
// 자막에는 지금 글에 나온 용어만(말 자리의 자주 나오는 말은 늘)
function termsIn(terms, text, core) {
  const t = String(text || '');
  return pairsOf(terms).filter(x => { const k = bareTerm(x); return t.includes(k) || core && HORSE_CORE.includes(k); }).join(', ');
}
const drillOf = id => sitOf(id).drill;
const KNOWN = new Map(SITS.flatMap(s => s.drill).map(x => [bareZh(x.zh), x.ko]));
const knownKo = zh => KNOWN.get(bareZh(zh)) || '';
