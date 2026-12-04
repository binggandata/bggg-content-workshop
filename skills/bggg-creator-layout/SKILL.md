---
name: bggg-creator-layout
description: 内容流水线 Phase 6+7 - 公众号富排版与草稿同步。支持 Markdown、zip 包、飞书云文档输入，生成微信安全的富样式 HTML，并可复用 html2wechat 同步到公众号草稿箱。
version: 1.1.0
metadata:
  author: bggg
  category: content-pipeline
  phases: [6, 7]
  requires:
    bins: ["node", "unzip", "lark-cli optional", "bun optional"]
  output: "{slug}-wechat-rich.html"
---

# bggg-creator-layout - 公众号富排版与草稿同步

## 触发条件

- 用户说「公众号富排版」「做成这次这种排版」「半高亮灯样式」「把 zip 转公众号 HTML」
- 用户给一个 zip 包，要求转成可复制到公众号后台的 HTML
- 用户给飞书云文档 URL，要求用飞书 CLI 拉取后排版
- 用户要求「生成 HTML 并同步到公众号后台/草稿箱」

## 成功标准

1. 从 Markdown、zip 或飞书文档得到本地 Markdown 和图片资源。
2. 生成 `{slug}-wechat-rich.html`，正文结构只使用微信友好标签和内联样式。
3. 样式丰富但稳定：首屏 hero、半高亮、重点灯、提示块、风险块、步骤卡、检查项、表格、代码块、图片说明、CTA。
4. 如用户要求同步，调用 `bggg-creator-html2wechat` 的上传脚本，把图片上传到微信 CDN 并创建草稿。

## CLI 用法

命令里的 `{skills}` 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）的绝对路径，路径有空格时加引号；`{alias}` 是账号 `_account.md` 的 `wechat_alias`。

```bash
# Markdown -> 富排版 HTML
node {skills}/bggg-creator-layout/scripts/layout.js \
  01_Accounts/{账号}/Drafts/demo/Pipeline/03-edited.md \
  -o 01_Accounts/{账号}/Drafts/demo/Pipeline \
  --slug demo

# zip 包 -> 解压 -> 自动选择 03-edited.md/01-draft.md -> 富排版 HTML
node {skills}/bggg-creator-layout/scripts/layout.js ~/Downloads/article.zip \
  --account {alias}

# 飞书云文档 -> lark-cli 拉取 -> 下载图片 -> 富排版 HTML
node {skills}/bggg-creator-layout/scripts/layout.js "https://xxx.feishu.cn/docx/..." \
  -o 01_Accounts/{账号}/Drafts/demo/Pipeline \
  --account {alias}

# 生成并同步到公众号草稿箱（--author 取账号 _account.md 的 wechat_author）
node {skills}/bggg-creator-layout/scripts/layout.js Pipeline/03-edited.md \
  --account {alias} \
  --author "作者名" \
  --cover Pipeline/assets/cover.png \
  --publish

# 只检查上传解析，不创建草稿
node {skills}/bggg-creator-layout/scripts/layout.js Pipeline/03-edited.md \
  --account {alias} \
  --upload-dry-run
```

`--copy`（把 HTML 复制到剪贴板）在 macOS 用 `pbcopy`，Windows 用 PowerShell 的 `Set-Clipboard`，Linux 用 `wl-copy` 或 `xclip`。zip 解压优先用 `unzip`，Windows 没有 `unzip` 时用系统自带的 `tar.exe`。

## 输入约定

### Markdown

直接读取 `.md`，图片路径相对 Markdown 文件所在目录解析。frontmatter 支持：

```yaml
---
title: "文章标题"
author: "作者名"
account: "{alias}"
summary: "同步公众号草稿时使用的摘要"
cover: "assets/cover.png"
eyebrow: "ChatGPT Ads / Agent / Soku.ai"
keywords: "ChatGPT Ads,Soku.ai,Agent,GA4,CAPI"
---
```

### zip

脚本会安全解压到输出目录的 `_unzipped/`，拒绝绝对路径和 `..` 路径穿越。Markdown 自动选择优先级：

1. `03-edited.md`
2. `02-edited.md`
3. `01-draft.md`
4. `draft.md`
5. 其他体积较大的 `.md`

### 飞书云文档

脚本复用 `bggg-creator-lark2md`：

```bash
lark-cli docs +fetch --doc "飞书 URL" --as user
node {skills}/bggg-creator-lark2md/scripts/convert.js ...
node {skills}/bggg-creator-lark2md/scripts/download-images.js ...
```

如果 `lark-cli` 报授权错误，先按 `bggg-creator-lark2md` 的说明运行：

```bash
lark-cli auth login --scope "wiki:wiki:readonly docx:document:readonly"
```

## 富样式 Markdown 标记

