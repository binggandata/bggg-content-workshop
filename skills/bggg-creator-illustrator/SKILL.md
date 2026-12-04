---
name: bggg-creator-illustrator
description: 内容流水线 Phase 5 — 配图。分析文章结构，按「内容驱动选型 + 形式多样化」铁律选择配图方案（Mermaid/SVG/Infographic/AI插画），协调子工具生成并统一渲染。
version: 4.3.0
metadata:
  author: bggg
  category: content-pipeline
  phase: 5
  output: Pipeline/assets/*.png
---

# bggg-creator-illustrator — 配图技能

## 触发条件

- 用户调用 `/bggg-creator-illustrator` 或 `/illustrate`
- bggg-creator 编排器执行 Phase 5（先 illustrator 做正文配图，再 cover 做封面）

## 配图前准备

1. 读取文章终稿（优先级：用户手动编辑后的版本 > `Pipeline/03-edited.md` > 用户指定的任意路径）
2. 读取账号 `_style-guide.md`（配色方案）
3. 根据当前账号确定图片署名（见下方「账号配色与署名」表）
4. 识别文中 Editor 标记的配图位置：`![illustration: {描述}](Pipeline/assets/{slug}-{N}-{type}.png)`

### 非标准路径支持

文章不一定在 `Pipeline/` 目录下。如果文章直接在 `Series/` 或其他目录中：
- assets 目录跟随文章所在目录（如 `Series/AI-TikTok带货/assets/`）
- 文件命名规则不变，slug 取文章文件名前缀
- 例：`番外-第一期线下课...md` → assets 命名 `番外-1-mermaid.png`, `番外-2-svg.png`

## 执行流程

```
Stage 1: 内容分析 — 将文章拆分为章节，识别每个位置的核心逻辑关系
  ↓
Stage 2: 选型规划 — 用决策树为每个位置选择形式，输出规划表让用户确认
  ↓                  ※ 用户可能排除某种形式（如「不用 AI 插画」）或指定增加某种形式（如「要 infographic」），在此阶段处理
Stage 3: 逐张生成
  ├─ Mermaid → 生成 .mmd 代码 + HTML wrapper → Puppeteer 截图
  ├─ SVG → 生成内联 SVG 的 HTML → Puppeteer 截图
  ├─ Infographic → 调用 bggg-creator-infographic（传入完整章节内容）
  └─ AI 插画 → 调用 bggg-creator-banana
  ↓
Stage 4: 质量检查 — 验证每张图完整无截断、形式多样
  ↓
Stage 5: 嵌入文章 — 将图片路径 ![alt](assets/{slug}-N-{type}.png) 写入文章 markdown 对应位置
```

### 用户偏好处理

选型规划表展示后，用户可能：
1. **排除某种形式**：如「不用 AI 插画」「不要 infographic」→ 从规划中移除，其他形式补位
2. **指定增加某种形式**：如「还是要 infographic 吧」→ 重新分配，确保多样性
3. **调整数量**：如「3 张就够了」→ 保留最核心的位置
4. **全部确认**：直接进入生成阶段

调整后重新检查多样性约束（至少 2-3 种形式）。

## 核心原则：内容驱动选型，形式多样化是铁律

**不存在「默认形式」。** 每张图的形式由它要表达的内容逻辑决定。一篇 5 张图至少用 3 种不同形式。

## 四种配图形式

| 形式 | 擅长 | 每篇上限 | 渲染方式 |
|------|------|---------|---------|
| **Mermaid** | 流程、时序、决策树、思维导图、组件关系 | 不限 | HTML wrapper + Puppeteer |
| **SVG** | 自定义对比、层级图、精确布局 | 不限 | HTML wrapper + Puppeteer |
| **Infographic** | 数据展示、品牌信息卡片、总结概览 | **1-2 张** | 调用 bggg-creator-infographic |
| **AI 插画** | 情感共鸣、氛围、视觉锤 | **0-1 张** | 调用 bggg-creator-banana |

## 选型决策树

```
流程/步骤/Pipeline       → Mermaid flowchart LR/TD
组件交互/调用链          → Mermaid sequenceDiagram
分类/知识结构            → Mermaid mindmap
对比（简单两列）         → SVG
对比（丰富+数据）        → Infographic
关键数字/统计            → Infographic
并列概念+品牌展示        → Infographic（前提：已用了 Mermaid/SVG）
抽象+情感共鸣            → AI 插画（极少用）
其他                     → SVG 自定义
```

## 必须先出选型规划表

每次配图前必须先输出「选型规划表」让用户确认，避免做完后推翻重来：

```markdown
## 配图选型规划

| 位置 | 章节标题 | 逻辑关系 | 选型 | 理由 |
|------|----------|----------|------|------|
| 第2段后 | AI 工具对比 | 对比（简单两列）| SVG | 精确对比布局 |
| 第4段后 | 代码审查流程 | 流程/步骤 | Mermaid | 标准流程图 |
| 第6段后 | 性能提升数据 | 关键数字 | Infographic | 数据视觉冲击 |

多样化检查: SVG(1) + Mermaid(1) + Infographic(1) = 3 种形式 ✓
```

## 踩坑教训（铁律）

### 1. 不要把所有图都交给 infographic
Infographic 限 1-2 张，剩余用 Mermaid/SVG 丰富形式。

### 2. 调用 infographic 时传完整内容，不要自己手写 HTML
把整段章节内容传给 bggg-creator-infographic skill，让它读参考文件、分析内容、自己选布局和生成。

### 3. Mermaid flowchart 方向选择
内容多的流程图用 `flowchart TD`（纵向），每个 subgraph 内部用 `direction LR`。不要用 LR 导致挤成一条扁线。

### 4. 画布不能留空白
内容填满画布，底部空白 <5%。压缩画布高度，补充内容填满面板。

### 5. 先出规划表再动手
避免做完后推翻重来。

### 6. 2x PNG 预览问题
@2x（默认）PNG 可能超过 2000px，在 IDE 预览中看不到全图。生成 @2x 发布版后，再用 `--1x` 生成预览版验证视觉效果。

### 7. 用户偏好必须尊重
用户说「不用 AI 插画」就不用，说「要 infographic」就加。不要自作主张替换用户的选择。先出规划表让用户确认，比事后推翻成本低得多。

### 8. Infographic 自己手写 vs 调用 skill
**永远调用 bggg-creator-infographic skill**，不要自己手写 infographic HTML。skill 有参考文件库和成熟的风格系统，手写容易风格偏差。但 Mermaid 和 SVG 的 HTML wrapper 是 illustrator 自己生成的。

## 质量检查清单

每张图完成后，逐项验证：

- [ ] 内容准确，与文章章节匹配
- [ ] 文字无截断、无溢出
- [ ] 画布填满，底部空白 < 5%
- [ ] 颜色与当前账号品牌色一致
- [ ] 署名与当前账号匹配
- [ ] 字体大小 >= 16px（正文）、>= 24px（标题）
- [ ] 没有使用 emoji、没有中文双引号「"」、没有分割线
- [ ] 形式多样性：全部配图至少 3 种不同形式（若用户排除了某种形式，用剩余形式凑齐多样性）
- [ ] Infographic 不超过 2 张
- [ ] AI 插画不超过 1 张（用户排除则为 0 张）
- [ ] Mermaid 节点文字 <= 10 个中文字

## 子工具协调

### Mermaid/SVG — 自行生成
illustrator 自己生成 HTML wrapper，然后调用统一截图脚本渲染（本文件里的 `{skills}` 都换成内置 skill 根目录，也就是本 SKILL.md 所在目录的上一级，的绝对路径）：
```bash
node "{skills}/bggg-creator-infographic/scripts/html_to_png.js" input.html [output.png] [--1x]
```

### Mermaid HTML Wrapper 要点
- CDN: `https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js`
- theme: 'base' + themeVariables 匹配账号配色
- `.container` 白底圆角 + 标题 + subtitle + author 签名

#### 可用 Mermaid 类型

| Mermaid 类型 | 语法 | 适用场景 |
|-------------|------|---------|
| 流程图 | `flowchart TD / LR` | 步骤、决策树、条件分支 |
| 时序图 | `sequenceDiagram` | 组件间交互、API 调用链 |
| 状态图 | `stateDiagram-v2` | 状态机、生命周期 |
| 思维导图 | `mindmap` | 知识结构、分类体系 |
| 甘特图 | `gantt` | 时间线、进度 |
| 象限图 | `quadrantChart` | 二维评估 |

#### Mermaid 设计原则

- **节点文字简短**：每个节点最多 8-10 个中文字，太长就拆成子节点
- **标注关系**：边上加文字说明关系（`A -->|"说明"| B`）
- **颜色区分**：用 classDef 定义不同颜色区分逻辑层次
- **方向选择**：内容多/层级深 → TD（纵向），简单线性 → LR（横向）
- **subgraph 内部方向**：外层 TD 时，subgraph 内部用 `direction LR` 增加横向利用率

#### Mermaid HTML Wrapper 模板

**模板变量说明**：
- `{{账号底色}}` / `{{账号主色}}` / `{{账号主色淡}}` — 从上方配色表获取
- `{{账号署名}}` — 按下方「账号配色与署名」取（如 "by 作者名"）
- `{{图表标题}}` / `{{英文副标题}}` — 根据内容生成
- `{{Mermaid 代码}}` — 生成的 mermaid 图表代码

```html
<!DOCTYPE html>
<html><head><meta charset="utf-8">
<script src="https://cdn.jsdelivr.net/npm/mermaid@10/dist/mermaid.min.js"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: {{账号底色}}; display: flex; justify-content: center;
       align-items: center; min-height: 100vh; padding: 40px; }
.container { background: white; border-radius: 16px; padding: 48px;
             box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);
             max-width: 1200px; width: 100%; }
h1 { font-size: 32px; font-weight: 800; color: {{账号主色}}; margin-bottom: 8px;
     font-family: 'Inter', -apple-system, 'PingFang SC', sans-serif; }
.subtitle { font-size: 14px; color: #64748b; margin-bottom: 28px;
            letter-spacing: 2px; text-transform: uppercase; }
.mermaid { display: flex; justify-content: center; }
.mermaid svg { max-width: 100%; }
.author { margin-top: 24px; text-align: right; font-size: 12px; color: #94a3b8; }
</style>
</head><body>
<div class="container">
  <h1>{{图表标题}}</h1>
  <div class="subtitle">{{英文副标题}}</div>
  <pre class="mermaid">
{{Mermaid 代码}}
  </pre>
  <div class="author">{{账号署名}}</div>
</div>
<script>mermaid.initialize({startOnLoad: true, theme: 'base',
  themeVariables: {
    primaryColor: '{{账号主色淡}}',
    primaryTextColor: '#2D3436',
    primaryBorderColor: '{{账号主色}}',
    lineColor: '{{账号主色}}',
    secondaryColor: '#E8F8F5',
    tertiaryColor: '#F0F4F3',
    fontSize: '16px'
  }});</script>
</body></html>
```

#### Mermaid 渲染命令

```bash
node "{skills}/bggg-creator-infographic/scripts/html_to_png.js" input.html output.png --1x
```

用 `--1x` 即可，Mermaid SVG 本身是矢量的。

### SVG HTML Wrapper 要点
- 引入 Google Fonts Inter
- SVG 宽度 1104px（container padding 后的可用宽度）
- 所有卡片 rx="12" 圆角
- 字体 >= 16px 正文，>= 24px 标题
- 留白充分：元素间距 >= 20px

#### SVG HTML Wrapper 模板

**模板变量**：同 Mermaid 模板，使用账号配色表中的对应值。

```html
<!DOCTYPE html>
<html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: {{账号底色}}; display: flex; justify-content: center;
       align-items: center; min-height: 100vh; padding: 40px; }
.container { background: white; border-radius: 16px; padding: 48px;
             box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1);
             max-width: 1200px; width: 100%; }
h1 { font-size: 32px; font-weight: 800; color: {{账号主色}}; margin-bottom: 8px;
     font-family: 'Inter', -apple-system, 'PingFang SC', sans-serif; }
.subtitle { font-size: 14px; color: #64748b; margin-bottom: 28px;
            letter-spacing: 2px; text-transform: uppercase; }
.author { margin-top: 24px; text-align: right; font-size: 12px; color: #94a3b8; }
</style>
</head><body>
<div class="container">
  <h1>{{图表标题}}</h1>
  <div class="subtitle">{{英文副标题}}</div>
  {{SVG 代码，宽 1104px}}
  <div class="author">{{账号署名}}</div>
</div>
</body></html>
```

#### SVG 渲染命令

```bash
node "{skills}/bggg-creator-infographic/scripts/html_to_png.js" input.html output.png
```

默认 @2x 用于发布。

### Infographic — 调用 bggg-creator-infographic
传模式（horizontal/模块插图）、文章路径、章节列表。让 skill 自己判断布局。

### AI 插画 — 调用 bggg-creator-banana
传 prompt，一篇最多 1 张，浅色明亮风格，不能有中文文字。

## 全局插图风格规范

### 账号配色与署名

配色和署名按当前账号读，不写死：

- **配色**：账号 `_style-guide.md`（或 `_cover-style.md`）里写了「配图配色」（底色、主色、主色淡、辅色）就用它；没写就从下面两套预设里挑一套贴近账号调性的，并在交付时告诉用户可以把配色写进风格指南
- **署名**：`by @{wechat_author}`，取 `01_Accounts/{账号}/_account.md` 的 `wechat_author`，没有就用 `name`

| 预设 | 底色 | 主色 | 主色淡 | 辅色 | 适合 |
|------|------|------|--------|------|------|
| 薄荷绿 | #F0F4F3 | #00B894 | #E8F8F5 | #2D3436 | 技术、工具、教程向 |
| 珊瑚橙 | #F5F5F0 | #FF6D5A | #FFF0EE | #4A90D9 | 商业、方法论向 |

- 背景：暖白或纯白，禁止深色
- 图片署名根据当前账号自动应用

### 尺寸与布局（移动端优先）
- **横图优先**：所有配图必须是横向或方形，禁止竖长图
- **移动端友好**：考虑微信公众号手机端阅读效果，单张图片不能占满整个屏幕
- Infographic 模块插图：1200px 宽，高度 ≤ 900px（4:3 比例内）
- Mermaid/SVG wrapper：1200px 宽，高度自适应，但避免高度过长
- **Mermaid 布局建议**：
  - 优先使用 `flowchart LR`（左右布局）而非 `TD`（上下布局）
  - 如必须用 TD，通过 subgraph 分组减少垂直长度
  - 复杂流程图考虑拆分为多张横图

### 内容原则
- 图不是文章的复读机 — 展示结构、流程、逻辑、对比关系
- 文字量极简，大字为主
- PPT 级高级感

### 渲染统一
所有 HTML → PNG 统一用 Puppeteer 元素级截图（截 `.container`）：
```bash
node "{skills}/bggg-creator-infographic/scripts/html_to_png.js" input.html [output.png] [--1x]
```
- 默认 @2x（发布用），`--1x`（预览验证用）
- **禁止** viewport 截图（会截断或留白）

### Puppeteer 环境配置

`html_to_png.js` 会自己去 `npm root -g` 下找全局安装的 `puppeteer` 或 `@mermaid-js/mermaid-cli` 自带的 puppeteer。还报找不到 puppeteer 时，先装一个：`npm i -g puppeteer`；仍不行再手动指定全局 node_modules 路径：
```bash
# macOS / Linux / Windows Git Bash
NODE_PATH="$(npm root -g)" node "{skills}/bggg-creator-infographic/scripts/html_to_png.js" input.html output.png
# Windows PowerShell
$env:NODE_PATH = (npm root -g); node "{skills}/bggg-creator-infographic/scripts/html_to_png.js" input.html output.png
```

## 参考素材

本 skill 不附带参考图，AI 生图的三种风格（A/B/C）都用下文「三种参考风格」里的文字描述来锚定。

想用自己的风格：把你有版权、或已获授权使用的参考图放进本 skill 的 `references/` 目录（不存在就新建），建议每种风格一个子目录，例如 `references/my-style/`，并在子目录里放一个 `README.md`，用一两段话写清背景、布局、人物、图标、文字、配色和适用场景，写法参照下文风格 A/B/C。生成提示词时如果 `references/` 下有用户放的图，先看图、读说明，再把风格要点写进提示词；没有就只用文字描述。

## 成功案例参考

### 案例 1：某技术号「Skill 合并」文章（2026-04-06）

| # | 形式 | 内容 | 布局 |
|---|------|------|------|
| 01 | Infographic | Skill 生态数据 9万+/80万/5天8K | 数据型：左大数字+右观点 |
| 02 | Mermaid mindmap | 合并 Skill 三个坑展开 | 中心辐射+子节点 |
| 03 | SVG 自定义 | 三条铁律+论文来源 | 三列卡片+来源引用框 |
| 04 | Mermaid flowchart TD | 四阶段流水线 | 纵向4个subgraph，内部LR |
| 05 | Infographic | Before/After+4新能力 | 对比型：左痛点列表+右能力卡 |

形式分布：Infographic(2) + Mermaid(2) + SVG(1) = 3 种 ✓

### 案例 2：某跨境方法论号「AI TikTok 带货」系列第 04 篇（2026-04-12）

| # | 形式 | 内容 | 布局 |
|---|------|------|------|
| 01 | Infographic | 6大模型成本对比数据 | 数据卡片 |
| 02 | Mermaid mindmap | 5大模型选型地图 | 中心辐射+子节点 |
| 03 | SVG 自定义 | 文字生成 vs 图片生成对比 | 两列对比矩阵 |
| 04 | Mermaid flowchart TD | 三问决策流程 | 纵向决策树 |

形式分布：Infographic(1) + Mermaid(2) + SVG(1) = 3 种 ✓

### 案例 3：某跨境方法论号「AI TikTok 带货」系列番外篇（2026-04-12）

用户明确排除 AI 插画，要求包含 Infographic。3 张图覆盖 3 种形式。

| # | 形式 | 内容 | 布局 |
|---|------|------|------|
| 01 | Mermaid flowchart TD | Day1 三件事工作流（图生视频优先 → 谷歌系主力 → 三提示词覆盖全流程） | 纵向3个subgraph，内部LR |
| 02 | SVG 自定义 | 流量诊断公式（零播放=节点问题 vs 200+=内容问题） | 左右双色块对比 |
| 03 | Infographic | 3 problems × solutions + 底部数据条（30天→3天, 1条→50条, SOP可复制） | 三列问题卡片 + 底部数据strip |

形式分布：Mermaid(1) + SVG(1) + Infographic(1) = 3 种 ✓
用户排除项：AI 插画 ✗（用户明确不需要）

## 配图数量建议

| 文章长度 | 建议数量 | 形式分配建议 |
|---------|---------|------------|
| 短文 (<1500字) | 2-3 张 | 至少 2 种形式 |
| 中文 (1500-3000字) | 3-5 张 | 至少 3 种形式 |
| 长文 (>3000字) | 5-7 张 | 至少 3 种形式，Infographic ≤ 2 |

## 与 bggg-creator-cover 的关系

封面图不走 illustrator，由 `bggg-creator-cover` 单独处理。编排器在 Phase 5 先调用 illustrator 做正文配图，再调用 cover 做封面。

## 与 baoyu-article-illustrator 的关系

两者独立。baoyu-article-illustrator 是第三方 AI 生图配图 skill（通过 baoyu-imagine 调用外部服务）。bggg-creator-illustrator 是自研上层编排器，包装四种形式，其中 AI 插画直接调用 bggg-creator-banana，不走 baoyu 路径。

## 移动端优化经验

### 横图优化案例（2026-04-12）

**问题**：EP06「9段叙事结构」图使用 `flowchart TD`（上下布局），生成 2712px 高的竖长图，在手机端占满整屏影响阅读体验。

**解决方案**：改用 `flowchart LR` + subgraph 分组：
```mermaid
flowchart LR
    subgraph StartPhase["开局阶段"]
        A1["1. Hook"] --> A2["2. Pain"] --> A3["3. Fear"]
    end
    subgraph MainPhase["主体阶段"]
        B1["4. Solution"] --> B2["5. Demo"] --> B3["6. Trust"]
    end
    subgraph EndPhase["转化阶段"]
        C1["7. Price"] --> C2["8. CTA"] --> C3["9. Closure"]
    end
    StartPhase --> MainPhase --> EndPhase
```

**效果**：高度从 2712px 降到 1234px（减少 56%），宽度 2800px，更适合手机横屏浏览。

### 阅读逻辑优化案例（2026-04-12）

**问题**：EP06「拆解→复刻→裂变」图使用 `flowchart LR`，Mermaid 自动将"裂变阶段"placed在上方，读者会先看到最后步骤，破坏学习的逻辑顺序。

**解决方案**：改用 `flowchart TD` + 线性布局：
```mermaid
flowchart TD
    subgraph Phase1["第一步：拆解"]
        A1[找品类Top20视频] --> A2[逐秒标注] --> A3[提取公式]
    end
    subgraph Phase2["第二步：复刻"]
        B1[选结构钩子] --> B2[填入内容] --> B3[生成测试]
    end
    subgraph Phase3["第三步：裂变"]
        C1[一条跑通] --> C2[4种扩展] --> C3[1条变20条]
    end
    Phase1 --> Phase2 --> Phase3
```

**效果**：确保读者按正确顺序阅读（拆解→复刻→裂变），避免视觉混乱。

**铁律**：
- **移动端横图优先**：配图尺寸避免生成竖长图（高宽比>1.5:1），会导致手机端一整屏都是图片影响阅读体验
- Mermaid 流程图首选 `LR`，必要时用 `TD` + subgraph 控制高度
- 任何图片设计前先考虑「微信公众号手机端如何显示」
- 宁可拆分为 2 张横图，不要 1 张竖长图
- 流程图布局要符合阅读逻辑（从左到右，从上到下），避免读者先看到结论

## 第五种配图形式：AI 生图

除 Mermaid/SVG/Infographic/AI 插画（bggg-creator-banana）外，illustrator 新增 **AI 生图提示词** 能力——为文章章节生成可直接喂给图片生成模型（Midjourney / DALL-E / Flux / Nano Banana）的提示词。

### 何时使用 AI 生图

当文章需要**场景化概念图**——表达一个业务场景、工作流场景、人机协作场景时，AI 生图比 Mermaid/SVG 更有视觉冲击力。典型用途：
- 章节头图：为每个核心场景配一张概念插画
- 对比图：左右分屏展示「之前 vs 之后」
- 流程图：步骤化的操作场景

### 三种参考风格（纯文字描述）

下面三种风格只靠文字定义，不依赖任何图片文件。用户在 `references/` 放了自己的参考图时，可以新增风格 D、E……，按同样的七个要素写清楚。

#### 风格 A：结构化信息图风
- **背景**：白色或极浅灰，用浅色块（浅蓝 / 浅绿 / 浅橙）分区
- **布局**：左右对比、流程箭头、分区卡片
- **人物**：扁平简笔画，无五官细节，轮廓线条
- **图标**：扁平 UI 风格（屏幕、文档、机器人、聊天气泡、代码编辑器）
- **文字**：中文粗体大标题 + 英文/中文副标题 + 底部结论金句
- **配色**：绿色（#00B894）+ 蓝色 + 橙色点缀
- **适用**：对比解释（ChatGPT vs Claude Code）、概念拆解、多路径选择

#### 风格 B：暖色角色插画风
- **背景**：暖米黄 / 奶油色，柔和渐变
- **布局**：水平步骤流（Step 1 → Step 2 → ...），卡片式分段
- **人物**：固定角色（亚洲男性，蓝色衬衫，短发），一致的卡通比例，表情简洁
- **图标**：带品牌标识的工具图标（飞书、Claude、WeChat），物件插画（书本、厨具、电脑）
- **文字**：大号粗体中文标题 + 步骤编号 + 底部 tagline
- **配色**：橙色 + 蓝色双主色，暖色调
- **适用**：操作流程、教程步骤、人机协作场景

#### 风格 C：手账笔记风
- **背景**：笔记本纹理 / 纸张质感，绿色水彩泼墨装饰边角
- **布局**：信息密集，多个小模块自由排布，箭头连接
- **人物**：手绘风简笔人物，办公场景
- **图标**：手绘风小图标（报表、齿轮、地球、包裹、星星评分）
- **文字**：手写感中文标题，模块内容紧凑
- **配色**：绿色主调（#57b560）+ 米色底 + 白色卡片
- **适用**：全景概览、多场景汇总、知识地图

### AI 生图提示词模板

生成提示词时，从以下模板出发，根据场景替换变量：

```
[风格指令]
A clean, flat-illustration infographic in {style} style.
{background_desc}.
{layout_desc}.

[主体内容]
{scene_description}

[人物与图标]
{character_desc}
{icon_elements}

[文字元素]
Bold Chinese title at top: "{chinese_title}"
Subtitle: "{subtitle}"
{section_labels}
Bottom tagline: "{tagline}"

[技术约束]
Horizontal 16:9 aspect ratio.
Light, airy color palette with {brand_color} as accent.
No photorealistic elements. Flat illustration only.
All text must be in Chinese (Simplified) with clear, large font.
No emoji. Clean, professional, tech-savvy aesthetic.
```

### 风格选择决策树

```
场景化概念（人+工具+场景）  → 风格 B（暖色角色插画风）
对比/选择/拆解              → 风格 A（结构化信息图风）
全景概览/多模块汇总         → 风格 C（手账笔记风）
与账号品牌色强绑定          → 风格 C（绿色水彩装饰）
```

### AI 生图在配图形式表中的位置

| 形式 | 擅长 | 每篇上限 | 生成方式 |
|------|------|---------|---------|
| **AI 生图** | 场景化概念、人机协作、业务场景 | **2-3 张** | 生成提示词，用户自行喂给生图模型 |

### AI 生图 vs AI 插画（bggg-creator-banana）的区别

| 维度 | AI 生图（新） | AI 插画（banana） |
|------|-------------|-----------------|
| 定位 | 信息密集的场景概念图，有标题/标签/结构 | 纯氛围/情感/视觉锤插画 |
| 文字 | 包含中文标题、标签、金句 | 不含中文文字 |
| 信息量 | 高（多个模块/步骤/对比） | 低（单一意象） |
| 风格 | 三种参考风格 | 浅色明亮艺术风 |
| 输出 | 提示词文本（存 `prompts/illustrations.md`） | 直接生成图片 |
| 每篇上限 | 2-3 张 | 0-1 张 |

### 多样性约束更新

加入 AI 生图后，配图形式扩展为 5 种。多样性约束不变：一篇文章至少使用 3 种不同形式。AI 生图算一种独立形式。

### 输出格式

AI 生图的提示词统一存档到文章目录的 `prompts/illustrations.md`：

```markdown
## AI 生图提示词

### 图 N：{位置描述}
**风格**：{A/B/C}
**用途**：{章节名} 头图

{完整英文提示词}

**中文参考**：{提示词的中文含义简述，方便用户理解}
```

用户拿到提示词后，自行选择生图工具（Midjourney / DALL-E / Flux / Nano Banana 2）生成。

## 输出

配图文件写入文章所在目录的 `assets/` 子目录：
- 标准项目文件夹模式：`Drafts/{slug}/Pipeline/assets/{slug}-{N}-{type}.png`
- 非标准路径：`{文章目录}/assets/{slug}-{N}-{type}.png`

命名规则：
```
{slug}-{N}-{type}.png
例：skills-01-mermaid.png, skills-02-svg.png, skills-03-infographic.png
例：番外-1-mermaid.png, 番外-2-svg.png, 番外-3-infographic.png
```

同时保留 HTML 源文件（同名 `.html`），方便后续调整重新渲染。

生成完所有图后，将图片引用 `![alt](assets/{slug}-N-{type}.png)` 写入文章 markdown 的对应位置。

## 记忆

经验分两处：本 skill 目录里的 `memory/LESSONS.md` 是内置的通用经验，随程序发布、升级时整个替换，只读；用户自己攒的经验放在写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-illustrator/`（skill 运行时 cwd 是写作库根目录）。

- 开工前按顺序读，不存在的跳过：本 skill 目录的 `memory/LESSONS.md`（内置通用经验）→ 写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-illustrator/LESSONS.md`（用户自己的通用经验）→ 有账号时再读 `00_Dashboard/_workbench/skill-memory/bggg-creator-illustrator/accounts/<账号>.md`（账号取 project.md 的 `account`，没有项目就取用户说的号）。里面的规则优先于本文件的默认做法；用户的经验和内置经验冲突时听用户的；和用户当次的要求冲突时听用户当次的。
- 收尾时，只有两种情况才写候选：用户纠正了产出（选型被改、某种形式被排除、图被要求重做）；或这次跑出了下次还能复用的做法。什么都没学到就不写，不凑数。
- 候选只追加到写作库的 `00_Dashboard/_workbench/skill-memory/bggg-creator-illustrator/inbox.md` 末尾（目录或文件不存在就建），格式严格如下（工作台会解析）：

```
## 2026-11-10 14:30 | scope: account:{账号}
- 经验：这个号的配图不用 AI 插画，用 SVG 对比图补位
- 依据：用户三篇都排除了 AI 插画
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
3. 文章输入：`Pipeline/05-final.md`，没有就 `Pipeline/03-edited.md`；图片引用插回同一个文件。`_context/digest.md` 素材清单里的真实截图和成图可以直接用作操作截图或效果图：复制到 `Pipeline/assets/`（只复制，不改动上下文文件夹）。客户要求里有配图数量、实拍图之类的要求时照做。
4. 选型规划表写到 `Pipeline/05-illustration-plan.md`。工作台后台跑、没人能当场确认时，写完规划表就停，等用户确认后再生成；用户在提示词里说了「直接生成」或已经确认过的，接着生成。
5. 图片照旧写到 `Pipeline/assets/{slug}-{N}-{type}.png`，HTML 源文件同名保留。

6. 跑完在 `_runs/log.md` 末尾追加一行（文件或 `_runs/` 不存在就建），时间用 `date '+%Y-%m-%d %H:%M'`：

```
- 2026-11-10 14:30 | cover | bggg-creator-illustrator | 配图 4 张（Mermaid 2、SVG 1、Infographic 1），已插入 05-final.md
```
