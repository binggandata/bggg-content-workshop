---
name: bggg-creator-infographic
description: |
  HTML 信息图生成器（大字、巨型装饰、高信息密度的公众号信息图风格）。支持两种模式：
  1. 全文摘要模式（3:4 竖版）— 将整篇文章提炼为一张 900×1200 的高密度信息图
  2. 模块插图模式（横版/方形）— 为文章各章节生成视觉冲击型配图，强调观点和逻辑关系而非文字
  当用户要求「生成信息图」「做信息图」「infographic」「HTML 信息图」「配信息图」「信息图」
  「模块信息图」「章节配图」「文章插图」或提到需要为文章制作可视化摘要时，必须使用此 skill。
  即使用户没有明确说「信息图」，只要涉及到把文章内容浓缩为可视化 HTML 图片的需求，
  都应该触发此 skill。
---

# HTML 信息图生成器

## 账号署名和品牌水印

署名和水印不写死，按当前账号读（账号取 project.md 的 `account`，或用户点名的号）：

- `{{作者署名}}`：`01_Accounts/{账号}/_account.md` 的 `wechat_author`，没有就用 `name`
- `{{账号名}}`：`_account.md` 的 `name`
- `{{品牌水印}}`：账号 `_style-guide.md` 或 `_cover-style.md` 里写的「品牌水印」（一个符号或 1 到 2 个字）；没写就用 `◆`

下文模板和参考文件里出现的「作者名」「账号名」「◆」都按上面替换。

## 强制前置步骤：学习参考风格

**每次执行本 skill 时，必须先读取 `references/` 目录下至少 3 个 HTML 文件**，从中提取和确认视觉风格规则。不可跳过此步骤。

推荐优先读取的参考文件：
1. `bilibili_content_selection_infographic.html` — 最完整的模板，包含所有核心元素
2. `claude_code_subagents_infographic.html` — 多模块布局范例
3. `nano_banana_infographic.html` — 居中标题 + 多行布局范例
4. `20251107-kimi-k2-thinking.html` — 英文版 + author floating badge 范例
5. `codex_vs_claude_infographic.html` — 对比型布局范例
6. `reddit_ban_infographic.html` — 主题色替换范例

读取后，对照下面的「风格规范」确认一致性，然后开始生成。

---

## 执行流程

### Phase 1: 学习参考风格（必须第一步执行，不可跳过）
1. 用 Glob 列出 `references/*.html` 文件
2. 用 Read 读取至少 3 个参考文件
3. 对照下方「风格规范」确认一致性
4. **无论是用户直接调用还是被其他 skill（如 bggg-creator-illustrator）调用，都必须先执行此步骤**

### Phase 2: 判断模式

| 模式 | 适用场景 | 画布 |
|------|----------|------|
| **全文摘要** | 整篇文章提炼为一张图 | 固定 900×1200 (3:4) |
| **模块插图** | 为文章各章节分别生成配图 | **内容驱动，不固定比例** |

判断规则（按优先级）：
1. 调用方明确指定了模式 → 用指定模式
2. 用户说「生成信息图」「做信息图」→ 默认全文摘要模式
3. 用户说「模块信息图」「章节配图」「文章插图」「多张信息图」→ 模块插图模式
4. 被 `bggg-creator-illustrator` 调用且要求为文章章节配图 → 模块插图模式
5. 如果不确定，问用户

### Phase 3: 分析文章内容
1. 读取用户指定的文章 markdown 文件
2. **全文摘要模式**：提取以下结构化信息
   - **主标题**（中文，用于 .main-title）
   - **眉题关键词**（英文大写，用于 .eyebrow，如 `CLAUDE CODE • SKILL EVOLUTION`）
   - **英文副标题**（用于 .subtitle-en）
   - **一句话价值主张**（文章核心论点的一句话浓缩）
   - **内容模块**（3-6 个核心模块，每个包含：中文标题 + 英文小标签 + 2-3 句正文）
   - **关键词高亮列表**（文中值得用 .em 高亮的术语）
   - **主题装饰词**（英文，与文章主题相关，用于 container::after 巨型装饰文字）
   - **品牌标签**（pill 标签文字，如 `SKILL • OPEN SOURCE`）
