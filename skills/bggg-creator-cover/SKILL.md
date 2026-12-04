---
name: bggg-creator-cover
description: 内容流水线封面图生成。分析文章主题 + 读取账号封面风格/参考图/提示词模板，生成 3 条差异化 Nano Banana 2 封面提示词，用户选定后调用 bggg-creator-banana 出图。
version: 3.1.0
metadata:
  author: bggg
  category: content-pipeline
  requires: bun
  depends: bggg-creator-banana
---

# bggg-creator-cover — 公众号封面图生成 v3.1

## 概述

为微信公众号文章生成高点击率封面图。核心变化（v3）：
- **输出 3 条差异化提示词**（不同配色 + 不同人物表情动作），用户选定一条后再出图
- **中文提示词**，Nano Banana 2 直接渲染中文文字
- **读取 3 个关键文件**：封面风格 `_cover-style.md` + 提示词模板 `_cover-prompt-template.md` + 参考图 `_cover-reference/`
- **人物身份锚点**：账号配了作者人物图库时，封面人物必须先读取并参考这套图库，保证人物一致（几个号可以共用同一个人物）
- **AI 技术视角**：封面聚焦技术/方法论，拒绝营销感

## 触发条件

- Pipeline Phase 5 配图阶段需要封面
- 用户调用 `/bggg-creator-cover`
- 用户说「生成封面」「做封面图」「cover image」

## 账号目录下的关键文件

| 文件 | 作用 | 必需 |
|------|------|------|
| `_cover-style.md` | 封面视觉风格规范（配色策略、人物规范、表情动作库、禁止元素） | 是 |
| `_cover-prompt-template.md` | 母提示词框架（变量提取规则、提示词结构模板、调性→配色决策树） | 是 |
| `_cover-reference/` | 参考封面图目录（学习排版布局、人物姿态、整体风格） | 推荐 |
| 人物身份参考目录 | 作者本人（或固定出镜角色）的人物参考图。位置写在 `_cover-style.md` 的「人物身份参考」里；没写时默认 `_cover-reference/人物/` | 有就必需 |

## 工作流（Progress Checklist）

```
Cover Image Progress:
- [ ] Step 0: 加载三件套（_cover-style + _cover-prompt-template + _cover-reference）
- [ ] Step 0.5: 若账号配了人物身份参考目录，完整查看人物图库并建立人物身份锚点
- [ ] Step 1: 分析文章，从 AI 技术视角提炼主题
- [ ] Step 2: 生成 3 条差异化提示词
- [ ] Step 3: 展示 3 条提示词，等用户选择
- [ ] Step 4: 调用 bggg-creator-banana 生成选中的封面
- [ ] Step 5: 输出报告
```

### Step 0: 加载三件套

按顺序读取以下文件：

1. **`_cover-style.md`**（必需）
   - 包含：配色策略表、人物规范、表情动作库、禁止元素
   - 不存在时：报错提示用户先创建

2. **`_cover-prompt-template.md`**（必需）
   - 包含：变量提取规则、调性→配色决策树、提示词结构模板、补充指令库
   - 不存在时：报错提示用户先创建

3. **`_cover-reference/`**（推荐）
   - 包含：参考封面图（jpg/png）
   - 读取所有图片，分析学习：排版布局、人物姿态表情、配色风格、文字排版
   - 不存在时：跳过，仅依赖 style + template

### Step 0.5: 人物身份锚点（账号配了人物图库时必需）

先找人物身份参考目录：`_cover-style.md` 里写了「人物身份参考」路径的，用那个路径（几个号共用一个出镜人物时，都指向同一个目录，比如 `01_Accounts/{主号}/_cover-reference/人物/`）；没写的，看账号的 `_cover-reference/人物/` 存不存在。都没有就跳过这一步，人物按 `_cover-style.md` 的人物规范描述。

找到了人物身份参考目录、而封面中要出现人物时，必须使用这套人物身份锚点：

```
{人物身份参考目录}/
```

执行要求：

