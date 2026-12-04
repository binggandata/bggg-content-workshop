---
name: bggg-creator-research
description: 内容流水线素材引擎 — 多平台热点检索与并发关键词/URL 深度调研。集成 20+ 平台 API 检索引擎（含中文 7 平台三级降级）和 Chrome CDP 浏览器自动化双引擎，API 失败自动降级到浏览器。小红书支持图文轮播穿透 + 多模态分析。
version: 1.2.0
metadata:
  author: bggg
  category: content-pipeline
  requires: python3, node
  env:
    optional:
      - SCRAPECREATORS_API_KEY
      - XAI_API_KEY
      - BRAVE_API_KEY
      - EXA_API_KEY
      - OPENROUTER_API_KEY
      - WEIBO_ACCESS_TOKEN
      - ZHIHU_COOKIE
      - TIKHUB_API_KEY
      - DOUYIN_API_KEY
      - WECHAT_API_KEY
      - BAIDU_API_KEY
---

# bggg-creator-research — 素材调研引擎

## 概述

bggg-creator-research 是微信公众号内容流水线的调研前置模块，提供两种调研模式：

1. **热点检索**（`/research-hotspot`）— 自动化流水线，输入话题，并行搜索 Reddit / X / YouTube / HN / Polymarket / TikTok / Instagram / 小红书 / 微博 / B站 / 知乎 / 抖音 / 百度 / 头条 / 微信公众号等 20+ 平台，输出结构化研究报告
2. **并发检索**（`/research-search`）— 用户给定 URL 列表或关键词，通过 Chrome CDP 浏览器并行打开多个 tab 进行深度检索

**核心特性：三引擎 + 自动降级。** 热点检索优先走 API 引擎（快速、轻量），API 失败时降级到 Playwright 浏览器自动化（中文平台）或 CDP 浏览器引擎（海外平台），最后兜底公开接口。中文平台（微博 / B站 / 知乎 / 抖音 / 百度 / 头条 / 微信）采用三级降级策略：API → Playwright → 公开接口，大部分零配置即可使用。

本技能完全自包含，不依赖其他 skill。

### 中文平台覆盖（v1.2.0 新增）

| 平台 | 免费可用 | API Key | 降级策略 |
|------|---------|---------|---------|
| 🔴 微博 | ✅ 公开移动端接口 | WEIBO_ACCESS_TOKEN（可选） | API → Playwright → m.weibo.cn |
| 📺 B站 | ✅ 公开搜索 API | 无需 | 公开 API → Playwright 备用 |
| 💬 知乎 | ✅ 公开搜索 API | ZHIHU_COOKIE（可选，提升质量） | 公开 API → Playwright 备用 |
| 🎵 抖音 | ✅ 公开接口 | TIKHUB_API_KEY（可选） | API → Playwright XHR 拦截 → 公开接口 |
| 🔵 百度 | ✅ 公开搜索 | BAIDU_API_KEY（可选） | API → 公开搜索 → Bing 兜底 |
| 📰 头条 | ✅ 公开接口 | 无需 | 公开接口 + 热榜 |
| 💚 微信 | 搜狗兜底 | WECHAT_API_KEY（推荐） | API → 搜狗微信搜索 |

## 触发条件

- 用户调用 `/bggg-creator-research`、`/research-hotspot`、`/research-search`、`/research-xhs`
- bggg-creator 编排器分派研究任务
- 用户要求「调研」「搜热点」「帮我查一下 XX 各平台在讨论什么」
- 用户要求「搜小红书」「查小红书」「小红书上怎么说」
- 用户给出 URL 列表或关键词列表要求并发检索

## 前置准备

不论哪种模式，启动前：

1. 确认研究主题和目标账号（如有）
2. 确认输出路径（默认 `02_Research/每日热点/YYYY-MM-DD.md`）
3. 如果用户的请求服务于某篇文章选题，记录关联信息

---

## 模式一：热点检索 `/research-hotspot`

用于话题级多平台舆情扫描，自动化完成「搜索 → 合成 → 输出报告」全流程。

### 1.1 意图解析

解析用户输入，提取以下变量：

- **TOPIC**：调研主题（如「AI agents」「跨境电商选品」）
- **QUERY_TYPE**：NEWS（新闻动态）/ RECOMMENDATIONS（推荐列表）/ COMPARISON（对比）/ GENERAL（综合）
- **DAYS**：回看天数（默认 7，可通过 `--days=N` 指定）
- **TARGET_ACCOUNT**：服务的公众号账号（如有）

显示解析结果后再开始执行：

