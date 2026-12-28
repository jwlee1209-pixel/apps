#!/usr/bin/env python3
"""한자의 소리(병음) 표를 만들고, 앱의 중국어 문장을 다른 사전과 맞대 본다
  python3 tools/pinyin.py            → src/core/03-han.js 를 만든다(손으로 고치지 말 것)
  python3 tools/pinyin.py --check 파일 → node tools/pinyin.js 가 낸 ‘문장|병음’ 줄을 pypinyin 이 낱말째 읽은 것과 견줘 다른 것만 보여 준다
필요한 것: pip install pypinyin jieba (둘 다 MIT). 글자마다의 여느 소리는 pypinyin, 자주 쓰는 낱말은 jieba 의 빈도표에서 골랐고, 여행·말 이야기에 나오는 낱말과 틀린 곳은 아래에 손으로 적었다"""
import os, re, sys, warnings
warnings.filterwarnings('ignore')
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
from pypinyin import lazy_pinyin, Style
from pypinyin.constants import PHRASES_DICT, PINYIN_DICT

# 혼자 있을 때의 소리(pypinyin 의 첫째 소리와 다른 것). 5 는 가벼운 소리
ONE = dict(x.split(':') for x in ('只:zhi3 都:dou1 长:chang2 行:xing2 种:zhong3 调:tiao2 空:kong1 教:jiao1 得:de5 地:di4 为:wei4 泊:bo2 似:si4 喝:he1 系:xi4 儿:er2 子:zi5 的:de5 了:le5 着:zhe5 间:jian1 不:bu4 一:yi1 参:can1 朝:chao2 折:zhe2 更:geng4 '
  '号:hao4 传:chuan2 卷:juan3 卡:ka3 曾:ceng2 尽:jin4 乘:cheng2 盛:sheng4 钻:zuan1 扎:za1 钉:ding1 脏:zang1 晕:yun1 圈:quan1 背:bei4 处:chu4 难:nan2 划:hua4 待:dai4 担:dan1 倒:dao4 缝:feng4 冠:guan1 观:guan1 露:lu4 闷:men4 蒙:meng2 炮:pao4 铺:pu4 奇:qi2 亲:qin1 散:san4 '
  '舍:she4 数:shu4 宿:su4 拓:tuo4 鲜:xian1 相:xiang1 削:xiao1 正:zheng4 载:zai4 叶:ye4 强:qiang2 结:jie2 解:jie3 模:mo2 磨:mo2 宁:ning2 屏:ping2 石:shi2 仇:chou2 单:dan1 区:qu1 尾:wei3 吓:xia4 咳:ke2 创:chuang4 夹:jia1 切:qie1 称:cheng1 稍:shao1 乐:le4 薄:bao2 血:xue4 落:luo4 '
  '俩:lia3 谁:shei2 哪:na3 那:na4 这:zhe4 呢:ne5 吧:ba5 吗:ma5 啊:a5 呀:ya5 啦:la5 嘛:ma5 哦:o4 嗯:en4 哎:ai1 喂:wei4 晃:huang4 颈:jing3 吐:tu3 干:gan1 便:bian4 挨:ai1 扇:shan4 柏:bai3 秘:mi4 壳:ke2 嚼:jiao2 剥:bo1 杆:gan1 蛤:ha2 椰:ye1 粘:zhan1 涨:zhang3 应:ying1 中:zhong1 '
  '给:gei3 还:hai2 当:dang1 转:zhuan3 假:jia3 少:shao3 好:hao3 分:fen1 几:ji3 会:hui4 兴:xing1 大:da4 没:mei2 和:he2 差:cha4 重:zhong4 发:fa1 提:ti2 弹:dan4 率:lv4 藏:cang2 仔:zai3 挑:tiao1 量:liang4 看:kan4 角:jiao3 校:xiao4 监:jian1 禁:jin4 识:shi2 畜:chu4 济:ji4 骑:qi2 劲:jin4 '
  '塞:sai1 抹:mo3 旋:xuan2 冲:chong1 炸:zha2 熬:ao2 炖:dun4 涮:shuan4 溜:liu1 焖:men4 厦:sha4 么:me5 们:men5 将:jiang1 佛:fo2 曲:qu3 累:lei4 斗:dou4 勒:le4 仆:pu2 丧:sang4 横:heng2 哄:hong3 供:gong1 恶:e4 脊:ji3 看:kan4 什:shen2 帖:tie1 省:sheng3 朴:pu3 场:chang3 荷:he2 阿:a1 杠:gang4 '
  '笼:long2 刹:sha1 咽:yan4 卜:bo5 煞:sha4 骨:gu3 答:da2 片:pian4 椎:zhui1 哗:hua1 拗:ao4 坊:fang1 脉:mai4 要:yao4 肚:du4 漂:piao4 觉:jue2 燕:yan4 咧:lie3 娘:niang2 埔:pu3 弄:nong4 巷:xiang4 嘞:lei5 呗:bei5 哟:yo5 欸:ei4 鬐:qi2 骒:ke4 骟:shan4 籽:zi3 驮:tuo2 囵:lun2 奔:ben1 沓:da2 簸:bo3 '
  '禅:chan2 缩:suo1 葛:ge3 召:zhao4 识:shi2 术:shu4 沉:chen2 埋:mai2 期:qi1 拉:la1 拽:zhuai4 胳:ge1 膊:bo5 嗓:sang3 咋:za3 啥:sha2 熟:shu2 露:lu4 绿:lv4 哈:ha1 俱:ju4 具:ju4 咯:lo5 啰:luo1 噢:o1 呃:e4 哩:li5 蔓:man4 臊:sao4 臭:chou4 菌:jun1 蚌:bang4 迫:po4 朗:lang3 氓:mang2 逮:dai3 '
  '膀:bang3 裳:shang5 伺:ci4 揣:chuai1 隔:ge2 度:du4 倔:jue2 凹:ao1 陆:lu4 六:liu4 晟:sheng4 峙:zhi4 汤:tang1 台:tai2 虎:hu3 稽:ji1 桔:ju2 橙:cheng2 菇:gu1 芥:jie4 荨:xun2 疟:nve4 虐:nve4 略:lve4 掠:lve4').split())
