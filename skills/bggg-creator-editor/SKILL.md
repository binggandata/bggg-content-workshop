---
name: bggg-creator-editor
description: 内容流水线 Phase 3 — 修改。根据 Critic 评审报告修改文章，同时保留亮点。
version: 1.1.0
metadata:
  author: bggg
  category: content-pipeline
  phase: 3
  output: Pipeline/03-edited.md
---

# bggg-creator-editor — 修改技能

## 触发条件

- 用户调用 `/bggg-creator-editor` 或 `/edit-draft`
- bggg-creator 编排器分派 Phase 3

## 修改前准备

1. 读取 `Pipeline/01-draft.md`（或上一轮的 `03-edited.md`）— 路径相对于文章项目文件夹 `Drafts/{slug}/`
2. 读取 `Pipeline/02-critique.md`（或 `04-score.md` 的反馈，如果是评分回环）
3. 读取账号 `_style-guide.md`

## 修改优先级

按以下顺序处理 Critic 提出的问题：

### P0 — 必须修改（阻断性问题）
- emoji 出现 → 全部删除
- 比喻出现 → 替换为直接描述
- 双引号 "" → 替换为直角引号「」
- 全局禁止词 → 替换为具体表述
- 结尾是总结/重复前文 → 重写结尾（提供新洞察升华）
- **结尾只有升华没有收束 → 补充收束**。先回答文章核心问题的明确结论（能用在哪/不能用在哪），再升华。升华必须从结论自然生长，不能跳到另一个主题
- **升华脱离文章主题 → 拉回主题**。如果结尾发散到与正文无关的概念（如测评文章跑去聊行业哲学），删除发散部分，围绕文章核心问题重写
- 开头不够反常识 → 重写开头
- **偏离主题的整章内容 → 直接删除**。安全风险、基础科普、团队/项目详情罗列、工具缺陷清单等，如果不是文章核心论点就砍掉
- **结构平行并列 → 重组为纵向递进**。如果多个章节在证明同一个观点，合并或重构为每章推高一层认知
- **多 Case 平行 → 重构为逐级升级**。第一个 case 建立认知 → 第二个暴露新维度 → 第三个给框架。冗余 case 合并或删除
- **深度文章缺少框架 → 在结尾前补充可迁移的思维模型**。框架不是总结前文，是读者能拿去分析其他事情的判断工具
- **分析段只有研究重述 → 补充原创判断**。「我发现 X 其实是 Y」比「X 的特点是 A、B、C」好
- **过渡段太长/太正式 → 缩短为一句口语化过渡**
- **标题太长/太描述性 → 改为口语化短句**（如「跟 MCP 有什么区别？」）
- **引用来源细节（HN 分数等）→ 删除细节，直接说结论**
- **套路式号召结尾 → 删除**

#### P0-FORMAT — Markdown 格式检查（Phase 6 HTML 转换前置守门）

以下格式问题会导致 Phase 6 convert.js 渲染异常，必须在修改时修正：

- **标题层级不合理**：主章节必须是 `##`，子章节 `###`。如果全文只用了 `###` 或更深，convert.js 会自动归一化，但最好在 Editor 阶段就修正
- **嵌套列表 → 拍平为单级列表**。`  - sub-item` 的缩进会被 trim 掉，不能嵌套
- **`*斜体*` → 删除或改为 `**加粗**`**。单星号斜体不被 convert.js 支持，会原样输出
- **`~~删除线~~` → 删除或改写**。不支持
- **`- [ ]` 任务列表 → 改为普通有序或无序列表**
- **列表项多行续写 → 每个列表项压缩到单行**
- **图片与文字混排 → 图片必须独占一行**
- **`[text][ref]` 引用式链接 → 改为 `[text](url)` 内联格式**
- **`#####` / `######` → 最多用到 `####`**

### P1 — 高优先级（显著影响质量）
- 阅读钩子缺失 → 补充新观点/问题
- 小标题是描述性的 → 改为观点/金句
- 逻辑不递进 → 调整段落顺序和衔接
- 反问句不足 → 补充直击读者的反问

