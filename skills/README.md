# 内置 skill

工作台随程序分发的写作 skill。升级时整个 `skills/` 目录会被替换，所以这里**不放任何个人数据**：账号、密钥、用户自己攒的经验都在写作库或家目录里。

## 约定

**运行目录**：skill 运行时 cwd 是写作库根目录。文档里的路径（`01_Accounts/...`、`02_Research/...`、`00_Dashboard/...`）都相对写作库根目录。

**`{skills}`**：SKILL.md 命令里的 `{skills}` 指内置 skill 的根目录，也就是本 README 所在的目录（每个 SKILL.md 所在目录的上一级）。Agent 跑命令前换成绝对路径，路径有空格时加引号。

**账号**：skill 里不写死任何账号。「当前账号」一律指稿件 `project.md` 里的 `account`（没有项目就取用户点名的号），账号的信息从写作库读：

| 文件 | 内容 |
|---|---|
| `01_Accounts/{账号}/_account.md` | `name`、`audience`、`positioning`、`aliases`、`checks`、`wechat_alias`、`wechat_author` |
| `01_Accounts/{账号}/CLAUDE.md` | 写作人格、语气、选题边界 |
| `01_Accounts/{账号}/_style-guide.md` | 可执行的风格指南（配图配色、品牌水印、口癖等也写这里） |
| `01_Accounts/{账号}/_cover-style.md` 等 | 封面风格、提示词模板、参考图（bggg-creator-cover 用） |

**记忆**：

| 位置 | 谁写 | 内容 |
|---|---|---|
| `skills/<名字>/memory/LESSONS.md` | 随程序发布，只读 | 跟具体账号无关的通用经验 |
| `00_Dashboard/_workbench/skill-memory/<名字>/LESSONS.md` | 工作台（用户批准后） | 用户自己攒的通用经验 |
| `00_Dashboard/_workbench/skill-memory/<名字>/accounts/<账号>.md` | 工作台（用户批准后） | 按账号的经验 |
| `00_Dashboard/_workbench/skill-memory/<名字>/inbox.md` | skill 只追加 | 候选经验，等负责人在工作台确认 |

条目格式：`## L<n> [YYYY-MM-DD] 一句话（验证×n）`；候选格式见各 SKILL.md 的「记忆」一节。