```
开始调研「{TOPIC}」，覆盖 Reddit / X / YouTube / HN / Polymarket / 微博 / B站 / 知乎 / 抖音 / 百度 / 头条 / 微信 等平台，回看 {DAYS} 天。

解析：
- 主题：{TOPIC}
- 类型：{QUERY_TYPE}
- 目标账号：{TARGET_ACCOUNT or "通用"}
```

### 1.2 执行 API 研究引擎

**前台执行，5 分钟超时。**

```bash
SKILL_ROOT="<本 SKILL.md 所在目录的绝对路径>"
python3 "${SKILL_ROOT}/scripts/hotspot-engine/hotspot.py" "$TOPIC" \
  --emit=compact \
  --no-native-web \
  --days=$DAYS \
  --save-dir=02_Research/_cache
# Windows 上 python3 不存在时用 python 或 py
```

`--save-dir` 是原始结果的缓存目录，相对写作库根目录。脚本按优先级读 API key：环境变量 > 项目的 `.claude/bggg-research.env` > `$CW_SECRETS_DIR/research.env`（默认家目录下 `.content-workbench/secrets/research.env`）> `~/.config/bggg-research/.env`，并行搜索配了 key 的平台。没配 key 的平台跳过，不要让用户把 key 贴进对话。

**中文平台搜索（`--search` 参数）：** 如果只需要搜索部分平台，用 `--search weibo,bilibili,toutiao` 指定。中文平台（微博/B站/知乎/抖音/百度/头条/微信）的执行与 Reddit/X 独立，`sources` 变量不影响中文平台的运行。已修复 v1.2.0 中 `sources == "web"` 分支提前 return 导致中文平台被跳过的 bug。

**完整读取输出。** 输出包含多个数据段：Reddit / X / YouTube / TikTok / Instagram / HN / Polymarket / Web / 微博 / B站 / 知乎 / 抖音 / 微信 / 百度 / 头条。每个段落都必须读取。

### 1.2.1 增量保存（防中断）

**铁律：每提取 10 条内容，立即追加写入调研报告文件。**

- 不等全部平台跑完再写文件 — 长时间调研随时可能因 context 耗尽、网络中断、验证码拦截而中断
- 每批次用 `Edit` 工具追加到报告末尾（替换占位符 `（继续提取中...每 10 条保存一次）`）
- 首次写入时先创建文件、写好 frontmatter 和 `## 重要发现` 占位，后续批量追加
- 调研完成后再回头补充 `## 重要发现` 和 `## 趋势关键词` 总结

### 1.3 WebSearch 补充

API 引擎完成后，用 WebSearch 工具补充博客、新闻、教程等 Web 内容：

- **NEWS 类型**：搜索 `{TOPIC} news 2026`、`{TOPIC} announcement update`
- **RECOMMENDATIONS 类型**：搜索 `best {TOPIC} recommendations`、`most popular {TOPIC}`
- **GENERAL 类型**：搜索 `{TOPIC} 2026`、`{TOPIC} discussion`
- **COMPARISON 类型**：搜索 `{TOPIC_A} vs {TOPIC_B} comparison 2026`

排除 reddit.com、x.com、twitter.com（已被 API 引擎覆盖）。

### 1.4 降级判断

检查 API 引擎输出，逐平台判断是否需要 CDP 降级：

| 降级触发条件 | 示例 |
|-------------|------|
| 脚本 stderr 含该平台 error/timeout | `YouTube search timed out after 90s` |
| 该平台返回 0 条结果 | X: 0 posts（API key 未配置） |
| 脚本整体退出码非 0 | Python 异常导致中断 |

**仅对失败的平台降级，成功平台保留 API 结果。** 小红书例外：始终通过 CDP 执行（详见 Section 5.5）。

如有平台需要降级，进入 Section 3（CDP 降级流程）。

### 1.5 综合与输出

**信息源权重：**
- Reddit / X：最高（有 upvotes、likes 等互动信号）
- YouTube：高（有 views、transcript 内容）
- TikTok / Instagram：高（有播放量、病毒传播信号）
- 微博：最高（中文舆情第一源，转发/评论/点赞三重互动）
- B站：高（视频内容 + 弹幕互动，年轻用户观点风向标）
- 知乎：高（深度讨论、专业观点，赞同数是质量信号）
- 抖音：高（短视频热点趋势，播放量+互动信号）
- 小红书：高（有点赞 + 收藏 + 评论三重互动信号，图文多模态内容；对消费、生活方式、出海选品类话题尤其有价值）
- Polymarket：最高信号（真金白银的赌注）
- HN：高（开发者社区深度讨论）
- 百度 / 头条 / 微信：中等（搜索结果 + 资讯，无互动数据）
- Web：较低（无互动数据）

