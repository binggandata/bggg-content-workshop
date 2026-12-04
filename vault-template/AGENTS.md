# 公众号写作库

这是一个用「bggg-content-workshop 内容工作台」管理的公众号写作库：一个团队、一个或多个公众号，共用一个资料库。
每个账号有自己的定位、写作风格、排版配置和受众，写在各账号的文件夹里。

## 账号矩阵地图

<!-- accounts:start（工作台在新建、修改账号时自动更新这一段，不要手动改） -->
还没有账号。在工作台「设置 → 账号 → 新建账号」里建第一个。
<!-- accounts:end -->

## 全局写作规范
- 所有内容用简体中文撰写
- 中英文之间加空格：`AI 工具` 而非 `AI工具`
- 引用外文术语保留原文并附中文解释
- 数据和观点必须标注来源，不可捏造
- 段落不超过 4 句话，保持信息密度

## 全局禁止词
参见 @03_Resources/Global-Forbidden-Words.md

## 目录说明
- `00_Topics/` — 选题卡，一张卡一个 md
- `01_Accounts/{账号}/` — 各账号独立工作区：`_account.md`（名称、定位、别名、检查项）、`CLAUDE.md`（人格）、`_style-guide.md`（风格指南）、`_rules.md`（负责人确认过的写作规则）
- `01_Accounts/{账号}/Drafts/{稿件}/` — 每篇稿件一个文件夹，`project.md` 是状态，`Pipeline/` 是写作流水线产物（01-draft.md ~ 06-wechat.html）
- `01_Accounts/{账号}/Published/{稿件}/` — 已发布的稿件
- `01_Accounts/{账号}/_reference-articles/` — 这个号的历史文章，用来生成和校准风格指南
- `02_Research/` — 共享资料库，一个主题一个文件夹
- `03_Resources/` — 全局规范：禁止词、公众号排版规则
- `00_Dashboard/_workbench/` — 工作台配置：团队、模块、AI 设置、各 skill 的经验（`skill-memory/`）
- `Templates/` — 文章和资料笔记模板

## 核心规则
1. **人格隔离**：写某个号的稿子时，严格按这个号 `CLAUDE.md` 的人格和风格写，不要混入其他号的语气
2. **写作前必读**：先读这个号的 `_account.md`、`_style-guide.md` 和 `_rules.md`
3. **流水线纪律**：正式文章走 Writer → Critic → Editor → Scorer，不跳过审稿
4. **文件即真相**：状态都写在 frontmatter 里，不依赖记忆
5. **公众号适配**：输出要符合公众号排版约束（参见 @03_Resources/WeChat-Formatting-Rules.md）
