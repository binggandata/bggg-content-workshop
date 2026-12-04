---
name: bggg-creator-review
description: 发布后复盘。读账号目录下公众号后台导出的数据分析表（01_Accounts/{账号}/_data/数据分析表_*.csv），用脚本算出账号基线（全部、最近 90 天、按内容类型的阅读中位数等），把一篇已发布文章或最近一批文章和历史比：阅读是中位数的几倍、排在百分之几、转发和在看怎么样、长文短文谁更好，找出表现好和差的原因，写成 01_Accounts/{账号}/Review/{slug}.md 复盘报告；再从表现好的规律里长出新的选题建议卡（kind 为 suggestion）放进 00_Topics/。当用户说「复盘一下这篇 / 这篇数据怎么样 / 看看最近的数据 / 账号复盘 / 哪些文章爆了为什么 / 根据数据出几个选题 / 导入了新数据帮我分析 / bggg-creator-review」，或工作台复盘模块派活时使用。正式选题打分走 bggg-creator-topic。
version: 1.0.0
metadata:
  author: bggg
  category: content-pipeline
  module: review
  requires: python3
  output: 01_Accounts/{账号}/Review/{slug}.md, 00_Topics/*.md
---

# bggg-creator-review · 复盘

数据说的是读者已经用脚投过的票。复盘只回答三件事：这篇（或这批）比平时好还是差、为什么、下一篇该照着什么写。

## 两种用法

| 用法 | 输入 | 报告路径 |
|---|---|---|
| 单篇复盘 | 已发布项目（`Published/{slug}/` 或 `Drafts/{slug}/`），或用户给的文章标题 | `01_Accounts/{账号}/Review/{slug}.md` |
| 账号复盘 | 账号 + 时间范围（默认最近 20 篇） | `01_Accounts/{账号}/Review/YYYY-MM-DD-账号复盘.md` |

**路径冲突**：`Review/` 里原来放的是 scorer PASS 后复制过去的待审稿件（frontmatter `status: review`），文件名也是 `{slug}.md`。写之前先看：同名文件存在且 frontmatter 不是 `kind: review-report` 的，**不要覆盖**，改写到 `Review/{slug}-复盘.md`，交付时告诉用户。

## 数据

- 位置：`01_Accounts/{账号}/_data/数据分析表_*.csv`，列结构和口径见同目录 `README.md`（一般写明：互动率、CIS 公式，「类型」列「文章」是群发过的，末尾 4 列发文形式、字数、正文图片数、内容类型）。账号没有 `_data/README.md` 时，先按公众号后台「数据分析表」导出的原始列名读，交付时提醒用户补一份口径说明。
- 每张表的 ID 各自从 1 编号，不能跨表用 ID 对文章；脚本按「标题 + 发布时间」合并。
- 数据没有、或要复盘的文章不在表里（发布太近、还没导出）：直接说「数据还没导出，请从公众号后台导出数据分析表放进 `_data/`」，不编数字，不凭印象复盘。新导出的表怎么转成统一列结构，按 `_data/README.md` 的「补新数据」做。

用脚本算，不手算：

```bash
S={skills}/bggg-creator-review/scripts/data_stats.py   # 从库根目录跑；{skills} 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）
python3 -I "$S" 01_Accounts/{账号} --title "小公司" --recent 20
python3 -I "$S" 01_Accounts/{账号} --recent 30 --json      # 要细看每篇时
python3 -I "$S" 01_Accounts/{账号} --since 2026-09-01
# Windows 上 python3 不存在时用 python 或 py
```

脚本输出：数据覆盖范围；基线表（全部、最近 90 天、按内容类型的阅读、转发、在看、互动率、CIS 中位数）；匹配文章的阅读倍数（对全部中位数、对同内容类型中位数）、百分位、转发倍数；最近 N 篇按倍数排序。

## 单篇复盘流程

1. **对上文章**：从项目的 `Pipeline/05-final.md`（没有就 `03-edited.md`）取标题，用标题里的独特词去 `--title` 匹配；多条命中用 `--date` 消歧。标题在发布时改过的，问用户或用发布日期找。
2. **定位置**：阅读是中位数的几倍、同内容类型里的几倍、百分位；转发和在看是高是低。≥ 2 倍算爆（和 bggg-creator-topic 评分卡的需求强度 ② 同一口径），0.5 倍以下算扑。
3. **找原因**，对照同期和同类型的文章，只说有数据或文本能支撑的：
   - 选题：工具和渠道当时火不火、和旧爆款是不是同一个人性钩子
   - 标题：数字、反差、身份词；和同期高低文章的标题比
   - 形式：纯文字短文还是图文长文，字数、图片数（`长文短文对比_*.md` 有现成结论可以引用）
   - 开头和结构：读 `05-final.md` 的开头 300 字，看钩子
   - 发布时间：星期几、几点
   - 外部因素：用户告诉你的（被大号转了、上了推荐），没有就不猜
4. **给结论**：哪些做法下次继续，哪些别再用；能复用的写成一句话规律。
5. **长选题卡**（见下文）。

## 账号复盘流程

1. 跑脚本拿最近 N 篇和基线；最近 90 天中位数和全部中位数差很多的，先说趋势。
2. 把文章分成三档：≥ 2 倍、0.5 到 2 倍、< 0.5 倍，每档看共性（选题类型、工具、形式、标题写法）。
3. 内容类型之间比：纯文字短文和图文长文谁的阅读高、谁的转发高。
4. 有项目文件夹的爆款，读它的 `05-final.md` 补充文本层面的原因。
5. 写报告 + 长选题卡。

## 报告格式

```markdown
---
kind: review-report
account: {账号}
scope: article            # article | account
project: 01_Accounts/{账号}/Published/xxx   # 单篇复盘时
title: 原文标题
published: 2026-10-26 22:21
data_files: [数据分析表_2026-10-29T15-38-45.csv]
updated: 2026-11-10 14:30
verdict: 爆                # 爆 | 正常 | 扑（账号复盘写 趋势向上 / 持平 / 向下）
topic_cards: [00_Topics/xxx.md]
---

# 复盘：原文标题

## 一句话结论
阅读 5957，是账号中位数的 1.73 倍、纯文字短文中位数的 1.35 倍，排前 29%；转发偏低。

## 数据
| 指标 | 这篇 | 账号中位数 | 同类型中位数 | 倍数 |
|---|---|---|---|---|

## 为什么
- 原因 + 证据（数据或原文）

## 下次继续 / 别再用
- ……

## 长出来的选题
- [[00_Topics/xxx|选题名]]：一句话

## 数据口径
数据文件、覆盖范围、缺什么列
```

账号复盘把「数据」换成三档表格和基线表，「为什么」按档写。

规则：数字全部来自脚本输出，不改、不四舍五入成别的意思；报告正文照全局写作规范（中英文之间加空格、引号用「」、零 emoji、不用 `---` 分割线）。

## 长选题卡

从表现好的文章里提规律，再换一个变量出新题（换工具、换场景、换品、换形式，参考 bggg-creator-topic 第 5 步）。每次 1 到 5 张，宁少勿滥；扑了的文章不出卡。

写之前先列 `00_Topics/` 现有卡片的标题，意思相同的不重复建，在报告里写「已有卡片：xxx」。

文件：`00_Topics/{标题}.md`，标题短而具体，去掉 `/ \ : * ? " < > |` 这些不能做文件名的字符；同名文件已存在就在末尾加 ` 2`、` 3`，不覆盖。

```markdown
---
kind: suggestion
title: 用 AI 员工替掉一个外包岗位，划算在哪
account: {账号}
source: 复盘《某篇职场判断短文》：阅读 2.91 倍中位数
scores: {fun: 4, traffic: 4, practical: 3}
research: []
status: open
projects: []
created: 2026-11-10
---

正文约 100 字：这个想法是什么，从哪篇的什么规律长出来（引用倍数），换了哪个变量，读者为什么会点开，还缺什么素材。
```

- `scores` 三项都是 1 到 5：fun 好玩、traffic 有流量（有爆款同构或数据证据才给 4 以上）、practical 能落地。这是建议分，正式打分走 bggg-creator-topic。
- `account` 按各号 `CLAUDE.md` 里的定位和选题边界填（比如某个号只写某几个渠道、某个号的 case 必须用指定产品演示）；拿不准就留空。
- 卡片标题和正文不写客户名、博主账号，不编数字。

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-review/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-review/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-review/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了复盘结论或选题卡；或数据里出现了能指导下次写作的稳定规律（同一个规律在 2 篇以上文章上成立）。只出现一次的现象不写。规律主要是给写作或选题用的，经验里写明，比如「（给 writer）……」。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-review/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: account:{账号}
- 经验：（给 topic）招聘、裁员类的职场判断题写成纯文字短文，阅读稳定在 1.5 倍以上
- 依据：最近 90 天 3 篇同类短文分别是 2.91、1.73、1.52 倍
- 项目：无
```

  scope 写 `general` 或 `account:<账号>`；没有项目时「项目」写 `无`。
- 不往本 skill 目录写任何记忆（内置 `memory/` 升级时会被整个替换）；也绝不直接改写作库里的 `LESSONS.md` 和 `accounts/*.md`，也不改别的 skill 的记忆。用户在工作台的经验收件箱里批准候选后，由工作台移过去。
- 交付时一句话说写了几条候选，没写就不提。

## 工作台模式

提示词里给了项目路径（`01_Accounts/{账号}/Published/{slug}/` 或 `Drafts/{slug}/`）时按这个模式跑：

1. 读 `project.md` 的 frontmatter：`account`、`topic`、`research`。`slug` 取项目文件夹名。
2. 读 `Pipeline/05-final.md`（没有就 `03-edited.md`）、账号的 `_style-guide.md` 和 `_data/`。
3. 单篇复盘写 `01_Accounts/{账号}/Review/{slug}.md`（注意上面的路径冲突规则），选题卡写 `00_Topics/`。不改 `project.md`，不改原选题卡（要关联由工作台做）。
4. 跑完在 `{项目}/_runs/log.md` 末尾追加一行（文件或 `_runs/` 不存在就建），时间用 `date '+%Y-%m-%d %H:%M'`：

```
- 2026-11-10 14:30 | review | bggg-creator-review | 阅读 1.73 倍中位数（前 29%），长出 2 张选题卡
```

只给了账号、没有项目路径时做账号复盘，不写 `_runs/log.md`。

## 自检

- [ ] 所有数字来自 `data_stats.py` 输出，数据文件和覆盖范围写在报告里
- [ ] 没覆盖 `Review/` 里的待审稿件
- [ ] 原因都有数据或原文支撑，没有猜测的外部因素
- [ ] 选题卡 frontmatter 字段齐全（kind、title、account、source、scores、research、status、projects、created），没有和已有卡片重复
- [ ] 中英文之间有空格，引号用「」，零 emoji