**跨平台交叉信号最强。** 同一事件出现在多个平台上的，优先报道。

**引用规则：**
- 优先引用 @handles（X）、r/subreddit（Reddit）、频道名（YouTube）
- 不粘贴原始 URL，用来源名称替代
- Polymarket 必须含具体赔率和变动方向

**保存报告** 到 `02_Research/每日热点/YYYY-MM-DD.md`（或用户指定路径）。

输出格式见 Section 4（输出规范）。

---

## 模式二：并发检索 `/research-search`

用户给定 URL 列表或关键词列表，通过 Chrome CDP 浏览器并行深度检索。

### 2.1 输入解析

接受以下输入形式：
- URL 列表：`https://a.com, https://b.com, https://c.com`
- 关键词列表：`AI agents, Claude Code, Cursor`
- 混合：`https://a.com, AI agents, https://b.com`

解析为独立的调研目标列表。

### 2.2 CDP 环境启动

```bash
node "${SKILL_ROOT}/scripts/cdp/check-deps.mjs"
```

未通过时引导用户：
- **Node.js 22+**：必需（使用原生 WebSocket）
- **Chrome remote-debugging**：在 Chrome 地址栏打开 `chrome://inspect/#remote-debugging`，勾选 "Allow remote debugging for this browser instance"

检查通过后提示：

```
温馨提示：部分站点对浏览器自动化操作检测严格，存在账号封禁风险。已内置防护措施但无法完全避免，继续操作即视为接受。
```

### 2.3 工具选择策略

根据目标类型选择最优工具：

| 场景 | 工具 |
|------|------|
| 搜索摘要或关键词结果 | **WebSearch** |
| URL 已知，提取特定信息 | **WebFetch** |
| URL 已知，需原始 HTML | **curl** |
| 需登录态、反爬平台（小红书、微信等） | **浏览器 CDP** |
| 需要交互操作（点击、滚动、填表） | **浏览器 CDP** |

**Jina**（可选）：`r.jina.ai/{url}` 将网页转 Markdown，节省 token，限 20 RPM。适合文章/文档类页面。

### 2.4 并行子 Agent 分派

任务包含多个独立调研目标时，分派子 Agent 并行执行：

- 每个子 Agent 创建自己的后台 tab（`/new`），独立操作，完成后关闭（`/close`）
- 所有子 Agent 共享同一个 Chrome + 同一个 CDP Proxy（端口 3456），通过不同 targetId 操作不同 tab，无竞态风险
- 子 Agent 返回摘要给主 Agent，原始抓取内容不进入主 Agent 上下文

**子 Agent 权限约束（2026-04-18 实测）：**

> **子 Agent 大概率无法使用 Bash 工具。** 所有需要 `curl` 的 CDP 操作（`/new`、`/eval`、`/scroll`、`/screenshot`、`/clickAt`、`/close`）必须在主进程中直接执行。子 Agent 仅适用于不依赖 Bash 的任务（如 WebFetch 抓取公开页面、文本分析与总结）。如果子 Agent 报告 Bash 权限被拒，不要重试 — 回到主进程执行。

**子 Agent Prompt 原则：**
- 描述**目标**（「获取」「调研」「了解」），不指定具体手段（避免「搜索」「抓取」）
- 子 Agent 有自主判断工具选择的能力
- **不要在 prompt 中指示子 Agent 使用 curl 或 CDP** — 它没有 Bash 权限

**分治判断：**

| 适合分治 | 不适合分治 |
|----------|-----------|
| 目标相互独立 | 目标有依赖关系 |
| 每个子任务量足够大 | 简单单页查询 |
| ~~需要 CDP 浏览器~~ **不需要 Bash** | 需要 CDP 浏览器操作 |

### 2.5 结果聚合

收集所有子 Agent 返回的摘要，去重后结构化输出。格式与热点报告统一（见 Section 4）。

---

## Section 3：CDP 降级流程

当 API 引擎对某平台失败时，用 Chrome CDP 浏览器直接访问该平台搜索页面提取数据。

### 3.1 CDP 启动

如果尚未启动 CDP，执行：

```bash
node "${SKILL_ROOT}/scripts/cdp/check-deps.mjs"
```

### 3.2 平台搜索入口映射

