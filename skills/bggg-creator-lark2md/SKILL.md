---
name: bggg-creator-lark2md
description: "飞书云文档下载为本地 Markdown + 图片。当用户给出飞书文档 URL（wiki 或 docx 链接），需要下载/导出/保存到本地，或需要把飞书文档转成 Markdown 时使用。支持 wiki 和 docx 两种 URL 格式，自动下载文档中的所有图片到同级文件夹。"
version: 1.0.0
metadata:
  author: bggg
  category: content-pipeline
  requires:
    bins: ["lark-cli"]
  output: "{output_dir}/{slug}.md + 图片文件"
---

# bggg-creator-lark2md — 飞书云文档转本地 Markdown

## 触发条件

- 用户调用 `/bggg-creator-lark2md` 或 `/lark2md`
- 用户给出飞书文档 URL 并要求下载/导出/保存到本地
- 用户需要把飞书文档转成 Markdown 格式

## 核心流程

```
飞书 URL → docs +fetch（拿 markdown + 图片 token） → 清洗 markdown → docs +media-download（逐张下图） → 输出 .md + 图片
```

底层依赖 `lark-cli` 的两个 shortcut，不直接调用 block API。

## Step 0: 环境检查

```bash
lark-cli --version
```

如果版本 < 1.0.5，提示用户更新：
```bash
npm update -g @larksuite/cli
```

## Step 1: 解析用户输入

从用户给的 URL 或 token 中提取信息：

| URL 格式 | 示例 | 处理 |
|-----------|------|------|
| `/wiki/TOKEN` | `xxx.feishu.cn/wiki/<token>` | docs +fetch 自动处理 wiki 解析 |
| `/docx/TOKEN` | `xxx.feishu.cn/docx/<token>` | docs +fetch 直接获取 |

确认输出目录。如果用户没指定，用当前 Pipeline/ 目录。

## Step 2: 获取文档内容

```bash
lark-cli docs +fetch --doc "飞书URL或token" --as user
```

返回 JSON 包含：
- `data.title` — 文档标题
- `data.markdown` — 文档内容（含自定义 HTML 标签）
- `data.total_length` — 总字数

**auth 失败处理**：如果返回 `need_user_authorization`，发起授权：
```bash
lark-cli auth login --scope "wiki:wiki:readonly docx:document:readonly"
```
将授权链接发给用户，等用户完成后重试。

## Step 3: 转换 Markdown

`docs +fetch` 返回的 markdown 包含飞书自定义标签，需要清洗为标准 Markdown。

### 自定义标签处理规则

| 飞书标签 | 转换为 |
|----------|--------|
| `<image token="xxx" width="W" height="H" .../>` | `![图片](assets/img_NNN_tokenprefix.png)` 并记录 token 待下载 |
| `<callout emoji="E" ...>内容</callout>` | `> 内容`（blockquote） |
| `<quote-container>内容</quote-container>` | `> 内容`（blockquote） |
| `<grid cols="N"><column ...>内容</column>...</grid>` | 展平为顺序内容，删除 grid/column 标签 |
| `<text color="C" ...>内容</text>` | 保留纯文本，删除 color 标签 |
| `<view type="N"><file token="T" name="N"/></view>` | `**[附件: N]**`（文件不下载，标注 token） |
| `<lark-table>...</lark-table>` | 尽量转为 Markdown 表格，复杂的保留文本内容 |
| `<whiteboard token="T"/>` | `*(画板: T)*` |

### 转换脚本

运行捆绑脚本处理转换（也可以手动处理简单文档）。`{skills}` 换成内置 skill 根目录（本 SKILL.md 所在目录的上一级）的绝对路径；`/tmp/` 在 Windows 上换成 `%TEMP%`（或直接放在输出目录里）：

```bash
node {skills}/bggg-creator-lark2md/scripts/convert.js \
  --input /tmp/fetch_result.json \
  --output-dir /path/to/output/ \
  [--slug custom-filename]
```

