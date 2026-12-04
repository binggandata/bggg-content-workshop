---
name: bggg-creator-md2html
description: 内容流水线 Phase 6 - 公众号富排版 HTML 转换。将 Markdown 转成微信安全的绿色富样式内联 HTML，支持半高亮、重点灯、提示块、步骤卡、检查项、图片说明、表格、代码块和外链脚注。
version: 1.2.0
metadata:
  author: bggg
  category: content-pipeline
  phase: 6
  requires: node
  output: Pipeline/{slug}-wechat.html
---

# bggg-creator-md2html - 公众号富排版 HTML 转换

## 触发条件

- 用户调用 `/bggg-creator-md2html` 或 `/md2html`
- bggg-creator 编排器执行 Phase 6
- 用户要求把 Markdown 转成公众号可粘贴的富排版 HTML
- 用户要求「半高亮」「重点灯」「更丰富的公众号排版」「符合微信 HTML 要求」

## 核心脚本

`scripts/convert.js` 是自研 Markdown -> 微信富排版 HTML 转换器。

核心策略：

- 所有样式内联，不使用 `<style>`。
- 结构尽量使用 `<section>` / `<span>` / `<p>`，避免微信公众号编辑器容易剥离的原生 `<h1>`-`<h6>`、`<ul>`、`<ol>`、`<li>`、`<blockquote>`。
- 代码块不用 `white-space: pre`，改用 `<br/>` + `&nbsp;` 保留格式。
- 图片默认转 base64，便于本地预览；后续 `bggg-creator-html2wechat` 会上传到微信 CDN。

## CLI 用法

命令里的 `{skills}` 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）的绝对路径，路径有空格时加引号。

```bash
# 基础转换，默认输出 input-wechat.html
node {skills}/bggg-creator-md2html/scripts/convert.js Pipeline/03-edited.md

# 指定输出路径
node {skills}/bggg-creator-md2html/scripts/convert.js Pipeline/03-edited.md \
  -o Pipeline/article-wechat.html

# 指定首屏小标题和额外高亮词
node {skills}/bggg-creator-md2html/scripts/convert.js Pipeline/03-edited.md \
  -o Pipeline/article-wechat.html \
  --eyebrow "ChatGPT Ads / Agent / Soku.ai" \
  --keywords "ChatGPT Ads,Soku.ai,GA4,CAPI"

# 保留本地图片路径，不转 base64
node {skills}/bggg-creator-md2html/scripts/convert.js Pipeline/03-edited.md \
  --no-base64

# 生成后把 body 片段复制到剪贴板，方便直接粘贴到公众号后台（macOS pbcopy / Windows PowerShell Set-Clipboard / Linux wl-copy 或 xclip）
node {skills}/bggg-creator-md2html/scripts/convert.js Pipeline/03-edited.md \
  --copy
```

## Frontmatter

```yaml
---
title: "文章标题"
author: "作者名"
account: "{alias}"
summary: "文章摘要"
eyebrow: "ChatGPT Ads / Agent / Soku.ai"
keywords: "ChatGPT Ads,Soku.ai,Agent,GA4,CAPI"
---
```

当前脚本使用：

- `title`：仅写入 HTML `<title>` 供微信后台草稿标题提取，**正文内不再重复渲染顶部大标题块**（直接从正文第一段开始；仅显式传 `--hero` 时才渲染）
- `keywords`：额外绿色高亮词

`author`、`account`、`summary` 保留给下游 `bggg-creator-html2wechat` 使用。

## 富样式 Markdown

详见 `references/markdown-patterns.md`。常用写法：

```markdown
**绿色半高亮**
==橙色半高亮==
***关键判断强强调***

::: keypoint 核心判断
不要只看 CPC，要看用户进站后的深层动作。
:::

::: warning 这里有坑
第一，批量回传是全有或全无。
第二，事件有回传时间窗口。
:::

::: steps 四步推进
1. 小预算验证
2. 打通 GA4 / CAPI
3. 看深层转化
4. 调整预算
:::

::: checklist 测试前先问自己
- 用户到底在什么场景里提问
- 落地页是否能承接这个意图
- 转化事件是否已回传
:::

::: cta 白皮书领取
复制邀请码「soku_bggg」，点击左下角「阅读原文」申领。
:::
```