| 失败源 | CDP 入口 URL | 提取策略 |
|--------|-------------|---------|
| Reddit | `https://www.reddit.com/search/?q={topic}&sort=relevance&t=month` | `main` 元素 innerText 提取 AI Answers + Posts 列表；帖子链接 `a[href*="/comments/"]`；详情页直接 innerText |
| X/Twitter | `https://x.com/search?q="{topic}"+(keyword1+OR+keyword2)&src=typed_query&f=top` | 需登录态；`article` 元素 innerText 提取推文；`f=top` 热门 / `f=live` 最新 |
| YouTube | `https://www.youtube.com/results?search_query={topic}&sp=CAI%253D` | 提取视频标题 + 观看数 + 频道名 + 链接 |
| TikTok | `https://www.tiktok.com/search?q={topic}` | 滚动加载，提取视频描述 + 播放数 |
| Instagram | `https://www.instagram.com/explore/tags/{topic}/` | 需登录态，提取帖子内容 |
| HN | `https://hn.algolia.com/?q={topic}&sort=byDate&dateRange=pastMonth` | 直接 API 可达，通常不需 CDP |
| Polymarket | `https://polymarket.com/search?query={topic}` | 提取市场名称 + 赔率 + 交易量 |
| 小红书 | `https://www.xiaohongshu.com/search_result?keyword={topic}&source=web_search_result_notes` | **默认 CDP**：搜索页内模态弹窗提取。详见 Section 5.5 |
| 微博 | `https://m.weibo.cn/search?containerid=100103type%3D1%26q%3D{topic}` | **用移动端不用桌面端**。免登录，innerText 提取。桌面端 s.weibo.com 会弹登录弹窗 |
| B站 | `https://search.bilibili.com/all?keyword={topic}&order=totalrank` | 通常不需要 CDP — 公开 API `api.bilibili.com/x/web-interface/search/type` 免登录返回 JSON |
| 抖音 | `https://www.douyin.com/search/{topic}?type=video` | 反爬最严格。首次导航可能丢失搜索词，需二次 `/navigate`。推荐截图+视觉分析 |
| 头条 | `https://so.toutiao.com/search?keyword={topic}` | API 对小众话题返回 null，CDP 搜索页更可靠。热榜 API 稳定 |
| YouTube | `https://www.youtube.com/results?search_query={topic}&sp=CAI%253D` | 通常不需要 CDP — hotspot.py 用 yt-dlp 搜索，零配置 |
| 知乎 | `https://www.zhihu.com/search?type=content&q={topic}` | **必须登录**。未登录弹登录弹窗遮挡内容，搜索词丢失。CDP 需 Chrome 已登录知乎 |

**中文平台 CDP 降级经验（2026-04-18 实测）：**
- **微博**：永远用 m.weibo.cn（移动端），不用 s.weibo.com（桌面端）。移动端免登录且结构简单
- **B站**：公开 API 最可靠，CDP 几乎不需要。注意 `play` 字段返回中文数字（如 `1.2万`）
- **抖音**：最难平台。无 TIKHUB_API_KEY 时三级降级全部可能失败，CDP 是最后手段
- **头条**：API 的 `data` 字段可能是 `null`（不是空列表），Python 中 `.get("data", [])` 不安全，必须用 `(data.get("data") or [])`
- **知乎**：搜索强制登录，API 返回 400。如果 CDP 中 Chrome 未登录知乎，只能跳过
- **YouTube**：yt-dlp 是主力，CDP 几乎不需要

**Twitter 搜索技巧（2026-04-18 实测）：**
- 用双引号精确匹配关键词：`"claude code"` 而非 `claude code`
- 用 OR 组合多个业务关键词：`(amazon OR shopify OR ecommerce)`
- 简单搜索如 `Claude Code ecommerce` 返回大量无关结果（被 Claude 品牌推文淹没）

**Reddit 搜索技巧（2026-04-18 实测）：**
- 搜索结果页有 AI 生成的 Answers 区（综合多帖子），内容质量高
- 右侧栏显示相关社区（如 r/ecommerce, r/AmazonSeller），可作为后续深入调研的入口
- 帖子详情页直接用 `main.innerText` 提取完整正文 + 评论树

### 3.3 执行流程

对每个需降级的平台：

1. `curl -s "http://localhost:3456/new?url={入口URL}"` → 获取 `targetId`
2. 等待页面加载：`curl -s "http://localhost:3456/info?target={ID}"` 确认 readyState
3. 滚动触发懒加载：`curl -s "http://localhost:3456/scroll?target={ID}&direction=bottom"`
4. 用 `/eval` 执行 JS 提取数据（标题、互动数、链接等）
5. 关闭 tab：`curl -s "http://localhost:3456/close?target={ID}"`

多个平台可并行降级（不同 tab 不同 targetId）。

### 3.4 数据格式对齐

CDP 提取的数据必须格式化为与 API 引擎相同的结构，以便无缝合并到综合报告中。