详见 `references/markdown-patterns.md`。最常用的是：

```markdown
::: keypoint 核心判断
这里会渲染成绿色重点灯。
:::

::: warning 这里有坑
第一，批量回传是全有或全无。
第二，事件有回传时间窗口。
:::

::: steps 四步推进
1. 先跑小预算验证
2. 再打通 GA4 / CAPI
3. 然后看深层转化
4. 最后做预算调整
:::

::: checklist 测试前先问自己
- 用户到底在什么场景里提问
- 落地页是否能承接这个意图
- 转化事件是否已回传
:::
```

普通 Markdown 也会自动变丰富：

- `**重点**` -> 半高亮
- 95 字以内且包含 `**重点**` 的判断句 -> 自动升级为绿色重点灯
- `==橙色重点==` -> 橙色半高亮
- `***关键判断***` -> 强重点灯
- `（补充说明）` -> 灰色说明块
- 包含「阅读原文 / 扫码 / 邀请码 / 领取 / 申领」的短段落 -> CTA 卡片
- 「这里有两个坑。」后接 `第一，...` / `第二，...` -> 橙色风险块
- 「四步推进：」后接 `第一步，...` -> 步骤卡片
- 普通无序列表 -> 检查项卡片
- 普通有序列表 -> 步骤卡片
- `> [!warning] 标题` -> 橙色提示块
- `> [!note] 标题` -> 灰色说明块
- 外链 -> 文末参考资料脚注

## 微信 HTML 约束与 ProseMirror 防剥离铁律（踩坑记录）

微信公众号后台使用 **ProseMirror 富文本编辑器**，在调用 `/cgi-bin/draft/add` 或粘贴 HTML 时会对 DOM 进行严格清洗。生成器与任何后续 HTML 调整必须遵守以下铁律：

1. **严禁 `<div>` / `<pre>` / `<figure>` / `<figcaption>`**：微信 ProseMirror 会剥离所有 `<div>` 标签及其内联样式并降级成裸 `<p>`，导致卡片背景、边框、代码块内边距丢失。所有块级容器一律用 `<section>`。
2. **严禁 `display: flex`**：ProseMirror 会把 Flex 子元素拆成上下多行 `<p>`（例如 H2 的 `01` 序号与标题断成两行）。横向并排一律使用紧邻的 `<section style="display:inline-block;vertical-align:middle;">`（两个标签之间不留空白字符）。
3. **严禁空 `<span></span>` 或空 `<section></section>`**：ProseMirror 会直接删除内部无文本的空 `<span>`（如纯 CSS 画的 Mac 窗口红黄绿圆点或列表圆点）。必须使用实心圆字符 `●`（`<span style="color:#ff5f56;font-size:13px;">●</span>`），装饰横条内填入 `&nbsp;` + `font-size:0;line-height:4px;`。
4. **严禁 `position: absolute`**：ProseMirror 会剥离绝对定位，导致右上角代码语言标签掉到左侧。代码块顶栏一律用左 `width:24%` + 右 `width:76%;text-align:right;` 的 `inline-block` `<section>`。
5. **代码块内边距挂在 `<section>` 上**：用 `<section style="padding:14px 16px 16px;">` 包裹 `<code style="display:block;">`，不用 `<pre>` 和 `white-space: pre`，改用 `<br/>` 和 `&nbsp;`。
6. **禁止 `text-align: start/end`**：统一使用 `left` / `justify` / `center` / `right`。
7. **不输出 `<style>` / `<script>` / `class` / `id` / 原生 `<h1>`-`<h6>` / `<ul>` / `<ol>` / `<li>` / `<blockquote>`**。
8. **本地图片默认转 base64**，上传草稿时由 `html2wechat` 自动压缩超 1MB 图片并替换为微信 CDN URL。

## 同步到公众号

同步功能不在本 skill 内重复实现微信 API，而是复用：

```bash
{skills}/bggg-creator-html2wechat/scripts/upload.ts
```

这能保持账号凭证、封面上传、正文图片上传、草稿创建逻辑只有一份。调用 `--publish` 时，`layout.js` 会自动传入：

- HTML 路径
- `--account`
- `--title`
- `--author`
- `--summary`
- `--cover`

如遇 IP 白名单错误，确认当前网络出口是公众号后台白名单 IP；必要时临时让 `api.weixin.qq.com` 走代理，并设置：

```bash
export NODE_USE_ENV_PROXY=1
export HTTPS_PROXY=http://127.0.0.1:1082
export HTTP_PROXY=http://127.0.0.1:1082
```

## 输出

```text
{output-dir}/{slug}-wechat-rich.html
```

脚本 stdout 会输出 JSON 报告，包含 Markdown 路径、HTML 路径、标题、摘要、图片数量和微信 HTML 校验结果。