1. **生成提示词前，完整查看该目录下所有 jpg/png/webp 参考图**，不能只读文件名。
2. 从参考图中提炼人物一致性描述：脸型、发型、年龄感、气质、常见表情、服装调性、镜头角度。
3. 3 条封面提示词的人物描述必须引用这套身份锚点，而不是临时生成一个「28 岁中国男性」。
4. 调用 `bggg-creator-banana` 前，优先把该目录所有人物参考图合成为一张 contact sheet（人物参考合成图），作为 `--ref` 传入；如果临时无法合成，则选择最清晰、最接近目标角度的一张作为 `--ref`。
5. 提示词中必须加入人物一致性约束：
   - 「人物脸部、发型、年龄感、气质严格参考输入的人物参考图」
   - 「保持同一个人物角色，不要换脸，不要变成陌生人」
   - 「可改变动作、表情、服装颜色和道具，但人物身份必须一致」

几个号共用同一个出镜人物时（比如作者的技术号和商业方法论号），封面人物都用这套身份参考；账号差异只体现在配色、标题、场景和商业感克制程度上。

### Step 1: 导演式阅读 + 视觉概念构思

1. 读取文章 frontmatter 的 `title`、`tags`、`topic` 和正文
2. **像导演一样思考 3 个问题**：
   - 这篇文章的核心情感是什么？（兴奋/好奇/焦虑/恍然大悟/得意/反叛）
   - 如果变成电影海报，主角在做什么？（写字/拆解/奔跑/检查/建造）
   - 有没有具体的视觉符号？（工具/产品/场景/物品）
3. **构思 3 个完全不同的视觉概念**——每个概念像一个独立的电影海报，不是参数微调
4. 封面文字禁词：不出现「赚」「卖」「变现」「实战营」等营销词
5. 如果文章涉及具体产品（如 OpenClaw），配色跟随该产品品牌色

### Step 2: 生成 3 条差异化提示词

按 `_cover-prompt-template.md` 的模板结构，生成 **3 条提示词**。

**核心铁律：3 条提示词在以下所有维度都必须不同**：

| 维度 | 要求 |
|------|------|
| 大标题文字 | **3 条标题文字不同**（同一文章的 3 个不同角度） |
| 标识物 | **3 个完全不同的标识物**（有想象力，可以夸张——骑巨笔、抱稿纸、从屏幕探出） |
| 人物动作 | **3 种完全不同的互动方式**（从视觉概念出发自由设计，不从固定库中选） |
| 配色方案 | **3 套差异明显的配色**（不是同色系深浅，由场景氛围驱动） |
| 视觉概念 | **每条是一个独立的视觉故事** |
| 人物身份 | 配了人物身份参考的账号，必须保持同一人物角色，不得换脸 |

| 维度 | 3 条之间保持相同 |
|------|-----------------|
| 布局 | 左 70% 文字 + 右 30% 人物 |
| 风格调性 | 简约高级、无营销感 |

**关键词标签**可以相同也可以不同，视概念需要而定。

每条提示词必须包含【视觉概念】【布局】【背景】【风格要求】四个模块。

### Step 3: 展示提示词 + 等待用户选择

向用户展示 3 条提示词的**差异对比表**：

```
| | A | B | C |
|---|---|---|---|
| 视觉概念 | {一句话描述} | ... | ... |
| 标题 | {主题大字} | ... | ... |
| 标识物 | {什么物品} | ... | ... |
| 人物动作 | {什么动作} | ... | ... |
| 配色 | {主色} + {强调色} | ... | ... |
| 氛围 | {一词概括} | ... | ... |
```

然后展示每条完整提示词。等用户选择 A/B/C（或要求微调）。

### Step 4: 调用 bggg-creator-banana

用户选定后，调用生成：

```bash
bun {skills}/bggg-creator-banana/scripts/generate.ts \
  --prompt "<用户选中的提示词>" \
  --ref "<人物参考合成图或选定人物参考图>" \
  --output Pipeline/assets/cover.png
```

`{skills}` 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）的绝对路径。如果已存在 `cover.png`，先备份为 `cover-{timestamp}.png`。

对于配了人物身份参考的账号：
- `--ref` 是必传项，除非用户明确要求不要人物或不要参考图。
- 推荐在 `Pipeline/assets/cover-character-reference.png` 保存人物参考合成图，便于复现。
- `Pipeline/prompts/cover.md` 中必须记录使用了哪些人物参考图。

### Step 5: 输出报告 + 存档

