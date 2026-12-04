---
name: bggg-creator-scorer
description: 内容流水线 Phase 4 — 评分。对修改稿进行 6 维度终审评分，决定文章去向。
version: 1.1.0
metadata:
  author: bggg
  category: content-pipeline
  phase: 4
  output: Pipeline/04-score.md
---

# bggg-creator-scorer — 评分技能

## 触发条件

- 用户调用 `/bggg-creator-scorer` 或 `/score`
- bggg-creator 编排器分派 Phase 4

## 评分前准备

1. 读取 `Pipeline/03-edited.md` — 路径相对于文章项目文件夹 `Drafts/{slug}/`
2. 读取账号 `_style-guide.md`
3. 读取 `03_Resources/Global-Forbidden-Words.md`

## 6 维度评分

| 维度 | 权重 | 评分标准 |
|------|------|---------|
| 开头杀伤力 | 2.0x | 反常识/反差程度，前 3 秒能否钩住读者 |
| 内容深度 | 2.0x | 信息密度、数据质量、案例可信度、逻辑递进深度 |
| 风格匹配度 | 2.0x | 人格一致性、口癖自然度、素人感/人设感/故事感 |
| 结构流畅度 | 1.5x | 阅读钩子密度、小标题质量、段落节奏、结尾收束度+升华度（收束=回答核心问题的结论，升华=在结论上推高认知且不脱离主题） |
| 微信适配度 | 1.0x | 段落长度、排版友好度、手机阅读体验 |
| 规则合规度 | 1.5x | 禁词、emoji、比喻、双引号、结尾模式等铁律 |

**总分计算**：各维度得分(0-10) × 权重，满分 100 分。

## 铁律一票否决

以下任何一项违规，直接扣 10 分并标记为 MUST-FIX：

- 文章中出现 emoji
- 文章中使用比喻/隐喻
- 使用中文双引号 ""
- 结尾是「今天先记住三件事」或总结前文
- 出现全局禁止词
- 开头是平铺直叙的背景介绍

## 四档阈值

| 等级 | 分数 | 去向 | 说明 |
|------|------|------|------|
| **PASS** | ≥80 | Phase 5 配图 | 质量达标，进入配图阶段 |
| **REVISE** | 70-79 | → Phase 3 | 携带具体修改建议，回编辑修改 |
| **REWRITE** | 60-69 | → Phase 1 | 需要重新起草 |
| **REJECT** | <60 | 终止 | 选题或方向有根本问题，人工介入 |

## 输出格式

```markdown
# 终审评分

**评审对象**: Pipeline/03-edited.md
**评审日期**: YYYY-MM-DD
**目标账号**: {账号名}

## 评分明细

| 维度 | 权重 | 得分/10 | 加权 | 说明 |
|------|------|---------|------|------|
| 开头杀伤力 | 2.0x | ? | ? | ... |
| 内容深度 | 2.0x | ? | ? | ... |
| 风格匹配度 | 2.0x | ? | ? | ... |
| 结构流畅度 | 1.5x | ? | ? | ... |
| 微信适配度 | 1.0x | ? | ? | ... |
| 规则合规度 | 1.5x | ? | ? | ... |
| **总分** | | | **?/100** | |

## 判定：{PASS/REVISE/REWRITE/REJECT}

## 铁律核查

- ✅/❌ 无 emoji
- ✅/❌ 无比喻
- ✅/❌ 无双引号
- ✅/❌ 结尾非总结模式
- ✅/❌ 无禁止词
- ✅/❌ 开头反常识

## 修改建议（REVISE 时必填）

1. ...
2. ...

## 亮点确认

1. ...
2. ...
```

## PASS 后操作

评分 ≥80 PASS 时：
1. 将 `03-edited.md` 复制到 `Review/{slug}.md`，更新 frontmatter status 为 `review`
2. 通知进入 Phase 5 配图

## 输出路径

`01_Accounts/{账号}/Drafts/{article-slug}/Pipeline/04-score.md`

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-scorer/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-scorer/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-scorer/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了产出（分数被用户推翻、判定档位不对）；或这次跑出了下次还能复用的做法。什么都没学到就不写，不凑数。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-scorer/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: general
- 经验：清单体短文不按深度文章扣「缺框架」的分
- 依据：用户两次把短文的内容深度分改高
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
3. 评的稿子是 `Pipeline/03-edited.md`。有 `_brief/要求清单.md` 时，按清单逐条复核（方法同 bggg-creator-critic 的「客户要求核对」），在评分报告「铁律核查」下面加一行「客户要求：N 条满足 / M 条不满足」；**还有 `不满足` 的硬要求，判定不能是 PASS**，最高 REVISE，并把这些条目写进修改建议。
4. 写到 `Pipeline/04-score.md`。
5. PASS 时，除了原有的「PASS 后操作」，再把 `03-edited.md` 去掉文末 Revision Log（从 Revision Log 前的分隔线起全部去掉）后写成 `Pipeline/05-final.md`，frontmatter 的 `status` 改成 `final`，这是后续配图、排版、一鱼多吃的输入。

6. 跑完在 `_runs/log.md` 末尾追加一行（文件或 `_runs/` 不存在就建），时间用 `date '+%Y-%m-%d %H:%M'`：

```
- 2026-11-10 14:30 | write | bggg-creator-scorer | 终审 84 分 PASS，已写 05-final.md
```