每条数据应包含：
- 平台标识（Reddit / X / YouTube / ...）
- 标题或内容摘要
- 互动数据（upvotes / likes / views / comments）
- 来源链接
- 时间（如有）

### 3.5 登录判断

CDP 天然携带用户 Chrome 登录态。如果目标内容无法获取，判断是否因未登录：
> 「当前页面在未登录状态下无法获取 [具体内容]，请在你的 Chrome 中登录 [网站名]，完成后告诉我继续。」

登录完成后直接刷新页面继续，无需重启 Proxy。

---

## Section 4：输出规范

### 4.1 热点报告格式

```markdown
---
date: YYYY-MM-DD
type: {weekly-ai-hotspot | daily-research | keyword-research}
sources: Reddit, X, YouTube, HN, Polymarket, TikTok, 小红书, Web
coverage: YYYY-MM-DD ~ YYYY-MM-DD
topic: {研究主题}
account: {目标账号，如有}
---

# {主题} 热点周报 | {起始日期} - {结束日期}

## 核心发现

1. **{发现 1}** — {1-2 句描述，带来源引用}
2. **{发现 2}** — ...
3. ...（3-5 条）

## 各平台热点详情

### Reddit 热议

**{帖子标题}** — r/{sub} | {N} 赞 | {N} 评论
- 最高赞评论（{N} 赞）：「{内容}」
- {洞察 1}
- {洞察 2}

### X/Twitter 讨论
{...}

### YouTube 内容
{...}

### Hacker News 热门

| 标题 | 热度 | 评论数 |
|------|------|--------|
| {标题} | {N} 分 | {N} 条 |

### Polymarket 预测市场

| 市场 | 领先者 | 赔率 | 交易量 |
|------|--------|------|--------|
| {市场名} | {选项} | {N}% | ${N} |

### 小红书热议

**{笔记标题}** — @{作者} | {N} 赞 | {N} 藏 | {N} 评 | {N} 张图
- {正文摘要}
- 标签: {#tag1} {#tag2}
- 热门评论（{N} 赞）：「{内容}」
- 图片洞察：{视觉分析摘要，如有}

### 科技媒体报道
{...}

## 趋势关键词

- **{关键词 1}** — {简要说明}
- **{关键词 2}** — ...

---
数据来源：Reddit ({N} threads, {N} upvotes) | X ({N} posts, {N} likes) | YouTube ({N} videos) | HN ({N} stories, {N} points) | Polymarket ({N} markets) | 小红书 ({N} 笔记, {N} 赞) | 微博 ({N} 条, {N} 转发) | B站 ({N} 视频, {N} 播放) | 抖音 ({N} 视频, {N} 赞) | Web ({N} pages)
```

### 4.2 输出路径

| 模式 | 默认路径 | 可自定义 |
|------|---------|---------|
| 热点检索 | `02_Research/每日热点/YYYY-MM-DD.md` | 是 |
| 话题专项 | `02_Research/每日热点/YYYY-MM-DD-{topic-slug}.md` | 是 |
| 并发检索 | `02_Research/{用户指定目录}/{topic-slug}.md` | 是 |

### 4.3 统计块格式

报告末尾的统计块使用树状格式（只列有结果的平台，0 结果的平台省略）：

```
---
✅ 调研完成！
├─ 🟠 Reddit: {N} threads │ {N} upvotes │ {N} comments
├─ 🔵 X: {N} posts │ {N} likes │ {N} reposts
├─ 🔴 YouTube: {N} videos │ {N} views
├─ 🟡 HN: {N} stories │ {N} points │ {N} comments
├─ 📊 Polymarket: {N} markets │ {核心赔率摘要}
├─ 📕 小红书: {N} 篇笔记 │ {N} 赞 │ {N} 藏 │ {N} 评 │ {N} 张图片
├─ 🔴 微博: {N} 条微博 │ {N} 转发 │ {N} 评论 │ {N} 赞
├─ 📺 B站: {N} 个视频 │ {N} 播放 │ {N} 弹幕
├─ 🎵 抖音: {N} 个视频 │ {N} 赞 │ {N} 评论
├─ 📰 头条: {N} 条资讯
├─ 🌐 Web: {N} pages — {来源名1}, {来源名2}, ...
└─ 🔧 降级: {N} 个平台通过 CDP 浏览器补充
---
```

---

## Section 5：浏览器 CDP 操作参考

通过 CDP Proxy 直连用户日常 Chrome，天然携带登录态。

### 5.1 Proxy API 速查