3. **模块插图模式**：为文章每个章节提取
   - **章节核心观点**（一句话，大字展示）
   - **关键词 / 数字 / 对比**（视觉冲击元素）
   - **逻辑结构**（分类/流程/对比/层级 — 决定布局）
   - **主题装饰词**
   - 注意：模块插图的核心目的是**视觉冲击 + 强调观点**，不是重复文字。每张图上的文字越少越好，用大字、大色块、视觉关系来传达信息
4. 向用户确认生成计划

### Phase 4: 生成信息图
1. **生成 HTML 文件**
   - 严格按照下方风格规范生成完整 HTML 文件
   - **全文摘要模式**：输出 `{article-slug}_infographic.html`
   - **模块插图模式**：输出 `img-{NN}-infographic.html`（NN 为章节序号 01/02/03...），放在文章同级目录

2. **转换为图片格式**
   - 使用 `scripts/html_to_png.js` 将 HTML 转换为 PNG 图片（Puppeteer 元素级截图）
   - 不指定输出路径时，自动与 HTML 同名同目录
   - 默认 @2x 高清输出，加 `--1x` 参数可输出标准分辨率

3. **验证输出**
   - 检查生成的 HTML 和 PNG 文件
   - 验证图片尺寸和质量
   - 向用户报告文件位置和状态

---

## 风格规范（铁律，不可违反）

### 1. 画布

#### 全文摘要模式
- **固定** 900×1200px (3:4)，规则不变

#### 模块插图模式 — 内容驱动画布

**不再使用固定比例。** 画布尺寸由内容决定：先确定要放什么内容，再计算画布多大能刚好装下、不留大面积空白。

**宽度固定 1200px**（与微信文章宽度匹配），**高度根据内容计算**：

| 内容量级 | 高度参考 | 适用场景 |
|----------|----------|----------|
| 1 个核心观点 + 2-3 个关键词 | 500-600px | 金句型、标语型 |
| 2-3 个模块 + 标题 | 600-800px | 对比、分类、流程 |
| 4 个模块 + 标题 | 800-900px | 四步法、四象限 |

**铁律：内容必须填满画布，底部空白不超过 5%。** 如果内容少，缩小画布高度，而不是留白。

#### 模块插图的视觉优先原则

模块插图和全文摘要有根本区别：

| | 全文摘要 (3:4) | 模块插图 |
|---|---|---|
| **目的** | 浓缩全文 | 强调一个观点/关系 |
| **文字量** | 高密度 | **适中**，大字为主，辅以 2-3 段正文 |
| **正文** | 14-16px，2-3 句 | **17px，2-3 段**，行高 1.75，均匀填满卡片 |
| **标题** | 56-68px | **56-72px**（更大更醒目） |
| **模块标题** | 20-26px | **28-40px**（大幅放大） |
| **核心理念** | 信息量 | **视觉冲击 + 内容填满** |

**模块插图的正文规则**：
- 每个卡片写 **2-3 段正文**（17px, line-height 1.75），不要只写一句话
- 卡片底部用 pill 标签、案例框、输出标签等填充剩余空间
- 保持 `margin-top: auto` 让底部元素贴底
- 字体比全文摘要模式**大一号**（正文 17px vs 15px，标题 28px vs 24px）
- 行高比全文摘要模式**更宽松**（1.75 vs 1.5），确保文字均匀铺满卡片

#### 通用画布样式

```css
.container {
  width: {{WIDTH}}px;    /* 全文摘要 900，模块插图 1200 */
  height: {{HEIGHT}}px;  /* 全文摘要 1200，模块插图 内容驱动 */
  position: relative;
  background: #ffffff;
  border-radius: 16px;
  padding: {{24-36}}px;
  display: flex;
  flex-direction: column;
  gap: {{12-18}}px;
  box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
  overflow: hidden;
}
```

