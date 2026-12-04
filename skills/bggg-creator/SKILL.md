---
name: bggg-creator
description: 内容流水线主编排器。统一入口，自动执行 Writer → Critic → Editor → Scorer 完整流水线，含质量闸门循环，支持完整模式和快速模式。
version: 1.1.0
metadata:
  author: bggg
  category: content-pipeline
  phase: orchestrator
---

# bggg-creator — 内容流水线编排器

## 触发条件

- 用户调用 `/bggg-creator` 或 `/write-pipeline`（完整模式）
- 用户调用 `/quick-write`（快速模式）
- 其他编辑器（Trae/Windsurf/Qoder 等）通过统一入口调用

## 解析输入

从 `$ARGUMENTS` 中解析：
- **账号标识**（`01_Accounts/` 下的账号目录名）
- **选题或创作简报**

如果用户没有指定账号：有项目时取 `project.md` 的 `account`；否则根据当前工作目录判断（`01_Accounts/{账号}/`）；还判断不了就列出 `01_Accounts/` 下的账号问用户。

## Phase 0：初始化

1. 确认账号目录：`01_Accounts/{账号标识}/`
2. 读取目标账号 `CLAUDE.md` — 加载写作人格
3. 读取 `_style-guide.md` — 加载风格指南
4. 读取 `03_Resources/Global-Forbidden-Words.md` — 加载禁词表
5. 创建文章项目文件夹：`Drafts/{article-slug}/Pipeline/` 和 `Drafts/{article-slug}/Pipeline/assets/`（如不存在）
   - `{article-slug}` 由选题标题生成，如「accio-work」「lovart」
   - 素材文件（截图、参考资料）放在 `Drafts/{article-slug}/assets/`
   - Pipeline 产物（01-draft.md 到 06-wechat.html）放在 `Drafts/{article-slug}/Pipeline/`
   - 这样每篇文章有独立的工作区，多篇文章可并发写作，互不覆盖

## 完整模式流水线

### Phase 1：起草
- 调用 `bggg-creator-writer`（`/write`）
- 输出：`Drafts/{slug}/Pipeline/01-draft.md`
- 向用户报告初稿完成，展示字数统计

### Phase 2：批评
- 调用 `bggg-creator-critic`（`/critique`）
- 输出：`Drafts/{slug}/Pipeline/02-critique.md`
- 向用户展示评审报告的总分和 Top 3 问题摘要
- **不可跳过**

### Phase 3：修改
- 调用 `bggg-creator-editor`（`/edit-draft`）
- 输出：`Drafts/{slug}/Pipeline/03-edited.md`
- 向用户展示修改日志摘要

### Phase 4：评分 + 质量闸门
- 调用 `bggg-creator-scorer`（`/score`）
- 输出：`Drafts/{slug}/Pipeline/04-score.md`
- 读取判定结果：

| 等级 | 分数 | 去向 | 说明 |
|------|------|------|------|
| **PASS** | >=80 | Phase 5 配图 | 复制终稿到 `Review/{日期}-{标题}.md`，status → `review` |
| **REVISE** | 70-79 | → Phase 3 | 将评分中的修改指令作为新评审意见，回 Editor（最多循环 2 次） |
| **REWRITE** | 60-69 | → Phase 1 | 将评分中的诊断作为新创作简报，回 Writer（最多 1 次） |
| **REJECT** | <60 | 终止 | 通知用户，建议重新思考选题 |

### Phase 5：配图
- 先调用 `bggg-creator-illustrator`（`/illustrate`）做正文配图
- 配图生成后，将图片引用插入文章 markdown 对应位置（`![alt](assets/...)`）
- 输出：`Drafts/{slug}/Pipeline/assets/*.png`

### Phase 5.5：用户审核配图
- 用户可能对配图提出修改（排除某种形式、增加某种形式、调整内容）
- 用户也可能手动编辑文章正文（如修改措辞、删减段落、补充数据）
- Phase 6 必须基于用户确认后的最终版本

### Phase 6：排版
- 调用 `bggg-creator-md2html`
- 输出：`Drafts/{slug}/Pipeline/{slug}-wechat.html`
- 手写绿色主题内联 CSS（#57b560/#3a7d42）

### Phase 7：发布
- 调用 `bggg-creator-html2wechat`
- 获取 access_token → 上传图片 → 替换路径 → draft/add
- 手机端预览 → 手动点发布

### Phase 8：封面图
- 调用 `bggg-creator-cover` 生成 3 条差异化封面提示词
- 读取账号三件套：`_cover-style.md` + `_cover-prompt-template.md` + `_cover-reference/`
- 从文章主题做**技术视角转换**（商业结果 → AI 技术/方法论/SOP）
- 输出 3 条提示词（不同配色 + 不同人物表情 + 不同高亮词），存档到 `Pipeline/prompts/cover.md`
- 用户选定后调用 `bggg-creator-banana` 生成封面图
- **Phase 8 在 Phase 7 之后或并行执行**：草稿箱发布不依赖封面（可后续替换），封面生成可与发布同步进行

## 非标准流水线模式

并非所有文章都走 `Drafts/{slug}/Pipeline/` 目录。以下场景使用非标准路径：

### Series 内直接写作
当文章属于某个系列（如 `Series/AI-TikTok带货/`）时，可能直接在系列目录下完成全部工作：
- 文章：`Series/{系列名}/{文章名}.md`
- 配图：`Series/{系列名}/assets/{slug}-N-{type}.png`
- HTML：`Drafts/{slug}/Pipeline/{slug}-wechat.html`（排版到项目文件夹的 Pipeline）