```bash
# 列出 tab
curl -s http://localhost:3456/targets

# 新建后台 tab
curl -s "http://localhost:3456/new?url=URL"

# 页面信息
curl -s "http://localhost:3456/info?target=ID"

# 执行 JS
curl -s -X POST "http://localhost:3456/eval?target=ID" -d 'JS_EXPRESSION'

# 点击元素（JS click）
curl -s -X POST "http://localhost:3456/click?target=ID" -d 'CSS_SELECTOR'

# 真实鼠标点击（CDP 级别，算用户手势）
curl -s -X POST "http://localhost:3456/clickAt?target=ID" -d 'CSS_SELECTOR'

# 滚动
curl -s "http://localhost:3456/scroll?target=ID&direction=bottom"

# 截图
curl -s "http://localhost:3456/screenshot?target=ID&file=/tmp/shot.png"

# 导航
curl -s "http://localhost:3456/navigate?target=ID&url=URL"

# 关闭 tab
curl -s "http://localhost:3456/close?target=ID"
```

### 5.2 浏览哲学

**目标导向，边看边判断。** 四阶段循环：

1. **定义成功标准**：什么算完成？需要什么信息？
2. **选择起点**：根据平台特征选最可能直达的方式
3. **过程校验**：每一步结果都是证据，路径不对就调整
4. **完成判断**：对照成功标准确认完成，不过度操作

### 5.3 技术要点

- DOM 中存在大量已加载但未展示的内容（折叠区块、轮播非当前帧等），可通过 `/eval` 直接提取
- Shadow DOM 和 iframe 需要递归遍历穿透
- `/scroll` 到底部触发懒加载，提取图片 URL 前需先滚动
- 短时间密集 `/new` 可能触发反爬
- 站点内交互产生的链接天然携带完整上下文，比手动构造 URL 更可靠

### 5.4 详细 API 参考

需要更详细的 CDP API 文档时，读取 `references/cdp-api.md`。

### 5.5 站点经验

操作中积累的站点经验存储在 `references/site-patterns/` 下，按域名命名。确定目标网站后，先检查是否有已有经验文件。

CDP 操作成功后，如发现值得记录的新模式（URL 结构、反爬行为、有效策略），主动写入对应站点经验文件。

---

## Section 5.5：小红书专项检索 `/research-xhs`

独立入口，可单独调用，也被热点检索自动调用。小红书是图文并重的社区，核心差异化能力在于**轮播图穿透 + 多模态分析**。

### 5.5.1 触发条件

满足以下任一条件时执行小红书检索：

- 用户显式调用 `/research-xhs {关键词}`
- 热点检索中小红书 API（xiaohongshu_api.py）返回失败或 0 结果
- 热点检索中用户话题涉及消费、生活方式、出海选品、美妆、旅行、育儿等小红书优势领域
- 并发检索中目标 URL 包含 xiaohongshu.com 或 xhslink.com

### 5.5.2 执行流程

**Step 1 — CDP 环境就绪**

确认 CDP Proxy 运行中（同 Section 3.1）。小红书要求登录态，CDP 天然继承用户 Chrome 的小红书登录。

**Step 2 — 搜索并提取笔记列表**

```bash
# 打开搜索结果页
curl -s "http://localhost:3456/new?url=https://www.xiaohongshu.com/search_result?keyword=$(python3 -c "import urllib.parse;print(urllib.parse.quote('$KEYWORD'))")&source=web_search_result_notes"
```

等待页面加载完成后，滚动 2-3 次触发懒加载，然后通过 `/eval` 提取笔记卡片列表（标题、作者、点赞数、noteId）。

**提取上限：Top 10-15 篇笔记。** 不贪多，避免触发反爬。

**Step 3 — 逐篇深入提取（搜索页内模态弹窗模式）**

> **重要（2026-04-18 实测）：不要导航到 `/explore/{noteId}`。** 直接 URL 会被 302 到首页（xsec_token 问题）。正确方式是在搜索结果页内触发 SPA 模态弹窗。

对每篇笔记，**在搜索结果页 tab 内**执行：

1. **定位并点击笔记**：通过 `/eval` 找到目标 `section.note-item`，触发点击打开模态弹窗

   ```javascript
   // 方法 A：link.click()（最可靠）
   const link = section.querySelector('a.cover');
   if (link) link.click();

   // 方法 B：MouseEvent dispatch（部分笔记需要）
   const img = section.querySelector('img');
   ['mousedown','mouseup','click'].forEach(t => {
     img.dispatchEvent(new MouseEvent(t, {bubbles:true, cancelable:true, view:window}));
   });

   // 方法 C：CDP 级真实点击（兜底）
   // curl -s -X POST "http://localhost:3456/clickAt?target={ID}" -d "section.note-item:nth-of-type({N}) a.cover"
   ```

   三种方法按 A → B → C 顺序尝试。如果点击后 3 秒内模态未出现（页面未变化），换下一种方法。