- **白色底**：#ffffff
- **页面背景**：body { background: #f8fafc; }
- **单屏展示**：所有内容必须在一张画布内，不能滚动
- body 居中显示：`display: flex; justify-content: center; align-items: center; min-height: 100vh; overflow: hidden;`

### 2. 字体

```css
font-family: 'Inter', system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial,
             "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
```

必须引入 Google Fonts Inter（300-900）：
```html
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
```

| 元素 | 大小 | 粗细 | 其他 |
|------|------|------|------|
| 主标题 .main-title | 56-68px | 900 | letter-spacing: -1~-2px; line-height: 0.95-1 |
| 模块标题 | 20-26px | 900 | — |
| 英文小标签 .eyebrow / .step-sub | 10-11px | 600 | uppercase; letter-spacing: 2-3px |
| 正文 | 14-16px | 400 | line-height: 1.35-1.45; color: #334155 或 #475569 |
| 英文副标题 .subtitle-en | 11px | 400 | color: #64748b; letter-spacing: 2px; uppercase |

### 3. 巨型装饰元素（核心视觉特征，缺一不可）

#### 3a. 品牌水印（container::before）
```css
.container::before {
  content: '{{品牌水印}}';
  position: absolute;
  font-size: 360-460px;
  line-height: 1;
  right: -40~-70px;
  bottom: -60~-140px;
  opacity: 0.06;
  z-index: 0;
  transform: rotate(-12~-18deg);  /* 或正向 rotate(10~12deg) */
  pointer-events: none;
}
```
**位置**：右下角，巨大但极浅，作为品牌水印。

#### 3b. 主题装饰大字（container::after）
```css
.container::after {
  content: '主题词';  /* 英文，与文章主题相关，如 AGENT / CODEX / KARMA / 120 */
  position: absolute;
  font-size: 200-260px;
  font-weight: 900;
  color: rgba(37, 99, 235, 0.06);  /* 或与主题色匹配 */
  left: -10~-40px;
  top: -30~-60px;
  z-index: 0;
  transform: rotate(-6~-12deg);
}
```
**位置**：左上角，倾斜，极浅，形成背景层次感。

#### 3c. 模块内大数字/大文字
```css
.module .num {
  position: absolute;
  font-weight: 900;
  font-size: 100-150px;
  opacity: 0.06-0.08;
  right: -6px;
  top: -18px;
  color: 模块主题色;
}
```
每个内容模块右上角有 `01` / `02` / `03` 等巨型编号，或主题词如 `INSIGHT` / `STACK` / `K2`。

### 4. 顶部区结构

从上到下依次：

1. **品牌标签条**（可选）：`.tag-pill` — pill 样式，渐变背景，10px 白色大写文字
2. **角标**（可选）：`.corner-badge` — 右上角 absolute 定位的 pill
3. **眉题**：`.eyebrow` — 11px 大写英文，letter-spacing 3px，主题色
4. **主标题**：`.main-title` — 56-68px 超粗中文标题
5. **英文副标题**：`.subtitle-en` — 11px 灰色大写英文

### 5. 一句话价值主张模块

```css
.value-prop {
  position: relative;
  z-index: 2;
  border-radius: 16px;
  padding: 20-22px;
  overflow: hidden;
  background: linear-gradient(135deg, rgba(37,99,235,0.18) 0%, rgba(37,99,235,0.08) 48%, rgba(255,255,255,0.6) 100%);
  backdrop-filter: blur(8px);
}
/* 内层装饰大字 */
.value-prop::before {
  content: '装饰词';
  position: absolute;
  font-size: 180-220px;
  font-weight: 900;
  color: rgba(37,99,235,0.06);
  left: -10px; top: -40px;
  z-index: 0;
}
```

- 标题 `.value-title`：26-30px, font-weight: 900
- 正文 `.value-text`：15-16px, line-height: 1.45, color: #334155
- 关键词用 `<span class="em">关键词</span>` 高亮：color: #2563eb; font-weight: 800

### 6. 内容模块卡片

每个模块卡片的基本结构：
```html
<div class="card s1">  <!-- s1/s2/s3/s4 控制颜色 -->
  <div class="num">01</div>  <!-- 巨型装饰数字 -->
  <div class="card-title">模块标题</div>
  <div class="card-sub">ENGLISH LABEL</div>
  <div class="card-desc">正文内容...</div>
</div>
```

**渐变背景色系**（根据模块序号轮换）：

| 序号 | 颜色 | 渐变 |
|------|------|------|
| 1 / 蓝 | #3b82f6 | `linear-gradient(135deg, rgba(59,130,246,0.16), rgba(59,130,246,0.06))` |
| 2 / 琥珀 | #f59e0b | `linear-gradient(135deg, rgba(245,158,11,0.16), rgba(245,158,11,0.06))` |
| 3 / 绿 | #10b981 | `linear-gradient(135deg, rgba(16,185,129,0.16), rgba(16,185,129,0.06))` |
| 4 / 靛 | #6366f1 | `linear-gradient(135deg, rgba(99,102,241,0.16), rgba(99,102,241,0.06))` |
| 5 / 红 | #ef4444 | `linear-gradient(135deg, rgba(239,68,68,0.15), rgba(239,68,68,0.05))` |
| 6 / 紫 | #a855f7 | `linear-gradient(135deg, rgba(168,85,247,0.18), rgba(168,85,247,0.06))` |

卡片通用样式：
```css
border-radius: 14-16px;
padding: 18-22px;
position: relative;
overflow: hidden;
backdrop-filter: blur(6-8px);
```

模块内 `.card-sub`（英文小标签）的颜色与该模块的主题色匹配。
模块内 `.num`（巨型数字）的颜色也与主题色匹配。

### 7. 布局选择指南

#### 3:4 竖版（全文摘要）

规则不变，见上方原始规范。

一张 3:4 信息图通常由以下区块自上而下组成：
1. 顶部区（eyebrow + 主标题 + 副标题）
2. 一句话价值主张（全宽）
3. 核心内容模块（2×2 / 3列 / 双列，1-2 组）
4. 补充/洞察/对比模块（双列或全宽）
5. 底部总结/CTA（全宽，可选）

#### 模块插图 — 内容决定布局

不要先选比例再填内容，要**先定内容再算画布**。决策流程：

1. 这个章节的核心逻辑关系是什么？（分类 / 流程 / 对比 / 层级 / 数据）
2. 需要几个视觉区块？（2-4 个，不超过 4）
3. 每个区块的核心内容是什么？（1 个标题 + 1-2 个短语，不是段落）
4. 根据区块数量和逻辑关系，选择布局 → 计算画布高度

| 逻辑关系 | 推荐布局 | 画布参考 |
|----------|----------|----------|
| **对比** (A vs B) | 左右两大色块 + 中间 VS | 1200×650-750 |
| **流程** (A→B→C) | 横向箭头连接 | 1200×550-700 |
| **分类** (3-4 类) | 并排卡片 | 1200×600-800 |
| **层级** (核心+外围) | 大中心 + 小围绕 | 1200×700-800 |
| **金句/观点** | 超大标题 + pill 标签 | 1200×500-600 |
| **数据** (N 个数字) | 数字大写 + 小注释 | 1200×550-650 |

**模块插图的字体放大规则**：

| 元素 | 模块插图尺寸 | 说明 |
|------|-------------|------|
| 主标题 | 56-72px | 比全文摘要更大，视觉锤 |
| 模块标题 | 28-40px | 大幅放大，卡片核心内容 |
| 正文段落 | 17px, line-height 1.75 | 2-3 段，均匀填满卡片 |
| 英文小标签 | 10-11px | 不变 |
| 数字/数据 | 56-80px | 用于强调关键数字，weight 900 |
| pill 标签 | 12-14px | 底部/卡片内关键词标签 |
| 列表项间距 | margin-bottom 10px | 确保不挤不空 |

### 8. 作者署名（至少用一种）

**方式 A：品牌标签条**
在顶部 `.tag-pill` 中加入 `BY {{作者署名}}`

**方式 B：浮动作者徽章**（右下角）
```css
.author-floating {
  position: absolute;
  right: 20px;
  bottom: 20px;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 999px;
  background: rgba(255,255,255,0.85);
  box-shadow: 0 12px 16px -6px rgba(0,0,0,0.15);
  backdrop-filter: blur(8px);
  z-index: 20;
}
```
文字内容：`by @{{作者署名}}`

**方式 C：value-prop 内嵌**
在价值主张正文末尾加 `by 公众号：<span class="em">{{账号名}}</span>`

### 9. 颜色体系

| 角色 | 色值 |
|------|------|
| 主色/链接 | #2563eb |
| 正文 | #334155 / #475569 |
| 标题 | #0f172a |
| muted 灰 | #64748b |
| 高亮 .em | #2563eb（默认）或主题色 |
| 蓝 | #3b82f6 |
| 绿 | #10b981 |
| 琥珀 | #f59e0b |
| 紫 | #6366f1 / #a855f7 |
| 红 | #ef4444 |

当文章有强主题色时（如 Reddit 的橙 #ff4500），可替换主色，但保持整体色彩体系一致。

### 10. 所有元素必须 z-index: 2

除了 container::before 和 container::after（z-index: 0），所有内容区块都必须设置 `position: relative; z-index: 2;`，确保内容在装饰元素之上。

---

## 被其他 Skill 调用协议

当 `bggg-creator-illustrator` 或其他 skill 调用本 skill 时：

### 输入要求
调用方需提供：
1. **文章路径** — markdown 文件的绝对路径
2. **模式** — `vertical`（全文摘要）或 `horizontal`（模块插图），不指定则自动判断
3. **章节列表**（模块插图模式）— 需要配图的章节标题列表，不指定则为所有章节生成
4. **输出目录** — 图片输出位置，默认与文章同目录

### 执行顺序（铁律）
```
1. 读取 references/ 下至少 3 个参考 HTML → 确认风格
2. 判断模式（vertical / horizontal）
3. 读取文章内容，提取结构
4. 生成 HTML 文件
5. 调用 scripts/html_to_png.js 转 PNG
6. 返回生成的 PNG 文件路径列表
```

### 输出规范
- 全文摘要：`{article-slug}_infographic.html/.png`
- 模块插图：`img-{NN}-infographic.html/.png`（NN = 01/02/03...）
- 所有文件放在文章同级目录

---

## 禁止项

- **不用 emoji**（唯一例外：账号把 emoji 配成了品牌水印）
- **不用中文双引号 ""**，统一使用直角引号「」
- **不用 `---` 三横杠分割线**
- **不用 AI 味词汇**（参见全局禁止词表）
- **内容必须一屏展示完**，不能滚动（overflow: hidden）
- **不用外部图片**，所有视觉效果纯 CSS 实现
- **不要在正文中重复标题**
- **正文段落不超过 3 句话**，保持信息密度

---

## HTML 模板骨架

### 竖版 3:4（全文摘要）

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{文章标题}} - 信息图</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: 'Inter', system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial,
                   "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      background: #f8fafc; color: #0f172a; overflow: hidden;
      display: flex; justify-content: center; align-items: center; min-height: 100vh;
    }
    .container {
      width: 900px; height: 1200px; position: relative;
      background: #ffffff; border-radius: 16px; padding: {{28-36}}px;
      display: flex; flex-direction: column; gap: {{14-18}}px;
      box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
      overflow: hidden;
    }
    .container::before {
      content: '{{品牌水印}}'; position: absolute; font-size: {{360-460}}px; line-height: 1;
      right: {{-40~-70}}px; bottom: {{-60~-140}}px; opacity: 0.06; z-index: 0;
      transform: rotate({{-12~-18}}deg); pointer-events: none;
    }
    .container::after {
      content: '{{THEME_WORD}}'; position: absolute; font-size: {{200-260}}px;
      font-weight: 900; color: rgba(37, 99, 235, 0.06);
      left: {{-10~-40}}px; top: {{-30~-60}}px; z-index: 0;
      transform: rotate({{-6~-12}}deg);
    }
    .em { color: #2563eb; font-weight: 800; }
  </style>
</head>
<body>
  <div class="container">
    <header class="header">
      <div class="eyebrow">{{EYEBROW_TEXT}}</div>
      <h1 class="main-title">{{主标题}}</h1>
      <div class="subtitle-en">{{english subtitle}}</div>
    </header>
    <section class="value-prop">
      <div class="value-title">{{价值主张标题}}</div>
      <div class="value-text">{{价值主张正文}}</div>
    </section>
    <!-- 内容模块区 -->
    <!-- 作者署名 -->
  </div>
</body>
</html>
```

### 模块插图模板

模块插图的画布宽度固定 1200px，高度根据内容计算。核心原则：**大字、少字、满画布**。

#### 对比型骨架 (A vs B)

```html
<div class="container" style="width:1200px; height:700px; flex-direction:row; gap:0;">
  <!-- 左半 (红/暖色调) -->
  <div class="panel-left" style="flex:1; padding:36px; background:linear-gradient(135deg, rgba(239,68,68,0.12), rgba(239,68,68,0.03)); display:flex; flex-direction:column; justify-content:center;">
    <div class="eyebrow">BEFORE</div>
    <h2 style="font-size:36px; font-weight:900;">{{Before 标题}}</h2>
    <div style="font-size:20px; margin-top:16px;">{{关键短语 1}}</div>
    <div style="font-size:20px;">{{关键短语 2}}</div>
  </div>
  <!-- VS 分隔 -->
  <div style="display:flex; align-items:center; padding:0 8px;">
    <div style="width:56px; height:56px; border-radius:50%; background:#1e293b; color:#fff; display:flex; align-items:center; justify-content:center; font-weight:900; font-size:18px;">VS</div>
  </div>
  <!-- 右半 (绿/冷色调) -->
  <div class="panel-right" style="flex:1; padding:36px; background:linear-gradient(135deg, rgba(16,185,129,0.14), rgba(16,185,129,0.04)); display:flex; flex-direction:column; justify-content:center;">
    <div class="eyebrow">AFTER</div>
    <h2 style="font-size:36px; font-weight:900;">{{After 标题}}</h2>
    <div style="font-size:20px; margin-top:16px;">{{关键短语 1}}</div>
    <div style="font-size:20px;">{{关键短语 2}}</div>
  </div>
</div>
```

#### 流程型骨架 (A → B → C → D)

```html
<div class="container" style="width:1200px; height:650px;">
  <header style="padding-bottom:12px;">
    <div class="eyebrow">{{LABEL}}</div>
    <h1 style="font-size:56px; font-weight:900;">{{主标题}}</h1>
  </header>
  <div style="flex:1; display:flex; align-items:stretch; gap:0;">
    <div class="card s1" style="flex:1; display:flex; flex-direction:column; justify-content:center; padding:24px;">
      <div class="num">01</div>
      <h3 style="font-size:32px; font-weight:900;">{{步骤名}}</h3>
      <div style="font-size:18px; margin-top:8px;">{{一句话}}</div>
    </div>
    <div style="display:flex; align-items:center; font-size:28px; color:#cbd5e1; padding:0 4px;">→</div>
    <!-- 重复 card + 箭头 ... -->
  </div>
</div>
```

#### 分类型骨架 (N 个并排卡片)

```html
<div class="container" style="width:1200px; height:700px;">
  <header>
    <div class="tag-pill">{{品牌标签}} • BY {{作者署名}}</div>
    <h1 style="font-size:60px; font-weight:900;">{{主标题}}</h1>
  </header>
  <div style="flex:1; display:grid; grid-template-columns:repeat(3, 1fr); gap:14px;">
    <div class="card s1" style="display:flex; flex-direction:column; justify-content:center; padding:28px;">
      <div class="num">01</div>
      <h3 style="font-size:32px; font-weight:900;">{{类别名}}</h3>
      <div class="card-sub">ENGLISH</div>
      <div style="font-size:18px; margin-top:12px;">{{关键短语}}</div>
    </div>
    <!-- 更多卡片... -->
  </div>
</div>
```

#### 金句型骨架

```html
<div class="container" style="width:1200px; height:500px; justify-content:center; align-items:center; text-align:center;">
  <div class="eyebrow">{{LABEL}}</div>
  <h1 style="font-size:72px; font-weight:900; line-height:1;">{{核心观点}}</h1>
  <div style="display:flex; gap:12px; margin-top:24px;">
    <span class="pill">{{关键词1}}</span>
    <span class="pill">{{关键词2}}</span>
    <span class="pill">{{关键词3}}</span>
  </div>
  <div style="margin-top:16px; font-size:16px; color:#64748b;">by @{{作者署名}}</div>
</div>
```

---

---

## HTML 转图片功能

### 技术实现

使用 **Puppeteer + 系统 Chrome** 进行**元素级截图**（精确截取 `.container` 元素），彻底避免 viewport 截断问题。脚本自动检测 `.container` 的实际尺寸来设置 viewport。

```bash
node scripts/html_to_png.js input.html [output.png] [--1x]
```

**关键参数**：
- 不指定 output → 自动与 input 同名同目录，扩展名改 `.png`
- 默认 @2x 高清输出（适合 Retina 屏和社交媒体）
- `--1x` → 输出标准分辨率（省空间）

### 多比例支持

脚本自动适配任意画布尺寸 — 不需要手动指定尺寸参数。它通过读取 `.container` 元素的实际 CSS 宽高来确定 viewport，再精确截取该元素。

所有比例（3:4、4:3、1:1、16:9、5:2）均可直接使用同一脚本，无需额外配置。

### 批量转换

模块插图模式会生成多个 HTML 文件，可逐个调用脚本转换：

```bash
# 逐张转换
for f in img-*-infographic.html; do
  node scripts/html_to_png.js "$f"
done
```

### 技术要求

- **Puppeteer** — 脚本依次找：项目里的 `puppeteer`、全局 `npm root -g` 下的 `puppeteer`、全局 `@mermaid-js/mermaid-cli` 自带的 puppeteer。都没有时装一个：`npm i -g puppeteer`（会自带一份 Chromium，macOS、Windows、Linux 都行）
- `scripts/html_to_png.sh` 是旧的 Chrome headless 截图脚本，只在 macOS / Linux / Windows 的 Git Bash 下能跑，优先用 `html_to_png.js`

---

## 质量检查清单

生成完 HTML 和 PNG 后，自查以下项目：

### HTML 检查
- [ ] 画布尺寸与选择的比例匹配（见尺寸表）
- [ ] 有巨型品牌水印（container::before，内容是 `{{品牌水印}}`）
- [ ] 有主题装饰大字（container::after）
- [ ] 每个模块有巨型数字/文字装饰
- [ ] 所有内容在一屏内，没有溢出
- [ ] 有作者署名（by @{{作者署名}}，取自账号 `_account.md`）
- [ ] 没有使用 emoji（账号把 emoji 配成品牌水印的除外）
- [ ] 没有使用中文双引号
- [ ] 没有使用 --- 分割线
- [ ] 引入了 Google Fonts Inter
- [ ] 所有内容区块 z-index: 2
- [ ] 颜色体系一致，模块颜色有区分
- [ ] 正文信息密度高，无废话
- [ ] 字体大小符合当前比例的缩放表

### PNG 检查
- [ ] 图片尺寸正确（@2x 为标准尺寸的 2 倍）
- [ ] 文字清晰可读
- [ ] 所有视觉元素完整显示
- [ ] 没有截断或错位
- [ ] 文件大小合理

### 模块插图额外检查
- [ ] 所有模块信息图风格一致（同一系列）
- [ ] 文件命名正确：`img-{NN}-infographic.html/.png`
- [ ] 每张图的内容独立完整，不依赖上下文
