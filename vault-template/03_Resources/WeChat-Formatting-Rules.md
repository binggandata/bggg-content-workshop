# 微信公众号排版规则

## 图片规格
- 正文图片宽度：900px（手机端自适应压缩至 640px）
- 单张图片大小：≤ 5MB
- 支持格式：JPG / PNG / GIF
- 封面图：900 × 383 px（2.35:1 比例）
- 分享缩略图：从封面中心裁切 500 × 500，重要内容需居中
- ⚠️ 所有图片必须上传到微信 CDN，不支持外链图片

## 文字排版
- 标题长度：15-25 字为佳，最长 64 字
- 正文字号：建议 15-16px
- 行间距：建议 1.75-2 倍
- 段间距：建议比行间距大 50%
- 字间距：0.5-1px
- 两端对齐

## 样式约束与微信 ProseMirror 编辑器防剥离铁律
- 不支持外部 CSS 文件，所有样式必须内联（禁止 `<style>`、`<script>`、`class`、`id`）
- 不支持 JavaScript、iframe 嵌入、外链跳转（除白名单域名外改用文末脚注）
- 不支持 Mermaid/代码高亮等动态渲染，需转为图片或纯内联 `<section>` 代码框
- ⚠️ **ProseMirror 标签与样式铁律（严禁违反，否则同步到后台会丢样式/换行错乱）**：
  1. **严禁 `<div>` / `<pre>` / `<figure>` / `<figcaption>` / 原生 `<h1>`-`<h6>` / `<ul>` / `<ol>` / `<li>` / `<blockquote>`**：微信后台 ProseMirror 编辑器会直接剥离 `<div>` 及其全部内联 `style` 属性，降级成裸 `<p>`。**所有块级容器一律使用 `<section>`**。
  2. **严禁 `display: flex`**：微信编辑器会把 Flex 子元素拆成上下两行 `<p>`（如 H2 序号 `01` 与标题断行）。横向并排必须使用紧邻且无空白换行的 `<section style="display:inline-block;vertical-align:middle;">`。
  3. **严禁空 `<span></span>` 或空 `<section></section>`**：微信编辑器会直接删除内部无文字的空 `<span>`（如用纯 CSS `width/height/border-radius` 画的 Mac 代码框红黄绿圆点或列表圆点）。圆点必须用实心字符 `●`（`<span style="color:#ff5f56;font-size:13px;">●</span>`），装饰色条内必须填入 `&nbsp;` + `font-size:0;line-height:4px;`。
  4. **严禁 `position: absolute`**：微信编辑器会剥离绝对定位，导致右上角标签掉到左边。代码块顶栏一律用左 `width:24%` + 右 `width:76%;text-align:right;` 的 `inline-block` `<section>`。
  5. **代码块内边距挂在 `<section>` 上**：外层用 `<section style="padding:14px 16px 16px;">` 包裹 `<code style="display:block;">`，代码空格用 `&nbsp;`、换行用 `<br/>`，不用 `white-space: pre`。
  6. **严禁 `text-align: start` / `text-align: end`**：必须显式写 `text-align:left`、`text-align:justify`、`text-align:center` 或 `text-align:right`。

## Markdown → 公众号 HTML 转换规则
| Markdown | 公众号处理 |
|----------|-----------|
| `# H1` | 文章标题（frontmatter 中设置） |
| `## H2` | 小节标题（加粗 + 分割线或色块） |
| `### H3` | 子标题（加粗） |
| `**加粗**` | `<strong>加粗</strong>` |
| `` `代码` `` | 行内代码高亮（背景色） |
| 代码块 | 转为图片或用 `<section>` 模拟代码框 |
| `> 引用` | 引用块样式（左边框 + 背景色） |
| `[链接](url)` | 脚注格式 `文字[1]` + 文末注释 |
| `![图片](path)` | `<img>` 标签，src 指向微信 CDN |
| 表格 | `<table>` 内联样式，或转为图片 |

## 外链处理
公众号正文不允许放外链（除白名单域名），需转为以下格式：
```
正文中：「详见参考资料[1]」
文末：
---
参考资料：
[1] 文章名称 | 来源
[2] ...
```
