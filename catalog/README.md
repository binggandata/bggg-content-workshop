# awesome 内容创作 skill

给内容创作者用的 Agent Skill 精选目录：选题、素材、写作、改稿、去 AI 味、标题、审核、排版、配图、发布、复盘，一共 338 个仓库。

## 先看这里

- **只放链接和元数据。** 这里不复制任何第三方 skill 的代码或文字，一句话介绍和要点都是我们根据各仓库公开的 README、SKILL.md 自己写的，以原仓库为准。
- **按需安装。** 在写作工作台里打开「设置 → 技能库」，可以从这份目录挑着装，装好后也在那里检查更新和卸载。工作台会用每条的 `namePatterns` 认出你本机已经装了哪个仓库的 skill。
- **数据时间。** 星数、最近提交和许可证是 2026-12-04 从 GitHub 取的，之后会变。
- **用前自己看清协议。** 下面的许可证分类只是方便筛选，不是法律意见。商用、二次分发、改了再发布之前，请打开每个仓库的 LICENSE 原文确认。

### 许可证分类

| 分类 | 含义 |
|---|---|
| `permissive` | 可自由使用（MIT / Apache / BSD 等） |
| `copyleft` | Copyleft（GPL / AGPL，改了要开源） |
| `noncommercial` | 仅非商业 |
| `custom` | 自定义条款，用前看清楚 |
| `none` | 没写许可证，默认保留版权 |

表里「协议」一栏写许可证名，非宽松协议在括号里注明类别；「未声明」表示仓库里没有 LICENSE 文件，默认保留全部版权，要复用得先联系作者。

### 风险标记

| 标记 | 含义 |
|---|---|
| 真人蒸馏（`persona-real-person`） | 蒸馏在世真人的言论、作品或风格，涉及姓名权、肖像权和著作权 |
| 自动发布（`auto-publish`） | 靠浏览器自动化或 Cookie 自动发布，平台可能判定为托管运营，有封号风险 |
| 刷检测分（`detector-score`） | 以降低某个 AI 检测器的分数为目标，检测器一升级就失效 |
| 星数存疑（`unverified-stars`） | 星数和仓库体量、活跃度对不上，未核实 |
| 带推广（`promo`） | README 带引流、赞助或付费推广 |
| 版权素材（`copyright-source`） | 基于版权书籍、付费课程或他人全文 |

有标记不等于不能用，只是提醒你用之前想清楚。明确以规避论文或 AIGC 检测为目的的仓库没有收录；拿检测器分数当效果指标的，标了「刷检测分」。

## 推荐

从调研里挑出的 28 个，按星数排序。