2. **等待 3 秒后提取内容**：模态弹窗的右侧面板包含完整笔记文本

   ```javascript
   // 提取完整文本（标题+正文+标签+评论全部在内）
   const panel = document.querySelector('.interaction-container') || document.querySelector('.note-container');
   const fullText = panel ? panel.innerText : '';
   ```

   这是最可靠的提取方式，一次性获取标题、正文、标签、日期、互动数据和评论。

3. **如需图片内容**：截图 + 视觉分析

   ```bash
   curl -s "http://localhost:3456/screenshot?target={ID}&file=/tmp/xhs-note-{N}.png"
   sips -Z 1400 /tmp/xhs-note-{N}.png --out /tmp/xhs-note-{N}s.png
   # macOS 用 sips；Windows / Linux 没有 sips 时跳过这一步直接读原图，或装 ImageMagick 用 magick <in> -resize 1400x1400 <out>；/tmp 在 Windows 上换成 %TEMP%
   # 然后用 Read 工具读取缩小后的截图进行视觉分析
   ```

4. **关闭模态**：

   ```javascript
   document.querySelector('.close-circle').click();
   ```

5. **笔记之间间隔 2-3 秒。**

**提取热门评论**：模态面板的 innerText 已包含评论区内容。如需滚动加载更多评论，对 `.note-container` 执行 `scrollTop += 800`。

**Step 4 — 图片下载与多模态分析（可选）**

当话题涉及视觉内容（产品设计、穿搭、装修、数据图表等），下载高清图片到临时目录并进行视觉分析：

```bash
mkdir -p /tmp/xhs-images/{noteId}
curl -o /tmp/xhs-images/{noteId}/img_{i}.webp "{imageUrl}"
```

用 Read 工具读取图片进行视觉分析，提取信息后删除临时文件。

对于纯文字类话题（科技资讯、经验分享等），跳过图片下载，只记录图片数量。

**Step 5 — 主题式综合（吸收自 B skill 的核心模式）**

**不按笔记逐篇罗列，按主题重新组织。** 这是小红书调研区别于其他平台的关键：

- 将多篇笔记的内容按主题归类（如「优点」「缺点」「使用场景」「替代方案」）
- 合并重复观点，保留差异化洞察
- 评论中的有价值观点提炼后融入主题，不单独列出
- 图片洞察融入对应主题段落

### 5.5.3 小红书数据格式

```
**XHS{N}** (score:{互动分}) @{作者} [{点赞}赞, {收藏}藏, {评论}评]
  {标题}
  {正文摘要（前200字）}
  标签: {#tag1} {#tag2}
  https://www.xiaohongshu.com/explore/{noteId}
  💬 热门评论 ({赞数} 赞): "{评论内容}"
  图片: {N} 张 | {视觉分析摘要，如有}
```

**互动分计算：** `score = likes * 1.0 + collects * 1.5 + comments * 2.0`
（收藏和评论权重高于点赞，反映小红书社区「收藏 = 认可」的行为特征）

### 5.5.4 异常处理

| 异常 | 处理 |
|------|------|
| 搜索页提示登录 | 暂停，提示用户在 Chrome 中登录小红书，完成后继续 |
| 滑块验证码 | 暂停，提示用户手动完成验证，完成后继续 |
| 笔记详情页 404 | 跳过该笔记，继续下一篇 |
| 图片 URL 无法下载 | 记录失败，不阻塞主流程 |
| 选择器失效（前端版本变更） | 用截图 + 视觉分析定位正确元素，更新站点经验文件 |

### 5.5.5 站点经验

操作中发现的新模式（URL 变化、选择器更新、反爬行为）须写入 `references/site-patterns/xiaohongshu.com.md`。每次执行前先读取该文件。

---

## Section 6：安全与权限

**本技能的行为：**
- 向 ScrapeCreators API 发送搜索请求（Reddit / TikTok / Instagram）
- 向 Twitter GraphQL / xAI API 发送搜索请求（X）
- 向 Algolia HN Search API 发送搜索请求（HN，免费无 auth）
- 向 Polymarket Gamma API 发送搜索请求（免费无 auth）
- 本地运行 yt-dlp 搜索 YouTube（无 API key）
- 通过 CDP Proxy 连接用户日常 Chrome 浏览器（仅创建后台 tab，不触碰用户 tab）
- 通过 CDP 浏览器访问小红书搜索页和笔记详情页，下载公开图片到本地临时目录
- 将研究报告保存为本地 Markdown 文件