**密钥**：不放在 skill 目录。按优先级：进程环境变量 > `$CW_SECRETS_DIR/*.env`（没设时是家目录下的 `.content-workbench/secrets/`，Windows 是 `%USERPROFILE%\.content-workbench\secrets\`）> skill 目录的 `.env`（兼容旧用法，见各自的 `.env.example`）。

**依赖安装**：`package.json` 和锁文件保留，`node_modules/` 不随包分发，首次用到时在对应 `scripts/` 目录里装（`bun install`）。

**Windows**：Claude Code 在 Windows 上用 Git Bash 跑命令，所以 SKILL.md 里的 `bash` 写法（`$VAR`、`\` 续行、`date '+%Y-%m-%d %H:%M'`、`find`、`curl`）照常能用。只有 macOS 才有的命令（`open`、`pbcopy`、`osascript`、`sips`、`stat -f`）在 SKILL.md 里都写了 Windows 的替代做法，脚本里能改的已经改成按系统分支。`python3` 不存在时用 `python` 或 `py`。

## skill 一览

| skill | 做什么 | 依赖 | 需要的密钥 / 登录 | Windows |
|---|---|---|---|---|
| bggg-creator | 流水线总编排：Writer → Critic → Editor → Scorer，加配图、排版、发布、封面 | 无（调子 skill） | 无 | 能直接用 |
| bggg-creator-topic | 选题：吃透主题、横向聚类、纵向拆系列、对标、裂变、按评分卡打分，出打分文件和选题清单；评分卡在 `references/scorecard.md` | python3（`scripts/score.py`） | 无 | 能直接用 |
| bggg-creator-research | 多平台热点检索（20+ 平台 API）+ Chrome CDP 深度调研 | python3（`requests`、`jieba` 可选，`playwright` 可选，`yt-dlp` 可选）、Node.js 22+、Chrome（开远程调试） | 全部可选：`OPENAI_API_KEY`、`XAI_API_KEY`、`GEMINI_API_KEY` / `GOOGLE_API_KEY`、`OPENROUTER_API_KEY`、`BRAVE_API_KEY`、`EXA_API_KEY`、`PARALLEL_API_KEY`、`SCRAPECREATORS_API_KEY`、`APIFY_API_TOKEN`、`TIKHUB_API_KEY`、`WEIBO_ACCESS_TOKEN`、`ZHIHU_COOKIE`、`BAIDU_API_KEY` / `BAIDU_SECRET_KEY`、`AUTH_TOKEN` / `CT0` 等；放 `$CW_SECRETS_DIR/research.env` 或 `~/.config/bggg-research/.env` | 基本能用；从浏览器自动读 cookie（`chrome_cookies.py`，走 macOS 钥匙串）和 setup wizard 自动 `brew install yt-dlp` 只在 macOS 生效，Windows 上手动配 key、`pip install yt-dlp` |
| bggg-creator-distill | 把调研目录的原文、帧笔记、转写稿提炼成 `kb/*.md` 和索引 | 无 | 无 | 能直接用 |
| bggg-creator-brief | 商单客户要求解析成 `_brief/要求清单.md` | 无（读 PDF / Word / 图片靠 Agent 自身能力） | 无 | 能直接用 |
| bggg-creator-context | 读项目挂的上下文文件夹和 Claude Code 会话，写 `_context/digest.md` | python3（`scripts/session_extract.py`） | 无 | 能直接用（会话路径映射已兼容 Windows 盘符和反斜杠） |
| bggg-creator-plan | 写 SOP / 大纲（`Pipeline/00-plan.md`） | 无 | 无 | 能直接用 |
| bggg-creator-mimic | 蒸馏参考博主的选题逻辑和表达风格，出风格画像 | 无 | 无 | 能直接用 |
| bggg-creator-writer | Phase 1 起草 | 无 | 无 | 能直接用 |
| bggg-creator-critic | Phase 2 七维度评审 | 无 | 无 | 能直接用 |
| bggg-creator-editor | Phase 3 按评审修改 | 无 | 无 | 能直接用 |
| bggg-creator-scorer | Phase 4 六维度终审评分和质量闸门 | 无 | 无 | 能直接用 |
| bggg-creator-illustrator | Phase 5 配图选型和生成（Mermaid / SVG / 信息图 / AI 插画） | Node.js + puppeteer（`npm i -g puppeteer`），Chrome 或 Edge 可选（没有就用 puppeteer 自带的 Chromium）；AI 插画走 banana | AI 插画需要 `BANANA_API_KEY` | 能直接用 |
| bggg-creator-infographic | HTML 信息图（全文摘要竖版 / 章节插图横版）并截图成 PNG | 同上；`html_to_png.sh` 是旧脚本，需要 bash | 无 | 能直接用（`.sh` 要在 Git Bash 里跑，优先用 `.js`） |
| bggg-creator-banana | 调 OpenAI 兼容的中转接口生成 Nano Banana 图片 | bun | `BANANA_API_KEY`（可选 `BANANA_API_URL`、`BANANA_MODEL`），放 `$CW_SECRETS_DIR/banana.env` | 能直接用 |
| bggg-creator-cover | 封面：读账号封面三件套，出 3 条差异化提示词，选定后调 banana 出图 | bun（经 banana） | `BANANA_API_KEY` | 能直接用 |
| bggg-creator-md2html | Phase 6 Markdown → 微信安全的富样式内联 HTML | Node.js | 无 | 能直接用（`--copy` 用 PowerShell `Set-Clipboard`） |
| bggg-creator-layout | 富排版（Markdown / zip / 飞书文档输入），可直接同步草稿 | Node.js；`unzip`（Windows 没有时用自带 `tar.exe`）；飞书输入要 `lark-cli`；`--publish` 要 bun | 同步草稿时同 html2wechat；飞书要 `lark-cli auth login` | 能直接用 |
| bggg-creator-html2wechat | Phase 7 上传图片、建公众号草稿 | bun | `WECHAT_{ALIAS}_APP_ID` / `WECHAT_{ALIAS}_APP_SECRET`（工作台 设置 → 账号 里填）；公众号后台要加 IP 白名单 | 能直接用（超 1MB 的图用 PowerShell System.Drawing 压缩） |
| bggg-creator-lark2md | 飞书云文档 → 本地 Markdown + 图片 | Node.js、`lark-cli`（`npm i -g @larksuite/cli`） | `lark-cli auth login` | 能直接用 |
| bggg-creator-md2X | Markdown → X Articles 草稿（只建草稿，不发布） | bun、Chrome（开远程调试并登录 X）、`playwright-core`（首次在 `scripts/` 下 `bun install`） | X 账号有 Articles 权限 | 脚本有 Windows 分支（PowerShell 剪贴板和粘贴、Playwright 兜底用 `Control+V`），未在 Windows 上实测 |
| bggg-creator-x | X / Twitter 推文写作、审阅、增长策略 | 无 | 无 | 能直接用 |
| bggg-creator-video | 短视频口播逐字稿全流程 | 无（调研时调 research） | 无 | 能直接用 |
| bggg-creator-review | 发布后复盘：读 `_data/数据分析表_*.csv` 算基线和倍数，出复盘报告和选题卡 | python3（`scripts/data_stats.py`） | 无 | 能直接用 |
| init-account | 分析历史文章和数据，生成账号风格指南 | 无 | 无 | 能直接用 |
| learn-style | 从新参考文章或反馈更新风格指南 | 无 | 无 | 能直接用 |
| style-check | 按账号风格指南快速审计一篇文章 | 无 | 无 | 能直接用 |

## 第三方代码

- `bggg-creator-research/scripts/hotspot-engine/` 改自开源项目 last30days，中文平台模块（微博、知乎、抖音、百度、头条、B 站、微信）出自 Jesse（github.com/Jesseovo）的中文版，`lib/crawler_bridge.py` 参考了 MediaCrawler，`lib/safari_cookies.py` 参考了 mdegrazia 的 Safari cookie 解析；`scripts/cdp/` 改自 web-access 的 CDP proxy。
- `bggg-creator-md2X/scripts/` 改自 baoyu-skills 的 X 发布脚本，`scripts/vendor/baoyu-chrome-cdp/` 是它的 CDP 工具包。

发布前请核对这些上游项目的许可证，并按要求保留署名和许可证文本。