# 낱말 안에서 달라지는 소리(손으로 적은 것이 자동으로 고른 것보다 먼저)
HAND = '''
长zhang3 店长 船长 列车长 长大 长得 长势 长肉 长高 长胖 会长 团长 队长 站长 厂长 场长 护士长 生长 成长 院长 家长 校长 部长 长骨刺 长骨瘤
行hang2 银行 两行 三行 内行 外行 行家 商行 投行 排行 行号 行业 行情 同行业
重chong2 重新 重做 重来 重发 重拍 重写 重放 重印 重启 重刷 重名 重开 重复 重庆 重装 重贴 重叠 重建 重试 重钉
都du1 首都 成都 都市 都江堰 古都 国都 帝都
还huan2 还了 还车 还书 还钱 还给 还房 还卡 退还 归还 还款 还伞 还回 还东西 还充电宝 讨价还价 还价 还原 偿还 还清 要还吗 怎么还 哪里还 哪儿还 在哪还 几点还
空kong4 有空 没空 空闲 空位 空座 填空 空白 空缺 抽空 空地 空格 空隙 有空位 有空座 空出
空kong1 有空房 有空调 没空调 有空车 有空桌 没空房 没空车 空怀 空腹 空车位 空房 空调
种zhong4 配种 接种 种植 种草 种地 种树 种菜 种花 耕种 预防接种 人工配种
种zhong3 配种公马 种公马 种马 种母马 种畜 品种 一种 几种 哪种 这种 那种 各种 两种 种类 种子
调diao4 调查 调换 调头 强调 调动 音调 声调 色调 单调 调货 调包 调酒师 调监控 调出 调度
调tiao2 调酒 调整 调教 调理 调节 调料 调味 调解 调皮 空调 烹调 调高 调低 调试 调养
教jiao4 教练 教学 教育 教室 教授 教师 教材 教程 教堂 助教 请教 宗教 佛教 调教 教官 教导 教训 基督教 天主教 道教
得dei3 得去 得要 得走 得等 得先 得看 得问 得换 得提前 得交 得付 得办 得赶紧 得把 得找 就得 还得 都得 总得 得有 得多少钱 得用 得带 得在 得排队 得预约 得预订 得登记 得做 得住院 得打 得休息 得加 得买 得补 得重新 得转 得坐 得让 得注意 得小心 得给 得跟 得到前台 我得 你得 您得 他得 咱得 们得 可得 恐怕得 必须得
得de5 觉得 记得 值得 懂得 免得 显得 省得 晓得 认得 舍得 来得及 吃得惯 听得懂 看得见 看得到 赶得上 吃得消 走得到 买得到 用得上 长得 跑得 睡得 吃得 玩得 做得 说得 过得 住得 恢复得
得de2 得到 获得 取得 得奖 得分 难得 不得不 得意 得知 得主 得病 得了第 得了感冒 得过
着zhao2 着急 着火 睡着 找着 着凉 着迷 睡不着 找不着 够不着 点着
着zhuo2 着陆 着装 着重 着手 着色 附着 穿着打扮
了liao3 了解 受不了 免不了 了不起 大不了 受得了 吃得了 去得了 来得了 走得了 用得了 为了解 了断 忘不了 少不了 除了解
为wei2 作为 成为 以为 认为 行为 分为 为主 为止 为期 为准 视为 称为 改为 为难 最为 较为 变为 为例
卡qia3 发卡 卡住 卡壳 关卡
便pian2 便宜 占便宜 便便宜宜
量liang2 量体温 量一下 量血压 量尺寸 量一量 测量 丈量 量身高 量体重 量体尺 衡量 量个 体尺测量
倒dao3 摔倒 倒闭 倒地 跌倒 倒霉 晕倒 绊倒 滑倒 打倒 病倒 倒班 倒塌 推倒 倒下 倒地铁
干gan4 干什么 干吗 干嘛 干活 树干 主干道 干部 能干 骨干 干线 干劲 是干什么的
数shu3 数一下 数一数 数数 倒数 您数 数不清 屈指可数
应ying4 反应 对应 供应 适应 应急 应付 答应 应用 效应 响应 回应 应激 适应期 应对 应邀 应聘
答da1 答应 答理
发fa4 头发 理发 发型 发廊 美发 洗发水 洗发露 染发 发夹 发卡 护发素 烫发 剪发 吹头发 白发 长发 短发 毛发 被毛发亮
中zhong4 中暑 中毒 中奖 看中 中标 中风 食物中毒 命中 选中 相中 中签
相xiang4 照相 相机 相片 照相机 真相 相声 证件相 长相 相貌 首相 看相 相马 照相馆
片pian1 相片 照片子 片子 拍片子 唱片儿
好hao4 爱好 好奇 好客 喜好 好学 爱好者
少shao4 青少年 少年 少女 少爷 少儿 少林寺 少妇
大dai4 大夫
差chai1 出差 差旅 差旅费 差事 开小差
差cha1 差别 误差 偏差 差价 温差 时差 差距 差额 差错 差异 落差 补差价 相差 逆差 顺差 高低差
难nan4 灾难 遇难 难民 患难 落难
觉jiao4 睡觉 午觉 睡一觉 睡懒觉 睡个好觉 好觉 睡个觉 一觉
乐yue4 音乐 乐器 乐队 乐团 音乐会 乐曲 民乐
系ji4 系安全带 系好 系上 系鞋带 系紧 系带子
称chen4 对称 相称 匀称 称职 称心
弹tan2 弹性 弹簧 弹力 反弹 弹琴 弹跳 弹窗
降xiang2 投降
分fen4 部分 成分 过分 充分 水分 糖分 盐分 分量 身分 养分 大部分 一部分 缘分 福分
切qie4 一切 亲切 密切 切实 急切
转zhuan4 转一圈 转圈 转悠 转盘 转速 转转 转一转 自转 公转 旋转餐厅 转笼 转圈跑 转杆 转晕
参shen1 人参 海参 高丽参 红参 西洋参 党参 参鸡汤
率shuai4 率领 率先 坦率 轻率 草率 直率 表率
薄bo2 薄弱 厚薄 单薄 稀薄
薄bo4 薄荷
塞se4 堵塞 栓塞 阻塞 梗塞 鼻塞
塞sai4 塞外 要塞 边塞
落la4 落在车上 落在房间 落在出租车 落在店里 落车上了 落东西 落在飞机 落在酒店 落在家
吐tu4 呕吐 想吐 吐了 上吐下泻 要吐 吐血 又吐又拉 恶心想吐 吐过 吐出来 孕吐 吐得
咽yan1 咽喉 咽炎 鼻咽 咽部
血xie3 流血 出血 抽血 流了血 流点血 血淋淋 流鼻血 鼻血 吐血
仔zi3 仔细
散san3 散装 松散 散客 散文 散座 散称 散养 散粉
朝chao2 朝阳 朝阳区 朝阳门 朝阳公园 朝鲜 朝鲜族 朝天门 唐朝 清朝 明朝 王朝 朝代
朝zhao1 朝气 朝夕
厦xia4 厦门 厦大
番pan1 番禺
重chong2 重庆火锅 重庆市
济ji3 济南 济宁 济济一堂
丽li2 丽水
泊po1 湖泊 梁山泊 罗布泊
尽jin3 尽量 尽快 尽管 尽早 尽可能 尽先
扎zha1 扎针 扎啤 扎带 驻扎 扎实 扎根 扎一针 扎手 扎了
扎zha2 挣扎 马扎
模mu2 模样 模具 模子 模板 一模一样 装模作样
晕yun4 晕车 晕船 晕机 晕针 晕血 日晕 晕车药 眩晕
背bei1 背包 双肩背包 背负 背着 背带 背孩子
卷juan4 试卷 考卷 答卷 画卷 上卷 案卷
铺pu1 铺床 铺垫料 铺地 铺设 铺路 铺满 铺平 铺沙 铺垫 铺木屑 铺稻草 铺盖 铺上
盛cheng2 盛饭 盛汤 盛满 盛一碗 盛点
圈juan4 马圈 羊圈 圈舍 猪圈 牛圈 出圈
累lei3 累计 积累 累积 累加 连累 日积月累
曲qu1 弯曲 曲线 扭曲 曲折 屈曲 曲奇 大曲 曲阜 曲江
曲qu3 歌曲 乐曲 作曲 曲子 戏曲 曲目
会kuai4 会计 财会 会计师
觉jue2 感觉 觉得 发觉 视觉 听觉 味觉 直觉 知觉
给ji3 供给 补给 给予 自给自足 给付 给养 配给
供gong4 供奉 上供 供品 口供 供佛 供桌
处chu3 处理 处方 处罚 处于 处分 相处 处境 处置 处方药 处女 和睦相处
省xing3 反省 不省人事
缝feng2 缝合 缝针 缝纫 裁缝 缝几针 缝了 缝线 缝补 要缝 缝衣服 缝制
划hua2 划船 划算 划伤 划破 划了 划拳 划水 划痕 划开
削xue1 剥削 削减 削弱
削xiao1 削皮 削蹄 刀削面 削苹果 切削
校jiao4 校对 校正 校准
冠guan4 冠军 夺冠 三冠 三冠王 冠名 三冠马
更geng1 更换 更新 更改 变更 更正 更衣 更衣室 更年期 更名
角jue2 主角 角色 配角 角逐
强qiang3 勉强 强迫 强求
将jiang4 大将 将领 麻将 将士 主将 名将
斗dou3 漏斗 烟斗 北斗 料斗 一斗
结jie1 结实 结巴 结果子
禁jin1 不禁 禁不住 禁得住 禁用不住
监jian4 太监 国子监
角jiao3 五角 一角 两角 八角 角落 角膜 三角 转角 豆角
仇qiu2 仇英
尾yi3 马尾巴 尾巴儿
蒙meng3 蒙古 内蒙古 蒙古包 蒙古马 蒙古族
蒙meng1 蒙人 蒙骗 蒙蒙亮
夹jia2 夹克
夹ga1 夹肢窝
闷men1 闷热 闷气 闷得慌
轧ya4 轧花
磨mo4 磨坊 石磨 磨盘 推磨
藏zang4 西藏 藏族 青藏 藏獒 藏药 宝藏
血xue4 血压 血液 血统 血型 验血 血管 血糖 贫血 高血压 血常规 血检 采血 血样 血缘 混血 半血 纯血 温血 热血
炸zha4 爆炸 炸弹 炸药
粘nian2 粘液 粘膜 粘稠
和huo5 暖和 软和
和huo4 搅和 和稀泥
壳qiao4 地壳 甲壳
尺chi3 尺寸 尺码
折she2 折本
舍she3 舍不得 舍得 取舍
载zai3 下载 记载 刊载 转载 上传下载 登载 一年半载
作zuo1 作坊
拗niu4 执拗
蹄ti2 蹄子
堡pu4 十里堡
什shi2 什刹海 喀什 克什米尔
刹cha4 刹那 什刹海 古刹
栅shi5 大栅栏
栏lan4 大栅栏
柏bo2 柏林
吧ba1 酒吧 网吧 吧台 贴吧 水吧 氧吧
啦la1 啦啦队
喝he4 喝彩
笼long3 笼罩 笼头套
笼long2 笼头 小笼包 蒸笼 灯笼 马笼头 笼子
呢ni2 呢子 毛呢
期qi1 预产期
绿lv4 绿茶 绿色
露lou4 露馅 露面 露脸
泡pao1 眼泡 泡桐
要yao1 要求
涨zhang4 头昏脑涨 涨红
挑tiao3 挑战 挑衅 挑逗
钻zuan4 钻石 钻头 电钻 钻戒
弄long4 弄堂 里弄
华hua4 华山
单shan4 单县 单于
没mo4 没收 淹没 沉没
奔ben4 投奔 奔向
卒cu4 卒中
溜liu4 一溜小跑
涨zhang4 泡涨
燕yan1 燕京 燕山 燕郊 燕莎
兴xing4 高兴 兴趣 尽兴 兴致 扫兴 高高兴兴 助兴 感兴趣 有兴趣
俩liang3 伎俩
色shai3 掉色 落色
熟shou2 熟了
哗hua2 喧哗
宁ning4 宁可 宁愿
鲜xian3 朝鲜 朝鲜族 鲜有
答da2 回答 答案 问答
结jie2 结账 结婚 结束 结果 结构 结算 团结 总结
应ying1 应该 应当 应有 理应
数shu4 数字 数量 倍数 次数 天数 号数 数码 数据 多数 少数 人数 参数 岁数 指数 分数 度数
量liang4 数量 质量 分量 重量 容量 力量 产量 大量 量大 流量 限量 适量 运动量 奶量 酒量 尽量 采食量
提di1 提防
肚du4 肚子 一肚子 拉肚子 闹肚子
发fa1 回头发 头发给
的di4 目的 目的地 目的是
长zhang3 体重长
识shi5 认识
'''
# 뒤 글자를 가볍게 읽는 낱말
SOFT = ('朋友 东西 地方 头发 明白 漂亮 谢谢 先生 小姐 认识 知道 休息 舒服 告诉 师傅 大夫 客气 麻烦 时候 事情 便宜 聪明 窗户 衣服 眼睛 耳朵 爸爸 妈妈 哥哥 姐姐 弟弟 妹妹 爷爷 奶奶 叔叔 伯伯 舅舅 姑姑 婆婆 公公 太太 葡萄 豆腐 馒头 石头 木头 骨头 舌头 罐头 枕头 前头 里头 外头 后头 上头 码头 笼头 '
  '客人 丈夫 生意 关系 消息 清楚 干净 厉害 热闹 暖和 凉快 结实 打算 打听 商量 收拾 胳膊 钥匙 护士 学生 行李 力气 牲口 脑袋 喜欢 意思 部分 太阳 月亮 云彩 味道 价钱 合同 工夫 功夫 故事 名字 毛病 困难 粮食 点心 烧饼 核桃 石榴 萝卜 扫帚 笤帚 抽屉 玻璃 灯笼 收成 庄稼 看看 听听 说说 试试 尝尝 等等 问问 想想 走走 坐坐 聊聊 找找 用用 摸摸 '
  '里边 外边 上边 下边 左边 右边 前边 后边 旁边 这边 那边 哪边 早上 晚上 里面 外面 上面 下面 前面 后面 对面儿 车上 路上 身上 手上 桌上 地上 床上 楼上 楼下 屋里 家里 这里 那里 哪里 心里 夜里 手里 嘴里 包里 房间里 店里 车里 队伍 动静 糊涂 马虎 迷糊 大方 老实 规矩 讲究 委屈 新鲜 相声 秀才 秧歌 阔气 福气 运气 脾气 和气 神气 小气 香气儿 '
  '一个 两个 几个 这个 那个 哪个 整个 每个 多少 我们 你们 他们 她们 它们 咱们 人们 师傅们 什么 怎么 这么 那么 多么 要么 为什么 觉得 记得 值得 除了 为了 好了 对了 算了 行了 得了 罢了 极了 眉毛 眼泪儿 指甲 嘴巴 下巴 尾巴 哑巴 结巴 锅巴 尾巴骨 膏药 疙瘩 哆嗦 咳嗽 打发 打量 应付 答应 答理 张罗 招呼 折腾 照应 琢磨 嘱咐 吩咐 告诉').split()