## 自动增强规则

即使不写 directive，普通 Markdown 也会自动增强：

- `**重点**` -> 绿色半高亮
- 95 字以内且包含 `**重点**` 的判断句 -> 自动升级为绿色重点灯
- `==重点==` -> 橙色半高亮
- `***关键判断***` -> 绿色重点灯
- `（补充说明）` -> 灰色说明块
- 包含「阅读原文 / 扫码 / 邀请码 / 领取 / 申领」的短段落 -> CTA 卡片
- 「这里有两个坑。」后接 `第一，...` / `第二，...` -> 橙色风险块
- 「四步推进：」后接 `第一步，...` -> 步骤卡片
- 普通无序列表 -> 检查项卡片
- 普通有序列表 -> 步骤卡片
- `> [!warning] 标题` -> 橙色提示块
- `> [!note] 标题` -> 灰色说明块
- 外链 -> 正文脚注编号 + 文末参考资料

## 微信 HTML 约束与 ProseMirror 防剥离铁律（踩坑记录）

⚠️ **禁止手写或用老旧脚本拼接 `<div>` / `display:flex` / 空 `<span>`**！必须调用本技能的 `scripts/convert.js` 生成并确保 `wechatValidation: "passed"`。

微信公众号后台使用的是深度定制的 **ProseMirror 富文本编辑器**，在调用 `/cgi-bin/draft/add` 或后台粘贴时，会对 DOM 树做激进的 Schema 清洗。本地浏览器看正常的 HTML，进微信后台可能会面目全非。生成或修改 HTML 时必须严格遵守以下 7 条铁律：

1. **严禁 `<div>` / `<pre>` / `<figure>` / `<figcaption>`，所有块级容器一律用 `<section>`**
   - **现象**：本地浏览器里带圆角、边框、背景色的卡片或代码框，同步到微信后台后背景、边框、内边距全部消失。
   - **原因**：微信 ProseMirror 会直接剥离所有 `<div>` 标签及其上的全部 `style` 属性，将其内部文本降级为裸 `<p>`！只有 `<section>` 的盒模型样式（`background`、`border`、`padding`、`border-radius`）会被完整保留。
2. **严禁 `display: flex`，横向并排一律用相邻 `<section style="display:inline-block;vertical-align:middle;">`**
   - **现象**：H2 标题左侧的大号 `01` 与右侧标题文字，在本地是左右并排，到微信后台断成了上下两行。
   - **原因**：微信 ProseMirror 不支持 Flex 布局，会把 Flex 子节点拆成独立段落。
   - **正确写法**：用两个紧挨着（中间无换行空格）的 `<section style="display:inline-block;vertical-align:middle;...">`（例如左侧序号 + 右侧 `max-width:78%` 标题，或代码块顶栏左 `width:24%` + 右 `width:76%;text-align:right;`）。
3. **严禁空 `<span></span>` 或空 `<section></section>`（如纯 CSS 画圆点/分割线）**
   - **现象**：Mac 代码块左上角的红黄绿三个圆点、Checklist 的绿色小圆点在微信后台完全消失。
   - **原因**：ProseMirror 序列化器会直接删除没有任何文本内容的空 `<span></span>` 标签。
   - **正确写法**：用实心圆字符 `●` 填充 `<span>`，例如 `<span style="color:#ff5f56;font-size:13px;line-height:1;margin-right:6px;">●</span>`；纯装饰性的横条/分割线 `<section>` 内部必须填入 `&nbsp;` 并配合 `line-height:1px;font-size:0;`。
