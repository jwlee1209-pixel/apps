// ───────────────────────── 글 다듬기: 들린 중국어, 견주기 ─────────────────────────
const hasHangul = s => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(String(s || ''));
const hasZh = s => /[\u3400-\u4dbf\u4e00-\u9fff]/.test(String(s || ''));
const squash = s => String(s || '').replace(/\s+/g, ' ').trim();
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) : s; };
// 한자 사이의 빈칸은 없애고(영어 낱말 사이는 둔다) 부호는 중국어 것으로
const ZH_C = '\\u3400-\\u4dbf\\u4e00-\\u9fff，。？！、；：';
const tightZh = s => squash(s).replace(new RegExp(`(?<=[${ZH_C}])\\s+|\\s+(?=[${ZH_C}])`, 'g'), '').replace(new RegExp(`(?<=[${ZH_C}])[,.?!;:](?=$|[${ZH_C}\\s"”’])`, 'g'), c => ({ ',': '，', '.': '。', '?': '？', '!': '！', ';': '；', ':': '：' })[c]).replace(/[？?]{2,}/g, '？').replace(/[。]{2,}/g, '。');
// 견주기용: 부호와 빈칸을 빼고, 수는 숫자로, 您 은 你 로
const bareZh = s => digitsZh(String(s || '')).normalize('NFKC').toLowerCase().replace(/(\d),(?=\d)/g, '$1').replace(/(\d)\.(?=\d)/g, '$1点').replace(/您/g, '你').replace(/[\s,.?!、。，？！…·:：;；"'“”‘’()（）《》~〜\-]/g, '');
const zhDiffer = (a, b) => bareZh(a) !== bareZh(b);
// 글 → 토막들(한 글자씩, 영어·숫자는 한 덩이). 이을 때 영어 낱말 사이에만 빈칸을 넣는다
const unitsZh = t => String(t || '').match(/[A-Za-z0-9]+(?:['’.:\/+-][A-Za-z0-9]+)*%?|[^\s\u3000]/gu) || [];
const joinZh = xs => xs.reduce((s, x) => s + (s && /^[A-Za-z0-9]/.test(x) && /[A-Za-z0-9%]$/.test(s) ? ' ' : '') + x, '');
const sizeZh = s => unitsZh(s).filter(x => !/^[，。、,.？！?!…：；“”‘’《》（）()~]$/.test(x)).length;
// 상대가 묻는 말인지. 吗·呢 로 끝나거나, 묻는 말(什么·多少·哪)이 있거나, 是不是·能不能·A还是B 꼴. ‘没什么’·‘什么都’ 는 묻는 말이 아니다
const ASK_WORD = /什么(?!都|也|的)|怎么(?!都|也|会|能|可能)|怎样|哪(?!怕|都|里都|儿都|里哪里)|多少(?!都|也)|几(?=[个位点号天块岁人次张瓶杯匹份楼路站月年口间件条晚周头只场成折斤米公碗盘双辆台把套种排段度毛角分秒小刻班趟本支根片粒包袋盒箱节串桌])|谁(?!都|也)|啥(?!都|也|的)|如何|多(?:大|久|长|远|高|重|宽|深|辣|粗|厚)|为什么|干嘛|咋|贵姓/;
const NOT_ASK = /没什么|没多少|没有什么|什么都|怎么都|怎么也|不怎么|哪儿都|哪里都|谁都|多少都|好几|没几|几乎|十几|几十|不知道|无论|不管|随便|告诉[我您你]|看看|我想问|随时/;
const isAsk = zh => {
  const s = String(zh || '').replace(/[\s。．.!！…，、]+$/, '');
  if (/[？?]["”’]?$/.test(s)) return true;
  const last = s.split(/[。！!？?]/).pop().replace(/(?<=[现正])在不在/g, '在没在');      // ‘지금 없다’(现在不在)는 A不A 물음이 아니다
  if (/(?:吗|么|呢)$/.test(last) && !/(?:什么|那么|这么|怎么)$/.test(last) && !(/呢$/.test(last) && (/还|正在|着|才/.test(last) || /(?<!现)在/.test(last) && !ASK_WORD.test(last)))) return true;      // 它在牧场里呢 는 알리는 말, 现在呢 는 묻는 말
  if (/^(?:那)?[好行]吧$/.test(last)) return false;
  if (/(.)不\1|有没有|是否|(?:好|行|对|可以|能)(?:不好|不行|不对|吧)$/.test(last) && !/不管|差不多/.test(last)) return true;
  if (/还是/.test(last) && /(?:要|是|去|坐|喝|吃|用|付|住|到|走|想|选|刷|带|打包).*还是(?!不|没|会|要|可以|有|很|能|觉得|得|老)/.test(last)) return true;
  if (/^(?!昨|今天|明天|现在|刚才|早上|晚上|以前|最近|天气|这里|那里|可是|但是|不过|所以)[^我他她它们，,]{1,8}还是(?!不|没|会|要|可以|有|很|能|觉得|得|老|太|挺|比较|那么|这么|一样|先|再|这样|那样|原来)[^了，,]{1,8}$/.test(last)) return true;      // 微信还是支付宝, 大杯还是小杯
  return (ASK_WORD.test(last) || /[是做干搞]什么的$/.test(last)) && !NOT_ASK.test(last);
};
// 한 줄을 화면에 놓을 글로: 군말(嗯，·那个，·呃)을 떼고, 끝에 부호를 붙인다
const HUM_ZH = /^(?:(?:[嗯呃额唔]+|那个那个|就是说|这个这个|啊(?=，)|哎(?=，))[，、。,\s]*)+/;
const dropHum = t => { const s = String(t).replace(HUM_ZH, ''); return hasZh(s) || /[A-Za-z0-9]/.test(s) ? s : String(t); };
const END_ZH = /[。？！?!…；;”』]$/;
// open 문장 도중에 끊었는지
function dotZh(t, open) {
  if (END_ZH.test(t)) return t;
  const s = t.replace(/[，、,]$/, '');
  if (open) return s + '，';      // 말하는 도중에 끊긴 토막. ‘…’는 쓰지 않는다: Claude 에게는 ‘아직 말하는 중’이라는 표시다(20-prompt.js)
  return s + (isAsk(s) ? '？' : '。');
}
// 문장마다 나눈다. 부호가 있으면 부호에서
const sentencesZh = text => (tightZh(text).match(/[^。？！?!；;…]+[。？！?!；;…]*["”’』]?/g) || []).map(s => s.trim()).filter(s => hasZh(s) || /[A-Za-z0-9]/.test(s));
// 화면에 보일 글: 문장마다 부호를 넣는다. open 말하는 도중에 끊은 글이면 그대로
function cleanZh(text, open) {
  const s = tightZh(text);
  if (!s) return '';
  if (open || !hasZh(s)) return s;
  return sentencesZh(s).map(x => dotZh(x)).join('');
}