| 仓库 | ★ | 推荐用途 | 一句话 | 协议 | 风险 |
|---|---|---|---|---|---|
| [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 64,239 | X 算法参考 | 50 多个英文营销 skill，覆盖文案、改稿、社媒、邮件和 SEO | MIT |  |
| [alchaincyf/nuwa-skill](https://github.com/alchaincyf/nuwa-skill) | 39,694 | 人物蒸馏生成器 | 女娲：调研一个人的著作和言论，生成可安装的思维方式 skill | MIT | 真人蒸馏 |
| [anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins) | 37,593 | 品牌语气档案 | Anthropic 官方知识工作插件库，含品牌语气档案和营销报表 | Apache-2.0 |  |
| [op7418/Humanizer-zh](https://github.com/op7418/Humanizer-zh) | 24,336 | 中文去 AI 味常用 | 中文去 AI 味：删空话套话和模板句，保留事实与作者口气 | MIT |  |
| [KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills) | 22,787 | 公众号长文范本 | 卡兹克日常用的 skill 集，含公众号长文写法 khazix-writer | MIT |  |
| [larashero3-dotcom/lieflat-less-ai-tone](https://github.com/larashero3-dotcom/lieflat-less-ai-tone) | 9,585 | 去 AI 味首选 | 基于 520 万字人机语料统计的中文去 AI 味，先出报告再按规则最小改动 | CC-BY-NC-4.0（非商业） |  |
| [XBuilderLAB/cheat-on-content](https://github.com/XBuilderLAB/cheat-on-content) | 7,677 | 发前预测复盘 | 把每条内容当预测实验：发前打分、盲猜数据、发后回填校准 | MIT |  |
| [ZJU-REAL/Easel](https://github.com/ZJU-REAL/Easel) | 5,102 | 一鱼多吃、选题打分、数据复盘 | 开源社媒内容 Agent：选题评估、热搜、小红书、一鱼多吃和复盘 | Apache-2.0 |  |
| [KKKKhazix/human-writing](https://github.com/KKKKhazix/human-writing) | 4,852 | 活人感写作 | 活人感写作：先确认手里有料，再像一个具体的人把话说出来 | MIT |  |
| [imraywang/wewrite](https://github.com/imraywang/wewrite) | 3,797 | 新号人设 | 公众号全流程：选题、写作、审稿、排版到草稿箱，越用越像你 | MIT |  |
| [larashero3-dotcom/writing-dna-skill](https://github.com/larashero3-dotcom/writing-dna-skill) | 3,406 | 账号风格蒸馏 | 写作蒸馏器：从 20 篇以上文章提炼语言、结构、选题和排版的写作 DNA | PolyForm-Noncommercial-1.0.0（非商业） |  |
| [aaron-he-zhu/aaron-marketing-skills](https://github.com/aaron-he-zhu/aaron-marketing-skills) | 3,230 | 短视频分镜 | 120 个营销 skill，含短视频逐秒分镜和 X、小红书双版本创意 | Apache-2.0 |  |
| [MrGeDiao/shuorenhua](https://github.com/MrGeDiao/shuorenhua) | 2,915 | 终稿保守改写 | 说人话：保守的中文终稿改写，只删套话和绕弯，不动事实和口气 | MIT |  |
| [alchaincyf/huashu-skills](https://github.com/alchaincyf/huashu-skills) | 2,386 | 带货口播合规 | 花叔的内容 skill 集：选题、调研、改稿、校对、抖音脚本、长文转推 | MIT |  |
| [SpaceZephyr/creator-buddy](https://github.com/SpaceZephyr/creator-buddy) | 2,027 | 标题生成 | 33 个创作者 skill：多平台搜索、账号诊断、数据复盘、标题和封面 | 未声明 |  |
| [xiaohuailabs/xiaohu-wechat-format](https://github.com/xiaohuailabs/xiaohu-wechat-format) | 707 | 排版组件最全 | 公众号发布管线：85 套主题排版、可选封面、推草稿箱 | 未声明 |  |
| [YuchuanTian/AIGC_text_detector](https://github.com/YuchuanTian/AIGC_text_detector) | 486 | 本地 AI 检测 | ICLR 2024 的中英文 AIGC 检测模型，v3 面向新一代大模型 | Apache-2.0 |  |
| [caol64/wenyan-cli](https://github.com/caol64/wenyan-cli) | 269 | 公众号排版 | 文颜 CLI：Markdown 排版并上传公众号草稿箱，附三个官方 skill | Apache-2.0 |  |
| [AzenYes/leaderai-media-toolkit](https://github.com/AzenYes/leaderai-media-toolkit) | 258 | 口播脚本 | 口播工具包：一句话想法到逐字稿，再到粗剪和讲解动画 | MIT |  |
| [sergebulaev/x-skills](https://github.com/sergebulaev/x-skills) | 205 | 长文改推文 | X 营销 skill：规划、起草、审查线程，反推爆款 hook，长文改推 | MIT |  |
| [jianshuo/claude-skills](https://github.com/jianshuo/claude-skills) | 148 | 风格一致性、长文转推文 | 王建硕的 45 个日常 skill，含文风蒸馏、文章转推文和公众号发布 | MIT |  |
| [xyaz1313/xyskill](https://github.com/xyaz1313/xyskill) | 141 | 私域运营诊断 | 面向老板的 51 个商业 skill：直播脚本、投流、私域运营诊断 | CC-BY-NC-4.0（非商业） |  |
| [lovstudio/skills](https://github.com/lovstudio/skills) | 72 | 事实核查 | Lovstudio 的 skill 索引，含纯指令的中文事实核查 skill | MIT |  |
| [zjp1997720/wechat-styler](https://github.com/zjp1997720/wechat-styler) | 25 | 公众号排版 | Markdown 转公众号内联 HTML，YAML 主题方便一个账号配一套 | MIT | 自动发布 |
| [captain-nook/nook_skills](https://github.com/captain-nook/nook_skills) | 22 | 标题（不编数字） | Nook 的 22 个 skill，含中文标题生成打分、封面和图文渲染 | MIT |  |
| [fuyi-git/xiaoyu-chinese-ai-detect](https://github.com/fuyi-git/xiaoyu-chinese-ai-detect) | 3 | AI 检测首选 | 晓语：本地 CPU 跑的中文 AI 文本检测，按 500 字窗口滑动打分 | Apache-2.0 |  |
| [byteee-com/zhuque-ai-detect-skill](https://github.com/byteee-com/zhuque-ai-detect-skill) | 1 | 朱雀检测接入 | 调用腾讯朱雀官方接口检测文本和图片，隐私设计较规范 | MIT |  |
| [ianx52/human-touch](https://github.com/ianx52/human-touch) | 0 | 改稿护栏 | 人味写作：改稿时只做减法，保住文字背后那个具体的人 | MIT |  |

## 分类目录

[选题](#cat-t)（7） · [想法/素材](#cat-i)（18） · [大纲/结构](#cat-o)（0） · [写作/成稿](#cat-w)（19） · [改稿/编辑/评分](#cat-e)（7） · [去 AI 味](#cat-h)（50） · [开头/钩子](#cat-k)（6） · [标题/封面文案](#cat-b)（12） · [审核/事实核查/合规](#cat-a)（15） · [活人感](#cat-p)（7） · [风格与人设蒸馏](#cat-s)（55） · [公众号排版](#cat-l)（27） · [X/推特](#cat-x)（10） · [口播/短视频脚本](#cat-v)（22） · [配图/封面图](#cat-m)（14） · [一稿多发](#cat-r)（6） · [发布](#cat-u)（4） · [数据复盘](#cat-d)（6） · [端到端流水线](#cat-f)（32） · [合集/索引](#cat-c)（13） · [AI 生成检测](#cat-g)（8）

<a id="cat-t"></a>

## 选题

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [mvanhorn/last30days-skill](https://github.com/mvanhorn/last30days-skill) | 80,341 | 汇总某话题近 30 天在 Reddit、X、YouTube 等处的讨论，出简报 | MIT |  |
| [cclank/news-aggregator-skill](https://github.com/cclank/news-aggregator-skill) | 1,332 | 聚合 40 多个科技、金融、AI 信源的新闻，供选题参考 | 未声明 |  |
| [BigPengSays/bigpeng-hot-gzh](https://github.com/BigPengSays/bigpeng-hot-gzh) | 293 | 只管公众号选题和标题：从 AI 公号爆款拆出标题公式和选题模板 | MIT |  |
| [adsorgcn/WorkBuddy](https://github.com/adsorgcn/WorkBuddy) | 148 | WorkBuddy 的公众号专家链：找题、写稿、推草稿箱、回评论 | MIT |  |
| [IanShaw027/wemp-operator](https://github.com/IanShaw027/wemp-operator) | 114 | 公众号自动化运营：采热点、出数据周报、查回评论、生成文章 | MIT | 自动发布 |
| [guzhezao/xhs-trend-radar](https://github.com/guzhezao/xhs-trend-radar) | 88 | 抓小红书高赞笔记逐条核对后，生成可视化 HTML 选题报告 | MIT |  |
| [waynefu2020/competitor-kol-radar](https://github.com/waynefu2020/competitor-kol-radar) | 17 | 抓竞品近几个月在海外平台的红人投放并拆解打法 | MIT |  |

另见：[eze-is/web-access](https://github.com/eze-is/web-access)、[XBuilderLAB/cheat-on-content](https://github.com/XBuilderLAB/cheat-on-content)、[ZJU-REAL/Easel](https://github.com/ZJU-REAL/Easel)、[alchaincyf/huashu-skills](https://github.com/alchaincyf/huashu-skills)、[Pluviobyte/rnskill](https://github.com/Pluviobyte/rnskill)、[mengke-wang/xiaohongshu-ai-workbench](https://github.com/mengke-wang/xiaohongshu-ai-workbench)、[redfox-data/redfox-community](https://github.com/redfox-data/redfox-community)、[JuneYaooo/social-account-doctor](https://github.com/JuneYaooo/social-account-doctor)、[kangarooking/x-skills](https://github.com/kangarooking/x-skills)、[hemoouren/X-to-Obsidian-SKill](https://github.com/hemoouren/X-to-Obsidian-SKill)、[mingzhizhiren/teeho](https://github.com/mingzhizhiren/teeho)、[Joel-Z-code/aihot-video-copy-skill](https://github.com/Joel-Z-code/aihot-video-copy-skill)、[hanzhcn/laohan-skills](https://github.com/hanzhcn/laohan-skills)

<a id="cat-i"></a>

## 想法/素材

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [qiye45/wechatDownload](https://github.com/qiye45/wechatDownload) | 10,194 | 公众号文章批量下载，连历史消息、评论和合集一起存成多种格式 | 未声明 |  |
| [eze-is/web-access](https://github.com/eze-is/web-access) | 9,511 | 给本机 Agent 装上联网能力：搜索、抓取、登录后操作网页 | 未声明 |  |
| [lijigang/ljg-skills](https://github.com/lijigang/ljg-skills) | 7,854 | 李继刚的 26 个思考类 skill，用来精读、拆观点、找盲区 | MIT |  |
| [chubbyguan/chubbyskills](https://github.com/chubbyguan/chubbyskills) | 1,363 | 把视频、播客、文章采集转写成可回查来源的 Markdown 素材库 | MIT |  |
| [jackwener/wechat-article-to-markdown](https://github.com/jackwener/wechat-article-to-markdown) | 1,102 | 抓取公众号文章并转成 Markdown 的命令行工具 | 未声明 |  |
| [coreyhaines31/makerskills](https://github.com/coreyhaines31/makerskills) | 970 | 个人运营者的 26 个 skill：决策、调研、第二大脑、内容轮换 | MIT |  |
| [JimLiu/Illustrated-Agent-Skills](https://github.com/JimLiu/Illustrated-Agent-Skills) | 757 | 《图解 Skill》配套示例，含访谈转素材包和对抗式润色 | 未声明 |  |
| [imlewc/video-to-subtitle-summary-skill](https://github.com/imlewc/video-to-subtitle-summary-skill) | 280 | 短视频链接转字幕和 AI 总结，背后是第三方服务 | MIT | 带推广 |
| [lucky-Luor/bilibili-douyin-notes](https://github.com/lucky-Luor/bilibili-douyin-notes) | 221 | 把 B 站、抖音、YouTube、小红书视频整理成带截图的笔记 | MIT |  |
| [llm-xiaoye/cc-connect-obsidian-knowledge-import](https://github.com/llm-xiaoye/cc-connect-obsidian-knowledge-import) | 155 | 把网页和公众号文章抓取、查重后按主题收进 Obsidian | MIT |  |
| [freestylefly/wechat-article-extractor-skill](https://github.com/freestylefly/wechat-article-extractor-skill) | 145 | 从公众号文章链接提取标题、作者、正文和封面等信息 | 未声明 |  |
| [lijigang/ljg-skill-xray-article](https://github.com/lijigang/ljg-skill-xray-article) | 130 | 文章 X 光：按个人认知参照系透视文章的真问题 | MIT |  |
| [hemoouren/X-to-Obsidian-SKill](https://github.com/hemoouren/X-to-Obsidian-SKill) | 101 | 批量筛选高浏览量推文并剪藏进 Obsidian，做对标研究 | 未声明 |  |
| [Jackychen-12/wechat-digest-skill](https://github.com/Jackychen-12/wechat-digest-skill) | 83 | 用公众号后台 Cookie 拉取指定公众号全文，攒成本地库做分析 | MIT |  |
| [bi-boo/claude-model-fingerprint](https://github.com/bi-boo/claude-model-fingerprint) | 81 | 个人 skill 合集：长文结构优化、多视角追问造素材等 | MIT |  |
| [wshuyi/zettel-builder](https://github.com/wshuyi/zettel-builder) | 75 | 王树义的卡片笔记系统：素材自动成卡连边，攒够了提示成文 | MIT |  |
| [Librarier-f/video-to-article-skill](https://github.com/Librarier-f/video-to-article-skill) | 48 | 粘贴 YouTube 或 B 站链接，把字幕或转写整理成排版完整的文章 | MIT |  |
| [renzheng0415/zenskill-gzh-archive](https://github.com/renzheng0415/zenskill-gzh-archive) | 13 | 把公众号历史文章归档成本地 Markdown 知识库 | MIT |  |

另见：[kangarooking/cangjie-skill](https://github.com/kangarooking/cangjie-skill)、[zjp1997720/zhijian-skills](https://github.com/zjp1997720/zhijian-skills)、[EveryInc/compound-writing](https://github.com/EveryInc/compound-writing)、[Echo-Smith/LuminWrite-OSS](https://github.com/Echo-Smith/LuminWrite-OSS)、[M1r0er/moshen](https://github.com/M1r0er/moshen)、[hidaxia/pennyscribe-skills](https://github.com/hidaxia/pennyscribe-skills)、[Yeadon8888/content-engineering-framework](https://github.com/Yeadon8888/content-engineering-framework)

<a id="cat-o"></a>

## 大纲/结构

这一类暂时没有以它为主的仓库。

另见：[lijigang/ljg-skills](https://github.com/lijigang/ljg-skills)、[rc8s2242sr-cmd/writing-order](https://github.com/rc8s2242sr-cmd/writing-order)、[bi-boo/claude-model-fingerprint](https://github.com/bi-boo/claude-model-fingerprint)、[wshuyi/zettel-builder](https://github.com/wshuyi/zettel-builder)

<a id="cat-w"></a>

## 写作/成稿

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills) | 64,239 | 50 多个英文营销 skill，覆盖文案、改稿、社媒、邮件和 SEO | MIT |  |
| [KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills) | 22,787 | 卡兹克日常用的 skill 集，含公众号长文写法 khazix-writer | MIT |  |
| [sergebulaev/linkedin-skills](https://github.com/sergebulaev/linkedin-skills) | 6,392 | 12 个 LinkedIn 写帖、评论和内容计划 skill，按你的声音写 | MIT |  |
| [comeonzhj/Auto-Redbook-Skills](https://github.com/comeonzhj/Auto-Redbook-Skills) | 2,511 | 自动写小红书笔记、生成配图并发布 | 未声明 | 自动发布 |
| [nashsu/Viral_Writer_Skill](https://github.com/nashsu/Viral_Writer_Skill) | 861 | 按 11 个内容洞见维度，从主题直接出文章、备选标题和配图提示词 | 未声明 |  |
| [yan-labs/yan-skills](https://github.com/yan-labs/yan-skills) | 326 | 个人 skill 集，含一个写作 skill 和多项工程工具 | MIT |  |
| [xindoo/sumeru](https://github.com/xindoo/sumeru) | 251 | 须弥写作：网文小说全流程，世界观、章节、润色和拆书仿写 | MIT |  |
| [TanShilongMario/ArticleSkill](https://github.com/TanShilongMario/ArticleSkill) | 187 | 公众号爆款写作配置：学用户风格，按亲和、专业等人设调整 | MIT |  |
| [yfge/salt-story](https://github.com/yfge/salt-story) | 101 | 知乎盐选风格短篇故事写作，要求有反转 | 未声明 |  |
| [guzhezao/xhs-content-skill](https://github.com/guzhezao/xhs-content-skill) | 96 | 按小红书节奏写短图文：开头不铺垫，前三行留人 | 未声明 |  |
| [guzhezao/ai-content-skills](https://github.com/guzhezao/ai-content-skills) | 89 | 长文、小红书短图文和达人发现的内容 skill 合集 | 未声明 |  |
| [Neeeophytee/agent-stylebooks](https://github.com/Neeeophytee/agent-stylebooks) | 85 | 11 套现成编辑规范，让模型按既定 stylebook 起草或审计 | MIT |  |
| [cheyann4399/padwriter](https://github.com/cheyann4399/padwriter) | 83 | 节拍写作应用加小说写作 skill，内容较薄 | 未声明 |  |
| [Gracker/gracker-writing](https://github.com/Gracker/gracker-writing) | 54 | 按工程师口吻写、审、润色技术文章，可作个人风格 skill 模板 | MIT |  |
| [adongwanai/adong-skills](https://github.com/adongwanai/adong-skills) | 38 | 阿东的 11 个 skill，含小红书、X、公众号写作 | MIT |  |
| [VanGong1999/openwriting-skills](https://github.com/VanGong1999/openwriting-skills) | 13 | 168 个写作 skill，覆盖公文、体裁写作和商业内容 | MIT |  |
| [QingJ01/qingj-writer](https://github.com/QingJ01/qingj-writer) | 3 | 七种模式的多平台创作 skill，按作者风格写长文、问答和短内容 | Apache-2.0 |  |
| [Daniel123jia/wechat-article-generator-skills](https://github.com/Daniel123jia/wechat-article-generator-skills) | 2 | 把开源项目、论文、新闻写成公众号长文，重在作者判断而非翻译 | 未声明 |  |
| [j-ching/claw-skills](https://github.com/j-ching/claw-skills) | 1 | AI 科普公众号周素材计划和抖音科普图文脚本 | 未声明 |  |

另见：[ZJU-REAL/Easel](https://github.com/ZJU-REAL/Easel)、[KKKKhazix/human-writing](https://github.com/KKKKhazix/human-writing)、[xstongxue/best-skills](https://github.com/xstongxue/best-skills)、[ziguishian/xhs-visual-director-skill](https://github.com/ziguishian/xhs-visual-director-skill)、[aiworkskills/wechat-article-skills](https://github.com/aiworkskills/wechat-article-skills)、[imraywang/rayskills](https://github.com/imraywang/rayskills)、[fleurytian/awesome-claude-skills](https://github.com/fleurytian/awesome-claude-skills)、[liangdabiao/liurun-bookwriter-skills](https://github.com/liangdabiao/liurun-bookwriter-skills)、[ChenShuo2004/cs-skills](https://github.com/ChenShuo2004/cs-skills)、[gainubi/wechat-skills](https://github.com/gainubi/wechat-skills)、[adsorgcn/WorkBuddy](https://github.com/adsorgcn/WorkBuddy)、[liangjfblue/writer-dna](https://github.com/liangjfblue/writer-dna)、[kangarooking/viral-copywriting-skill](https://github.com/kangarooking/viral-copywriting-skill)、[yan9651688/yituo-hub-studio](https://github.com/yan9651688/yituo-hub-studio)、[coleschaffer/copywritingskills-rmbc](https://github.com/coleschaffer/copywritingskills-rmbc)、[criccomini/write-like-paul-graham](https://github.com/criccomini/write-like-paul-graham)、[kangarooking/copywriters-handbook-skill](https://github.com/kangarooking/copywriters-handbook-skill)、[yinayinalin-web/dankoe-writer-skill](https://github.com/yinayinalin-web/dankoe-writer-skill)、[raian-pollock/curated-newsletter-kit](https://github.com/raian-pollock/curated-newsletter-kit)

<a id="cat-e"></a>

## 改稿/编辑/评分

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [EveryInc/compound-writing](https://github.com/EveryInc/compound-writing) | 441 | 先诊断论点和结构再精修句子，另有访谈引出作者自己的观点 | 未声明 |  |
| [leter/zh-tech-writing](https://github.com/leter/zh-tech-writing) | 440 | 中文技术文档写作规范，基于阮一峰的规范并补了 AI 腔清单 | MIT |  |
| [oil-oil/oil-tone](https://github.com/oil-oil/oil-tone) | 285 | 中英文案的自然易读写作规范，覆盖文章、口播和产品介绍 | MIT |  |
| [huh7i5/AI-prompts-writing](https://github.com/huh7i5/AI-prompts-writing) | 164 | 判断写作阶段给建议，覆盖改稿、去 AI 味和查真文献，偏论文 | 未声明 |  |
| [M1r0er/moshen](https://github.com/M1r0er/moshen) | 112 | 本地优先的写作 Agent，把模型放在编辑位置，不替作者动笔 | MIT |  |
| [rc8s2242sr-cmd/writing-order](https://github.com/rc8s2242sr-cmd/writing-order) | 90 | 写作秩序：通用的文生文写作和改稿规程，单文件即装 | MIT |  |
| [analystacademy/claude-skills](https://github.com/analystacademy/claude-skills) | 45 | 12 个个人效率 skill，含用户口吻写邮件、压缩改写和事实核查 | MIT |  |

另见：[larashero3-dotcom/lieflat-less-ai-tone](https://github.com/larashero3-dotcom/lieflat-less-ai-tone)、[XBuilderLAB/cheat-on-content](https://github.com/XBuilderLAB/cheat-on-content)、[conorbronsdon/avoid-ai-writing](https://github.com/conorbronsdon/avoid-ai-writing)、[Nanako0129/sepia](https://github.com/Nanako0129/sepia)、[MrGeDiao/shuorenhua](https://github.com/MrGeDiao/shuorenhua)、[alchaincyf/huashu-skills](https://github.com/alchaincyf/huashu-skills)、[JimLiu/Illustrated-Agent-Skills](https://github.com/JimLiu/Illustrated-Agent-Skills)、[Anbeeld/WRITING.md](https://github.com/Anbeeld/WRITING.md)、[zxfsadly/chinese-writing-skills](https://github.com/zxfsadly/chinese-writing-skills)、[Agentchengfeng/writing-assistant-skill](https://github.com/Agentchengfeng/writing-assistant-skill)、[FeedHive/ai-slop-detector](https://github.com/FeedHive/ai-slop-detector)、[kangarooking/viral-copywriting-skill](https://github.com/kangarooking/viral-copywriting-skill)、[Neeeophytee/agent-stylebooks](https://github.com/Neeeophytee/agent-stylebooks)、[guzhezao/writer-skill](https://github.com/guzhezao/writer-skill)、[webkubor/writing-standard-skills](https://github.com/webkubor/writing-standard-skills)、[forjd/better-writing](https://github.com/forjd/better-writing)、[surendranb/writing-skills](https://github.com/surendranb/writing-skills)、[Gracker/gracker-writing](https://github.com/Gracker/gracker-writing)、[DavidLam-oss/wechat-writing-team](https://github.com/DavidLam-oss/wechat-writing-team)、[jianshuo/jianshuo-wechat-mp-publish](https://github.com/jianshuo/jianshuo-wechat-mp-publish)、[feichanggege/pderr-short-video-skill](https://github.com/feichanggege/pderr-short-video-skill)、[tangwenwen-md/chinese-de-ai-writing](https://github.com/tangwenwen-md/chinese-de-ai-writing)、[ianx52/human-touch](https://github.com/ianx52/human-touch)、[renyang-create/personalization-writing-skill](https://github.com/renyang-create/personalization-writing-skill)

<a id="cat-h"></a>

## 去 AI 味

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [blader/humanizer](https://github.com/blader/humanizer) | 76,788 | 英文去 AI 痕迹的元老 skill，按 Wikipedia 的 AI 写作特征逐条改 | MIT | 带推广 |
| [op7418/Humanizer-zh](https://github.com/op7418/Humanizer-zh) | 24,336 | 中文去 AI 味：删空话套话和模板句，保留事实与作者口气 | MIT |  |
| [hardikpandya/stop-slop](https://github.com/hardikpandya/stop-slop) | 19,421 | 一份英文禁用短语和句式结构清单，用来去掉文字里的 AI 腔 | MIT |  |
| [petergyang/no-ai-slop](https://github.com/petergyang/no-ai-slop) | 13,991 | 删掉 20 多种 AI 套路句式，同时保住个人用词、节奏和幽默 | MIT |  |
| [larashero3-dotcom/lieflat-less-ai-tone](https://github.com/larashero3-dotcom/lieflat-less-ai-tone) | 9,585 | 基于 520 万字人机语料统计的中文去 AI 味，先出报告再按规则最小改动 | CC-BY-NC-4.0（非商业） |  |
| [conorbronsdon/avoid-ai-writing](https://github.com/conorbronsdon/avoid-ai-writing) | 6,522 | 审计并改写英文里的 AI 写作模式，问题按三级严重度分 | MIT |  |
| [Nanako0129/sepia](https://github.com/Nanako0129/sepia) | 4,022 | 按场合分层去 AI 痕迹：小说先修叙事结构，技术文按文体配规则 | MIT |  |
| [lynote-ai/humanize-text](https://github.com/lynote-ai/humanize-text) | 3,470 | 把 AI 文本改成自然文风的 Python 管线，导向自家付费 API | MIT | 带推广 |
| [MrGeDiao/shuorenhua](https://github.com/MrGeDiao/shuorenhua) | 2,915 | 说人话：保守的中文终稿改写，只删套话和绕弯，不动事实和口气 | MIT |  |
| [sgaofen/humanizer-local-model](https://github.com/sgaofen/humanizer-local-model) | 1,255 | 12B 本地改写模型，把中英文 AI 草稿改得像人写，事实不增不减 | Apache-2.0 |  |
| [Raymondhou0917/speak-human-tw](https://github.com/Raymondhou0917/speak-human-tw) | 1,236 | 說人話繁体版：按 38 种 AI 味模式改写电子报和文章 | MIT |  |
| [Dodaios/ste80-humanizer](https://github.com/Dodaios/ste80-humanizer) | 1,223 | 用受控英语的思路改写约八成文本来去 AI 痕迹 | MIT | 带推广 |
| [hylarucoder/ai-flavor-remover](https://github.com/hylarucoder/ai-flavor-remover) | 1,217 | 中文 AI 文章润色提示词，以朱雀检测分数衡量效果 | 未声明 | 刷检测分、带推广 |
| [OUBIGFA/De-AI-Prompt-Enhancer-Writer-Booster-SKILL](https://github.com/OUBIGFA/De-AI-Prompt-Enhancer-Writer-Booster-SKILL) | 1,027 | 两个提示词：去中文 AI 味，以及按指定作者风格写和精修 | 未声明 |  |
| [LifelongLazyLearner/qu-ai-wei](https://github.com/LifelongLazyLearner/qu-ai-wei) | 817 | 中文去 AI 味：可重组句段和信息结构，但不替作者编观点和经历 | MIT |  |
| [chujianyun/skills](https://github.com/chujianyun/skills) | 763 | 悟鸣维护的 46 个 skill，偏工具和文档，含一个去 AI 味 | CC-BY-NC-SA-4.0（非商业） |  |
| [realrossmanngroup/no_ai_slop_writing_rules](https://github.com/realrossmanngroup/no_ai_slop_writing_rules) | 721 | Louis Rossmann 团队整理的反 AI 腔写作规则和正反例 | 未声明 |  |
| [harshaneel/humanize](https://github.com/harshaneel/humanize) | 663 | 两个与模型无关的 skill：一个改写去 AI 味，一个只检查 | MIT |  |
| [jalaalrd/anti-ai-slop-writing](https://github.com/jalaalrd/anti-ai-slop-writing) | 640 | 按可统计的 AI 写作特征清单改写，让输出更像人写 | 未声明 |  |
| [iKora128/stop-ai-slop-jp](https://github.com/iKora128/stop-ai-slop-jp) | 491 | stop-slop 日文版，去掉日文里的 AI 痕迹 | MIT |  |
| [seyedehsanhadi/sloptrim](https://github.com/seyedehsanhadi/sloptrim) | 441 | 本地 AI 写作模式检测器，保存文件时打分并要求修改 | Apache-2.0 |  |
| [Anbeeld/WRITING.md](https://github.com/Anbeeld/WRITING.md) | 394 | 一份按体裁区分的英文写作规则集，用于起草、修改和审计 | MIT |  |
| [devswha/patina](https://github.com/devswha/patina) | 394 | 韩英中日多语言的确定性模式匹配改写工具 | MIT |  |
| [JensHeitmann/humanizer-stack](https://github.com/JensHeitmann/humanizer-stack) | 390 | 两遍式去 AI 痕迹：先改结构，再改句子 | MIT |  |
| [lynote-ai/best-humanizer-handbook](https://github.com/lynote-ai/best-humanizer-handbook) | 360 | AI humanizer 实践手册，讲怎样让 AI 辅助写作更可信 | MIT | 带推广 |
| [Aboudjem/humanizer-skill](https://github.com/Aboudjem/humanizer-skill) | 337 | 检测 55 种 AI 写作模式，按 5 种语气档案改写，先解释再改 | MIT |  |
| [aashaexo/soundshuman](https://github.com/aashaexo/soundshuman) | 309 | 整合几家 humanizer：改写 skill、可执行规则包和 CI 审计工具 | MIT |  |
| [Hyacehila/humanizer-zh-next](https://github.com/Hyacehila/humanizer-zh-next) | 270 | 中文去 AI 味增强版：融合多个上游，商务、学术、基金分支按需加载 | MIT |  |
| [ai-zixun/humanizer-zh](https://github.com/ai-zixun/humanizer-zh) | 227 | 中文去 AI 味，处理博客、书稿、产品分析里的 AI 腔和翻译腔 | MIT |  |
| [Luyu2026/Skill-Bible](https://github.com/Luyu2026/Skill-Bible) | 223 | 约 400 个 SKILL.md 的大合集，含去模板腔和短视频脚本 | Apache-2.0 |  |
| [MohamedAbdallah-14/unslop](https://github.com/MohamedAbdallah-14/unslop) | 203 | 去掉讨好和陈词滥调等 AI 残留，其余不动，含 13 个子 skill | MIT |  |
| [manavmishra/ZeroSlop](https://github.com/manavmishra/ZeroSlop) | 185 | 免费的反 slop skill：把草稿改成自然文字并检查 AI 腔 | MIT |  |
| [nateherkai/human-speak](https://github.com/nateherkai/human-speak) | 156 | 编辑和起草时去掉可识别的 AI 模式，不抹平作者声音 | MIT |  |
| [phuryn/work-humanizer](https://github.com/phuryn/work-humanizer) | 145 | 面向工作文字的去 AI 腔：销售邮件、营销文案、客服回复 | MIT |  |
| [zxfsadly/chinese-writing-skills](https://github.com/zxfsadly/chinese-writing-skills) | 142 | 中文叙事写作去模板：解释重复、人物全知、对白断裂等 | 未声明 |  |
| [weijt606/anti-vibe-writing](https://github.com/weijt606/anti-vibe-writing) | 138 | 中英双语去 AI 味 skill | MIT |  |
| [brandonwise/humanizer](https://github.com/brandonwise/humanizer) | 133 | OpenClaw 版 humanizer，检测并去掉 AI 痕迹，附独立命令行 | MIT |  |
| [ehmo/slopkit](https://github.com/ehmo/slopkit) | 118 | 两个反 slop skill：清理要发布的文字，和 agent 对话里的 slop | MIT |  |
| [yanstd888/humanizer-lint](https://github.com/yanstd888/humanizer-lint) | 118 | 零依赖的本地文字与节奏 linter，标出生硬的 AI 句子 | MIT |  |
| [FeedHive/ai-slop-detector](https://github.com/FeedHive/ai-slop-detector) | 115 | 120 种 AI 文字模式规则库，每条附解释、坏例和改写 | MIT |  |
| [VincentOld/stop-slop-zh](https://github.com/VincentOld/stop-slop-zh) | 113 | stop-slop 中文版：清理套话、排比三件套、金句收尾等 | MIT |  |
| [LCY000/zh-tw-writing](https://github.com/LCY000/zh-tw-writing) | 104 | 台湾繁体正式文件的写作与排版规范，附检查脚本 | Apache-2.0 |  |
| [Wechat-ggGitHub/chinese-ai-humanizer](https://github.com/Wechat-ggGitHub/chinese-ai-humanizer) | 91 | 约 2KB 的极简中文 AI 腔清单 | CC-BY-4.0 |  |
| [mengke-wang/zh-humanizer-literary](https://github.com/mengke-wang/zh-humanizer-literary) | 90 | 中文去 AI 味加文采增强，保留事实和作者声音 | MIT |  |
| [taxueseek/plainspoken-writing](https://github.com/taxueseek/plainspoken-writing) | 79 | 白描：从 25 个维度标出像机器写的地方，改不改由你定 | MIT |  |
| [baibanbao/qu-ai-wei](https://github.com/baibanbao/qu-ai-wei) | 75 | 合并三家规则的中文去 AI 味系统，逐条裁掉互相矛盾处 | MIT |  |
| [forjd/better-writing](https://github.com/forjd/better-writing) | 65 | 改写、起草、审阅文字，让它清楚、具体、像人写的 | MIT |  |
| [ymstar/human-pen.skill](https://github.com/ymstar/human-pen.skill) | 11 | 面向知乎、公众号、小红书、微博的中文写作，用四层改写去 AI 痕迹 | MIT |  |
| [tangwenwen-md/chinese-de-ai-writing](https://github.com/tangwenwen-md/chinese-de-ai-writing) | 8 | 中文去 AI 味审稿改稿，规则按实测、共识、不当改法分级 | MIT |  |
| [kongzichixiangjiao/qu-ai](https://github.com/kongzichixiangjiao/qu-ai) | 6 | 超能去 AI：用 13 个编辑角色按场景做深度改写 | 未声明 |  |

另见：[Jakeschincariol/instagram-agent-skill](https://github.com/Jakeschincariol/instagram-agent-skill)、[dontbesilent2025/dbskill](https://github.com/dontbesilent2025/dbskill)、[KKKKhazix/human-writing](https://github.com/KKKKhazix/human-writing)、[larashero3-dotcom/writing-dna-skill](https://github.com/larashero3-dotcom/writing-dna-skill)、[orange2ai/renwei-writing](https://github.com/orange2ai/renwei-writing)、[leter/zh-tech-writing](https://github.com/leter/zh-tech-writing)、[artemnovitckii/content-skills](https://github.com/artemnovitckii/content-skills)、[huh7i5/AI-prompts-writing](https://github.com/huh7i5/AI-prompts-writing)、[Jakeschincariol/x-agent-skill](https://github.com/Jakeschincariol/x-agent-skill)、[bozhouDev/bozhou-skills](https://github.com/bozhouDev/bozhou-skills)、[Jackywxsz/Jacky-Content-OS](https://github.com/Jackywxsz/Jacky-Content-OS)、[yansc153/huajiao-finance-writer](https://github.com/yansc153/huajiao-finance-writer)、[z0gSh1u/oh-my-writing-skill](https://github.com/z0gSh1u/oh-my-writing-skill)、[captain-nook/nook_skills](https://github.com/captain-nook/nook_skills)、[VanGong1999/openwriting-skills](https://github.com/VanGong1999/openwriting-skills)、[cxzxx783/mohen](https://github.com/cxzxx783/mohen)、[faruheaisha/writing-loop](https://github.com/faruheaisha/writing-loop)、[QingJ01/qingj-writer](https://github.com/QingJ01/qingj-writer)、[kjmagnan1s/voice-dna-builder](https://github.com/kjmagnan1s/voice-dna-builder)、[EagleFandel/human-writing-skill](https://github.com/EagleFandel/human-writing-skill)

<a id="cat-k"></a>

## 开头/钩子

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [Jakeschincariol/instagram-agent-skill](https://github.com/Jakeschincariol/instagram-agent-skill) | 11,846 | 13 个 Instagram 运营 skill，用 hook 公式写 Reels 和轮播 | MIT | 星数存疑 |
| [hongfamonvAI/hook-lab](https://github.com/hongfamonvAI/hook-lab) | 121 | 拆解海外短视频的 hook 和脚本结构，给中文平台改写方向 | MIT |  |
| [aaaronmiller/create-viral-content](https://github.com/aaaronmiller/create-viral-content) | 105 | 把草稿或 brief 写成传播型社媒帖子和线程 | 未声明 |  |
| [robpalmer99/claude-code-copywriting-skills](https://github.com/robpalmer99/claude-code-copywriting-skills) | 62 | 8 个直效文案 skill：广告角度、销售页、合规检查等 | CC-BY-4.0 |  |
| [coleschaffer/copywritingskills-rmbc](https://github.com/coleschaffer/copywritingskills-rmbc) | 49 | 把 RMBC 直效文案方法拆成 42 个 skill，偏长文案和销售页 | MIT | 版权素材 |
| [getedgehq/skills](https://github.com/getedgehq/skills) | 6 | 按任务找 skill 的索引，含一个画面先行的分层开头写法 | Apache-2.0 |  |

另见：[coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills)、[dontbesilent2025/dbskill](https://github.com/dontbesilent2025/dbskill)、[blacktwist/social-media-skills](https://github.com/blacktwist/social-media-skills)、[Ootto-AI/claude-content-skills](https://github.com/Ootto-AI/claude-content-skills)、[vyralcontent/content-skills](https://github.com/vyralcontent/content-skills)、[sergebulaev/x-skills](https://github.com/sergebulaev/x-skills)、[ahang008/ah-xhs-cover-title](https://github.com/ahang008/ah-xhs-cover-title)、[artemnovitckii/content-skills](https://github.com/artemnovitckii/content-skills)、[Jakeschincariol/x-agent-skill](https://github.com/Jakeschincariol/x-agent-skill)、[sergebulaev/youtube-skills](https://github.com/sergebulaev/youtube-skills)、[guzhezao/xhs-content-skill](https://github.com/guzhezao/xhs-content-skill)、[jiangjiax/li-skills](https://github.com/jiangjiax/li-skills)、[shawnseth94-dotcom/dada-skill](https://github.com/shawnseth94-dotcom/dada-skill)、[angelarose210/content-script-pipeline](https://github.com/angelarose210/content-script-pipeline)

<a id="cat-b"></a>

## 标题/封面文案

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [pyang5166/gbro-cover-design](https://github.com/pyang5166/gbro-cover-design) | 1,037 | 读完文章问三轮，输出公众号或小红书竖版封面提示词 | MIT |  |
| [panggungunvibe/atutun-xhs-cover](https://github.com/panggungunvibe/atutun-xhs-cover) | 447 | 按某位博主的视觉规范生成小红书真人封面提示词 | 未声明 | 真人蒸馏 |
| [oil-oil/oil-cover](https://github.com/oil-oil/oil-cover) | 335 | 给小红书和 B 站的 AI 工具实操视频做封面：选帧、标题、合成头像 | MIT |  |
| [Vivixiao980/xhs-cover-skill](https://github.com/Vivixiao980/xhs-cover-skill) | 231 | 在 Codex 里生成或修改小红书封面 | 未声明 |  |
| [ahang008/ah-xhs-cover-title](https://github.com/ahang008/ah-xhs-cover-title) | 191 | 短视频和小红书封面标题生成：识别赛道，匹配钩子手法出三行文案 | MIT |  |
| [kangarooking/viral-copywriting-skill](https://github.com/kangarooking/viral-copywriting-skill) | 97 | 把《爆款文案》一书提炼成 14 个写作和诊断模块 | MIT | 版权素材 |
| [cclank/xhs-cover-skill](https://github.com/cclank/xhs-cover-skill) | 81 | 生成小红书封面和系列信息图提示词，顺带优化标题正文 | 未声明 |  |
| [kangarooking/copywriters-handbook-skill](https://github.com/kangarooking/copywriters-handbook-skill) | 40 | 把《文案创作完全手册》提炼成 12 个文案模块 | MIT | 版权素材 |
| [zhouwei713/title-matrix](https://github.com/zhouwei713/title-matrix) | 34 | 标题矩阵：同一内容按多个平台出能被正文兑现的标题 | MIT |  |
| [captain-nook/nook_skills](https://github.com/captain-nook/nook_skills) | 22 | Nook 的 22 个 skill，含中文标题生成打分、封面和图文渲染 | MIT |  |
| [ChouChiu/heya-skill](https://github.com/ChouChiu/heya-skill) | 21 | 把新闻和争议事件改写成某 B 站创作者风格的长标题 | MIT | 真人蒸馏 |
| [woyin2024/lengyi-title](https://github.com/woyin2024/lengyi-title) | 20 | 按某公众号 100 篇原创和爆款文章的思路起标题 | 未声明 |  |

另见：[dontbesilent2025/dbskill](https://github.com/dontbesilent2025/dbskill)、[op7418/guizang-social-card-skill](https://github.com/op7418/guizang-social-card-skill)、[SpaceZephyr/creator-buddy](https://github.com/SpaceZephyr/creator-buddy)、[mohitagw15856/pm-claude-skills](https://github.com/mohitagw15856/pm-claude-skills)、[nashsu/Viral_Writer_Skill](https://github.com/nashsu/Viral_Writer_Skill)、[xiaohuailabs/xiaohu-wechat-format](https://github.com/xiaohuailabs/xiaohu-wechat-format)、[mengke-wang/xiaohongshu-ai-workbench](https://github.com/mengke-wang/xiaohongshu-ai-workbench)、[redfox-data/redfox-community](https://github.com/redfox-data/redfox-community)、[BigPengSays/bigpeng-hot-gzh](https://github.com/BigPengSays/bigpeng-hot-gzh)、[JayceHuang/jayce-x-creator](https://github.com/JayceHuang/jayce-x-creator)、[gainubi/wechat-skills](https://github.com/gainubi/wechat-skills)、[sergebulaev/youtube-skills](https://github.com/sergebulaev/youtube-skills)、[bozhouDev/bozhou-skills](https://github.com/bozhouDev/bozhou-skills)、[megafonproductions/ytscript-skill](https://github.com/megafonproductions/ytscript-skill)、[JacksonYang11/bohaixiaoli-skill](https://github.com/JacksonYang11/bohaixiaoli-skill)、[shawnseth94-dotcom/dada-skill](https://github.com/shawnseth94-dotcom/dada-skill)

<a id="cat-a"></a>

## 审核/事实核查/合规

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [JuneYaooo/self-media-compliance-review](https://github.com/JuneYaooo/self-media-compliance-review) | 142 | 短视频、封面、标题、字幕、口播发布前的违规风险审核 | MIT |  |
| [petar-nauka/fact-check-skill](https://github.com/petar-nauka/fact-check-skill) | 86 | 证据导向的事实核查：评估来源可信度、给误导风险打分 | MIT |  |
| [XshuiAi/media-publish-check](https://github.com/XshuiAi/media-publish-check) | 74 | 抖音、小红书、视频号、快手发布前审核，给问题和改法 | MIT |  |
| [lovstudio/skills](https://github.com/lovstudio/skills) | 72 | Lovstudio 的 skill 索引，含纯指令的中文事实核查 skill | MIT |  |
| [liuxingqitd/content-risk-detector](https://github.com/liuxingqitd/content-risk-detector) | 58 | 检查短视频逐字稿是否违反抖音、小红书、视频号社区规范 | MIT |  |
| [fdaudens/claude-fact-checker-skill](https://github.com/fdaudens/claude-fact-checker-skill) | 24 | 让 Claude 按证据核查文本和网页的事实准确性 | 未声明 |  |
| [zizhanovo/doubaoya-community](https://github.com/zizhanovo/doubaoya-community) | 14 | 都爆鸭社区 skill：一次比对三平台违禁词，取数、改写、写草稿 | PolyForm-Noncommercial-1.0.0（非商业） |  |
| [gududefengzhong/xhs-note-compliance](https://github.com/gududefengzhong/xhs-note-compliance) | 4 | 小红书笔记发布前自查违禁词、广告法和商单报备，并给安全改写 | MIT |  |
| [wensenlab/wensen-marketing-skills](https://github.com/wensenlab/wensen-marketing-skills) | 4 | 21 个品牌营销策划 skill，含广告法排雷和达人审稿 | MIT |  |
| [Blankll/moli-skills](https://github.com/Blankll/moli-skills) | 1 | 墨吏中文文书技能集，其中一个做自媒体文案合规检测和改写 | Apache-2.0 |  |
| [liveljack/agent_skills](https://github.com/liveljack/agent_skills) | 1 | 含国内营销文案合规审核：广告法红线和各平台规则 | Apache-2.0 |  |
| [shinelp100/mp-content-checker](https://github.com/shinelp100/mp-content-checker) | 1 | 公众号内容敏感检测：本地词库、广告法违禁词、诱导分享 | 未声明 |  |
| [Migeking/MyWord](https://github.com/Migeking/MyWord) | 0 | 个人内容仓库，其中一个 skill 做小红书发布前合规审查 | 未声明 |  |
| [raian-pollock/curated-newsletter-kit](https://github.com/raian-pollock/curated-newsletter-kit) | 0 | 周更策展 newsletter 工具：每条事实逐字对上已存来源才能出稿 | MIT |  |
| [Shi-D/xhs-banned-words-skills](https://github.com/Shi-D/xhs-banned-words-skills) | 0 | 小红书违禁词检测和合规写作，按医美、母婴、教育等行业分词表 | MIT |  |

另见：[mohitagw15856/pm-claude-skills](https://github.com/mohitagw15856/pm-claude-skills)、[aiworkskills/wechat-article-skills](https://github.com/aiworkskills/wechat-article-skills)、[wenziai/wenzi-xiaohongshu-workflow](https://github.com/wenziai/wenzi-xiaohongshu-workflow)、[xyaz1313/xyskill](https://github.com/xyaz1313/xyskill)、[Echo-Smith/LuminWrite-OSS](https://github.com/Echo-Smith/LuminWrite-OSS)、[guzhezao/writer-skill](https://github.com/guzhezao/writer-skill)、[taxueseek/plainspoken-writing](https://github.com/taxueseek/plainspoken-writing)、[webkubor/writing-standard-skills](https://github.com/webkubor/writing-standard-skills)、[robpalmer99/claude-code-copywriting-skills](https://github.com/robpalmer99/claude-code-copywriting-skills)、[sunshine-lang/sfumatoAI-writing-skill](https://github.com/sunshine-lang/sfumatoAI-writing-skill)、[Jackywxsz/Jacky-Content-OS](https://github.com/Jackywxsz/Jacky-Content-OS)、[chesley-veko/book_skill](https://github.com/chesley-veko/book_skill)、[cxzxx783/mohen](https://github.com/cxzxx783/mohen)、[alekhomenok/brand-voice-skill](https://github.com/alekhomenok/brand-voice-skill)

<a id="cat-p"></a>

## 活人感

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [KKKKhazix/human-writing](https://github.com/KKKKhazix/human-writing) | 4,852 | 活人感写作：先确认手里有料，再像一个具体的人把话说出来 | MIT |  |
| [op7418/dsh-guizang-design](https://github.com/op7418/dsh-guizang-design) | 1,199 | 歸藏的设计插件：网页 PPT、图文卡片、排版和带语气档案的去 AI 味 | AGPL-3.0（Copyleft） |  |
| [orange2ai/renwei-writing](https://github.com/orange2ai/renwei-writing) | 1,135 | 人味儿写作心法：防止 AI 越改越精致、越没人味 | Custom（自定义） |  |
| [webkubor/writing-standard-skills](https://github.com/webkubor/writing-standard-skills) | 75 | 19 个中文写作规范 skill，也管对上对下的表达分寸 | MIT |  |
| [cxzxx783/mohen](https://github.com/cxzxx783/mohen) | 12 | 墨痕：自媒体去 AI 味写作全流程，偏小红书和头条 | CC-BY-NC-SA-4.0（非商业） |  |
| [EagleFandel/human-writing-skill](https://github.com/EagleFandel/human-writing-skill) | 0 | 中文去 AI 味写作：生成时套用人格样本，生成后机器自检 | 未声明 |  |
| [ianx52/human-touch](https://github.com/ianx52/human-touch) | 0 | 人味写作：改稿时只做减法，保住文字背后那个具体的人 | MIT |  |

另见：[petergyang/no-ai-slop](https://github.com/petergyang/no-ai-slop)、[notdog1998/yourself-skill](https://github.com/notdog1998/yourself-skill)、[oil-oil/oil-tone](https://github.com/oil-oil/oil-tone)、[jzOcb/writing-style-skill](https://github.com/jzOcb/writing-style-skill)、[wenziai/wenzi-xiaohongshu-workflow](https://github.com/wenziai/wenzi-xiaohongshu-workflow)、[dososo/blcaptain-style-skill](https://github.com/dososo/blcaptain-style-skill)、[mengke-wang/zh-humanizer-literary](https://github.com/mengke-wang/zh-humanizer-literary)、[taxueseek/plainspoken-writing](https://github.com/taxueseek/plainspoken-writing)、[fengin/umani](https://github.com/fengin/umani)、[dvdxfv/skill-writing-dna](https://github.com/dvdxfv/skill-writing-dna)、[Gracker/gracker-writing](https://github.com/Gracker/gracker-writing)、[jpeslar1/john-peslar-ai-skills](https://github.com/jpeslar1/john-peslar-ai-skills)、[ymstar/human-pen.skill](https://github.com/ymstar/human-pen.skill)、[kongzichixiangjiao/qu-ai](https://github.com/kongzichixiangjiao/qu-ai)、[TravinDSO/myvoice-skill](https://github.com/TravinDSO/myvoice-skill)

<a id="cat-s"></a>

## 风格与人设蒸馏

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [alchaincyf/nuwa-skill](https://github.com/alchaincyf/nuwa-skill) | 39,694 | 女娲：调研一个人的著作和言论，生成可安装的思维方式 skill | MIT | 真人蒸馏 |
| [anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins) | 37,593 | Anthropic 官方知识工作插件库，含品牌语气档案和营销报表 | Apache-2.0 |  |
| [titanwings/distilly](https://github.com/titanwings/distilly) | 27,015 | Distilly（原同事.skill）：把一个人的思考和说话方式蒸馏成 skill | MIT |  |
| [kangarooking/cangjie-skill](https://github.com/kangarooking/cangjie-skill) | 13,537 | 仓颉：把书、长视频转写、播客里的方法论提炼成可调用的 skill | MIT | 版权素材 |
| [alchaincyf/zhangxuefeng-skill](https://github.com/alchaincyf/zhangxuefeng-skill) | 10,867 | 女娲生成的张雪峰思维框架，用于志愿、考研和职业规划问答 | MIT | 真人蒸馏 |
| [notdog1998/yourself-skill](https://github.com/notdog1998/yourself-skill) | 3,563 | 用自己的聊天记录和日记蒸馏出一个数字分身 | MIT |  |
| [larashero3-dotcom/writing-dna-skill](https://github.com/larashero3-dotcom/writing-dna-skill) | 3,406 | 写作蒸馏器：从 20 篇以上文章提炼语言、结构、选题和排版的写作 DNA | PolyForm-Noncommercial-1.0.0（非商业） |  |
| [otter1101/blogger-distiller](https://github.com/otter1101/blogger-distiller) | 824 | 博主蒸馏器：抓小红书、抖音博主内容，提炼认知和内容打法成 skill | MIT | 真人蒸馏 |
| [liyupi/yupi-skill](https://github.com/liyupi/yupi-skill) | 466 | 程序员鱼皮本人发布的自蒸馏 skill，用他的口吻答学习和求职问题 | MIT |  |
| [fleurytian/awesome-claude-skills](https://github.com/fleurytian/awesome-claude-skills) | 332 | 如宝的小 skill 集，含咪蒙式爆款写作和麦肯锡顾问 | MIT | 真人蒸馏 |
| [superzhang21/ghostwriter](https://github.com/superzhang21/ghostwriter) | 307 | 影子作家：切换不同作家人格来写，建模说话和思维方式 | CC-BY-NC-ND-4.0（非商业） |  |
| [liangdabiao/liurun-bookwriter-skills](https://github.com/liangdabiao/liurun-bookwriter-skills) | 295 | 刘润式商业洞察和罗振宇式启发长文两种风格写作 | 未声明 | 真人蒸馏、版权素材 |
| [jzOcb/writing-style-skill](https://github.com/jzOcb/writing-style-skill) | 276 | 风格 skill 模板：对比 AI 初稿和你的终稿，自动把差异提炼成规则 | 未声明 |  |
| [alchaincyf/sun-yuchen-perspective](https://github.com/alchaincyf/sun-yuchen-perspective) | 256 | 孙宇晨视角：从调研素材提炼思维模型和营销造句公式 | 未声明 | 真人蒸馏 |
| [artemnovitckii/content-skills](https://github.com/artemnovitckii/content-skills) | 184 | 5 个写作 skill：通俗化、讲故事、hook、去 AI 腔、声音档案 | MIT |  |
| [jianshuo/claude-skills](https://github.com/jianshuo/claude-skills) | 148 | 王建硕的 45 个日常 skill，含文风蒸馏、文章转推文和公众号发布 | MIT |  |
| [OpenDemon/anyone-to-skill](https://github.com/OpenDemon/anyone-to-skill) | 135 | 把视频、PDF、聊天记录、电子书喂进去，生成人物 SKILL.md | 未声明 | 真人蒸馏 |
| [liangjfblue/writer-dna](https://github.com/liangjfblue/writer-dna) | 119 | 从你的素材提炼写作 DNA 再写作，是 khazix-writer 的改名衍生 | 未声明 |  |
| [gnipbao/content-to-skill](https://github.com/gnipbao/content-to-skill) | 117 | 把笔记、文档、转写、课程等材料转换成可运行的 skill 包 | MIT |  |
| [alchaincyf/paul-graham-skill](https://github.com/alchaincyf/paul-graham-skill) | 108 | 基于 Paul Graham 文章、访谈和推文蒸馏的思维框架 | MIT | 真人蒸馏 |
| [dmlin7777777/jiangnan.skill](https://github.com/dmlin7777777/jiangnan.skill) | 108 | 以作家江南的写作技法给《龙族》写同人结局 | CC-BY-NC-4.0（非商业） | 真人蒸馏 |
| [cyber-immortal/cyber-figures](https://github.com/cyber-immortal/cyber-figures) | 80 | 把辨识度高的网络人物蒸馏成 skill，部分基于大量视频转录 | 未声明 | 真人蒸馏、版权素材 |
| [fengin/umani](https://github.com/fengin/umani) | 67 | 余香：分析你改 AI 稿的习惯，提炼成个人风格规则并持续迭代 | MIT |  |
| [surendranb/writing-skills](https://github.com/surendranb/writing-skills) | 62 | 21 个英文写作风格 skill：14 个可度量框架加 7 个角色声音 | MIT |  |
| [beiyege-01/wenfeng-TGKZ-studio](https://github.com/beiyege-01/wenfeng-TGKZ-studio) | 61 | 本地小说文风分析工具，统计字词频次后生成文风 SKILL | Custom（自定义） |  |
| [dvdxfv/skill-writing-dna](https://github.com/dvdxfv/skill-writing-dna) | 58 | 从你自己的样本提取写作指纹，让 AI 输出更像你 | 未声明 | 刷检测分 |
| [masterball-w/A-writer-should-do](https://github.com/masterball-w/A-writer-should-do) | 55 | 读一本书的全文，编译成可校验的写作风格 skill | MIT | 版权素材 |
| [Walshyu/fengge-skill](https://github.com/Walshyu/fengge-skill) | 54 | 蒸馏 B 站纪录片创作者峰哥的思维和表达方式 | MIT | 真人蒸馏 |
| [snowmays/style-alchemy](https://github.com/snowmays/style-alchemy) | 50 | 把一批文章样本炼成可复用的风格档案 | MIT |  |
| [criccomini/write-like-paul-graham](https://github.com/criccomini/write-like-paul-graham) | 43 | 从 Paul Graham 文章提炼论点先行的写作特征 | MIT | 真人蒸馏 |
| [LearnPrompt/paoding-skill](https://github.com/LearnPrompt/paoding-skill) | 40 | 庖丁：按证据把博主的爆款打法拆成四层，做成内容教练 | MIT |  |
| [acqcyy/ganlinniang](https://github.com/acqcyy/ganlinniang) | 35 | 基于某 X 博主近万条推文蒸馏的人设 skill，附推文存档 | 未声明 | 真人蒸馏、版权素材 |
| [ahao31196/ahao-writing-dna-distiller](https://github.com/ahao31196/ahao-writing-dna-distiller) | 35 | 只拆不写：从几十篇历史文章产出写作 DNA 档案，供写作 skill 调用 | MIT |  |
| [yansc153/huajiao-finance-writer](https://github.com/yansc153/huajiao-finance-writer) | 34 | 中文财经长文写作框架：DeepSeek 起草、三层去 AI 味、学你的手改 | Custom（自定义） |  |
| [shannhk/writing-voice-skill](https://github.com/shannhk/writing-voice-skill) | 28 | 从任意内容提取写作风格，输出 JSON 档案和分析报告 | 未声明 |  |
| [Solarrr007/dan-koe-skill](https://github.com/Solarrr007/dan-koe-skill) | 28 | 蒸馏 Dan Koe 关于内容、产品和一人公司的思考方式 | MIT | 真人蒸馏 |
| [kylvia/mimeng-skill](https://github.com/kylvia/mimeng-skill) | 27 | 咪蒙的思维框架和表达方式蒸馏，含写作公式 | MIT | 真人蒸馏 |
| [EwingYangs/thedankoe-skill](https://github.com/EwingYangs/thedankoe-skill) | 24 | 从 Dan Koe 数千条推文提炼知识原子打包成 skill | 未声明 | 真人蒸馏、版权素材 |
| [Yinmu/writer-skill](https://github.com/Yinmu/writer-skill) | 22 | 输入作家名，提取语法节律等写作 DNA 再仿写 | 未声明 | 真人蒸馏 |
| [Dxboy266/dankoe-skill](https://github.com/Dxboy266/dankoe-skill) | 17 | 以 Dan Koe 言论提炼思维和表达的视角 skill | 未声明 | 真人蒸馏 |
| [jpeslar1/john-peslar-ai-skills](https://github.com/jpeslar1/john-peslar-ai-skills) | 13 | 214 个 skill，约 90 个是知名创作者和营销人的写作声音 | MIT | 真人蒸馏 |
| [kluless13/claude-skills](https://github.com/kluless13/claude-skills) | 12 | 个人 skill，含 Dan Koe 主题子 skill 和 X 长文 | 未声明 | 真人蒸馏 |
| [lucian55/human-skill](https://github.com/lucian55/human-skill) | 11 | 248 个人物 skill，覆盖真人、影视和动画角色 | 未声明 | 真人蒸馏 |
| [sevenwoood/quill-skill](https://github.com/sevenwoood/quill-skill) | 8 | 从文章或作家名蒸馏写作风格，可多种风格按比例融合 | 未声明 |  |
| [JacksonYang11/bohaixiaoli-skill](https://github.com/JacksonYang11/bohaixiaoli-skill) | 7 | 女娲生成的通俗历史作者文风 skill，侧重标题和幽默 | 未声明 | 真人蒸馏 |
| [yinayinalin-web/dankoe-writer-skill](https://github.com/yinayinalin-web/dankoe-writer-skill) | 7 | 引导式 Dan Koe 写作教练，自动匹配 8 种框架 | 未声明 | 真人蒸馏 |
| [jiajiaxin1342-cyber/style-distiller](https://github.com/jiajiaxin1342-cyber/style-distiller) | 3 | 风格蒸馏器：3–15 篇样本，7 个阶段每步确认后生成写作 SKILL.md | 未声明 |  |
| [ponomr/voice-dna-builder](https://github.com/ponomr/voice-dna-builder) | 3 | 先访谈再分析真实样本，生成个人写作声音 skill | MIT |  |
| [SorenKK/writing-signature](https://github.com/SorenKK/writing-signature) | 3 | 从你自己的文字生成一个按你的方式写作的 skill，12 个阶段含盲测 | MIT |  |
| [kjmagnan1s/voice-dna-builder](https://github.com/kjmagnan1s/voice-dna-builder) | 2 | 从自己的样本建声音规格和保护清单，防止去 AI 味时洗掉个人特征 | MIT |  |
| [TravinDSO/myvoice-skill](https://github.com/TravinDSO/myvoice-skill) | 2 | 每个目录一份 MYVOICE.md，从你的修改里学写作声音 | MIT |  |
| [YiHarvest/persona-writing-skill](https://github.com/YiHarvest/persona-writing-skill) | 2 | 维护一个人物卡库，按用户画像匹配卡片后改写中文文案 | 未声明 | 真人蒸馏 |
| [seanwinslow28/voiceprint](https://github.com/seanwinslow28/voiceprint) | 1 | 靠你否决的句子定声音：生成你讨厌的腔调，让你逐句排除 | MIT |  |
| [alekhomenok/brand-voice-skill](https://github.com/alekhomenok/brand-voice-skill) | 0 | 把品牌语气写成可执行规范：语气刻度、词汇、渠道规则和发布前清单 | MIT |  |
| [renyang-create/personalization-writing-skill](https://github.com/renyang-create/personalization-writing-skill) | 0 | 把喜欢的文章变成专属文风 skill，改写后校验数字、链接、专名不丢 | MIT |  |

另见：[tmstack/awesome-persona-skills](https://github.com/tmstack/awesome-persona-skills)、[alchaincyf/x-mentor-skill](https://github.com/alchaincyf/x-mentor-skill)、[op7418/dsh-guizang-design](https://github.com/op7418/dsh-guizang-design)、[momozi1996/awesome-ai-persona-skills](https://github.com/momozi1996/awesome-ai-persona-skills)、[OUBIGFA/De-AI-Prompt-Enhancer-Writer-Booster-SKILL](https://github.com/OUBIGFA/De-AI-Prompt-Enhancer-Writer-Booster-SKILL)、[realrossmanngroup/no_ai_slop_writing_rules](https://github.com/realrossmanngroup/no_ai_slop_writing_rules)、[nuwa-skills/awesome-nuwa](https://github.com/nuwa-skills/awesome-nuwa)、[dongbeixiaohuo/writing-agent](https://github.com/dongbeixiaohuo/writing-agent)、[misshiding/human-distillation-skills](https://github.com/misshiding/human-distillation-skills)、[imfangli/mediastorm-copywriter](https://github.com/imfangli/mediastorm-copywriter)、[ChouChiu/heya-skill](https://github.com/ChouChiu/heya-skill)、[paul-xing/xuehui-skill](https://github.com/paul-xing/xuehui-skill)、[chouheiwa/wechat-studio](https://github.com/chouheiwa/wechat-studio)

<a id="cat-l"></a>

## 公众号排版

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [doocs/md](https://github.com/doocs/md) | 13,582 | 开源微信 Markdown 编辑器，带主题、图床、AI 助手、CLI 和 MCP | WTFPL |  |
| [mdnice/markdown-nice](https://github.com/mdnice/markdown-nice) | 4,680 | 老牌的可自定义主题的 Markdown 排版编辑器，已多年未更新 | GPL-3.0（Copyleft） |  |
| [isjiamu/gzh-design-skill](https://github.com/isjiamu/gzh-design-skill) | 4,528 | 公众号排版：Markdown 转成可直接粘贴的内联 HTML，多套主题 | AGPL-3.0（Copyleft） |  |
| [geekjourneyx/md2wechat-skill](https://github.com/geekjourneyx/md2wechat-skill) | 3,837 | 面向 Agent 的公众号 CLI：排版、配图，预览确认后存草稿箱 | Source-Available（基于 BSL 1.1）（自定义） |  |
| [caol64/wenyan-mcp](https://github.com/caol64/wenyan-mcp) | 1,368 | 文颜 MCP：让 AI 把 Markdown 排版后推到公众号草稿箱 | Apache-2.0 |  |
| [liuxiaopai-ai/raphael-publish](https://github.com/liuxiaopai-ai/raphael-publish) | 1,014 | 网页版公众号排版器，支持飞书和 Notion 粘贴、多主题一键复制 | MIT |  |
| [alchaincyf/huasheng_editor](https://github.com/alchaincyf/huasheng_editor) | 811 | 花叔的网页版公众号排版器 | MIT |  |
| [zjp1997720/zhijian-skills](https://github.com/zjp1997720/zhijian-skills) | 791 | 智见 skill 集：公众号排版、公众号文章抓取、商业短书等 | MIT |  |
| [xiaohuailabs/xiaohu-wechat-format](https://github.com/xiaohuailabs/xiaohu-wechat-format) | 707 | 公众号发布管线：85 套主题排版、可选封面、推草稿箱 | 未声明 |  |
| [fxyadela/write-then-publish](https://github.com/fxyadela/write-then-publish) | 623 | 写了就发：本地优先的中文写作与排版网页工具 | Custom-NonCommercial（非商业） |  |
| [caol64/wenyan-cli](https://github.com/caol64/wenyan-cli) | 269 | 文颜 CLI：Markdown 排版并上传公众号草稿箱，附三个官方 skill | Apache-2.0 |  |
| [Jane-xiaoer/xiaoer-wx-svg](https://github.com/Jane-xiaoer/xiaoer-wx-svg) | 243 | 公众号 SVG 动效长图：下拉时逐屏出现的纯 SVG 动画 | MIT |  |
| [AIPMAndy/MDskill-Web](https://github.com/AIPMAndy/MDskill-Web) | 192 | 网页版 Markdown 排版工具，33 种主题，可复制到公众号、知乎、掘金 | Apache-2.0 |  |
| [davinci-seven/wechat-article-pipeline](https://github.com/davinci-seven/wechat-article-pipeline) | 165 | Markdown 加本地图转公众号内联 HTML，附手机长截图和完整性报告 | MIT |  |
| [cyberxiaowan/xiaowan-wechat-layout-skill](https://github.com/cyberxiaowan/xiaowan-wechat-layout-skill) | 159 | 基于 gzh-design 的公众号排版，按作者的审美做手机阅读排版 | AGPL-3.0（Copyleft） |  |
| [843645440/wechat-skill](https://github.com/843645440/wechat-skill) | 146 | 公众号工具包：多格式转内联 HTML、去 AI 味、封面、多账号推草稿 | AGPL-3.0（Copyleft） |  |
| [sakuraoxo-clio/wechat-publisher](https://github.com/sakuraoxo-clio/wechat-publisher) | 122 | 把文章排成公众号 HTML、上传图片、可选封面，经 API 推草稿箱 | MIT |  |
| [geekjourneyx/md2wechat-lite](https://github.com/geekjourneyx/md2wechat-lite) | 88 | md2wechat 轻量版：调用 md2wx 命令行转公众号排版 | MIT |  |
| [iamzifei/wechat-article-formatter-skill](https://github.com/iamzifei/wechat-article-formatter-skill) | 79 | 公众号文章排版 skill，支持自定义样式 | 未声明 |  |
| [yan9651688/yituo-hub-studio](https://github.com/yan9651688/yituo-hub-studio) | 76 | 公众号排版工坊：21 套主题、大量动静态组件和合规校验 | AGPL-3.0（Copyleft） |  |
| [Kianzzz/zhouxing-paiban-wx](https://github.com/Kianzzz/zhouxing-paiban-wx) | 59 | 公众号排版 skill，带本地实时预览页和 5 套主题 | 未声明 |  |
| [joeseesun/qiaomu-publish](https://github.com/joeseesun/qiaomu-publish) | 49 | 在 Obsidian 写完后预览排版、做封面，准备多平台草稿 | MIT |  |
| [pwping/WX-Typesetting](https://github.com/pwping/WX-Typesetting) | 45 | 纯前端公众号排版网站，可按描述或参考图生成主题 | AGPL-3.0（Copyleft） |  |
| [zjp1997720/wechat-styler](https://github.com/zjp1997720/wechat-styler) | 25 | Markdown 转公众号内联 HTML，YAML 主题方便一个账号配一套 | MIT | 自动发布 |
| [fengdu2077/wx-layout](https://github.com/fengdu2077/wx-layout) | 16 | 公众号排版工坊：共享内核加可插拔主题，可从现成文章提取主题 | MIT |  |
| [inhai-wiki/wechat-article-skills](https://github.com/inhai-wiki/wechat-article-skills) | 9 | 从对标公众号文章抽配色、字体和装饰存成模板，再按模板排版 | MIT |  |
| [chouheiwa/wechat-studio](https://github.com/chouheiwa/wechat-studio) | 5 | 公众号全流程小项目：主题排版、风格写作、去痕、发布草稿 | 未声明 | 真人蒸馏 |

另见：[JimLiu/baoyu-skills](https://github.com/JimLiu/baoyu-skills)、[dontbesilent2025/dbskill](https://github.com/dontbesilent2025/dbskill)、[aiworkskills/wechat-article-skills](https://github.com/aiworkskills/wechat-article-skills)、[threerocks/article2media](https://github.com/threerocks/article2media)、[wwwzhouhui/skills_collection](https://github.com/wwwzhouhui/skills_collection)、[timeyour/wechat-ops-sop](https://github.com/timeyour/wechat-ops-sop)

<a id="cat-x"></a>

## X/推特

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [alchaincyf/x-mentor-skill](https://github.com/alchaincyf/x-mentor-skill) | 1,361 | X 运营导师：融合多位创作者的方法，覆盖选题、推文、长文和增长 | MIT |  |
| [blacktwist/social-media-skills](https://github.com/blacktwist/social-media-skills) | 696 | 面向文字型社交平台的内容策略、写作和分析 skill | MIT |  |
| [kangarooking/x-skills](https://github.com/kangarooking/x-skills) | 365 | X 内容自动化：收集素材、选题打分、写推文、发到草稿箱 | Apache-2.0 | 自动发布 |
| [JayceHuang/jayce-x-creator](https://github.com/JayceHuang/jayce-x-creator) | 278 | X 自媒体工作流：长文标题配文、账号作战计划、长文转图卡 | 未声明 | 带推广 |
| [sergebulaev/x-skills](https://github.com/sergebulaev/x-skills) | 205 | X 营销 skill：规划、起草、审查线程，反推爆款 hook，长文改推 | MIT |  |
| [hanamizuki/solopreneur](https://github.com/hanamizuki/solopreneur) | 159 | 一人公司插件族，其中 x-writing 是 X 写作教练 | MIT |  |
| [Jakeschincariol/x-agent-skill](https://github.com/Jakeschincariol/x-agent-skill) | 135 | 11 个运营 X 的 skill：推文、线程、评论、拆爆款和去 AI 味 | MIT |  |
| [sergebulaev/threads-skills](https://github.com/sergebulaev/threads-skills) | 85 | Threads 写作 skill：单帖、串帖、主页优化和改编 | MIT |  |
| [joeseesun/qiaomu-x-article-publisher](https://github.com/joeseesun/qiaomu-x-article-publisher) | 78 | 一键把 Markdown 发到 X Articles，带持久化登录 | MIT | 自动发布 |
| [chencore/tweet-skills](https://github.com/chencore/tweet-skills) | 76 | OpenClaw 推文技能包：采集选题、出观点、写推文、润色 | 未声明 |  |

另见：[aaron-he-zhu/aaron-marketing-skills](https://github.com/aaron-he-zhu/aaron-marketing-skills)、[OpenClaudia/openclaudia-skills](https://github.com/OpenClaudia/openclaudia-skills)、[social-media-skills/skills](https://github.com/social-media-skills/skills)、[imraywang/rayskills](https://github.com/imraywang/rayskills)、[jianshuo/claude-skills](https://github.com/jianshuo/claude-skills)、[aaaronmiller/create-viral-content](https://github.com/aaaronmiller/create-viral-content)、[bozhouDev/bozhou-skills](https://github.com/bozhouDev/bozhou-skills)、[adongwanai/adong-skills](https://github.com/adongwanai/adong-skills)、[kluless13/claude-skills](https://github.com/kluless13/claude-skills)、[QingJ01/qingj-writer](https://github.com/QingJ01/qingj-writer)

<a id="cat-v"></a>

## 口播/短视频脚本

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes) | 95,506 | HeyGen 开源的 AI 视频框架，用 HTML 写画面再渲染成视频 | Apache-2.0 |  |
| [aaron-he-zhu/aaron-marketing-skills](https://github.com/aaron-he-zhu/aaron-marketing-skills) | 3,230 | 120 个营销 skill，含短视频逐秒分镜和 X、小红书双版本创意 | Apache-2.0 |  |
| [Vincentwei1021/video-talkcraft](https://github.com/Vincentwei1021/video-talkcraft) | 2,669 | 中文口播稿加配音，自动对齐字级时间戳并出分镜 | Custom（自定义） |  |
| [Pluviobyte/rnskill](https://github.com/Pluviobyte/rnskill) | 1,791 | 61 个 skill 的大合集，内容创作部分有选题、口播和洗稿 | CC-BY-NC-4.0（非商业） | 版权素材 |
| [social-media-skills/skills](https://github.com/social-media-skills/skills) | 483 | 106 个社媒 skill，偏短视频脚本、字幕切片和 AI 搜索优化 | MIT |  |
| [imraywang/rayskills](https://github.com/imraywang/rayskills) | 412 | Ray 的中文 skill：长文、口播稿、科普稿、封面和 X 长文草稿 | CC-BY-NC-4.0（非商业） | 自动发布 |
| [vyralcontent/content-skills](https://github.com/vyralcontent/content-skills) | 342 | Shorts、TikTok、Reels 短视频脚本和 hook 的写作与诊断 | MIT | 带推广 |
| [AzenYes/leaderai-media-toolkit](https://github.com/AzenYes/leaderai-media-toolkit) | 258 | 口播工具包：一句话想法到逐字稿，再到粗剪和讲解动画 | MIT |  |
| [maxazure/video-editing-skill](https://github.com/maxazure/video-editing-skill) | 219 | 口播和 vlog 自动剪辑：语音识别、断句、去口误、烧字幕 | 未声明 |  |
| [ChenShuo2004/cs-skills](https://github.com/ChenShuo2004/cs-skills) | 207 | 陈硕的 25 个任务 skill，含个人 IP 口播稿和代码叙事视频 | MIT |  |
| [xyaz1313/xyskill](https://github.com/xyaz1313/xyskill) | 141 | 面向老板的 51 个商业 skill：直播脚本、投流、私域运营诊断 | CC-BY-NC-4.0（非商业） |  |
| [mileson/chaojifeng-video-content-creator](https://github.com/mileson/chaojifeng-video-content-creator) | 114 | 中文视频从选题、口播稿、分镜到字幕和发布包的全流程 | MIT |  |
| [imfangli/mediastorm-copywriter](https://github.com/imfangli/mediastorm-copywriter) | 112 | 模仿影视飓风风格写中文口播稿 | MIT | 真人蒸馏 |
| [sergebulaev/youtube-skills](https://github.com/sergebulaev/youtube-skills) | 111 | YouTube skill：长视频和 Shorts 开头、标题、缩略图简报、描述 | MIT |  |
| [ahang008/ah-skills](https://github.com/ahang008/ah-skills) | 63 | 阿杭的公开 skill：口播剪辑试用版、口播稿润色、需求澄清 | Custom-NonCommercial（非商业） |  |
| [ShortVideo-AI/short-video-script-skill](https://github.com/ShortVideo-AI/short-video-script-skill) | 53 | 把科普、产品介绍、文章改成短视频标题、脚本、分镜和发布文案 | 未声明 |  |
| [feichanggege/pderr-short-video-skill](https://github.com/feichanggege/pderr-short-video-skill) | 26 | 短视频文案六阶段 SOP，带独立的对抗式审查和复盘记忆 | 未声明 |  |
| [Joel-Z-code/aihot-video-copy-skill](https://github.com/Joel-Z-code/aihot-video-copy-skill) | 22 | 从 AI 热点里挑题，写 70–85 秒数字人口播文案 | 未声明 |  |
| [hanzhcn/laohan-skills](https://github.com/hanzhcn/laohan-skills) | 17 | 真人口播全流程：五步选题法、Remotion 导演、B-roll 和多平台取数 | MIT |  |
| [paul-xing/xuehui-skill](https://github.com/paul-xing/xuehui-skill) | 16 | 薛辉短视频商业化思维：四类变现脚本模型和爆款元素 | MIT | 真人蒸馏、版权素材 |
| [megafonproductions/ytscript-skill](https://github.com/megafonproductions/ytscript-skill) | 8 | 按固定模板写 YouTube 长视频脚本，附标题和缩略图概念 | 未声明 |  |
| [angelarose210/content-script-pipeline](https://github.com/angelarose210/content-script-pipeline) | 0 | 一个选题同时出长视频脚本和独立的引流短视频脚本 | MIT |  |

另见：[dontbesilent2025/dbskill](https://github.com/dontbesilent2025/dbskill)、[alchaincyf/huashu-skills](https://github.com/alchaincyf/huashu-skills)、[higgsfield-ai/skills](https://github.com/higgsfield-ai/skills)、[mohitagw15856/pm-claude-skills](https://github.com/mohitagw15856/pm-claude-skills)、[yanhua1010/self-media-content-workflow](https://github.com/yanhua1010/self-media-content-workflow)、[threerocks/article2media](https://github.com/threerocks/article2media)、[Luyu2026/Skill-Bible](https://github.com/Luyu2026/Skill-Bible)、[hongfamonvAI/hook-lab](https://github.com/hongfamonvAI/hook-lab)、[liuxingqitd/content-risk-detector](https://github.com/liuxingqitd/content-risk-detector)、[getedgehq/skills](https://github.com/getedgehq/skills)、[j-ching/claw-skills](https://github.com/j-ching/claw-skills)

<a id="cat-m"></a>

## 配图/封面图

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [op7418/guizang-social-card-skill](https://github.com/op7418/guizang-social-card-skill) | 8,382 | 把文章、截图、字幕做成歸藏风格的小红书组图和公众号封面 | AGPL-3.0（Copyleft） |  |
| [s1dashu/ip-as-logo-skill](https://github.com/s1dashu/ip-as-logo-skill) | 6,805 | 生成极简圆润的 IP 吉祥物 logo，缩到 32 像素也认得出 | MIT |  |
| [higgsfield-ai/skills](https://github.com/higgsfield-ai/skills) | 2,138 | Higgsfield 官方 skill：生图、生视频、产品图和缩略图 | MIT |  |
| [ziguishian/xhs-visual-director-skill](https://github.com/ziguishian/xhs-visual-director-skill) | 1,623 | 小红书视觉导演：先追问需求，出一张样图确认后再生成整套图文 | MIT |  |
| [zarazhangrui/beautiful-feishu-whiteboard](https://github.com/zarazhangrui/beautiful-feishu-whiteboard) | 808 | 35 套配色风格，用来画可编辑的飞书画板信息图 | MIT |  |
| [GiMi-Xiaomi/gimi-illustration-skill](https://github.com/GiMi-Xiaomi/gimi-illustration-skill) | 741 | 按文中论点类型画配图：判断、流程、对比、状态各有图式 | MIT |  |
| [op7418/Document-illustrator-skill](https://github.com/op7418/Document-illustrator-skill) | 616 | 读文档归纳要点，为每个主题生成一张配图 | MIT |  |
| [axtonliu/smart-illustrator](https://github.com/axtonliu/smart-illustrator) | 578 | 分析文章决定配图位置并出图，生图引擎三级回退 | MIT |  |
| [chengyi-ai/cy-carousel-skill](https://github.com/chengyi-ai/cy-carousel-skill) | 452 | 给一个选题，生成 AI 科技类小红书轮播：封面加 10 张内页 | MIT |  |
| [helloianneo/ian-xhs-carousel](https://github.com/helloianneo/ian-xhs-carousel) | 365 | 把文章、案例、笔记排成 3:4 小红书轮播，20 个母版 | MIT |  |
| [dososo/blcaptain-style-skill](https://github.com/dososo/blcaptain-style-skill) | 193 | 把文章、笔记、数据做成统一个人视觉风格的图文卡片组图 | Custom（自定义） |  |
| [wwenj/zu-article-image-skill](https://github.com/wwenj/zu-article-image-skill) | 59 | 给 Markdown 文章设计语义配图：先插可编辑提示词，再出图回写 | MIT |  |
| [sunshine-lang/sfumatoAI-writing-skill](https://github.com/sunshine-lang/sfumatoAI-writing-skill) | 56 | 小红书知识图文：资料核验后出逐页脚本、统一视觉和多张图 | MIT |  |
| [ythx-101/huatu-skill](https://github.com/ythx-101/huatu-skill) | 30 | 把长文做成可编辑的小红书信息卡片轮播或一页式 HTML | MIT |  |

另见：[heygen-com/hyperframes](https://github.com/heygen-com/hyperframes)、[JimLiu/baoyu-skills](https://github.com/JimLiu/baoyu-skills)、[geekjourneyx/md2wechat-skill](https://github.com/geekjourneyx/md2wechat-skill)、[comeonzhj/Auto-Redbook-Skills](https://github.com/comeonzhj/Auto-Redbook-Skills)、[op7418/dsh-guizang-design](https://github.com/op7418/dsh-guizang-design)、[pyang5166/gbro-cover-design](https://github.com/pyang5166/gbro-cover-design)、[kangarooking/kangarooking-skills](https://github.com/kangarooking/kangarooking-skills)、[threerocks/article2media](https://github.com/threerocks/article2media)、[panggungunvibe/atutun-xhs-cover](https://github.com/panggungunvibe/atutun-xhs-cover)、[oil-oil/oil-cover](https://github.com/oil-oil/oil-cover)、[Jane-xiaoer/xiaoer-wx-svg](https://github.com/Jane-xiaoer/xiaoer-wx-svg)、[Vivixiao980/xhs-cover-skill](https://github.com/Vivixiao980/xhs-cover-skill)、[ChenShuo2004/cs-skills](https://github.com/ChenShuo2004/cs-skills)、[843645440/wechat-skill](https://github.com/843645440/wechat-skill)、[cclank/xhs-cover-skill](https://github.com/cclank/xhs-cover-skill)、[Kimberlying/build-xhs-content-pack](https://github.com/Kimberlying/build-xhs-content-pack)、[DavidLam-oss/wechat-writing-team](https://github.com/DavidLam-oss/wechat-writing-team)、[jianshuo/jianshuo-wechat-mp-publish](https://github.com/jianshuo/jianshuo-wechat-mp-publish)、[captain-nook/nook_skills](https://github.com/captain-nook/nook_skills)

<a id="cat-r"></a>

## 一稿多发

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [threerocks/article2media](https://github.com/threerocks/article2media) | 615 | 把一篇文章或视频做成小红书图文、长图、公众号排版和竖屏讲解视频 | MIT |  |
| [CatCatUncle/openworkbuddy](https://github.com/CatCatUncle/openworkbuddy) | 455 | 本机优先的 AI 办公工作台，把素材做成可编辑的 PPTX、DOCX、XLSX | PolyForm-Noncommercial-1.0.0（非商业） |  |
| [orange2ai/podcast-to-article](https://github.com/orange2ai/podcast-to-article) | 198 | 把播客逐字稿按话题和判断重新组织成长文，避免流水账 | MIT |  |
| [gitroomhq/postiz-content-skills](https://github.com/gitroomhq/postiz-content-skills) | 93 | 一篇文章出 SEO 博文加竖版 Shorts，Postiz 团队出品 | MIT |  |
| [Kimberlying/build-xhs-content-pack](https://github.com/Kimberlying/build-xhs-content-pack) | 65 | 把长文、网页、书、PDF 整理成小红书发布包，同时出公众号版 | 未声明 |  |
| [hidaxia/pennyscribe-skills](https://github.com/hidaxia/pennyscribe-skills) | 45 | 基于 PennyScribe 把播客和视频整理成逐字稿、摘要和长文 | Apache-2.0 |  |

另见：[JimLiu/baoyu-skills](https://github.com/JimLiu/baoyu-skills)、[Jakeschincariol/instagram-agent-skill](https://github.com/Jakeschincariol/instagram-agent-skill)、[sergebulaev/linkedin-skills](https://github.com/sergebulaev/linkedin-skills)、[ZJU-REAL/Easel](https://github.com/ZJU-REAL/Easel)、[aaron-he-zhu/aaron-marketing-skills](https://github.com/aaron-he-zhu/aaron-marketing-skills)、[mohitagw15856/pm-claude-skills](https://github.com/mohitagw15856/pm-claude-skills)、[yanhua1010/self-media-content-workflow](https://github.com/yanhua1010/self-media-content-workflow)、[Ootto-AI/claude-content-skills](https://github.com/Ootto-AI/claude-content-skills)、[fxyadela/write-then-publish](https://github.com/fxyadela/write-then-publish)、[chengyi-ai/cy-carousel-skill](https://github.com/chengyi-ai/cy-carousel-skill)、[JayceHuang/jayce-x-creator](https://github.com/JayceHuang/jayce-x-creator)、[sugarforever/01coder-agent-skills](https://github.com/sugarforever/01coder-agent-skills)、[jiangjiax/li-skills](https://github.com/jiangjiax/li-skills)、[joeseesun/qiaomu-publish](https://github.com/joeseesun/qiaomu-publish)、[Librarier-f/video-to-article-skill](https://github.com/Librarier-f/video-to-article-skill)、[z0gSh1u/oh-my-writing-skill](https://github.com/z0gSh1u/oh-my-writing-skill)、[zhouwei713/title-matrix](https://github.com/zhouwei713/title-matrix)

<a id="cat-u"></a>

## 发布

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [white0dew/XiaohongshuSkills](https://github.com/white0dew/XiaohongshuSkills) | 3,649 | 通过 Chrome DevTools 协议自动发小红书的命令行工具 | MIT | 自动发布、带推广 |
| [iamzifei/wechat-article-publisher-skill](https://github.com/iamzifei/wechat-article-publisher-skill) | 160 | 一条命令把 Markdown 或 HTML 文章推到公众号草稿箱 | MIT |  |
| [sugarforever/01coder-agent-skills](https://github.com/sugarforever/01coder-agent-skills) | 140 | 01coder 的 23 个 skill：引流推文、视频口播稿和多平台发布 | MIT | 自动发布 |
| [jianshuo/jianshuo-wechat-mp-publish](https://github.com/jianshuo/jianshuo-wechat-mp-publish) | 29 | 写并发布公众号：只修错字和切段，每篇配两张图后推草稿 | MIT |  |

另见：[JimLiu/baoyu-skills](https://github.com/JimLiu/baoyu-skills)、[geekjourneyx/md2wechat-skill](https://github.com/geekjourneyx/md2wechat-skill)、[Xiangyu-CAS/xiaohongshu-ops-skill](https://github.com/Xiangyu-CAS/xiaohongshu-ops-skill)、[comeonzhj/Auto-Redbook-Skills](https://github.com/comeonzhj/Auto-Redbook-Skills)、[caol64/wenyan-mcp](https://github.com/caol64/wenyan-mcp)、[xiaohuailabs/xiaohu-wechat-format](https://github.com/xiaohuailabs/xiaohu-wechat-format)、[kangarooking/x-skills](https://github.com/kangarooking/x-skills)、[caol64/wenyan-cli](https://github.com/caol64/wenyan-cli)、[adsorgcn/WorkBuddy](https://github.com/adsorgcn/WorkBuddy)、[jianshuo/claude-skills](https://github.com/jianshuo/claude-skills)、[sakuraoxo-clio/wechat-publisher](https://github.com/sakuraoxo-clio/wechat-publisher)、[joeseesun/qiaomu-x-article-publisher](https://github.com/joeseesun/qiaomu-x-article-publisher)、[joeseesun/qiaomu-publish](https://github.com/joeseesun/qiaomu-publish)、[LDJ-creat/media-skills](https://github.com/LDJ-creat/media-skills)、[zjp1997720/wechat-styler](https://github.com/zjp1997720/wechat-styler)、[zizhanovo/doubaoya-community](https://github.com/zizhanovo/doubaoya-community)、[inhai-wiki/wechat-article-skills](https://github.com/inhai-wiki/wechat-article-skills)、[chouheiwa/wechat-studio](https://github.com/chouheiwa/wechat-studio)

<a id="cat-d"></a>

## 数据复盘

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [XBuilderLAB/cheat-on-content](https://github.com/XBuilderLAB/cheat-on-content) | 7,677 | 把每条内容当预测实验：发前打分、盲猜数据、发后回填校准 | MIT |  |
| [redfox-data/redfox-community](https://github.com/redfox-data/redfox-community) | 472 | 红狐数据社区的 133 个 skill：小红书榜单、标题评分、公众号封面等 | 未声明 |  |
| [JuneYaooo/social-account-doctor](https://github.com/JuneYaooo/social-account-doctor) | 406 | 给账号链接做体检，对比同赛道头部，说明为什么不爆并出仿写稿 | MIT |  |
| [mingzhizhiren/teeho](https://github.com/mingzhizhiren/teeho) | 58 | 題火：用量化数据诊断小红书笔记的标题、正文和话题 | PolyForm-Noncommercial-1.0.0（非商业） |  |
| [rose-for-future/hit-lab](https://github.com/rose-for-future/hit-lab) | 29 | 发前打分、盲预测、三天后复盘，让评分标准越用越准 | MIT |  |
| [zjqjy/media-review](https://github.com/zjqjy/media-review) | 0 | 自媒体发前剪辑、发后数据复盘和对标拆解 | MIT |  |

另见：[anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins)、[ZJU-REAL/Easel](https://github.com/ZJU-REAL/Easel)、[Xiangyu-CAS/xiaohongshu-ops-skill](https://github.com/Xiangyu-CAS/xiaohongshu-ops-skill)、[SpaceZephyr/creator-buddy](https://github.com/SpaceZephyr/creator-buddy)、[otter1101/blogger-distiller](https://github.com/otter1101/blogger-distiller)、[wenziai/wenzi-xiaohongshu-workflow](https://github.com/wenziai/wenzi-xiaohongshu-workflow)、[IanShaw027/wemp-operator](https://github.com/IanShaw027/wemp-operator)、[LDJ-creat/media-skills](https://github.com/LDJ-creat/media-skills)、[LearnPrompt/paoding-skill](https://github.com/LearnPrompt/paoding-skill)、[zhouwei713/title-matrix](https://github.com/zhouwei713/title-matrix)、[waynefu2020/competitor-kol-radar](https://github.com/waynefu2020/competitor-kol-radar)、[timeyour/wechat-ops-sop](https://github.com/timeyour/wechat-ops-sop)

<a id="cat-f"></a>

## 端到端流水线

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [JimLiu/baoyu-skills](https://github.com/JimLiu/baoyu-skills) | 28,202 | 宝玉的 20 多个内容 skill：配图、封面、排版、翻译和多平台发布 | MIT | 自动发布 |
| [dontbesilent2025/dbskill](https://github.com/dontbesilent2025/dbskill) | 11,655 | dontbesilent 的 39 个内容与商业 skill，诊断和改写分开做 | Custom（自定义） |  |
| [ZJU-REAL/Easel](https://github.com/ZJU-REAL/Easel) | 5,102 | 开源社媒内容 Agent：选题评估、热搜、小红书、一鱼多吃和复盘 | Apache-2.0 |  |
| [imraywang/wewrite](https://github.com/imraywang/wewrite) | 3,797 | 公众号全流程：选题、写作、审稿、排版到草稿箱，越用越像你 | MIT |  |
| [Xiangyu-CAS/xiaohongshu-ops-skill](https://github.com/Xiangyu-CAS/xiaohongshu-ops-skill) | 2,665 | 小红书全流程运营：定位、选题、生产、发布和复盘，靠浏览器自动化 | 未声明 | 自动发布 |
| [alchaincyf/huashu-skills](https://github.com/alchaincyf/huashu-skills) | 2,386 | 花叔的内容 skill 集：选题、调研、改稿、校对、抖音脚本、长文转推 | MIT |  |
| [iniwap/AIWriteX](https://github.com/iniwap/AIWriteX) | 2,369 | 基于 CrewAI 多智能体的公众号自动写作平台，应用级而非 skill | Apache-2.0 |  |
| [SpaceZephyr/creator-buddy](https://github.com/SpaceZephyr/creator-buddy) | 2,027 | 33 个创作者 skill：多平台搜索、账号诊断、数据复盘、标题和封面 | 未声明 |  |
| [aiworkskills/wechat-article-skills](https://github.com/aiworkskills/wechat-article-skills) | 786 | 公众号运营助手：选题、写稿、发布前审稿、排版和推送 | Apache-2.0 |  |
| [yanhua1010/self-media-content-workflow](https://github.com/yanhua1010/self-media-content-workflow) | 760 | 模块化自媒体流程：从创作简报到多平台文案、视频、排版发布和复盘 | MIT |  |
| [OpenClaudia/openclaudia-skills](https://github.com/OpenClaudia/openclaudia-skills) | 755 | 78 个英文营销 skill，含 SEO、LinkedIn、YouTube 和内容写作 | MIT |  |
| [mengke-wang/xiaohongshu-ai-workbench](https://github.com/mengke-wang/xiaohongshu-ai-workbench) | 645 | 《小红书运营手册》配套的 7 个 skill：选题、账号档案、标题和版式 | MIT | 带推广 |
| [Ootto-AI/claude-content-skills](https://github.com/Ootto-AI/claude-content-skills) | 640 | 55 个内容增长 skill：受众画像、内容复用、hook A/B 测试等 | MIT |  |
| [dongbeixiaohuo/writing-agent](https://github.com/dongbeixiaohuo/writing-agent) | 471 | 中文写作助手：先聊出切口，再理素材、写初稿、一起改 | MIT |  |
| [wenziai/wenzi-xiaohongshu-workflow](https://github.com/wenziai/wenzi-xiaohongshu-workflow) | 219 | 小红书冷启动工作流：定位、样本拆解、选题、30 天计划、周复盘 | 未声明 |  |
| [gainubi/wechat-skills](https://github.com/gainubi/wechat-skills) | 175 | 小盖的公众号写作 skill：标题评估、基于资料和文风 DNA 写初稿 | 未声明 |  |
| [Agentchengfeng/writing-assistant-skill](https://github.com/Agentchengfeng/writing-assistant-skill) | 128 | 自媒体写作交互助手：写新稿、查草稿、诊断发布后数据差三种场景 | 未声明 |  |
| [Echo-Smith/LuminWrite-OSS](https://github.com/Echo-Smith/LuminWrite-OSS) | 117 | 自托管中文写作工作台：素材检索、提纲确认、成稿、自检和记忆 | MIT |  |
| [jiangjiax/li-skills](https://github.com/jiangjiax/li-skills) | 92 | 17 个内容创作 skill：总控、开头、分发、数据分析等 | CC-BY-NC-4.0（非商业） |  |
| [guzhezao/writer-skill](https://github.com/guzhezao/writer-skill) | 79 | 把中文长文写作拆成可检查的步骤，人工定稿、不自动发布 | 未声明 |  |
| [bozhouDev/bozhou-skills](https://github.com/bozhouDev/bozhou-skills) | 77 | 泊舟做 AI 科技自媒体的 24 个 skill，从资讯到发布和归档 | 未声明 |  |
| [solar-luna/Fully-automatic-article-generation-skill](https://github.com/solar-luna/Fully-automatic-article-generation-skill) | 73 | 抓 AI 热点写公众号科普文，排版推草稿并转发小红书 | MIT | 自动发布 |
| [DavidLam-oss/wechat-writing-team](https://github.com/DavidLam-oss/wechat-writing-team) | 49 | 公众号写作流水线：访谈挖素材、策划、撰写、四层审校、配图 | MIT |  |
| [LDJ-creat/media-skills](https://github.com/LDJ-creat/media-skills) | 47 | 技术自媒体自动化：选题、写作、配图、发 CSDN 和掘金草稿、拉数据 | 未声明 | 自动发布 |
| [Jackywxsz/Jacky-Content-OS](https://github.com/Jackywxsz/Jacky-Content-OS) | 45 | 本地内容生产系统：主流程加写作、去 AI、知识库等专项 | MIT |  |
| [z0gSh1u/oh-my-writing-skill](https://github.com/z0gSh1u/oh-my-writing-skill) | 34 | 写作插件：需求澄清、深度研究、配图、去 AI 痕迹、转平台风格 | MIT |  |
| [chesley-veko/book_skill](https://github.com/chesley-veko/book_skill) | 30 | 把一个主题做成带封面、目录、每章插画的 PDF 书 | MIT |  |
| [yunshengya/wechat-article](https://github.com/yunshengya/wechat-article) | 21 | 公众号 AI 写作工作流：选题、素材、框架、正文、标题、配图、排版 | 未声明 |  |
| [PPPPanda/contentPipe](https://github.com/PPPPanda/contentPipe) | 10 | 图文生产线插件：选题、证据包、写作、配图、排版、发布，每步可回退 | MIT | 自动发布 |
| [shawnseth94-dotcom/dada-skill](https://github.com/shawnseth94-dotcom/dada-skill) | 7 | 达达的公众号创作工具箱：钩子、定位、朋友圈、选题到标题封面 | 未声明 |  |
| [Yeadon8888/content-engineering-framework](https://github.com/Yeadon8888/content-engineering-framework) | 4 | 内容工程框架：选题、素材、表达、成文、口播到归档 | MIT |  |
| [timeyour/wechat-ops-sop](https://github.com/timeyour/wechat-ops-sop) | 2 | 公众号内容工厂 SOP：选题、写稿、配图、合规、发布、复盘 | MIT |  |

另见：[coreyhaines31/marketingskills](https://github.com/coreyhaines31/marketingskills)、[AzenYes/leaderai-media-toolkit](https://github.com/AzenYes/leaderai-media-toolkit)、[TanShilongMario/ArticleSkill](https://github.com/TanShilongMario/ArticleSkill)、[843645440/wechat-skill](https://github.com/843645440/wechat-skill)、[mileson/chaojifeng-video-content-creator](https://github.com/mileson/chaojifeng-video-content-creator)、[guzhezao/ai-content-skills](https://github.com/guzhezao/ai-content-skills)、[zjqjy/media-review](https://github.com/zjqjy/media-review)

<a id="cat-c"></a>

## 合集/索引

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [ComposioHQ/awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills) | 80,952 | 上千条 Claude skill 的综合目录，写作类只占一小部分 | 未声明 |  |
| [tmstack/awesome-persona-skills](https://github.com/tmstack/awesome-persona-skills) | 4,747 | 同事、老板、自己、女娲等人格 skill 的导航目录 | 未声明 | 真人蒸馏 |
| [xstongxue/best-skills](https://github.com/xstongxue/best-skills) | 3,264 | 通用 skill 合集，其中公众号写作 skill 带 9 种风格 | Apache-2.0 |  |
| [mohitagw15856/pm-claude-skills](https://github.com/mohitagw15856/pm-claude-skills) | 1,638 | 上千个职业 skill 的合集，内容类有标题、短视频脚本、事实核查和小红书 | MIT |  |
| [momozi1996/awesome-ai-persona-skills](https://github.com/momozi1996/awesome-ai-persona-skills) | 1,160 | 100 多个人格蒸馏 skill 的合集，自媒体博主和媒体占不少 | MIT | 真人蒸馏 |
| [kangarooking/kangarooking-skills](https://github.com/kangarooking/kangarooking-skills) | 784 | 袋鼠帝自用的 20 个工作流 skill，以生图和视觉为主 | 未声明 |  |
| [vivy-yi/xiaohongshu-skills](https://github.com/vivy-yi/xiaohongshu-skills) | 577 | 139 个 SKILL.md 组成的小红书运营知识库 | 未声明 |  |
| [nuwa-skills/awesome-nuwa](https://github.com/nuwa-skills/awesome-nuwa) | 526 | 女娲生成的人物思维 skill 索引 | MIT | 真人蒸馏 |
| [UnderleveledBuilder/awesome-social-media-skills](https://github.com/UnderleveledBuilder/awesome-social-media-skills) | 360 | 中文自媒体运营 skill 精选，覆盖国内外主要平台 | CC0-1.0 |  |
| [wwwzhouhui/skills_collection](https://github.com/wwwzhouhui/skills_collection) | 302 | 个人 Claude Code skill 合集，含无依赖的公众号排版 | 未声明 |  |
| [misshiding/human-distillation-skills](https://github.com/misshiding/human-distillation-skills) | 234 | 人格蒸馏 skill 的 awesome 列表，按自己、身边人、名人分类 | 未声明 | 真人蒸馏 |
| [idiotLeoLYJ/Daliu-Awesome-Skills](https://github.com/idiotLeoLYJ/Daliu-Awesome-Skills) | 151 | 大刘的中文 skill 合集，以编程和工具为主，写作相关较少 | 未声明 |  |
| [1sh1ro/awesome-xiaohongshu-skills](https://github.com/1sh1ro/awesome-xiaohongshu-skills) | 4 | 小红书相关 skill、CLI、MCP 的分类目录 | 未声明 |  |

另见：[anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins)、[KKKKhazix/khazix-skills](https://github.com/KKKKhazix/khazix-skills)、[aaron-he-zhu/aaron-marketing-skills](https://github.com/aaron-he-zhu/aaron-marketing-skills)、[alchaincyf/huashu-skills](https://github.com/alchaincyf/huashu-skills)、[Pluviobyte/rnskill](https://github.com/Pluviobyte/rnskill)、[chujianyun/skills](https://github.com/chujianyun/skills)、[OpenClaudia/openclaudia-skills](https://github.com/OpenClaudia/openclaudia-skills)、[social-media-skills/skills](https://github.com/social-media-skills/skills)、[Luyu2026/Skill-Bible](https://github.com/Luyu2026/Skill-Bible)、[lovstudio/skills](https://github.com/lovstudio/skills)、[getedgehq/skills](https://github.com/getedgehq/skills)

<a id="cat-g"></a>

## AI 生成检测

| 仓库 | ★ | 一句话 | 协议 | 风险 |
|---|---|---|---|---|
| [YuchuanTian/AIGC_text_detector](https://github.com/YuchuanTian/AIGC_text_detector) | 486 | ICLR 2024 的中英文 AIGC 检测模型，v3 面向新一代大模型 | Apache-2.0 |  |
| [baoguangsheng/fast-detect-gpt](https://github.com/baoguangsheng/fast-detect-gpt) | 445 | 零样本 AI 文本检测，依据条件概率曲率判断 | MIT |  |
| [ahans30/Binoculars](https://github.com/ahans30/Binoculars) | 440 | 用两个语言模型对照的零样本 LLM 文本检测 | BSD-3-Clause |  |
| [Jiaqi-Chen-00/ImBD](https://github.com/Jiaqi-Chen-00/ImBD) | 266 | 专门检测被机器改写过的文本，先模仿机器风格再判断 | Apache-2.0 |  |
| [faruheaisha/writing-loop](https://github.com/faruheaisha/writing-loop) | 8 | 中文写作质检：腔调扫描、本地 AI 检测分段定位、带守卫的改写 | GPL-3.0（Copyleft） |  |
| [ZimingADR/zhuque-skill](https://github.com/ZimingADR/zhuque-skill) | 5 | 调用朱雀官方接口，报告人写、AI、疑似 AI 三类占比和高风险段落 | MIT |  |
| [fuyi-git/xiaoyu-chinese-ai-detect](https://github.com/fuyi-git/xiaoyu-chinese-ai-detect) | 3 | 晓语：本地 CPU 跑的中文 AI 文本检测，按 500 字窗口滑动打分 | Apache-2.0 |  |
| [byteee-com/zhuque-ai-detect-skill](https://github.com/byteee-com/zhuque-ai-detect-skill) | 1 | 调用腾讯朱雀官方接口检测文本和图片，隐私设计较规范 | MIT |  |

## 维护

- 数据源是同目录的 `awesome-content-skills.json`，改完运行 `node catalog/render-readme.mjs` 重新生成本文件，不要手改 README。
- 每条按主类放进一个分类，兼有的分类列在该节的「另见」里。
- 想推荐新仓库或报告失效链接，欢迎提 issue 或 PR。