4. **严禁 `position: absolute` / `position: relative`**
   - **现象**：代码块右上角的语言标签（如 `ARCHITECTURE`）掉到了代码正文左上角。
   - **原因**：ProseMirror 会剥离 `position:absolute`、`top`、`right` 属性。
   - **正确写法**：代码块顶栏用左右两个 `display:inline-block;vertical-align:middle;` 的 `<section>`（左 `width:24%` 放 `●` 圆点，右 `width:76%;text-align:right;` 放语言标签）。
5. **代码块内边距必须挂在 `<section>` 上，严禁依赖 `<pre>` 或 `<code>` 的 padding**
   - **现象**：代码块文字紧贴黑框边缘，毫无呼吸感，且换行错乱。
   - **原因**：微信会剥离 `<pre>` 并忽略行内 `<code>` 的块级 padding。
   - **正确写法**：外层用 `<section style="margin:0;padding:14px 16px 16px;text-align:left;overflow-x:auto;">` 包裹 `<code style="display:block;...">`，代码内空格转 `&nbsp;`，换行转 `<br/>`，不用 `white-space:pre`。
6. **禁止 `text-align: start` / `text-align: end`**
   - 微信编辑器不识别 CSS 逻辑对齐值，必须显式写 `text-align:left`、`text-align:justify`、`text-align:center` 或 `text-align:right`。
7. **大图 Base64 内嵌与微信 1MB 限制**
   - 本地预览时可将配图压缩为 JPEG（宽 ≤ 1400px，质量 82%）后转 `data:image/jpeg;base64,...` 写入 HTML，既能让单文件体积从 12MB 降到 4MB 左右，又能避免下游 `/cgi-bin/media/uploadimg` 因单张 PNG 超过 1MB 报错。

生成器 `validateWechatHtml()` 会自动校验上述所有禁用标签和禁用样式，输出 JSON 中 `wechatValidation` 为 `passed` 表示通过校验。

## 与其他技能的关系

| 技能 | 关系 |
| --- | --- |
| `bggg-creator-lark2md` | 上游。飞书云文档先转 Markdown 和图片 |
| `bggg-creator-md2html` | 本技能。Markdown 转微信富排版 HTML |
| `bggg-creator-html2wechat` | 下游。读取本技能输出的 HTML，上传图片并创建公众号草稿 |

## 输出

```text
Pipeline/{slug}-wechat.html
```

可直接浏览器预览；也可以用 `--copy` 复制 body 片段粘贴到公众号后台；需要同步草稿时交给 `bggg-creator-html2wechat`。

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-md2html/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-md2html/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-md2html/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了产出（排版样式被改、粘贴进后台出问题）；或这次跑出了下次还能复用的做法。什么都没学到就不写，不凑数。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-md2html/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: general
- 经验：所有块级元素显式写 text-align，否则粘贴进后台报文字对齐异常
- 依据：后台提示文字对齐异常，补上 text-align 后正常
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
   - 账号的 `01_Accounts/{账号}/_layout.md`（有就读）：用哪个排版 skill、主题、eyebrow、高亮词。写明不用本 skill 的，停下来告诉用户该用哪个
3. 文章输入：`Pipeline/05-final.md`，没有就 `Pipeline/03-edited.md`。
4. 输出写到 `Pipeline/06-wechat.html`（和项目流水线的编号对齐），在项目文件夹里跑：`node "{skills}/bggg-creator-md2html/scripts/convert.js" Pipeline/05-final.md -o Pipeline/06-wechat.html`（`{skills}` 是内置 skill 根目录，即本 SKILL.md 所在目录的上一级），确认输出 JSON 里 `wechatValidation` 是 `passed`。
5. 有 `_brief/要求清单.md` 时，核对清单里「链接」「交付格式」的要求在 HTML 里有没有落实（文末链接、阅读原文提示、必须出现的品牌名），没落实的在回复里列出来，不擅自改正文。

6. 跑完在 `_runs/log.md` 末尾追加一行（文件或 `_runs/` 不存在就建），时间用 `date '+%Y-%m-%d %H:%M'`：

```
- 2026-11-10 14:30 | layout | bggg-creator-md2html | 06-wechat.html 生成，wechatValidation passed
```