AUTO_TOP = 26000      # jieba 의 빈도 차례로 이만큼에서 고른다


def one(c):
    p = ONE.get(c) or lazy_pinyin(c, style=Style.TONE3, neutral_tone_with_five=True)[0]
    return p.replace('ü', 'v')


def hand():
    out = {}
    for l in HAND.strip().split('\n'):
        k, *ws = l.split()
        c, p = k[0], k[1:]
        for w in ws:
            if c not in w: raise SystemExit(f'{l[:20]}… {w} 에 {c} 가 없음')
            out.setdefault(w, {})[c] = p
    return out


def auto(skip):
    import jieba
    rows = []
    for l in open(os.path.join(os.path.dirname(jieba.__file__), 'dict.txt'), encoding='utf8'):
        w, f, *_ = l.split(' ')
        if 2 <= len(w) <= 4 and re.fullmatch('[\u4e00-\u9fff]+', w): rows.append((int(f), w))
    rows.sort(reverse=True)
    out = {}
    for _, w in rows[:AUTO_TOP]:
        if w not in PHRASES_DICT or any(h in w for h in skip): continue
        p = lazy_pinyin(w, style=Style.TONE3, neutral_tone_with_five=True)
        for c, x in zip(w, p):
            x = x.replace('ü', 'v')
            if c in '一不儿子得着的地了朝' or x == one(c) or x[:-1] == one(c)[:-1] and '5' in x[-1] + one(c)[-1]: continue
            out.setdefault(w, {})[c] = x
    return out