脚本会：
1. 读取 `docs +fetch` 的 JSON 输出
2. 提取 title、markdown
3. 清洗自定义标签为标准 Markdown
4. 收集所有 `<image token="..."/>` 的 token 列表
5. 输出 .md 文件 + token 列表文件（供 Step 4 使用）

如果不用脚本，也可以直接在对话中用文本处理完成转换。关键是确保：
- 所有 `<image>` 标签替换为 `![图片 N](assets/img_NNN_token前8位.png)`
- 其他飞书标签清理干净
- frontmatter 包含 title 和 source

## Step 4: 下载图片

对 Step 3 中收集的每个 image token，用 `docs +media-download` 下载：

```bash
cd /path/to/output/assets/
lark-cli docs +media-download --token "IMAGE_TOKEN" --output img_001_tokenpre --as user
```

**关键细节**：
- 图片统一下载到 `assets/` 子目录，与 .md 文件同级
- `--output` 不带扩展名时自动补全（通常为 .png）
- 必须 cd 到 assets/ 目录或使用相对路径
- 已存在的文件跳过（检查 `assets/img_NNN_*.png` 是否存在）
- 并行下载可以加速，但注意不要超过 API 限频

**图片命名规则**：`img_{序号:03d}_{token前8位}` （不带扩展名传给 `--output`，lark-cli 自动根据 Content-Type 补全，可能是 .png、.gif、.jpg 等）

**GIF 陷阱**：部分飞书文档中的「静态图片」实际存储为 GIF 格式。download-images.js 会自动处理扩展名不匹配的问题并修正 markdown 引用。

## Step 5: 最终清理

1. 确认 markdown 中引用的每张图片都已下载
2. 删除目录中未被 markdown 引用的孤立图片（防止重跑时残留）
3. 输出完成报告：文件路径、图片数量、总大小

## 输出格式

```markdown
---
title: 文档标题
source: 原始飞书URL
---

文档正文内容...

![图片 1](assets/img_001_OegLb5br.png)

更多内容...
```

### 文件结构

```
article-slug/
├── 01-draft.md           ← 主 Markdown 文件
├── _image_tokens.json    ← 图片 token 列表（供重跑用）
└── assets/               ← 所有图片集中存放
    ├── img_001_OegLb5br.png
    ├── img_002_KXtwd8qR.jpg
    └── ...
```

## 已知陷阱（踩坑记录）

### 绝对不要做的事

1. **不要用 `drive +download` 下载文档内图片** — 会 404。文档内嵌图片只能通过 `docs +media-download`（即 media API）下载
2. **不要用 raw block API 解析文档** — block_type 和 data key 的对应关系有坑（type 2 的 key 是 `text` 不是 `paragraph`，type 23 一号多义），`docs +fetch` 已经处理好了这些
3. **不要给 lark-cli 的 `-o` 传绝对路径** — 会被拒绝为 "unsafe output path"，必须用相对路径或 cd 到目标目录

### 容易忽略的细节

- `docs +fetch` 返回的 markdown 中，飞书自定义标签（`<callout>`、`<grid>`、`<lark-table>` 等）不是标准 HTML，不能直接当 Markdown 用，需要清洗
- Wiki URL 的 token 解析由 `docs +fetch` 自动处理，不需要手动调用 `wiki spaces get_node`
- 视频文件（`<file token="xxx" name="xxx.mp4"/>`）无法下载为本地文件，在 markdown 中标注即可
- `<text color="red">` 等样式标签清理时保留文本内容，只删标签

### Auth 相关

- 跨租户文档（别的公司的 `xxx.feishu.cn`）只要用户账号有权限就能访问，不需要切换 lark-cli 配置
- 首次使用可能需要 `auth login` 授权 wiki/docx 读取 scope
- auth login 是阻塞命令，用 background 方式启动后提取授权链接发给用户