### 用户手动编辑介入
评分通过后（Phase 4 PASS），用户可能**手动编辑终稿**再进入配图阶段。此时：
- Phase 5 配图应基于**用户编辑后的版本**，不是 `03-edited.md`
- 用户编辑可能包括：修改措辞、删减段落、替换数据、调整结构
- 文件即真相原则：以磁盘上最新版本为准

## 快速模式

仅起草 + 评分，不进行多轮打磨。适合时效性强的内容。

1. Phase 0 初始化
2. Phase 1 调用 Writer 起草
3. Phase 4 调用 Scorer 评分
4. 无论分数如何，都将稿件移入 `Review/`
5. 报告分数和薄弱维度，供人工快速修改参考

## 完成报告

完整模式完成时（Phase 8 结束后）：
```
## 写作流水线完成

文章：{标题}
账号：{账号名}
迭代次数：{N} 轮
最终得分：{XX}/100
终稿位置：{文件路径}
配图：{N} 张（{形式列表}）
排版：{HTML 路径}
草稿：已上传到微信草稿箱 media_id: {id}
封面：3 条提示词已存档至 Pipeline/prompts/cover.md，等待用户选择
```

评分通过但尚未排版时：
```
## 写作流水线完成

文章：{标题}
账号：{账号名}
迭代次数：{N} 轮
最终得分：{XX}/100
终稿位置：{文件路径}

接下来你可以：
- 打开终稿进行人工最终审核
- 运行 /illustrate 进行配图
- 运行 /bggg-creator-md2html 进行公众号排版转换
- 运行 /bggg-creator-html2wechat 发布到微信草稿箱
```

## 子技能依赖

| Phase | 技能 | 命令 | 输出 |
|-------|------|------|------|
| 0 | bggg-creator-mimic | `/bggg-creator-mimic` | `Reference-Authors/{博主}/_style-profile.md` |
| 0.5 | bggg-creator-research | `/research-hotspot` | `02_Research/` |
| 1 | bggg-creator-writer | `/write` | `Drafts/{slug}/Pipeline/01-draft.md` |
| 2 | bggg-creator-critic | `/critique` | `Drafts/{slug}/Pipeline/02-critique.md` |
| 3 | bggg-creator-editor | `/edit-draft` | `Drafts/{slug}/Pipeline/03-edited.md` |
| 4 | bggg-creator-scorer | `/score` | `Drafts/{slug}/Pipeline/04-score.md` |
| 5 | bggg-creator-illustrator | `/illustrate` | `{assets}/*.png` |
| 5 | bggg-creator-infographic | `/bggg-creator-infographic` | `{assets}/*-infographic.png` |
| 5 | bggg-creator-banana | `/bggg-creator-banana` | `{assets}/*-ai.png` |
| 6 | bggg-creator-md2html | `/bggg-creator-md2html` | `Drafts/{slug}/Pipeline/{slug}-wechat.html` |
| 7 | bggg-creator-html2wechat | `/bggg-creator-html2wechat` | 微信草稿箱 |
| 8 | bggg-creator-cover | `/bggg-creator-cover` | `Drafts/{slug}/Pipeline/prompts/cover.md` + `{assets}/cover.png` |

## 账号路由

账号不写死在本 skill 里。每个账号是写作库 `01_Accounts/{账号}/` 下的一个目录，人格、风格和定位都从账号自己的文件读：

| 文件 | 内容 |
|------|------|
| `01_Accounts/{账号}/_account.md` | 账号名称、受众、定位、别名、公众号作者名（`wechat_author`）、提交前检查项 |
| `01_Accounts/{账号}/CLAUDE.md` | 写作人格、语气、选题边界 |
| `01_Accounts/{账号}/_style-guide.md` | 可执行的风格指南 |

新账号用 `/init-account` 建。

## Pipeline 文件命名

标准模式（per-article 项目文件夹）：
```
Drafts/{article-slug}/
  {原始素材}.md            (选题素材/原始文章)
  assets/                  (截图、参考图片等素材)
    img_001_xxx.png
    img_002_xxx.png
  Pipeline/
    01-draft.md
    02-critique.md
    03-edited.md
    04-score.md
    {slug}-wechat.html
    assets/                (Pipeline 生成的概念图/配图)
      cover.png            (900x383, 2.35:1)
      {slug}-N-{type}.png  (type = mermaid/svg/infographic/ai)
    prompts/
      cover.md             (封面图 prompt 存档)
```

Series 模式（文章在系列目录下）：
```
Series/{系列名}/
  {文章名}.md              (终稿)
  assets/
    {slug}-N-{type}.png    (配图)
    {slug}-N-{type}.html   (配图 HTML 源文件)
Drafts/{slug}/Pipeline/
  {slug}-wechat.html       (排版 HTML)
```

归档模式（发布后移入 Published）：
```
Published/{article-slug}/
  {原始素材}.md
  assets/
  Pipeline/
    01-draft.md ~ 06-wechat.html
    assets/
    prompts/
```

## 核心纪律

1. **人格隔离**：严格遵循目标账号 CLAUDE.md 的人格和风格，不混入其他账号语气
2. **写作前必读**：每次写作前先读取 `_style-guide.md`
3. **Critic 不可跳过**：完整模式下所有文章必须经过 Critic 审查
4. **文件即真相**：所有状态通过 frontmatter 管理，不依赖记忆；以磁盘上最新版本为准
5. **尊重用户编辑**：评分通过后用户可能手动编辑终稿，后续阶段（配图/排版/发布）必须基于用户编辑后的版本
6. **配图先确认**：进入 Phase 5 前，先出选型规划表让用户确认，避免生成后推翻