def build():
    chars = set()
    for a in range(0xB0, 0xF8):
        for b in range(0xA1, 0xFF):
            try: chars.add(bytes([a, b]).decode('gb2312'))
            except UnicodeDecodeError: pass
    chars |= set('骒鬐跗腱疝槌缰跛骟阉厩咯嘞欸囍啰粿煲馄饨饸饹螺蛳馕')
    by = {}
    for c in sorted(chars): by.setdefault(one(c), []).append(c)
    H = hand(); A = auto(set(H))
    alt = {}
    for w, m in list(H.items()) + list(A.items()):
        for c, p in m.items(): alt.setdefault(c + p, []).append(w)
    lines = ['// ───────────────────────── 한자의 소리 표(tools/pinyin.py 가 만든다. 손으로 고치지 말 것) ─────────────────────────',
             '// 글자마다의 여느 소리는 pypinyin(MIT), 자주 쓰는 낱말은 jieba(MIT)의 빈도표에서. 5 는 가벼운 소리, v 는 ü',
             f'// HAN_PY 소리마다 글자들({len(chars)}자) · HAN_ALT 낱말 안에서 소리가 달라지는 글자(글자+소리 낱말들) · HAN_SOFT 뒤 글자를 가볍게 읽는 낱말',
             "const HAN_PY = '" + ' '.join(k + ''.join(v) for k, v in sorted(by.items())) + "';",
             "const HAN_ALT = '" + '|'.join(k + ' ' + ' '.join(v) for k, v in alt.items()) + "';",
             "const HAN_SOFT = '" + ' '.join(dict.fromkeys(SOFT)) + "';", '']
    f = os.path.join(ROOT, 'src', 'core', '03-han.js')
    open(f, 'w', encoding='utf8').write('\n'.join(lines))
    print(f, os.path.getsize(f) // 1024, 'KB, 글자', len(chars), '낱말', len(H), '+', len(A))


def check(path):
    import jieba
    for w in list(hand()): jieba.add_word(w)
    n = bad = 0
    ok = set()
    keep = os.path.join(ROOT, 'tools', 'pinyin-ok.txt')
    if os.path.exists(keep): ok = {l.strip() for l in open(keep, encoding='utf8') if l.strip() and l[0] != '#'}
    seen = set()
    for l in open(path, encoding='utf8'):
        zh, py = l.rstrip('\n').split('|')
        mine = py.split()
        segs = [w for w in jieba.cut(zh)]
        theirs = [(c, p) for w in segs for c, p in zip(w, lazy_pinyin(w, style=Style.TONE3, neutral_tone_with_five=True)) if re.fullmatch('[\u4e00-\u9fff]', c)] if all(True for _ in segs) else []
        n += 1
        if len(theirs) != len(mine): print('길이가 다름', zh, mine); continue
        for i, ((c, t), m) in enumerate(zip(theirs, mine)):
            t = t.replace('ü', 'v')
            if t == m or c in '一不' or t[:-1] == m[:-1] and '5' in (t[-1], m[-1]) or c == '儿': continue
            w = ''.join(x for x, _ in theirs[max(0, i - 2):i + 3])
            key = f'{c} {m} {t} {w}'
            if key in ok or f'{c} {m}' in ok or key in seen: continue
            seen.add(key); bad += 1
            print(key, '←', zh)
    print(n, '문장, 다른 곳', bad)


if len(sys.argv) > 2 and sys.argv[1] == '--check': check(sys.argv[2])
else: build()