**存档**到 `Pipeline/prompts/cover.md`：

```markdown
---
account: {账号}
article: 03-edited.md
title: "{文章标题}"
theme_angle: "{技术视角转换后的封面主题}"
selected: A  # 用户选中的方案
character_reference: "Pipeline/assets/cover-character-reference.png"
generated_at: {timestamp}
---

# Cover Prompts

## 差异对比
{对比表}

## 人物参考
{列出已完整查看的人物参考图路径，并简述人物身份锚点}

## 方案 A（✅ 选中）
{完整提示词}

## 方案 B
{完整提示词}

## 方案 C
{完整提示词}
```

**输出报告**：

```
Cover Generated!

Account: {账号名称，取 _account.md 的 name}
Article: {文章标题}
Theme Angle: {技术视角} (from: {原文商业主题})
Selected: 方案 {X}（{配色描述}）
Prompts: Pipeline/prompts/cover.md
Output: Pipeline/assets/cover.png (1800×766, 2.35:1)
```

## 与参考图的关系

`_cover-reference/` 中的图片是**排版和人物姿态的视觉参考**，不是要模仿的风格。
- 学习：人物自然灵动的表情、与标识物的互动方式、整体布局比例
- 不照搬：具体配色、日期元素、具体产品

## 与其他技能的关系

- **bggg-creator-banana**：封面图生成的执行引擎（Tuzi API → Nano Banana 2）
- **bggg-creator-illustrator**：正文插图技能，封面图不走 illustrator
- **bggg-creator-html2wechat**：上传草稿时可指定封面图路径
- **bggg-creator（编排器）**：Pipeline Phase 5 先调用 illustrator 做正文配图，再调用 cover 做封面

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-cover/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-cover/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-cover/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了产出（选了哪条、改了标题字、人物或配色被否）；或这次跑出了下次还能复用的做法。什么都没学到就不写，不凑数。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-cover/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: account:{账号}
- 经验：封面大字不超过 8 个字，长标题拆成主副两行
- 依据：用户三次把长标题删短
- 项目：01_Accounts/{账号}/Drafts/{slug}
```

  scope 写 `general`（换个号也成立）或 `account:<账号>`（只对这个号成立）。没有项目时「项目」写 `无`。时间用 `date '+%Y-%m-%d %H:%M'`。
- 不往本 skill 目录写任何记忆（内置 `memory/` 升级时会被整个替换）；也绝不直接改写作库里的 `LESSONS.md` 和 `accounts/*.md`。用户在工作台的经验收件箱里批准候选后，由工作台移过去。
- 交付时一句话告诉用户这次写了几条候选，没写就不提。

## 工作台模式

提示词里给了项目路径（`01_Accounts/{账号}/Drafts/{slug}/`）时按这个模式跑，路径都相对项目文件夹：

1. 读 `project.md` 的 frontmatter：`account`、`status`、`tags`、`topic`、`research`、`brief`、`context_dirs`。不改 `project.md`，状态和关联由工作台维护。
2. 读输入（存在才读）：
   - `_brief/要求清单.md`：客户硬要求，逐条遵守（必须提到的卖点都要写到，禁用词一个不出现，品牌名按清单的写法）
   - 账号目录的 `_cover-style.md`、`_cover-prompt-template.md`、`_cover-reference/`（Step 0 照旧）
3. 文章输入：`Pipeline/05-final.md`，没有就 `Pipeline/03-edited.md`。`_brief/要求清单.md` 里和封面有关的要求（品牌名写法、logo、不用 AI 生成产品图等）是硬约束，写进每条提示词。
4. 产出照旧：`Pipeline/prompts/cover.md` 和 `Pipeline/assets/cover.png`。工作台后台跑、没人能当场选方案时，做到 Step 2 为止：三条提示词写进 `Pipeline/prompts/cover.md`，frontmatter 写 `selected: 待选`，不出图；用户在提示词里已经指定方案的，直接出图。

5. 跑完在 `_runs/log.md` 末尾追加一行（文件或 `_runs/` 不存在就建），时间用 `date '+%Y-%m-%d %H:%M'`：

```
- 2026-11-10 14:30 | cover | bggg-creator-cover | 3 条封面提示词已写入 Pipeline/prompts/cover.md，待选
```