### P2 — 中优先级（优化体验）
- 段落过长 → 拆分
- 数据缺来源 → 补充锚点
- 节奏感不足 → 调整句式长短
- 口癖使用不自然 → 调整或移除

### P3 — 低优先级（锦上添花）
- 措辞微调
- 表格优化
- 细节补充

## 修改约束

- **保留 Critic 标记的亮点**：Top 3 亮点段落不做实质修改
- **不改变文章主题和核心论点**
- **不增加超过 20% 的字数**
- **修改后仍需符合账号风格指南的所有规则**
- **每个修改点必须在 revision log 中记录**

## 插图位置标记

修改时同步标记需要配图的位置：

```markdown
![illustration: {简述内容}](Pipeline/assets/{slug}-{N}-{type}.png)
```

标记原则：
- 全文 2-4 张图
- 核心框架/对比/数据可视化优先
- 图不重复文字内容，图是文字的补充视角

## 输出格式

```markdown
---
title: 文章标题
account: 账号别名
series: 系列名（如有）
episode: 集数（如有）
status: edited
date: YYYY-MM-DD
revision: N
word_count: 实际字数
changes_summary: 简述主要修改
---

# 标题

正文内容（含插图标记）...

---

## Revision Log

| # | 位置 | 原文摘要 | 修改内容 | 依据 |
|---|------|---------|---------|------|
| 1 | 第X段 | ... | ... | Critique #N |
| 2 | ... | ... | ... | ... |
```

## 输出路径

`01_Accounts/{账号}/Drafts/{article-slug}/Pipeline/03-edited.md`

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-editor/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-editor/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-editor/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了产出（改过头、亮点被改掉、该改的没改）；或这次跑出了下次还能复用的做法。什么都没学到就不写，不凑数。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-editor/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: account:{账号}
- 经验：踩坑段落保留第一人称原话，只删重复，不改成概括句
- 依据：用户把编辑改写的踩坑段落恢复成了初稿原文
- 项目：01_Accounts/{账号}/Drafts/{slug}
```

  scope 写 `general`（换个号也成立）或 `account:<账号>`（只对这个号成立）。没有项目时「项目」写 `无`。时间用 `date '+%Y-%m-%d %H:%M'`。
- 不往本 skill 目录写任何记忆（内置 `memory/` 升级时会被整个替换）；也绝不直接改写作库里的 `LESSONS.md` 和 `accounts/*.md`。用户在工作台的经验收件箱里批准候选后，由工作台移过去。
- 交付时一句话告诉用户这次写了几条候选，没写就不提。

## 工作台模式

提示词里给了项目路径（`01_Accounts/{账号}/Drafts/{slug}/`）时按这个模式跑，路径都相对项目文件夹：

1. 读 `project.md` 的 frontmatter：`account`、`status`、`tags`、`topic`、`research`、`brief`、`context_dirs`。不改 `project.md`，状态和关联由工作台维护。
2. 读输入（存在才读）：
   - 账号的 `01_Accounts/{账号}/_style-guide.md`（和 `CLAUDE.md`）
   - `_brief/要求清单.md`：客户硬要求，逐条遵守（必须提到的卖点都要写到，禁用词一个不出现，品牌名按清单的写法）
   - `_context/digest.md`：跑过的项目的最终做法、提示词、坑和素材；事实以它为准
3. 读 `Pipeline/02-critique.md`（评分回环时读 `Pipeline/04-score.md` 的修改建议），改的底稿是上一轮 `03-edited.md`，没有就 `01-draft.md`。
4. 评审报告「客户要求核对」里 `不满足`、`部分满足` 的条目按 P0 处理，排在所有修改之前；改完自己再 `grep` 一遍禁用词和品牌名写法。改提示词、步骤、数字时以 `_context/digest.md` 为准。
5. 写到 `Pipeline/03-edited.md`。

6. 跑完在 `_runs/log.md` 末尾追加一行（文件或 `_runs/` 不存在就建），时间用 `date '+%Y-%m-%d %H:%M'`：

```
- 2026-11-10 14:30 | write | bggg-creator-editor | 修改稿第 2 轮，处理必须修改 7 条，字数 3200 → 3350
```