**本技能不会：**
- 在任何平台发帖、点赞、关注或修改内容
- 访问用户的私信、私有群组或非公开内容
- 将 API key 写入输出文件或发送给第三方
- 在用户 Chrome 中进行任何破坏性操作

---

## Section 7：与流水线集成

bggg-creator-research 作为流水线的**前置调研模块**（Phase 0.5），为 bggg-creator-writer（Phase 1）提供素材。

**使用流程：**
1. 用户确定选题方向
2. 调用 `/research-hotspot {选题关键词}` 获取多平台热点数据
3. 报告保存到 `02_Research/`
4. bggg-creator-writer 在 Phase 1 起草时引用该报告中的数据、观点和来源

本技能只产出研究素材，不修改 `01_Accounts/` 下的任何文件。

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-research/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-research/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-research/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了产出（漏了平台、抓错了素材、报告结构不对）；或这次跑出了下次还能复用的做法。什么都没学到就不写，不凑数。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-research/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: general
- 经验：即梦这类国产工具的玩法素材以抖音和小红书为主，先跑这两个平台
- 依据：X 和 Reddit 两次都几乎没有结果
- 项目：无
```

  scope 写 `general`（换个号也成立）或 `account:<账号>`（只对这个号成立）。没有项目时「项目」写 `无`。时间用 `date '+%Y-%m-%d %H:%M'`。
- 不往本 skill 目录写任何记忆（内置 `memory/` 升级时会被整个替换）；也绝不直接改写作库里的 `LESSONS.md` 和 `accounts/*.md`。用户在工作台的经验收件箱里批准候选后，由工作台移过去。
- 交付时一句话告诉用户这次写了几条候选，没写就不提。

## 工作台模式

提示词里给了项目路径（`01_Accounts/{账号}/Drafts/{slug}/`）时按这个模式跑，路径都相对项目文件夹：

1. 读 `project.md` 的 frontmatter：`account`、`status`、`tags`、`topic`、`research`、`brief`、`context_dirs`。不改 `project.md`，状态和关联由工作台维护。
2. 读输入（存在才读）：
   - `topic` 指向的选题卡（`00_Topics/*.md`）
   - `Pipeline/00-plan.md`：SOP / 大纲
3. **建调研目录**：为项目新建调研时（或用户要「建一个调研库」），不再只写单个报告，按调研库结构建 `02_Research/{调研名}/`：

```
02_Research/{调研名}/
├─ research.md     来源清单 + 状态
└─ raw/            原文（只读）：每篇一个 .md，图片放 raw/img/，视频帧放 raw/frames/{来源编号}/
```

   - 每篇原文存成 `raw/{平台}-{短标题}.md`，开头写 frontmatter：`url`、`platform`、`author`、`date`、`fetched`（抓取时间）；正文是原文全文或转写，不改写。
   - 这次的热点报告或并发检索报告也放进 `raw/`（`raw/YYYY-MM-DD-热点报告.md`），在 research.md 里记为一个来源，类型写「报告」。
   - research.md 格式（和 bggg-creator-distill 共用，字段别改）：

```markdown
---
kind: research
title: 即梦 5.5
status: 收集中          # 收集中 | 待提炼 | 已提炼 | 需更新
created: 2026-11-10
updated: 2026-11-10 14:30
sources: 23
used_by: []            # 工作台维护，原样保留
---

# 即梦 5.5 · 来源清单

| # | 来源 | 平台 | 作者 | 日期 | 类型 | 文件 | 状态 | 用在 |
|---|---|---|---|---|---|---|---|---|
| S01 | [标题](https://...) | 公众号 | 作者 | 2026-11-08 | 文章 | raw/公众号-xxx.md | 待提炼 | |
```

   - 编号 `S01` 起连续，往已有调研里补素材时接着往后编，已有行不动；新来源状态都写 `待提炼`，抓完后文件 `status` 写 `待提炼`。
   - 抓完提示用户（或工作台）接着跑 bggg-creator-distill 做提炼；本 skill 不写 `kb/` 和 `00-索引.md`。
4. 这一模式下本 skill 在 `01_Accounts/` 里只做一件事：往项目的 `_runs/log.md` 追加日志。新调研目录要不要挂到项目上，由工作台或用户决定，不改 `project.md`。

5. 跑完在 `_runs/log.md` 末尾追加一行（文件或 `_runs/` 不存在就建），时间用 `date '+%Y-%m-%d %H:%M'`：

```
- 2026-11-10 14:30 | research | bggg-creator-research | 建调研 02_Research/即梦5.5：抓 23 篇原文进 raw/，待提炼
```
